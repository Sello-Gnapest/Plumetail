import { soundEngine } from './audio';
import { BIOMES, BiomePalette, interpolateBiome } from './biomes';
import {
  DigestionPulse,
  FloatingPopup,
  FlyingHazard,
  Fruit,
  FruitKind,
  GamePhase,
  HudSnapshot,
  Obstacle,
  ObstacleKind,
  Particle,
  TrailPoint,
} from './types';

const LOGICAL_HEIGHT = 720;
const GROUND_HEIGHT = 58;
const BASE_SCROLL_SPEED = 248;
const MAX_SCROLL_SPEED = 545;
const GRAVITY = 1660;
const FLAP_IMPULSE = -495;
const MAX_FALL_SPEED = 690;
const SEGMENT_SPACING = 17;
const INITIAL_SEGMENTS = 3;
const BEST_SCORE_KEY = 'plumetail_best_score_v1';

interface SampledSegment {
  x: number;
  y: number;
  angle: number;
  dist: number;
}

interface BgMote {
  x: number;
  y: number;
  r: number;
  speed: number;
  phase: number;
}

interface BgTree {
  x: number;
  w: number;
  h: number;
  crownR: number;
  seed: number;
}

export class ForestGameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private onHudChange: (snapshot: HudSnapshot) => void;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private logicalWidth = 1280;
  private viewWidth = 1280;
  private viewHeight = 720;
  private dpr = 1;

  // Game phase & stats
  private phase: GamePhase = 'TITLE_MENU';
  private score = 0;
  private bestScore = 0;
  private isNewBest = false;
  private fruitsEaten = 0;
  private obstaclesCleared = 0;
  private segmentCount = INITIAL_SEGMENTS;
  private scrollSpeed = BASE_SCROLL_SPEED;
  private topSpeedMultiplier = 1.0;
  private worldTime = 0;
  private distanceTraveled = 0;

  // Bird state
  private birdX = 240;
  private birdY = 330;
  private birdVy = 0;
  private birdPitch = 0;
  private wingPhase = 0;
  private flapTimer = 0;
  private squashX = 1;
  private squashY = 1;
  private flapBufferTimer = 0;
  private shielded = false;
  private invulnTimer = 0;
  private hitFlashTimer = 0;

  // Juice / camera
  private hitstopTimer = 0;
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private gameOverCooldown = 0;

  // Trail & digestion
  private trail: TrailPoint[] = [];
  private sampledSegments: SampledSegment[] = [];
  private digestPulses: DigestionPulse[] = [];

  // Entities
  private nextEntityId = 1;
  private obstacles: Obstacle[] = [];
  private fruits: Fruit[] = [];
  private hazards: FlyingHazard[] = [];
  private lastGapY = 330;
  private spawnAccumX = 0;
  private nextSpawnGapX = 390;
  private hazardCooldown = 5.5;

  // Pooled particles & popups
  private particlePool: Particle[] = [];
  private popupPool: FloatingPopup[] = [];

  // Parallax scenery
  private farTrees: BgTree[] = [];
  private midTrees: BgTree[] = [];
  private motes: BgMote[] = [];

  // Throttled HUD sync
  private lastHudEmitTime = 0;
  private hudDirty = true;

  constructor(canvas: HTMLCanvasElement, onHudChange: (snapshot: HudSnapshot) => void) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;
    this.onHudChange = onHudChange;

    try {
      const saved = localStorage.getItem(BEST_SCORE_KEY);
      this.bestScore = saved ? Math.max(0, parseInt(saved, 10) || 0) : 0;
    } catch {
      this.bestScore = 0;
    }

    // Pre-allocate particle and popup pools
    for (let i = 0; i < 160; i++) {
      this.particlePool.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 4,
        alpha: 1,
        life: 0,
        maxLife: 1,
        color: '#ffffff',
        rotation: 0,
        vRot: 0,
        shape: 'circle',
      });
    }
    for (let i = 0; i < 24; i++) {
      this.popupPool.push({
        active: false,
        x: 0,
        y: 0,
        vy: -48,
        text: '',
        color: '#ffffff',
        life: 0,
        maxLife: 0.9,
      });
    }

    this.resize();
    this.initScenery();
    this.resetWorldForTitle();
    this.emitHud(true);
  }

  public startLoop(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);

      this.update(dt, now);
      this.render();

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    this.viewWidth = Math.max(320, rect.width || window.innerWidth);
    this.viewHeight = Math.max(320, rect.height || window.innerHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.round(this.viewWidth * this.dpr);
    this.canvas.height = Math.round(this.viewHeight * this.dpr);

    const scale = this.viewHeight / LOGICAL_HEIGHT;
    this.logicalWidth = this.viewWidth / scale;
    this.birdX = Math.max(130, Math.min(280, this.logicalWidth * 0.25));
  }

  private initScenery(): void {
    this.farTrees = [];
    this.midTrees = [];
    this.motes = [];

    const span = Math.max(1800, this.logicalWidth + 500);
    for (let x = -100; x < span; x += 68 + Math.random() * 44) {
      this.farTrees.push({
        x,
        w: 28 + Math.random() * 24,
        h: 190 + Math.random() * 190,
        crownR: 48 + Math.random() * 38,
        seed: Math.random() * 10,
      });
    }
    for (let x = -120; x < span; x += 110 + Math.random() * 70) {
      this.midTrees.push({
        x,
        w: 36 + Math.random() * 34,
        h: 260 + Math.random() * 220,
        crownR: 68 + Math.random() * 44,
        seed: Math.random() * 10,
      });
    }
    for (let i = 0; i < 36; i++) {
      this.motes.push({
        x: Math.random() * span,
        y: 60 + Math.random() * (LOGICAL_HEIGHT - GROUND_HEIGHT - 100),
        r: 1.6 + Math.random() * 2.4,
        speed: 14 + Math.random() * 24,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private resetWorldForTitle(): void {
    this.phase = 'TITLE_MENU';
    this.score = 0;
    this.isNewBest = false;
    this.fruitsEaten = 0;
    this.obstaclesCleared = 0;
    this.segmentCount = 6;
    this.scrollSpeed = 165;
    this.topSpeedMultiplier = 1.0;
    this.birdY = LOGICAL_HEIGHT * 0.44;
    this.birdVy = 0;
    this.birdPitch = 0;
    this.shielded = false;
    this.invulnTimer = 0;
    this.hitFlashTimer = 0;
    this.hitstopTimer = 0;
    this.shakeTimer = 0;
    this.obstacles = [];
    this.fruits = [];
    this.hazards = [];
    this.digestPulses = [];
    this.clearPools();
    this.seedInitialTrail();
    this.hudDirty = true;
  }

  public startNewGame(): void {
    this.phase = 'PLAYING';
    this.score = 0;
    this.isNewBest = false;
    this.fruitsEaten = 0;
    this.obstaclesCleared = 0;
    this.segmentCount = INITIAL_SEGMENTS;
    this.scrollSpeed = BASE_SCROLL_SPEED;
    this.topSpeedMultiplier = 1.0;
    this.distanceTraveled = 0;
    this.birdY = LOGICAL_HEIGHT * 0.44;
    this.birdVy = FLAP_IMPULSE * 0.65;
    this.birdPitch = -0.25;
    this.wingPhase = 0;
    this.flapTimer = 0.22;
    this.squashX = 0.88;
    this.squashY = 1.14;
    this.flapBufferTimer = 0;
    this.shielded = false;
    this.invulnTimer = 0;
    this.hitFlashTimer = 0;
    this.hitstopTimer = 0;
    this.shakeTimer = 0;
    this.gameOverCooldown = 0;

    this.obstacles = [];
    this.fruits = [];
    this.hazards = [];
    this.digestPulses = [];
    this.clearPools();

    this.lastGapY = LOGICAL_HEIGHT * 0.46;
    this.spawnAccumX = 120;
    this.nextSpawnGapX = 360;
    this.hazardCooldown = 6.0;

    this.seedInitialTrail();
    // Spawn a welcoming introductory fruit ahead of the first trunk
    this.fruits.push({
      id: this.nextEntityId++,
      kind: 'BERRY',
      x: this.birdX + 270,
      y: LOGICAL_HEIGHT * 0.43,
      baseY: LOGICAL_HEIGHT * 0.43,
      radius: 13,
      bobPhase: 0,
      collected: false,
    });

    soundEngine.playFlap();
    this.spawnFlapLeaves();
    this.emitHud(true);
  }

  public returnToTitle(): void {
    this.resetWorldForTitle();
    this.emitHud(true);
  }

  public togglePause(): void {
    if (this.phase === 'PLAYING') {
      this.phase = 'PAUSED';
      this.emitHud(true);
    } else if (this.phase === 'PAUSED') {
      this.phase = 'PLAYING';
      this.lastTimestamp = performance.now();
      this.emitHud(true);
    }
  }

  public pauseIfPlaying(): void {
    if (this.phase === 'PLAYING') {
      this.phase = 'PAUSED';
      this.emitHud(true);
    }
  }

  public triggerFlap(): void {
    if (this.phase === 'TITLE_MENU') {
      this.startNewGame();
      return;
    }
    if (this.phase === 'GAME_OVER') {
      if (this.gameOverCooldown <= 0) {
        this.startNewGame();
      }
      return;
    }
    if (this.phase !== 'PLAYING') return;

    this.flapBufferTimer = 0.095;
  }

  public getPhase(): GamePhase {
    return this.phase;
  }

  private clearPools(): void {
    for (const p of this.particlePool) p.active = false;
    for (const pop of this.popupPool) pop.active = false;
  }

  private seedInitialTrail(): void {
    this.trail = [];
    const totalLen = (this.segmentCount + 4) * SEGMENT_SPACING;
    const steps = Math.ceil(totalLen / 6);
    for (let i = 0; i <= steps; i++) {
      this.trail.push({
        x: this.birdX - i * 6,
        y: this.birdY,
      });
    }
    this.resampleBodySegments();
  }

  private executeFlap(): void {
    this.birdVy = FLAP_IMPULSE;
    this.flapTimer = 0.24;
    this.squashX = 0.84;
    this.squashY = 1.18;
    this.flapBufferTimer = 0;
    soundEngine.playFlap();
    this.spawnFlapLeaves();
  }

  private update(dt: number, nowMs: number): void {
    if (this.phase === 'PAUSED') {
      return;
    }

    if (this.gameOverCooldown > 0) {
      this.gameOverCooldown = Math.max(0, this.gameOverCooldown - dt);
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    }

    // Hitstop pauses gameplay simulation briefly for crunchy impact feedback
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.updateParticles(dt * 0.35);
      return;
    }

    this.worldTime += dt;

    if (this.phase === 'TITLE_MENU') {
      this.updateTitleFlight(dt);
      this.updateScenery(dt, this.scrollSpeed);
      this.updateParticles(dt);
      return;
    }

    if (this.phase === 'GAME_OVER') {
      // Bird tumbles softly to ground if still airborne
      const floorY = LOGICAL_HEIGHT - GROUND_HEIGHT - 12;
      if (this.birdY < floorY) {
        this.birdVy = Math.min(MAX_FALL_SPEED, this.birdVy + GRAVITY * dt);
        this.birdY = Math.min(floorY, this.birdY + this.birdVy * dt);
        this.birdPitch = Math.min(1.2, this.birdPitch + dt * 4.5);
      }
      this.updateParticles(dt);
      this.updatePopups(dt);
      return;
    }

    // PLAYING phase
    if (this.invulnTimer > 0) {
      this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    }

    // Input buffer execution
    if (this.flapBufferTimer > 0) {
      this.flapBufferTimer = Math.max(0, this.flapBufferTimer - dt);
      this.executeFlap();
    }

    // Smooth speed escalation based on cleared obstacles & eaten fruits
    const targetSpeed = Math.min(
      MAX_SCROLL_SPEED,
      BASE_SCROLL_SPEED + this.obstaclesCleared * 7.2 + this.fruitsEaten * 3.8
    );
    this.scrollSpeed += (targetSpeed - this.scrollSpeed) * Math.min(1, dt * 2.2);
    const mult = Number((this.scrollSpeed / BASE_SCROLL_SPEED).toFixed(2));
    if (mult > this.topSpeedMultiplier) {
      this.topSpeedMultiplier = mult;
    }

    this.distanceTraveled += this.scrollSpeed * dt;

    // Bird vertical physics
    this.birdVy = Math.min(MAX_FALL_SPEED, this.birdVy + GRAVITY * dt);
    this.birdY += this.birdVy * dt;

    // Ceiling clamp with gentle bounce
    if (this.birdY < 20) {
      this.birdY = 20;
      if (this.birdVy < 0) this.birdVy = 40;
    }

    // Pitch & squash-stretch recovery
    const targetPitch = Math.max(-0.52, Math.min(0.95, this.birdVy / 520));
    this.birdPitch += (targetPitch - this.birdPitch) * Math.min(1, dt * 11);
    this.squashX += (1 - this.squashX) * Math.min(1, dt * 12);
    this.squashY += (1 - this.squashY) * Math.min(1, dt * 12);

    if (this.flapTimer > 0) {
      this.flapTimer = Math.max(0, this.flapTimer - dt);
      this.wingPhase += dt * 26;
    } else {
      this.wingPhase += dt * 7;
    }

    // Update trailing path & digestion pulses
    this.updateTrail(dt, this.scrollSpeed);
    for (let i = this.digestPulses.length - 1; i >= 0; i--) {
      this.digestPulses[i].dist += dt * (210 + this.scrollSpeed * 0.35);
      if (this.digestPulses[i].dist > (this.segmentCount + 1) * SEGMENT_SPACING) {
        this.digestPulses.splice(i, 1);
      }
    }

    // Parallax scenery
    this.updateScenery(dt, this.scrollSpeed);

    // Spawn & update obstacles, fruits, hazards
    this.updateSpawning(dt);
    this.updateObstacles(dt);
    this.updateFruits(dt);
    this.updateHazards(dt);
    this.updateParticles(dt);
    this.updatePopups(dt);

    // Check collisions
    this.checkCollisions();

    // Throttled HUD sync (~15Hz or immediately on dirty state change)
    if (this.hudDirty || nowMs - this.lastHudEmitTime > 75) {
      this.emitHud(false, nowMs);
    }
  }

  private updateTitleFlight(dt: number): void {
    this.birdY = LOGICAL_HEIGHT * 0.43 + Math.sin(this.worldTime * 2.1) * 26;
    this.birdPitch = Math.cos(this.worldTime * 2.1) * 0.14;
    this.wingPhase += dt * 9.5;
    this.updateTrail(dt, this.scrollSpeed);
  }

  private updateTrail(dt: number, speed: number): void {
    for (let i = 0; i < this.trail.length; i++) {
      this.trail[i].x -= speed * dt;
    }
    this.trail.unshift({ x: this.birdX, y: this.birdY });

    // Trim trail beyond max needed arc length
    const neededArc = (this.segmentCount + 4) * SEGMENT_SPACING;
    let acc = 0;
    let cutIdx = this.trail.length;
    for (let i = 1; i < this.trail.length; i++) {
      const dx = this.trail[i].x - this.trail[i - 1].x;
      const dy = this.trail[i].y - this.trail[i - 1].y;
      acc += Math.hypot(dx, dy);
      if (acc > neededArc + 40) {
        cutIdx = i + 1;
        break;
      }
    }
    if (cutIdx < this.trail.length) {
      this.trail.length = cutIdx;
    }

    this.resampleBodySegments();
  }

  private resampleBodySegments(): void {
    this.sampledSegments.length = 0;
    if (this.trail.length < 2) return;

    let segIdx = 1;
    let targetDist = segIdx * SEGMENT_SPACING;
    let accDist = 0;

    for (let i = 1; i < this.trail.length && segIdx <= this.segmentCount; i++) {
      const p0 = this.trail[i - 1];
      const p1 = this.trail[i];
      const dx = p1.x - p0.x;
      const dy = p1.y - p0.y;
      const segLen = Math.hypot(dx, dy);
      if (segLen < 0.0001) continue;

      while (accDist + segLen >= targetDist && segIdx <= this.segmentCount) {
        const t = (targetDist - accDist) / segLen;
        const x = p0.x + dx * t;
        const y = p0.y + dy * t;
        // Angle facing toward head (from p1 toward p0)
        const angle = Math.atan2(p0.y - p1.y, p0.x - p1.x);
        this.sampledSegments.push({ x, y, angle, dist: targetDist });
        segIdx++;
        targetDist = segIdx * SEGMENT_SPACING;
      }
      accDist += segLen;
    }
  }

  private updateScenery(dt: number, speed: number): void {
    const wrapMargin = 160;
    const maxSpan = Math.max(1800, this.logicalWidth + 460);

    for (const t of this.farTrees) {
      t.x -= speed * 0.16 * dt;
      if (t.x < -wrapMargin) {
        t.x += maxSpan;
      }
    }
    for (const t of this.midTrees) {
      t.x -= speed * 0.38 * dt;
      if (t.x < -wrapMargin) {
        t.x += maxSpan;
      }
    }
    for (const m of this.motes) {
      m.x -= (speed * 0.55 + m.speed) * dt;
      m.phase += dt * 1.8;
      if (m.x < -40) {
        m.x = this.logicalWidth + 40 + Math.random() * 140;
        m.y = 50 + Math.random() * (LOGICAL_HEIGHT - GROUND_HEIGHT - 90);
      }
    }
  }

  private updateSpawning(dt: number): void {
    this.spawnAccumX += this.scrollSpeed * dt;
    if (this.spawnAccumX >= this.nextSpawnGapX) {
      this.spawnAccumX = 0;
      this.spawnObstacleAndFruits();

      // Ensure comfortable horizontal spacing even as speed & tail length grow
      const speedFactor = (this.scrollSpeed - BASE_SCROLL_SPEED) * 0.42;
      const tailFactor = Math.min(this.segmentCount * 4.5, 95);
      this.nextSpawnGapX = 355 + speedFactor + tailFactor + Math.random() * 65;
    }

    // Flying hazards unlock after 6 obstacles cleared
    if (this.obstaclesCleared >= 6) {
      this.hazardCooldown -= dt;
      if (this.hazardCooldown <= 0) {
        const y = 110 + Math.random() * (LOGICAL_HEIGHT - GROUND_HEIGHT - 220);
        this.hazards.push({
          id: this.nextEntityId++,
          x: this.logicalWidth - 28,
          y,
          baseY: y,
          radius: 15,
          speedMult: 1.38 + Math.min(0.35, this.obstaclesCleared * 0.008),
          bobAmp: 22 + Math.random() * 18,
          bobSpeed: 3.2 + Math.random() * 1.4,
          phase: Math.random() * Math.PI * 2,
          telegraphTimer: 0.68,
          maxTelegraph: 0.68,
          active: true,
        });
        const minCd = Math.max(3.1, 6.2 - this.obstaclesCleared * 0.07);
        this.hazardCooldown = minCd + Math.random() * 2.5;
      }
    }
  }

  private spawnObstacleAndFruits(): void {
    const playableBottom = LOGICAL_HEIGHT - GROUND_HEIGHT;
    const minCenter = 155;
    const maxCenter = playableBottom - 155;

    // Select obstacle archetype based on progression
    let kind: ObstacleKind = 'TRUNK_PAIR';
    const roll = Math.random();
    if (this.obstaclesCleared >= 8 && roll < 0.25) {
      kind = 'SPLIT_CANOPY';
    } else if (this.obstaclesCleared >= 3 && roll < 0.56) {
      kind = 'SWAYING_VINE';
    }

    // Vertical gap shrinks smoothly with difficulty, but stays generous for Split Canopy
    const difficultyShrink = Math.min(48, this.obstaclesCleared * 1.35);
    const gapHeight =
      kind === 'SPLIT_CANOPY'
        ? Math.max(250, 292 - difficultyShrink * 0.5)
        : Math.max(146, 196 - difficultyShrink);

    // Clamp gapY delta from previous obstacle so every sequence is 100% reachable
    const maxDelta = 195;
    let gapY = this.lastGapY + (Math.random() * 2 - 1) * maxDelta;
    gapY = Math.max(minCenter, Math.min(maxCenter, gapY));
    this.lastGapY = gapY;

    const spawnX = this.logicalWidth + 110;
    const width = kind === 'SWAYING_VINE' ? 56 : 74;
    const islandHeight = kind === 'SPLIT_CANOPY' ? 64 : 0;

    const obs: Obstacle = {
      id: this.nextEntityId++,
      kind,
      x: spawnX,
      width,
      gapY,
      gapHeight,
      islandHeight,
      swayAmp: kind === 'SWAYING_VINE' ? 28 + Math.random() * 18 : 0,
      swaySpeed: kind === 'SWAYING_VINE' ? 1.8 + Math.random() * 0.9 : 0,
      swayPhase: Math.random() * Math.PI * 2,
      currentGapY: gapY,
      passed: false,
      seed: Math.random() * 100,
    };
    this.obstacles.push(obs);

    // Spawn 1 or 2 fruits: either inside an attractive risk path or along the flight corridor ahead
    this.spawnFruitsForObstacle(obs, playableBottom);
  }

  private spawnFruitsForObstacle(obs: Obstacle, playableBottom: number): void {
    const pickFruitKind = (boostRarity: boolean): FruitKind => {
      const r = Math.random();
      if (!this.shielded && r < (boostRarity ? 0.22 : 0.1)) return 'MOONFIG';
      if (r < (boostRarity ? 0.55 : 0.34)) return 'SUNPEACH';
      return 'BERRY';
    };

    if (obs.kind === 'SPLIT_CANOPY') {
      // Risky upper branch rewards a special fruit
      const upperY = obs.gapY - obs.gapHeight * 0.32;
      this.fruits.push({
        id: this.nextEntityId++,
        kind: pickFruitKind(true),
        x: obs.x + obs.width * 0.5,
        y: upperY,
        baseY: upperY,
        radius: 13,
        bobPhase: Math.random() * Math.PI * 2,
        collected: false,
      });
    } else {
      // Corridor fruit placed between obstacles
      const corridorX = obs.x - this.nextSpawnGapX * 0.48;
      if (corridorX > this.birdX + 120) {
        const offset = (Math.random() * 2 - 1) * 75;
        const fy = Math.max(95, Math.min(playableBottom - 95, obs.gapY + offset));
        this.fruits.push({
          id: this.nextEntityId++,
          kind: pickFruitKind(false),
          x: corridorX,
          y: fy,
          baseY: fy,
          radius: 13,
          bobPhase: Math.random() * Math.PI * 2,
          collected: false,
        });
      }

      // 45% chance of an additional fruit tucked inside the obstacle gap
      if (Math.random() < 0.48) {
        const inGapY = obs.gapY + (Math.random() * 2 - 1) * (obs.gapHeight * 0.22);
        this.fruits.push({
          id: this.nextEntityId++,
          kind: pickFruitKind(false),
          x: obs.x + obs.width * 0.5,
          y: inGapY,
          baseY: inGapY,
          radius: 13,
          bobPhase: Math.random() * Math.PI * 2,
          collected: false,
        });
      }
    }
  }

  private updateObstacles(dt: number): void {
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];
      obs.x -= this.scrollSpeed * dt;

      if (obs.kind === 'SWAYING_VINE') {
        obs.currentGapY =
          obs.gapY + Math.sin(this.worldTime * obs.swaySpeed + obs.swayPhase) * obs.swayAmp;
      } else {
        obs.currentGapY = obs.gapY;
      }

      if (!obs.passed && obs.x + obs.width < this.birdX - 10) {
        obs.passed = true;
        this.obstaclesCleared += 1;
        this.score += 10;
        if (this.score > this.bestScore) {
          this.bestScore = this.score;
          this.isNewBest = true;
        }
        this.hudDirty = true;
        soundEngine.playPassGate();
      }

      if (obs.x + obs.width < -140) {
        this.obstacles.splice(i, 1);
      }
    }
  }

  private updateFruits(dt: number): void {
    for (let i = this.fruits.length - 1; i >= 0; i--) {
      const f = this.fruits[i];
      f.x -= this.scrollSpeed * dt;
      f.bobPhase += dt * 3.4;
      f.y = f.baseY + Math.sin(f.bobPhase) * 8;

      if (!f.collected) {
        const dx = f.x - this.birdX;
        const dy = f.y - this.birdY;
        const eatRadius = f.radius + 17;
        if (dx * dx + dy * dy <= eatRadius * eatRadius) {
          this.collectFruit(f);
        }
      }

      if (f.collected || f.x < -60) {
        this.fruits.splice(i, 1);
      }
    }
  }

  private collectFruit(f: Fruit): void {
    f.collected = true;
    this.fruitsEaten += 1;

    let points = 15;
    let growth = 1;
    let pulseColor = '#ef4444';
    let label = '+15';

    if (f.kind === 'SUNPEACH') {
      points = 35;
      growth = 1;
      pulseColor = '#fbbf24';
      label = '+35';
    } else if (f.kind === 'MOONFIG') {
      points = 60;
      growth = 2;
      pulseColor = '#34d399';
      label = this.shielded ? '+60 · +2' : '+60 · SHIELD';
      this.shielded = true;
    }

    this.segmentCount += growth;
    this.score += points;
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      this.isNewBest = true;
    }

    this.digestPulses.push({ dist: 0, color: pulseColor });
    this.squashX = 1.18;
    this.squashY = 0.86;
    this.hudDirty = true;

    soundEngine.playEatFruit(f.kind !== 'BERRY');
    this.spawnBurst(f.x, f.y, pulseColor, 14);
    this.spawnPopup(f.x, f.y - 14, label, pulseColor);
  }

  private updateHazards(dt: number): void {
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      if (h.telegraphTimer > 0) {
        h.telegraphTimer = Math.max(0, h.telegraphTimer - dt);
        h.x = this.logicalWidth - 28;
      } else {
        h.x -= this.scrollSpeed * h.speedMult * dt;
        h.phase += dt * h.bobSpeed;
        h.y = h.baseY + Math.sin(h.phase) * h.bobAmp;
      }

      if (h.x < -80) {
        this.hazards.splice(i, 1);
      }
    }
  }

  private checkCollisions(): void {
    const floorY = LOGICAL_HEIGHT - GROUND_HEIGHT;
    const headR = 11.5;

    // 1. Floor check
    if (this.birdY + headR >= floorY) {
      if (this.shielded || this.invulnTimer > 0) {
        this.consumeShieldOrBounce(floorY - 20);
        return;
      }
      this.birdY = floorY - headR;
      this.triggerGameOver();
      return;
    }

    if (this.invulnTimer > 0) return;

    // 2. Obstacles vs Head + Body Segments (tail tip exempt for fairness)
    const activeBodyCount = Math.max(0, this.sampledSegments.length - 1);

    for (const obs of this.obstacles) {
      // Quick horizontal cull
      const tailExtent = this.segmentCount * SEGMENT_SPACING + 20;
      if (obs.x > this.birdX + headR + 10 || obs.x + obs.width < this.birdX - tailExtent) {
        continue;
      }

      const halfGap = obs.gapHeight * 0.5;
      const topBottom = obs.currentGapY - halfGap;
      const bottomTop = obs.currentGapY + halfGap;

      // Head check
      if (this.circleHitsObstacle(this.birdX, this.birdY, headR, obs, topBottom, bottomTop)) {
        if (this.shielded) {
          this.consumeShieldOrBounce(obs.currentGapY);
          return;
        }
        this.triggerGameOver();
        return;
      }

      // Trailing body segments check (forgiving 6.5px hitbox radius)
      const segR = 6.5;
      for (let i = 0; i < activeBodyCount; i++) {
        const seg = this.sampledSegments[i];
        if (this.circleHitsObstacle(seg.x, seg.y, segR, obs, topBottom, bottomTop)) {
          if (this.shielded) {
            this.consumeShieldOrBounce(obs.currentGapY);
            return;
          }
          this.triggerGameOver();
          return;
        }
      }
    }

    // 3. Flying hazards vs Head + Body Segments
    for (const h of this.hazards) {
      if (h.telegraphTimer > 0) continue;
      const hitHeadDist = headR + h.radius - 3;
      const dx = h.x - this.birdX;
      const dy = h.y - this.birdY;
      if (dx * dx + dy * dy <= hitHeadDist * hitHeadDist) {
        if (this.shielded) {
          this.consumeShieldOrBounce(this.birdY);
          h.x = -200;
          return;
        }
        this.triggerGameOver();
        return;
      }

      const hitSegDist = 6.5 + h.radius - 3;
      for (let i = 0; i < activeBodyCount; i++) {
        const seg = this.sampledSegments[i];
        const sdx = h.x - seg.x;
        const sdy = h.y - seg.y;
        if (sdx * sdx + sdy * sdy <= hitSegDist * hitSegDist) {
          if (this.shielded) {
            this.consumeShieldOrBounce(this.birdY);
            h.x = -200;
            return;
          }
          this.triggerGameOver();
          return;
        }
      }
    }
  }

  private circleHitsObstacle(
    cx: number,
    cy: number,
    r: number,
    obs: Obstacle,
    topBottom: number,
    bottomTop: number
  ): boolean {
    const left = obs.x + 4;
    const right = obs.x + obs.width - 4;
    if (cx + r < left || cx - r > right) return false;

    // Top trunk
    if (cy - r < topBottom) return true;
    // Bottom root trunk
    if (cy + r > bottomTop) return true;

    // Middle island for SPLIT_CANOPY
    if (obs.kind === 'SPLIT_CANOPY') {
      const islandTop = obs.currentGapY - obs.islandHeight * 0.5;
      const islandBottom = obs.currentGapY + obs.islandHeight * 0.5;
      if (cy + r > islandTop && cy - r < islandBottom) return true;
    }

    return false;
  }

  private consumeShieldOrBounce(safeY: number): void {
    this.shielded = false;
    this.invulnTimer = 1.35;
    this.hitstopTimer = 0.055;
    this.shakeTimer = 0.24;
    this.shakeIntensity = 9;
    this.hitFlashTimer = 0.14;
    if (this.birdY >= LOGICAL_HEIGHT - GROUND_HEIGHT - 24) {
      this.birdY = safeY;
      this.birdVy = -340;
    }
    soundEngine.playShieldBreak();
    this.spawnBurst(this.birdX, this.birdY, '#34d399', 20);
    this.spawnPopup(this.birdX, this.birdY - 22, 'SHIELD SAVED!', '#6ee7b7');
    this.hudDirty = true;
  }

  private triggerGameOver(): void {
    this.phase = 'GAME_OVER';
    this.hitstopTimer = 0.065;
    this.shakeTimer = 0.34;
    this.shakeIntensity = 13;
    this.hitFlashTimer = 0.18;
    this.gameOverCooldown = 0.45;

    try {
      localStorage.setItem(BEST_SCORE_KEY, String(this.bestScore));
    } catch {
      // ignore storage errors
    }

    soundEngine.playCrash();
    this.spawnBurst(this.birdX, this.birdY, '#f87171', 24);
    this.spawnBurst(this.birdX, this.birdY, '#fbbf24', 12);
    this.emitHud(true);
  }

  private spawnFlapLeaves(): void {
    for (let i = 0; i < 4; i++) {
      this.activateParticle(
        this.birdX - 8 + Math.random() * 8,
        this.birdY + 6 + Math.random() * 8,
        -60 - Math.random() * 70,
        40 + Math.random() * 80,
        4 + Math.random() * 3,
        0.38 + Math.random() * 0.22,
        Math.random() < 0.5 ? '#fde68a' : '#86efac',
        'leaf'
      );
    }
  }

  private spawnBurst(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 70 + Math.random() * 190;
      this.activateParticle(
        x,
        y,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd - 30,
        3.5 + Math.random() * 4.5,
        0.42 + Math.random() * 0.32,
        color,
        i % 3 === 0 ? 'spark' : 'circle'
      );
    }
  }

  private activateParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    maxLife: number,
    color: string,
    shape: Particle['shape']
  ): void {
    for (const p of this.particlePool) {
      if (!p.active) {
        p.active = true;
        p.x = x;
        p.y = y;
        p.vx = vx;
        p.vy = vy;
        p.size = size;
        p.alpha = 1;
        p.life = 0;
        p.maxLife = maxLife;
        p.color = color;
        p.rotation = Math.random() * Math.PI * 2;
        p.vRot = (Math.random() - 0.5) * 9;
        p.shape = shape;
        return;
      }
    }
  }

  private spawnPopup(x: number, y: number, text: string, color: string): void {
    for (const pop of this.popupPool) {
      if (!pop.active) {
        pop.active = true;
        pop.x = x;
        pop.y = y;
        pop.vy = -54;
        pop.text = text;
        pop.color = color;
        pop.life = 0;
        pop.maxLife = 0.85;
        return;
      }
    }
  }

  private updateParticles(dt: number): void {
    for (const p of this.particlePool) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      p.x += (p.vx - this.scrollSpeed * 0.25) * dt;
      p.y += p.vy * dt;
      p.vy += 280 * dt;
      p.rotation += p.vRot * dt;
      p.alpha = 1 - p.life / p.maxLife;
    }
  }

  private updatePopups(dt: number): void {
    for (const pop of this.popupPool) {
      if (!pop.active) continue;
      pop.life += dt;
      if (pop.life >= pop.maxLife) {
        pop.active = false;
        continue;
      }
      pop.x -= this.scrollSpeed * 0.22 * dt;
      pop.y += pop.vy * dt;
    }
  }

  private getCurrentBiome(): BiomePalette {
    const cycleProgress = (this.obstaclesCleared / 12) % BIOMES.length;
    const idxA = Math.floor(cycleProgress) % BIOMES.length;
    const idxB = (idxA + 1) % BIOMES.length;
    const frac = cycleProgress - Math.floor(cycleProgress);
    // Smoothly transition only across the last 25% of each 12-obstacle biome span
    const blend = frac > 0.75 ? (frac - 0.75) / 0.25 : 0;
    return interpolateBiome(BIOMES[idxA], BIOMES[idxB], blend);
  }

  private emitHud(force: boolean, nowMs = performance.now()): void {
    if (!force && !this.hudDirty && nowMs - this.lastHudEmitTime < 75) return;
    this.lastHudEmitTime = nowMs;
    this.hudDirty = false;
    const biome = this.getCurrentBiome();
    this.onHudChange({
      phase: this.phase,
      score: this.score,
      bestScore: this.bestScore,
      isNewBest: this.isNewBest,
      segments: this.segmentCount,
      fruitsEaten: this.fruitsEaten,
      obstaclesCleared: this.obstaclesCleared,
      speedMultiplier: Number((this.scrollSpeed / BASE_SCROLL_SPEED).toFixed(1)),
      topSpeedMultiplier: Number(this.topSpeedMultiplier.toFixed(1)),
      shielded: this.shielded,
      biomeName: biome.name,
    });
  }

  // ==================== RENDERING ====================

  private render(): void {
    const ctx = this.ctx;
    const scale = this.viewHeight / LOGICAL_HEIGHT;
    const biome = this.getCurrentBiome();

    ctx.save();
    ctx.scale(this.dpr * scale, this.dpr * scale);

    // Camera shake offset
    if (this.shakeTimer > 0) {
      const decay = this.shakeTimer / 0.34;
      const mag = this.shakeIntensity * decay;
      ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
    }

    this.renderSkyAndSun(ctx, biome);
    this.renderParallaxForest(ctx, biome);
    this.renderMotesAndWind(ctx, biome);
    this.renderObstacles(ctx, biome);
    this.renderFruits(ctx);
    this.renderHazards(ctx);
    this.renderGround(ctx, biome);
    this.renderBirdAndBody(ctx);
    this.renderParticlesAndPopups(ctx);

    if (this.hitFlashTimer > 0) {
      ctx.fillStyle = `rgba(255, 244, 214, ${(this.hitFlashTimer / 0.18) * 0.28})`;
      ctx.fillRect(-20, -20, this.logicalWidth + 40, LOGICAL_HEIGHT + 40);
    }

    ctx.restore();
  }

  private renderSkyAndSun(ctx: CanvasRenderingContext2D, biome: BiomePalette): void {
    const grad = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT - GROUND_HEIGHT);
    grad.addColorStop(0, biome.skyTop);
    grad.addColorStop(1, biome.skyBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.logicalWidth, LOGICAL_HEIGHT);

    // Celestial orb (sun / moon)
    const sunX = this.logicalWidth * 0.72;
    const sunY = 148;
    ctx.fillStyle = biome.sunGlow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 132, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = biome.sunColor;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Angled forest sunbeams
    ctx.save();
    ctx.fillStyle = biome.sunGlow;
    for (let i = 0; i < 4; i++) {
      const beamX = ((sunX - 360 + i * 230 - this.worldTime * 8) % (this.logicalWidth + 300));
      ctx.beginPath();
      ctx.moveTo(beamX, 0);
      ctx.lineTo(beamX + 90, 0);
      ctx.lineTo(beamX - 110, LOGICAL_HEIGHT - GROUND_HEIGHT);
      ctx.lineTo(beamX - 220, LOGICAL_HEIGHT - GROUND_HEIGHT);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private renderParallaxForest(ctx: CanvasRenderingContext2D, biome: BiomePalette): void {
    const floorY = LOGICAL_HEIGHT - GROUND_HEIGHT;

    // Far silhouette trees
    ctx.fillStyle = biome.farRidge;
    for (const t of this.farTrees) {
      ctx.fillRect(t.x, floorY - t.h, t.w, t.h);
      ctx.beginPath();
      ctx.arc(t.x + t.w * 0.5, floorY - t.h, t.crownR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Midground woodland trunks & layered canopies
    for (const t of this.midTrees) {
      ctx.fillStyle = biome.midTrees;
      ctx.fillRect(t.x, floorY - t.h, t.w, t.h);

      // Subtle branch
      ctx.beginPath();
      ctx.moveTo(t.x + t.w * 0.5, floorY - t.h * 0.55);
      ctx.lineTo(t.x + t.w + 34, floorY - t.h * 0.72);
      ctx.lineWidth = 8;
      ctx.strokeStyle = biome.midTrees;
      ctx.stroke();

      ctx.fillStyle = biome.nearTrees;
      ctx.beginPath();
      ctx.arc(t.x + t.w * 0.5, floorY - t.h, t.crownR, 0, Math.PI * 2);
      ctx.arc(t.x + t.w * 0.5 - t.crownR * 0.55, floorY - t.h + 18, t.crownR * 0.7, 0, Math.PI * 2);
      ctx.arc(t.x + t.w * 0.5 + t.crownR * 0.55, floorY - t.h + 14, t.crownR * 0.75, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private renderMotesAndWind(ctx: CanvasRenderingContext2D, biome: BiomePalette): void {
    ctx.fillStyle = biome.moteColor;
    for (const m of this.motes) {
      const pulse = 0.55 + Math.sin(m.phase) * 0.45;
      ctx.globalAlpha = pulse;
      ctx.beginPath();
      ctx.arc(m.x, m.y + Math.sin(m.phase * 0.7) * 8, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Speed wind streaks when accelerating
    const speedRatio = (this.scrollSpeed - BASE_SCROLL_SPEED) / (MAX_SCROLL_SPEED - BASE_SCROLL_SPEED);
    if (this.phase === 'PLAYING' && speedRatio > 0.12) {
      ctx.strokeStyle = `rgba(245, 240, 225, ${Math.min(0.24, speedRatio * 0.25)})`;
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 6; i++) {
        const wy = 80 + ((i * 107 + Math.floor(this.worldTime * 3) * 19) % (LOGICAL_HEIGHT - 180));
        const wx = this.logicalWidth - ((this.worldTime * this.scrollSpeed * 1.45 + i * 240) % (this.logicalWidth + 240));
        const len = 40 + speedRatio * 75;
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.lineTo(wx + len, wy);
        ctx.stroke();
      }
    }
  }

  private renderObstacles(ctx: CanvasRenderingContext2D, biome: BiomePalette): void {
    const floorY = LOGICAL_HEIGHT - GROUND_HEIGHT;

    for (const obs of this.obstacles) {
      const halfGap = obs.gapHeight * 0.5;
      const topH = Math.max(0, obs.currentGapY - halfGap);
      const bottomY = Math.min(floorY, obs.currentGapY + halfGap);
      const bottomH = floorY - bottomY;

      if (obs.kind === 'SWAYING_VINE') {
        this.drawVineBarrier(ctx, obs.x, 0, obs.width, topH, true, biome);
        this.drawVineBarrier(ctx, obs.x, bottomY, obs.width, bottomH, false, biome);
      } else {
        this.drawTrunk(ctx, obs.x, 0, obs.width, topH, true, biome);
        this.drawTrunk(ctx, obs.x, bottomY, obs.width, bottomH, false, biome);

        if (obs.kind === 'SPLIT_CANOPY') {
          const islandY = obs.currentGapY - obs.islandHeight * 0.5;
          this.drawMossyIsland(ctx, obs.x - 4, islandY, obs.width + 8, obs.islandHeight, biome);
        }
      }
    }
  }

  private drawTrunk(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    fromTop: boolean,
    biome: BiomePalette
  ): void {
    if (h <= 0) return;

    // Bark body
    const barkGrad = ctx.createLinearGradient(x, 0, x + w, 0);
    barkGrad.addColorStop(0, biome.trunkDark);
    barkGrad.addColorStop(0.35, biome.trunkLight);
    barkGrad.addColorStop(1, biome.trunkDark);
    ctx.fillStyle = barkGrad;
    ctx.fillRect(x + 4, y, w - 8, h);

    // Subtle vertical bark striations
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(x + w * 0.3, y, 4, h);
    ctx.fillRect(x + w * 0.65, y, 3, h);

    // Leafy / mossy cap framing the gap edge
    const capY = fromTop ? y + h - 22 : y;
    ctx.fillStyle = biome.foliageDark;
    ctx.beginPath();
    ctx.roundRect(x - 6, capY, w + 12, 24, 10);
    ctx.fill();

    ctx.fillStyle = biome.foliageLight;
    ctx.beginPath();
    ctx.roundRect(x - 2, fromTop ? capY + 2 : capY + 2, w + 4, 11, 6);
    ctx.fill();
  }

  private drawVineBarrier(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    fromTop: boolean,
    biome: BiomePalette
  ): void {
    if (h <= 0) return;
    const cx = x + w * 0.5;

    // Braided thick vine stem
    ctx.fillStyle = biome.foliageDark;
    ctx.beginPath();
    ctx.roundRect(cx - 13, y, 26, h, 12);
    ctx.fill();

    ctx.fillStyle = biome.foliageLight;
    ctx.beginPath();
    ctx.roundRect(cx - 6, y, 8, h, 4);
    ctx.fill();

    // Alternating bramble leaves along the vine
    const step = 34;
    const startY = fromTop ? y + 18 : y + 18;
    const endY = y + h - 14;
    for (let ly = startY, idx = 0; ly < endY; ly += step, idx++) {
      const side = idx % 2 === 0 ? -1 : 1;
      ctx.save();
      ctx.translate(cx + side * 12, ly);
      ctx.rotate(side * 0.45);
      ctx.fillStyle = idx % 2 === 0 ? biome.foliageLight : biome.foliageDark;
      ctx.beginPath();
      ctx.ellipse(side * 8, 0, 12, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Blossoming tip bulb at the gap boundary for crystal-clear edge read
    const tipY = fromTop ? y + h - 10 : y + 10;
    ctx.fillStyle = '#e6b85c';
    ctx.beginPath();
    ctx.arc(cx, tipY, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = biome.foliageDark;
    ctx.beginPath();
    ctx.arc(cx, tipY, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawMossyIsland(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    biome: BiomePalette
  ): void {
    ctx.fillStyle = biome.trunkDark;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 18);
    ctx.fill();

    ctx.fillStyle = biome.trunkLight;
    ctx.beginPath();
    ctx.roundRect(x + 6, y + 6, w - 12, h - 16, 12);
    ctx.fill();

    // Moss cap on top
    ctx.fillStyle = biome.foliageLight;
    ctx.beginPath();
    ctx.roundRect(x - 2, y - 2, w + 4, 18, 10);
    ctx.fill();
  }

  private renderFruits(ctx: CanvasRenderingContext2D): void {
    for (const f of this.fruits) {
      if (f.collected) continue;
      ctx.save();
      ctx.translate(f.x, f.y);

      // Subtle warm glow behind fruit
      const glowColor =
        f.kind === 'MOONFIG'
          ? 'rgba(52, 211, 153, 0.28)'
          : f.kind === 'SUNPEACH'
            ? 'rgba(251, 191, 36, 0.28)'
            : 'rgba(248, 113, 113, 0.25)';
      ctx.fillStyle = glowColor;
      ctx.beginPath();
      ctx.arc(0, 0, f.radius + 9, 0, Math.PI * 2);
      ctx.fill();

      // Stem & tiny leaf
      ctx.strokeStyle = '#3f2e1f';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, -f.radius + 2);
      ctx.quadraticCurveTo(3, -f.radius - 7, 7, -f.radius - 6);
      ctx.stroke();

      ctx.fillStyle = '#6ee7b7';
      ctx.beginPath();
      ctx.ellipse(6, -f.radius - 3, 6, 3, -0.4, 0, Math.PI * 2);
      ctx.fill();

      // Fruit body
      if (f.kind === 'BERRY') {
        ctx.fillStyle = '#e11d48';
        ctx.beginPath();
        ctx.arc(0, 0, f.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fda4af';
        ctx.beginPath();
        ctx.arc(-4, -4, 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (f.kind === 'SUNPEACH') {
        const g = ctx.createRadialGradient(-4, -4, 2, 0, 0, f.radius);
        g.addColorStop(0, '#fef08a');
        g.addColorStop(0.55, '#f59e0b');
        g.addColorStop(1, '#d97706');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, f.radius + 1, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // MOONFIG (shield +2 segments)
        const g = ctx.createRadialGradient(-3, -3, 2, 0, 0, f.radius + 2);
        g.addColorStop(0, '#d1fae5');
        g.addColorStop(0.5, '#10b981');
        g.addColorStop(1, '#047857');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, f.radius + 2, 0, Math.PI * 2);
        ctx.fill();

        // Crisp star highlight
        ctx.strokeStyle = '#ecfdf5';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-5, 0);
        ctx.lineTo(5, 0);
        ctx.moveTo(0, -5);
        ctx.lineTo(0, 5);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  private renderHazards(ctx: CanvasRenderingContext2D): void {
    for (const h of this.hazards) {
      if (h.telegraphTimer > 0) {
        // Warning telegraph at right edge
        const blink = 0.45 + Math.sin(this.worldTime * 24) * 0.45;
        ctx.save();
        ctx.strokeStyle = `rgba(251, 146, 60, ${blink * 0.65})`;
        ctx.setLineDash([8, 8]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(this.logicalWidth - 44, h.y);
        ctx.lineTo(this.birdX + 80, h.y);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.translate(this.logicalWidth - 28, h.y);
        ctx.fillStyle = `rgba(249, 115, 22, ${0.45 + blink * 0.5})`;
        ctx.beginPath();
        ctx.moveTo(0, -14);
        ctx.lineTo(14, 0);
        ctx.lineTo(0, 14);
        ctx.lineTo(-14, 0);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#fff7ed';
        ctx.font = 'bold 14px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('!', 0, 1);
        ctx.restore();
        continue;
      }

      // Active Thornwing Beetle
      ctx.save();
      ctx.translate(h.x, h.y);

      // Buzzing wings
      const wingY = Math.sin(this.worldTime * 42) * 7;
      ctx.fillStyle = 'rgba(254, 215, 170, 0.7)';
      ctx.beginPath();
      ctx.ellipse(2, -10 + wingY * 0.5, 10, 5, -0.35, 0, Math.PI * 2);
      ctx.fill();

      // Carapace
      ctx.fillStyle = '#7c2d12';
      ctx.beginPath();
      ctx.ellipse(0, 0, h.radius + 3, h.radius - 2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Thorn spikes
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(-h.radius - 6, 0);
      ctx.lineTo(-h.radius + 3, -5);
      ctx.lineTo(-h.radius + 3, 5);
      ctx.closePath();
      ctx.fill();

      // Eye
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(-7, -3, 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  private renderGround(ctx: CanvasRenderingContext2D, biome: BiomePalette): void {
    const floorY = LOGICAL_HEIGHT - GROUND_HEIGHT;

    ctx.fillStyle = biome.groundDeep;
    ctx.fillRect(0, floorY, this.logicalWidth, GROUND_HEIGHT);

    ctx.fillStyle = biome.groundTop;
    ctx.fillRect(0, floorY, this.logicalWidth, 15);

    // Scrolling grass/fern tufts
    const tuftSpacing = 54;
    const offset = this.distanceTraveled % tuftSpacing;
    ctx.fillStyle = biome.foliageLight;
    for (let x = -offset; x < this.logicalWidth + tuftSpacing; x += tuftSpacing) {
      ctx.beginPath();
      ctx.moveTo(x, floorY + 2);
      ctx.lineTo(x + 8, floorY - 10);
      ctx.lineTo(x + 14, floorY + 2);
      ctx.lineTo(x + 21, floorY - 7);
      ctx.lineTo(x + 27, floorY + 2);
      ctx.closePath();
      ctx.fill();
    }
  }

  private renderBirdAndBody(ctx: CanvasRenderingContext2D): void {
    // Flicker during post-shield invulnerability
    if (this.invulnTimer > 0 && Math.floor(this.invulnTimer * 18) % 2 === 0) {
      ctx.globalAlpha = 0.55;
    }

    // 1. Render body segments from tail to head so overlap layers cleanly
    const count = this.sampledSegments.length;
    for (let i = count - 1; i >= 0; i--) {
      const seg = this.sampledSegments[i];
      const progress = i / Math.max(1, count - 1); // 0 near head, 1 at tail tip

      // Check digestion pulse swelling
      let pulseScale = 1;
      let pulseTint: string | null = null;
      for (const dp of this.digestPulses) {
        const d = Math.abs(dp.dist - seg.dist);
        if (d < 26) {
          const factor = 1 - d / 26;
          pulseScale = Math.max(pulseScale, 1 + factor * 0.28);
          pulseTint = dp.color;
        }
      }

      const baseR = (11.5 - progress * 5.2) * pulseScale;

      ctx.save();
      ctx.translate(seg.x, seg.y);
      ctx.rotate(seg.angle);

      if (i === count - 1) {
        // Feathered fanned tail tip
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.moveTo(4, 0);
        ctx.lineTo(-18, -9);
        ctx.lineTo(-12, 0);
        ctx.lineTo(-18, 9);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#e11d48';
        ctx.beginPath();
        ctx.ellipse(-4, 0, 8, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Plumed body segment
        const mainColor = i % 2 === 0 ? '#d9483b' : '#b8322a';
        const bellyColor = '#f6d594';

        ctx.fillStyle = pulseTint ?? mainColor;
        ctx.beginPath();
        ctx.ellipse(0, 0, baseR * 1.15, baseR, 0, 0, Math.PI * 2);
        ctx.fill();

        // Warm belly underside
        ctx.fillStyle = bellyColor;
        ctx.beginPath();
        ctx.ellipse(0, baseR * 0.35, baseR * 0.78, baseR * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();

        // Tiny dorsal feather crest on every other segment
        if (i % 2 === 0) {
          ctx.fillStyle = '#f59e0b';
          ctx.beginPath();
          ctx.moveTo(2, -baseR + 1);
          ctx.lineTo(-7, -baseR - 5);
          ctx.lineTo(-4, -baseR + 2);
          ctx.closePath();
          ctx.fill();
        }
      }

      ctx.restore();
    }

    // 2. Render Bird Head
    ctx.save();
    ctx.translate(this.birdX, this.birdY);
    ctx.rotate(this.birdPitch);
    ctx.scale(this.squashX, this.squashY);

    // Swept feather crest
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(-2, -12);
    ctx.quadraticCurveTo(-16, -24, -22, -14);
    ctx.quadraticCurveTo(-14, -12, -8, -8);
    ctx.closePath();
    ctx.fill();

    // Head body
    ctx.fillStyle = '#e04f3d';
    ctx.beginPath();
    ctx.ellipse(0, 0, 16, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cream cheek & throat patch
    ctx.fillStyle = '#fdf3dc';
    ctx.beginPath();
    ctx.ellipse(3, 5, 10, 7, 0.1, 0, Math.PI * 2);
    ctx.fill();

    // Beak
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(13, -3);
    ctx.lineTo(25, 1);
    ctx.lineTo(13, 6);
    ctx.closePath();
    ctx.fill();

    // Crisp Eye
    ctx.fillStyle = '#141a15';
    ctx.beginPath();
    ctx.arc(7, -4, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(8.1, -5.2, 1.3, 0, Math.PI * 2);
    ctx.fill();

    // Dynamic Flapping Wing
    const wingY = Math.sin(this.wingPhase) * (this.flapTimer > 0 ? 9 : 4);
    const wingAngle = -0.3 + Math.sin(this.wingPhase) * (this.flapTimer > 0 ? 0.55 : 0.22);
    ctx.save();
    ctx.translate(-3, 1 + wingY * 0.25);
    ctx.rotate(wingAngle);
    ctx.fillStyle = '#b91c1c';
    ctx.beginPath();
    ctx.ellipse(-4, 0, 11, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.ellipse(-6, 1, 6.5, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();

    // 3. Shield Leaf Aura (drawn around head when active)
    if (this.shielded) {
      ctx.save();
      ctx.translate(this.birdX, this.birdY);
      ctx.strokeStyle = 'rgba(110, 231, 183, 0.72)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 25 + Math.sin(this.worldTime * 5) * 1.5, 0, Math.PI * 2);
      ctx.stroke();

      for (let k = 0; k < 3; k++) {
        const a = this.worldTime * 3.2 + (k * Math.PI * 2) / 3;
        const lx = Math.cos(a) * 26;
        const ly = Math.sin(a) * 26;
        ctx.fillStyle = '#34d399';
        ctx.beginPath();
        ctx.ellipse(lx, ly, 5.5, 3, a + Math.PI * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.globalAlpha = 1;
  }

  private renderParticlesAndPopups(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particlePool) {
      if (!p.active) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;

      if (p.shape === 'leaf') {
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 1.3, p.size * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'spark') {
        ctx.fillRect(-p.size * 0.5, -p.size * 0.5, p.size, p.size);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const pop of this.popupPool) {
      if (!pop.active) continue;
      const alpha = Math.max(0, 1 - pop.life / pop.maxLife);
      ctx.globalAlpha = alpha;
      ctx.font = '700 15px "JetBrains Mono", monospace';
      ctx.fillStyle = '#09140e';
      ctx.fillText(pop.text, pop.x + 1, pop.y + 1);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.globalAlpha = 1;
  }
}
