import type { TankAnimDef, TankAnimFrame } from '../catalog/tanks/catalog';
import type { HeroId } from '../game/types';

export interface SakugaFlipbookSpec {
  key: SakugaAnimKey;
  url: string;
  cols: number;
  rows: number;
  cellW: number;
  cellH: number;
  frames: number;
  fps: number;
  kind: 'slash' | 'impact' | 'shield';
  flashHex: number;
  cssColor: string;
}

export type SakugaAnimKey =
  | 'sakuga_wind_slash_01'
  | 'sakuga_wind_impact_01'
  | 'sakuga_wind_impact_02'
  | 'sakuga_wind_vortex_01'
  | 'sakuga_fire_slash_01'
  | 'sakuga_fire_impact_01'
  | 'sakuga_fire_impact_02'
  | 'sakuga_fire_impact_03'
  | 'sakuga_thunder_slash_01'
  | 'sakuga_thunder_impact_01'
  | 'sakuga_thunder_impact_02'
  | 'sakuga_thunder_shield_01'
  | 'sakuga_dark_slash_01'
  | 'sakuga_dark_impact_01'
  | 'sakuga_dark_impact_02'
  | 'sakuga_dark_impact_03'
  | 'sakuga_rock_slash_01'
  | 'sakuga_rock_impact_01'
  | 'sakuga_rock_impact_02'
  | 'sakuga_rock_impact_03'
  | 'sakuga_light_slash_01'
  | 'sakuga_light_impact_01'
  | 'sakuga_light_impact_02'
  | 'sakuga_poison_shield_01';

/**
 * Pixel analysis of `kanaworks-sakuga-vfx` `*_slash_01.png` flipbooks shows the crescent
 * cutting blade spans Top-Left to Bottom-Right with its convex forward edge centered at
 * Down-Left (`+3π/4` in 2D image coords, `-3π/4` in Three.js local PlaneGeometry XY).
 * Rotating local XY around +Z by `+3π/4` (`flipY=false`) or `-3π/4` after Y-mirror (`flipY=true`)
 * aligns the cutting arc strictly onto local `+X` (forward).
 */
export const SAKUGA_SLASH_LOCAL_ALIGN_RAD = (3 * Math.PI) / 4;

export function computeSakugaSlashLocalAlignRad(flipY: boolean): number {
  return flipY ? -SAKUGA_SLASH_LOCAL_ALIGN_RAD : SAKUGA_SLASH_LOCAL_ALIGN_RAD;
}

export function computeSakugaSlashCanvasRotationRad(angle: number, flipY: boolean): number {
  return angle + (flipY ? SAKUGA_SLASH_LOCAL_ALIGN_RAD : -SAKUGA_SLASH_LOCAL_ALIGN_RAD);
}

