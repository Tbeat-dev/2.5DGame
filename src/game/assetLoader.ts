import { getTankCatalog, TANK_CATALOG } from '../catalog/tanks/catalog';
import { getHeroSpec, PLAYABLE_HERO_ORDER } from '../catalog/tanks/registry';
import { ZORO_ANIMATIONS, ZORO_SKINS } from '../catalog/zoroCatalog';
import { getTankSpriteFrameUrl, TANK_SPRITE_CONFIG, type TankSpriteHeroId } from './tankSpriteCatalog';
import type { GameMode, HeroId, ZoroSkinId } from './types';

export interface AssetLoadProgress {
  loaded: number;
  total: number;
  percent: number;
  failedCount: number;
  stageLabel: string;
  lastUrl?: string;
}

export interface DisposableAsset {
  close?: () => void;
  dispose?: () => void;
}

export interface AssetLoaderStats {
  totalRequests: number;
  cacheHits: number;
  networkLoads: number;
  retries: number;
  failures: number;
  cachedCount: number;
  activeCount: number;
  peakConcurrency: number;
}

export interface AssetLoaderOptions {
  maxConcurrency?: number;
  timeoutMs?: number;
  maxRetries?: number;
  fetcher?: (url: string, signal?: AbortSignal) => Promise<DisposableAsset | null>;
}

export interface LoadBatchOptions {
  stageLabel?: string;
  onProgress?: (progress: AssetLoadProgress) => void;
  signal?: AbortSignal;
}

const DIRS_8 = [
  'south',
  'south-east',
  'east',
  'north-east',
  'north',
  'north-west',
  'west',
  'south-west',
] as const;

function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label: string
): Promise<T> {
  if (timeoutMs <= 0) return promise;
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timeout after ${timeoutMs}ms loading ${label}`));
    }, timeoutMs);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function defaultBrowserFetchAsset(
  url: string,
  signal?: AbortSignal
): Promise<DisposableAsset | null> {
  if (typeof window === 'undefined') {
    return null;
  }

  // Prefer fetch + createImageBitmap for off-main-thread decoding and disposable memory
  if (typeof createImageBitmap === 'function' && typeof fetch === 'function') {
    try {
      const res = await fetch(url, { signal, credentials: 'same-origin' });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} for ${url}`);
      }
      const blob = await res.blob();
      const bitmap = await createImageBitmap(blob);
      return bitmap as unknown as DisposableAsset;
    } catch (err) {
      if (signal?.aborted) throw err;
      // Fall through to HTMLImageElement fallback below
    }
  }

  // Fallback to HTMLImageElement
  return await new Promise<DisposableAsset | null>((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    const onAbort = () => {
      img.onload = null;
      img.onerror = null;
      img.src = '';
      reject(new Error(`Aborted loading ${url}`));
    };
    if (signal) {
      if (signal.aborted) {
        onAbort();
        return;
      }
      signal.addEventListener('abort', onAbort, { once: true });
    }
    img.onload = () => {
      signal?.removeEventListener('abort', onAbort);
      resolve({
        dispose: () => {
          img.src = '';
        },
      });
    };
    img.onerror = () => {
      signal?.removeEventListener('abort', onAbort);
      reject(new Error(`Failed to decode image ${url}`));
    };
    img.src = url;
  });
}

/**
 * Tiered, deduplicating AssetLoader with concurrency control, timeout,
 * 1 automatic retry, ImageBitmap decoding, and explicit disposal.
 */
export class AssetLoader {
  private readonly maxConcurrency: number;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly fetcher: (url: string, signal?: AbortSignal) => Promise<DisposableAsset | null>;

  private readonly cache = new Map<string, Promise<DisposableAsset | null>>();
  private readonly resolvedAssets = new Map<string, DisposableAsset>();

  private activeCount = 0;
  private peakConcurrency = 0;
  private totalRequests = 0;
  private cacheHits = 0;
  private networkLoads = 0;
  private retries = 0;
  private failures = 0;
  private readonly queue: Array<() => void> = [];

  constructor(options: AssetLoaderOptions = {}) {
    this.maxConcurrency = Math.max(1, Math.min(8, Math.round(options.maxConcurrency ?? 5)));
    this.timeoutMs = options.timeoutMs ?? 8000;
    this.maxRetries = Math.max(0, Math.min(3, options.maxRetries ?? 1));
    this.fetcher = options.fetcher ?? defaultBrowserFetchAsset;
  }

