export type RoomPhase =
  | 'LOBBY'
  | 'PLACING'
  | 'REVEAL_VOTE'
  | 'ROUND_RESULTS'
  | 'GAME_OVER';

export type RoundsOption = 3 | 5 | 7;
export type SecondsPerItemOption = 10 | 15 | 20;

export type AvatarColorId =
  | 'emerald'
  | 'amber'
  | 'sky'
  | 'rose'
  | 'violet'
  | 'cyan'
  | 'orange'
  | 'lime';

export interface RoomSettings {
  totalRounds: RoundsOption;
  secondsPerItem: SecondsPerItemOption;
}

export interface CustomTheme {
  id: string;
  title: string;
  items: string[];
  createdBy: string;
}

export interface ThemeDefinition {
  id: string;
  title: string;
  category: string;
  items: string[];
}

export interface PlayerPublic {
  id: string;
  name: string;
  avatarEmoji: string;
  avatarColor: AvatarColorId;
  isHost: boolean;
  connected: boolean;
  score: number;
  hasPlacedCurrent: boolean;
  hasVoted: boolean;
}

export interface SlotEntry {
  item: string;
  autoPlaced: boolean;
}

export interface RevealedBoard {
  playerId: string;
  playerName: string;
  avatarEmoji: string;
  avatarColor: AvatarColorId;
  slots: (SlotEntry | null)[];
}

export interface ConsensusInfo {
  firstPlaceItem: string | null;
  firstPlacePlayerIds: string[];
  fifthPlaceItem: string | null;
  fifthPlacePlayerIds: string[];
}

export interface RoundPlayerBreakdown {
  playerId: string;
  playerName: string;
  avatarEmoji: string;
  avatarColor: AvatarColorId;
  sensibleVotes: number;
  disastrousVotes: number;
  sensiblePoints: number;
  disastrousPoints: number;
  harmonyFirstBonus: boolean;
  harmonyFifthBonus: boolean;
  harmonyPoints: number;
  totalRoundPoints: number;
  cumulativeScore: number;
}

export interface CompletedRound {
  roundNumber: number;
  themeTitle: string;
  isCustomTheme: boolean;
  items: string[];
  boards: RevealedBoard[];
  consensus: ConsensusInfo;
  breakdown: RoundPlayerBreakdown[];
  isSoloRound: boolean;
}

export interface PlayerVote {
  sensibleId: string;
  disastrousId: string;
}

export interface ClientRoomState {
  code: string;
  phase: RoomPhase;
  hostId: string;
  meId: string;
  settings: RoomSettings;
  players: PlayerPublic[];
  customThemeQueue: CustomTheme[];
  builtInThemeCount: number;
  roundNumber: number;
  totalRounds: number;
  currentThemeTitle: string | null;
  currentThemeIsCustom: boolean;
  currentItemIndex: number;
  currentItem: string | null;
  myBoard: (SlotEntry | null)[];
  phaseEndsAt: number | null;
  serverNow: number;
  isSoloMode: boolean;
  amIParticipating: boolean;
  revealedBoards: RevealedBoard[];
  consensus: ConsensusInfo | null;
  myVote: PlayerVote | null;
  lastRoundResult: CompletedRound | null;
  history: CompletedRound[];
}

export interface ActionAck<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

export interface CreateRoomPayload {
  name: string;
  avatarEmoji: string;
  avatarColor: AvatarColorId;
  sessionToken: string;
}

export interface JoinRoomPayload {
  code: string;
  name: string;
  avatarEmoji: string;
  avatarColor: AvatarColorId;
  sessionToken: string;
}

export interface ReconnectRoomPayload {
  code: string;
  sessionToken: string;
}

export interface AddCustomThemePayload {
  title: string;
  items: string[];
}

export const AVATAR_EMOJIS = [
  '🦊',
  '🐙',
  '🦁',
  '🐸',
  '🦉',
  '🐼',
  '🦖',
  '🐝',
  '🦈',
  '🦩',
  '🐺',
  '🦝',
  '🐱',
  '🐶',
  '🐵',
  '🦄',
] as const;

export const AVATAR_COLORS: {
  id: AvatarColorId;
  label: string;
  bgClass: string;
  ringClass: string;
  hex: string;
}[] = [
  { id: 'emerald', label: 'Esmeralda', bgClass: 'bg-emerald-500/20', ringClass: 'border-emerald-500/60', hex: '#10B981' },
  { id: 'amber', label: 'Âmbar', bgClass: 'bg-amber-500/20', ringClass: 'border-amber-500/60', hex: '#F59E0B' },
  { id: 'sky', label: 'Azul', bgClass: 'bg-sky-500/20', ringClass: 'border-sky-500/60', hex: '#0EA5E9' },
  { id: 'rose', label: 'Rosa', bgClass: 'bg-rose-500/20', ringClass: 'border-rose-500/60', hex: '#F43F5E' },
  { id: 'violet', label: 'Violeta', bgClass: 'bg-violet-500/20', ringClass: 'border-violet-500/60', hex: '#8B5CF6' },
  { id: 'cyan', label: 'Ciano', bgClass: 'bg-cyan-500/20', ringClass: 'border-cyan-500/60', hex: '#06B6D4' },
  { id: 'orange', label: 'Laranja', bgClass: 'bg-orange-500/20', ringClass: 'border-orange-500/60', hex: '#F97316' },
  { id: 'lime', label: 'Lima', bgClass: 'bg-lime-500/20', ringClass: 'border-lime-500/60', hex: '#84CC16' },
];

export const SLOT_LABELS = [
  { index: 0, rank: '1º Lugar', hint: 'Melhor' },
  { index: 1, rank: '2º Lugar', hint: 'Ótimo' },
  { index: 2, rank: '3º Lugar', hint: 'Meio-termo' },
  { index: 3, rank: '4º Lugar', hint: 'Complicado' },
  { index: 4, rank: '5º Lugar', hint: 'Pior' },
] as const;
