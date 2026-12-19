import type { AtlasFxLayerSpec } from '../../render3d/atlasFx';
import type { HeroId } from '../types';

/** Feature flag keeping legacy combo_*.ts and comboEngine.ts intact for rollback. */
export const USE_MOBA_BASIC_ATTACK = true;

export type MobaBasicHeroId = 'zoro' | 'panda' | 'naruto' | 'kakashi' | 'luffy' | 'sasuke';

export const MOBA_BASIC_HERO_IDS: readonly MobaBasicHeroId[] = [
  'zoro',
  'panda',
  'naruto',
  'kakashi',
  'luffy',
  'sasuke',
] as const;

/**
 * Rollout gate — heroes migrate one by one:
 * Naruto → Sasuke → Kakashi → Luffy → Zoro → Po
 */
export const MOBA_ENABLED_HERO_IDS: ReadonlySet<MobaBasicHeroId> = new Set<MobaBasicHeroId>([
  'zoro',
  'panda',
  'naruto',
  'kakashi',
  'luffy',
  'sasuke',
]);

export type MobaAutoAttackState = 'idle' | 'chase' | 'turn' | 'windup' | 'backswing';

export type MobaTargetKind = 'hero' | 'creep' | 'structure';

export interface MobaTargetCandidate {
  id: number;
  x: number;
  y: number;
  radius: number;
  hp: number;
  alive: boolean;
  targetable: boolean;
  kind: MobaTargetKind;
}

export interface MobaBasicAttackVariant {
  index: 0 | 1 | 2 | 3;
  name: string;
  swingLayers: readonly AtlasFxLayerSpec[];
  impactLayers: readonly AtlasFxLayerSpec[];
}

export interface MobaBasicPassiveConfig {
  triggerEveryHits: number;
  effectId: string;
}

export interface MobaBasicAttackHeroData {
  heroId: MobaBasicHeroId;
  baseAS: number;
  windupRatio: number;
  /** Attack range from edge of attacker hitbox to edge of target hitbox, in 3D meters. */
  attackRangeMeters: number;
  /** Constant base damage per hit (computed from legacy combo DPS / baseAS). */
  baseDamage: number;
  /** Future hook for "every Nth basic attack" passives (disabled for all heroes right now). */
  passive: MobaBasicPassiveConfig | null;
  variants: readonly [
    MobaBasicAttackVariant,
    MobaBasicAttackVariant,
    MobaBasicAttackVariant,
    MobaBasicAttackVariant,
  ];
}

export interface MobaAutoAttackDamageInfo {
  heroId: MobaBasicHeroId;
  damage: number;
  attackIndex: number;
  isCrit: boolean;
  lifesteal?: number;
  appliesAmaterasu?: boolean;
  source: 'basicAutoAttack';
}

export type MobaAutoAttackOnHitHook = (
  attackerId: number,
  targetId: number,
  damageInfo: MobaAutoAttackDamageInfo
) => void;

export interface MobaAutoAttackSkillMeta {
  resetAutoAttack?: boolean;
}

export type MobaLastHitResult =
  | 'none'
  | 'hit'
  | 'miss_out_of_range'
  | 'miss_invalid'
  | 'canceled_windup';

export interface MobaAutoAttackRuntime {
  heroId: MobaBasicHeroId;
  state: MobaAutoAttackState;
  targetId: number | null;
  targetKind: MobaTargetKind | null;
  lockedCommand: boolean;
  attackHeld: boolean;
  attackIndex: number;
  attackCycleSec: number;
  windupSec: number;
  backswingSec: number;
  stateElapsedSec: number;
  /** Remaining time before the next attack windup may begin. NOT reset on backswing cancel. */
  cooldownRemainingSec: number;
  hitApplied: boolean;
  turnStartAngle: number;
  turnTargetAngle: number;
  turnDurationSec: number;
  aimAngle: number;
  activeSwingFxIds: number[];
  triggeredSwingIndices: Set<number>;
  lastHitResult: MobaLastHitResult;
  hitsLanded: number;
  hitsMissed: number;
  bonusAS: number;
  debugASOverride: number | null;
  debugBonusASOverride: number | null;
}

export interface MobaAutoAttackDebugSnapshot {
  enabled: boolean;
  heroId: HeroId;
  state: MobaAutoAttackState;
  attackAS: number;
  attackCycleSec: number;
  windupSec: number;
  backswingSec: number;
  cooldownRemainingSec: number;
  stateElapsedSec: number;
  targetId: number | null;
  targetDistMeters: number | null;
  attackRangeMeters: number;
  attackIndex: number;
  variantName: string;
  lastHitResult: MobaLastHitResult;
  hitsLanded: number;
  hitsMissed: number;
  bonusAS: number;
  debugASOverride: number | null;
}

export interface MobaAutoAttackEvents {
  /** True when the state machine wants the actor to chase toward `chaseX, chaseY`. */
  chaseActive: boolean;
  chaseDirX: number;
  chaseDirY: number;
  /** True while movement should stay locked (turn/windup/backswing without cancel). */
  lockMovement: boolean;
  /** Current facing angle to apply to actor. */
  facingAngle: number;
  /** Swing layers to spawn now (already scaled to the current attackCycle). */
  spawnSwingLayers: readonly AtlasFxLayerSpec[];
  /** Variant index whose swing layers are being spawned. */
  swingVariantIndex: number;
  /** True when active swing VFX should be cancelled immediately (backswing/windup cancel). */
  cancelActiveSwingFx: boolean;
  /** True when the hit point just fired and damage/impact should be evaluated for `hitTargetId`. */
  fireHit: boolean;
  hitTargetId: number | null;
  hitVariantIndex: number;
  hitCycleSec: number;
  hitWindupSec: number;
  hitAttackIndex: number;
  /** True if hit point fired while target was invalid or out of range (cycle still consumed). */
  hitMissedReason: 'none' | 'miss_out_of_range' | 'miss_invalid';
}
