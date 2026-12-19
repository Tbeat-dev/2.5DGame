import * as THREE from 'three';
import type { SkillSlot } from '../game/skillTargeting';
import type { HeroId } from '../game/types';
import {
  NAV_ATLAS_HEIGHT,
  NAV_ATLAS_IMAGE_URL,
  NAV_ATLAS_WIDTH,
  NAV_BAR_SPRITES,
  type NavBarName,
  type NavBarSpriteSpec,
} from '../ui/navAtlasManifest';

export const DIRECTION_ATLAS_URL = NAV_ATLAS_IMAGE_URL;
export const DIRECTION_ATLAS_WIDTH = NAV_ATLAS_WIDTH;
export const DIRECTION_ATLAS_HEIGHT = NAV_ATLAS_HEIGHT;

/** Directional long bars in `image_372a3eb9.png` are indices 0..17. */
export const DIRECTION_BAR_COUNT = 18;

/** Compensates bar thickness so arrows look compact and clean instead of oversized. */
export const DIRECTION_BAR_WIDTH_COMPENSATION = 0.72;

/** Visual size multipliers for directional aiming arrows without shrinking combat hitboxes. */
export const VISUAL_DIRECTION_ARROW_LENGTH_SCALE = 0.44;
export const VISUAL_DIRECTION_ARROW_WIDTH_SCALE = 0.42;

const BAR_BY_NAME = new Map<string, NavBarSpriteSpec>(
  NAV_BAR_SPRITES.slice(0, DIRECTION_BAR_COUNT).map((s) => [s.name, s])
);

/**
 * Thematic mapping of hero directional skills (Q/E/R) onto the 18 fantasy-anime
 * directional bar sprites sliced from `/assets/aistudio/image_372a3eb9.png`.
 */
export const HERO_DIRECTION_BAR_VARIANTS: Record<
  HeroId,
  Partial<Record<SkillSlot, NavBarName>> & { default: NavBarName }
> = {
  zoro: { q: 'vortex', e: 'sylvan_leaf', r: 'winged', default: 'sylvan_leaf' },
  apocalypse: { q: 'hex_arcane', e: 'star', r: 'lightning', default: 'hex_arcane' },
  chopper: { e: 'cloud_lotus', default: 'floral' },
  panda: { e: 'floral', default: 'lotus_crest' },
  thor: { q: 'lightning', e: 'lightning', r: 'compass', default: 'lightning' },
  naruto: { q: 'flame', e: 'rune_vortex', r: 'flame', default: 'rune_vortex' },
  kakashi: { q: 'compass', e: 'lightning', r: 'crystal', default: 'lightning' },
  doraemon: { q: 'crystal', e: 'lotus_wave', r: 'wave', default: 'crystal' },
  luffy: { q: 'flame', e: 'star', r: 'flame', default: 'flame' },
  sasuke: { q: 'lightning', e: 'sanctum_crown', r: 'crescent', default: 'crescent' },
};

export function resolveDirectionBarSpec(
  variant: number | NavBarName | (string & {})
): NavBarSpriteSpec {
  if (typeof variant === 'number') {
    const idx =
      ((Math.floor(variant) % DIRECTION_BAR_COUNT) + DIRECTION_BAR_COUNT) % DIRECTION_BAR_COUNT;
    return NAV_BAR_SPRITES[idx];
  }
  return BAR_BY_NAME.get(variant) ?? NAV_BAR_SPRITES[0];
}

export function resolveHeroDirectionBarSpec(
  heroId: HeroId,
  slot: SkillSlot | null
): NavBarSpriteSpec {
  const entry = HERO_DIRECTION_BAR_VARIANTS[heroId];
  if (!entry) return NAV_BAR_SPRITES[0];
  const name = (slot && entry[slot]) || entry.default;
  return resolveDirectionBarSpec(name);
}

export interface DirectionBarSliceSegment {
  x0: number;
  x1: number;
  u0: number;
  u1: number;
}

export interface DirectionBarLayout3D {
  spec: NavBarSpriteSpec;
  length3D: number;
  hitboxWidth3D: number;
  visualWidth3D: number;
  ornamentShrink: number;
  vTop: number;
  vBot: number;
  segments: DirectionBarSliceSegment[];
}

/**
 * Pure 5-zone / 3-zone layout & UV coordinate solver for ground-projected directional bars.
 * Keeps the left origin endcap, center emblem, and right pointed arrowhead in clean
 * aspect-preserving proportions while stretching only the directional rails (`>> >>`)
 * to match any hero's exact skill cast range and hitbox width.
 */
