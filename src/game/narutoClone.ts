import type { SnapshotAnimState } from './engine';
import { clamp, lerp } from './rules';

export const NARUTO_CLONE_DURATION_SEC = 5.0;
export const NARUTO_CLONE_DAMAGE_RATIO = 0.5;
export const NARUTO_CLONE_HP_RATIO = 0.65;
export const NARUTO_CLONE_COMPANION_OFFSET_PX = 54;
export const NARUTO_CLONE_ACQUIRE_RANGE_PX = 420;
export const NARUTO_CLONE_LEASH_RANGE_PX = 480;
export const NARUTO_CLONE_E_RANGE_PX = 212;
export const NARUTO_CLONE_E_SPEED_PX = 960;
export const NARUTO_CLONE_E_RETREAT_PX = 106;
export const NARUTO_CLONE_E_BLAST_RADIUS_PX = 144;
export const NARUTO_CLONE_E_PULL_DIST_PX = 72;
export const NARUTO_CLONE_E_CONTACT_PAD_PX = 14;
export const NARUTO_CLONE_E_POWER_MULT = 1.96;

export interface NarutoCloneForcedMotion {
  vx: number;
  vy: number;
  remaining: number;
  kind: 'narutoDash' | 'narutoRetreat';
  power: number;
  hitIds: Set<number>;
}

/**
 * Resolves the dash angle for a shadow clone mirroring Naruto's E skill.
 * Aims toward the player's target point so clone and Naruto converge,
 * falling back to Naruto's cast angle when the clone is already on the point.
 */
export function resolveNarutoCloneEAimAngle(
  cloneX: number,
  cloneY: number,
  aimX: number,
  aimY: number,
  fallbackAngle: number
): number {
  const dx = aimX - cloneX;
  const dy = aimY - cloneY;
  if (Math.hypot(dx, dy) < 12) return fallbackAngle;
  return Math.atan2(dy, dx);
}

/**
 * Builds forced dash/retreat motion matching Naruto's real E skill velocity and timing.
 */
export function createNarutoCloneEDashMotion(
  startX: number,
  startY: number,
  destX: number,
  destY: number,
  power: number,
  kind: NarutoCloneForcedMotion['kind'] = 'narutoDash',
  speed: number = NARUTO_CLONE_E_SPEED_PX
): NarutoCloneForcedMotion | null {
  const dist = Math.hypot(destX - startX, destY - startY);
  const minDist = kind === 'narutoRetreat' ? 12 : 10;
  if (dist < minDist) return null;
  const safeSpeed = Math.max(1, speed);
  return {
    vx: ((destX - startX) / dist) * safeSpeed,
    vy: ((destY - startY) / dist) * safeSpeed,
    remaining: dist / safeSpeed,
    kind,
    power,
    hitIds: new Set(),
  };
}

export interface NarutoCloneState {
  id: number;
  owner: 'player' | 'bot';
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  facingAngle: number;
  radius: number;
  life: number;
  maxLife: number;
  isMoving: boolean;
  walkDist: number;
  moveAnimTime: number;
  attackTimer: number;
  attackDuration: number;
  attackCooldown: number;
  hitFlashTimer: number;
  squashX: number;
  squashY: number;
  comboStep: number;
  targetId: number | null;
  forcedMotion: NarutoCloneForcedMotion | null;
}

export interface NarutoCloneMasterInput {
  x: number;
  y: number;
  facingAngle: number;
  isMoving: boolean;
  radius: number;
  maxHp: number;
  moveSpeed: number;
  attackCooldownSec: number;
  attackRangeWorld: number;
  dashRangeWorld: number;
  focusTargetId?: number | null;
}

export interface NarutoCloneTargetCandidate {
  id: number;
  x: number;
  y: number;
  radius: number;
  hp: number;
  isHero: boolean;
  alive: boolean;
}

export interface NarutoCloneStepDecision {
  alive: boolean;
  mode: 'attack' | 'chase' | 'follow' | 'idle';
  triggerBasicAttack: boolean;
  targetId: number | null;
  aimAngle: number;
  dashDistance: number;
}

export function computeNarutoCloneSpawnOffset(
  facingAngle: number,
  distance: number = NARUTO_CLONE_COMPANION_OFFSET_PX
): { offsetX: number; offsetY: number } {
  const offsetAngle = facingAngle + Math.PI * 0.42;
  return {
    offsetX: Math.cos(offsetAngle) * distance,
    offsetY: Math.sin(offsetAngle) * distance,
  };
}

/**
 * Creates a MLBB-Sun-style Naruto Shadow Clone at spawn coordinates (master's cast position),
 * inheriting Naruto's HP scaling and appearance ready to act & fight autonomously.
 */
