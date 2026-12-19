import { clamp, isPointInCone, isPointInStrip } from './rules';
import type { HeroId, Player } from './types';

export type SkillSlot = 'q' | 'e' | 'r';
export type SkillIndicatorType = 'self' | 'direction' | 'cone' | 'area';
export type SkillAimInputSource = 'keyboard' | 'touch';

/** Quick-tap threshold in milliseconds: tapping faster triggers smart-cast. */
export const SMART_CAST_THRESHOLD_MS = 150;

/**
 * Declarative targeting configuration per skill.
 * All distance / width / radius values are in 2D simulation units matching
 * engine damage hitboxes (14 units = 1m in 3D space via WORLD_SCALE_K).
 */
export interface SkillTargetConfig {
  key: 'Q' | 'E' | 'R';
  type: SkillIndicatorType;
  /** Maximum cast reach from caster center (for 'self', matches effect radius). */
  castRange: number;
  /** Full corridor width for 'direction' skills (matches strip halfWidth * 2). */
  width?: number;
  /** Full cone spread angle in degrees for 'cone' skills (matches isPointInCone). */
  angle?: number;
  /** Effect circle radius for 'area' and 'self' skills. */
  radius?: number;
  /** Base cooldown in seconds. */
  cooldown: number;
  /** True when the skill locks onto a single enemy target inside castRange. */
  requiresTarget?: boolean;
}

export interface TargetableUnit {
  id: number;
  x: number;
  y: number;
  radius: number;
  alive: boolean;
}

export interface SkillAimState {
  active: boolean;
  slot: SkillSlot | null;
  type: SkillIndicatorType;
  castRange: number;
  width: number;
  angleDeg: number;
  radius: number;
  requiresTarget: boolean;
  originX: number;
  originY: number;
  targetX: number;
  targetY: number;
  aimAngle: number;
  isCanceled: boolean;
  inputSource: SkillAimInputSource;
  targetedEnemyIds: number[];
}

export function createEmptySkillAimState(): SkillAimState {
  return {
    active: false,
    slot: null,
    type: 'direction',
    castRange: 0,
    width: 72,
    angleDeg: 60,
    radius: 120,
    requiresTarget: false,
    originX: 0,
    originY: 0,
    targetX: 0,
    targetY: 0,
    aimAngle: 0,
    isCanceled: false,
    inputSource: 'keyboard',
    targetedEnemyIds: [],
  };
}

/**
 * Baseline basic-attack & skill-range formulas:
 * - Melee display basic attack ring radius: 2.5m (35) + hero radius (18) = 53
 * - Dash & melee extended skills: basic * 4 = 212
 * - Ranged heroes (apocalypse, chopper, thor, doraemon) basic attack: 105 -> skill range * 2 = 210
 */
export const MELEE_DISPLAY_BASIC_RANGE = 53;
export const MELEE_DASH_SKILL_RANGE = MELEE_DISPLAY_BASIC_RANGE * 4;
export const RANGED_BASIC_ATTACK_RANGE = 105;
export const RANGED_SKILL_MAX_RANGE = RANGED_BASIC_ATTACK_RANGE * 2;

/**
 * Per-hero declarative targeting configuration.
 * Dimensions strictly match the actual damage hitboxes in GameEngine.
 */