export function computeDirectionBarLayout3D(
  spec: NavBarSpriteSpec,
  length3D: number,
  hitboxWidth3D: number
): DirectionBarLayout3D {
  const safeLen = Math.max(0.5, length3D);
  const safeWidth = Math.max(0.25, hitboxWidth3D);
  const baseVisualWidth3D = safeWidth * DIRECTION_BAR_WIDTH_COMPENSATION;

  const baseScale = baseVisualWidth3D / spec.height;
  const baseLeft = spec.leftCapW * baseScale;
  const baseRight = spec.rightCapW * baseScale;
  const baseCenter = spec.mode === '5-zone' ? spec.centerW * baseScale : 0;
  const baseMinFixed = baseLeft + baseCenter + baseRight;
  const uniformFit =
    baseMinFixed > safeLen * 0.9 ? Math.max(0.55, (safeLen * 0.9) / baseMinFixed) : 1;

  const visualWidth3D = baseVisualWidth3D * uniformFit;
  const naturalScale = visualWidth3D / spec.height;
  const rawLeft = spec.leftCapW * naturalScale;
  const rawRight = spec.rightCapW * naturalScale;

  // WebGL Texture flipY = true: image top (y=0) -> v=1, bottom -> v=0
  const vTop = 1 - spec.y / DIRECTION_ATLAS_HEIGHT;
  const vBot = 1 - (spec.y + spec.height) / DIRECTION_ATLAS_HEIGHT;

  if (spec.mode === '3-zone') {
    const minFixed = rawLeft + rawRight;
    const shrink = minFixed > safeLen * 0.9 + 1e-6 ? (safeLen * 0.9) / minFixed : 1;
    const leftLen = rawLeft * shrink;
    const rightLen = rawRight * shrink;
    const shaftStart = leftLen;
    const shaftEnd = Math.max(leftLen, safeLen - rightLen);

    const pxLeftStart = spec.x;
    const pxLeftEnd = spec.x + spec.leftCapW;
    const pxRightStart = spec.x + spec.width - spec.rightCapW;
    const pxRightEnd = spec.x + spec.width;

    return {
      spec,
      length3D: safeLen,
      hitboxWidth3D: safeWidth,
      visualWidth3D,
      ornamentShrink: shrink,
      vTop,
      vBot,
      segments: [
        {
          x0: 0,
          x1: leftLen,
          u0: pxLeftStart / DIRECTION_ATLAS_WIDTH,
          u1: pxLeftEnd / DIRECTION_ATLAS_WIDTH,
        },
        {
          x0: shaftStart,
          x1: shaftEnd,
          u0: pxLeftEnd / DIRECTION_ATLAS_WIDTH,
          u1: pxRightStart / DIRECTION_ATLAS_WIDTH,
        },
        {
          x0: shaftEnd,
          x1: safeLen,
          u0: pxRightStart / DIRECTION_ATLAS_WIDTH,
          u1: pxRightEnd / DIRECTION_ATLAS_WIDTH,
        },
      ],
    };
  }

  // 5-zone: leftCap | leftShaft (with chevrons) | centerEmblem | rightShaft (with chevrons) | rightArrowhead
  const rawCenter = spec.centerW * naturalScale;
  const minFixed = rawLeft + rawCenter + rawRight;
  const shrink = minFixed > safeLen * 0.9 + 1e-6 ? (safeLen * 0.9) / minFixed : 1;

  const leftLen = rawLeft * shrink;
  const centerLen = rawCenter * shrink;
  const rightLen = rawRight * shrink;
  const railTotal = Math.max(0, safeLen - leftLen - centerLen - rightLen);
  const leftRailLen = railTotal * 0.5;
  const centerStart = leftLen + leftRailLen;
  const centerEnd = centerStart + centerLen;
  const rightCapStart = safeLen - rightLen;

  const px0 = spec.x;
  const px1 = spec.x + spec.leftCapW;
  const px2 = spec.x + spec.centerX;
  const px3 = spec.x + spec.centerX + spec.centerW;
  const px4 = spec.x + spec.width - spec.rightCapW;
  const px5 = spec.x + spec.width;

  return {
    spec,
    length3D: safeLen,
    hitboxWidth3D: safeWidth,
    visualWidth3D,
    ornamentShrink: shrink,
    vTop,
    vBot,
    segments: [
      { x0: 0, x1: leftLen, u0: px0 / DIRECTION_ATLAS_WIDTH, u1: px1 / DIRECTION_ATLAS_WIDTH },
      { x0: leftLen, x1: centerStart, u0: px1 / DIRECTION_ATLAS_WIDTH, u1: px2 / DIRECTION_ATLAS_WIDTH },
      { x0: centerStart, x1: centerEnd, u0: px2 / DIRECTION_ATLAS_WIDTH, u1: px3 / DIRECTION_ATLAS_WIDTH },
      { x0: centerEnd, x1: rightCapStart, u0: px3 / DIRECTION_ATLAS_WIDTH, u1: px4 / DIRECTION_ATLAS_WIDTH },
      { x0: rightCapStart, x1: safeLen, u0: px4 / DIRECTION_ATLAS_WIDTH, u1: px5 / DIRECTION_ATLAS_WIDTH },
    ],
  };
}

