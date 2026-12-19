export const LUFFY_GEAR5_CAST_RANGE = 420;
export const LUFFY_GEAR5_IMPACT_RADIUS = 195;
export const LUFFY_GEAR5_KNOCKBACK_IMPULSE = 360;
export const LUFFY_GEAR5_KNOCKBACK_SLIDE_MAX = 175;
export const LUFFY_GEAR5_STUN_SEC = 1.1;
export const LUFFY_GEAR5_SHIELD_SEC = 3.0;
export const LUFFY_GEAR5_DAMAGE_MULT = 2.55;

export const LUFFY_GEAR5_ASCEND_END = 0.22;
export const LUFFY_GEAR5_CHARGE_END = 0.78;
export const LUFFY_GEAR5_DIVE_END = 1.02;
export const LUFFY_GEAR5_TOTAL_DURATION = 1.48;
export const LUFFY_GEAR5_CRATER_DURATION = 2.4;

export const LUFFY_GEAR5_PEAK_LIFT_METERS = 6.4;
export const LUFFY_GEAR5_MAX_FIST_SCALE = 4.6;

export type LuffyGear5Phase = 'inactive' | 'ascend' | 'charge' | 'dive' | 'recover';

export interface LuffyGear5Kinematics {
  active: boolean;
  phase: LuffyGear5Phase;
  phaseProgress: number;
  x: number;
  y: number;
  liftMeters: number;
  fistScale: number;
  armPullback: number;
  whiteBlend: number;
  chakraIntensity: number;
  cartoonTiltRad: number;
  cartoonSquashX: number;
  cartoonSquashY: number;
  vortexIntensity: number;
  fistVisible: boolean;
  aimAngle: number;
}

export interface LuffyGear5CraterProgress {
  progress: number;
  shockwaveScale: number;
  shockwaveOpacity: number;
  dustScale: number;
  dustOpacity: number;
  crackOpacity: number;
  lightningOpacity: number;
}

export interface LuffyGear5CraterState {
  id: number;
  x: number;
  y: number;
  radius: number;
  elapsed: number;
  duration: number;
}

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function easeOutCubic(t: number): number {
  const inv = 1 - clamp01(t);
  return 1 - inv * inv * inv;
}

function easeInQuart(t: number): number {
  const c = clamp01(t);
  return c * c * c * c;
}

function easeOutBack(t: number): number {
  const c = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
}

export function resolveLuffyGear5Phase(active: boolean, elapsed: number): LuffyGear5Phase {
  if (!active || elapsed < 0 || elapsed >= LUFFY_GEAR5_TOTAL_DURATION) {
    return 'inactive';
  }
  if (elapsed < LUFFY_GEAR5_ASCEND_END) return 'ascend';
  if (elapsed < LUFFY_GEAR5_CHARGE_END) return 'charge';
  if (elapsed < LUFFY_GEAR5_DIVE_END) return 'dive';
  return 'recover';
}

