import { resolveHeroBasicAttackStats, selectBasicAttackTarget, type BasicAttackTargetCandidate } from '../basicAttack';
import { angleDiff, clamp, lerp } from '../rules';
import { COMBO_KAKASHI } from './combo_kakashi';
import { COMBO_LUFFY } from './combo_luffy';
import { COMBO_NARUTO } from './combo_naruto';
import { COMBO_PO } from './combo_po';
import { COMBO_SASUKE } from './combo_sasuke';
import { COMBO_ZORO } from './combo_zoro';
import type {
  ComboHeroId,
  ComboKnockbackMode,
  ComboStepIndex,
  ComboStepSpec,
  HeroComboData,
  ResolvedComboStep,
  ResolvedHeroCombo,
} from './types';

/** Single source of truth for 3D meters -> 2D world pixels conversion */
export const WORLD_SCALE_K = 14;

export const COMBO_AUTO_FACE_RANGE_METERS = 4.0;
export const COMBO_TARGET_HITBOX_MIN_METERS = 1.1;
export const COMBO_TARGET_HITBOX_MAX_METERS = 1.4;

export const COMBO_CHAIN_START_RATIO = 0.55;
export const COMBO_CHAIN_END_GRACE_SEC = 0.25;
export const COMBO_INPUT_BUFFER_SEC = 0.15;
export const COMBO_CANCEL_START_RATIO = 0.70;

export const COMBO_DATA_BY_HERO: Record<ComboHeroId, HeroComboData> = {
  zoro: COMBO_ZORO,
  panda: COMBO_PO,
  naruto: COMBO_NARUTO,
  kakashi: COMBO_KAKASHI,
  luffy: COMBO_LUFFY,
  sasuke: COMBO_SASUKE,
};

export function metersToWorld(meters: number): number {
  return meters * WORLD_SCALE_K;
}

const resolvedCache = new Map<ComboHeroId, ResolvedHeroCombo>();

export function resolveHeroComboRuntime(heroId: ComboHeroId): ResolvedHeroCombo {
  const cached = resolvedCache.get(heroId);
  if (cached) return cached;

  const raw = COMBO_DATA_BY_HERO[heroId];
  const baseStats = resolveHeroBasicAttackStats(heroId);
  const baseRangeWorld = baseStats.rangeWorld;

  const resolveStep = (step: ComboStepSpec): ResolvedComboStep => ({
    ...step,
    lungeWorld: metersToWorld(step.lungeMeters),
    rangeWorld: baseRangeWorld * step.rangeScale,
    aoeRadiusWorld: step.aoeRadiusMeters !== undefined ? metersToWorld(step.aoeRadiusMeters) : baseRangeWorld * step.rangeScale,
    knockbackWorldPerSec: metersToWorld(step.knockbackMetersPerSec),
  });

  const resolved: ResolvedHeroCombo = {
    heroId,
    autoFaceRangeWorld: metersToWorld(COMBO_AUTO_FACE_RANGE_METERS),
    targetHitboxMinWorld: metersToWorld(COMBO_TARGET_HITBOX_MIN_METERS),
    targetHitboxMaxWorld: metersToWorld(COMBO_TARGET_HITBOX_MAX_METERS),
    steps: [
      resolveStep(raw.steps[0]),
      resolveStep(raw.steps[1]),
      resolveStep(raw.steps[2]),
      resolveStep(raw.steps[3]),
    ],
  };

  resolvedCache.set(heroId, resolved);
  return resolved;
}

export function getResolvedComboStep(heroId: ComboHeroId, step: ComboStepIndex): ResolvedComboStep {
  const combo = resolveHeroComboRuntime(heroId);
  return combo.steps[step - 1] ?? combo.steps[0];
}

export function nextComboStepNumber(currentStep: number): ComboStepIndex {
  const normalized = ((Math.max(0, Math.floor(currentStep)) % 4) + 1) as ComboStepIndex;
  return normalized;
}

export function canQueueNextComboStep(elapsed: number, duration: number): boolean {
  if (duration <= 0) return true;
  return elapsed >= duration * COMBO_CHAIN_START_RATIO;
}

export function canCancelComboStep(elapsed: number, duration: number): boolean {
  if (duration <= 0) return true;
  return elapsed >= duration * COMBO_CANCEL_START_RATIO;
}

