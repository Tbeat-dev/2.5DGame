import type { AtlasFxLayerSpec } from '../../render3d/atlasFx';
import { WORLD_SCALE_K } from '../combos/comboEngine';
import { angleDiff, clamp } from '../rules';
import type { HeroId } from '../types';
import {
  MOBA_ENABLED_HERO_IDS,
  USE_MOBA_BASIC_ATTACK,
  type MobaAutoAttackDamageInfo,
  type MobaAutoAttackEvents,
  type MobaAutoAttackOnHitHook,
  type MobaAutoAttackRuntime,
  type MobaBasicAttackHeroData,
  type MobaBasicHeroId,
  type MobaTargetCandidate,
  type MobaTargetKind,
} from './types';

export const MOBA_MAX_ATTACK_SPEED = 2.5;
export const MOBA_MIN_ATTACK_SPEED = 0.05;
export const MOBA_ACQUIRE_RANGE_METERS = 4.0;
export const MOBA_CHASE_ABORT_RANGE_METERS = 8.0;
export const MOBA_HIT_TOLERANCE_METERS = 0.4;
export const MOBA_TARGET_HITBOX_MIN_METERS = 1.1;
export const MOBA_TARGET_HITBOX_MAX_METERS = 1.4;
export const MOBA_MAX_TURN_SEC = 0.1;
export const MOBA_TURN_ALIGN_EPS_RAD = 0.12;
export const MOBA_WHITE_FLASH_SEC = 0.06;

/** Single conversion site from 3D meters to 2D simulation world units (`× WORLD_SCALE_K = 14`). */
export function mobaMetersToWorld(meters: number): number {
  return meters * WORLD_SCALE_K;
}

export function mobaWorldToMeters(worldDist: number): number {
  return worldDist / WORLD_SCALE_K;
}

export interface MobaHeroMetricsWorld {
  attackRangeWorld: number;
  acquireRangeWorld: number;
  chaseAbortRangeWorld: number;
  hitToleranceWorld: number;
  targetHitboxMinWorld: number;
  targetHitboxMaxWorld: number;
}

export function resolveMobaMetricsWorld(attackRangeMeters: number): MobaHeroMetricsWorld {
  return {
    attackRangeWorld: mobaMetersToWorld(attackRangeMeters),
    acquireRangeWorld: mobaMetersToWorld(MOBA_ACQUIRE_RANGE_METERS),
    chaseAbortRangeWorld: mobaMetersToWorld(MOBA_CHASE_ABORT_RANGE_METERS),
    hitToleranceWorld: mobaMetersToWorld(MOBA_HIT_TOLERANCE_METERS),
    targetHitboxMinWorld: mobaMetersToWorld(MOBA_TARGET_HITBOX_MIN_METERS),
    targetHitboxMaxWorld: mobaMetersToWorld(MOBA_TARGET_HITBOX_MAX_METERS),
  };
}

export function isMobaBasicHeroId(heroId: HeroId): heroId is MobaBasicHeroId {
  return (
    heroId === 'zoro' ||
    heroId === 'panda' ||
    heroId === 'naruto' ||
    heroId === 'kakashi' ||
    heroId === 'luffy' ||
    heroId === 'sasuke'
  );
}

export function isMobaBasicAttackEnabledForHero(heroId: HeroId): heroId is MobaBasicHeroId {
  return USE_MOBA_BASIC_ATTACK && isMobaBasicHeroId(heroId) && MOBA_ENABLED_HERO_IDS.has(heroId);
}

const onHitHooks = new Set<MobaAutoAttackOnHitHook>();

export function registerMobaOnHitHook(hook: MobaAutoAttackOnHitHook): () => void {
  onHitHooks.add(hook);
  return () => {
    onHitHooks.delete(hook);
  };
}

export function clearMobaOnHitHooks(): void {
  onHitHooks.clear();
}

export function emitMobaOnHit(
  attackerId: number,
  targetId: number,
  damageInfo: MobaAutoAttackDamageInfo
): void {
  for (const hook of onHitHooks) {
    hook(attackerId, targetId, damageInfo);
  }
}