export function createNarutoCloneState(
  id: number,
  owner: 'player' | 'bot',
  master: Pick<NarutoCloneMasterInput, 'x' | 'y' | 'facingAngle' | 'radius' | 'maxHp'>,
  spawnX: number = master.x,
  spawnY: number = master.y,
  duration: number = NARUTO_CLONE_DURATION_SEC
): NarutoCloneState {
  const cloneMaxHp = Math.max(45, Math.round(master.maxHp * NARUTO_CLONE_HP_RATIO));
  return {
    id,
    owner,
    x: spawnX,
    y: spawnY,
    vx: 0,
    vy: 0,
    hp: cloneMaxHp,
    maxHp: cloneMaxHp,
    facingAngle: master.facingAngle,
    radius: master.radius,
    life: duration,
    maxLife: duration,
    isMoving: false,
    walkDist: 0,
    moveAnimTime: 0,
    attackTimer: 0,
    attackDuration: 0.24,
    attackCooldown: 0.08,
    hitFlashTimer: 0,
    squashX: 1,
    squashY: 1,
    comboStep: 0,
    targetId: null,
    forcedMotion: null,
  };
}

/**
 * Selects best autonomous target for Naruto's Shadow Clone (coordinated with Naruto's focus target,
 * favoring enemy heroes / lowest-HP / nearest enemies within aggro radius).
 */
export function selectNarutoCloneTarget(
  clone: Pick<NarutoCloneState, 'x' | 'y'>,
  master: Pick<NarutoCloneMasterInput, 'x' | 'y' | 'focusTargetId'>,
  candidates: readonly NarutoCloneTargetCandidate[],
  acquireRange: number = NARUTO_CLONE_ACQUIRE_RANGE_PX
): NarutoCloneTargetCandidate | null {
  let best: NarutoCloneTargetCandidate | null = null;
  let bestScore = Infinity;

  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    if (!c.alive || c.hp <= 0) continue;
    const distFromClone = Math.hypot(c.x - clone.x, c.y - clone.y);
    const distFromMaster = Math.hypot(c.x - master.x, c.y - master.y);
    if (distFromClone > acquireRange + c.radius && distFromMaster > acquireRange + c.radius) {
      continue;
    }

    let score = distFromClone;
    if (master.focusTargetId != null && c.id === master.focusTargetId) {
      score -= 140;
    }
    if (c.isHero) {
      score -= 90;
    }
    if (score < bestScore) {
      bestScore = score;
      best = c;
    }
  }

  return best;
}

/**
 * Advances one simulation step of Naruto's autonomous MLBB-Sun Shadow Clone AI:
 * - Ticks duration & attack timers; dies immediately if HP <= 0 or duration expires.
 * - Rallies to Naruto if separated beyond leash range so it always fights alongside him.
 * - Independently acquires enemies, chases at Naruto's speed, and unleashes Naruto's basic-attack combo.
 */
