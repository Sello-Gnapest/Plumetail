import React from 'react';
import { Volume2, VolumeX } from 'lucide-react';

interface TitleOverlayProps {
  bestScore: number;
  muted: boolean;
  onStart: () => void;
  onToggleMute: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  bestScore,
  muted,
  onStart,
  onToggleMute,
}) => {
  return (
    <div className="absolute inset-0 z-10 flex flex-col justify-between p-6 sm:p-10 pointer-events-none">
      {/* Subtle scrim on left/center for crisp text legibility without hiding the live forest */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 38% 48%, rgba(12, 26, 19, 0.58) 0%, rgba(12, 26, 19, 0.25) 55%, rgba(12, 26, 19, 0.08) 100%)',
        }}
      />

      {/* Top Perimeter */}
      <div className="relative z-10 flex items-center justify-between">
        <div className="flex items-center gap-3 text-sm text-[#f5f0e1]/80 font-mono-tabular">
          {bestScore > 0 ? (
            <>
              <span>Best {bestScore}</span>
              <span aria-hidden="true">·</span>
              <span>Endless Canopy</span>
            </>
          ) : (
            <span>Endless Canopy</span>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          className="pointer-events-auto flex items-center justify-center w-11 h-11 rounded-lg bg-[#0d1a13]/75 text-[#f5f0e1] border border-[#f5f0e1]/15 hover:bg-[#172b20] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f59e0b]"
        >
          {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
        </button>
      </div>

      {/* Center-Left Hero Title Lockup over calm negative space */}
      <div className="relative z-10 max-w-xl my-auto">
        {/* Bespoke SVG Bird & Plumage Crest Emblem */}
        <div className="mb-4">
          <svg
            width="76"
            height="52"
            viewBox="0 0 76 52"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <path
              d="M6 34C14 27 22 28 29 31C35 20 46 14 58 17L70 21L59 26C56 36 45 42 33 39C25 43 15 43 6 34Z"
              fill="#e04f3d"
            />
            <path
              d="M35 19C29 9 20 6 13 11C21 13 26 17 30 22L35 19Z"
              fill="#f59e0b"
            />
            <path
              d="M42 29C47 32 53 31 57 27C55 34 48 38 40 36L42 29Z"
              fill="#fdf3dc"
            />
            <path d="M58 17L71 21L59 25Z" fill="#fbbf24" />
            <circle cx="53" cy="20" r="2.6" fill="#141a15" />
            <circle cx="53.8" cy="19.2" r="0.9" fill="#ffffff" />
            <path
              d="M4 34C10 29 14 31 18 35C13 38 8 38 4 34Z"
              fill="#f59e0b"
            />
          </svg>
        </div>

        <h1 className="font-display text-5xl sm:text-6xl font-bold tracking-tight text-[#fdf8eb] leading-[1.04] [text-wrap:balance]">
          Plumetail
        </h1>

        <p className="mt-4 text-base sm:text-lg text-[#e7dfc8]/90 leading-relaxed max-w-md">
          Eat woodland fruit to grow your feathered tail. Thread the living canopy as the forest accelerates.
        </p>

        {/* Quiet flat fruit legend */}
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs sm:text-sm text-[#e7dfc8]/80">
          <span className="inline-flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#e11d48]" aria-hidden="true" />
            <span>Berry +1 Tail</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#f59e0b]" aria-hidden="true" />
            <span>Sunpeach +35</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#10b981]" aria-hidden="true" />
            <span>Moonfig +2 &amp; Shield</span>
          </span>
        </div>

        <div className="mt-8 flex items-center gap-4">
          <button
            type="button"
            onClick={onStart}
            className="pointer-events-auto px-7 py-3.5 rounded-lg bg-[#e04f3d] hover:bg-[#c84130] active:translate-y-px text-[#fdf8eb] font-semibold text-base tracking-wide transition-colors cursor-pointer shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fbbf24] whitespace-nowrap shrink-0"
          >
            Start Flight
          </button>
        </div>
      </div>

      {/* Bottom Flat Control Hint Line */}
      <div className="relative z-10 text-xs sm:text-sm text-[#e7dfc8]/75 font-mono-tabular">
        Space / Click Flap · Esc Pause · M Mute
      </div>
    </div>
  );
};
