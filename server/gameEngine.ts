import crypto from 'node:crypto';
import type {
  AvatarColorId,
  ClientRoomState,
  CompletedRound,
  ConsensusInfo,
  CustomTheme,
  PlayerPublic,
  PlayerVote,
  RevealedBoard,
  RoomPhase,
  RoomSettings,
  RoundPlayerBreakdown,
  RoundsOption,
  SecondsPerItemOption,
  SlotEntry,
} from '../shared/gameTypes.ts';
import { AVATAR_COLORS, AVATAR_EMOJIS } from '../shared/gameTypes.ts';
import { BUILT_IN_THEMES, themeFamilies } from '../shared/themes.ts';

const ROOM_CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const VOTE_DURATION_MS = 30_000;
const HOST_MIGRATION_GRACE_MS = 4_000;
const EMPTY_ROOM_TTL_MS = 5 * 60 * 1000;
const ADVANCE_BEAT_MS = 450;

export interface ServerPlayer {
  id: string;
  sessionToken: string;
  socketId: string | null;
  name: string;
  avatarEmoji: string;
  avatarColor: AvatarColorId;
  connected: boolean;
  score: number;
  participatingInRound: boolean;
  board: (SlotEntry | null)[];
  hasPlacedCurrent: boolean;
  vote: PlayerVote | null;
}

interface ActiveRoundState {
  roundNumber: number;
  themeTitle: string;
  isCustomTheme: boolean;
  secretItems: string[];
  currentItemIndex: number;
  isSoloRound: boolean;
  consensus: ConsensusInfo | null;
}

export interface ServerRoom {
  code: string;
  phase: RoomPhase;
  hostId: string;
  settings: RoomSettings;
  players: ServerPlayer[];
  customThemeQueue: CustomTheme[];
  usedThemeIds: Set<string>;
  activeRound: ActiveRoundState | null;
  phaseEndsAt: number | null;
  lastRoundResult: CompletedRound | null;
  history: CompletedRound[];
  phaseTimer: ReturnType<typeof setTimeout> | null;
  advanceTimer: ReturnType<typeof setTimeout> | null;
  hostGraceTimer: ReturnType<typeof setTimeout> | null;
  cleanupTimer: ReturnType<typeof setTimeout> | null;
}

type BroadcastFn = (room: ServerRoom) => void;
type ToastFn = (roomCode: string, message: string) => void;

function randomInt(max: number): number {
  return crypto.randomInt(0, max);
}

function shuffleArray<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function emptyBoard(): (SlotEntry | null)[] {
  return [null, null, null, null, null];
}

function sanitizeName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').slice(0, 20);
}

function sanitizeEmoji(raw: string): string {
  return (AVATAR_EMOJIS as readonly string[]).includes(raw) ? raw : AVATAR_EMOJIS[0];
}

function sanitizeColor(raw: string): AvatarColorId {
  const valid = AVATAR_COLORS.some((c) => c.id === raw);
  return valid ? (raw as AvatarColorId) : 'emerald';
}

export class GameEngine {
  private rooms = new Map<string, ServerRoom>();
  private socketToRoom = new Map<string, { code: string; playerId: string }>();
  private broadcastRoom: BroadcastFn;
  private emitToast: ToastFn;

  constructor(broadcastRoom: BroadcastFn, emitToast: ToastFn) {
    this.broadcastRoom = broadcastRoom;
    this.emitToast = emitToast;
  }