export const HERO_SKILL_TARGET_CONFIGS: Record<HeroId, Record<SkillSlot, SkillTargetConfig>> = {
  zoro: {
    // Blink & strip slash capped at 4x melee basic range (212)
    q: { key: 'Q', type: 'direction', castRange: MELEE_DASH_SKILL_RANGE, width: 156, cooldown: 10 },
    // Piercing wave capped at 212, projectile radius 68 -> width 136
    e: { key: 'E', type: 'direction', castRange: MELEE_DASH_SKILL_RANGE, width: 136, cooldown: 1.5 },
    // Default stance: parry aura around self (recast with reflectCharges overrides to direction 212)
    r: { key: 'R', type: 'self', castRange: 120, radius: 120, cooldown: 10 },
  },
  apocalypse: {
    // Ranged hero: 2x basic attack range (210), half-width 42 -> width 84
    q: { key: 'Q', type: 'direction', castRange: RANGED_SKILL_MAX_RANGE, width: 84, cooldown: 6 },
    // 5-pellet scatter cone 30° (-15°..+15°), pellet reach 210
    e: { key: 'E', type: 'cone', castRange: RANGED_SKILL_MAX_RANGE, angle: 30, cooldown: 8 },
    // Missile travel range 210, corridor width 64
    r: { key: 'R', type: 'direction', castRange: RANGED_SKILL_MAX_RANGE, width: 64, cooldown: 25 },
  },
  chopper: {
    // Self heal + speed boost
    q: { key: 'Q', type: 'self', castRange: 140, radius: 140, cooldown: 6 },
    // Piercing knockback wave range 210, radius 76 -> width 152
    e: { key: 'E', type: 'direction', castRange: RANGED_SKILL_MAX_RANGE, width: 152, cooldown: 4 },
    // Healing & damage-reduction aura radius 210
    r: { key: 'R', type: 'self', castRange: RANGED_SKILL_MAX_RANGE, radius: RANGED_SKILL_MAX_RANGE, cooldown: 25 },
  },
  panda: {
    // Pull + stun + shield radius 192 around self
    q: { key: 'Q', type: 'self', castRange: 192, radius: 192, cooldown: 8 },
    // Roll distance 212 (4x melee basic), collision width ~72
    e: { key: 'E', type: 'direction', castRange: MELEE_DASH_SKILL_RANGE, width: 72, cooldown: 6 },
    // Targeted leap to enemy inside 212
    r: { key: 'R', type: 'area', castRange: MELEE_DASH_SKILL_RANGE, radius: 96, cooldown: 20, requiresTarget: true },
  },
  thor: {
    // Homing chain lightning to enemy near aim point inside 210
    q: { key: 'Q', type: 'area', castRange: RANGED_SKILL_MAX_RANGE, radius: 110, cooldown: 3, requiresTarget: true },
    // Delayed sky lightning at clamped point up to 210, strike radius 120
    e: { key: 'E', type: 'area', castRange: RANGED_SKILL_MAX_RANGE, radius: 120, cooldown: 8 },
    // Hammer throw to clamped point up to 210, explosion & lightning field radius 192
    r: { key: 'R', type: 'area', castRange: RANGED_SKILL_MAX_RANGE, radius: 192, cooldown: 25 },
  },
  naruto: {
    // Self Shadow Clone summon
    q: { key: 'Q', type: 'self', castRange: 140, radius: 140, cooldown: 5 },
    // Rasengan dash 212 (4x melee basic), contact width ~72
    e: { key: 'E', type: 'direction', castRange: MELEE_DASH_SKILL_RANGE, width: 72, cooldown: 8 },
    // Rasenshuriken to clamped point up to 212, explosion & vortex radius 144
    r: { key: 'R', type: 'area', castRange: MELEE_DASH_SKILL_RANGE, radius: 144, cooldown: 25 },
  },
  kakashi: {
    // Copy enemy skill E within 212 (when borrowed, dynamically uses borrowed hero's E config)
    q: { key: 'Q', type: 'area', castRange: MELEE_DASH_SKILL_RANGE, radius: 100, cooldown: 7, requiresTarget: true },
    // Raikiri dash 212 (4x melee basic), contact width ~72
    e: { key: 'E', type: 'direction', castRange: MELEE_DASH_SKILL_RANGE, width: 72, cooldown: 8 },
    // Kamui stasis zone around self radius 192
    r: { key: 'R', type: 'self', castRange: 192, radius: 192, cooldown: 30 },
  },
  doraemon: {
    // Electric trap at clamped point up to 210, radius 84
    q: { key: 'Q', type: 'area', castRange: RANGED_SKILL_MAX_RANGE, radius: 84, cooldown: 8 },
    // Anywhere Door portal at clamped point up to 210, radius 84
    e: { key: 'E', type: 'area', castRange: RANGED_SKILL_MAX_RANGE, radius: 84, cooldown: 8 },
    // Cyclone orb at clamped point up to 210, detonation radius 168
    r: { key: 'R', type: 'area', castRange: RANGED_SKILL_MAX_RANGE, radius: 168, cooldown: 25 },
  },
  luffy: {
    // Gomu Gomu straight punch length 212, half-width 44 -> width 88
    q: { key: 'Q', type: 'direction', castRange: MELEE_DASH_SKILL_RANGE, width: 88, cooldown: 8 },
    // Giant dash 212 + slam
    e: { key: 'E', type: 'direction', castRange: MELEE_DASH_SKILL_RANGE, width: 112, cooldown: 10 },
    // Gatling 5-wave cone range 212, full angle 80°
    r: { key: 'R', type: 'cone', castRange: MELEE_DASH_SKILL_RANGE, angle: 80, cooldown: 25 },
  },
  sasuke: {
    // Chidori dash 212 (4x melee basic), hit width ~98
    q: { key: 'Q', type: 'direction', castRange: MELEE_DASH_SKILL_RANGE, width: 98, cooldown: 6 },
    // Counter stance self (counter recast overrides to area 212 / radius 144)
    e: { key: 'E', type: 'self', castRange: 120, radius: 120, cooldown: 8 },
    // Susanoo self burst radius 192 (Indra recast overrides to area 212 / radius 192)
    r: { key: 'R', type: 'self', castRange: 192, radius: 192, cooldown: 20 },
  },
};

