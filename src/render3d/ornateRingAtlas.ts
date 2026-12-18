import type { SkillSlot, SkillTargetConfig } from '../game/skillTargeting';
import type { HeroId, ZoneEffect } from '../game/types';

export const ORNATE_RING_ATLAS_URL = '/assets/aistudio/line_atlas1_21ecefbd.png';
export const ORNATE_RING_ATLAS_WIDTH = 1536;
export const ORNATE_RING_ATLAS_HEIGHT = 1024;
export const ORNATE_RING_VARIANT_COUNT = 12;

/**
 * Fallback ring variant index (Row 0, Col 0 of line_atlas1_21ecefbd.png).
 */
export const UNIFIED_ORNATE_RING_VARIANT = 0;

/**
 * Radial thickness compression factor applied once when preparing the shared atlas texture.
 * Keeps the circular perimeter radius invariant while making the border rim and finials ~44% slimmer.
 */
export const ORNATE_RING_BORDER_THICKNESS_SCALE = 0.48;

/**
 * The main circular band of each ornate ring sits at ~88% of its outer diamond finial extent.
 * Scaling the plane half-size by 1.13 aligns the circular band with the true skill radius
 * while letting the decorative cardinal finials extend cleanly outside the perimeter.
 */
export const ORNATE_RING_BAND_SCALE_COMPENSATION = 1.13;

/**
 * Compact visual multiplier for skill range / cast / zone rings so indicators look crisp
 * and restrained without shrinking any logical combat hitboxes.
 */
export const VISUAL_SKILL_RING_SCALE = 0.46;

export const DEFAULT_SILVER_RING_COLOR = 0xeef4ff;
export const DEFAULT_SILVER_RING_OPACITY = 0.56;
export const DEFAULT_RING_FADE_IN_SEC = 0.09;
export const DEFAULT_RING_FADE_OUT_SEC = 0.36;

/**
 * Signature MOBA skill range ring accent colors per hero (used across aiming, cast rings, and player zones).
 */
export const HERO_RING_COLORS: Record<HeroId, number> = {
  naruto: 0xfacc15, // Golden chakra yellow
  zoro: 0x34d399, // Emerald sword aura
  apocalypse: 0x38bdf8, // Plasma tactical cyan-blue
  chopper: 0x4ade80, // Restorative emerald-mint
  panda: 0x86efac, // Jade bamboo light green
  thor: 0x60a5fa, // Asgardian storm electric blue
  kakashi: 0x818cf8, // Kamui / Chidori indigo-violet
  doraemon: 0x22d3ee, // Future gadget sky-cyan
  luffy: 0xf87171, // Gear Second crimson-scarlet
  sasuke: 0xc084fc, // Susanoo / Amaterasu purple
};

export function getHeroRingColor(heroId: HeroId): number {
  return HERO_RING_COLORS[heroId] ?? DEFAULT_SILVER_RING_COLOR;
}

/**
 * Maps all 12 ornate atlas rings (0..11) across the 10 heroes and their Q/E/R skill slots
 * so every pattern in line_atlas1_21ecefbd.png is utilized cleanly.
 */
export const HERO_SKILL_RING_VARIANTS: Record<HeroId, Record<SkillSlot, number>> = {
  zoro: { q: 0, e: 4, r: 2 },
  chopper: { q: 1, e: 8, r: 5 },
  naruto: { q: 2, e: 7, r: 10 },
  apocalypse: { q: 3, e: 6, r: 9 },
  luffy: { q: 4, e: 7, r: 2 },
  panda: { q: 5, e: 0, r: 8 },
  thor: { q: 6, e: 11, r: 3 },
  kakashi: { q: 7, e: 1, r: 10 },
  doraemon: { q: 8, e: 9, r: 3 },
  sasuke: { q: 9, e: 10, r: 11 },
};

export function resolveHeroSkillRingVariant(heroId: HeroId, slot: SkillSlot | null): number {
  const table = HERO_SKILL_RING_VARIANTS[heroId];
  if (!table) return UNIFIED_ORNATE_RING_VARIANT;
  if (!slot) return table.q;
  return table[slot] ?? table.q;
}

