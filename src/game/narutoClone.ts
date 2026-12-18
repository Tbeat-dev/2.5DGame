import type { SnapshotAnimState } from './engine';
import { lerp, clamp } from './rules';

export const NARUTO_CLONE_DURATION_SEC = 3.0;
export const NARUTO_CLONE_DAMAGE_RATIO = 0.5;
export const NARUTO_CLONE_SPAWN_OFFSET_PX = 58;

export interface NarutoCloneForcedMotion {
  vx: number;
  vy: number;
  remaining: number;
  kind: 'narutoDash' | 'narutoRetreat';
  power: number;
  hitIds: Set<number>;
}

export interface NarutoCloneState {
  id: number;
  owner: 'player' | 'bot';
  x: number;
  y: number;
  vx: number;
  vy: number;
  offsetX: number;
  offsetY: number;
  lastMasterX: number;
  lastMasterY: number;
  facingAngle: number;
  radius: number;
  life: number;
  maxLife: number;
  isMoving: boolean;
  walkDist: number;
  moveAnimTime: number;
  attackTimer: number;
  attackDuration: number;
  squashX: number;
  squashY: number;
  comboStep: number;
  forcedMotion: NarutoCloneForcedMotion | null;
}

export interface NarutoCloneMasterInput {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facingAngle: number;
  isMoving: boolean;
  radius: number;
}

/**
 * Computes the world spawn offset beside Naruto (perpendicular-right with slight forward angle)
 * so the shadow clone appears visibly beside the player and mirrors facing.
 */
export function computeNarutoCloneSpawnOffset(
  facingAngle: number,
  distance: number = NARUTO_CLONE_SPAWN_OFFSET_PX
): { offsetX: number; offsetY: number } {
  const offsetAngle = facingAngle + Math.PI * 0.42;
  return {
    offsetX: Math.cos(offsetAngle) * distance,
    offsetY: Math.sin(offsetAngle) * distance,
  };
}

/**
 * Creates a fresh 3-second Naruto Shadow Clone state positioned at a pre-validated safe spawn point.
 */
export function createNarutoCloneState(
  id: number,
  owner: 'player' | 'bot',
  master: Pick<NarutoCloneMasterInput, 'x' | 'y' | 'facingAngle' | 'radius'>,
  spawnX: number,
  spawnY: number,
  duration: number = NARUTO_CLONE_DURATION_SEC
): NarutoCloneState {
  return {
    id,
    owner,
    x: spawnX,
    y: spawnY,
    vx: 0,
    vy: 0,
    offsetX: spawnX - master.x,
    offsetY: spawnY - master.y,
    lastMasterX: master.x,
    lastMasterY: master.y,
    facingAngle: master.facingAngle,
    radius: master.radius,
    life: duration,
    maxLife: duration,
    isMoving: false,
    walkDist: 0,
    moveAnimTime: 0,
    attackTimer: 0,
    attackDuration: 0.24,
    squashX: 1,
    squashY: 1,
    comboStep: 0,
    forcedMotion: null,
  };
}

/**
 * Advances a Naruto Shadow Clone's timers and mirrors the player's displacement, facing,
 * and locomotion animation state identically while not locked in its own dash forced motion.
 * Returns false once the clone expires.
 */
export function stepNarutoCloneMirrorTransform(
  clone: NarutoCloneState,
  master: NarutoCloneMasterInput,
  dt: number
): boolean {
  clone.life = Math.max(0, clone.life - dt);
  if (clone.life <= 0) {
    return false;
  }

  if (clone.attackTimer > 0) {
    clone.attackTimer = Math.max(0, clone.attackTimer - dt);
  }
  clone.squashX = lerp(clone.squashX, 1, clamp(dt * 12, 0, 1));
  clone.squashY = lerp(clone.squashY, 1, clamp(dt * 12, 0, 1));

  const masterDx = master.x - clone.lastMasterX;
  const masterDy = master.y - clone.lastMasterY;
  clone.lastMasterX = master.x;
  clone.lastMasterY = master.y;

  if (clone.forcedMotion) {
    return true;
  }

  // Mirror player's exact step displacement plus soft correction if separated by a wall
  const prevX = clone.x;
  const prevY = clone.y;
  const desiredX = master.x + clone.offsetX;
  const desiredY = master.y + clone.offsetY;
  const steppedX = clone.x + masterDx;
  const steppedY = clone.y + masterDy;
  const driftX = desiredX - steppedX;
  const driftY = desiredY - steppedY;
  const driftDist = Math.hypot(driftX, driftY);

  if (driftDist > 6) {
    const corr = clamp(dt * 7.5, 0, 1);
    clone.x = steppedX + driftX * corr;
    clone.y = steppedY + driftY * corr;
  } else {
    clone.x = steppedX;
    clone.y = steppedY;
  }

  const movedDist = Math.hypot(clone.x - prevX, clone.y - prevY);
  const safeDt = Math.max(0.0001, dt);
  clone.vx = (clone.x - prevX) / safeDt;
  clone.vy = (clone.y - prevY) / safeDt;
  clone.facingAngle = master.facingAngle;
  clone.isMoving = master.isMoving || movedDist > 0.35;
  if (clone.isMoving) {
    clone.walkDist += movedDist;
    clone.moveAnimTime += dt;
  }

  return true;
}

export function resolveNarutoCloneAnimState(
  clone: Pick<NarutoCloneState, 'attackTimer' | 'attackDuration' | 'isMoving'>
): { animState: SnapshotAnimState; attackProgress: number } {
  if (clone.attackTimer > 0) {
    const dur = Math.max(0.01, clone.attackDuration);
    return {
      animState: 'attack',
      attackProgress: clamp(1 - clone.attackTimer / dur, 0, 1),
    };
  }
  return {
    animState: clone.isMoving ? 'running' : 'idle',
    attackProgress: 0,
  };
}