export function clampComboTargetHitboxRadius(
  rawRadius: number,
  minWorld: number = metersToWorld(COMBO_TARGET_HITBOX_MIN_METERS),
  maxWorld: number = metersToWorld(COMBO_TARGET_HITBOX_MAX_METERS)
): number {
  return clamp(rawRadius, minWorld, maxWorld);
}

export function selectComboAutoFaceTarget(
  originX: number,
  originY: number,
  fallbackAngle: number,
  heroId: ComboHeroId,
  step: ResolvedComboStep,
  candidates: readonly BasicAttackTargetCandidate[]
): { aimAngle: number; targetId: number | null; dist: number } {
  const resolved = resolveHeroComboRuntime(heroId);
  const autoFaceMax = resolved.autoFaceRangeWorld;

  let nearest: BasicAttackTargetCandidate | null = null;
  let nearestDist = Infinity;
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    if (!c.alive || c.hp <= 0) continue;
    const dist = Math.hypot(c.x - originX, c.y - originY);
    if (dist <= autoFaceMax && dist < nearestDist) {
      nearest = c;
      nearestDist = dist;
    }
  }

  if (nearest) {
    return {
      aimAngle: Math.atan2(nearest.y - originY, nearest.x - originX),
      targetId: nearest.id,
      dist: nearestDist,
    };
  }

  const baseStats = resolveHeroBasicAttackStats(heroId);
  const selected = selectBasicAttackTarget(
    originX,
    originY,
    {
      rangeWorld: Math.max(step.rangeWorld, step.aoeRadiusWorld),
      dashWorld: step.lungeWorld,
      archetype: baseStats.archetype,
    },
    candidates
  );

  if (selected) {
    return {
      aimAngle: selected.aimAngle,
      targetId: selected.candidate.id,
      dist: selected.dist,
    };
  }

  return {
    aimAngle: fallbackAngle,
    targetId: null,
    dist: Infinity,
  };
}

export function selectComboHitTargets(
  originX: number,
  originY: number,
  aimAngle: number,
  heroId: ComboHeroId,
  step: ResolvedComboStep,
  candidates: readonly BasicAttackTargetCandidate[],
  overrides?: {
    rangeWorld?: number;
    coneDeg?: number;
    maxTargets?: number;
  }
): BasicAttackTargetCandidate[] {
  const resolved = resolveHeroComboRuntime(heroId);
  const maxTargets = Math.max(1, overrides?.maxTargets ?? step.maxTargets);
  const hits: Array<{ candidate: BasicAttackTargetCandidate; dist: number }> = [];

  if (step.aoeShape === 'circle') {
    const radiusWorld = overrides?.rangeWorld ?? step.aoeRadiusWorld;
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      if (!c.alive || c.hp <= 0) continue;
      const dist = Math.hypot(c.x - originX, c.y - originY);
      const targetHitbox = clampComboTargetHitboxRadius(
        c.radius,
        resolved.targetHitboxMinWorld,
        resolved.targetHitboxMaxWorld
      );
      if (dist <= radiusWorld + targetHitbox) {
        hits.push({ candidate: c, dist });
      }
    }
  } else {
    const rangeWorld = overrides?.rangeWorld ?? step.rangeWorld;
    const coneDeg = overrides?.coneDeg ?? step.coneDeg;
    const halfRad = ((coneDeg * 0.5) * Math.PI) / 180;
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      if (!c.alive || c.hp <= 0) continue;
      const dx = c.x - originX;
      const dy = c.y - originY;
      const dist = Math.hypot(dx, dy);
      const targetHitbox = clampComboTargetHitboxRadius(
        c.radius,
        resolved.targetHitboxMinWorld,
        resolved.targetHitboxMaxWorld
      );
      if (dist > rangeWorld + targetHitbox) continue;
      if (dist > targetHitbox * 0.85) {
        const ang = Math.atan2(dy, dx);
        if (Math.abs(angleDiff(aimAngle, ang)) > halfRad) continue;
      }
      hits.push({ candidate: c, dist });
    }
  }

  hits.sort((a, b) => {
    if (a.candidate.isHero !== b.candidate.isHero) {
      return a.candidate.isHero ? -1 : 1;
    }
    if (a.candidate.hp !== b.candidate.hp) {
      return a.candidate.hp - b.candidate.hp;
    }
    return a.dist - b.dist;
  });

  return hits.slice(0, maxTargets).map((entry) => entry.candidate);
}

