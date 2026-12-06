import React from 'react';
import { Pause, Play, Shield, Volume2, VolumeX } from 'lucide-react';
import { HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  muted: boolean;
  onTogglePause: () => void;
  onToggleMute: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  muted,
  onTogglePause,
  onToggleMute,
}) => {
  const isPaused = hud.phase === 'PAUSED';

  return (
    <div className="absolute inset-x-0 top-0 z-10 flex items-start justify-between p-4 sm:p-6 pointer-events-none">
      {/* Top-Left Perimeter Telemetry — Clean unboxed typography */}
      <div className="flex flex-col gap-1 text-[#fdf8eb] drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)]">
        <div className="flex items-baseline gap-4">
          <span className="font-mono-tabular text-3xl sm:text-4xl font-bold tracking-tight">
            {hud.score}
          </span>
          <span className="text-xs sm:text-sm text-[#e7dfc8]/80 font-mono-tabular">
            Best {hud.bestScore}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-[#e7dfc8]/90 font-mono-tabular">
          <span>Tail {hud.segments}</span>
          <span aria-hidden="true">·</span>
          <span>Speed {hud.speedMultiplier.toFixed(1)}x</span>
          <span aria-hidden="true">·</span>
          <span>{hud.biomeName}</span>
          {hud.shielded && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-[#6ee7b7] font-semibold">
                <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Shielded</span>
              </span>
            </>
          )}
        </div>
      </div>

      {/* Top-Right Interactive Controls */}
      <div className="flex items-center gap-2 pointer-events-auto">
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          className="flex items-center justify-center w-11 h-11 rounded-lg bg-[#0d1a13]/75 text-[#f5f0e1] border border-[#f5f0e1]/15 hover:bg-[#172b20] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f59e0b]"
        >
          {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
        </button>

        <button
          type="button"
          onClick={onTogglePause}
          aria-label={isPaused ? 'Resume game' : 'Pause game'}
          className="flex items-center justify-center w-11 h-11 rounded-lg bg-[#0d1a13]/75 text-[#f5f0e1] border border-[#f5f0e1]/15 hover:bg-[#172b20] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f59e0b]"
        >
          {isPaused ? <Play className="w-5 h-5" /> : <Pause className="w-5 h-5" />}
        </button>
      </div>
    </div>
  );
};