/**
 * Resolves the active targeting config for an actor and slot,
 * accounting for dynamic skill recasts (Zoro reflect, Sasuke Indra/Counter, Kakashi Copy).
 */
export function getEffectiveSkillTargetConfig(
  actor: Pick<
    Player,
    | 'heroId'
    | 'reflectCharges'
    | 'sasukeIndraReadyTimer'
    | 'sasukeCounterMarkTimer'
    | 'kakashiBorrowedHeroId'
  >,
  slot: SkillSlot
): SkillTargetConfig {
  if (actor.heroId === 'zoro' && slot === 'r' && actor.reflectCharges > 0) {
    return { key: 'R', type: 'direction', castRange: MELEE_DASH_SKILL_RANGE, width: 144, cooldown: 0 };
  }
  if (actor.heroId === 'sasuke' && slot === 'r' && actor.sasukeIndraReadyTimer > 0) {
    return { key: 'R', type: 'area', castRange: MELEE_DASH_SKILL_RANGE, radius: 192, cooldown: 0 };
  }
  if (actor.heroId === 'sasuke' && slot === 'e' && actor.sasukeCounterMarkTimer > 0) {
    return { key: 'E', type: 'area', castRange: MELEE_DASH_SKILL_RANGE, radius: 144, cooldown: 0 };
  }
  if (actor.heroId === 'kakashi' && slot === 'q' && actor.kakashiBorrowedHeroId) {
    const borrowed = HERO_SKILL_TARGET_CONFIGS[actor.kakashiBorrowedHeroId].e;
    return { ...borrowed, key: 'Q', cooldown: 0 };
  }
  return HERO_SKILL_TARGET_CONFIGS[actor.heroId][slot];
}

/**
 * Clamps a desired world aim point inside `castRange` around `(originX, originY)`.
 * Returns the clamped coordinates and resolved aim angle (falling back to `fallbackAngle`
 * when the pointer is directly on top of the caster).
 */
export function clampAimPointToRange(
  originX: number,
  originY: number,
  rawX: number,
  rawY: number,
  castRange: number,
  fallbackAngle: number
): { targetX: number; targetY: number; aimAngle: number; distance: number } {
  const dx = rawX - originX;
  const dy = rawY - originY;
  const dist = Math.hypot(dx, dy);
  const safeRange = Math.max(0, castRange);

  if (dist < 1e-3) {
    return {
      targetX: originX,
      targetY: originY,
      aimAngle: fallbackAngle,
      distance: 0,
    };
  }

  const clampedDist = Math.min(dist, safeRange);
  const ux = dx / dist;
  const uy = dy / dist;
  return {
    targetX: originX + ux * clampedDist,
    targetY: originY + uy * clampedDist,
    aimAngle: Math.atan2(uy, ux),
    distance: clampedDist,
  };
}

/**
 * Converts a normalized mobile joystick vector `(normX, normY)` (in [-1, 1], length <= 1)
 * rotated by optional camera yaw into a world target point within `castRange`.
 */
