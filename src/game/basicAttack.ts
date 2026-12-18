import {
  ARCHETYPE_CONFIG,
  ARCHETYPE_SWITCH_HOTKEYS,
  BALANCE,
  HERO_ARCHETYPE_BY_ID,
  HERO_UNIT_TO_WORLD,
} from '../../heroes.config.js';
import { angleDiff } from './rules';
import type { HeroId } from './types';

export type HeroArchetypeId = keyof typeof ARCHETYPE_CONFIG;
export type BasicAttackDeliveryType = 'projectile' | 'cone';

export interface ResolvedBasicAttackStats {
  heroId: HeroId;
  archetype: HeroArchetypeId;
  label: string;
  type: BasicAttackDeliveryType;
  rangeWorld: number;
  damage: number;
  attackSpeed: number;
  cooldownSec: number;
  hitDelay: number;
  speedWorld: number;
  widthWorld: number;
  dashWorld: number;
  coneDeg: number;
  maxTargets: number;
  critChance: number;
  critMultiplier: number;
}

export interface BasicAttackTargetCandidate {
  id: number;
  x: number;
  y: number;
  radius: number;
  hp: number;
  isHero: boolean;
  alive: boolean;
}

export interface SelectedBasicAttackTarget {
  candidate: BasicAttackTargetCandidate;
  dist: number;
  aimAngle: number;
}

export function resolveHeroArchetype(heroId: HeroId): HeroArchetypeId {
  return (HERO_ARCHETYPE_BY_ID[heroId] as HeroArchetypeId) ?? 'fighter';
}

export function resolveHeroIdForSwitchHotkey(code: string): HeroId | null {
  const entry = ARCHETYPE_SWITCH_HOTKEYS.find((item) => item.keyCode === code);
  return (entry?.heroId as HeroId) ?? null;
}

export function resolveHeroBasicAttackStats(
  heroId: HeroId,
  balance: { damage: number; attackSpeed: number; range: number } = BALANCE,
  unitScale: number = HERO_UNIT_TO_WORLD
): ResolvedBasicAttackStats {
  const archetype = resolveHeroArchetype(heroId);
  const raw = ARCHETYPE_CONFIG[archetype];
  const attackSpeed = Math.max(0.05, raw.attackSpeed * balance.attackSpeed);
  const rangeWorld = Math.max(10, raw.range * balance.range * unitScale);
  return {
    heroId,
    archetype,
    label: raw.label,
    type: raw.type as BasicAttackDeliveryType,
    rangeWorld,
    damage: Math.max(1, Math.round(raw.damage * balance.damage)),
    attackSpeed,
    cooldownSec: 1 / attackSpeed,
    hitDelay: Math.max(0, raw.hitDelay),
    speedWorld: raw.speed * unitScale,
    widthWorld: raw.width * unitScale,
    dashWorld: raw.dash * unitScale,
    coneDeg: raw.coneDeg,
    maxTargets: raw.maxTargets,
    critChance: raw.critChance,
    critMultiplier: raw.critMultiplier,
  };
}

export interface BasicAttackBuffState {
  heroId: HeroId;
  scatterShots?: number;
  apocAspdBoostTimer?: number;
  narutoShots?: number;
  narutoQBuffTimer?: number;
  kakashiEmpowerTimer: number;
}

/**
 * Naruto Q now summons a 3s player-mirroring Shadow Clone instead of converting basic attacks into projectiles.
 */
export function isNarutoQShotsActive(
  _actor: Pick<BasicAttackBuffState, 'heroId' | 'narutoShots' | 'narutoQBuffTimer'>
): boolean {
  return false;
}

export function isZoroScatterActive(
  actor: Pick<BasicAttackBuffState, 'heroId' | 'scatterShots'>
): boolean {
  return actor.heroId === 'zoro' && (actor.scatterShots ?? 0) > 0;
}

export function isKakashiEmpoweredActive(
  actor: Pick<BasicAttackBuffState, 'heroId' | 'kakashiEmpowerTimer'>
): boolean {
  return actor.heroId === 'kakashi' && actor.kakashiEmpowerTimer > 0;
}

export function resolveActorBasicAttackStats(
  actor: BasicAttackBuffState,
  balance: { damage: number; attackSpeed: number; range: number } = BALANCE,
  unitScale: number = HERO_UNIT_TO_WORLD
): ResolvedBasicAttackStats {
  const base = resolveHeroBasicAttackStats(actor.heroId, balance, unitScale);
  if (isZoroScatterActive(actor)) {
    const boostedAspd = base.attackSpeed * 1.4;
    return {
      ...base,
      label: 'Nhất Thiểm Tán Xạ',
      rangeWorld: 124,
      coneDeg: 155,
      maxTargets: 5,
      attackSpeed: boostedAspd,
      cooldownSec: 1 / boostedAspd,
      hitDelay: Math.max(0.05, Number((base.hitDelay / 1.4).toFixed(3))),
    };
  }
  if (actor.heroId === 'apocalypse' && (actor.apocAspdBoostTimer ?? 0) > 0) {
    const boostedAspd = base.attackSpeed * 1.4;
    return {
      ...base,
      label: 'Bắn Nhanh 3 Viên',
      attackSpeed: boostedAspd,
      cooldownSec: 1 / boostedAspd,
      hitDelay: Math.max(0.05, Number((base.hitDelay / 1.4).toFixed(3))),
    };
  }
  if (isKakashiEmpoweredActive(actor)) {
    return {
      ...base,
      label: 'Lôi Độn Thuật',
      rangeWorld: 300,
      dashWorld: 0,
      hitDelay: 0.06,
    };
  }
  return base;
}

