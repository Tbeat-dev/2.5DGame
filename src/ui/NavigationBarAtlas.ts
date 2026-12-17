import {
  NAV_ATLAS_HEIGHT,
  NAV_ATLAS_IMAGE_URL,
  NAV_ATLAS_WIDTH,
  NAV_BAR_SPRITES,
  NAV_DIVIDER_SPRITES,
  NAV_EMBLEM_SPRITES,
  type NavBarCategory,
  type NavBarName,
  type NavBarSpriteSpec,
  type NavDividerName,
  type NavDividerSpriteSpec,
  type NavEmblemName,
  type NavEmblemSpriteSpec,
} from './navAtlasManifest';

export type {
  NavBarCategory,
  NavBarName,
  NavBarSpriteSpec,
  NavDividerName,
  NavDividerSpriteSpec,
  NavEmblemName,
  NavEmblemSpriteSpec,
};

export type NavBarPresetRole = NavBarCategory;

export const NAV_PRESET_VARIANTS: Record<NavBarPresetRole, NavBarName> = {
  menu: 'lotus_wave',
  quest: 'crystal',
  chapter: 'sylvan_leaf',
  skill: 'hex_arcane',
  hud: 'scroll_diamond',
  cta: 'winged',
  tab: 'capsule_wide',
};

const BAR_BY_NAME = new Map<string, NavBarSpriteSpec>(
  NAV_BAR_SPRITES.map((s) => [s.name, s])
);
const EMBLEM_BY_NAME = new Map<string, NavEmblemSpriteSpec>(
  NAV_EMBLEM_SPRITES.map((s) => [s.name, s])
);
const DIVIDER_BY_NAME = new Map<string, NavDividerSpriteSpec>(
  NAV_DIVIDER_SPRITES.map((s) => [s.name, s])
);

export function resolveNavBarSpec(variant: number | NavBarName): NavBarSpriteSpec {
  if (typeof variant === 'number') {
    const idx = Math.max(0, Math.min(NAV_BAR_SPRITES.length - 1, Math.floor(variant)));
    return NAV_BAR_SPRITES[idx];
  }
  return BAR_BY_NAME.get(variant) ?? NAV_BAR_SPRITES[0];
}

export function resolveNavBarByPreset(preset: NavBarPresetRole): NavBarSpriteSpec {
  return resolveNavBarSpec(NAV_PRESET_VARIANTS[preset]);
}

export function resolveNavEmblemSpec(emblem: number | NavEmblemName): NavEmblemSpriteSpec {
  if (typeof emblem === 'number') {
    const idx = Math.max(0, Math.min(NAV_EMBLEM_SPRITES.length - 1, Math.floor(emblem)));
    return NAV_EMBLEM_SPRITES[idx];
  }
  return EMBLEM_BY_NAME.get(emblem) ?? NAV_EMBLEM_SPRITES[0];
}

export function resolveNavDividerSpec(divider: number | NavDividerName): NavDividerSpriteSpec {
  if (typeof divider === 'number') {
    const idx = Math.max(0, Math.min(NAV_DIVIDER_SPRITES.length - 1, Math.floor(divider)));
    return NAV_DIVIDER_SPRITES[idx];
  }
  return DIVIDER_BY_NAME.get(divider) ?? NAV_DIVIDER_SPRITES[0];
}

export interface NavBarLayoutMetrics {
  mode: '3-zone' | '5-zone';
  renderHeight: number;
  leftCapWidth: number;
  leftRailWidth: number;
  centerWidth: number;
  rightRailWidth: number;
  rightCapWidth: number;
  ornamentScale: number;
}

/**
 * Computes distortion-free horizontal slice widths for any target width & height.
 * Endcaps and center emblems preserve exact 1:1 source aspect ratios; only clean
 * horizontal rails expand to fill remaining width.
 */