export function resolveJoystickAimTarget(
  originX: number,
  originY: number,
  normX: number,
  normY: number,
  castRange: number,
  fallbackAngle: number,
  camYawRad = 0
): { targetX: number; targetY: number; aimAngle: number; distance: number } {
  const mag = Math.hypot(normX, normY);
  if (mag < 0.08) {
    const defaultDist = castRange * 0.65;
    return {
      targetX: originX + Math.cos(fallbackAngle) * defaultDist,
      targetY: originY + Math.sin(fallbackAngle) * defaultDist,
      aimAngle: fallbackAngle,
      distance: defaultDist,
    };
  }

  const clampedMag = clamp(mag, 0, 1);
  let dirX = normX / mag;
  let dirY = normY / mag;
  if (camYawRad !== 0) {
    const cos = Math.cos(camYawRad);
    const sin = Math.sin(camYawRad);
    const rx = dirX * cos - dirY * sin;
    const ry = dirX * sin + dirY * cos;
    dirX = rx;
    dirY = ry;
  }

  const dist = clampedMag * Math.max(0, castRange);
  return {
    targetX: originX + dirX * dist,
    targetY: originY + dirY * dist,
    aimAngle: Math.atan2(dirY, dirX),
    distance: dist,
  };
}

/**
 * Finds the nearest alive enemy within `maxRange + enemy.radius`.
 */
export function findNearestEnemyInRange(
  originX: number,
  originY: number,
  maxRange: number,
  enemies: readonly TargetableUnit[]
): TargetableUnit | null {
  let best: TargetableUnit | null = null;
  let bestDist = Infinity;
  for (let i = 0; i < enemies.length; i++) {
    const en = enemies[i];
    if (!en.alive) continue;
    const dist = Math.hypot(en.x - originX, en.y - originY);
    if (dist <= maxRange + en.radius && dist < bestDist) {
      bestDist = dist;
      best = en;
    }
  }
  return best;
}

/**
 * Smart-cast resolution (used when skill key/button is tapped for < 150ms):
 * 1. Lock onto the nearest alive enemy within `config.castRange + enemy.radius`.
 * 2. If no enemy is in range, cast along the character's current `facingAngle`.
 */
export function resolveSmartCastTarget(
  originX: number,
  originY: number,
  facingAngle: number,
  config: SkillTargetConfig,
  enemies: readonly TargetableUnit[]
): { targetX: number; targetY: number; aimAngle: number; lockedEnemyId: number | null } {
  if (config.type === 'self') {
    return {
      targetX: originX,
      targetY: originY,
      aimAngle: facingAngle,
      lockedEnemyId: null,
    };
  }

  const nearest = findNearestEnemyInRange(originX, originY, config.castRange, enemies);
  if (nearest) {
    const clamped = clampAimPointToRange(
      originX,
      originY,
      nearest.x,
      nearest.y,
      config.castRange,
      facingAngle
    );
    return {
      targetX: clamped.targetX,
      targetY: clamped.targetY,
      aimAngle: clamped.aimAngle,
      lockedEnemyId: nearest.id,
    };
  }

  const fallbackDist = config.type === 'area' ? config.castRange * 0.7 : config.castRange;
  return {
    targetX: originX + Math.cos(facingAngle) * fallbackDist,
    targetY: originY + Math.sin(facingAngle) * fallbackDist,
    aimAngle: facingAngle,
    lockedEnemyId: null,
  };
}

/**
 * Returns the IDs of all alive enemies currently inside the active skill indicator
 * so the renderer can highlight them with a bright rim/outline.
 * Matches engine hitbox rules (`isPointInStrip`, `isPointInCone`, circle radius).
 */
