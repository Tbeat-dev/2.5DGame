import { PLAYABLE_HERO_ORDER } from '../catalog/tanks/registry';
import type { GameMode, HeroId, ZoroSkinId } from './types';

export type Screen =
  | 'boot'
  | 'lobby'
  | 'select'
  | 'shop'
  | 'profile'
  | 'ranked'
  | 'party'
  | 'loading'
  | 'ingame';

export type GraphicsPresetPreference = 'auto' | 'low' | 'medium' | 'high';
export type FpsLimitOption = 30 | 60 | 0;

export interface LobbyPreferences {
  playerName: string;
  lastHero: HeroId;
  lastSkin: ZoroSkinId;
  lastMode: GameMode;
  lastBotHero: HeroId;
  qualityPreference: GraphicsPresetPreference;
  fpsLimit: FpsLimitOption;
  vfxEnabled: boolean;
}

export const LOBBY_PREFS_STORAGE_KEY = 'sylvan-sanctum-lobby-v1';

const VALID_ZORO_SKINS: readonly ZoroSkinId[] = ['593', '595', '10641', '10642'];
const VALID_QUALITY_PREFS: readonly GraphicsPresetPreference[] = ['auto', 'low', 'medium', 'high'];
const VALID_FPS_LIMITS: readonly FpsLimitOption[] = [30, 60, 0];

export const DEFAULT_LOBBY_PREFERENCES: LobbyPreferences = {
  playerName: 'Chiến Binh',
  lastHero: 'zoro',
  lastSkin: '593',
  lastMode: 'pve',
  lastBotHero: 'apocalypse',
  qualityPreference: 'auto',
  fpsLimit: 60,
  vfxEnabled: true,
};

/**
 * Single static PNG frame preview URL per hero (no spritesheet loop or animation).
 */
export const HERO_STATIC_PREVIEW_URLS: Record<HeroId, string> = {
  zoro: '/heroes/zoro/sprites/idle/south/frame_000.png',
  apocalypse: '/heroes/apocalypse/sprites/idle/south/frame_000.png',
  chopper: '/heroes/chopper/sprites/idle/south/frame_000.png',
  panda: '/heroes/panda/sprites/idle/south/frame_000.png',
  thor: '/heroes/thor/sprites/idle/south/frame_000.png',
  naruto: '/heroes/naruto/sprites/idle/south/frame_000.png',
  kakashi: '/heroes/kakashi/sprites/idle/south/frame_000.png',
  luffy: '/heroes/luffy/sprites/luffy/Idle/rotations/south.png',
  sasuke: '/heroes/sasuke/sprite/Idle/rotations/south.png',
  doraemon: '/heroes/doraemon/vfx/lanpangzi03_body.png',
};

export function getHeroStaticPreviewUrl(heroId: HeroId): string {
  return HERO_STATIC_PREVIEW_URLS[heroId] ?? HERO_STATIC_PREVIEW_URLS.zoro;
}

export function sanitizeLobbyPreferences(raw: unknown): LobbyPreferences {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_LOBBY_PREFERENCES };
  }
  const parsed = raw as Partial<LobbyPreferences>;

  const nameRaw = typeof parsed.playerName === 'string' ? parsed.playerName.trim() : '';
  const playerName = nameRaw ? nameRaw.slice(0, 24) : DEFAULT_LOBBY_PREFERENCES.playerName;

  const lastHero: HeroId =
    typeof parsed.lastHero === 'string' && PLAYABLE_HERO_ORDER.includes(parsed.lastHero as HeroId)
      ? (parsed.lastHero as HeroId)
      : DEFAULT_LOBBY_PREFERENCES.lastHero;

  const lastSkin: ZoroSkinId =
    typeof parsed.lastSkin === 'string' && VALID_ZORO_SKINS.includes(parsed.lastSkin as ZoroSkinId)
      ? (parsed.lastSkin as ZoroSkinId)
      : DEFAULT_LOBBY_PREFERENCES.lastSkin;

  const lastMode: GameMode = parsed.lastMode === 'pvp' ? 'pvp' : 'pve';

  const lastBotHero: HeroId =
    typeof parsed.lastBotHero === 'string' && PLAYABLE_HERO_ORDER.includes(parsed.lastBotHero as HeroId)
      ? (parsed.lastBotHero as HeroId)
      : DEFAULT_LOBBY_PREFERENCES.lastBotHero;

  const qualityPreference: GraphicsPresetPreference =
    typeof parsed.qualityPreference === 'string' &&
    VALID_QUALITY_PREFS.includes(parsed.qualityPreference as GraphicsPresetPreference)
      ? (parsed.qualityPreference as GraphicsPresetPreference)
      : DEFAULT_LOBBY_PREFERENCES.qualityPreference;

  const fpsLimit: FpsLimitOption =
    typeof parsed.fpsLimit === 'number' && VALID_FPS_LIMITS.includes(parsed.fpsLimit as FpsLimitOption)
      ? (parsed.fpsLimit as FpsLimitOption)
      : DEFAULT_LOBBY_PREFERENCES.fpsLimit;

  const vfxEnabled =
    typeof parsed.vfxEnabled === 'boolean'
      ? parsed.vfxEnabled
      : DEFAULT_LOBBY_PREFERENCES.vfxEnabled;

  return {
    playerName,
    lastHero,
    lastSkin,
    lastMode,
    lastBotHero,
    qualityPreference,
    fpsLimit,
    vfxEnabled,
  };
}

export function loadLobbyPreferences(): LobbyPreferences {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_LOBBY_PREFERENCES };
  }
  try {
    const raw = window.localStorage.getItem(LOBBY_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LOBBY_PREFERENCES };
    return sanitizeLobbyPreferences(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_LOBBY_PREFERENCES };
  }
}

export function saveLobbyPreferences(prefs: LobbyPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOBBY_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Resolve initial screen from URL params so ?autostart=1 preserves direct-launch flows.
 */
export function resolveBootTargetScreen(search: string): Screen {
  const params = new URLSearchParams(search);
  return params.get('autostart') === '1' ? 'loading' : 'lobby';
}