export function computeEffectiveAS(
  baseAS: number,
  bonusAS: number,
  debugASOverride?: number | null,
  debugBonusASOverride?: number | null
): number {
  if (debugASOverride !== null && debugASOverride !== undefined && debugASOverride > 0) {
    return clamp(debugASOverride, MOBA_MIN_ATTACK_SPEED, MOBA_MAX_ATTACK_SPEED);
  }
  const effBonus =
    debugBonusASOverride !== null && debugBonusASOverride !== undefined
      ? debugBonusASOverride
      : bonusAS;
  const raw = baseAS * (1 + effBonus);
  return clamp(raw, MOBA_MIN_ATTACK_SPEED, MOBA_MAX_ATTACK_SPEED);
}

export function computeAttackTiming(
  baseAS: number,
  bonusAS: number,
  windupRatio: number,
  debugASOverride?: number | null,
  debugBonusASOverride?: number | null
): {
  as: number;
  attackCycleSec: number;
  windupSec: number;
  backswingSec: number;
} {
  const as = computeEffectiveAS(baseAS, bonusAS, debugASOverride, debugBonusASOverride);
  const attackCycleSec = 1 / as;
  const safeRatio = clamp(windupRatio, 0.05, 0.9);
  const windupSec = attackCycleSec * safeRatio;
  const backswingSec = Math.max(0, attackCycleSec - windupSec);
  return { as, attackCycleSec, windupSec, backswingSec };
}

export function clampMobaTargetHitboxRadius(
  rawRadius: number,
  minWorld = mobaMetersToWorld(MOBA_TARGET_HITBOX_MIN_METERS),
  maxWorld = mobaMetersToWorld(MOBA_TARGET_HITBOX_MAX_METERS)
): number {
  return clamp(rawRadius, minWorld, maxWorld);
}

/**
 * Edge-to-edge distance in world units between attacker and target hitboxes.
 * Clamps target hitbox to [1.1m, 1.4m] matching existing game convention.
 */
export function computeEdgeToEdgeDistanceWorld(
  ax: number,
  ay: number,
  aRadius: number,
  tx: number,
  ty: number,
  tRadius: number
): number {
  const centerDist = Math.hypot(tx - ax, ty - ay);
  const clampedTarget = clampMobaTargetHitboxRadius(tRadius);
  return Math.max(0, centerDist - Math.max(0, aRadius) - clampedTarget);
}

const TARGET_PRIORITY: Record<MobaTargetKind, number> = {
  hero: 0,
  creep: 1,
  structure: 2,
};

/**
 * Selects the nearest alive targetable candidate within `acquireRangeWorld` (edge-to-edge).
 * Priority: hero > creep > structure, then nearest edge-to-edge distance.
 */
export function selectMobaTarget(
  originX: number,
  originY: number,
  originRadius: number,
  candidates: readonly MobaTargetCandidate[],
  acquireRangeWorld: number
): { candidate: MobaTargetCandidate; edgeDistWorld: number } | null {
  let best: MobaTargetCandidate | null = null;
  let bestPrio = Infinity;
  let bestDist = Infinity;

  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    if (!c.alive || !c.targetable || c.hp <= 0) continue;
    const edgeDist = computeEdgeToEdgeDistanceWorld(originX, originY, originRadius, c.x, c.y, c.radius);
    if (edgeDist > acquireRangeWorld) continue;
    const prio = TARGET_PRIORITY[c.kind];
    if (prio < bestPrio || (prio === bestPrio && edgeDist < bestDist)) {
      best = c;
      bestPrio = prio;
      bestDist = edgeDist;
    }
  }

  return best ? { candidate: best, edgeDistWorld: bestDist } : null;
}

export function computeTurnDurationSec(angleDeltaRad: number): number {
  const absDiff = Math.abs(angleDeltaRad);
  if (absDiff <= MOBA_TURN_ALIGN_EPS_RAD) return 0;
  return clamp((absDiff / Math.PI) * MOBA_MAX_TURN_SEC, 0.02, MOBA_MAX_TURN_SEC);
}