export function resolveZoneRingVariant(zoneKind: ZoneEffect['kind'], heroId: HeroId): number {
  switch (zoneKind) {
    case 'chopperAura':
      return 5;
    case 'thorStrikeCue':
      return 11;
    case 'thorField':
      return 3;
    case 'narutoVortex':
      return 10;
    case 'kakashiKamui':
      return 10;
    case 'doraemonSpaceCue':
      return 3;
    case 'doraemonPortal':
      return 9;
    case 'sasukeIndraCue':
      return 11;
    case 'sasukeSusanooRing':
      return 11;
    default:
      return resolveHeroSkillRingVariant(heroId, 'e');
  }
}

export interface OrnateRingCellBounds {
  /** Pixel bounds of the non-transparent glyph inside the 1536x1024 atlas (inclusive). */
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  /** Row/col cell limits used to prevent bleeding into neighboring rings. */
  cellMinX: number;
  cellMaxX: number;
  cellMinY: number;
  cellMaxY: number;
}

/**
 * Measured pixel bounds of all 12 ornate white-silver rings in line_atlas1_21ecefbd.png (4x3 grid).
 */
export const ORNATE_RING_CELLS: readonly OrnateRingCellBounds[] = [
  // Row 0
  { minX: 21, maxX: 366, minY: 7, maxY: 333, cellMinX: 0, cellMaxX: 383, cellMinY: 0, cellMaxY: 340 },
  { minX: 405, maxX: 754, minY: 5, maxY: 333, cellMinX: 384, cellMaxX: 767, cellMinY: 0, cellMaxY: 340 },
  { minX: 784, maxX: 1137, minY: 9, maxY: 332, cellMinX: 768, cellMaxX: 1151, cellMinY: 0, cellMaxY: 340 },
  { minX: 1166, maxX: 1508, minY: 6, maxY: 335, cellMinX: 1152, cellMaxX: 1535, cellMinY: 0, cellMaxY: 340 },
  // Row 1
  { minX: 17, maxX: 371, minY: 346, maxY: 681, cellMinX: 0, cellMaxX: 383, cellMinY: 341, cellMaxY: 681 },
  { minX: 403, maxX: 759, minY: 345, maxY: 681, cellMinX: 384, cellMaxX: 767, cellMinY: 341, cellMaxY: 681 },
  { minX: 788, maxX: 1135, minY: 346, maxY: 665, cellMinX: 768, cellMaxX: 1151, cellMinY: 341, cellMaxY: 681 },
  { minX: 1161, maxX: 1516, minY: 344, maxY: 681, cellMinX: 1152, cellMaxX: 1535, cellMinY: 341, cellMaxY: 681 },
  // Row 2
  { minX: 13, maxX: 374, minY: 682, maxY: 1010, cellMinX: 0, cellMaxX: 383, cellMinY: 682, cellMaxY: 1023 },
  { minX: 402, maxX: 756, minY: 682, maxY: 1009, cellMinX: 384, cellMaxX: 767, cellMinY: 682, cellMaxY: 1023 },
  { minX: 783, maxX: 1137, minY: 682, maxY: 1011, cellMinX: 768, cellMaxX: 1151, cellMinY: 682, cellMaxY: 1023 },
  { minX: 1168, maxX: 1513, minY: 682, maxY: 1014, cellMinX: 1152, cellMaxX: 1535, cellMinY: 682, cellMaxY: 1023 },
];

export interface OrnateRingUVRect {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
  /** Aspect ratio (width / height) of the sampled sub-rect so geometry stays circular. */
  aspect: number;
}

/**
 * Computes WebGL UV bounds (flipY = true, origin at bottom-left) for a ring variant (0..11),
 * tightly framed around the ring center with 2px safe padding inside its atlas cell.
 */
export function computeOrnateRingUVRect(variantIndex: number): OrnateRingUVRect {
  const safeIndex =
    ((Math.floor(variantIndex) % ORNATE_RING_VARIANT_COUNT) + ORNATE_RING_VARIANT_COUNT) %
    ORNATE_RING_VARIANT_COUNT;
  const b = ORNATE_RING_CELLS[safeIndex];
  const pad = 2;

  const px0 = Math.max(b.cellMinX + 1, b.minX - pad);
  const px1 = Math.min(b.cellMaxX - 1, b.maxX + pad);
  const py0 = Math.max(b.cellMinY + 1, b.minY - pad);
  const py1 = Math.min(b.cellMaxY - 1, b.maxY + pad);

  const u0 = px0 / ORNATE_RING_ATLAS_WIDTH;
  const u1 = (px1 + 1) / ORNATE_RING_ATLAS_WIDTH;
  // WebGL flipY=true: image top (y=0) maps to v=1, image bottom (y=H) maps to v=0
  const v1 = 1 - py0 / ORNATE_RING_ATLAS_HEIGHT;
  const v0 = 1 - (py1 + 1) / ORNATE_RING_ATLAS_HEIGHT;
  const aspect = (px1 - px0 + 1) / Math.max(1, py1 - py0 + 1);

  return { u0, u1, v0, v1, aspect };
}