  private acquireSlot(): Promise<void> {
    if (this.activeCount < this.maxConcurrency) {
      this.activeCount += 1;
      if (this.activeCount > this.peakConcurrency) {
        this.peakConcurrency = this.activeCount;
      }
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      this.queue.push(() => {
        this.activeCount += 1;
        if (this.activeCount > this.peakConcurrency) {
          this.peakConcurrency = this.activeCount;
        }
        resolve();
      });
    });
  }

  private releaseSlot(): void {
    this.activeCount = Math.max(0, this.activeCount - 1);
    const next = this.queue.shift();
    if (next) next();
  }

  /**
   * Load a single asset URL with Map deduplication, concurrency cap, timeout, and retry.
   */
  public load(url: string, signal?: AbortSignal): Promise<DisposableAsset | null> {
    this.totalRequests += 1;
    const existing = this.cache.get(url);
    if (existing) {
      this.cacheHits += 1;
      return existing;
    }

    const taskPromise = (async (): Promise<DisposableAsset | null> => {
      await this.acquireSlot();
      try {
        let attempt = 0;
        let lastErr: unknown = null;
        while (attempt <= this.maxRetries) {
          if (signal?.aborted) {
            throw new Error(`Aborted ${url}`);
          }
          try {
            if (attempt > 0) {
              this.retries += 1;
            }
            this.networkLoads += 1;
            const asset = await withTimeout(
              this.fetcher(url, signal),
              this.timeoutMs,
              url
            );
            if (asset) {
              this.resolvedAssets.set(url, asset);
            }
            return asset;
          } catch (err) {
            lastErr = err;
            attempt += 1;
            if (signal?.aborted || attempt > this.maxRetries) {
              break;
            }
          }
        }
        this.failures += 1;
        // Remove failed entry from cache so a subsequent explicit retry can try again
        this.cache.delete(url);
        throw lastErr ?? new Error(`Failed loading ${url}`);
      } finally {
        this.releaseSlot();
      }
    })();

    this.cache.set(url, taskPromise);
    return taskPromise;
  }

  /**
   * Load a deduplicated list of asset URLs concurrently (respecting maxConcurrency)
   * and report real progress %. Never hangs on single asset errors.
   */
  public async loadBatch(
    urls: readonly string[],
    options: LoadBatchOptions = {}
  ): Promise<{ loaded: number; total: number; failedUrls: string[] }> {
    const uniqueUrls = Array.from(new Set(urls.filter((u) => typeof u === 'string' && u.length > 0)));
    const total = uniqueUrls.length;
    const stageLabel = options.stageLabel ?? 'Đang nạp tài nguyên...';
    if (total === 0) {
      options.onProgress?.({
        loaded: 0,
        total: 0,
        percent: 100,
        failedCount: 0,
        stageLabel,
      });
      return { loaded: 0, total: 0, failedUrls: [] };
    }

    let loaded = 0;
    const failedUrls: string[] = [];

    options.onProgress?.({
      loaded: 0,
      total,
      percent: 0,
      failedCount: 0,
      stageLabel,
    });

    await Promise.all(
      uniqueUrls.map(async (url) => {
        if (options.signal?.aborted) return;
        try {
          await this.load(url, options.signal);
        } catch {
          failedUrls.push(url);
        } finally {
          loaded += 1;
          options.onProgress?.({
            loaded,
            total,
            percent: Math.min(100, Math.round((loaded / total) * 100)),
            failedCount: failedUrls.length,
            stageLabel,
            lastUrl: url,
          });
        }
      })
    );

    return { loaded, total, failedUrls };
  }

  public has(url: string): boolean {
    return this.cache.has(url);
  }

  public getStats(): AssetLoaderStats {
    return {
      totalRequests: this.totalRequests,
      cacheHits: this.cacheHits,
      networkLoads: this.networkLoads,
      retries: this.retries,
      failures: this.failures,
      cachedCount: this.cache.size,
      activeCount: this.activeCount,
      peakConcurrency: this.peakConcurrency,
    };
  }

  public disposeUrl(url: string): void {
    const asset = this.resolvedAssets.get(url);
    if (asset) {
      try {
        asset.close?.();
        asset.dispose?.();
      } catch {
        // Ignore disposal errors
      }
      this.resolvedAssets.delete(url);
    }
    this.cache.delete(url);
  }

  public disposeUrls(urls: readonly string[]): void {
    for (const url of urls) {
      this.disposeUrl(url);
    }
  }

  public dispose(): void {
    for (const asset of this.resolvedAssets.values()) {
      try {
        asset.close?.();
        asset.dispose?.();
      } catch {
        // Ignore disposal errors
      }
    }
    this.resolvedAssets.clear();
    this.cache.clear();
    this.queue.length = 0;
  }
}

/**
 * TIER A (Boot): Only tiny hero avatars (<= 64px) and essential lobby key art.
 */
