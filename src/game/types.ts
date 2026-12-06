export type GamePhase = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type FruitKind = 'BERRY' | 'SUNPEACH' | 'MOONFIG';

export type ObstacleKind = 'TRUNK_PAIR' | 'SWAYING_VINE' | 'SPLIT_CANOPY';

export interface TrailPoint {
  x: number;
  y: number;
}

export interface DigestionPulse {
  dist: number;
  color: string;
}

export interface Obstacle {
  id: number;
  kind: ObstacleKind;
  x: number;
  width: number;
  gapY: number;
  gapHeight: number;
  /** Used for SPLIT_CANOPY middle island */
  islandHeight: number;
  /** Used for SWAYING_VINE oscillation */
  swayAmp: number;
  swaySpeed: number;
  swayPhase: number;
  currentGapY: number;
  passed: boolean;
  seed: number;
}

export interface FlyingHazard {
  id: number;
  x: number;
  y: number;
  baseY: number;
  radius: number;
  speedMult: number;
  bobAmp: number;
  bobSpeed: number;
  phase: number;
  telegraphTimer: number;
  maxTelegraph: number;
  active: boolean;
}

export interface Fruit {
  id: number;
  kind: FruitKind;
  x: number;
  y: number;
  baseY: number;
  radius: number;
  bobPhase: number;
  collected: boolean;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  color: string;
  rotation: number;
  vRot: number;
  shape: 'circle' | 'leaf' | 'spark';
}

export interface FloatingPopup {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  score: number;
  bestScore: number;
  isNewBest: boolean;
  segments: number;
  fruitsEaten: number;
  obstaclesCleared: number;
  speedMultiplier: number;
  topSpeedMultiplier: number;
  shielded: boolean;
  biomeName: string;
}
