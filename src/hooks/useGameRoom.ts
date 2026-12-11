import { useCallback, useEffect, useRef, useState } from 'react';
import { TierSocket } from './TierSocket';
import { io, type Socket } from 'socket.io-client';
import type {
  ActionAck,
  AddCustomThemePayload,
  AvatarColorId,
  ClientRoomState,
  PlayerVote,
  RoomSettings,
} from '../../shared/gameTypes.ts';

const SESSION_KEY = 'tierlist_cegas_session_token';
const PROFILE_KEY = 'tierlist_cegas_profile';

export interface SavedProfile {
  name: string;
  avatarEmoji: string;
  avatarColor: AvatarColorId;
}

function getOrCreateSessionToken(): string {
  try {
    const existing = window.sessionStorage.getItem(SESSION_KEY);
    if (existing) return existing;
    const generated =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
    window.sessionStorage.setItem(SESSION_KEY, generated);
    return generated;
  } catch {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
  }
}

export function loadSavedProfile(): SavedProfile {
  try {
    const raw = window.localStorage.getItem(PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedProfile>;
      if (parsed.name && parsed.avatarEmoji && parsed.avatarColor) {
        return {
          name: parsed.name,
          avatarEmoji: parsed.avatarEmoji,
          avatarColor: parsed.avatarColor,
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return {
    name: '',
    avatarEmoji: '🦊',
    avatarColor: 'emerald',
  };
}

export function saveProfile(profile: SavedProfile): void {
  try {
    window.localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage errors
  }
}

export function extractRoomCodeFromUrl(): string | null {
  const match = window.location.pathname.match(/^\/sala\/([A-Za-z0-9]{3,10})\/?$/i);
  return match ? match[1].toUpperCase() : null;
}

function syncUrlToRoom(code: string | null): void {
  const target = code ? `/sala/${code}` : '/';
  if (window.location.pathname !== target) {
    window.history.pushState({}, '', target);
  }
}

export function useGameRoom() {
  const socketRef = useRef<Socket | TierSocket | null>(null);
  const sessionTokenRef = useRef<string>(getOrCreateSessionToken());
  const activeCodeRef = useRef<string | null>(null);
  const clockOffsetRef = useRef<number>(0);

  const [connected, setConnected] = useState(false);
  const [roomState, setRoomState] = useState<ClientRoomState | null>(null);
  const [urlRoomCode, setUrlRoomCode] = useState<string | null>(() => extractRoomCodeFromUrl());
  const [isReconnecting, setIsReconnecting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [remainingMs, setRemainingMs] = useState<number>(0);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 4000);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  useEffect(() => {
    const onPopState = () => {
      setUrlRoomCode(extractRoomCodeFromUrl());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Initialize Socket.IO client once
  useEffect(() => {
    const socket = import.meta.env.PROD ? new TierSocket() : io({
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 600,
      reconnectionDelayMax: 3000,
    });
    socketRef.current = socket;

    const tryAutoReconnect = (codeToRestore: string) => {
      setIsReconnecting(true);
      socket.emit(
        'room:reconnect',
        { code: codeToRestore, sessionToken: sessionTokenRef.current },
        (res: ActionAck<{ state: ClientRoomState }>) => {
          setIsReconnecting(false);
          if (res.ok && res.data?.state) {
            clockOffsetRef.current = res.data.state.serverNow - Date.now();
            activeCodeRef.current = res.data.state.code;
            setRoomState(res.data.state);
            syncUrlToRoom(res.data.state.code);
          } else {
            // Not previously in this room with this tab's sessionToken — show entry screen
            activeCodeRef.current = null;
          }
        }
      );
    };

    socket.on('connect', () => {
      setConnected(true);
      const codeToRestore = activeCodeRef.current ?? extractRoomCodeFromUrl();
      if (codeToRestore) {
        tryAutoReconnect(codeToRestore);
      }
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('room:state', (nextState: ClientRoomState) => {
      clockOffsetRef.current = nextState.serverNow - Date.now();
      activeCodeRef.current = nextState.code;
      setRoomState(nextState);
    });

    socket.on('room:toast', (payload: { message: string }) => {
      if (payload?.message) {
        setToastMessage(payload.message);
      }
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, []);

  // Synchronized countdown timer loop
  useEffect(() => {
    const endsAt = roomState?.phaseEndsAt;
    if (!endsAt) {
      setRemainingMs(0);
      return;
    }

    const tick = () => {
      const estimatedServerNow = Date.now() + clockOffsetRef.current;
      setRemainingMs(Math.max(0, endsAt - estimatedServerNow));
    };

    tick();
    const interval = window.setInterval(tick, 100);
    return () => window.clearInterval(interval);
  }, [roomState?.phaseEndsAt, roomState?.currentItemIndex, roomState?.phase]);

  const emitWithAck = useCallback(
    <TPayload, TResult = undefined>(event: string, payload?: TPayload): Promise<ActionAck<TResult>> => {
      return new Promise((resolve) => {
        const socket = socketRef.current;
        if (!socket || !socket.connected) {
          const err = 'Sem conexão com o servidor. Tentando reconectar...';
          setErrorMessage(err);
          resolve({ ok: false, error: err });
          return;
        }
        setErrorMessage(null);
        const handler = (res: ActionAck<TResult>) => {
          if (!res.ok && res.error) {
            setErrorMessage(res.error);
          }
          resolve(res);
        };
        if (payload !== undefined) {
          socket.emit(event, payload, handler);
        } else {
          socket.emit(event, handler);
        }
      });
    },
    []
  );

  const createRoom = useCallback(
    async (profile: SavedProfile) => {
      saveProfile(profile);
      const res = await emitWithAck<
        SavedProfile & { sessionToken: string },
        { state: ClientRoomState }
      >('room:create', {
        ...profile,
        sessionToken: sessionTokenRef.current,
      });
      if (res.ok && res.data?.state) {
        clockOffsetRef.current = res.data.state.serverNow - Date.now();
        activeCodeRef.current = res.data.state.code;
        setRoomState(res.data.state);
        setUrlRoomCode(res.data.state.code);
        syncUrlToRoom(res.data.state.code);
      }
      return res;
    },
    [emitWithAck]
  );

  const joinRoom = useCallback(
    async (code: string, profile: SavedProfile) => {
      saveProfile(profile);
      const normalized = code.trim().toUpperCase();
      const res = await emitWithAck<
        SavedProfile & { code: string; sessionToken: string },
        { state: ClientRoomState }
      >('room:join', {
        code: normalized,
        ...profile,
        sessionToken: sessionTokenRef.current,
      });
      if (res.ok && res.data?.state) {
        clockOffsetRef.current = res.data.state.serverNow - Date.now();
        activeCodeRef.current = res.data.state.code;
        setRoomState(res.data.state);
        setUrlRoomCode(res.data.state.code);
        syncUrlToRoom(res.data.state.code);
      }
      return res;
    },
    [emitWithAck]
  );

  const leaveRoom = useCallback(async () => {
    await emitWithAck('room:leave');
    activeCodeRef.current = null;
    setRoomState(null);
    setUrlRoomCode(null);
    setErrorMessage(null);
    syncUrlToRoom(null);
  }, [emitWithAck]);

  const updateSettings = useCallback(
    (patch: Partial<RoomSettings>) => emitWithAck('room:updateSettings', patch),
    [emitWithAck]
  );

  const addCustomTheme = useCallback(
    (payload: AddCustomThemePayload) => emitWithAck('room:addCustomTheme', payload),
    [emitWithAck]
  );

  const removeCustomTheme = useCallback(
    (themeId: string) => emitWithAck('room:removeCustomTheme', { themeId }),
    [emitWithAck]
  );

  const startGame = useCallback(() => emitWithAck('room:startGame'), [emitWithAck]);

  const placeItem = useCallback(
    (slotIndex: number) => emitWithAck('round:placeItem', { slotIndex }),
    [emitWithAck]
  );

  const submitVote = useCallback(
    (vote: PlayerVote) => emitWithAck('round:submitVote', vote),
    [emitWithAck]
  );

  const nextRound = useCallback(() => emitWithAck('round:next'), [emitWithAck]);

  const playAgain = useCallback(() => emitWithAck('room:playAgain'), [emitWithAck]);

  return {
    connected,
    isReconnecting,
    roomState,
    urlRoomCode,
    remainingMs,
    errorMessage,
    clearError: () => setErrorMessage(null),
    toastMessage,
    showToast,
    createRoom,
    joinRoom,
    leaveRoom,
    updateSettings,
    addCustomTheme,
    removeCustomTheme,
    startGame,
    placeItem,
    submitVote,
    nextRound,
    playAgain,
  };
}