export function collectTierABootUrls(): string[] {
  const urls: string[] = [];
  for (const id of PLAYABLE_HERO_ORDER) {
    const spec = getHeroSpec(id);
    if (spec.avatarUrl) urls.push(spec.avatarUrl);
  }
  urls.push('/ui/celestial/lobby/bg.jpg');
  return Array.from(new Set(urls));
}

/**
 * Collects all hero avatars and Q/E/R skill icons so in-game HUD buttons render immediately.
 */
export function collectAllHeroSkillIconUrls(): string[] {
  const urls: string[] = [];
  for (const id of PLAYABLE_HERO_ORDER) {
    const spec = getHeroSpec(id);
    if (spec.avatarUrl) urls.push(spec.avatarUrl);
    if (spec.skills.q.iconUrl) urls.push(spec.skills.q.iconUrl);
    if (spec.skills.e.iconUrl) urls.push(spec.skills.e.iconUrl);
    if (spec.skills.r.iconUrl) urls.push(spec.skills.r.iconUrl);
  }
  return Array.from(new Set(urls));
}

/**
 * TIER B (Selected Hero Only): Directional idle frames, active bullets, and skill VFX atlases.
 * NEVER pulls sprites from unrelated heroes.
 */
export function collectTierBHeroUrls(heroId: HeroId, zoroSkin?: ZoroSkinId): string[] {
  const urls: string[] = [];

  if (heroId === 'zoro') {
    for (const dir of DIRS_8) {
      urls.push(`/heroes/zoro/sprites/idle/${dir}/frame_000.png`);
    }
    const skinSpec = ZORO_SKINS[zoroSkin ?? '593'] ?? ZORO_SKINS['593'];
    urls.push(skinSpec.bullet1Url, skinSpec.bullet2Url, skinSpec.bullet3Url);
    for (const anim of Object.values(ZORO_ANIMATIONS)) {
      if (anim.atlasUrl) urls.push(anim.atlasUrl);
    }
    return Array.from(new Set(urls));
  }

  // Standard tank-catalog heroes
  if (heroId in TANK_SPRITE_CONFIG) {
    for (const dir of DIRS_8) {
      urls.push(getTankSpriteFrameUrl(heroId as TankSpriteHeroId, 'idle', dir, 0));
    }
  }

  if (heroId === 'doraemon') {
    urls.push('/heroes/doraemon/vfx/lanpangzi03_body.png');
    urls.push('/heroes/doraemon/vfx/lanpangzi03_cannon.png');
  }

  const entry = getTankCatalog(heroId) ?? (heroId === 'apocalypse' ? TANK_CATALOG['10000072'] : null);
  if (entry) {
    if (entry.basicBullet?.url) urls.push(entry.basicBullet.url);
    for (const sb of Object.values(entry.skillBullets)) {
      if (sb?.url) urls.push(sb.url);
    }
    // Only include top-level atlasUrl per animation to stay lean
    for (const anim of Object.values(entry.animations)) {
      if (anim.atlasUrl) urls.push(anim.atlasUrl);
    }
  }

  return Array.from(new Set(urls));
}

export interface MatchAssetRequest {
  heroId: HeroId;
  zoroSkin?: ZoroSkinId;
  mode: GameMode;
  botHeroId?: HeroId;
}

/**
 * Combines Tier B URLs for ONLY the active player hero and (when PvP) the bot hero.
 */
export function collectMatchAssetUrls(req: MatchAssetRequest): string[] {
  const urls: string[] = [...collectTierBHeroUrls(req.heroId, req.zoroSkin)];
  if (req.mode === 'pvp' && req.botHeroId && req.botHeroId !== req.heroId) {
    urls.push(...collectTierBHeroUrls(req.botHeroId));
  }
  return Array.from(new Set(urls));
}

/**
 * Collects avatar + Q/E/R skill icons ONLY for the hero(es) participating in the current match.
 */
export function collectMatchSkillIconUrls(req: MatchAssetRequest): string[] {
  const heroIds: HeroId[] = [req.heroId];
  if (req.mode === 'pvp' && req.botHeroId && req.botHeroId !== req.heroId) {
    heroIds.push(req.botHeroId);
  }
  const urls: string[] = [];
  for (const id of heroIds) {
    const spec = getHeroSpec(id);
    if (spec.avatarUrl) urls.push(spec.avatarUrl);
    if (spec.skills.q.iconUrl) urls.push(spec.skills.q.iconUrl);
    if (spec.skills.e.iconUrl) urls.push(spec.skills.e.iconUrl);
    if (spec.skills.r.iconUrl) urls.push(spec.skills.r.iconUrl);
  }
  return Array.from(new Set(urls));
}

/** Shared singleton loader used across boot, lobby, and match transitions. */
export const globalAssetLoader = new AssetLoader({
  maxConcurrency: 5,
  timeoutMs: 8000,
  maxRetries: 1,
});
