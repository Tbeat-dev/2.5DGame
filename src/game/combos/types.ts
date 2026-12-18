import type { HeroId } from '../../catalog/tanks/catalog';
import type { AtlasFxLayerSpec } from '../../render3d/atlasFx';

export type ComboHeroId = 'zoro' | 'panda' | 'naruto' | 'kakashi' | 'luffy' | 'sasuke';

export type ComboStepIndex = 1 | 2 | 3 | 4;
export type ComboAoeShape = 'cone' | 'circle';
export type ComboKnockbackMode = 'away' | 'sideways';

export interface ComboStepSpec {
  step: ComboStepIndex;
  name: string;
  duration: number;
  hitTimes: readonly number[];
  damage: number;
  lungeMeters: number;
  lungeWindow?: readonly [number, number];
  lungePassThrough?: boolean;
  aoeShape: ComboAoeShape;
  coneDeg: number;
  rangeScale: number;
  aoeRadiusMeters?: number;
  maxTargets: number;
  hitstopSec: number;
  shake: number;
  knockbackMetersPerSec: number;
  knockbackMode?: ComboKnockbackMode;
  stunDuration?: number;
  isFinisher?: boolean;
  windupTiltRad?: number;
  tiltPeakRad?: number;
  spinTurns?: number;
  spinWindow?: readonly [number, number];
  bounceMeters?: number;
  windupSquash?: readonly [number, number];
  hitSquash?: readonly [number, number];
  afterImageColor?: string;
  afterImageCount?: number;
  floatingText?: { text: string; color: string; atTime?: number };
  layers: readonly AtlasFxLayerSpec[];
}

export interface HeroComboData {
  heroId: ComboHeroId;
  steps: readonly [ComboStepSpec, ComboStepSpec, ComboStepSpec, ComboStepSpec];
}

export interface ResolvedComboStep extends ComboStepSpec {
  lungeWorld: number;
  rangeWorld: number;
  aoeRadiusWorld: number;
  knockbackWorldPerSec: number;
}

export interface ResolvedHeroCombo {
  heroId: ComboHeroId;
  autoFaceRangeWorld: number;
  targetHitboxMinWorld: number;
  targetHitboxMaxWorld: number;
  steps: readonly [ResolvedComboStep, ResolvedComboStep, ResolvedComboStep, ResolvedComboStep];
}

export interface ActorComboRuntime {
  heroId: ComboHeroId;
  step: ComboStepIndex;
  duration: number;
  elapsed: number;
  aimAngle: number;
  targetId: number | null;
  hitIndexNext: number;
  triggeredLayerIndices: Set<number>;
  queuedNext: boolean;
  afterImagesSpawned: number;
  floatingTextSpawned: boolean;
  isZoroScatter: boolean;
  activeLayerIds: number[];
}

export const COMBO_HERO_IDS: readonly ComboHeroId[] = [
  'zoro',
  'panda',
  'naruto',
  'kakashi',
  'luffy',
  'sasuke',
] as const;

export function isComboHeroId(heroId: HeroId): heroId is ComboHeroId {
  return (
    heroId === 'zoro' ||
    heroId === 'panda' ||
    heroId === 'naruto' ||
    heroId === 'kakashi' ||
    heroId === 'luffy' ||
    heroId === 'sasuke'
  );
}
