import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { GameModal } from './components/GameModal';
import { TitleOverlay } from './components/TitleOverlay';
import { soundEngine } from './game/audio';
import { ForestGameEngine } from './game/engine';
import { HudSnapshot } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'TITLE_MENU',
  score: 0,
  bestScore: 0,
  isNewBest: false,
  segments: 3,
  fruitsEaten: 0,
  obstaclesCleared: 0,
  speedMultiplier: 1.0,
  topSpeedMultiplier: 1.0,
  shielded: false,
  biomeName: 'Sunlit Canopy',
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ForestGameEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new ForestGameEngine(canvas, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    engine.startLoop();

    const handleResize = () => {
      engine.resize();
    };

    const handleBlur = () => {
      engine.pauseIfPlaying();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;

      const code = e.code;
      const phase = engine.getPhase();

      if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
        e.preventDefault();
        if (phase === 'PAUSED') return;
        engine.triggerFlap();
        return;
      }

      if (code === 'Enter') {
        if (phase === 'TITLE_MENU' || phase === 'GAME_OVER') {
          e.preventDefault();
          engine.triggerFlap();
        } else if (phase === 'PAUSED') {
          e.preventDefault();
          engine.togglePause();
        }
        return;
      }

      if (code === 'Escape' || code === 'KeyP') {
        if (phase === 'PLAYING' || phase === 'PAUSED') {
          e.preventDefault();
          engine.togglePause();
        }
        return;
      }

      if (code === 'KeyM') {
        e.preventDefault();
        setMuted(soundEngine.toggleMute());
      }
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('keydown', handleKeyDown);
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const handleCanvasPointerDown = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const engine = engineRef.current;
    if (!engine) return;
    if (engine.getPhase() === 'PLAYING') {
      engine.triggerFlap();
    }
  }, []);

  const handleStart = useCallback(() => {
    engineRef.current?.startNewGame();
  }, []);

  const handleTogglePause = useCallback(() => {
    engineRef.current?.togglePause();
  }, []);

  const handleReturnTitle = useCallback(() => {
    engineRef.current?.returnToTitle();
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted(soundEngine.toggleMute());
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0e1b14]">
      <canvas
        ref={canvasRef}
        onPointerDown={handleCanvasPointerDown}
        className="block w-full h-full cursor-pointer"
        aria-label="Plumetail game canvas"
      />

      {hud.phase === 'TITLE_MENU' ? (
        <TitleOverlay
          bestScore={hud.bestScore}
          muted={muted}
          onStart={handleStart}
          onToggleMute={handleToggleMute}
        />
      ) : (
        <GameHud
          hud={hud}
          muted={muted}
          onTogglePause={handleTogglePause}
          onToggleMute={handleToggleMute}
        />
      )}

      <GameModal
        hud={hud}
        onResume={handleTogglePause}
        onRestart={handleStart}
        onReturnTitle={handleReturnTitle}
      />
    </main>
  );
}