export function consumeApocalypseBurstState(actor: {
  heroId: HeroId;
  apocCastBurstCount: number;
  apocBurstReady: boolean;
  apocReloadTimer: number;
}): { fireBurst: boolean; source: 'none' | 'cast' | 'passive' } {
  if (actor.heroId !== 'apocalypse') {
    return { fireBurst: false, source: 'none' };
  }
  if (actor.apocCastBurstCount > 0) {
    actor.apocCastBurstCount = Math.max(0, actor.apocCastBurstCount - 1);
    return { fireBurst: true, source: 'cast' };
  }
  if (actor.apocBurstReady) {
    actor.apocBurstReady = false;
    actor.apocReloadTimer = 3.0;
    return { fireBurst: true, source: 'passive' };
  }
  return { fireBurst: false, source: 'none' };
}

/**
 * Selects the best alive target inside attack reach according to Liên Quân targeting:
 * 1) Enemy hero first (`isHero === true`), then non-hero enemy (`isHero === false`)
 * 2) Lowest HP (`hp` ascending)
 * 3) Nearest distance (`dist` ascending)
 */
export function selectBasicAttackTarget(
  originX: number,
  originY: number,
  stats: Pick<ResolvedBasicAttackStats, 'rangeWorld' | 'dashWorld' | 'archetype'>,
  candidates: readonly BasicAttackTargetCandidate[]
): SelectedBasicAttackTarget | null {
  const searchRadius =
    stats.dashWorld > 0 ? stats.rangeWorld + stats.dashWorld : stats.rangeWorld;

  let best: BasicAttackTargetCandidate | null = null;
  let bestDist = Infinity;

  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    if (!c.alive || c.hp <= 0) continue;
    const dist = Math.hypot(c.x - originX, c.y - originY);
    const maxAllowed =
      stats.dashWorld > 0 ? Math.max(searchRadius, stats.rangeWorld + c.radius) : searchRadius + c.radius;
    if (dist > maxAllowed) continue;

    if (!best) {
      best = c;
      bestDist = dist;
      continue;
    }

    if (c.isHero !== best.isHero) {
      if (c.isHero) {
        best = c;
        bestDist = dist;
      }
      continue;
    }

    if (c.hp !== best.hp) {
      if (c.hp < best.hp) {
        best = c;
        bestDist = dist;
      }
      continue;
    }

    if (dist < bestDist) {
      best = c;
      bestDist = dist;
    }
  }

  if (!best) return null;
  return {
    candidate: best,
    dist: bestDist,
    aimAngle: Math.atan2(best.y - originY, best.x - originX),
  };
}

/**
 * Assassin dashes ONLY when target distance is strictly beyond `range` and within `range + dash`.
 */
export function shouldAssassinDash(
  targetDist: number,
  rangeWorld: number,
  dashWorld: number
): boolean {
  if (dashWorld <= 0) return false;
  return targetDist > rangeWorld && targetDist <= rangeWorld + dashWorld;
}

/**
 * Computes safe assassin dash step distance so the hero closes into cone range without overshooting behind the target.
 */
export function computeAssassinDashDistance(
  targetDist: number,
  rangeWorld: number,
  dashWorld: number
): number {
  if (!shouldAssassinDash(targetDist, rangeWorld, dashWorld)) return 0;
  const desiredLandingDist = rangeWorld * 0.65;
  const needed = Math.max(0, targetDist - desiredLandingDist);
  return Math.min(dashWorld, needed);
}

/**
 * Filters and ranks cone-hit targets strictly by distance, cone angle, targeting priority, and `maxTargets` cap.
 */
export function selectConeHitTargets(
  originX: number,
  originY: number,
  aimAngle: number,
  rangeWorld: number,
  coneDeg: number,
  maxTargets: number,
  candidates: readonly BasicAttackTargetCandidate[]
): BasicAttackTargetCandidate[] {
  const halfRad = ((coneDeg * 0.5) * Math.PI) / 180;
  const hits: Array<{ candidate: BasicAttackTargetCandidate; dist: number }> = [];

  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    if (!c.alive || c.hp <= 0) continue;
    const dx = c.x - originX;
    const dy = c.y - originY;
    const dist = Math.hypot(dx, dy);
    if (dist > rangeWorld + c.radius) continue;
    if (dist > c.radius * 0.75) {
      const ang = Math.atan2(dy, dx);
      if (Math.abs(angleDiff(aimAngle, ang)) > halfRad) continue;
    }
    hits.push({ candidate: c, dist });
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

  const cap = Math.max(1, maxTargets);
  return hits.slice(0, cap).map((entry) => entry.candidate);
}

export function rollBasicAttackDamage(
  stats: Pick<ResolvedBasicAttackStats, 'damage' | 'critChance' | 'critMultiplier'>,
  randomValue: number = Math.random()
): { damage: number; isCrit: boolean } {
  const isCrit = stats.critChance > 0 && randomValue < stats.critChance;
  const mult = isCrit ? stats.critMultiplier : 1;
  return {
    damage: Math.max(1, Math.round(stats.damage * mult)),
    isCrit,
  };
}