export const SAKUGA_FLIPBOOK_SPECS: Record<SakugaAnimKey, SakugaFlipbookSpec> = {
  sakuga_wind_slash_01: {
    key: 'sakuga_wind_slash_01',
    url: '/vfx/sakuga/wind_slash_01.png',
    cols: 8,
    rows: 8,
    cellW: 256,
    cellH: 256,
    frames: 34,
    fps: 96,
    kind: 'slash',
    flashHex: 0x3bf0e4,
    cssColor: '#3bf0e4',
  },
  sakuga_wind_impact_01: {
    key: 'sakuga_wind_impact_01',
    url: '/vfx/sakuga/wind_impact_01.png',
    cols: 8,
    rows: 8,
    cellW: 256,
    cellH: 256,
    frames: 26,
    fps: 78,
    kind: 'impact',
    flashHex: 0x5eead4,
    cssColor: '#5eead4',
  },
  sakuga_wind_impact_02: {
    key: 'sakuga_wind_impact_02',
    url: '/vfx/sakuga/wind_impact_02.png',
    cols: 8,
    rows: 8,
    cellW: 256,
    cellH: 256,
    frames: 30,
    fps: 88,
    kind: 'impact',
    flashHex: 0x99f6e4,
    cssColor: '#99f6e4',
  },
  sakuga_wind_vortex_01: {
    key: 'sakuga_wind_vortex_01',
    url: '/vfx/sakuga/wind_vortex_01.png',
    cols: 8,
    rows: 8,
    cellW: 256,
    cellH: 256,
    frames: 56,
    fps: 112,
    kind: 'impact',
    flashHex: 0x2dd4bf,
    cssColor: '#2dd4bf',
  },
  sakuga_fire_slash_01: {
    key: 'sakuga_fire_slash_01',
    url: '/vfx/sakuga/fire_slash_01.png',
    cols: 8,
    rows: 8,
    cellW: 256,
    cellH: 256,
    frames: 34,
    fps: 96,
    kind: 'slash',
    flashHex: 0xfb923c,
    cssColor: '#fb923c',
  },
  sakuga_fire_impact_01: {
    key: 'sakuga_fire_impact_01',
    url: '/vfx/sakuga/fire_impact_01.png',
    cols: 8,
    rows: 8,
    cellW: 256,
    cellH: 256,
    frames: 38,
    fps: 100,
    kind: 'impact',
    flashHex: 0xf97316,
    cssColor: '#f97316',
  },
  sakuga_fire_impact_02: {
    key: 'sakuga_fire_impact_02',
    url: '/vfx/sakuga/fire_impact_02.png',
    cols: 8,
    rows: 8,
    cellW: 256,
    cellH: 256,
    frames: 38,
    fps: 100,
    kind: 'impact',
    flashHex: 0x38bdf8,
    cssColor: '#38bdf8',
  },
  sakuga_fire_impact_03: {
    key: 'sakuga_fire_impact_03',
    url: '/vfx/sakuga/fire_impact_03.png',
    cols: 8,
    rows: 8,
    cellW: 256,
    cellH: 256,
    frames: 56,
    fps: 110,
    kind: 'impact',
    flashHex: 0xfb923c,
    cssColor: '#fb923c',
  },
  sakuga_thunder_slash_01: {
    key: 'sakuga_thunder_slash_01',
    url: '/vfx/sakuga/thunder_slash_01.png',
    cols: 8,
    rows: 8,
    cellW: 256,
    cellH: 256,
    frames: 34,
    fps: 98,
    kind: 'slash',
    flashHex: 0x38bdf8,
    cssColor: '#38bdf8',
  },
  sakuga_thunder_impact_01: {
    key: 'sakuga_thunder_impact_01',
    url: '/vfx/sakuga/thunder_impact_01.png',
    cols: 8,
    rows: 8,
    cellW: 256,
    cellH: 256,
    frames: 36,
    fps: 96,
    kind: 'impact',
    flashHex: 0x7dd3fc,
    cssColor: '#7dd3fc',
  },
  sakuga_thunder_impact_02: {
    key: 'sakuga_thunder_impact_02',
    url: '/vfx/sakuga/thunder_impact_02.png',
    cols: 8,
    rows: 8,
    cellW: 256,
    cellH: 256,
    frames: 54,
    fps: 108,
    kind: 'impact',
    flashHex: 0xbae6fd,
    cssColor: '#bae6fd',
  },
  sakuga_thunder_shield_01: {
    key: 'sakuga_thunder_shield_01',
    url: '/vfx/sakuga/thunder_shield_01.png',
    cols: 8,
    rows: 5,
    cellW: 256,
    cellH: 256,
    frames: 40,
    fps: 30,
    kind: 'shield',
    flashHex: 0xb583ff,
    cssColor: '#cfaeff',
  },
  sakuga_dark_slash_01: {
    key: 'sakuga_dark_slash_01',
    url: '/vfx/sakuga/dark_slash_01.png',
    cols: 8,
    rows: 8,
    cellW: 256,
    cellH: 256,
    frames: 34,
    fps: 96,
    kind: 'slash',
    flashHex: 0xa855f7,
    cssColor: '#a855f7',
  },
  sakuga_dark_impact_01: {
    key: 'sakuga_dark_impact_01',
    url: '/vfx/sakuga/dark_impact_01.png',
    cols: 8,
    rows: 8,
    cellW: 256,
    cellH: 256,
    frames: 40,
    fps: 100,
    kind: 'impact',
    flashHex: 0xc084fc,
    cssColor: '#c084fc',
  },
  sakuga_dark_impact_02: {
    key: 'sakuga_dark_impact_02',
    url: '/vfx/sakuga/dark_impact_02.png',
    cols: 8,
    rows: 8,
    cellW: 256,
    cellH: 256,
    frames: 54,
    fps: 106,
    kind: 'impact',
    flashHex: 0x818cf8,
    cssColor: '#818cf8',
  },
  sakuga_dark_impact_03: {
    key: 'sakuga_dark_impact_03',
    url: '/vfx/sakuga/dark_impact_03.png',
    cols: 8,
    rows: 8,
    cellW: 256,
    cellH: 256,
    frames: 56,
    fps: 108,
    kind: 'impact',
    flashHex: 0xf43f5e,
    cssColor: '#f43f5e',
  },
  sakuga_rock_slash_01: {
    key: 'sakuga_rock_slash_01',
    url: '/vfx/sakuga/rock_slash_01.png',
    cols: 8,
    rows: 8,
    cellW: 256,
    cellH: 256,
    frames: 34,
    fps: 90,
    kind: 'slash',
    flashHex: 0xf59e0b,
    cssColor: '#f59e0b',
  },
  sakuga_rock_impact_01: {
    key: 'sakuga_rock_impact_01',
    url: '/vfx/sakuga/rock_impact_01.png',
    cols: 8,
    rows: 8,
    cellW: 256,
    cellH: 256,
    frames: 44,
    fps: 102,
    kind: 'impact',
    flashHex: 0xfbbf24,
    cssColor: '#fbbf24',
  },
  sakuga_rock_impact_02: {
    key: 'sakuga_rock_impact_02',
    url: '/vfx/sakuga/rock_impact_02.png',
    cols: 8,
    rows: 8,
    cellW: 256,
    cellH: 256,
    frames: 52,
    fps: 104,
    kind: 'impact',
    flashHex: 0xd97706,
    cssColor: '#d97706',
  },
  sakuga_rock_impact_03: {
    key: 'sakuga_rock_impact_03',
    url: '/vfx/sakuga/rock_impact_03.png',
    cols: 8,
    rows: 8,
    cellW: 256,
    cellH: 256,
    frames: 50,
    fps: 102,
    kind: 'impact',
    flashHex: 0xfde047,
    cssColor: '#fde047',
  },
  sakuga_light_slash_01: {
    key: 'sakuga_light_slash_01',
    url: '/vfx/sakuga/light_slash_01.png',
    cols: 8,
    rows: 8,
    cellW: 256,
    cellH: 256,
    frames: 34,
    fps: 96,
    kind: 'slash',
    flashHex: 0xfde047,
    cssColor: '#fde047',
  },
  sakuga_light_impact_01: {
    key: 'sakuga_light_impact_01',
    url: '/vfx/sakuga/light_impact_01.png',
    cols: 8,
    rows: 8,
    cellW: 256,
    cellH: 256,
    frames: 52,
    fps: 106,
    kind: 'impact',
    flashHex: 0xfef08a,
    cssColor: '#fef08a',
  },
  sakuga_light_impact_02: {
    key: 'sakuga_light_impact_02',
    url: '/vfx/sakuga/light_impact_02.png',
    cols: 8,
    rows: 8,
    cellW: 256,
    cellH: 256,
    frames: 46,
    fps: 102,
    kind: 'impact',
    flashHex: 0xd9f99d,
    cssColor: '#d9f99d',
  },
  sakuga_poison_shield_01: {
    key: 'sakuga_poison_shield_01',
    url: '/vfx/sakuga/poison_shield_01.png',
    cols: 8,
    rows: 5,
    cellW: 256,
    cellH: 256,
    frames: 40,
    fps: 30,
    kind: 'shield',
    flashHex: 0x93e24d,
    cssColor: '#a9e871',
  },
};