export function findTargetedEnemyIds(
  aim: Pick<
    SkillAimState,
    | 'active'
    | 'isCanceled'
    | 'type'
    | 'castRange'
    | 'width'
    | 'angleDeg'
    | 'radius'
    | 'requiresTarget'
    | 'originX'
    | 'originY'
    | 'targetX'
    | 'targetY'
    | 'aimAngle'
  >,
  enemies: readonly TargetableUnit[]
): number[] {
  if (!aim.active || aim.isCanceled) return [];

  const result: number[] = [];

  if (aim.type === 'self') {
    const effRadius = aim.radius > 0 ? aim.radius : aim.castRange;
    for (let i = 0; i < enemies.length; i++) {
      const en = enemies[i];
      if (!en.alive) continue;
      if (Math.hypot(en.x - aim.originX, en.y - aim.originY) <= effRadius + en.radius) {
        result.push(en.id);
      }
    }
    return result;
  }

  if (aim.type === 'direction') {
    const dirX = Math.cos(aim.aimAngle);
    const dirY = Math.sin(aim.aimAngle);
    const endX = aim.originX + dirX * aim.castRange;
    const endY = aim.originY + dirY * aim.castRange;
    const halfWidth = Math.max(12, aim.width * 0.5);
    for (let i = 0; i < enemies.length; i++) {
      const en = enemies[i];
      if (!en.alive) continue;
      const along = (en.x - aim.originX) * dirX + (en.y - aim.originY) * dirY;
      if (
        along >= -en.radius &&
        isPointInStrip(en.x, en.y, aim.originX, aim.originY, endX, endY, aim.castRange, halfWidth + en.radius)
      ) {
        result.push(en.id);
      }
    }
    return result;
  }

  if (aim.type === 'cone') {
    const endX = aim.originX + Math.cos(aim.aimAngle) * aim.castRange;
    const endY = aim.originY + Math.sin(aim.aimAngle) * aim.castRange;
    for (let i = 0; i < enemies.length; i++) {
      const en = enemies[i];
      if (!en.alive) continue;
      if (
        isPointInCone(
          en.x,
          en.y,
          aim.originX,
          aim.originY,
          endX,
          endY,
          aim.castRange + en.radius,
          aim.angleDeg
        )
      ) {
        result.push(en.id);
      }
    }
    return result;
  }

  // 'area'
  if (aim.requiresTarget) {
    let bestId: number | null = null;
    let bestDistToAim = Infinity;
    for (let i = 0; i < enemies.length; i++) {
      const en = enemies[i];
      if (!en.alive) continue;
      if (Math.hypot(en.x - aim.originX, en.y - aim.originY) > aim.castRange + en.radius) {
        continue;
      }
      const dAim = Math.hypot(en.x - aim.targetX, en.y - aim.targetY);
      if (dAim < bestDistToAim) {
        bestDistToAim = dAim;
        bestId = en.id;
      }
    }
    if (bestId !== null) result.push(bestId);
    return result;
  }

  const effRadius = Math.max(16, aim.radius);
  for (let i = 0; i < enemies.length; i++) {
    const en = enemies[i];
    if (!en.alive) continue;
    if (Math.hypot(en.x - aim.targetX, en.y - aim.targetY) <= effRadius + en.radius) {
      result.push(en.id);
    }
  }
  return result;
}

/**
 * Converts a 2D game aim angle (where 0 = +X, +PI/2 = +Y/+Z) into a Three.js Y-axis rotation
 * for geometry built facing local +X on the XZ ground plane.
 */
export function aimAngleToThreeRotY(aimAngle: number): number {
  return -aimAngle;
}

export const BASIC_ATTACK_RING_HOLD_SEC = 0.48;
export const BASIC_ATTACK_RING_FADE_SEC = 0.22;

/**
 * True basic-attack hit reach / projectile travel distance in 2D engine units
 * matching `performActorBasicAttack` for all 10 heroes.
 */
export const HERO_TRUE_BASIC_ATTACK_RANGES: Record<HeroId, number> = {
  zoro: 92,
  panda: 100,
  naruto: 114,
  kakashi: 114,
  sasuke: 118,
  luffy: 109,
  chopper: 105,
  thor: 105,
  doraemon: 105,
  apocalypse: 105,
};

/**
 * Resolves the actor's true effective basic-attack range in 2D simulation units
 * (matching actual melee reach / projectile travel distance, including temporary buffs).
 */
export function resolveEffectiveBasicAttackRange(
  actor: Pick<
    Player,
    | 'heroId'
    | 'scatterShots'
    | 'narutoShots'
    | 'narutoQBuffTimer'
    | 'kakashiEmpowerTimer'
    | 'sasukeSusanooTimer'
  >
): number {
  if (actor.heroId === 'zoro' && actor.scatterShots > 0) {
    return 124;
  }
  if (actor.heroId === 'kakashi' && actor.kakashiEmpowerTimer > 0) {
    return MELEE_DASH_SKILL_RANGE;
  }
  if (actor.heroId === 'sasuke' && actor.sasukeSusanooTimer > 0) {
    return 138;
  }
  return HERO_TRUE_BASIC_ATTACK_RANGES[actor.heroId] ?? 92;
}

/**
 * Pure alpha curve for the player-only basic-attack ground range line.
 * Returns 0 (hidden) when idle, 1 during the active hold window, and fades smoothly to 0.
 */
export function computeBasicAttackRingAlpha(
  remainingTimer: number,
  fadeDuration = BASIC_ATTACK_RING_FADE_SEC
): number {
  if (remainingTimer <= 0) return 0;
  const safeFade = Math.max(0.01, fadeDuration);
  return clamp(remainingTimer / safeFade, 0, 1);
}
