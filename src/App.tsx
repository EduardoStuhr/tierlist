/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AnimatePresence, motion } from 'motion/react';
import { LogOut, WifiOff } from 'lucide-react';
import { useGameRoom } from './hooks/useGameRoom.ts';
import { EntryScreen } from './components/EntryScreen.tsx';
import { LobbyScreen } from './components/LobbyScreen.tsx';
import { PlacingScreen } from './components/PlacingScreen.tsx';
import { RevealVoteScreen } from './components/RevealVoteScreen.tsx';
import { PodiumScreen } from './components/PodiumScreen.tsx';

export default function App() {
  const {
    connected,
    isReconnecting,
    roomState,
    urlRoomCode,
    remainingMs,
    errorMessage,
    clearError,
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
  } = useGameRoom();

  return (
    <div className="min-h-screen flex flex-col bg-[#0F1115] text-[#F3F4F6]">
      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 border-b border-[#2A2F3A] bg-[#0F1115]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 w-full max-w-[1200px] items-center justify-between gap-6 px-4 sm:px-6">
          {/* Zone 1: Single-line brand wordmark */}
          <span className="font-display text-base font-extrabold tracking-tight text-white whitespace-nowrap shrink-0">
            Tier List às Cegas
          </span>

          {/* Zone 2: Quiet room metadata when inside a room */}
          <div className="hidden sm:flex items-center gap-2 text-xs text-zinc-400 truncate">
            {roomState ? (
              <>
                <span className="font-mono font-semibold text-zinc-200 tracking-wider">
                  Sala {roomState.code}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {roomState.phase === 'LOBBY'
                    ? 'Sala de espera'
                    : roomState.phase === 'GAME_OVER'
                      ? 'Pódio final'
                      : `Rodada ${roomState.roundNumber} de ${roomState.totalRounds}`}
                </span>
              </>
            ) : (
              <span>Ranking Secreto em Tempo Real</span>
            )}
          </div>

          {/* Zone 3: Single contextual action */}
          <div className="flex items-center shrink-0">
            {roomState ? (
              <button
                type="button"
                onClick={() => void leaveRoom()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#2A2F3A] bg-[#181B20] px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-500 hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sair da sala
              </button>
            ) : (
              <span className="text-xs font-medium text-zinc-500 whitespace-nowrap shrink-0">
                PT-BR
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Real WebSocket Disconnect Banner (only shown if actually disconnected) */}
      {!connected && (
        <div
          role="status"
          className="border-b border-[#F59E0B]/30 bg-[#F59E0B]/10 px-4 py-2 text-center text-xs font-medium text-[#FCD34D]"
        >
          <span className="inline-flex items-center gap-2">
            <WifiOff className="h-3.5 w-3.5" />
            Conexão instável. Tentando reconectar automaticamente...
          </span>
        </div>
      )}

      {/* Main Content View */}
      <main className="flex-1">
        {!roomState ? (
          <EntryScreen
            initialRoomCode={urlRoomCode}
            connected={connected}
            isReconnecting={isReconnecting}
            errorMessage={errorMessage}
            onClearError={clearError}
            onCreateRoom={createRoom}
            onJoinRoom={joinRoom}
          />
        ) : roomState.phase === 'LOBBY' ? (
          <LobbyScreen
            room={roomState}
            errorMessage={errorMessage}
            onUpdateSettings={updateSettings}
            onAddCustomTheme={addCustomTheme}
            onRemoveCustomTheme={removeCustomTheme}
            onStartGame={startGame}
            onNotify={showToast}
          />
        ) : roomState.phase === 'PLACING' ? (
          <PlacingScreen
            room={roomState}
            remainingMs={remainingMs}
            onPlaceItem={placeItem}
          />
        ) : roomState.phase === 'REVEAL_VOTE' || roomState.phase === 'ROUND_RESULTS' ? (
          <RevealVoteScreen
            room={roomState}
            remainingMs={remainingMs}
            errorMessage={errorMessage}
            onSubmitVote={submitVote}
            onNextRound={nextRound}
          />
        ) : (
          <PodiumScreen room={roomState} onPlayAgain={playAgain} />
        )}
      </main>

      {/* Subtle Toast Notifications */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.18 }}
            role="status"
            className="fixed bottom-5 right-5 z-50 max-w-sm rounded-xl border border-[#2A2F3A] bg-[#1E2229] px-4 py-3 text-sm font-medium text-white shadow-xl"
          >
            {toastMessage}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
