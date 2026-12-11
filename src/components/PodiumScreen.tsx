import { useState } from 'react';
import { motion } from 'motion/react';
import { History, RotateCcw, Trophy } from 'lucide-react';
import { SLOT_LABELS, type ClientRoomState } from '../../shared/gameTypes.ts';
import { AvatarBadge } from './AvatarBadge.tsx';

interface PodiumScreenProps {
  room: ClientRoomState;
  onPlayAgain: () => Promise<unknown>;
}

export function PodiumScreen({ room, onPlayAgain }: PodiumScreenProps) {
  const isHost = room.meId === room.hostId;
  const [selectedRoundIdx, setSelectedRoundIdx] = useState(0);
  const [restarting, setRestarting] = useState(false);

  // Aggregate stats per player from round history
  const statsByPlayer = new Map<
    string,
    { sensibleVotes: number; disastrousVotes: number; harmonyPoints: number }
  >();

  for (const round of room.history) {
    for (const row of round.breakdown) {
      const prev = statsByPlayer.get(row.playerId) ?? {
        sensibleVotes: 0,
        disastrousVotes: 0,
        harmonyPoints: 0,
      };
      statsByPlayer.set(row.playerId, {
        sensibleVotes: prev.sensibleVotes + row.sensibleVotes,
        disastrousVotes: prev.disastrousVotes + row.disastrousVotes,
        harmonyPoints: prev.harmonyPoints + row.harmonyPoints,
      });
    }
  }

  const standings = [...room.players].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  const topThree = standings.slice(0, 3);
  const activeHistoryRound = room.history[selectedRoundIdx] ?? room.history[0];

  const handlePlayAgain = async () => {
    if (restarting) return;
    setRestarting(true);
    try {
      await onPlayAgain();
    } finally {
      setRestarting(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 py-6 sm:px-6 lg:py-10 space-y-8">
      {/* Podium Hero Card */}
      <section className="rounded-2xl border border-[#2A2F3A] bg-[#181B20] p-6 sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between border-b border-[#2A2F3A] pb-6">
          <div>
            <p className="text-xs font-medium text-[#10B981]">
              Fim de jogo · {room.history.length}{' '}
              {room.history.length === 1 ? 'rodada concluída' : 'rodadas concluídas'}
            </p>
            <h1 className="mt-1.5 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              {room.isSoloMode ? 'Resumo do Teste Solo' : 'Pódio Final'}
            </h1>
          </div>

          <div className="shrink-0">
            {isHost ? (
              <button
                type="button"
                disabled={restarting}
                onClick={() => void handlePlayAgain()}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#10B981] px-6 py-3 font-display text-sm font-bold text-[#071510] hover:bg-[#0EA472] disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <RotateCcw className="h-4 w-4" />
                {restarting ? 'Reiniciando...' : 'Jogar Novamente'}
              </button>
            ) : (
              <p className="text-sm text-zinc-400">
                Aguardando o anfitrião iniciar uma nova partida...
              </p>
            )}
          </div>
        </div>

        {/* Top 3 Podium Cards */}
        <div
          className={`mt-6 grid grid-cols-1 gap-4 ${
            topThree.length === 1
              ? 'max-w-md'
              : topThree.length === 2
                ? 'sm:grid-cols-2'
                : 'sm:grid-cols-3'
          }`}
        >
          {topThree.map((player, index) => {
            const isChampion = index === 0;
            const stats = statsByPlayer.get(player.id);
            return (
              <motion.div
                key={player.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: index * 0.06 }}
                className={`rounded-2xl border p-5 ${
                  isChampion
                    ? 'border-[#10B981]/60 bg-[#0F1115]'
                    : 'border-[#2A2F3A] bg-[#0F1115]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`font-mono text-sm font-bold tabular-nums ${
                      isChampion
                        ? 'text-[#10B981]'
                        : index === 1
                          ? 'text-zinc-200'
                          : 'text-[#F59E0B]'
                    }`}
                  >
                    {index + 1}º Lugar
                  </span>
                  {isChampion && <Trophy className="h-5 w-5 text-[#F59E0B]" />}
                </div>

                <div className="mt-4 flex items-center gap-3.5">
                  <AvatarBadge
                    emoji={player.avatarEmoji}
                    color={player.avatarColor}
                    size="lg"
                  />
                  <div className="min-w-0">
                    <p className="truncate font-display text-xl font-bold text-white">
                      {player.name}
                    </p>
                    <p className="mt-0.5 font-mono text-lg font-bold text-[#10B981] tabular-nums">
                      {player.score} pts
                    </p>
                  </div>
                </div>

                {!room.isSoloMode && stats && (
                  <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[#2A2F3A] pt-3 text-xs text-zinc-400">
                    <span>{stats.sensibleVotes}× Sensato</span>
                    <span aria-hidden="true">·</span>
                    <span>{stats.disastrousVotes}× Desastroso</span>
                    <span aria-hidden="true">·</span>
                    <span>+{stats.harmonyPoints} Sintonia</span>
                  </div>
                )}
              </motion.div>
            );
          })}
        </div>

        {/* Full Standings Table (when 4+ players) */}
        {standings.length > 3 && (
          <div className="mt-6 border-t border-[#2A2F3A] pt-6 overflow-x-auto">
            <h2 className="font-display text-sm font-bold text-zinc-300 mb-3">
              Classificação geral
            </h2>
            <table className="w-full min-w-[480px] text-left text-sm">
              <thead>
                <tr className="border-b border-[#2A2F3A] text-xs text-zinc-400">
                  <th className="py-2 pr-3 font-medium">Pos.</th>
                  <th className="py-2 px-3 font-medium">Jogador</th>
                  <th className="py-2 px-3 font-medium text-right">Sensato</th>
                  <th className="py-2 px-3 font-medium text-right">Desastroso</th>
                  <th className="py-2 px-3 font-medium text-right">Sintonia</th>
                  <th className="py-2 pl-3 font-medium text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2A2F3A]">
                {standings.map((p, idx) => {
                  const st = statsByPlayer.get(p.id);
                  return (
                    <tr key={p.id}>
                      <td className="py-2.5 pr-3 font-mono text-xs text-zinc-400 tabular-nums">
                        {idx + 1}º
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2.5">
                          <AvatarBadge emoji={p.avatarEmoji} color={p.avatarColor} size="xs" />
                          <span className="font-medium text-white">{p.name}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-zinc-300">
                        {st?.sensibleVotes ?? 0}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-zinc-300">
                        {st?.disastrousVotes ?? 0}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#10B981]">
                        +{st?.harmonyPoints ?? 0}
                      </td>
                      <td className="py-2.5 pl-3 text-right font-mono font-bold tabular-nums text-white">
                        {p.score} pts
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Round-by-Round History Explorer */}
      {room.history.length > 0 && activeHistoryRound && (
        <section className="rounded-2xl border border-[#2A2F3A] bg-[#181B20] p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-[#2A2F3A] pb-4">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-[#10B981]" />
              <h2 className="font-display text-lg font-bold text-white">
                Histórico dos rankings criados
              </h2>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              {room.history.map((round, idx) => (
                <button
                  key={round.roundNumber}
                  type="button"
                  onClick={() => setSelectedRoundIdx(idx)}
                  className={`min-h-[38px] rounded-lg border px-3.5 py-1.5 font-mono text-xs font-semibold tabular-nums whitespace-nowrap transition-colors ${
                    selectedRoundIdx === idx
                      ? 'border-[#10B981] bg-[#10B981]/15 text-[#10B981]'
                      : 'border-[#2A2F3A] bg-[#0F1115] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Rodada {round.roundNumber}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-display text-xl font-bold text-white">
                {activeHistoryRound.themeTitle}
              </h3>
              {activeHistoryRound.isCustomTheme && (
                <span className="text-xs font-medium text-[#F59E0B]">Tema personalizado</span>
              )}
            </div>

            <div
              className={`mt-4 grid grid-cols-1 gap-4 ${
                activeHistoryRound.boards.length === 1
                  ? 'max-w-lg'
                  : 'md:grid-cols-2 xl:grid-cols-3'
              }`}
            >
              {activeHistoryRound.boards.map((board) => {
                const bd = activeHistoryRound.breakdown.find(
                  (r) => r.playerId === board.playerId
                );
                return (
                  <article
                    key={board.playerId}
                    className="rounded-xl border border-[#2A2F3A] bg-[#0F1115] p-4"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-[#2A2F3A] pb-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <AvatarBadge
                          emoji={board.avatarEmoji}
                          color={board.avatarColor}
                          size="xs"
                        />
                        <span className="truncate text-sm font-semibold text-white">
                          {board.playerName}
                        </span>
                      </div>
                      {!activeHistoryRound.isSoloRound && bd && (
                        <span className="shrink-0 font-mono text-xs font-semibold text-[#10B981] tabular-nums">
                          +{bd.totalRoundPoints} pts
                        </span>
                      )}
                    </div>

                    <ol className="mt-3 space-y-1.5">
                      {SLOT_LABELS.map((slot) => {
                        const entry = board.slots[slot.index];
                        return (
                          <li
                            key={slot.index}
                            className="flex items-baseline gap-2.5 text-sm"
                          >
                            <span
                              className={`w-6 shrink-0 font-mono text-xs font-bold tabular-nums ${
                                slot.index === 0
                                  ? 'text-[#10B981]'
                                  : slot.index === 4
                                    ? 'text-[#F59E0B]'
                                    : 'text-zinc-500'
                              }`}
                            >
                              {slot.index + 1}º
                            </span>
                            <span className="text-zinc-200 leading-snug">
                              {entry?.item ?? '—'}
                            </span>
                          </li>
                        );
                      })}
                    </ol>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