  private generateUniqueCode(): string {
    for (let attempt = 0; attempt < 50; attempt++) {
      let code = '';
      for (let i = 0; i < 5; i++) {
        code += ROOM_CODE_CHARS[randomInt(ROOM_CODE_CHARS.length)];
      }
      if (!this.rooms.has(code)) {
        return code;
      }
    }
    return crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 5);
  }

  private clearTimers(room: ServerRoom): void {
    if (room.phaseTimer) {
      clearTimeout(room.phaseTimer);
      room.phaseTimer = null;
    }
    if (room.advanceTimer) {
      clearTimeout(room.advanceTimer);
      room.advanceTimer = null;
    }
  }

  private cancelCleanup(room: ServerRoom): void {
    if (room.cleanupTimer) {
      clearTimeout(room.cleanupTimer);
      room.cleanupTimer = null;
    }
  }

  private scheduleCleanupIfEmpty(room: ServerRoom): void {
    const anyConnected = room.players.some((p) => p.connected);
    if (!anyConnected && !room.cleanupTimer) {
      room.cleanupTimer = setTimeout(() => {
        const stillEmpty = room.players.every((p) => !p.connected);
        if (stillEmpty) {
          this.clearTimers(room);
          if (room.hostGraceTimer) {
            clearTimeout(room.hostGraceTimer);
          }
          this.rooms.delete(room.code);
        }
      }, EMPTY_ROOM_TTL_MS);
    }
  }

  public getRoom(code: string): ServerRoom | undefined {
    return this.rooms.get(code.trim().toUpperCase());
  }

  public getRoomSummary(code: string): { exists: boolean; playerCount: number; phase?: RoomPhase } {
    const room = this.getRoom(code);
    if (!room) {
      return { exists: false, playerCount: 0 };
    }
    return {
      exists: true,
      playerCount: room.players.filter((p) => p.connected).length,
      phase: room.phase,
    };
  }

  public getSocketMembership(socketId: string): { code: string; playerId: string } | undefined {
    return this.socketToRoom.get(socketId);
  }

  public createRoom(
    socketId: string,
    payload: { name: string; avatarEmoji: string; avatarColor: AvatarColorId; sessionToken: string },
    assignedCode?: string
  ): { ok: true; room: ServerRoom; player: ServerPlayer } | { ok: false; error: string } {
    const name = sanitizeName(payload.name);
    if (name.length < 2) {
      return { ok: false, error: 'Escolha um apelido com pelo menos 2 letras.' };
    }

    // Leave any previous room this socket was in
    this.leaveBySocket(socketId, true);

    const code = assignedCode ?? this.generateUniqueCode();
    const playerId = crypto.randomUUID();
    const player: ServerPlayer = {
      id: playerId,
      sessionToken: payload.sessionToken || crypto.randomUUID(),
      socketId,
      name,
      avatarEmoji: sanitizeEmoji(payload.avatarEmoji),
      avatarColor: sanitizeColor(payload.avatarColor),
      connected: true,
      score: 0,
      participatingInRound: false,
      board: emptyBoard(),
      hasPlacedCurrent: false,
      vote: null,
    };

    const room: ServerRoom = {
      code,
      phase: 'LOBBY',
      hostId: playerId,
      settings: {
        totalRounds: 5,
        secondsPerItem: 15,
      },
      players: [player],
      customThemeQueue: [],
      usedThemeIds: new Set(),
      activeRound: null,
      phaseEndsAt: null,
      lastRoundResult: null,
      history: [],
      phaseTimer: null,
      advanceTimer: null,
      hostGraceTimer: null,
      cleanupTimer: null,
    };

    this.rooms.set(code, room);
    this.socketToRoom.set(socketId, { code, playerId });
    return { ok: true, room, player };
  }

  public joinRoom(
    socketId: string,
    payload: {
      code: string;
      name: string;
      avatarEmoji: string;
      avatarColor: AvatarColorId;
      sessionToken: string;
    }
  ): { ok: true; room: ServerRoom; player: ServerPlayer; reconnected: boolean } | { ok: false; error: string } {
    const normalizedCode = payload.code.trim().toUpperCase();
    const room = this.rooms.get(normalizedCode);
    if (!room) {
      return { ok: false, error: 'Sala não encontrada. Confira o código ou peça um novo link.' };
    }

    // Check if returning by sessionToken first
    const existing = payload.sessionToken
      ? room.players.find((p) => p.sessionToken === payload.sessionToken)
      : undefined;

    if (existing) {
      return this.attachReconnectingPlayer(socketId, room, existing, {
        name: payload.name ? sanitizeName(payload.name) : undefined,
        avatarEmoji: payload.avatarEmoji ? sanitizeEmoji(payload.avatarEmoji) : undefined,
        avatarColor: payload.avatarColor ? sanitizeColor(payload.avatarColor) : undefined,
      });
    }

    const name = sanitizeName(payload.name);
    if (name.length < 2) {
      return { ok: false, error: 'Escolha um apelido com pelo menos 2 letras.' };
    }

    if (room.players.length >= 12) {
      return { ok: false, error: 'Esta sala já atingiu o limite de 12 jogadores.' };
    }

    const nameTaken = room.players.some(
      (p) => p.name.toLowerCase() === name.toLowerCase() && p.connected
    );
    const finalName = nameTaken ? `${name.slice(0, 17)} ${room.players.length + 1}` : name;

    this.leaveBySocket(socketId, true);
    this.cancelCleanup(room);

    const playerId = crypto.randomUUID();
    const player: ServerPlayer = {
      id: playerId,
      sessionToken: payload.sessionToken || crypto.randomUUID(),
      socketId,
      name: finalName,
      avatarEmoji: sanitizeEmoji(payload.avatarEmoji),
      avatarColor: sanitizeColor(payload.avatarColor),
      connected: true,
      score: 0,
      participatingInRound: false,
      board: emptyBoard(),
      hasPlacedCurrent: false,
      vote: null,
    };

    room.players.push(player);
    this.socketToRoom.set(socketId, { code: room.code, playerId });

    // If current host is disconnected, promote the newly joined connected player
    const currentHost = room.players.find((p) => p.id === room.hostId);
    if (!currentHost || !currentHost.connected) {
      this.transferHost(room, player.id);
    }

    this.broadcastRoom(room);
    return { ok: true, room, player, reconnected: false };
  }

  public reconnectRoom(
    socketId: string,
    payload: { code: string; sessionToken: string }
  ): { ok: true; room: ServerRoom; player: ServerPlayer } | { ok: false; error: string } {
    const room = this.rooms.get(payload.code.trim().toUpperCase());
    if (!room) {
      return { ok: false, error: 'Sala expirada ou inexistente.' };
    }
    const existing = room.players.find((p) => p.sessionToken === payload.sessionToken);
    if (!existing) {
      return { ok: false, error: 'Sessão não encontrada nesta sala.' };
    }
    const result = this.attachReconnectingPlayer(socketId, room, existing);
    if (!result.ok) {
      return result;
    }
    return { ok: true, room: result.room, player: result.player };
  }

  private attachReconnectingPlayer(
    socketId: string,
    room: ServerRoom,
    player: ServerPlayer,
    updates?: { name?: string; avatarEmoji?: string; avatarColor?: AvatarColorId }
  ): { ok: true; room: ServerRoom; player: ServerPlayer; reconnected: boolean } {
    if (player.socketId && player.socketId !== socketId) {
      this.socketToRoom.delete(player.socketId);
    }
    this.cancelCleanup(room);

    if (updates?.name && updates.name.length >= 2 && room.phase === 'LOBBY') {
      player.name = updates.name;
    }
    if (updates?.avatarEmoji && room.phase === 'LOBBY') {
      player.avatarEmoji = updates.avatarEmoji;
    }
    if (updates?.avatarColor && room.phase === 'LOBBY') {
      player.avatarColor = updates.avatarColor;
    }

    player.socketId = socketId;
    player.connected = true;
    this.socketToRoom.set(socketId, { code: room.code, playerId: player.id });

    if (room.hostId === player.id && room.hostGraceTimer) {
      clearTimeout(room.hostGraceTimer);
      room.hostGraceTimer = null;
    }

    this.broadcastRoom(room);
    return { ok: true, room, player, reconnected: true };
  }

  public handleDisconnect(socketId: string): void {
    this.leaveBySocket(socketId, false);
  }

  public leaveBySocket(socketId: string, explicitLeave: boolean): void {
    const membership = this.socketToRoom.get(socketId);
    if (!membership) return;

    this.socketToRoom.delete(socketId);
    const room = this.rooms.get(membership.code);
    if (!room) return;

    const player = room.players.find((p) => p.id === membership.playerId);
    if (!player) return;

    // Ignore stale socket disconnect if player already reconnected with a newer socket
    if (player.socketId !== socketId) return;

    player.socketId = null;
    player.connected = false;

    if (explicitLeave && room.phase === 'LOBBY') {
      room.players = room.players.filter((p) => p.id !== player.id);
    }

    if (room.hostId === player.id) {
      if (explicitLeave) {
        this.transferHostToNextConnected(room);
      } else {
        if (room.hostGraceTimer) clearTimeout(room.hostGraceTimer);
        room.hostGraceTimer = setTimeout(() => {
          room.hostGraceTimer = null;
          const host = room.players.find((p) => p.id === room.hostId);
          if (!host || !host.connected) {
            this.transferHostToNextConnected(room);
          }
        }, HOST_MIGRATION_GRACE_MS);
      }
    }

    // Check if disconnect unblocks current placement or voting step
    this.checkStepCompletion(room);
    this.scheduleCleanupIfEmpty(room);
    this.broadcastRoom(room);
  }

  private transferHostToNextConnected(room: ServerRoom): void {
    const nextHost = room.players.find((p) => p.connected && p.id !== room.hostId);
    if (nextHost) {
      this.transferHost(room, nextHost.id);
      this.emitToast(room.code, `${nextHost.name} agora é o anfitrião da sala.`);
      this.broadcastRoom(room);
    }
  }

  private transferHost(room: ServerRoom, newHostId: string): void {
    room.hostId = newHostId;
    if (room.hostGraceTimer) {
      clearTimeout(room.hostGraceTimer);
      room.hostGraceTimer = null;
    }
  }

  public updateSettings(
    socketId: string,
    patch: Partial<{ totalRounds: RoundsOption; secondsPerItem: SecondsPerItemOption }>
  ): { ok: boolean; error?: string } {
    const ctx = this.requireHost(socketId);
    if (!ctx.ok) return ctx;
    const { room } = ctx;

    if (room.phase !== 'LOBBY') {
      return { ok: false, error: 'As configurações só podem ser alteradas no lobby.' };
    }

    if (patch.totalRounds && ([3, 5, 7] as number[]).includes(patch.totalRounds)) {
      room.settings.totalRounds = patch.totalRounds;
    }
    if (patch.secondsPerItem && ([10, 15, 20] as number[]).includes(patch.secondsPerItem)) {
      room.settings.secondsPerItem = patch.secondsPerItem;
    }

    this.broadcastRoom(room);
    return { ok: true };
  }

  public addCustomTheme(
    socketId: string,
    payload: { title: string; items: string[] }
  ): { ok: boolean; error?: string } {
    const ctx = this.requireHost(socketId);
    if (!ctx.ok) return ctx;
    const { room, player } = ctx;

    if (room.phase !== 'LOBBY') {
      return { ok: false, error: 'Adicione temas personalizados antes de iniciar a partida.' };
    }

    if (room.customThemeQueue.length >= 10) {
      return { ok: false, error: 'Limite de 10 temas personalizados na fila.' };
    }

    const title = payload.title.trim().replace(/\s+/g, ' ').slice(0, 80);
    if (title.length < 3) {
      return { ok: false, error: 'O título do tema precisa ter pelo menos 3 caracteres.' };
    }

    const seen = new Set<string>();
    const cleanedItems: string[] = [];
    for (const rawItem of payload.items) {
      const cleaned = rawItem.trim().replace(/\s+/g, ' ').slice(0, 70);
      const key = cleaned.toLowerCase();
      if (cleaned.length > 0 && !seen.has(key)) {
        seen.add(key);
        cleanedItems.push(cleaned);
      }
    }

    if (cleanedItems.length < 5) {
      return { ok: false, error: 'Adicione pelo menos 5 itens distintos para o tema.' };
    }

    const customTheme: CustomTheme = {
      id: `custom-${crypto.randomUUID().slice(0, 8)}`,
      title,
      items: cleanedItems.slice(0, 10),
      createdBy: player.name,
    };

    room.customThemeQueue.push(customTheme);
    this.broadcastRoom(room);
    return { ok: true };
  }

  public removeCustomTheme(socketId: string, themeId: string): { ok: boolean; error?: string } {
    const ctx = this.requireHost(socketId);
    if (!ctx.ok) return ctx;
    const { room } = ctx;

    if (room.phase !== 'LOBBY') {
      return { ok: false, error: 'Não é possível editar a fila durante a partida.' };
    }

    room.customThemeQueue = room.customThemeQueue.filter((t) => t.id !== themeId);
    this.broadcastRoom(room);
    return { ok: true };
  }

  public startGame(socketId: string): { ok: boolean; error?: string } {
    const ctx = this.requireHost(socketId);
    if (!ctx.ok) return ctx;
    const { room } = ctx;

    if (room.phase !== 'LOBBY') {
      return { ok: false, error: 'A partida já está em andamento.' };
    }

    // Remove disconnected ghosts before starting fresh
    room.players = room.players.filter((p) => p.connected);
    if (room.players.length === 0) {
      return { ok: false, error: 'Nenhum jogador conectado.' };
    }

    for (const p of room.players) {
      p.score = 0;
      p.board = emptyBoard();
      p.hasPlacedCurrent = false;
      p.vote = null;
      p.participatingInRound = true;
    }

    room.history = [];
    room.lastRoundResult = null;
    room.usedThemeIds.clear();

    this.beginRound(room, 1);
    return { ok: true };
  }

  private drawNextTheme(room: ServerRoom): { title: string; items: string[]; isCustom: boolean } {
    if (room.customThemeQueue.length > 0) {
      const nextCustom = room.customThemeQueue.shift()!;
      return {
        title: nextCustom.title,
        items: nextCustom.items,
        isCustom: true,
      };
    }

    let pool = BUILT_IN_THEMES.filter((t) => !room.usedThemeIds.has(t.id));
    if (pool.length === 0) {
      room.usedThemeIds.clear();
      pool = [...BUILT_IN_THEMES];
    }

    // A new question about the same set of items belongs in a different match.
    const usedFamilies = new Set(Array.from(room.usedThemeIds, id => themeFamilies.get(id) ?? id));
    const fresh = pool.filter(t => !usedFamilies.has(themeFamilies.get(t.id) ?? t.id));
    if (fresh.length) pool = fresh;
    const picked = pool[randomInt(pool.length)];
    room.usedThemeIds.add(picked.id);
    return {
      title: picked.title,
      items: picked.items,
      isCustom: false,
    };
  }

  private beginRound(room: ServerRoom, roundNumber: number): void {
    this.clearTimers(room);

    const theme = this.drawNextTheme(room);
    const secretItems = shuffleArray(theme.items).slice(0, 5);

    const activePlayers = room.players.filter((p) => p.connected);
    for (const p of room.players) {
      p.participatingInRound = p.connected;
      p.board = emptyBoard();
      p.hasPlacedCurrent = false;
      p.vote = null;
    }

    room.phase = 'PLACING';
    room.lastRoundResult = null;
    room.activeRound = {
      roundNumber,
      themeTitle: theme.title,
      isCustomTheme: theme.isCustom,
      secretItems,
      currentItemIndex: 0,
      isSoloRound: activePlayers.length <= 1,
      consensus: null,
    };

    this.scheduleCurrentItemTimer(room);
    this.broadcastRoom(room);
  }

  private scheduleCurrentItemTimer(room: ServerRoom): void {
    this.clearTimers(room);
    const durationMs = room.settings.secondsPerItem * 1000;
    room.phaseEndsAt = Date.now() + durationMs;

    room.phaseTimer = setTimeout(() => {
      room.phaseTimer = null;
      this.autoPlacePendingAndAdvance(room);
    }, durationMs);
  }

  public placeItem(socketId: string, slotIndex: number): { ok: boolean; error?: string } {
    const membership = this.socketToRoom.get(socketId);
    if (!membership) return { ok: false, error: 'Você não está em uma sala.' };

    const room = this.rooms.get(membership.code);
    if (!room || room.phase !== 'PLACING' || !room.activeRound) {
      return { ok: false, error: 'Não há nenhum item para posicionar agora.' };
    }

    const player = room.players.find((p) => p.id === membership.playerId);
    if (!player || !player.participatingInRound) {
      return { ok: false, error: 'Você entrará automaticamente na próxima rodada.' };
    }

    if (player.hasPlacedCurrent) {
      return { ok: false, error: 'Você já travou o item atual.' };
    }

    if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex > 4) {
      return { ok: false, error: 'Posição inválida.' };
    }

    if (player.board[slotIndex] !== null) {
      return { ok: false, error: 'Esta posição já está travada com outro item.' };
    }

    const currentItem = room.activeRound.secretItems[room.activeRound.currentItemIndex];
    player.board[slotIndex] = { item: currentItem, autoPlaced: false };
    player.hasPlacedCurrent = true;

    this.broadcastRoom(room);
    this.checkStepCompletion(room);
    return { ok: true };
  }

  private autoPlacePendingAndAdvance(room: ServerRoom): void {
    if (room.phase !== 'PLACING' || !room.activeRound) return;

    const currentItem = room.activeRound.secretItems[room.activeRound.currentItemIndex];

    for (const p of room.players) {
      if (p.participatingInRound && !p.hasPlacedCurrent) {
        const emptyIndices: number[] = [];
        for (let i = 0; i < 5; i++) {
          if (p.board[i] === null) emptyIndices.push(i);
        }
        if (emptyIndices.length > 0) {
          const pickedSlot = emptyIndices[randomInt(emptyIndices.length)];
          p.board[pickedSlot] = { item: currentItem, autoPlaced: true };
        }
        p.hasPlacedCurrent = true;
      }
    }

    this.broadcastRoom(room);
    this.advanceItemOrReveal(room);
  }

  private checkStepCompletion(room: ServerRoom): void {
    if (room.phase === 'PLACING' && room.activeRound) {
      const connectedParticipants = room.players.filter(
        (p) => p.participatingInRound && p.connected
      );
      if (connectedParticipants.length > 0 && connectedParticipants.every((p) => p.hasPlacedCurrent)) {
        // Fill any disconnected participants and move on after short beat
        if (!room.advanceTimer) {
          if (room.phaseTimer) {
            clearTimeout(room.phaseTimer);
            room.phaseTimer = null;
          }
          const currentItem = room.activeRound.secretItems[room.activeRound.currentItemIndex];
          for (const p of room.players) {
            if (p.participatingInRound && !p.hasPlacedCurrent) {
              const emptyIndices = p.board
                .map((slot, idx) => (slot === null ? idx : -1))
                .filter((idx) => idx >= 0);
              if (emptyIndices.length > 0) {
                const picked = emptyIndices[randomInt(emptyIndices.length)];
                p.board[picked] = { item: currentItem, autoPlaced: true };
              }
              p.hasPlacedCurrent = true;
            }
          }
          room.advanceTimer = setTimeout(() => {
            room.advanceTimer = null;
            this.advanceItemOrReveal(room);
          }, ADVANCE_BEAT_MS);
        }
      }
    } else if (room.phase === 'REVEAL_VOTE' && room.activeRound && !room.activeRound.isSoloRound) {
      const connectedParticipants = room.players.filter(
        (p) => p.participatingInRound && p.connected
      );
      if (connectedParticipants.length >= 2 && connectedParticipants.every((p) => p.vote !== null)) {
        if (room.phaseTimer) {
          clearTimeout(room.phaseTimer);
          room.phaseTimer = null;
        }
        this.finalizeRoundVotes(room);
      }
    }
  }

  private advanceItemOrReveal(room: ServerRoom): void {
    if (room.phase !== 'PLACING' || !room.activeRound) return;

    if (room.activeRound.currentItemIndex < 4) {
      room.activeRound.currentItemIndex += 1;
      for (const p of room.players) {
        p.hasPlacedCurrent = false;
      }
      this.scheduleCurrentItemTimer(room);
      this.broadcastRoom(room);
    } else {
      this.enterRevealAndVote(room);
    }
  }

  private computeConsensus(participants: ServerPlayer[]): ConsensusInfo {
    if (participants.length < 2) {
      return {
        firstPlaceItem: null,
        firstPlacePlayerIds: [],
        fifthPlaceItem: null,
        fifthPlacePlayerIds: [],
      };
    }

    const findMajority = (slotIndex: number): { item: string | null; playerIds: string[] } => {
      const counts = new Map<string, string[]>();
      for (const p of participants) {
        const entry = p.board[slotIndex];
        if (!entry) continue;
        const list = counts.get(entry.item) ?? [];
        list.push(p.id);
        counts.set(entry.item, list);
      }

      let bestItem: string | null = null;
      let bestIds: string[] = [];
      let tie = false;

      for (const [item, ids] of counts.entries()) {
        if (ids.length > bestIds.length) {
          bestItem = item;
          bestIds = ids;
          tie = false;
        } else if (ids.length === bestIds.length) {
          tie = true;
        }
      }

      if (!bestItem || bestIds.length < 2 || tie) {
        return { item: null, playerIds: [] };
      }

      return { item: bestItem, playerIds: bestIds };
    };

    const first = findMajority(0);
    const fifth = findMajority(4);

    return {
      firstPlaceItem: first.item,
      firstPlacePlayerIds: first.playerIds,
      fifthPlaceItem: fifth.item,
      fifthPlacePlayerIds: fifth.playerIds,
    };
  }

  private enterRevealAndVote(room: ServerRoom): void {
    this.clearTimers(room);
    if (!room.activeRound) return;

    const participants = room.players.filter((p) => p.participatingInRound);
    const isSoloRound = participants.length <= 1;
    room.activeRound.isSoloRound = isSoloRound;
    room.activeRound.consensus = this.computeConsensus(participants);
    room.phase = 'REVEAL_VOTE';

    for (const p of participants) {
      p.vote = null;
    }

    if (isSoloRound) {
      // Solo test mode: skip voting timer completely, archive round snapshot immediately
      room.phaseEndsAt = null;
      this.archiveSoloRound(room);
    } else {
      room.phaseEndsAt = Date.now() + VOTE_DURATION_MS;
      room.phaseTimer = setTimeout(() => {
        room.phaseTimer = null;
        this.finalizeRoundVotes(room);
      }, VOTE_DURATION_MS);
    }

    this.broadcastRoom(room);
  }

  private archiveSoloRound(room: ServerRoom): void {
    if (!room.activeRound) return;
    const participants = room.players.filter((p) => p.participatingInRound);
    const boards: RevealedBoard[] = participants.map((p) => ({
      playerId: p.id,
      playerName: p.name,
      avatarEmoji: p.avatarEmoji,
      avatarColor: p.avatarColor,
      slots: p.board.map((s) => (s ? { ...s } : null)),
    }));
    const breakdown: RoundPlayerBreakdown[] = participants.map((p) => ({
      playerId: p.id,
      playerName: p.name,
      avatarEmoji: p.avatarEmoji,
      avatarColor: p.avatarColor,
      sensibleVotes: 0,
      disastrousVotes: 0,
      sensiblePoints: 0,
      disastrousPoints: 0,
      harmonyFirstBonus: false,
      harmonyFifthBonus: false,
      harmonyPoints: 0,
      totalRoundPoints: 0,
      cumulativeScore: p.score,
    }));

    const completed: CompletedRound = {
      roundNumber: room.activeRound.roundNumber,
      themeTitle: room.activeRound.themeTitle,
      isCustomTheme: room.activeRound.isCustomTheme,
      items: [...room.activeRound.secretItems],
      boards,
      consensus: room.activeRound.consensus ?? {
        firstPlaceItem: null,
        firstPlacePlayerIds: [],
        fifthPlaceItem: null,
        fifthPlacePlayerIds: [],
      },
      breakdown,
      isSoloRound: true,
    };

    room.lastRoundResult = completed;
    if (!room.history.some((r) => r.roundNumber === completed.roundNumber)) {
      room.history.push(completed);
    }
  }

  public submitVote(
    socketId: string,
    payload: { sensibleId: string; disastrousId: string }
  ): { ok: boolean; error?: string } {
    const membership = this.socketToRoom.get(socketId);
    if (!membership) return { ok: false, error: 'Você não está em uma sala.' };

    const room = this.rooms.get(membership.code);
    if (!room || room.phase !== 'REVEAL_VOTE' || !room.activeRound) {
      return { ok: false, error: 'A votação não está aberta no momento.' };
    }

    if (room.activeRound.isSoloRound) {
      return { ok: false, error: 'A votação é pulada no modo de teste solo.' };
    }

    const voter = room.players.find((p) => p.id === membership.playerId);
    if (!voter || !voter.participatingInRound) {
      return { ok: false, error: 'Apenas jogadores desta rodada podem votar.' };
    }

    if (payload.sensibleId === voter.id || payload.disastrousId === voter.id) {
      return { ok: false, error: 'Você não pode votar no seu próprio ranking.' };
    }

    const participants = room.players.filter((p) => p.participatingInRound);
    const validSensible = participants.some((p) => p.id === payload.sensibleId);
    const validDisastrous = participants.some((p) => p.id === payload.disastrousId);

    if (!validSensible || !validDisastrous) {
      return { ok: false, error: 'Escolha um jogador válido para ambas as categorias.' };
    }

    voter.vote = {
      sensibleId: payload.sensibleId,
      disastrousId: payload.disastrousId,
    };

    this.broadcastRoom(room);
    this.checkStepCompletion(room);
    return { ok: true };
  }

  private finalizeRoundVotes(room: ServerRoom): void {
    this.clearTimers(room);
    if (room.phase !== 'REVEAL_VOTE' || !room.activeRound) return;

    const participants = room.players.filter((p) => p.participatingInRound);
    const consensus = room.activeRound.consensus ?? this.computeConsensus(participants);

    const sensibleCounts = new Map<string, number>();
    const disastrousCounts = new Map<string, number>();

    for (const p of participants) {
      if (p.vote) {
        sensibleCounts.set(p.vote.sensibleId, (sensibleCounts.get(p.vote.sensibleId) ?? 0) + 1);
        disastrousCounts.set(
          p.vote.disastrousId,
          (disastrousCounts.get(p.vote.disastrousId) ?? 0) + 1
        );
      }
    }

    const boards: RevealedBoard[] = participants.map((p) => ({
      playerId: p.id,
      playerName: p.name,
      avatarEmoji: p.avatarEmoji,
      avatarColor: p.avatarColor,
      slots: p.board.map((s) => (s ? { ...s } : null)),
    }));

    const breakdown: RoundPlayerBreakdown[] = participants
      .map((p) => {
        const sensibleVotes = sensibleCounts.get(p.id) ?? 0;
        const disastrousVotes = disastrousCounts.get(p.id) ?? 0;
        const sensiblePoints = sensibleVotes * 100;
        const disastrousPoints = disastrousVotes * 50;
        const harmonyFirstBonus = consensus.firstPlacePlayerIds.includes(p.id);
        const harmonyFifthBonus = consensus.fifthPlacePlayerIds.includes(p.id);
        const harmonyPoints = (harmonyFirstBonus ? 50 : 0) + (harmonyFifthBonus ? 50 : 0);
        const totalRoundPoints = sensiblePoints + disastrousPoints + harmonyPoints;

        p.score += totalRoundPoints;

        return {
          playerId: p.id,
          playerName: p.name,
          avatarEmoji: p.avatarEmoji,
          avatarColor: p.avatarColor,
          sensibleVotes,
          disastrousVotes,
          sensiblePoints,
          disastrousPoints,
          harmonyFirstBonus,
          harmonyFifthBonus,
          harmonyPoints,
          totalRoundPoints,
          cumulativeScore: p.score,
        };
      })
      .sort((a, b) => b.totalRoundPoints - a.totalRoundPoints || b.cumulativeScore - a.cumulativeScore);

    const completed: CompletedRound = {
      roundNumber: room.activeRound.roundNumber,
      themeTitle: room.activeRound.themeTitle,
      isCustomTheme: room.activeRound.isCustomTheme,
      items: [...room.activeRound.secretItems],
      boards,
      consensus,
      breakdown,
      isSoloRound: false,
    };

    room.lastRoundResult = completed;
    if (!room.history.some((r) => r.roundNumber === completed.roundNumber)) {
      room.history.push(completed);
    }

    room.phase = 'ROUND_RESULTS';
    room.phaseEndsAt = null;
    this.broadcastRoom(room);
  }

  public advanceNextRound(socketId: string): { ok: boolean; error?: string } {
    const ctx = this.requireHost(socketId);
    if (!ctx.ok) return ctx;
    const { room } = ctx;

    const canAdvanceFromSoloReveal =
      room.phase === 'REVEAL_VOTE' && room.activeRound?.isSoloRound === true;
    if (room.phase !== 'ROUND_RESULTS' && !canAdvanceFromSoloReveal) {
      return { ok: false, error: 'Aguarde o fim da etapa atual para avançar.' };
    }

    const currentRoundNumber = room.activeRound?.roundNumber ?? room.history.length;
    if (currentRoundNumber >= room.settings.totalRounds) {
      this.clearTimers(room);
      room.phase = 'GAME_OVER';
      room.phaseEndsAt = null;
      this.broadcastRoom(room);
    } else {
      this.beginRound(room, currentRoundNumber + 1);
    }

    return { ok: true };
  }

  public playAgain(socketId: string): { ok: boolean; error?: string } {
    const ctx = this.requireHost(socketId);
    if (!ctx.ok) return ctx;
    const { room } = ctx;

    this.clearTimers(room);
    room.phase = 'LOBBY';
    room.activeRound = null;
    room.phaseEndsAt = null;
    room.lastRoundResult = null;
    room.history = [];
    room.usedThemeIds.clear();

    // Keep all connected players in the room, reset scores
    room.players = room.players.filter((p) => p.connected);
    for (const p of room.players) {
      p.score = 0;
      p.board = emptyBoard();
      p.hasPlacedCurrent = false;
      p.vote = null;
      p.participatingInRound = false;
    }

    this.broadcastRoom(room);
    return { ok: true };
  }

  private requireHost(
    socketId: string
  ): { ok: true; room: ServerRoom; player: ServerPlayer } | { ok: false; error: string } {
    const membership = this.socketToRoom.get(socketId);
    if (!membership) return { ok: false, error: 'Você não está em uma sala.' };

    const room = this.rooms.get(membership.code);
    if (!room) return { ok: false, error: 'Sala não encontrada.' };

    const player = room.players.find((p) => p.id === membership.playerId);
    if (!player) return { ok: false, error: 'Jogador não encontrado.' };

    if (room.hostId !== player.id) {
      return { ok: false, error: 'Apenas o anfitrião pode realizar esta ação.' };
    }

    return { ok: true, room, player };
  }

  public buildClientState(room: ServerRoom, viewerId: string): ClientRoomState {
    const viewer = room.players.find((p) => p.id === viewerId);

    const players: PlayerPublic[] = room.players.map((p) => ({
      id: p.id,
      name: p.name,
      avatarEmoji: p.avatarEmoji,
      avatarColor: p.avatarColor,
      isHost: p.id === room.hostId,
      connected: p.connected,
      score: p.score,
      hasPlacedCurrent: p.hasPlacedCurrent,
      hasVoted: p.vote !== null,
    }));

    const isRevealOrResults = room.phase === 'REVEAL_VOTE' || room.phase === 'ROUND_RESULTS';
    const participants = room.players.filter((p) => p.participatingInRound);

    const revealedBoards: RevealedBoard[] = isRevealOrResults
      ? participants.map((p) => ({
          playerId: p.id,
          playerName: p.name,
          avatarEmoji: p.avatarEmoji,
          avatarColor: p.avatarColor,
          slots: p.board.map((s) => (s ? { ...s } : null)),
        }))
      : [];

    // ANTI-CHEAT: During PLACING, only the single currently revealed item is sent!
    const currentItem =
      room.phase === 'PLACING' && room.activeRound
        ? room.activeRound.secretItems[room.activeRound.currentItemIndex] ?? null
        : null;

    return {
      code: room.code,
      phase: room.phase,
      hostId: room.hostId,
      meId: viewerId,
      settings: { ...room.settings },
      players,
      customThemeQueue: room.customThemeQueue.map((t) => ({ ...t, items: [...t.items] })),
      builtInThemeCount: BUILT_IN_THEMES.length,
      roundNumber: room.activeRound?.roundNumber ?? 0,
      totalRounds: room.settings.totalRounds,
      currentThemeTitle: room.activeRound?.themeTitle ?? null,
      currentThemeIsCustom: room.activeRound?.isCustomTheme ?? false,
      currentItemIndex: room.activeRound?.currentItemIndex ?? 0,
      currentItem,
      myBoard: viewer ? viewer.board.map((s) => (s ? { ...s } : null)) : emptyBoard(),
      phaseEndsAt: room.phaseEndsAt,
      serverNow: Date.now(),
      isSoloMode:
        room.phase === 'LOBBY'
          ? room.players.filter((p) => p.connected).length <= 1
          : room.activeRound?.isSoloRound ?? false,
      amIParticipating: room.phase === 'LOBBY' ? true : viewer?.participatingInRound ?? false,
      revealedBoards,
      consensus: isRevealOrResults ? room.activeRound?.consensus ?? null : null,
      myVote: viewer?.vote ? { ...viewer.vote } : null,
      lastRoundResult: room.lastRoundResult,
      history: room.history,
    };
  }
}