export function computeLuffyGear5Kinematics(
  active: boolean,
  elapsed: number,
  startX: number,
  startY: number,
  targetX: number,
  targetY: number,
  fallbackAngle = 0
): LuffyGear5Kinematics {
  const dx = targetX - startX;
  const dy = targetY - startY;
  const dist = Math.hypot(dx, dy);
  const aimAngle = dist > 1e-3 ? Math.atan2(dy, dx) : fallbackAngle;

  const phase = resolveLuffyGear5Phase(active, elapsed);
  if (phase === 'inactive') {
    return {
      active: false,
      phase: 'inactive',
      phaseProgress: 0,
      x: startX,
      y: startY,
      liftMeters: 0,
      fistScale: 0,
      armPullback: 0,
      whiteBlend: 0,
      chakraIntensity: 0,
      cartoonTiltRad: 0,
      cartoonSquashX: 1,
      cartoonSquashY: 1,
      vortexIntensity: 0,
      fistVisible: false,
      aimAngle,
    };
  }

  if (phase === 'ascend') {
    const t = clamp01(elapsed / LUFFY_GEAR5_ASCEND_END);
    const e = easeOutBack(t);
    const x = startX + dx * 0.14 * easeOutCubic(t);
    const y = startY + dy * 0.14 * easeOutCubic(t);
    return {
      active: true,
      phase,
      phaseProgress: t,
      x,
      y,
      liftMeters: LUFFY_GEAR5_PEAK_LIFT_METERS * e,
      fistScale: 0.35 + 0.55 * easeOutCubic(t),
      armPullback: 0.35 * t,
      whiteBlend: easeOutCubic(clamp01(t * 1.45)),
      chakraIntensity: 0.65 + 0.35 * t,
      cartoonTiltRad: Math.sin(t * Math.PI * 2.2) * 0.28,
      cartoonSquashX: 0.84 + 0.28 * t,
      cartoonSquashY: 1.24 - 0.18 * t,
      vortexIntensity: 0.2 * t,
      fistVisible: true,
      aimAngle,
    };
  }

  if (phase === 'charge') {
    const dur = LUFFY_GEAR5_CHARGE_END - LUFFY_GEAR5_ASCEND_END;
    const t = clamp01((elapsed - LUFFY_GEAR5_ASCEND_END) / dur);
    const hoverX = startX + dx * (0.14 + 0.14 * t);
    const hoverY = startY + dy * (0.14 + 0.14 * t);
    const floatBob = Math.sin(t * Math.PI * 4.5) * 0.42;
    const cartoonWiggle = Math.sin(t * Math.PI * 5.2);
    return {
      active: true,
      phase,
      phaseProgress: t,
      x: hoverX,
      y: hoverY,
      liftMeters: LUFFY_GEAR5_PEAK_LIFT_METERS + floatBob,
      fistScale: 0.9 + (LUFFY_GEAR5_MAX_FIST_SCALE - 0.9) * easeOutCubic(t),
      armPullback: 0.35 + 0.65 * easeOutCubic(t),
      whiteBlend: 1,
      chakraIntensity: 1 + 0.35 * Math.sin(t * Math.PI * 6),
      cartoonTiltRad: cartoonWiggle * 0.34,
      cartoonSquashX: 1 + 0.11 * cartoonWiggle,
      cartoonSquashY: 1 - 0.09 * cartoonWiggle,
      vortexIntensity: 0.25 + 0.75 * easeOutCubic(t),
      fistVisible: true,
      aimAngle,
    };
  }

  if (phase === 'dive') {
    const dur = LUFFY_GEAR5_DIVE_END - LUFFY_GEAR5_CHARGE_END;
    const t = clamp01((elapsed - LUFFY_GEAR5_CHARGE_END) / dur);
    const dropEase = easeInQuart(t);
    const horizEase = easeOutCubic(t);
    const diveStartX = startX + dx * 0.28;
    const diveStartY = startY + dy * 0.28;
    return {
      active: true,
      phase,
      phaseProgress: t,
      x: diveStartX + (targetX - diveStartX) * horizEase,
      y: diveStartY + (targetY - diveStartY) * horizEase,
      liftMeters: Math.max(0, LUFFY_GEAR5_PEAK_LIFT_METERS * (1 - dropEase)),
      fistScale: LUFFY_GEAR5_MAX_FIST_SCALE * (1 + 0.08 * Math.sin(t * Math.PI)),
      armPullback: Math.max(0, 1 - t * 1.15),
      whiteBlend: 1,
      chakraIntensity: 1.35,
      cartoonTiltRad: -0.22 * (1 - t),
      cartoonSquashX: 0.88,
      cartoonSquashY: 1.18,
      vortexIntensity: 1.15 - 0.2 * t,
      fistVisible: true,
      aimAngle,
    };
  }

  // 'recover': Giant fist impact settled; Luffy rebounds playfully & smoothly fades out Gear 5 state back to normal combat.
  const recDur = LUFFY_GEAR5_TOTAL_DURATION - LUFFY_GEAR5_DIVE_END;
  const t = clamp01((elapsed - LUFFY_GEAR5_DIVE_END) / recDur);
  const fade = Math.pow(1 - t, 1.35);
  const reboundHop = Math.sin(t * Math.PI) * 0.72 * (1 - t * 0.35);
  return {
    active: true,
    phase: 'recover',
    phaseProgress: t,
    x: targetX,
    y: targetY,
    liftMeters: reboundHop,
    fistScale: LUFFY_GEAR5_MAX_FIST_SCALE * Math.max(0, 1 - t * 2.3),
    armPullback: 0,
    whiteBlend: fade,
    chakraIntensity: fade * 0.9,
    cartoonTiltRad: Math.sin(t * Math.PI * 2) * 0.14 * fade,
    cartoonSquashX: 1 + 0.26 * Math.exp(-t * 5) * Math.cos(t * 14),
    cartoonSquashY: 1 - 0.22 * Math.exp(-t * 5) * Math.cos(t * 14),
    vortexIntensity: Math.max(0, (1 - t * 2.8) * 0.5),
    fistVisible: t < 0.42,
    aimAngle,
  };
}