/**
 * Builds a single ground-aligned `THREE.BufferGeometry` lying on the XZ plane
 * facing `+X` (`x in [0 .. length3D]`, `z in [-visualWidth/2 .. +visualWidth/2]`)
 * with shared seam vertices so zero cracks appear across zone boundaries.
 */
export function buildDirectionBarGeometry3D(
  spec: NavBarSpriteSpec,
  length3D: number,
  hitboxWidth3D: number
): THREE.BufferGeometry {
  const layout = computeDirectionBarLayout3D(spec, length3D, hitboxWidth3D);
  const segCount = layout.segments.length;
  const halfW = layout.visualWidth3D * 0.5;

  // (segCount + 1) columns x 2 rows along Z
  const colCount = segCount + 1;
  const positions = new Float32Array(colCount * 2 * 3);
  const uvs = new Float32Array(colCount * 2 * 2);
  const indices = new Uint16Array(segCount * 6);

  for (let c = 0; c < colCount; c++) {
    const x = c < segCount ? layout.segments[c].x0 : layout.segments[segCount - 1].x1;
    const u = c < segCount ? layout.segments[c].u0 : layout.segments[segCount - 1].u1;

    const topIdx = c * 2;
    const botIdx = topIdx + 1;

    positions[topIdx * 3] = x;
    positions[topIdx * 3 + 1] = 0;
    positions[topIdx * 3 + 2] = -halfW;
    uvs[topIdx * 2] = u;
    uvs[topIdx * 2 + 1] = layout.vTop;

    positions[botIdx * 3] = x;
    positions[botIdx * 3 + 1] = 0;
    positions[botIdx * 3 + 2] = halfW;
    uvs[botIdx * 2] = u;
    uvs[botIdx * 2 + 1] = layout.vBot;
  }

  for (let s = 0; s < segCount; s++) {
    const tl = s * 2;
    const bl = tl + 1;
    const tr = tl + 2;
    const br = tl + 3;
    const iOff = s * 6;
    indices[iOff] = tl;
    indices[iOff + 1] = bl;
    indices[iOff + 2] = br;
    indices[iOff + 3] = tl;
    indices[iOff + 4] = br;
    indices[iOff + 5] = tr;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Normalizes the 18 directional bar regions of `/assets/aistudio/image_372a3eb9.png` onto an
 * offscreen canvas once on load:
 * - Preserves silver filigree borders, `>> >>` chevrons, center emblems & arrowheads at luminous whiteness
 *   so Three.js material `color` tinting glows vividly in any hero's signature color or cancel red.
 * - Softens the dark slate interior fill alpha so arena grid lines & targets shine clearly underneath.
 */
export function renderNormalizedDirectionAtlasToCanvas(
  img: HTMLImageElement,
  dstCanvas: HTMLCanvasElement
): void {
  const width = DIRECTION_ATLAS_WIDTH;
  const height = DIRECTION_ATLAS_HEIGHT;

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = width;
  srcCanvas.height = height;
  const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
  const dstCtx = dstCanvas.getContext('2d');
  if (!srcCtx || !dstCtx) return;

  srcCtx.clearRect(0, 0, width, height);
  srcCtx.drawImage(img, 0, 0, width, height);
  const srcData = srcCtx.getImageData(0, 0, width, height).data;

  const dstImg = dstCtx.createImageData(width, height);
  const dst = dstImg.data;

  for (let b = 0; b < DIRECTION_BAR_COUNT; b++) {
    const spec = NAV_BAR_SPRITES[b];
    const xEnd = Math.min(width, spec.x + spec.width);
    const yEnd = Math.min(height, spec.y + spec.height);

    for (let y = spec.y; y < yEnd; y++) {
      for (let x = spec.x; x < xEnd; x++) {
        const idx = (y * width + x) * 4;
        const a = srcData[idx + 3];
        if (a <= 2) continue;

        const r = srcData[idx];
        const g = srcData[idx + 1];
        const bCh = srcData[idx + 2];
        const lum = (0.299 * r + 0.587 * g + 0.114 * bCh) / 255;

        // Smooth transition between interior panel (lum ~0.35..0.52) and luminous trim/chevrons/emblems (lum >= 0.65)
        const ornamentFactor = Math.max(0, Math.min(1, (lum - 0.52) / 0.24));
        const aNorm = a / 255;

        // Subdued trim/chevrons and low-opacity interior so ground indicator reads cleanly without flashiness
        const outAlpha = Math.round(
          aNorm * (0.1 + 0.42 * ornamentFactor) * (0.72 + 0.28 * aNorm) * 255
        );
        if (outAlpha <= 2) continue;

        // Restrained silver-white carrier avoids blown-out neon saturation
        const carrier = Math.round((0.58 + 0.2 * Math.pow(lum, 0.7)) * 255);
        dst[idx] = carrier;
        dst[idx + 1] = carrier;
        dst[idx + 2] = carrier;
        dst[idx + 3] = Math.min(255, outAlpha);
      }
    }
  }

  dstCtx.putImageData(dstImg, 0, 0);
}