export function stepNarutoCloneSunAI(
  clone: NarutoCloneState,
  master: NarutoCloneMasterInput,
  candidates: readonly NarutoCloneTargetCandidate[],
  dt: number
): NarutoCloneStepDecision {
  clone.life = Math.max(0, clone.life - dt);
  if (clone.life <= 0 || clone.hp <= 0) {
    return {
      alive: false,
      mode: 'idle',
      triggerBasicAttack: false,
      targetId: null,
      aimAngle: clone.facingAngle,
      dashDistance: 0,
    };
  }

  if (clone.attackTimer > 0) {
    clone.attackTimer = Math.max(0, clone.attackTimer - dt);
  }
  if (clone.attackCooldown > 0) {
    clone.attackCooldown = Math.max(0, clone.attackCooldown - dt);
  }
  if (clone.hitFlashTimer > 0) {
    clone.hitFlashTimer = Math.max(0, clone.hitFlashTimer - dt);
  }
  clone.squashX = lerp(clone.squashX, 1, clamp(dt * 12, 0, 1));
  clone.squashY = lerp(clone.squashY, 1, clamp(dt * 12, 0, 1));

  if (clone.forcedMotion) {
    return {
      alive: true,
      mode: 'chase',
      triggerBasicAttack: false,
      targetId: clone.targetId,
      aimAngle: clone.facingAngle,
      dashDistance: 0,
    };
  }

  const distToMaster = Math.hypot(master.x - clone.x, master.y - clone.y);
  const moveStep = Math.max(60, master.moveSpeed) * dt;

  // Hard leash: if Naruto moves far away, clone regroups to fight alongside Naruto
  if (distToMaster > NARUTO_CLONE_LEASH_RANGE_PX) {
    const ang = Math.atan2(master.y - clone.y, master.x - clone.x);
    const step = Math.min(distToMaster, moveStep * 1.25);
    clone.x += Math.cos(ang) * step;
    clone.y += Math.sin(ang) * step;
    clone.vx = (Math.cos(ang) * step) / Math.max(0.0001, dt);
    clone.vy = (Math.sin(ang) * step) / Math.max(0.0001, dt);
    clone.facingAngle = ang;
    clone.isMoving = true;
    clone.walkDist += step;
    clone.moveAnimTime += dt;
    clone.targetId = null;
    return {
      alive: true,
      mode: 'follow',
      triggerBasicAttack: false,
      targetId: null,
      aimAngle: ang,
      dashDistance: 0,
    };
  }

  const target = selectNarutoCloneTarget(clone, master, candidates);
  if (target) {
    clone.targetId = target.id;
    const dx = target.x - clone.x;
    const dy = target.y - clone.y;
    const dist = Math.hypot(dx, dy);
    const aimAngle = dist > 0.001 ? Math.atan2(dy, dx) : clone.facingAngle;
    clone.facingAngle = aimAngle;

    const meleeReach = master.attackRangeWorld + target.radius;
    const dashReach =
      master.dashRangeWorld > 0 ? meleeReach + master.dashRangeWorld : meleeReach;

    if (dist <= meleeReach) {
      clone.vx = 0;
      clone.vy = 0;
      clone.isMoving = false;
      if (clone.attackCooldown <= 0) {
        clone.attackCooldown = Math.max(0.18, master.attackCooldownSec);
        return {
          alive: true,
          mode: 'attack',
          triggerBasicAttack: true,
          targetId: target.id,
          aimAngle,
          dashDistance: 0,
        };
      }
      return {
        alive: true,
        mode: 'attack',
        triggerBasicAttack: false,
        targetId: target.id,
        aimAngle,
        dashDistance: 0,
      };
    }

    if (dist <= dashReach && clone.attackCooldown <= 0 && master.dashRangeWorld > 0) {
      clone.attackCooldown = Math.max(0.18, master.attackCooldownSec);
      const dashDist = Math.min(master.dashRangeWorld, Math.max(12, dist - master.attackRangeWorld * 0.55));
      clone.vx = 0;
      clone.vy = 0;
      clone.isMoving = true;
      return {
        alive: true,
        mode: 'attack',
        triggerBasicAttack: true,
        targetId: target.id,
        aimAngle,
        dashDistance: dashDist,
      };
    }

    // Autonomous pursuit toward target
    const desiredStop = Math.max(clone.radius + target.radius + 4, meleeReach * 0.72);
    const advance = Math.min(Math.max(0, dist - desiredStop), moveStep);
    if (advance > 0.01) {
      clone.x += Math.cos(aimAngle) * advance;
      clone.y += Math.sin(aimAngle) * advance;
      clone.vx = (Math.cos(aimAngle) * advance) / Math.max(0.0001, dt);
      clone.vy = (Math.sin(aimAngle) * advance) / Math.max(0.0001, dt);
      clone.isMoving = true;
      clone.walkDist += advance;
      clone.moveAnimTime += dt;
    } else {
      clone.vx = 0;
      clone.vy = 0;
      clone.isMoving = false;
    }

    return {
      alive: true,
      mode: 'chase',
      triggerBasicAttack: false,
      targetId: target.id,
      aimAngle,
      dashDistance: 0,
    };
  }

  // No nearby targets: form up beside Naruto naturally
  clone.targetId = null;
  const { offsetX, offsetY } = computeNarutoCloneSpawnOffset(master.facingAngle);
  const slotX = master.x + offsetX;
  const slotY = master.y + offsetY;
  const sdx = slotX - clone.x;
  const sdy = slotY - clone.y;
  const sDist = Math.hypot(sdx, sdy);

  if (sDist > 26) {
    const fAng = Math.atan2(sdy, sdx);
    const step = Math.min(sDist - 12, moveStep);
    clone.x += Math.cos(fAng) * step;
    clone.y += Math.sin(fAng) * step;
    clone.vx = (Math.cos(fAng) * step) / Math.max(0.0001, dt);
    clone.vy = (Math.sin(fAng) * step) / Math.max(0.0001, dt);
    clone.facingAngle = master.isMoving ? fAng : master.facingAngle;
    clone.isMoving = true;
    clone.walkDist += step;
    clone.moveAnimTime += dt;
    return {
      alive: true,
      mode: 'follow',
      triggerBasicAttack: false,
      targetId: null,
      aimAngle: clone.facingAngle,
      dashDistance: 0,
    };
  }

  clone.vx = 0;
  clone.vy = 0;
  clone.isMoving = false;
  clone.facingAngle = master.facingAngle;
  return {
    alive: true,
    mode: 'idle',
    triggerBasicAttack: false,
    targetId: null,
    aimAngle: clone.facingAngle,
    dashDistance: 0,
  };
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