export function buildSakugaGridFrames(spec: SakugaFlipbookSpec): TankAnimFrame[] {
  const frames: TankAnimFrame[] = [];
  const totalSlots = spec.cols * spec.rows;
  const count = Math.min(spec.frames, totalSlots);
  for (let i = 0; i < count; i++) {
    const col = i % spec.cols;
    const row = Math.floor(i / spec.cols);
    frames.push({
      sx: col * spec.cellW,
      sy: row * spec.cellH,
      w: spec.cellW,
      h: spec.cellH,
      offsetX: -spec.cellW * 0.5,
      offsetY: -spec.cellH * 0.5,
      empty: false,
      atlasUrl: spec.url,
    });
  }
  return frames;
}

export const SAKUGA_ANIM_DEFS: Record<SakugaAnimKey, TankAnimDef> = Object.fromEntries(
  (Object.keys(SAKUGA_FLIPBOOK_SPECS) as SakugaAnimKey[]).map((key) => {
    const spec = SAKUGA_FLIPBOOK_SPECS[key];
    return [
      key,
      {
        atlasUrl: spec.url,
        fps: spec.fps,
        frames: buildSakugaGridFrames(spec),
      } satisfies TankAnimDef,
    ];
  })
) as Record<SakugaAnimKey, TankAnimDef>;