/**
 * Scales an AtlasFx layer's timing (`delay`, `fps`, `duration`) proportionally
 * to `targetCycleSec / baseCycleSec` so swing peak stays locked to windup end at any AS.
 */
export function scaleAtlasLayerForCycle(
  layer: AtlasFxLayerSpec,
  baseCycleSec: number,
  targetCycleSec: number
): AtlasFxLayerSpec {
  const safeBase = Math.max(0.05, baseCycleSec);
  const ratio = clamp(targetCycleSec / safeBase, 0.15, 4.0);
  const invRatio = 1 / ratio;
  return {
    ...layer,
    fps: Math.max(1, layer.fps * invRatio),
    delay: layer.delay !== undefined ? layer.delay * ratio : undefined,
    duration: layer.duration !== undefined ? layer.duration * ratio : undefined,
  };
}

export function createMobaAutoAttackRuntime(heroId: MobaBasicHeroId): MobaAutoAttackRuntime {
  return {
    heroId,
    state: 'idle',
    targetId: null,
    targetKind: null,
    lockedCommand: false,
    attackHeld: false,
    attackIndex: 0,
    attackCycleSec: 1,
    windupSec: 0.3,
    backswingSec: 0.7,
    stateElapsedSec: 0,
    cooldownRemainingSec: 0,
    hitApplied: false,
    turnStartAngle: 0,
    turnTargetAngle: 0,
    turnDurationSec: 0,
    aimAngle: 0,
    activeSwingFxIds: [],
    triggeredSwingIndices: new Set<number>(),
    lastHitResult: 'none',
    hitsLanded: 0,
    hitsMissed: 0,
    bonusAS: 0,
    debugASOverride: null,
    debugBonusASOverride: null,
  };
}

/** Resets auto-attack cooldown so the next attack can begin immediately (for `resetAutoAttack: true` skills). */
export function resetMobaAutoAttackCooldown(rt: MobaAutoAttackRuntime): void {
  rt.cooldownRemainingSec = 0;
  if (rt.state === 'backswing') {
    rt.state = 'idle';
    rt.stateElapsedSec = 0;
    rt.triggeredSwingIndices.clear();
  }
}

/** Cancels active auto-attack for a skill cast (`resetAutoAttack = false` preserves cooldown on backswing). */
export function cancelMobaAutoAttackForSkill(
  rt: MobaAutoAttackRuntime,
  resetAutoAttack = false
): { cancelActiveSwingFx: boolean } {
  let cancelFx = false;
  if (rt.state === 'windup') {
    // Windup cancel: no damage, does NOT consume cycle
    rt.cooldownRemainingSec = 0;
    rt.lastHitResult = 'canceled_windup';
    cancelFx = true;
  } else if (rt.state === 'backswing') {
    // Backswing cancel: stops animation, keeps cooldownRemainingSec unless skill resets AA
    cancelFx = true;
  }
  rt.state = 'idle';
  rt.stateElapsedSec = 0;
  rt.hitApplied = false;
  rt.lockedCommand = false;
  rt.triggeredSwingIndices.clear();
  if (resetAutoAttack) {
    rt.cooldownRemainingSec = 0;
  }
  return { cancelActiveSwingFx: cancelFx };
}

function findCandidateById(
  candidates: readonly MobaTargetCandidate[],
  targetId: number | null
): MobaTargetCandidate | null {
  if (targetId === null) return null;
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    if (c.id === targetId && c.alive && c.targetable && c.hp > 0) {
      return c;
    }
  }
  return null;
}

export interface StepMobaAutoAttackParams {
  rt: MobaAutoAttackRuntime;
  heroData: MobaBasicAttackHeroData;
  dt: number;
  originX: number;
  originY: number;
  originRadius: number;
  facingAngle: number;
  hasMoveInput: boolean;
  basicPressed: boolean;
  basicHeld: boolean;
  candidates: readonly MobaTargetCandidate[];
}