export function computeNavBarLayoutMetrics(
  spec: NavBarSpriteSpec,
  targetWidth: number,
  targetHeight: number
): NavBarLayoutMetrics {
  const safeW = Math.max(24, targetWidth);
  const safeH = Math.max(20, targetHeight);
  const baseScale = safeH / spec.height;

  const naturalLeftW = spec.leftCapW * baseScale;
  const naturalCenterW = spec.mode === '5-zone' ? spec.centerW * baseScale : 0;
  const naturalRightW = spec.rightCapW * baseScale;
  const minFixedW = naturalLeftW + naturalCenterW + naturalRightW;

  // If container is narrower than fixed ornament sum, uniformly scale ornaments
  // so endcaps & center emblem never overlap or distort.
  const shrink = minFixedW > safeW ? safeW / minFixedW : 1;
  const ornamentScale = baseScale * shrink;

  const leftCapWidth = naturalLeftW * shrink;
  const centerWidth = naturalCenterW * shrink;
  const rightCapWidth = naturalRightW * shrink;
  const remaining = Math.max(0, safeW - leftCapWidth - centerWidth - rightCapWidth);

  if (spec.mode === '3-zone') {
    return {
      mode: '3-zone',
      renderHeight: safeH * shrink,
      leftCapWidth,
      leftRailWidth: remaining,
      centerWidth: 0,
      rightRailWidth: 0,
      rightCapWidth,
      ornamentScale,
    };
  }

  const leftRailWidth = remaining * 0.5;
  const rightRailWidth = remaining - leftRailWidth;
  return {
    mode: '5-zone',
    renderHeight: safeH * shrink,
    leftCapWidth,
    leftRailWidth,
    centerWidth,
    rightRailWidth,
    rightCapWidth,
    ornamentScale,
  };
}

/**
 * Generic lightweight object pool used for offscreen slicing canvases and pooled
 * navigation bar sprite descriptors without GC churn.
 */
export class ObjectPool<T> {
  private readonly free: T[] = [];
  private readonly maxSize: number;
  private readonly factory: () => T;
  private readonly reset?: (item: T) => void;

  constructor(factory: () => T, maxSize = 16, reset?: (item: T) => void) {
    this.factory = factory;
    this.maxSize = maxSize;
    this.reset = reset;
  }

  acquire(): T {
    const item = this.free.pop();
    return item !== undefined ? item : this.factory();
  }

  release(item: T): void {
    if (this.reset) this.reset(item);
    if (this.free.length < this.maxSize) {
      this.free.push(item);
    }
  }

  get pooledCount(): number {
    return this.free.length;
  }
}

export interface SlicedBarTextures {
  fullUrl: string;
  leftCapUrl: string;
  leftRailUrl: string;
  centerUrl: string | null;
  rightRailUrl: string;
  rightCapUrl: string;
}

