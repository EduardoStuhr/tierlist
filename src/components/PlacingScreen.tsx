import { useState, type DragEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Clock, GripVertical, Lock } from 'lucide-react';
import { SLOT_LABELS, type ClientRoomState } from '../../shared/gameTypes.ts';
import { AvatarBadge } from './AvatarBadge.tsx';

interface PlacingScreenProps {
  room: ClientRoomState;
  remainingMs: number;
  onPlaceItem: (slotIndex: number) => Promise<unknown>;
}

export function PlacingScreen({ room, remainingMs, onPlaceItem }: PlacingScreenProps) {
  const [dragging, setDragging] = useState(false);
  const [dragOverSlot, setDragOverSlot] = useState<number | null>(null);
  const [submittingSlot, setSubmittingSlot] = useState<number | null>(null);

  const me = room.players.find((p) => p.id === room.meId);
  const hasPlaced = me?.hasPlacedCurrent ?? false;
  const canPlace = room.amIParticipating && !hasPlaced && Boolean(room.currentItem);

  const totalMs = room.settings.secondsPerItem * 1000;
  const clampedMs = Math.max(0, Math.min(totalMs, remainingMs));
  const progressRatio = totalMs > 0 ? clampedMs / totalMs : 0;
  const secondsLeft = Math.ceil(clampedMs / 1000);
  const isUrgent = secondsLeft <= 4 && !hasPlaced;

  const connectedPlayers = room.players.filter((p) => p.connected);
  const placedCount = connectedPlayers.filter((p) => p.hasPlacedCurrent).length;

  const handleSelectSlot = async (slotIndex: number) => {
    if (!canPlace || room.myBoard[slotIndex] !== null || submittingSlot !== null) return;
    setSubmittingSlot(slotIndex);
    setDragOverSlot(null);
    setDragging(false);
    try {
      await onPlaceItem(slotIndex);
    } finally {
      setSubmittingSlot(null);
    }
  };

  const handleDragStart = (e: DragEvent<HTMLDivElement>) => {
    if (!canPlace) {
      e.preventDefault();
      return;
    }
    e.dataTransfer.setData('text/plain', String(room.currentItemIndex));
    e.dataTransfer.effectAllowed = 'move';
    setDragging(true);
  };

  const handleDragEnd = () => {
    setDragging(false);
    setDragOverSlot(null);
  };

  const handleSlotDragOver = (e: DragEvent<HTMLButtonElement>, slotIndex: number) => {
    if (!canPlace || room.myBoard[slotIndex] !== null) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverSlot !== slotIndex) {
      setDragOverSlot(slotIndex);
    }
  };

  const handleSlotDrop = (e: DragEvent<HTMLButtonElement>, slotIndex: number) => {
    e.preventDefault();
    setDragOverSlot(null);
    setDragging(false);
    void handleSelectSlot(slotIndex);
  };

  return (
    <div className="mx-auto w-full max-w-[1160px] px-4 py-5 sm:px-6 lg:py-8">
      {/* Top HUD: Theme + Progress + Countdown */}
      <section className="rounded-2xl border border-[#2A2F3A] bg-[#181B20] p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-zinc-400">
              <span className="font-mono text-[#10B981] tabular-nums">
                Rodada {room.roundNumber} de {room.totalRounds}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-zinc-200 tabular-nums">
                Item {room.currentItemIndex + 1} de 5
              </span>
              {room.currentThemeIsCustom && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#F59E0B]">Tema personalizado</span>
                </>
              )}
            </div>
            <h1 className="mt-1.5 font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              {room.currentThemeTitle}
            </h1>
          </div>

          {/* Numeric Server-Synced Timer */}
          <div className="flex items-center justify-between gap-4 sm:justify-end shrink-0">
            <span className="text-xs text-zinc-400 sm:hidden">Tempo restante</span>
            <div
              className={`flex items-center gap-2 font-mono text-2xl font-bold tabular-nums transition-colors ${
                isUrgent ? 'text-[#F59E0B]' : 'text-white'
              }`}
            >
              <Clock className={`h-5 w-5 ${isUrgent ? 'text-[#F59E0B]' : 'text-[#10B981]'}`} />
              <span>{secondsLeft}s</span>
            </div>
          </div>
        </div>

        {/* Compositor-only Countdown Progress Bar */}
        <div
          className="mt-4 h-2 w-full overflow-hidden rounded-full bg-[#0F1115]"
          role="progressbar"
          aria-valuenow={secondsLeft}
          aria-valuemin={0}
          aria-valuemax={room.settings.secondsPerItem}
          aria-label="Tempo restante para posicionar"
        >
          <div
            className={`h-full w-full origin-left rounded-full transition-colors duration-200 ${
              isUrgent ? 'bg-[#F59E0B]' : 'bg-[#10B981]'
            }`}
            style={{
              transform: `scaleX(${progressRatio})`,
              transition: 'transform 100ms linear, background-color 200ms ease',
            }}
          />
        </div>
      </section>

      {/* Main Play Workspace */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left/Top Column: Current Item Spotlight + Peer Status */}
        <div className="lg:col-span-5 space-y-6">
          {/* Spotlight Card */}
          <section className="rounded-2xl border border-[#2A2F3A] bg-[#181B20] p-5 sm:p-6">
            <div className="flex items-center justify-between text-xs font-medium text-zinc-400">
              <span>Item sorteado agora</span>
              <span className="font-mono tabular-nums">
                {room.currentItemIndex + 1}/5
              </span>
            </div>

            {!room.amIParticipating ? (
              <div className="mt-4 rounded-xl border border-[#2A2F3A] bg-[#0F1115] p-6 text-center">
                <p className="font-display text-base font-bold text-white">
                  Rodada em andamento
                </p>
                <p className="mt-1.5 text-sm text-zinc-400">
                  Você entrou no meio desta rodada e participará automaticamente na próxima.
                </p>
              </div>
            ) : (
              <AnimatePresence mode="wait">
                <motion.div
                  key={`${room.roundNumber}-${room.currentItemIndex}-${hasPlaced ? 'locked' : 'open'}`}
                  initial={{ opacity: 0, y: 8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.98 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  className="mt-4"
                >
                  {hasPlaced ? (
                    <div className="rounded-xl border border-[#10B981]/35 bg-[#10B981]/8 p-6 text-center">
                      <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-[#10B981]/20 text-[#10B981]">
                        <Lock className="h-5 w-5" />
                      </div>
                      <p className="mt-3 font-display text-lg font-bold text-white">
                        Posição travada
                      </p>
                      <p className="mt-1 text-sm text-zinc-300">
                        {room.currentItem}
                      </p>
                      <p className="mt-3 text-xs text-zinc-400">
                        Aguardando os demais jogadores ({placedCount} de {connectedPlayers.length}{' '}
                        prontos)
                      </p>
                    </div>
                  ) : (
                    <div
                      draggable={canPlace}
                      onDragStart={handleDragStart}
                      onDragEnd={handleDragEnd}
                      className={`group rounded-xl border p-6 transition-transform duration-150 select-none ${
                        dragging
                          ? 'border-[#10B981] bg-[#1E2229] opacity-75 scale-[0.98]'
                          : 'border-[#10B981]/50 bg-[#0F1115] hover:border-[#10B981] cursor-grab active:cursor-grabbing'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <p className="font-display text-xl font-extrabold leading-snug text-white sm:text-2xl">
                          {room.currentItem}
                        </p>
                        <GripVertical
                          className="h-5 w-5 shrink-0 text-zinc-500 group-hover:text-[#10B981] transition-colors mt-1"
                          aria-hidden="true"
                        />
                      </div>
                      <p className="mt-4 text-xs text-zinc-400">
                        Clique em uma posição livre ou arraste este card. Uma vez posicionado, o slot fica travado.
                      </p>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
            )}
          </section>

          {/* Live Peer Status Strip (no slot leaks!) */}
          <section className="rounded-2xl border border-[#2A2F3A] bg-[#181B20] p-5">
            <div className="flex items-center justify-between border-b border-[#2A2F3A] pb-3">
              <h2 className="font-display text-sm font-bold text-zinc-200">
                Status da sala
              </h2>
              <span className="font-mono text-xs text-zinc-400 tabular-nums">
                {placedCount}/{connectedPlayers.length} prontos
              </span>
            </div>
            <ul className="mt-3 space-y-2.5">
              {room.players.map((player) => (
                <li
                  key={player.id}
                  className="flex items-center justify-between gap-3 text-sm"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AvatarBadge
                      emoji={player.avatarEmoji}
                      color={player.avatarColor}
                      size="xs"
                      dimmed={!player.connected}
                    />
                    <span className="truncate font-medium text-zinc-200">
                      {player.name}
                      {player.id === room.meId && (
                        <span className="ml-1 text-xs text-zinc-500">(Você)</span>
                      )}
                    </span>
                  </div>
                  <div className="shrink-0 text-xs font-medium whitespace-nowrap">
                    {!player.connected ? (
                      <span className="text-zinc-500">Offline</span>
                    ) : player.hasPlacedCurrent ? (
                      <span className="inline-flex items-center gap-1 text-[#10B981]">
                        <Check className="h-3.5 w-3.5" />
                        Já posicionou
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-zinc-400">
                        <Clock className="h-3.5 w-3.5 text-[#F59E0B]" />
                        Pensando...
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* Right/Main Column: 5 Ranked Slots */}
        <section className="lg:col-span-7 rounded-2xl border border-[#2A2F3A] bg-[#181B20] p-5 sm:p-6">
          <div className="flex items-center justify-between border-b border-[#2A2F3A] pb-4">
            <h2 className="font-display text-lg font-bold text-white">Seu ranking secreto</h2>
            <span className="text-xs text-zinc-400">
              1º Melhor · 5º Pior
            </span>
          </div>

          <div className="mt-4 space-y-3">
            {SLOT_LABELS.map((slot) => {
              const entry = room.myBoard[slot.index];
              const isOccupied = entry !== null;
              const isDropTarget = dragOverSlot === slot.index && !isOccupied && canPlace;
              const isFirst = slot.index === 0;
              const isFifth = slot.index === 4;

              return (
                <button
                  key={slot.index}
                  type="button"
                  disabled={!canPlace || isOccupied || submittingSlot !== null}
                  onClick={() => void handleSelectSlot(slot.index)}
                  onDragOver={(e) => handleSlotDragOver(e, slot.index)}
                  onDragLeave={() => {
                    if (dragOverSlot === slot.index) setDragOverSlot(null);
                  }}
                  onDrop={(e) => handleSlotDrop(e, slot.index)}
                  className={`group flex min-h-[68px] w-full items-center justify-between gap-4 rounded-xl border px-4 py-3.5 text-left transition-all duration-150 ${
                    isOccupied
                      ? 'border-[#2A2F3A] bg-[#0F1115] cursor-default'
                      : isDropTarget
                        ? 'border-[#10B981] bg-[#10B981]/15 scale-[1.01]'
                        : canPlace
                          ? 'border-dashed border-[#2A2F3A] bg-[#0F1115]/60 hover:border-[#10B981] hover:bg-[#10B981]/10'
                          : 'border-[#2A2F3A]/70 bg-[#0F1115]/40 cursor-default opacity-65'
                  }`}
                >
                  <div className="flex items-center gap-4 min-w-0">
                    {/* Rank Number Box */}
                    <div
                      className={`flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-lg border font-mono text-sm font-bold tabular-nums ${
                        isFirst
                          ? 'border-[#10B981]/40 bg-[#10B981]/15 text-[#10B981]'
                          : isFifth
                            ? 'border-[#F59E0B]/40 bg-[#F59E0B]/15 text-[#F59E0B]'
                            : 'border-[#2A2F3A] bg-[#181B20] text-zinc-200'
                      }`}
                    >
                      {slot.index + 1}º
                    </div>

                    <div className="min-w-0">
                      <p className="text-xs font-medium text-zinc-400">
                        {slot.rank} · {slot.hint}
                      </p>
                      {isOccupied ? (
                        <motion.p
                          initial={{ opacity: 0, x: -6 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ duration: 0.16 }}
                          className="mt-0.5 text-base font-semibold text-white leading-snug"
                        >
                          {entry.item}
                        </motion.p>
                      ) : (
                        <p
                          className={`mt-0.5 text-sm transition-colors ${
                            isDropTarget
                              ? 'font-semibold text-[#10B981]'
                              : canPlace
                                ? 'text-zinc-500 group-hover:text-zinc-200'
                                : 'text-zinc-600'
                          }`}
                        >
                          {isDropTarget
                            ? 'Solte aqui para travar'
                            : canPlace
                              ? 'Clique ou arraste o item para esta posição'
                              : 'Slot livre'}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Right Status Indicator */}
                  <div className="shrink-0">
                    {isOccupied ? (
                      <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-400">
                        {entry.autoPlaced && (
                          <span className="text-[#F59E0B]">Auto</span>
                        )}
                        <Lock className="h-4 w-4 text-zinc-500" aria-label="Travado" />
                      </div>
                    ) : canPlace ? (
                      <span className="text-xs font-semibold text-[#10B981] opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap hidden sm:inline">
                        Escolher
                      </span>
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