export interface SlimRingSampleCoord {
  srcX: number;
  srcY: number;
}

/**
 * Pure radial-thinning coordinate remapper for one atlas cell.
 * Compresses radial thickness around the ring's circular perimeter `rBand` by `thicknessScale`
 * (e.g. 0.56 -> 44% slimmer rim & ornaments) while keeping the exact circular perimeter radius invariant.
 */
export function computeSlimRingSourceSample(
  outX: number,
  outY: number,
  cell: OrnateRingCellBounds,
  thicknessScale = ORNATE_RING_BORDER_THICKNESS_SCALE
): SlimRingSampleCoord | null {
  const safeScale = Math.max(0.2, Math.min(1, thicknessScale));
  const cx = (cell.minX + cell.maxX) * 0.5;
  const cy = (cell.minY + cell.maxY) * 0.5;
  const halfW = Math.max(1, (cell.maxX - cell.minX) * 0.5);
  const halfH = Math.max(1, (cell.maxY - cell.minY) * 0.5);

  // Normalized coordinates where the main circular band sits at normR = 0.85
  const nx = (outX - cx) / halfW;
  const ny = (outY - cy) / halfH;
  const normR = Math.hypot(nx, ny);
  if (normR < 0.0001) return null;

  const bandNormR = 0.85;
  const srcNormR = bandNormR + (normR - bandNormR) / safeScale;
  if (srcNormR <= 0.02 || srcNormR > 1.08) return null;

  const ratio = srcNormR / normR;
  const srcX = cx + (outX - cx) * ratio;
  const srcY = cy + (outY - cy) * ratio;

  if (
    srcX < cell.cellMinX + 1 ||
    srcX > cell.cellMaxX - 1 ||
    srcY < cell.cellMinY + 1 ||
    srcY > cell.cellMaxY - 1
  ) {
    return null;
  }

  return { srcX, srcY };
}

export type SkillRangeRingPlacement = 'caster' | 'target';

/**
 * Customizable configuration for a ground ornate skill range ring effect.
 */
export interface SkillRangeRingOptions {
  /** Radius in 2D engine units (14 units = 1m in 3D space). */
  radius: number;
  /** Base opacity (0..1) during active phase. */
  opacity: number;
  /** Hex tint color (defaults to hero signature color). */
  color: number;
  /** Minimum visible active duration in seconds (extended while skill is still executing). */
  duration: number;
  /** Smooth fade-in duration in seconds. */
  fadeInDuration: number;
  /** Smooth fade-out duration in seconds after skill finishes. */
  fadeOutDuration: number;
  /** Atlas pattern variant index (0..11). */
  variant: number;
  /** Anchor under caster feet or at skill target point. */
  placement: SkillRangeRingPlacement;
  /** Gentle angular rotation speed in rad/s. */
  rotationSpeed: number;
}

export interface RingLifecycleSample {
  opacity: number;
  scaleMultiplier: number;
  phase: 'fade-in' | 'active' | 'fade-out' | 'done';
}

/**
 * Player-only visibility rule: only render ground skill range/zone rings for the player,
 * never for enemies or PvP bot opponents.
 */
export function shouldRenderZoneRangeRing(owner?: 'player' | 'bot'): boolean {
  return owner !== 'bot';
}

/**
 * Determines whether a skill cast should spawn a transient SkillRangeRing3D cast ring.
 * - Never renders for enemy/bot actors.
 * - Skips skills that already spawn an immediate matching persistent ZoneEffect
 *   (which renders the hero's ornate atlas ring directly without double-stacking).
 */