class NavigationBarAtlasRuntime {
  private atlasImg: HTMLImageElement | null = null;
  private loadPromise: Promise<HTMLImageElement> | null = null;
  private ready = false;
  private failed = false;
  private readonly listeners = new Set<() => void>();
  private readonly barCache = new Map<string, SlicedBarTextures>();
  private readonly compositeCache = new Map<string, string>();
  private readonly emblemCache = new Map<string, string>();
  private readonly dividerCache = new Map<string, string>();
  private readonly canvasPool = new ObjectPool<HTMLCanvasElement>(
    () => document.createElement('canvas'),
    8,
    (c) => {
      const ctx = c.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, c.width, c.height);
    }
  );

  isReady(): boolean {
    return this.ready;
  }

  hasFailed(): boolean {
    return this.failed;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    if (!this.ready && !this.failed) {
      void this.ensureLoaded();
    }
    return () => {
      this.listeners.delete(listener);
    };
  }

  ensureLoaded(): Promise<HTMLImageElement> {
    if (typeof document === 'undefined' || typeof Image === 'undefined') {
      return Promise.reject(new Error('Atlas loader requires browser DOM'));
    }
    if (this.atlasImg && this.ready) {
      return Promise.resolve(this.atlasImg);
    }
    if (this.loadPromise) {
      return this.loadPromise;
    }

    this.loadPromise = new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        this.atlasImg = img;
        this.ready = true;
        this.failed = false;
        for (const cb of this.listeners) cb();
        resolve(img);
      };
      img.onerror = () => {
        this.failed = true;
        this.loadPromise = null;
        for (const cb of this.listeners) cb();
        reject(new Error(`Failed to load navigation atlas: ${NAV_ATLAS_IMAGE_URL}`));
      };
      img.src = NAV_ATLAS_IMAGE_URL;
    });

    return this.loadPromise;
  }

  private sliceRegionToDataUrl(sx: number, sy: number, sw: number, sh: number): string {
    if (!this.atlasImg || sw <= 0 || sh <= 0) return '';
    const canvas = this.canvasPool.acquire();
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      this.canvasPool.release(canvas);
      return '';
    }
    ctx.clearRect(0, 0, sw, sh);
    ctx.drawImage(this.atlasImg, sx, sy, sw, sh, 0, 0, sw, sh);
    const url = canvas.toDataURL('image/png');
    this.canvasPool.release(canvas);
    return url;
  }

  getBarTextures(spec: NavBarSpriteSpec): SlicedBarTextures | null {
    if (!this.ready || !this.atlasImg) return null;
    const cached = this.barCache.get(spec.name);
    if (cached) return cached;

    const fullUrl = this.sliceRegionToDataUrl(spec.x, spec.y, spec.width, spec.height);
    const leftCapUrl = this.sliceRegionToDataUrl(spec.x, spec.y, spec.leftCapW, spec.height);
    const rightCapUrl = this.sliceRegionToDataUrl(
      spec.x + spec.width - spec.rightCapW,
      spec.y,
      spec.rightCapW,
      spec.height
    );

    if (spec.mode === '3-zone') {
      const midRailUrl = this.sliceRegionToDataUrl(
        spec.x + spec.midRailX,
        spec.y,
        spec.midRailW,
        spec.height
      );
      const result: SlicedBarTextures = {
        fullUrl,
        leftCapUrl,
        leftRailUrl: midRailUrl,
        centerUrl: null,
        rightRailUrl: midRailUrl,
        rightCapUrl,
      };
      this.barCache.set(spec.name, result);
      return result;
    }

    const leftRailUrl = this.sliceRegionToDataUrl(
      spec.x + spec.leftRailX,
      spec.y,
      spec.leftRailW,
      spec.height
    );
    const centerUrl = this.sliceRegionToDataUrl(
      spec.x + spec.centerX,
      spec.y,
      spec.centerW,
      spec.height
    );
    const rightRailUrl = this.sliceRegionToDataUrl(
      spec.x + spec.rightRailX,
      spec.y,
      spec.rightRailW,
      spec.height
    );

    const result: SlicedBarTextures = {
      fullUrl,
      leftCapUrl,
      leftRailUrl,
      centerUrl,
      rightRailUrl,
      rightCapUrl,
    };
    this.barCache.set(spec.name, result);
    return result;
  }

  /**
   * Composites a 3-zone or 5-zone bar at the requested dimensions onto a pooled 2x
   * HiDPI canvas with exact integer pixel boundaries and clipped draw bands,
   * preventing CSS subpixel flex gaps and edge-texel bleed.
   */
  getCompositeBarUrl(
    spec: NavBarSpriteSpec,
    targetWidth: number,
    targetHeight: number
  ): string | null {
    if (!this.ready || !this.atlasImg) return null;
    const quantW = Math.max(24, Math.round(targetWidth / 2) * 2);
    const quantH = Math.max(20, Math.round(targetHeight));
    const cacheKey = `${spec.name}:${quantW}x${quantH}`;
    const cached = this.compositeCache.get(cacheKey);
    if (cached) return cached;

    const metrics = computeNavBarLayoutMetrics(spec, quantW, quantH);
    const dpr = 2;
    const cw = Math.max(48, Math.round(quantW * dpr));
    const ch = Math.max(40, Math.round(metrics.renderHeight * dpr));

    const leftCapPx = Math.max(1, Math.round(metrics.leftCapWidth * dpr));
    const rightCapPx = Math.max(1, Math.round(metrics.rightCapWidth * dpr));
    const centerPx =
      metrics.mode === '5-zone' ? Math.max(1, Math.round(metrics.centerWidth * dpr)) : 0;

    const canvas = this.canvasPool.acquire();
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      this.canvasPool.release(canvas);
      return null;
    }

    ctx.clearRect(0, 0, cw, ch);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const drawBand = (
      sx: number,
      sy: number,
      sw: number,
      sh: number,
      dx: number,
      dw: number,
      insetSourceX = 0
    ) => {
      if (dw <= 0 || sw <= 0 || sh <= 0 || !this.atlasImg) return;
      const safeInset = sw >= insetSourceX * 2 + 2 ? insetSourceX : 0;
      ctx.save();
      ctx.beginPath();
      ctx.rect(dx, 0, dw, ch);
      ctx.clip();
      ctx.drawImage(
        this.atlasImg,
        sx + safeInset,
        sy,
        sw - safeInset * 2,
        sh,
        dx,
        0,
        dw,
        ch
      );
      ctx.restore();
    };

    // Left endcap (preserve aspect; 1px inside right edge aligns cleanly into rail)
    drawBand(spec.x, spec.y, spec.leftCapW, spec.height, 0, leftCapPx, 0);

    if (metrics.mode === '3-zone') {
      const midW = Math.max(0, cw - leftCapPx - rightCapPx);
      drawBand(
        spec.x + spec.midRailX,
        spec.y,
        spec.midRailW,
        spec.height,
        leftCapPx,
        midW,
        2
      );
      drawBand(
        spec.x + spec.width - spec.rightCapW,
        spec.y,
        spec.rightCapW,
        spec.height,
        leftCapPx + midW,
        cw - (leftCapPx + midW),
        0
      );
    } else {
      const remaining = Math.max(0, cw - leftCapPx - centerPx - rightCapPx);
      const leftRailPx = Math.floor(remaining * 0.5);
      const rightRailPx = remaining - leftRailPx;
      const centerDx = leftCapPx + leftRailPx;
      const rightRailDx = centerDx + centerPx;
      const rightCapDx = rightRailDx + rightRailPx;

      drawBand(
        spec.x + spec.leftRailX,
        spec.y,
        spec.leftRailW,
        spec.height,
        leftCapPx,
        leftRailPx,
        1
      );
      drawBand(
        spec.x + spec.centerX,
        spec.y,
        spec.centerW,
        spec.height,
        centerDx,
        centerPx,
        0
      );
      drawBand(
        spec.x + spec.rightRailX,
        spec.y,
        spec.rightRailW,
        spec.height,
        rightRailDx,
        rightRailPx,
        1
      );
      drawBand(
        spec.x + spec.width - spec.rightCapW,
        spec.y,
        spec.rightCapW,
        spec.height,
        rightCapDx,
        cw - rightCapDx,
        0
      );
    }

    const url = canvas.toDataURL('image/png');
    this.canvasPool.release(canvas);
    if (this.compositeCache.size >= 160) {
      const oldestKey = this.compositeCache.keys().next().value;
      if (oldestKey !== undefined) this.compositeCache.delete(oldestKey);
    }
    this.compositeCache.set(cacheKey, url);
    return url;
  }

  getEmblemUrl(spec: NavEmblemSpriteSpec): string | null {
    if (!this.ready || !this.atlasImg) return null;
    const cached = this.emblemCache.get(spec.name);
    if (cached) return cached;
    const url = this.sliceRegionToDataUrl(spec.x, spec.y, spec.width, spec.height);
    this.emblemCache.set(spec.name, url);
    return url;
  }

  getDividerUrl(spec: NavDividerSpriteSpec): string | null {
    if (!this.ready || !this.atlasImg) return null;
    const cached = this.dividerCache.get(spec.name);
    if (cached) return cached;
    const url = this.sliceRegionToDataUrl(spec.x, spec.y, spec.width, spec.height);
    this.dividerCache.set(spec.name, url);
    return url;
  }

  getAtlasDimensions() {
    return { width: NAV_ATLAS_WIDTH, height: NAV_ATLAS_HEIGHT };
  }
}

export const navBarAtlas = new NavigationBarAtlasRuntime();