export function computeLuffyGear5CraterProgress(
  elapsed: number,
  duration = LUFFY_GEAR5_CRATER_DURATION
): LuffyGear5CraterProgress {
  const safeDur = Math.max(0.1, duration);
  const p = clamp01(elapsed / safeDur);

  const shockT = clamp01(elapsed / 0.58);
  const dustT = clamp01(elapsed / safeDur);
  const crackFadeStart = 0.65;
  const dustHoldEnd = 0.48;
  const boltHoldEnd = 0.46;

  return {
    progress: p,
    shockwaveScale: 0.22 + 1.08 * easeOutCubic(shockT),
    shockwaveOpacity: Math.pow(1 - shockT, 1.45),
    dustScale: 0.44 + 0.86 * easeOutCubic(dustT),
    dustOpacity:
      elapsed < 0.16
        ? clamp01(elapsed / 0.16) * 0.94
        : p <= dustHoldEnd
          ? 0.94 - (p / dustHoldEnd) * 0.14
          : Math.pow(Math.max(0, 1 - (p - dustHoldEnd) / (1 - dustHoldEnd)), 1.35) * 0.8,
    crackOpacity:
      p < 0.08
        ? clamp01(p / 0.08)
        : p <= crackFadeStart
          ? 0.95
          : Math.max(0, (1 - p) / (1 - crackFadeStart)) * 0.95,
    lightningOpacity:
      p <= boltHoldEnd
        ? 0.96 - (p / boltHoldEnd) * 0.22
        : Math.pow(Math.max(0, 1 - (p - boltHoldEnd) / (1 - boltHoldEnd)), 1.25) * 0.74,
  };
}

export function computeLuffyGear5OutwardVector(
  centerX: number,
  centerY: number,
  unitX: number,
  unitY: number,
  fallbackAngle = 0,
  impactRadius = LUFFY_GEAR5_IMPACT_RADIUS
): { ux: number; uy: number; angle: number; slideDist: number } {
  const dx = unitX - centerX;
  const dy = unitY - centerY;
  const dist = Math.hypot(dx, dy);
  const ux = dist > 1e-3 ? dx / dist : Math.cos(fallbackAngle);
  const uy = dist > 1e-3 ? dy / dist : Math.sin(fallbackAngle);
  const closeness = 1 - clamp01(dist / Math.max(1, impactRadius));
  const slideDist = Math.round(92 + closeness * (LUFFY_GEAR5_KNOCKBACK_SLIDE_MAX - 92));
  return {
    ux,
    uy,
    angle: Math.atan2(uy, ux),
    slideDist,
  };
}