export function shouldSpawnCastRingForSkill(
  heroId: HeroId,
  slot: SkillSlot,
  isBot: boolean
): boolean {
  if (isBot) return false;
  if (heroId === 'chopper' && slot === 'r') return false; // chopperAura zone renders ornate ring
  if (heroId === 'thor' && slot === 'e') return false; // thorStrikeCue zone renders ornate ring
  if (heroId === 'kakashi' && slot === 'r') return false; // kakashiKamui zone renders ornate ring
  if (heroId === 'doraemon' && slot === 'r') return false; // doraemonSpaceCue zone renders ornate ring
  if (heroId === 'sasuke' && slot === 'r') return false; // sasukeSusanooRing / sasukeIndraCue renders ornate ring
  return true;
}

/**
 * Pure lifecycle evaluator for fade-in -> active -> fade-out transitions.
 * Produces smooth cubic easing for opacity and a subtle expansion pulse on fade-in / fade-out.
 */
export function evaluateRingLifecycle(
  age: number,
  holdDuration: number,
  fadeInDuration: number,
  fadeOutDuration: number,
  baseOpacity: number,
  stillExecuting = false
): RingLifecycleSample {
  const safeFadeIn = Math.max(0.01, fadeInDuration);
  const safeFadeOut = Math.max(0.01, fadeOutDuration);
  const safeHold = Math.max(safeFadeIn, holdDuration);
  const clampedBaseOpacity = Math.max(0, Math.min(1, baseOpacity));

  if (age < 0) {
    return { opacity: 0, scaleMultiplier: 0.94, phase: 'fade-in' };
  }

  if (age < safeFadeIn) {
    const t = age / safeFadeIn;
    const easeOut = 1 - Math.pow(1 - t, 3);
    return {
      opacity: clampedBaseOpacity * easeOut,
      scaleMultiplier: 0.94 + 0.06 * easeOut,
      phase: 'fade-in',
    };
  }

  if (stillExecuting || age < safeHold) {
    return {
      opacity: clampedBaseOpacity,
      scaleMultiplier: 1.0,
      phase: 'active',
    };
  }

  const fadeElapsed = age - safeHold;
  if (fadeElapsed < safeFadeOut) {
    const t = fadeElapsed / safeFadeOut;
    const easeOut = 1 - Math.pow(1 - t, 2);
    return {
      opacity: clampedBaseOpacity * (1 - easeOut),
      scaleMultiplier: 1.0 + 0.045 * easeOut,
      phase: 'fade-out',
    };
  }

  return { opacity: 0, scaleMultiplier: 1.045, phase: 'done' };
}

/**
 * Resolves hero-colored, full-atlas (0..11) slimmed ornate ring options
 * synchronized to the hero's skill type and range.
 */
export function resolveSkillCastRingOptions(
  heroId: HeroId,
  slot: SkillSlot,
  config: SkillTargetConfig
): SkillRangeRingOptions {
  const isArea = config.type === 'area';
  const placement: SkillRangeRingPlacement = isArea ? 'target' : 'caster';

  // Radius matches exact skill range (for area/self -> effect radius; for direction/cone -> cast reach)
  const radius =
    config.type === 'area' || config.type === 'self'
      ? Math.max(64, config.radius ?? config.castRange)
      : Math.max(96, config.castRange);

  const variant = resolveHeroSkillRingVariant(heroId, slot);
  const color = getHeroRingColor(heroId);

  // Active hold duration synchronized to skill pacing (auto-extended while caster is actively executing)
  let duration = 0.54;
  if (heroId === 'thor' && slot === 'e') {
    duration = 1.05;
  } else if (heroId === 'thor' && slot === 'r') {
    duration = 0.9;
  } else if (heroId === 'luffy' && slot === 'r') {
    duration = 1.15;
  } else if (heroId === 'chopper' && slot === 'r') {
    duration = 1.0;
  } else if (heroId === 'kakashi' && slot === 'r') {
    duration = 0.95;
  } else if (config.type === 'area') {
    duration = 0.78;
  } else if (config.type === 'self') {
    duration = 0.72;
  }

  return {
    radius,
    opacity: DEFAULT_SILVER_RING_OPACITY,
    color,
    duration,
    fadeInDuration: DEFAULT_RING_FADE_IN_SEC,
    fadeOutDuration: DEFAULT_RING_FADE_OUT_SEC,
    variant,
    placement,
    rotationSpeed: isArea ? -0.22 : 0.18,
  };
}
