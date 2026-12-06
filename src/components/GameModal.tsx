import React from 'react';
import { HudSnapshot } from '../game/types';

interface GameModalProps {
  hud: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
}

export const GameModal: React.FC<GameModalProps> = ({
  hud,
  onResume,
  onRestart,
  onReturnTitle,
}) => {
  const isPaused = hud.phase === 'PAUSED';
  const isGameOver = hud.phase === 'GAME_OVER';

  if (!isPaused && !isGameOver) return null;

  return (
    <div
      className="absolute inset-0 z-20 flex items-center justify-center p-4 bg-[#08120d]/70"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-heading"
    >
      <div className="w-full max-w-md rounded-xl bg-[#112018] border border-[#f5f0e1]/15 p-6 sm:p-8 shadow-2xl text-[#fdf8eb]">
        {isPaused ? (
          <>
            <h2 id="modal-heading" className="font-display text-3xl font-bold tracking-tight">
              Flight Paused
            </h2>
            <p className="mt-2 text-sm text-[#e7dfc8]/80">
              Take a breath in the canopy. Press Esc or Resume when ready.
            </p>

            <div className="mt-6 grid grid-cols-3 gap-4 border-y border-[#f5f0e1]/10 py-4 font-mono-tabular">
              <div>
                <div className="text-xs text-[#e7dfc8]/65">Score</div>
                <div className="mt-0.5 text-xl font-bold">{hud.score}</div>
              </div>
              <div>
                <div className="text-xs text-[#e7dfc8]/65">Tail</div>
                <div className="mt-0.5 text-xl font-bold">{hud.segments}</div>
              </div>
              <div>
                <div className="text-xs text-[#e7dfc8]/65">Speed</div>
                <div className="mt-0.5 text-xl font-bold">{hud.speedMultiplier.toFixed(1)}x</div>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onResume}
                className="flex-1 px-5 py-3 rounded-lg bg-[#e04f3d] hover:bg-[#c84130] text-[#fdf8eb] font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fbbf24]"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="px-4 py-3 rounded-lg bg-[#1a2f24] hover:bg-[#233d2f] text-[#f5f0e1] font-medium text-sm border border-[#f5f0e1]/12 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Restart
              </button>
              <button
                type="button"
                onClick={onReturnTitle}
                className="px-4 py-3 rounded-lg bg-transparent hover:bg-[#1a2f24] text-[#e7dfc8]/80 font-medium text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Title
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-baseline justify-between gap-4">
              <h2 id="modal-heading" className="font-display text-3xl font-bold tracking-tight">
                Flight Ended
              </h2>
              {hud.isNewBest && hud.score > 0 && (
                <span className="text-xs font-mono-tabular font-bold text-[#fbbf24]">
                  New Best
                </span>
              )}
            </div>

            <div className="mt-5 flex items-baseline gap-4">
              <span className="font-mono-tabular text-5xl font-bold text-[#fdf8eb]">
                {hud.score}
              </span>
              <span className="text-sm font-mono-tabular text-[#e7dfc8]/75">
                Best {hud.bestScore}
              </span>
            </div>

            <div className="mt-6 grid grid-cols-3 gap-4 border-y border-[#f5f0e1]/10 py-4 font-mono-tabular">
              <div>
                <div className="text-xs text-[#e7dfc8]/65">Tail Length</div>
                <div className="mt-0.5 text-lg font-bold">{hud.segments}</div>
              </div>
              <div>
                <div className="text-xs text-[#e7dfc8]/65">Fruits Eaten</div>
                <div className="mt-0.5 text-lg font-bold">{hud.fruitsEaten}</div>
              </div>
              <div>
                <div className="text-xs text-[#e7dfc8]/65">Top Speed</div>
                <div className="mt-0.5 text-lg font-bold">{hud.topSpeedMultiplier.toFixed(1)}x</div>
              </div>
            </div>

            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                onClick={onRestart}
                className="flex-1 px-6 py-3 rounded-lg bg-[#e04f3d] hover:bg-[#c84130] text-[#fdf8eb] font-semibold text-base transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fbbf24]"
              >
                Fly Again
              </button>
              <button
                type="button"
                onClick={onReturnTitle}
                className="px-5 py-3 rounded-lg bg-[#1a2f24] hover:bg-[#233d2f] text-[#f5f0e1] font-medium text-sm border border-[#f5f0e1]/12 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Title Screen
              </button>
            </div>

            <p className="mt-4 text-xs text-[#e7dfc8]/60 font-mono-tabular">
              Press Space or Enter to fly again
            </p>
          </>
        )}
      </div>
    </div>
  );
};
