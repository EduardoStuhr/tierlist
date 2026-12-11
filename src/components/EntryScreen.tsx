import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, Plus, Users } from 'lucide-react';
import {
  AVATAR_COLORS,
  AVATAR_EMOJIS,
  type AvatarColorId,
} from '../../shared/gameTypes.ts';
import { loadSavedProfile, type SavedProfile } from '../hooks/useGameRoom.ts';
import { AvatarBadge } from './AvatarBadge.tsx';

interface EntryScreenProps {
  initialRoomCode: string | null;
  connected: boolean;
  isReconnecting: boolean;
  errorMessage: string | null;
  onClearError: () => void;
  onCreateRoom: (profile: SavedProfile) => Promise<unknown>;
  onJoinRoom: (code: string, profile: SavedProfile) => Promise<unknown>;
}

interface RoomPreview {
  exists: boolean;
  playerCount: number;
}

export function EntryScreen({
  initialRoomCode,
  connected,
  isReconnecting,
  errorMessage,
  onClearError,
  onCreateRoom,
  onJoinRoom,
}: EntryScreenProps) {
  const saved = loadSavedProfile();
  const [name, setName] = useState(saved.name);
  const [avatarEmoji, setAvatarEmoji] = useState(saved.avatarEmoji);
  const [avatarColor, setAvatarColor] = useState<AvatarColorId>(saved.avatarColor);
  const [joinCode, setJoinCode] = useState(initialRoomCode ?? '');
  const [mode, setMode] = useState<'create' | 'join'>(initialRoomCode ? 'join' : 'create');
  const [submitting, setSubmitting] = useState(false);
  const [roomPreview, setRoomPreview] = useState<RoomPreview | null>(null);

  useEffect(() => {
    if (initialRoomCode) {
      setJoinCode(initialRoomCode);
      setMode('join');
      fetch(`/api/rooms/${encodeURIComponent(initialRoomCode)}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data: RoomPreview | null) => {
          if (data) setRoomPreview(data);
        })
        .catch(() => {
          setRoomPreview(null);
        });
    } else {
      setRoomPreview(null);
    }
  }, [initialRoomCode]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting || !connected) return;
    setSubmitting(true);
    try {
      const profile: SavedProfile = {
        name: name.trim(),
        avatarEmoji,
        avatarColor,
      };
      if (mode === 'create') {
        await onCreateRoom(profile);
      } else {
        await onJoinRoom(joinCode.trim().toUpperCase(), profile);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (isReconnecting) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center px-4 text-center">
        <p className="font-display text-xl font-semibold text-white">Reconectando à sala...</p>
        <p className="mt-2 text-sm text-zinc-400">
          Restaurando seu ranking e pontuação automaticamente.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1160px] px-4 py-8 sm:px-6 lg:py-14">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start lg:gap-12">
        {/* Left column: Editorial overview & rules */}
        <section className="lg:col-span-6 lg:pt-4">
          <p className="text-sm font-medium text-[#10B981]">
            Ranking Secreto Multiplayer · Sem cadastro
          </p>
          <h1 className="mt-3 font-display text-4xl font-extrabold tracking-tight text-white sm:text-5xl leading-[1.08]">
            Tier List às Cegas
          </h1>
          <p className="mt-4 max-w-[54ch] text-base leading-relaxed text-zinc-300">
            Cinco itens sorteados um de cada vez. Você escolhe a posição do 1º ao 5º lugar sem saber o que vem depois — e uma vez travado, não dá para voltar atrás.
          </p>

          <div className="mt-10 space-y-6 border-t border-[#2A2F3A] pt-8">
            <div className="grid grid-cols-[2.25rem_1fr] gap-4">
              <span className="font-mono text-sm font-semibold text-[#10B981] tabular-nums pt-0.5">
                01.
              </span>
              <div>
                <h2 className="font-display text-base font-bold text-white">
                  Posicionamento sob pressão
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-zinc-400">
                  O servidor revela apenas um item por vez com cronômetro regressivo. Coloque em um slot vazio antes do tempo acabar ou o jogo decide por você.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-[2.25rem_1fr] gap-4">
              <span className="font-mono text-sm font-semibold text-[#10B981] tabular-nums pt-0.5">
                02.
              </span>
              <div>
                <h2 className="font-display text-base font-bold text-white">
                  Revelação lado a lado
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-zinc-400">
                  Quando todos travam o 5º item, os rankings completos aparecem juntos na tela para comparar escolhas geniais e tragédias coletivas.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-[2.25rem_1fr] gap-4">
              <span className="font-mono text-sm font-semibold text-[#F59E0B] tabular-nums pt-0.5">
                03.
              </span>
              <div>
                <h2 className="font-display text-base font-bold text-white">
                  Votação dupla e Sintonia de Grupo
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-zinc-400">
                  Vote no Ranking Mais Sensato (+100 pts) e no Mais Desastroso (+50 pts), além de ganhar bônus automático (+50 pts) ao coincidir com a maioria no 1º ou 5º lugar.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Right column: Profile & Room Entry Card */}
        <section className="lg:col-span-6">
          <div className="rounded-2xl border border-[#2A2F3A] bg-[#181B20] p-6 sm:p-8">
            {initialRoomCode && (
              <div className="mb-6 rounded-xl border border-[#2A2F3A] bg-[#1E2229] px-4 py-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-zinc-400">Convite de sala</p>
                    <p className="mt-0.5 font-mono text-lg font-bold tracking-[0.18em] text-white">
                      {initialRoomCode}
                    </p>
                  </div>
                  {roomPreview && (
                    <div className="text-right text-xs text-zinc-300">
                      {roomPreview.exists ? (
                        <span className="inline-flex items-center gap-1.5 text-[#10B981] font-medium">
                          <Users className="h-3.5 w-3.5" />
                          {roomPreview.playerCount}{' '}
                          {roomPreview.playerCount === 1 ? 'jogador' : 'jogadores'}
                        </span>
                      ) : (
                        <span className="text-[#F59E0B]">Sala não encontrada</span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Mode Segmented Control */}
            <div
              className="grid grid-cols-2 gap-1 rounded-xl bg-[#0F1115] p-1 border border-[#2A2F3A]"
              role="tablist"
              aria-label="Modo de entrada"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'create'}
                onClick={() => {
                  setMode('create');
                  onClearError();
                }}
                className={`min-h-[42px] rounded-lg px-4 py-2 text-sm font-semibold whitespace-nowrap transition-colors ${
                  mode === 'create'
                    ? 'bg-[#1E2229] text-white border border-[#2A2F3A]'
                    : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                }`}
              >
                Criar Sala
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'join'}
                onClick={() => {
                  setMode('join');
                  onClearError();
                }}
                className={`min-h-[42px] rounded-lg px-4 py-2 text-sm font-semibold whitespace-nowrap transition-colors ${
                  mode === 'join'
                    ? 'bg-[#1E2229] text-white border border-[#2A2F3A]'
                    : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                }`}
              >
                Entrar com Código
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-6">
              {/* Nickname + Live Avatar Preview */}
              <div>
                <label
                  htmlFor="nickname-input"
                  className="block text-sm font-medium text-zinc-200"
                >
                  Seu apelido
                </label>
                <div className="mt-2 flex items-center gap-3">
                  <AvatarBadge emoji={avatarEmoji} color={avatarColor} size="md" />
                  <input
                    id="nickname-input"
                    type="text"
                    required
                    minLength={2}
                    maxLength={20}
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (errorMessage) onClearError();
                    }}
                    placeholder="Ex: Dudu, Bia, Capivara..."
                    className="h-11 w-full rounded-xl border border-[#2A2F3A] bg-[#0F1115] px-4 text-base text-white placeholder:text-zinc-500 focus:border-[#10B981] focus:outline-none focus:ring-2 focus:ring-[#10B981]/25 transition-colors"
                  />
                </div>
              </div>

              {/* Room Code input when joining */}
              {mode === 'join' && (
                <div>
                  <label
                    htmlFor="room-code-input"
                    className="block text-sm font-medium text-zinc-200"
                  >
                    Código da sala
                  </label>
                  <input
                    id="room-code-input"
                    type="text"
                    required
                    minLength={4}
                    maxLength={8}
                    value={joinCode}
                    onChange={(e) => {
                      setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''));
                      if (errorMessage) onClearError();
                    }}
                    placeholder="Ex: K7M2P"
                    className="mt-2 h-11 w-full rounded-xl border border-[#2A2F3A] bg-[#0F1115] px-4 font-mono text-base font-semibold tracking-[0.2em] text-white uppercase placeholder:font-sans placeholder:tracking-normal placeholder:font-normal placeholder:text-zinc-500 focus:border-[#10B981] focus:outline-none focus:ring-2 focus:ring-[#10B981]/25 transition-colors"
                  />
                </div>
              )}

              {/* Emoji Picker */}
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-zinc-200">Escolha seu avatar</span>
                  <span className="text-xs text-zinc-500">Emoji + cor</span>
                </div>
                <div className="mt-2.5 grid grid-cols-8 gap-1.5">
                  {AVATAR_EMOJIS.map((emoji) => {
                    const active = avatarEmoji === emoji;
                    return (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => setAvatarEmoji(emoji)}
                        aria-label={`Selecionar avatar ${emoji}`}
                        aria-pressed={active}
                        className={`flex h-11 items-center justify-center rounded-lg border text-xl transition-transform duration-150 ${
                          active
                            ? 'border-[#10B981] bg-[#10B981]/15 scale-105'
                            : 'border-[#2A2F3A] bg-[#0F1115] hover:border-zinc-500'
                        }`}
                      >
                        {emoji}
                      </button>
                    );
                  })}
                </div>

                {/* Color Swatches */}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {AVATAR_COLORS.map((c) => {
                    const active = avatarColor === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setAvatarColor(c.id)}
                        aria-label={`Cor ${c.label}`}
                        aria-pressed={active}
                        className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-transform duration-150 ${
                          active
                            ? 'border-white scale-105'
                            : 'border-[#2A2F3A] hover:border-zinc-500'
                        }`}
                        style={{ backgroundColor: `${c.hex}26` }}
                      >
                        <span
                          className="h-3.5 w-3.5 rounded-full"
                          style={{ backgroundColor: c.hex }}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-4 py-3 text-sm text-[#FCD34D]"
                >
                  {errorMessage}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || !connected || name.trim().length < 2 || (mode === 'join' && joinCode.trim().length < 4)}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#10B981] px-6 py-3 font-display text-base font-bold text-[#071510] transition-colors duration-150 hover:bg-[#0EA472] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
              >
                {mode === 'create' ? (
                  <>
                    <Plus className="h-5 w-5" />
                    {submitting ? 'Criando sala...' : 'Criar Sala Agora'}
                  </>
                ) : (
                  <>
                    {submitting ? 'Entrando...' : 'Entrar na Sala'}
                    <ArrowRight className="h-5 w-5" />
                  </>
                )}
              </button>
            </form>
          </div>
        </section>
      </div>
    </div>
  );
}