export function getSakugaAnimDef(animKey: string): TankAnimDef | null {
  return (SAKUGA_ANIM_DEFS as Record<string, TankAnimDef | undefined>)[animKey] ?? null;
}

export function getSakugaSpec(animKey: string): SakugaFlipbookSpec | null {
  return (SAKUGA_FLIPBOOK_SPECS as Record<string, SakugaFlipbookSpec | undefined>)[animKey] ?? null;
}

export function isSakugaAnimKey(animKey: string): boolean {
  return animKey in SAKUGA_FLIPBOOK_SPECS;
}

export function isSakugaSlashAnim(animKey: string): boolean {
  return getSakugaSpec(animKey)?.kind === 'slash';
}

export function isSakugaImpactAnim(animKey: string): boolean {
  return getSakugaSpec(animKey)?.kind === 'impact';
}

export function isSakugaShieldAnim(animKey: string): boolean {
  return getSakugaSpec(animKey)?.kind === 'shield';
}

export function getAllSakugaAtlasUrls(): string[] {
  return Object.values(SAKUGA_FLIPBOOK_SPECS).map((s) => s.url);
}

const HERO_SAKUGA_KEYS: Partial<Record<HeroId, readonly SakugaAnimKey[]>> = {
  zoro: [
    'sakuga_wind_slash_01',
    'sakuga_wind_impact_01',
    'sakuga_wind_impact_02',
    'sakuga_wind_vortex_01',
  ],
  luffy: [
    'sakuga_fire_slash_01',
    'sakuga_fire_impact_01',
    'sakuga_fire_impact_03',
    'sakuga_light_slash_01',
    'sakuga_light_impact_02',
    'sakuga_thunder_shield_01',
    'sakuga_thunder_impact_02',
    'sakuga_wind_vortex_01',
    'sakuga_wind_impact_02',
    'sakuga_dark_impact_03',
    'sakuga_rock_impact_03',
  ],
  naruto: [
    'sakuga_light_slash_01',
    'sakuga_light_impact_01',
    'sakuga_light_impact_02',
    'sakuga_fire_slash_01',
    'sakuga_fire_impact_01',
  ],
  kakashi: [
    'sakuga_thunder_slash_01',
    'sakuga_thunder_impact_01',
    'sakuga_thunder_impact_02',
  ],
  sasuke: [
    'sakuga_dark_slash_01',
    'sakuga_dark_impact_01',
    'sakuga_dark_impact_02',
    'sakuga_dark_impact_03',
    'sakuga_thunder_slash_01',
  ],
  panda: [
    'sakuga_rock_slash_01',
    'sakuga_rock_impact_01',
    'sakuga_rock_impact_02',
    'sakuga_rock_impact_03',
    'sakuga_light_impact_01',
    'sakuga_light_impact_02',
    'sakuga_poison_shield_01',
  ],
};

