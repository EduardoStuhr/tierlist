import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Award,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  Sparkles,
  ThumbsUp,
} from 'lucide-react';
import {
  SLOT_LABELS,
  type ClientRoomState,
  type PlayerVote,
  type RevealedBoard,
} from '../../shared/gameTypes.ts';
import { AvatarBadge } from './AvatarBadge.tsx';

interface RevealVoteScreenProps {
  room: ClientRoomState;
  remainingMs: number;
  errorMessage: string | null;
  onSubmitVote: (vote: PlayerVote) => Promise<unknown>;
  onNextRound: () => Promise<unknown>;
}

const VOTE_TOTAL_MS = 30_000;

export function RevealVoteScreen({
  room,
  remainingMs,
  errorMessage,
  onSubmitVote,
  onNextRound,
}: RevealVoteScreenProps) {
  const isHost = room.meId === room.hostId;
  const isResults = room.phase === 'ROUND_RESULTS';
  const isFinalRound = room.roundNumber >= room.totalRounds;

  const [sensibleId, setSensibleId] = useState<string>(room.myVote?.sensibleId ?? '');
  const [disastrousId, setDisastrousId] = useState<string>(room.myVote?.disastrousId ?? '');
  const [submittingVote, setSubmittingVote] = useState(false);
  const [mobileIndex, setMobileIndex] = useState(0);

  // Sync local selection when phase/round resets
  useEffect(() => {
    setSensibleId(room.myVote?.sensibleId ?? '');
    setDisastrousId(room.myVote?.disastrousId ?? '');
  }, [room.roundNumber, room.myVote?.sensibleId, room.myVote?.disastrousId]);

  useEffect(() => {
    setMobileIndex(0);
  }, [room.roundNumber, room.phase]);

  const boards = room.revealedBoards;
  const consensus = room.consensus;
  const hasVoted = room.myVote !== null;
  const canVote = !isResults && !room.isSoloMode && room.amIParticipating;

  const clampedMs = Math.max(0, Math.min(VOTE_TOTAL_MS, remainingMs));
  const progressRatio = clampedMs / VOTE_TOTAL_MS;
  const secondsLeft = Math.ceil(clampedMs / 1000);
  const isUrgent = secondsLeft <= 6 && !hasVoted;

  const votingPlayers = room.players.filter((p) => p.connected);
  const votedCount = votingPlayers.filter((p) => p.hasVoted).length;

  const handleConfirmVote = async () => {
    if (!sensibleId || !disastrousId || submittingVote) return;
    setSubmittingVote(true);
    try {
      await onSubmitVote({ sensibleId, disastrousId });
    } finally {
      setSubmittingVote(false);
    }
  };

  const renderBoardCard = (board: RevealedBoard) => {
    const isMe = board.playerId === room.meId;
    const isSensiblePick = sensibleId === board.playerId;
    const isDisastrousPick = disastrousId === board.playerId;
    const matchedFirst = consensus?.firstPlacePlayerIds.includes(board.playerId) ?? false;
    const matchedFifth = consensus?.fifthPlacePlayerIds.includes(board.playerId) ?? false;

    const roundBreakdown = isResults
      ? room.lastRoundResult?.breakdown.find((b) => b.playerId === board.playerId)
      : undefined;

    return (
      <motion.article
        key={board.playerId}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className={`flex flex-col rounded-2xl border bg-[#181B20] p-5 ${
          isSensiblePick && canVote
            ? 'border-[#10B981]'
            : isDisastrousPick && canVote
              ? 'border-[#F59E0B]'
              : 'border-[#2A2F3A]'
        }`}
      >
        {/* Card Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#2A2F3A] pb-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <AvatarBadge emoji={board.avatarEmoji} color={board.avatarColor} size="sm" />
            <div className="min-w-0">
              <h3 className="truncate font-display text-base font-bold text-white">
                {board.playerName}
                {isMe && <span className="ml-1.5 font-sans text-xs font-normal text-zinc-400">(Você)</span>}
              </h3>
              {(matchedFirst || matchedFifth) && (
                <p className="mt-0.5 text-xs font-medium text-[#10B981]">
                  Sintonia de Grupo (+{(matchedFirst ? 50 : 0) + (matchedFifth ? 50 : 0)} pts)
                </p>
              )}
            </div>
          </div>

          {roundBreakdown && (
            <div className="text-right shrink-0">
              <p className="font-mono text-sm font-bold text-[#10B981] tabular-nums">
                +{roundBreakdown.totalRoundPoints} pts
              </p>
              <p className="font-mono text-[11px] text-zinc-400 tabular-nums">
                Total: {roundBreakdown.cumulativeScore}
              </p>
            </div>
          )}
        </div>

        {/* 1st to 5th Slots */}
        <ol className="mt-3.5 flex-1 space-y-2">
          {SLOT_LABELS.map((slot) => {
            const entry = board.slots[slot.index];
            const isHarmonyHit =
              (slot.index === 0 && matchedFirst) || (slot.index === 4 && matchedFifth);

            return (
              <li
                key={slot.index}
                className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 ${
                  isHarmonyHit
                    ? 'border-[#10B981]/45 bg-[#10B981]/10'
                    : 'border-[#2A2F3A] bg-[#0F1115]'
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md font-mono text-xs font-bold tabular-nums ${
                    slot.index === 0
                      ? 'bg-[#10B981]/20 text-[#10B981]'
                      : slot.index === 4
                        ? 'bg-[#F59E0B]/20 text-[#F59E0B]'
                        : 'bg-[#181B20] text-zinc-300'
                  }`}
                >
                  {slot.index + 1}º
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-zinc-100 leading-snug">
                    {entry?.item ?? '—'}
                  </p>
                  {(entry?.autoPlaced || isHarmonyHit) && (
                    <p className="mt-0.5 text-[11px] text-zinc-400">
                      {isHarmonyHit && (
                        <span className="text-[#10B981] font-medium">Sintonia +50 pts</span>
                      )}
                      {isHarmonyHit && entry?.autoPlaced && ' · '}
                      {entry?.autoPlaced && <span className="text-[#F59E0B]">Alocado no tempo</span>}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>

        {/* Voting Buttons (only on other players' cards during REVEAL_VOTE) */}
        {canVote && (
          <div className="mt-4 border-t border-[#2A2F3A] pt-3.5">
            {isMe ? (
              <p className="py-1.5 text-center text-xs text-zinc-500">
                Seu ranking · Você não pode votar em si mesmo
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={hasVoted}
                  onClick={() => setSensibleId(board.playerId)}
                  className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    isSensiblePick
                      ? 'border-[#10B981] bg-[#10B981] text-[#071510]'
                      : 'border-[#2A2F3A] bg-[#0F1115] text-zinc-200 hover:border-[#10B981] hover:text-[#10B981]'
                  } disabled:cursor-default disabled:opacity-75`}
                >
                  <ThumbsUp className="h-3.5 w-3.5 shrink-0" />
                  Mais Sensato
                </button>
                <button
                  type="button"
                  disabled={hasVoted}
                  onClick={() => setDisastrousId(board.playerId)}
                  className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    isDisastrousPick
                      ? 'border-[#F59E0B] bg-[#F59E0B] text-[#1C1202]'
                      : 'border-[#2A2F3A] bg-[#0F1115] text-zinc-200 hover:border-[#F59E0B] hover:text-[#F59E0B]'
                  } disabled:cursor-default disabled:opacity-75`}
                >
                  <Flame className="h-3.5 w-3.5 shrink-0" />
                  Mais Desastroso
                </button>
              </div>
            )}
          </div>
        )}
      </motion.article>
    );
  };

  const sensibleTargetName = boards.find((b) => b.playerId === sensibleId)?.playerName;
  const disastrousTargetName = boards.find((b) => b.playerId === disastrousId)?.playerName;

  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 py-5 pb-28 sm:px-6 lg:py-8">
      {/* Phase Header */}
      <section className="rounded-2xl border border-[#2A2F3A] bg-[#181B20] p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-medium text-zinc-400">
              <span className="font-mono text-[#10B981] tabular-nums">
                Rodada {room.roundNumber} de {room.totalRounds}
              </span>
              <span className="mx-2" aria-hidden="true">
                ·
              </span>
              <span>
                {isResults
                  ? 'Resultado da rodada'
                  : room.isSoloMode
                    ? 'Revelação do ranking (Teste solo)'
                    : 'Revelação e votação'}
              </span>
            </p>
            <h1 className="mt-1.5 font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              {room.currentThemeTitle}
            </h1>
          </div>

          {!isResults && !room.isSoloMode && (
            <div className="flex items-center gap-2 font-mono text-2xl font-bold tabular-nums shrink-0">
              <Clock className={`h-5 w-5 ${isUrgent ? 'text-[#F59E0B]' : 'text-[#10B981]'}`} />
              <span className={isUrgent ? 'text-[#F59E0B]' : 'text-white'}>{secondsLeft}s</span>
            </div>
          )}

          {(isResults || room.isSoloMode) && (
            <div className="shrink-0">
              {isHost ? (
                <button
                  type="button"
                  onClick={() => void onNextRound()}
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#10B981] px-5 py-2.5 font-display text-sm font-bold text-[#071510] hover:bg-[#0EA472] transition-colors whitespace-nowrap"
                >
                  {isFinalRound ? 'Ver Pódio Final' : 'Próxima Rodada'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <p className="text-sm text-zinc-400">
                  Aguardando o anfitrião avançar...
                </p>
              )}
            </div>
          )}
        </div>

        {/* 30s Voting Progress Bar */}
        {!isResults && !room.isSoloMode && (
          <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-[#0F1115]">
            <div
              className={`h-full w-full origin-left rounded-full ${
                isUrgent ? 'bg-[#F59E0B]' : 'bg-[#10B981]'
              }`}
              style={{
                transform: `scaleX(${progressRatio})`,
                transition: 'transform 100ms linear, background-color 200ms ease',
              }}
            />
          </div>
        )}

        {/* Group Consensus Banner */}
        {consensus && (consensus.firstPlaceItem || consensus.fifthPlaceItem) && (
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-[#2A2F3A] pt-4 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#10B981]">
              <Sparkles className="h-4 w-4" />
              Sintonia de Grupo (+50 pts):
            </span>
            {consensus.firstPlaceItem && (
              <span className="text-zinc-200">
                Maioria no 1º:{' '}
                <strong className="font-semibold text-white">{consensus.firstPlaceItem}</strong> (
                {consensus.firstPlacePlayerIds.length} jogadores)
              </span>
            )}
            {consensus.fifthPlaceItem && (
              <span className="text-zinc-200">
                Maioria no 5º:{' '}
                <strong className="font-semibold text-white">{consensus.fifthPlaceItem}</strong> (
                {consensus.fifthPlacePlayerIds.length} jogadores)
              </span>
            )}
          </div>
        )}

        {room.isSoloMode && (
          <p className="mt-4 border-t border-[#2A2F3A] pt-3.5 text-xs text-zinc-400">
            Modo teste solo ativo: a votação entre amigos é pulada automaticamente. Avance quando estiver pronto.
          </p>
        )}
      </section>

      {errorMessage && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-4 py-3 text-sm text-[#FCD34D]"
        >
          {errorMessage}
        </div>
      )}

      {/* Round Results Scoreboard Breakdown */}
      {isResults && room.lastRoundResult && (
        <section className="mt-6 rounded-2xl border border-[#2A2F3A] bg-[#181B20] p-5 sm:p-6">
          <div className="flex items-center gap-2 border-b border-[#2A2F3A] pb-3.5">
            <Award className="h-4 w-4 text-[#F59E0B]" />
            <h2 className="font-display text-lg font-bold text-white">
              Pontuação da rodada {room.lastRoundResult.roundNumber}
            </h2>
          </div>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="border-b border-[#2A2F3A] text-xs text-zinc-400">
                  <th className="py-2.5 pr-4 font-medium">Jogador</th>
                  <th className="py-2.5 px-3 font-medium text-right">Sensato (+100)</th>
                  <th className="py-2.5 px-3 font-medium text-right">Desastroso (+50)</th>
                  <th className="py-2.5 px-3 font-medium text-right">Sintonia (+50)</th>
                  <th className="py-2.5 px-3 font-medium text-right">Rodada</th>
                  <th className="py-2.5 pl-3 font-medium text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2A2F3A]">
                {room.lastRoundResult.breakdown.map((row) => (
                  <tr key={row.playerId}>
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2.5">
                        <AvatarBadge
                          emoji={row.avatarEmoji}
                          color={row.avatarColor}
                          size="xs"
                        />
                        <span className="font-semibold text-white">{row.playerName}</span>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-zinc-200">
                      {row.sensibleVotes > 0 ? `+${row.sensiblePoints}` : '—'}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-zinc-200">
                      {row.disastrousVotes > 0 ? `+${row.disastrousPoints}` : '—'}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#10B981]">
                      {row.harmonyPoints > 0 ? `+${row.harmonyPoints}` : '—'}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold tabular-nums text-[#10B981]">
                      +{row.totalRoundPoints}
                    </td>
                    <td className="py-3 pl-3 text-right font-mono font-bold tabular-nums text-white">
                      {row.cumulativeScore}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Rankings Comparison: Mobile Carousel (< md) */}
      {boards.length > 0 && (
        <div className="mt-6 md:hidden">
          {boards.length > 1 && (
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {boards.map((b, idx) => (
                  <button
                    key={b.playerId}
                    type="button"
                    onClick={() => setMobileIndex(idx)}
                    className={`min-h-[38px] rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                      mobileIndex === idx
                        ? 'border-[#10B981] bg-[#10B981]/15 text-white'
                        : 'border-[#2A2F3A] bg-[#181B20] text-zinc-400'
                    }`}
                  >
                    {b.avatarEmoji} {b.playerName}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setMobileIndex((i) => (i - 1 + boards.length) % boards.length)
                  }
                  aria-label="Ranking anterior"
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#2A2F3A] bg-[#181B20] text-zinc-200"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setMobileIndex((i) => (i + 1) % boards.length)}
                  aria-label="Próximo ranking"
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#2A2F3A] bg-[#181B20] text-zinc-200"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {renderBoardCard(boards[Math.min(mobileIndex, boards.length - 1)])}
        </div>
      )}

      {/* Rankings Comparison: Desktop Grid (md+) */}
      <div
        className={`mt-6 hidden md:grid gap-5 ${
          boards.length === 1
            ? 'md:grid-cols-1 max-w-xl mx-auto'
            : boards.length === 2
              ? 'md:grid-cols-2'
              : 'md:grid-cols-2 xl:grid-cols-3'
        }`}
      >
        {boards.map((board) => renderBoardCard(board))}
      </div>

      {/* Compact Bottom Vote Confirmation Bar (only during active multiplayer voting) */}
      {canVote && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#2A2F3A] bg-[#0F1115]/95 backdrop-blur-sm">
          <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs sm:text-sm">
              <span className="text-zinc-300">
                Mais Sensato (+100):{' '}
                <strong className="font-semibold text-[#10B981]">
                  {sensibleTargetName ?? 'Selecione um jogador'}
                </strong>
              </span>
              <span className="text-zinc-300">
                Mais Desastroso (+50):{' '}
                <strong className="font-semibold text-[#F59E0B]">
                  {disastrousTargetName ?? 'Selecione um jogador'}
                </strong>
              </span>
            </div>

            {hasVoted ? (
              <div className="inline-flex min-h-[42px] items-center gap-2 text-xs font-semibold text-[#10B981] sm:text-sm whitespace-nowrap">
                <Check className="h-4 w-4" />
                Voto enviado · {votedCount} de {votingPlayers.length} votaram
              </div>
            ) : (
              <button
                type="button"
                disabled={!sensibleId || !disastrousId || submittingVote}
                onClick={() => void handleConfirmVote()}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#10B981] px-5 py-2.5 font-display text-sm font-bold text-[#071510] hover:bg-[#0EA472] disabled:cursor-not-allowed disabled:opacity-45 transition-colors whitespace-nowrap"
              >
                <Check className="h-4 w-4" />
                {submittingVote ? 'Enviando...' : 'Confirmar Votos'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