export function computeComboKnockbackVector(
  attackerX: number,
  attackerY: number,
  victimX: number,
  victimY: number,
  aimAngle: number,
  mode: ComboKnockbackMode = 'away'
): { x: number; y: number } {
  const dx = victimX - attackerX;
  const dy = victimY - attackerY;
  const dist = Math.hypot(dx, dy);

  if (mode === 'sideways') {
    const fx = Math.cos(aimAngle);
    const fy = Math.sin(aimAngle);
    const cross = fx * dy - fy * dx;
    const sideSign = cross >= 0 ? 1 : -1;
    return {
      x: -fy * sideSign,
      y: fx * sideSign,
    };
  }

  if (dist > 1) {
    return { x: dx / dist, y: dy / dist };
  }
  return { x: Math.cos(aimAngle), y: Math.sin(aimAngle) };
}

export interface ComboPoseSample {
  tiltRad: number;
  liftMeters: number;
  squashX: number;
  squashY: number;
  lungeSpeedWorld: number;
}

export function evaluateComboPose(step: ResolvedComboStep, elapsed: number): ComboPoseSample {
  const dur = Math.max(0.05, step.duration);
  const p = clamp(elapsed / dur, 0, 1);

  const firstHitP = step.hitTimes.length > 0 ? clamp(step.hitTimes[0] / dur, 0.15, 0.85) : 0.4;
  const lastHitP =
    step.hitTimes.length > 0 ? clamp(step.hitTimes[step.hitTimes.length - 1] / dur, 0.2, 0.9) : 0.5;

  let tiltRad = 0;
  if (step.spinTurns && step.spinTurns > 0) {
    const [s0, s1] = step.spinWindow ?? [0.15, 0.85];
    if (p >= s0 && p <= s1) {
      const sp = clamp((p - s0) / Math.max(0.01, s1 - s0), 0, 1);
      tiltRad = sp * step.spinTurns * Math.PI * 2;
    }
  } else {
    const windupTilt = step.windupTiltRad ?? 0;
    const peakTilt = step.tiltPeakRad ?? 0;
    if (p < firstHitP) {
      const wp = p / Math.max(0.01, firstHitP);
      tiltRad = wp < 0.65 ? lerp(0, windupTilt, wp / 0.65) : lerp(windupTilt, peakTilt, (wp - 0.65) / 0.35);
    } else if (p < lastHitP + 0.18) {
      tiltRad = peakTilt;
    } else {
      const rp = clamp((p - (lastHitP + 0.18)) / Math.max(0.01, 1 - (lastHitP + 0.18)), 0, 1);
      tiltRad = lerp(peakTilt, 0, rp);
    }
  }

  let liftMeters = 0;
  if (step.bounceMeters && step.bounceMeters > 0) {
    const b0 = Math.max(0.05, firstHitP - 0.15);
    const b1 = Math.min(0.92, lastHitP + 0.22);
    if (p >= b0 && p <= b1) {
      const bp = (p - b0) / Math.max(0.01, b1 - b0);
      liftMeters = Math.sin(bp * Math.PI) * step.bounceMeters;
    }
  }

  let squashX = 1;
  let squashY = 1;
  const [wSx, wSy] = step.windupSquash ?? [0.94, 1.06];
  const [hSx, hSy] = step.hitSquash ?? [1.16, 0.86];
  if (p < firstHitP) {
    const wp = Math.sin((p / Math.max(0.01, firstHitP)) * Math.PI * 0.5);
    squashX = lerp(1, wSx, wp);
    squashY = lerp(1, wSy, wp);
  } else if (p <= lastHitP + 0.14) {
    squashX = hSx;
    squashY = hSy;
  } else {
    const rp = clamp((p - (lastHitP + 0.14)) / Math.max(0.01, 1 - (lastHitP + 0.14)), 0, 1);
    squashX = lerp(hSx, 1, rp);
    squashY = lerp(hSy, 1, rp);
  }

  let lungeSpeedWorld = 0;
  if (step.lungeWorld > 0) {
    const [l0, l1] = step.lungeWindow ?? [0.05, 0.48];
    if (p >= l0 && p <= l1) {
      const activeDur = Math.max(0.02, (l1 - l0) * dur);
      const lp = (p - l0) / Math.max(0.01, l1 - l0);
      // Bell-shaped speed curve whose integral over [0, 1] is 1.0 (sin(pi * lp) * pi / 2)
      lungeSpeedWorld = (step.lungeWorld / activeDur) * Math.sin(lp * Math.PI) * (Math.PI * 0.5);
    }
  }

  return {
    tiltRad,
    liftMeters,
    squashX,
    squashY,
    lungeSpeedWorld,
  };
}