export function getHeroSakugaAtlasUrls(heroId: HeroId): string[] {
  const keys = HERO_SAKUGA_KEYS[heroId];
  if (!keys || keys.length === 0) return [];
  return Array.from(new Set(keys.map((k) => SAKUGA_FLIPBOOK_SPECS[k].url)));
}

export const MELEE_SAKUGA_HERO_IDS: readonly HeroId[] = [
  'zoro',
  'luffy',
  'naruto',
  'kakashi',
  'sasuke',
  'panda',
] as const;

export interface SakugaSecondarySlashSpec {
  anim: SakugaAnimKey;
  scale: number;
  forwardOffset: number;
  flipY: boolean;
  tiltRad: number;
  playbackRate: number;
}

export interface SakugaFinisherBurstSpec {
  anim: SakugaAnimKey;
  scale: number;
  forwardOffset: number;
  playbackRate: number;
}

export interface MeleeSakugaComboVfx {
  comboName: string;
  slashAnim: SakugaAnimKey;
  impactAnim: SakugaAnimKey;
  slashScale: number;
  impactScale: number;
  forwardOffset: number;
  playbackRate: number;
  flipY: boolean;
  tiltRad: number;
  accentColor: string;
  secondarySlash?: SakugaSecondarySlashSpec;
  finisherBurst?: SakugaFinisherBurstSpec;
}

const MELEE_SAKUGA_PRESETS: Record<
  'zoro' | 'luffy' | 'naruto' | 'kakashi' | 'sasuke' | 'panda',
  readonly MeleeSakugaComboVfx[]