export function stepMobaAutoAttack(params: StepMobaAutoAttackParams): MobaAutoAttackEvents {
  const {
    rt,
    heroData,
    dt,
    originX,
    originY,
    originRadius,
    facingAngle,
    hasMoveInput,
    basicPressed,
    basicHeld,
    candidates,
  } = params;

  const events: MobaAutoAttackEvents = {
    chaseActive: false,
    chaseDirX: 0,
    chaseDirY: 0,
    lockMovement: false,
    facingAngle,
    spawnSwingLayers: [],
    swingVariantIndex: rt.attackIndex % 4,
    cancelActiveSwingFx: false,
    fireHit: false,
    hitTargetId: null,
    hitVariantIndex: rt.attackIndex % 4,
    hitCycleSec: rt.attackCycleSec,
    hitWindupSec: rt.windupSec,
    hitAttackIndex: rt.attackIndex,
    hitMissedReason: 'none',
  };

  const metrics = resolveMobaMetricsWorld(heroData.attackRangeMeters);
  const timing = computeAttackTiming(
    heroData.baseAS,
    rt.bonusAS,
    heroData.windupRatio,
    rt.debugASOverride,
    rt.debugBonusASOverride
  );
  const baseCycleSec = 1 / Math.max(MOBA_MIN_ATTACK_SPEED, heroData.baseAS);

  const wasHeld = rt.attackHeld;
  rt.attackHeld = basicHeld;
  if (wasHeld && !basicHeld && !basicPressed && rt.state !== 'chase' && rt.state !== 'turn') {
    rt.lockedCommand = false;
  }

  // Cooldown ticks continuously regardless of state (never reset by backswing cancel)
  const prevCooldown = rt.cooldownRemainingSec;
  if (dt > 0 && rt.cooldownRemainingSec > 0) {
    rt.cooldownRemainingSec = Math.max(0, rt.cooldownRemainingSec - dt);
  }
  const cooldownOvershoot = prevCooldown > 0 && prevCooldown <= dt ? Math.max(0, dt - prevCooldown) : 0;

  // Tap command acquires/locks nearest target within 4m (hero > creep > structure)
  if (basicPressed) {
    const picked = selectMobaTarget(
      originX,
      originY,
      originRadius,
      candidates,
      metrics.acquireRangeWorld
    );
    if (picked) {
      rt.targetId = picked.candidate.id;
      rt.targetKind = picked.candidate.kind;
      rt.lockedCommand = true;
    } else if (!findCandidateById(candidates, rt.targetId)) {
      rt.targetId = null;
      rt.targetKind = null;
      rt.lockedCommand = false;
    }
  }

  // Movement input cancels windup (free) or backswing (keeps cooldown) and stops chasing
  if (hasMoveInput) {
    if (rt.state === 'chase') {
      rt.state = 'idle';
      rt.lockedCommand = false;
      rt.stateElapsedSec = 0;
    } else if (rt.state === 'turn') {
      rt.state = 'idle';
      rt.lockedCommand = false;
      rt.stateElapsedSec = 0;
    } else if (rt.state === 'windup') {
      rt.state = 'idle';
      rt.stateElapsedSec = 0;
      rt.hitApplied = false;
      rt.cooldownRemainingSec = 0;
      rt.lockedCommand = false;
      rt.lastHitResult = 'canceled_windup';
      rt.triggeredSwingIndices.clear();
      events.cancelActiveSwingFx = true;
    } else if (rt.state === 'backswing') {
      rt.state = 'idle';
      rt.stateElapsedSec = 0;
      rt.lockedCommand = false;
      rt.triggeredSwingIndices.clear();
      events.cancelActiveSwingFx = true;
      // Intentionally do NOT touch rt.cooldownRemainingSec!
    }
  }

  // Resolve current target validity; if dead/missing/untargetable while holding Đánh, auto-switch
  let target = findCandidateById(candidates, rt.targetId);
  if (!target && rt.attackHeld) {
    const next = selectMobaTarget(
      originX,
      originY,
      originRadius,
      candidates,
      metrics.acquireRangeWorld
    );
    if (next) {
      target = next.candidate;
      rt.targetId = target.id;
      rt.targetKind = target.kind;
      if (!hasMoveInput) rt.lockedCommand = true;
    } else {
      rt.targetId = null;
      rt.targetKind = null;
      rt.lockedCommand = false;
    }
  } else if (!target) {
    rt.targetId = null;
    rt.targetKind = null;
    if (rt.state === 'chase' || rt.state === 'turn') {
      rt.state = 'idle';
      rt.stateElapsedSec = 0;
      rt.lockedCommand = false;
    }
  }

  // Helpers to begin a new swing cycle cleanly
  const beginWindup = (tgt: MobaTargetCandidate, initialElapsed: number) => {
    const aim = Math.atan2(tgt.y - originY, tgt.x - originX);
    rt.state = 'windup';
    rt.stateElapsedSec = initialElapsed;
    rt.hitApplied = false;
    rt.aimAngle = aim;
    rt.attackCycleSec = timing.attackCycleSec;
    rt.windupSec = timing.windupSec;
    rt.backswingSec = timing.backswingSec;
    rt.cooldownRemainingSec = Math.max(0, timing.attackCycleSec - initialElapsed);
    rt.triggeredSwingIndices.clear();
    events.facingAngle = aim;
    events.lockMovement = true;
    events.swingVariantIndex = rt.attackIndex % 4;
  };

  const triggerDueSwingLayers = (variantIdx: number, cycleSec: number) => {
    const variant = heroData.variants[variantIdx % 4];
    const scaledToSpawn: AtlasFxLayerSpec[] = [];
    for (let i = 0; i < variant.swingLayers.length; i++) {
      if (rt.triggeredSwingIndices.has(i)) continue;
      const scaled = scaleAtlasLayerForCycle(variant.swingLayers[i], baseCycleSec, cycleSec);
      if (rt.stateElapsedSec + 1e-9 >= (scaled.delay ?? 0)) {
        rt.triggeredSwingIndices.add(i);
        scaledToSpawn.push({ ...scaled, delay: 0 });
      }
    }
    if (scaledToSpawn.length > 0) {
      events.spawnSwingLayers = scaledToSpawn;
      events.swingVariantIndex = variantIdx % 4;
    }
  };

  const tryStartAttackAt = (tgt: MobaTargetCandidate, initialElapsed: number) => {
    const aim = Math.atan2(tgt.y - originY, tgt.x - originX);
    const turnDur = computeTurnDurationSec(angleDiff(facingAngle, aim));
    if (turnDur > 0 && initialElapsed === 0) {
      rt.state = 'turn';
      rt.stateElapsedSec = 0;
      rt.turnStartAngle = facingAngle;
      rt.turnTargetAngle = aim;
      rt.turnDurationSec = turnDur;
      rt.aimAngle = aim;
      events.lockMovement = true;
      events.facingAngle = facingAngle;
      return;
    }
    beginWindup(tgt, initialElapsed);
    triggerDueSwingLayers(rt.attackIndex, rt.attackCycleSec);
  };

  // Orb-walk / attack-move: when holding Đánh + pushing joystick, move freely until AA ready & target in range
  if (hasMoveInput && rt.state === 'idle' && rt.attackHeld && rt.cooldownRemainingSec <= 0) {
    const orbPick = selectMobaTarget(
      originX,
      originY,
      originRadius,
      candidates,
      metrics.attackRangeWorld
    );
    if (orbPick) {
      target = orbPick.candidate;
      rt.targetId = target.id;
      rt.targetKind = target.kind;
      beginWindup(target, cooldownOvershoot);
      triggerDueSwingLayers(rt.attackIndex, rt.attackCycleSec);
      return events;
    }
  }

  // Advance active states
  if (rt.state === 'idle') {
    if (!hasMoveInput && (rt.lockedCommand || rt.attackHeld)) {
      if (!target && rt.attackHeld) {
        const picked = selectMobaTarget(
          originX,
          originY,
          originRadius,
          candidates,
          metrics.acquireRangeWorld
        );
        if (picked) {
          target = picked.candidate;
          rt.targetId = target.id;
          rt.targetKind = target.kind;
          rt.lockedCommand = true;
        }
      }
      if (target) {
        const edgeDist = computeEdgeToEdgeDistanceWorld(
          originX,
          originY,
          originRadius,
          target.x,
          target.y,
          target.radius
        );
        if (edgeDist > metrics.chaseAbortRangeWorld) {
          rt.targetId = null;
          rt.targetKind = null;
          rt.lockedCommand = false;
        } else if (edgeDist > metrics.attackRangeWorld) {
          rt.state = 'chase';
          rt.stateElapsedSec = 0;
        } else if (rt.cooldownRemainingSec <= 0) {
          tryStartAttackAt(target, cooldownOvershoot);
        } else {
          // Face target while waiting for attackCycle to finish
          events.facingAngle = Math.atan2(target.y - originY, target.x - originX);
        }
      }
    }
  }

  if (rt.state === 'chase') {
    if (!target) {
      rt.state = 'idle';
      rt.lockedCommand = false;
      return events;
    }
    const edgeDist = computeEdgeToEdgeDistanceWorld(
      originX,
      originY,
      originRadius,
      target.x,
      target.y,
      target.radius
    );
    if (edgeDist > metrics.chaseAbortRangeWorld) {
      rt.state = 'idle';
      rt.targetId = null;
      rt.targetKind = null;
      rt.lockedCommand = false;
      return events;
    }
    if (edgeDist <= metrics.attackRangeWorld) {
      if (rt.cooldownRemainingSec <= 0) {
        tryStartAttackAt(target, cooldownOvershoot);
      } else {
        rt.state = 'idle';
        events.facingAngle = Math.atan2(target.y - originY, target.x - originX);
      }
      return events;
    }
    const dx = target.x - originX;
    const dy = target.y - originY;
    const len = Math.max(0.001, Math.hypot(dx, dy));
    events.chaseActive = true;
    events.chaseDirX = dx / len;
    events.chaseDirY = dy / len;
    events.facingAngle = Math.atan2(dy, dx);
    rt.stateElapsedSec += dt;
    return events;
  }

  if (rt.state === 'turn') {
    if (!target) {
      rt.state = 'idle';
      rt.lockedCommand = false;
      return events;
    }
    const edgeDist = computeEdgeToEdgeDistanceWorld(
      originX,
      originY,
      originRadius,
      target.x,
      target.y,
      target.radius
    );
    if (edgeDist > metrics.attackRangeWorld + metrics.hitToleranceWorld) {
      rt.state = 'chase';
      rt.stateElapsedSec = 0;
      return events;
    }
    rt.stateElapsedSec += dt;
    rt.turnTargetAngle = Math.atan2(target.y - originY, target.x - originX);
    const p = rt.turnDurationSec > 0 ? clamp(rt.stateElapsedSec / rt.turnDurationSec, 0, 1) : 1;
    events.facingAngle = rt.turnStartAngle + angleDiff(rt.turnStartAngle, rt.turnTargetAngle) * p;
    events.lockMovement = true;
    if (rt.stateElapsedSec >= rt.turnDurationSec) {
      if (rt.cooldownRemainingSec <= 0) {
        const rem = Math.max(0, rt.stateElapsedSec - rt.turnDurationSec);
        beginWindup(target, rem);
        triggerDueSwingLayers(rt.attackIndex, rt.attackCycleSec);
      } else {
        rt.state = 'idle';
      }
    }
    return events;
  }

  if (rt.state === 'windup') {
    rt.stateElapsedSec += dt;
    if (target) {
      rt.aimAngle = Math.atan2(target.y - originY, target.x - originX);
    }
    events.facingAngle = rt.aimAngle;
    events.lockMovement = true;

    triggerDueSwingLayers(rt.attackIndex, rt.attackCycleSec);

    if (!rt.hitApplied && rt.stateElapsedSec + 1e-9 >= rt.windupSec) {
      rt.hitApplied = true;
      events.fireHit = true;
      events.hitVariantIndex = rt.attackIndex % 4;
      events.hitCycleSec = rt.attackCycleSec;
      events.hitWindupSec = rt.windupSec;
      events.hitAttackIndex = rt.attackIndex;

      if (!target) {
        events.hitMissedReason = 'miss_invalid';
        rt.lastHitResult = 'miss_invalid';
        rt.hitsMissed += 1;
      } else {
        const edgeDist = computeEdgeToEdgeDistanceWorld(
          originX,
          originY,
          originRadius,
          target.x,
          target.y,
          target.radius
        );
        if (edgeDist > metrics.attackRangeWorld + metrics.hitToleranceWorld) {
          events.hitMissedReason = 'miss_out_of_range';
          rt.lastHitResult = 'miss_out_of_range';
          rt.hitsMissed += 1;
        } else {
          events.hitTargetId = target.id;
          events.hitMissedReason = 'none';
          rt.lastHitResult = 'hit';
          rt.hitsLanded += 1;
        }
      }

      // Advance cosmetic 4-variant counter & transition to backswing (consumes full cycle even on miss!)
      const overflow = Math.max(0, rt.stateElapsedSec - rt.windupSec);
      rt.attackIndex += 1;
      rt.state = 'backswing';
      rt.stateElapsedSec = overflow;
      if (!rt.attackHeld) {
        rt.lockedCommand = false;
      }
    }
    return events;
  }

  if (rt.state === 'backswing') {
    rt.stateElapsedSec += dt;
    events.facingAngle = rt.aimAngle;
    events.lockMovement = !hasMoveInput;

    // Trigger any tail swing layers
    const prevIdx = (rt.attackIndex - 1 + 4) % 4;
    const prevVariant = heroData.variants[prevIdx];
    const scaledToSpawn: AtlasFxLayerSpec[] = [];
    for (let i = 0; i < prevVariant.swingLayers.length; i++) {
      if (rt.triggeredSwingIndices.has(i)) continue;
      const scaled = scaleAtlasLayerForCycle(prevVariant.swingLayers[i], baseCycleSec, rt.attackCycleSec);
      if (rt.windupSec + rt.stateElapsedSec + 1e-9 >= (scaled.delay ?? 0)) {
        rt.triggeredSwingIndices.add(i);
        scaledToSpawn.push({ ...scaled, delay: 0 });
      }
    }
    if (scaledToSpawn.length > 0) {
      events.spawnSwingLayers = scaledToSpawn;
      events.swingVariantIndex = prevIdx;
    }

    if (rt.cooldownRemainingSec <= 0 || rt.stateElapsedSec + 1e-9 >= rt.backswingSec) {
      const rem = rt.cooldownRemainingSec <= 0 ? cooldownOvershoot : 0;
      rt.state = 'idle';
      rt.stateElapsedSec = 0;
      rt.triggeredSwingIndices.clear();
      if (rt.attackHeld && rt.cooldownRemainingSec <= 0) {
        let nextTarget = target;
        if (!nextTarget) {
          const picked = selectMobaTarget(
            originX,
            originY,
            originRadius,
            candidates,
            metrics.acquireRangeWorld
          );
          if (picked) {
            nextTarget = picked.candidate;
            rt.targetId = nextTarget.id;
            rt.targetKind = nextTarget.kind;
            rt.lockedCommand = true;
          }
        }
        if (nextTarget) {
          const edgeDist = computeEdgeToEdgeDistanceWorld(
            originX,
            originY,
            originRadius,
            nextTarget.x,
            nextTarget.y,
            nextTarget.radius
          );
          if (edgeDist <= metrics.attackRangeWorld) {
            tryStartAttackAt(nextTarget, rem);
          } else if (edgeDist <= metrics.chaseAbortRangeWorld && !hasMoveInput) {
            rt.state = 'chase';
            rt.stateElapsedSec = 0;
          }
        }
      }
    }
    return events;
  }

  return events;
}