> = {
  zoro: [
    {
      comboName: 'Nhất Đao Thuận Trảm',
      slashAnim: 'sakuga_wind_slash_01',
      impactAnim: 'sakuga_wind_impact_01',
      slashScale: 1.24,
      impactScale: 0.82,
      forwardOffset: 68,
      playbackRate: 1.02,
      flipY: false,
      tiltRad: 0.24,
      accentColor: '#3bf0e4',
    },
    {
      comboName: 'Nhị Đao Phản Trảm',
      slashAnim: 'sakuga_wind_slash_01',
      impactAnim: 'sakuga_wind_impact_02',
      slashScale: 1.34,
      impactScale: 0.88,
      forwardOffset: 74,
      playbackRate: 1.1,
      flipY: true,
      tiltRad: -0.26,
      accentColor: '#5eead4',
    },
    {
      comboName: 'Tam Kiếm Long Quyển',
      slashAnim: 'sakuga_wind_slash_01',
      impactAnim: 'sakuga_wind_impact_02',
      slashScale: 1.48,
      impactScale: 1.0,
      forwardOffset: 80,
      playbackRate: 0.98,
      flipY: false,
      tiltRad: 0.16,
      accentColor: '#99f6e4',
      secondarySlash: {
        anim: 'sakuga_wind_slash_01',
        scale: 1.42,
        forwardOffset: 82,
        flipY: true,
        tiltRad: -0.18,
        playbackRate: 1.05,
      },
      finisherBurst: {
        anim: 'sakuga_wind_vortex_01',
        scale: 0.92,
        forwardOffset: 90,
        playbackRate: 1.15,
      },
    },
  ],
  luffy: [
    {
      comboName: 'Thẳng Quyền',
      slashAnim: 'sakuga_fire_slash_01',
      impactAnim: 'sakuga_fire_impact_01',
      slashScale: 1.18,
      impactScale: 0.8,
      forwardOffset: 66,
      playbackRate: 1.04,
      flipY: false,
      tiltRad: 0.18,
      accentColor: '#ef4444',
    },
    {
      comboName: 'Hồi Quyền Hỏa',
      slashAnim: 'sakuga_fire_slash_01',
      impactAnim: 'sakuga_fire_impact_03',
      slashScale: 1.28,
      impactScale: 0.88,
      forwardOffset: 72,
      playbackRate: 1.1,
      flipY: true,
      tiltRad: -0.2,
      accentColor: '#fb923c',
    },
    {
      comboName: 'Hỏa Ưng Bộc Phá',
      slashAnim: 'sakuga_fire_slash_01',
      impactAnim: 'sakuga_fire_impact_03',
      slashScale: 1.42,
      impactScale: 1.0,
      forwardOffset: 78,
      playbackRate: 0.98,
      flipY: false,
      tiltRad: 0.12,
      accentColor: '#facc15',
      secondarySlash: {
        anim: 'sakuga_light_slash_01',
        scale: 1.26,
        forwardOffset: 80,
        flipY: true,
        tiltRad: -0.14,
        playbackRate: 1.15,
      },
      finisherBurst: {
        anim: 'sakuga_fire_impact_03',
        scale: 0.94,
        forwardOffset: 88,
        playbackRate: 1.1,
      },
    },
  ],
  naruto: [
    {
      comboName: 'Khổ Vô Nhanh',
      slashAnim: 'sakuga_light_slash_01',
      impactAnim: 'sakuga_light_impact_01',
      slashScale: 1.02,
      impactScale: 0.72,
      forwardOffset: 60,
      playbackRate: 1.14,
      flipY: false,
      tiltRad: 0.22,
      accentColor: '#fde047',
    },
    {
      comboName: 'Liên Hoàn Xoáy',
      slashAnim: 'sakuga_light_slash_01',
      impactAnim: 'sakuga_light_impact_02',
      slashScale: 1.12,
      impactScale: 0.78,
      forwardOffset: 66,
      playbackRate: 1.2,
      flipY: true,
      tiltRad: -0.24,
      accentColor: '#fb923c',
    },
    {
      comboName: 'Hỏa Hầu Quyền',
      slashAnim: 'sakuga_fire_slash_01',
      impactAnim: 'sakuga_fire_impact_01',
      slashScale: 1.26,
      impactScale: 0.92,
      forwardOffset: 72,
      playbackRate: 1.06,
      flipY: false,
      tiltRad: 0.14,
      accentColor: '#f97316',
      secondarySlash: {
        anim: 'sakuga_light_slash_01',
        scale: 1.18,
        forwardOffset: 74,
        flipY: true,
        tiltRad: -0.16,
        playbackRate: 1.12,
      },
      finisherBurst: {
        anim: 'sakuga_light_impact_02',
        scale: 0.86,
        forwardOffset: 84,
        playbackRate: 1.12,
      },
    },
  ],
  kakashi: [
    {
      comboName: 'Lôi Nha',
      slashAnim: 'sakuga_thunder_slash_01',
      impactAnim: 'sakuga_thunder_impact_01',
      slashScale: 1.06,
      impactScale: 0.74,
      forwardOffset: 62,
      playbackRate: 1.16,
      flipY: false,
      tiltRad: 0.24,
      accentColor: '#38bdf8',
    },
    {
      comboName: 'Điện Quang Phản Kích',
      slashAnim: 'sakuga_thunder_slash_01',
      impactAnim: 'sakuga_thunder_impact_02',
      slashScale: 1.14,
      impactScale: 0.8,
      forwardOffset: 66,
      playbackRate: 1.22,
      flipY: true,
      tiltRad: -0.26,
      accentColor: '#7dd3fc',
    },
    {
      comboName: 'Lôi Thiết Song Trảm',
      slashAnim: 'sakuga_thunder_slash_01',
      impactAnim: 'sakuga_thunder_impact_02',
      slashScale: 1.28,
      impactScale: 0.92,
      forwardOffset: 74,
      playbackRate: 1.06,
      flipY: false,
      tiltRad: 0.18,
      accentColor: '#bae6fd',
      secondarySlash: {
        anim: 'sakuga_thunder_slash_01',
        scale: 1.22,
        forwardOffset: 76,
        flipY: true,
        tiltRad: -0.18,
        playbackRate: 1.14,
      },
      finisherBurst: {
        anim: 'sakuga_thunder_impact_02',
        scale: 0.88,
        forwardOffset: 86,
        playbackRate: 1.12,
      },
    },
  ],
  sasuke: [
    {
      comboName: 'Hắc Kiếm Trảm',
      slashAnim: 'sakuga_dark_slash_01',
      impactAnim: 'sakuga_dark_impact_01',
      slashScale: 1.06,
      impactScale: 0.74,
      forwardOffset: 62,
      playbackRate: 1.14,
      flipY: false,
      tiltRad: 0.26,
      accentColor: '#a855f7',
    },
    {
      comboName: 'Chidori Duệ Kiếm',
      slashAnim: 'sakuga_thunder_slash_01',
      impactAnim: 'sakuga_dark_impact_02',
      slashScale: 1.16,
      impactScale: 0.82,
      forwardOffset: 68,
      playbackRate: 1.2,
      flipY: true,
      tiltRad: -0.26,
      accentColor: '#c084fc',
    },
    {
      comboName: 'Amaterasu Song Trảm',
      slashAnim: 'sakuga_dark_slash_01',
      impactAnim: 'sakuga_dark_impact_03',
      slashScale: 1.3,
      impactScale: 0.94,
      forwardOffset: 76,
      playbackRate: 1.04,
      flipY: false,
      tiltRad: 0.16,
      accentColor: '#e879f9',
      secondarySlash: {
        anim: 'sakuga_thunder_slash_01',
        scale: 1.22,
        forwardOffset: 78,
        flipY: true,
        tiltRad: -0.18,
        playbackRate: 1.12,
      },
      finisherBurst: {
        anim: 'sakuga_dark_impact_03',
        scale: 0.9,
        forwardOffset: 88,
        playbackRate: 1.12,
      },
    },
  ],
  panda: [
    {
      comboName: 'Hoành Trảm',
      slashAnim: 'sakuga_rock_slash_01',
      impactAnim: 'sakuga_rock_impact_01',
      slashScale: 1.14,
      impactScale: 0.78,
      forwardOffset: 64,
      playbackRate: 1.02,
      flipY: false,
      tiltRad: 0.14,
      accentColor: '#f59e0b',
    },
    {
      comboName: 'Phản Chấn',
      slashAnim: 'sakuga_rock_slash_01',
      impactAnim: 'sakuga_rock_impact_02',
      slashScale: 1.24,
      impactScale: 0.86,
      forwardOffset: 70,
      playbackRate: 1.08,
      flipY: true,
      tiltRad: -0.18,
      accentColor: '#fbbf24',
    },
    {
      comboName: 'Băng Sơn Địa Liệt',
      slashAnim: 'sakuga_rock_slash_01',
      impactAnim: 'sakuga_rock_impact_03',
      slashScale: 1.4,
      impactScale: 0.98,
      forwardOffset: 76,
      playbackRate: 0.98,
      flipY: false,
      tiltRad: 0.12,
      accentColor: '#fde68a',
      secondarySlash: {
        anim: 'sakuga_rock_slash_01',
        scale: 1.34,
        forwardOffset: 78,
        flipY: true,
        tiltRad: -0.12,
        playbackRate: 1.02,
      },
      finisherBurst: {
        anim: 'sakuga_rock_impact_03',
        scale: 0.94,
        forwardOffset: 88,
        playbackRate: 1.08,
      },
    },
  ],
};

export function resolveMeleeSakugaComboVfx(
  heroId: HeroId,
  comboStep: number
): MeleeSakugaComboVfx | null {
  const list = (MELEE_SAKUGA_PRESETS as Partial<Record<HeroId, readonly MeleeSakugaComboVfx[]>>)[
    heroId
  ];
  if (!list || list.length === 0) return null;
  const idx = ((Math.max(1, Math.floor(comboStep)) - 1) % list.length + list.length) % list.length;
  return list[idx];
}
