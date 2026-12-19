import { Maximize2, Minimize2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { GraphicsSettingsModal } from './components/GraphicsSettingsModal';
import { LobbyScreen } from './components/LobbyScreen';
import { MobaDebugOverlay } from './components/MobaDebugOverlay';
import { NavigationBar } from './components/NavigationBar';
import { StateModals } from './components/StateModals';
import { TitleOverlay } from './components/TitleOverlay';
import { WorldLoadOverlay } from './components/WorldLoadOverlay';
import { PartyRoomScreen } from './components/celestial/PartyRoomScreen';
import { PreMatchVsScreen } from './components/celestial/PreMatchVsScreen';
import { ProfileScreen } from './components/celestial/ProfileScreen';
import { RankedScreen } from './components/celestial/RankedScreen';
import { ShopScreen } from './components/celestial/ShopScreen';
import { isFullscreenActive, toggleAppFullscreen } from './utils/fullscreen';
import type { MobaAutoAttackDebugSnapshot } from './game/basicAutoAttack';
import { GameEngine, type MinimapState } from './game/engine';
import {
  FLASH_SPELL_COOLDOWN,
  HEAL_SPELL_COOLDOWN,
  type KeyBindings,
  loadSavedKeyBindings,
  saveKeyBindings,
} from './game/keybindings';
import {
  claimRankedMilestone,
  loadMobaProfile,
  type MobaProfileState,
  purchaseShopItem,
  type RankedMilestone,
  saveMobaProfile,
  type ShopItem,
} from './game/mobaProfile';
import {
  collectMatchSkillIconUrls,
  collectTierABootUrls,
  globalAssetLoader,
} from './game/assetLoader';
import {
  type LobbyPreferences,
  loadLobbyPreferences,
  resolveBootTargetScreen,
  saveLobbyPreferences,
  type Screen,
} from './game/screenState';
import { PLAYABLE_HERO_ORDER } from './catalog/tanks/registry';
import type { GameMode, HeroId, HUDState, ZoroSkinId } from './game/types';
import {
  type CameraPresetId,
  type ChunkDebugStats,
  GRAPHICS_PRESETS,
  type GraphicsSettings,
  MAX_CAMERA_Y_ANGLE_DEG,
  MAX_CAMERA_Y_YAW_DEG,
  MAX_RENDER_DISTANCE_M,
  MIN_CAMERA_Y_ANGLE_DEG,
  MIN_CAMERA_Y_YAW_DEG,
  MIN_RENDER_DISTANCE_M,
  type WorldLoadProgress,
  WorldRenderer,
} from './render3d/WorldRenderer';

const GFX_STORAGE_KEY = 'sylvan-sanctum-gfx-v1';

function loadSavedGraphicsSettings(): GraphicsSettings {
  try {
    const raw = localStorage.getItem(GFX_STORAGE_KEY);
    if (!raw) return { ...GRAPHICS_PRESETS.medium };
    const parsed = JSON.parse(raw) as Partial<GraphicsSettings>;
    const preset =
      parsed.preset === 'low' || parsed.preset === 'medium' || parsed.preset === 'high'
        ? parsed.preset
        : 'medium';
    const base = GRAPHICS_PRESETS[preset];
    const distRaw =
      typeof parsed.renderDistanceMeters === 'number'
        ? parsed.renderDistanceMeters
        : base.renderDistanceMeters;
    const renderDistanceMeters = Math.max(
      MIN_RENDER_DISTANCE_M,
      Math.min(MAX_RENDER_DISTANCE_M, Math.round(distRaw))
    );
    const shadows =
      parsed.shadows === 'off' || parsed.shadows === 'low' || parsed.shadows === 'high'
        ? parsed.shadows
        : base.shadows;
    const resolutionScale =
      typeof parsed.resolutionScale === 'number'
        ? Math.max(0.5, Math.min(1.0, parsed.resolutionScale))
        : base.resolutionScale;
    const brazierLights =
      typeof parsed.brazierLights === 'boolean' ? parsed.brazierLights : base.brazierLights;
    const unlockYAxis =
      typeof parsed.unlockYAxis === 'boolean' ? parsed.unlockYAxis : base.unlockYAxis;
    const yDegRaw =
      typeof parsed.cameraYOffsetDeg === 'number'
        ? parsed.cameraYOffsetDeg
        : base.cameraYOffsetDeg;
    const cameraYOffsetDeg = Math.max(
      MIN_CAMERA_Y_ANGLE_DEG,
      Math.min(MAX_CAMERA_Y_ANGLE_DEG, Math.round(yDegRaw))
    );
    const yawDegRaw =
      typeof parsed.cameraYYawDeg === 'number' ? parsed.cameraYYawDeg : base.cameraYYawDeg;
    const cameraYYawDeg = Math.max(
      MIN_CAMERA_Y_YAW_DEG,
      Math.min(MAX_CAMERA_Y_YAW_DEG, Math.round(yawDegRaw))
    );
    return {
      preset,
      renderDistanceMeters,
      shadows,
      resolutionScale,
      brazierLights,
      unlockYAxis,
      cameraYOffsetDeg,
      cameraYYawDeg,
    };
  } catch {
    return { ...GRAPHICS_PRESETS.medium };
  }
}

const INITIAL_HUD: HUDState = {
  phase: 'title',
  mode: 'pve',
  heroId: 'zoro',
  zoroSkin: '593',
  botHeroId: 'apocalypse',
  bot: null,
  hp: 120,
  maxHp: 120,
  shield: 0,
  stamina: 100,
  maxStamina: 100,
  mana: 120,
  maxMana: 120,
  swordLevel: 1,
  wave: 1,
  maxWaves: 3,
  enemiesRemaining: 5,
  kills: 0,
  chestsOpened: 0,
  totalChests: 4,
  elapsedSeconds: 0,
  muted: false,
  bannerText: '',
  nearbyChestLabel: '',
  qCd: 0,
  qMaxCd: 10,
  qCharges: 1,
  qMaxCharges: 1,
  qRechargeTimer: 0,
  eCd: 0,
  eMaxCd: 1.5,
  eCharges: 3,
  eMaxCharges: 3,
  eRechargeTimer: 0,
  rCd: 0,
  rMaxCd: 10,
  rCharges: 1,
  rMaxCharges: 1,
  rRechargeTimer: 0,
  healCd: 0,
  healMaxCd: HEAL_SPELL_COOLDOWN,
  flashCd: 0,
  flashMaxCd: FLASH_SPELL_COOLDOWN,
  scatterShots: 0,
  parryActive: false,
  reflectCharges: 0,
  apocBurstReady: false,
  apocCastBurstCount: 0,
  auraActive: false,
  narutoShots: 0,
  narutoCloneActive: false,
  narutoCloneTimer: 0,
  narutoNineTailsActive: false,
  kakashiQShots: 0,
  kakashiBorrowedHeroId: null,
  kakashiCopyReady: false,
  kakashiEmpowerActive: false,
  kakashiStacks: 0,
  kakashiKamuiActive: false,
  doraemonFlightActive: false,
  doraemonPortalActive: false,
  luffyChanneling: false,
  luffyGear5Active: false,
  sasukeSusanooActive: false,
  sasukeIndraReady: false,
  sasukeCounterStanceActive: false,
  sasukeCounterReady: false,
  sasukeStealthActive: false,
  sasukeWards: 0,
  silenceActive: false,
  rootActive: false,
  aimingSlot: null,
  aimCanceled: false,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const world3dContainerRef = useRef<HTMLDivElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const renderer3dRef = useRef<WorldRenderer | null>(null);
  const hpFillRef = useRef<HTMLDivElement | null>(null);
  const hpGhostRef = useRef<HTMLDivElement | null>(null);
  const manaFillRef = useRef<HTMLDivElement | null>(null);
  const lastMatchAssetUrlsRef = useRef<string[]>([]);

  const [lobbyPrefs, setLobbyPrefs] = useState<LobbyPreferences>(() => {
    const saved = loadLobbyPreferences();
    if (typeof window === 'undefined') return saved;
    const params = new URLSearchParams(window.location.search);
    const heroParam = params.get('hero') as HeroId | null;
    const modeParam = params.get('mode');
    const botParam = params.get('bot') as HeroId | null;
    return {
      ...saved,
      lastHero: heroParam && PLAYABLE_HERO_ORDER.includes(heroParam) ? heroParam : saved.lastHero,
      lastMode: modeParam === 'pvp' ? 'pvp' : modeParam === 'pve' ? 'pve' : saved.lastMode,
      lastBotHero: botParam && PLAYABLE_HERO_ORDER.includes(botParam) ? botParam : saved.lastBotHero,
    };
  });
  const [screen, setScreen] = useState<Screen>('boot');
  const [mobaProfile, setMobaProfile] = useState<MobaProfileState>(() => loadMobaProfile());
  const [bootProgress, setBootProgress] = useState<WorldLoadProgress>({
    percent: 15,
    stageLabel: 'Đang tải giao diện và biểu tượng...',
  });
  const [hud, setHud] = useState<HUDState>(INITIAL_HUD);
  const [selectedHero, setSelectedHero] = useState<HeroId>(() => lobbyPrefs.lastHero);
  const [selectedSkin, setSelectedSkin] = useState<ZoroSkinId>(() => lobbyPrefs.lastSkin);
  const [selectedMode, setSelectedMode] = useState<GameMode>(() => lobbyPrefs.lastMode);
  const [selectedBotHero, setSelectedBotHero] = useState<HeroId>(() => lobbyPrefs.lastBotHero);
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('hd2d');
  const [graphicsSettings, setGraphicsSettings] = useState<GraphicsSettings>(() =>
    loadSavedGraphicsSettings()
  );
  const [keyBindings, setKeyBindings] = useState<KeyBindings>(() => loadSavedKeyBindings());
  const [graphicsOpen, setGraphicsOpen] = useState(false);
  const [worldReady, setWorldReady] = useState(false);
  const [loadProgress, setLoadProgress] = useState<WorldLoadProgress>({
    percent: 0,
    stageLabel: 'Đang khởi tạo bản đồ 3D...',
  });
  const [world3dError, setWorld3dError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [chunkDebugOpen, setChunkDebugOpen] = useState(false);
  const [chunkDebugStats, setChunkDebugStats] = useState<ChunkDebugStats | null>(null);
  const [mobaDebugOpen, setMobaDebugOpen] = useState(false);
  const [mobaDebugSnap, setMobaDebugSnap] = useState<MobaAutoAttackDebugSnapshot | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(() =>
    typeof document !== 'undefined' ? isFullscreenActive(document) : false
  );
  const [isFullscreenFallback, setIsFullscreenFallback] = useState(false);
  const [fullscreenNotice, setFullscreenNotice] = useState<string | null>(null);

  const cameraPresetRef = useRef<CameraPresetId>(cameraPreset);
  cameraPresetRef.current = cameraPreset;
  const graphicsSettingsRef = useRef<GraphicsSettings>(graphicsSettings);
  graphicsSettingsRef.current = graphicsSettings;
  const keyBindingsRef = useRef<KeyBindings>(keyBindings);
  keyBindingsRef.current = keyBindings;
  const selectedHeroRef = useRef<HeroId>(selectedHero);
  selectedHeroRef.current = selectedHero;
  const selectedSkinRef = useRef<ZoroSkinId>(selectedSkin);
  selectedSkinRef.current = selectedSkin;
  const selectedModeRef = useRef<GameMode>(selectedMode);
  selectedModeRef.current = selectedMode;
  const selectedBotHeroRef = useRef<HeroId>(selectedBotHero);
  selectedBotHeroRef.current = selectedBotHero;

  const isGameActive = screen === 'loading' || screen === 'ingame';

  useEffect(() => {
    saveLobbyPreferences(lobbyPrefs);
  }, [lobbyPrefs]);

  useEffect(() => {
    saveMobaProfile(mobaProfile);
  }, [mobaProfile]);

  // BOOT PHASE (Tier A): Minimal preload only (fonts + tiny hero avatars + lobby bg). Zero 3D / Zero GameEngine.
  useEffect(() => {
    if (screen !== 'boot') return;
    let cancelled = false;
    const ac = new AbortController();

    const runBoot = async () => {
      const tierAUrls = collectTierABootUrls();
      const fontPromise =
        typeof document !== 'undefined' && 'fonts' in document
          ? document.fonts.ready.catch(() => undefined)
          : Promise.resolve();

      const assetPromise = globalAssetLoader.loadBatch(tierAUrls, {
        stageLabel: 'Đang nạp giao diện và biểu tượng tướng...',
        signal: ac.signal,
        onProgress: (p) => {
          if (cancelled) return;
          setBootProgress({
            percent: Math.max(10, p.percent),
            stageLabel:
              p.loaded >= p.total
                ? 'Sẵn sàng!'
                : `Đang nạp biểu tượng (${p.loaded}/${p.total})...`,
          });
        },
      });

      // Keep boot crisp (< 1200ms cap even on slow links)
      const timeoutPromise = new Promise<void>((resolve) => window.setTimeout(resolve, 1200));
      await Promise.race([Promise.all([fontPromise, assetPromise]), timeoutPromise]);
      if (cancelled) return;
      setBootProgress({ percent: 100, stageLabel: 'Sẵn sàng!' });
      setScreen(resolveBootTargetScreen(window.location.search));
    };

    void runBoot();
    return () => {
      cancelled = true;
      ac.abort();
    };
  }, [screen]);

  useEffect(() => {
    if (!isGameActive) return;
    const id = window.setInterval(() => {
      const eng = engineRef.current;
      if (!eng) return;
      const vis = eng.getMobaDebugVisible();
      setMobaDebugOpen((prev) => (prev === vis ? prev : vis));
      if (vis) {
        setMobaDebugSnap(eng.getMobaAutoAttackDebugSnapshot());
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [isGameActive]);

  // Mount GameEngine + WorldRenderer ONLY during 'loading' and 'ingame'.
  // Returning to 'lobby' or 'select' disposes WebGL resources and halts all loops completely.
  useEffect(() => {
    if (!isGameActive) {
      setWorldReady(false);
      setWorld3dError(null);
      setChunkDebugOpen(false);
      setChunkDebugStats(null);
      setMobaDebugOpen(false);
      setMobaDebugSnap(null);
      return;
    }

    const canvas = canvasRef.current;
    const container = world3dContainerRef.current;
    if (!canvas || !container) return;

    const engine = new GameEngine(canvas, {
      onHudChange: (next) => {
        setHud(next);
        setSelectedHero((prev) => (prev === next.heroId ? prev : next.heroId));
      },
      onMeterRefs: {
        hpFill: () => hpFillRef.current,
        hpGhost: () => hpGhostRef.current,
        manaFill: () => manaFillRef.current,
      },
    });
    engine.setKeyBindings(keyBindingsRef.current);
    engine.setHeroSelection(
      selectedHeroRef.current,
      selectedSkinRef.current,
      selectedModeRef.current,
      selectedBotHeroRef.current
    );
    engineRef.current = engine;
    engine.startLoop();

    let cancelled = false;
    let rafId: number | null = null;
    let cancelNextFrame: (() => void) | null = null;
    let renderer3d: WorldRenderer | null = null;

    try {
      renderer3d = new WorldRenderer(container);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Trình duyệt không khởi tạo được WebGL 3D';
      setWorldReady(false);
      setWorld3dError(msg);
      return () => {
        cancelled = true;
        engine.destroy();
        engineRef.current = null;
      };
    }

    renderer3dRef.current = renderer3d;
    renderer3d.attachEngine(engine);
    renderer3d.setCameraPreset(cameraPresetRef.current);
    renderer3d.setGraphicsSettings(graphicsSettingsRef.current);
    renderer3d.setOnCameraYAnglesChange((pitchDeg, yawDeg) => {
      setGraphicsSettings((prev) =>
        prev.cameraYOffsetDeg === pitchDeg && prev.cameraYYawDeg === yawDeg
          ? prev
          : { ...prev, cameraYOffsetDeg: pitchDeg, cameraYYawDeg: yawDeg }
      );
    });
    engine.setExternalRenderMode(true);

    const domCanvas = renderer3d.getDomElement();
    const onContextLost = (e: Event) => {
      e.preventDefault();
      if (cancelled) return;
      setWorldReady(false);
      setWorld3dError('Kết nối đồ họa WebGL bị gián đoạn. Bấm Thử Lại để khởi động lại.');
    };
    domCanvas.addEventListener('webglcontextlost', onContextLost);

    setWorldReady(false);
    setWorld3dError(null);
    setLoadProgress({ percent: 4, stageLabel: 'Đang khởi tạo cảnh 3D...' });

    let lastTime = performance.now();
    const renderLoop = (now: number) => {
      if (cancelled || !renderer3d) return;
      const dt = Math.min(Math.max((now - lastTime) / 1000, 0.0001), 0.05);
      lastTime = now;
      renderer3d.renderFrameFromEngine(engine, dt);
      if (renderer3d.isSoftwareRenderer()) {
        cancelNextFrame = renderer3d.afterDraw(() => {
          if (!cancelled) renderLoop(performance.now());
        });
      } else {
        rafId = requestAnimationFrame(renderLoop);
      }
    };

    const matchAbort = new AbortController();
    const matchHeroId = selectedHeroRef.current;
    const matchSkinId = selectedSkinRef.current;
    const matchMode = selectedModeRef.current;
    const matchBotHeroId = selectedBotHeroRef.current;
    const matchAssetReq = {
      heroId: matchHeroId,
      zoroSkin: matchSkinId,
      mode: matchMode,
      botHeroId: matchBotHeroId,
    };
    const skillIconUrls = collectMatchSkillIconUrls(matchAssetReq);
    lastMatchAssetUrlsRef.current = [];

    const runFullMatchLoad = async () => {
      // Preload ONLY active match hero(es) skill icons, sprites, and VFX
      // (player hero + bot hero when PvP) so loading is fast with zero combat stutter.
      const iconsPromise = globalAssetLoader.loadBatch(skillIconUrls, {
        stageLabel: 'Đang nạp biểu tượng kỹ năng...',
        signal: matchAbort.signal,
      });

      const worldPromise = renderer3d.loadWorld((progress) => {
        if (!cancelled) {
          setLoadProgress({
            percent: Math.max(4, Math.min(98, Math.round(progress.percent))),
            stageLabel: progress.stageLabel,
          });
        }
      }, matchAssetReq);

      await Promise.all([iconsPromise, worldPromise]);
      if (cancelled || !renderer3d) return;

      engine.setExternal3DCollision(renderer3d.buildExternalCollisionConfig());
      engine.startNewGame(matchHeroId, matchSkinId, matchMode, matchBotHeroId);
      renderer3d.requestImmediateSync();
      setLoadProgress({ percent: 100, stageLabel: 'Sẵn sàng chiến đấu!' });
      setWorldReady(true);
      setScreen('ingame');
      lastTime = performance.now();
      renderLoop(lastTime);
    };

    void runFullMatchLoad().catch((err: unknown) => {
      if (cancelled) return;
      const msg = err instanceof Error ? err.message : 'Không tải được map 3D';
      setWorld3dError(msg);
    });

    const activeRenderer = renderer3d;
    const debugApi = {
      getStats: () => activeRenderer.getChunkDebugStats(),
      getAssetStats: () => globalAssetLoader.getStats(),
      setCulling: (enabled: boolean, bypassFrustum = false) => {
        activeRenderer.setChunkCullingEnabled(enabled, bypassFrustum);
        setChunkDebugStats(activeRenderer.getChunkDebugStats());
      },
      toggleDebug: () => {
        const next = activeRenderer.toggleChunkDebug();
        setChunkDebugOpen(next);
        setChunkDebugStats(next ? activeRenderer.getChunkDebugStats() : null);
        return next;
      },
      setStressVfx: (count: number) => {
        activeRenderer.setDebugStressVfxCount(count);
      },
    };
    (window as unknown as Record<string, unknown>).__sylvanDebug = debugApi;

    return () => {
      cancelled = true;
      matchAbort.abort();
      if (rafId !== null) cancelAnimationFrame(rafId);
      cancelNextFrame?.();
      cancelNextFrame = null;
      domCanvas.removeEventListener('webglcontextlost', onContextLost);
      delete (window as unknown as Record<string, unknown>).__sylvanDebug;
      activeRenderer.setOnCameraYAnglesChange(null);
      engine.clearAimPoint();
      engine.setExternalRenderMode(false);
      engine.setExternal3DCollision(null);
      activeRenderer.dispose();
      renderer3dRef.current = null;
      engine.destroy();
      engineRef.current = null;
      if (lastMatchAssetUrlsRef.current.length > 0) {
        globalAssetLoader.disposeUrls(lastMatchAssetUrlsRef.current);
        lastMatchAssetUrlsRef.current = [];
      }
    };
  }, [isGameActive, loadAttempt]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      if (e.code === 'F3') {
        e.preventDefault();
        const r = renderer3dRef.current;
        if (!r) return;
        const next = r.toggleChunkDebug();
        setChunkDebugOpen(next);
        setChunkDebugStats(next ? r.getChunkDebugStats() : null);
        return;
      }
      if (e.code === 'Backquote') {
        e.preventDefault();
        renderer3dRef.current?.toggleAttackZoneDebug();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const syncFullscreen = () => {
      const nativeActive = isFullscreenActive(document);
      if (nativeActive) {
        setIsFullscreenFallback(false);
        setIsFullscreen(true);
        setFullscreenNotice(null);
      } else {
        setIsFullscreen(isFullscreenFallback);
      }
    };
    document.addEventListener('fullscreenchange', syncFullscreen);
    document.addEventListener('webkitfullscreenchange', syncFullscreen);
    document.addEventListener('mozfullscreenchange', syncFullscreen);
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreen);
      document.removeEventListener('webkitfullscreenchange', syncFullscreen);
      document.removeEventListener('mozfullscreenchange', syncFullscreen);
    };
  }, [isFullscreenFallback]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (isFullscreen) {
      document.documentElement.dataset.appFullscreen = 'true';
    } else {
      delete document.documentElement.dataset.appFullscreen;
    }
    if (isFullscreenFallback) {
      document.documentElement.dataset.appFullscreenFallback = 'true';
    } else {
      delete document.documentElement.dataset.appFullscreenFallback;
    }
  }, [isFullscreen, isFullscreenFallback]);

  useEffect(() => {
    if (!fullscreenNotice) return;
    const id = window.setTimeout(() => setFullscreenNotice(null), 7000);
    return () => window.clearTimeout(id);
  }, [fullscreenNotice]);

  useEffect(() => {
    if (!isFullscreenFallback) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        setIsFullscreenFallback(false);
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [isFullscreenFallback]);

  useEffect(() => {
    if (!chunkDebugOpen) return;
    const sync = () => {
      const r = renderer3dRef.current;
      if (r) setChunkDebugStats(r.getChunkDebugStats());
    };
    sync();
    const id = window.setInterval(sync, 250);
    return () => window.clearInterval(id);
  }, [chunkDebugOpen]);

  useEffect(() => {
    renderer3dRef.current?.setCameraPreset(cameraPreset);
  }, [cameraPreset]);

  useEffect(() => {
    renderer3dRef.current?.setGraphicsSettings(graphicsSettings);
    try {
      localStorage.setItem(GFX_STORAGE_KEY, JSON.stringify(graphicsSettings));
    } catch {
      // Ignore storage quota errors
    }
  }, [graphicsSettings]);

  useEffect(() => {
    engineRef.current?.setKeyBindings(keyBindings);
    saveKeyBindings(keyBindings);
  }, [keyBindings]);

  useEffect(() => {
    engineRef.current?.setInputPaused(graphicsOpen);
  }, [graphicsOpen]);

  const handleUpdateLobbyPrefs = (patch: Partial<LobbyPreferences>) => {
    setLobbyPrefs((prev) => {
      const next = { ...prev, ...patch };
      if (patch.qualityPreference && patch.qualityPreference !== 'auto') {
        setGraphicsSettings((g) => ({
          ...g,
          ...GRAPHICS_PRESETS[patch.qualityPreference as 'low' | 'medium' | 'high'],
        }));
      }
      return next;
    });
  };

  const handleSelectHero = (heroId: HeroId, zoroSkin?: ZoroSkinId) => {
    setSelectedHero(heroId);
    if (zoroSkin) {
      setSelectedSkin(zoroSkin);
    }
    setLobbyPrefs((prev) => ({
      ...prev,
      lastHero: heroId,
      lastSkin: zoroSkin ?? prev.lastSkin,
    }));
  };

  const handleSelectMode = (mode: GameMode) => {
    setSelectedMode(mode);
    setLobbyPrefs((prev) => ({ ...prev, lastMode: mode }));
  };

  const handleSelectBotHero = (botHero: HeroId) => {
    setSelectedBotHero(botHero);
    setLobbyPrefs((prev) => ({ ...prev, lastBotHero: botHero }));
  };

  const handleEnterLoading = () => {
    setWorldReady(false);
    setWorld3dError(null);
    setLoadProgress({ percent: 4, stageLabel: 'Đang chuẩn bị tài nguyên trận đấu...' });
    setScreen('loading');
  };

  const handleStartRankedOrParty = () => {
    handleSelectMode('pvp');
    handleEnterLoading();
  };

  const handlePurchaseItem = (item: ShopItem) => {
    const res = purchaseShopItem(mobaProfile, item);
    if (res.ok) {
      setMobaProfile(res.next);
      return { ok: true as const };
    }
    return { ok: false as const, reason: res.reason };
  };

  const handleClaimMilestone = (milestone: RankedMilestone): boolean => {
    const res = claimRankedMilestone(mobaProfile, milestone);
    if (res.ok) {
      setMobaProfile(res.next);
      return true;
    }
    return false;
  };

  const handleReturnToSelect = () => {
    setGraphicsOpen(false);
    setScreen('select');
  };

  const handleToggleFullscreen = () => {
    void toggleAppFullscreen(document, isFullscreenFallback, {
      fallbackElement: mainRef.current,
      onScrollHideChrome: () => {
        try {
          window.scrollTo(0, 1);
        } catch {
          // Ignore scroll errors
        }
      },
      onFallbackNotice: (reason) => {
        setFullscreenNotice(
          reason === 'unsupported'
            ? 'Trình duyệt trên thiết bị này không hỗ trợ toàn màn hình web (ví dụ iPhone/iPad Safari). Bấm Chia sẻ → "Thêm vào MH chính" để chơi toàn màn hình.'
            : 'Trình duyệt hoặc khung xem hiện tại đang chặn toàn màn hình. Hãy mở trực tiếp bằng Chrome hoặc Safari.'
        );
      },
    }).then(({ active, usedFallback }) => {
      setIsFullscreenFallback(usedFallback);
      setIsFullscreen(active);
      if (!usedFallback) {
        setFullscreenNotice(null);
      }
    });
  };

  return (
    <main ref={mainRef} className="relative w-screen h-dvh overflow-hidden bg-[#0c121b]">
      {/* Game canvas & 3D WebGL container ONLY mount during loading & ingame */}
      {isGameActive && (
        <div className="fixed inset-0">
          <canvas
            ref={canvasRef}
            data-testid="game-canvas"
            tabIndex={0}
            className="block w-full h-full outline-none opacity-0 pointer-events-none"
          />
          <div
            ref={world3dContainerRef}
            data-testid="game-3d-container"
            className="fixed inset-0 block pointer-events-auto"
          />
        </div>
      )}

      {/* Lobby screen (includes its own integrated top-right fullscreen button) */}
      {screen === 'lobby' && (
        <LobbyScreen
          preferences={lobbyPrefs}
          profile={mobaProfile}
          isFullscreen={isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
          onUpdatePreferences={handleUpdateLobbyPrefs}
          onPlayNow={handleEnterLoading}
          onNavigate={setScreen}
          onOpenAdvancedSettings={() => setGraphicsOpen(true)}
        />
      )}

      {fullscreenNotice && (
        <div
          role="status"
          aria-live="polite"
          data-testid="fullscreen-notice"
          className="fixed top-14 left-3 right-3 sm:left-auto sm:right-4 sm:max-w-sm z-40 pointer-events-auto flex items-start gap-2 rounded-md border border-[#3bf0e4]/45 bg-[#0b131f]/95 px-3 py-2 text-[11px] leading-snug text-[#dff4ff] shadow-lg backdrop-blur-md"
        >
          <span className="flex-1">{fullscreenNotice}</span>
          <button
            type="button"
            aria-label="Đóng thông báo"
            onClick={() => setFullscreenNotice(null)}
            className="shrink-0 px-1.5 py-0.5 rounded text-xs font-bold text-[#8fb3cc] hover:text-white cursor-pointer"
          >
            ×
          </button>
        </div>
      )}

      {screen === 'select' && (
        <TitleOverlay
          selectedHero={selectedHero}
          selectedSkin={selectedSkin}
          selectedMode={selectedMode}
          selectedBotHero={selectedBotHero}
          keyBindings={keyBindings}
          currencies={mobaProfile.currencies}
          onSelectHero={handleSelectHero}
          onSelectMode={handleSelectMode}
          onSelectBotHero={handleSelectBotHero}
          onBackToLobby={() => setScreen('lobby')}
          onOpenShop={() => setScreen('shop')}
          onStart={handleEnterLoading}
        />
      )}

      {screen === 'profile' && (
        <ProfileScreen
          playerName={lobbyPrefs.playerName}
          selectedHero={selectedHero}
          selectedSkin={selectedSkin}
          profile={mobaProfile}
          onUpdateBio={(bio) => setMobaProfile((prev) => ({ ...prev, bio }))}
          onSelectTitle={(selectedTitle) => setMobaProfile((prev) => ({ ...prev, selectedTitle }))}
          onBack={() => setScreen('lobby')}
          onOpenShop={() => setScreen('shop')}
        />
      )}

      {screen === 'ranked' && (
        <RankedScreen
          playerName={lobbyPrefs.playerName}
          selectedHero={selectedHero}
          selectedSkin={selectedSkin}
          profile={mobaProfile}
          onClaimMilestone={handleClaimMilestone}
          onStartRankedMatch={handleStartRankedOrParty}
          onOpenParty={() => setScreen('party')}
          onOpenShop={() => setScreen('shop')}
          onBack={() => setScreen('lobby')}
        />
      )}

      {screen === 'party' && (
        <PartyRoomScreen
          playerName={lobbyPrefs.playerName}
          selectedHero={selectedHero}
          selectedSkin={selectedSkin}
          profile={mobaProfile}
          onStartMatch={handleStartRankedOrParty}
          onOpenShop={() => setScreen('shop')}
          onBack={() => setScreen('lobby')}
        />
      )}

      {screen === 'shop' && (
        <ShopScreen
          profile={mobaProfile}
          onPurchase={handlePurchaseItem}
          onBack={() => setScreen('lobby')}
        />
      )}

      {/* Keep fullscreen & settings quick triggers unobtrusive outside lobby */}
      {screen === 'select' && (
        <div className="fixed bottom-16 right-3 z-30 flex items-center gap-1.5 pointer-events-auto">
          <NavigationBar
            variant="capsule_wide"
            emblem="icon_compass"
            tone="arcane"
            barHeight={28}
            tabIndex={-1}
            data-testid="open-graphics-settings"
            onClick={(e) => {
              e.currentTarget.blur();
              setGraphicsOpen(true);
            }}
            contentClassName="px-3"
            className="text-[10px] font-bold text-[#e6f7ff] tabular-nums whitespace-nowrap hidden sm:flex"
          >
            Cài Đặt · {graphicsSettings.renderDistanceMeters}m
          </NavigationBar>
          <button
            type="button"
            aria-label={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
            onClick={handleToggleFullscreen}
            className="hidden sm:flex w-7 h-7 rounded-full border border-[#f6d06b]/45 bg-[#08122b]/85 items-center justify-center text-[#7dd3fc] hover:border-[#fff1b8] cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      )}

      {screen === 'ingame' && hud.phase !== 'title' && (
        <GameHud
          hud={hud}
          keyBindings={keyBindings}
          hpFillRef={hpFillRef}
          hpGhostRef={hpGhostRef}
          manaFillRef={manaFillRef}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onTogglePause={() => engineRef.current?.togglePause()}
          onRestart={() =>
            engineRef.current?.startNewGame(selectedHero, selectedSkin, selectedMode, selectedBotHero)
          }
          onOpenSettings={() => setGraphicsOpen(true)}
          onSkillAimStart={(slot) => engineRef.current?.startTouchSkillAim(slot) ?? false}
          onSkillAimMove={(slot, nx, ny, canceled) =>
            engineRef.current?.updateTouchSkillAim(slot, nx, ny, canceled)
          }
          onSkillAimRelease={(slot, smartCast) =>
            engineRef.current?.releaseTouchSkillAim(slot, smartCast)
          }
          onSkillAimCancel={() => engineRef.current?.cancelSkillAim()}
          onBasicAttackHoldChange={(held) => engineRef.current?.setMobileBasicAttackHeld(held)}
          onMoveJoystickChange={(x, y) => engineRef.current?.setMobileMoveVector(x, y)}
          onTriggerHeal={() => engineRef.current?.triggerHudHeal()}
          onTriggerFlash={() => engineRef.current?.triggerHudFlash()}
          onSwitchHero={(heroId) => engineRef.current?.switchPlayerHero(heroId)}
          getMinimapState={(): MinimapState =>
            engineRef.current?.getMinimapState() ?? {
              playerX: 0.5,
              playerY: 0.5,
              playerFacing: 0,
              bot: null,
              enemies: [],
              chests: [],
            }
          }
        />
      )}

      <MobaDebugOverlay
        visible={mobaDebugOpen && screen === 'ingame' && hud.phase !== 'title'}
        snapshot={mobaDebugSnap}
        onSetASOverride={(asOverride, bonusASOverride) => {
          engineRef.current?.setMobaDebugAS(asOverride, bonusASOverride);
          setMobaDebugSnap(engineRef.current?.getMobaAutoAttackDebugSnapshot() ?? null);
        }}
        onClose={() => {
          engineRef.current?.toggleMobaBasicDebug(false);
          setMobaDebugOpen(false);
        }}
      />

      {screen === 'ingame' && (
        <StateModals
          hud={hud}
          onResume={() => engineRef.current?.togglePause()}
          onRestart={() =>
            engineRef.current?.startNewGame(selectedHero, selectedSkin, selectedMode, selectedBotHero)
          }
          onReturnTitle={handleReturnToSelect}
        />
      )}

      <GraphicsSettingsModal
        open={graphicsOpen}
        settings={graphicsSettings}
        keyBindings={keyBindings}
        cameraPreset={cameraPreset}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
        onChangeCameraPreset={setCameraPreset}
        onChange={setGraphicsSettings}
        onChangeKeyBindings={setKeyBindings}
        onClose={() => {
          setGraphicsOpen(false);
          if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
          }
        }}
      />

      {chunkDebugOpen && chunkDebugStats && (
        <div
          data-testid="chunk-debug-hud"
          className="fixed top-3 left-1/2 -translate-x-1/2 z-30 pointer-events-none px-3.5 py-2 rounded-md border border-[#3bf0e4]/40 text-[11px] font-mono text-[#e2f5ff] tabular-nums shadow-lg"
          style={{ backgroundColor: 'rgba(9, 14, 22, 0.9)' }}
        >
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-bold text-[#3bf0e4]">
              CHUNK DEBUG ({chunkDebugStats.chunkCullingEnabled ? 'ON' : 'OFF'})
            </span>
            <span>
              Chunks:{' '}
              <strong className="text-white">
                {chunkDebugStats.visibleChunks}/{chunkDebugStats.totalChunks}
              </strong>
            </span>
            <span>
              Pos: ({chunkDebugStats.currentCx}, {chunkDebugStats.currentCz}) · key=
              {chunkDebugStats.currentChunkKey}
            </span>
            <span>
              LOD0:{chunkDebugStats.lod0Chunks} · LOD1:{chunkDebugStats.lod1Chunks} · LOD2:
              {chunkDebugStats.lod2Chunks} · Arena:{chunkDebugStats.arenaChunks}
            </span>
            <span>
              Calls: <strong className="text-[#ffd166]">{chunkDebugStats.drawCalls}</strong>
            </span>
            <span>
              Tris:{' '}
              <strong className="text-[#ffd166]">
                {chunkDebugStats.triangles.toLocaleString('en-US')}
              </strong>
            </span>
            <span>
              FPS: <strong className="text-[#6ee7b7]">{chunkDebugStats.fps}</strong>{' '}
              <span className="text-[#9fb3c8]">({chunkDebugStats.renderMs}ms)</span>
            </span>
            {chunkDebugStats.activeVfxCount > 0 && (
              <span>VFX: {chunkDebugStats.activeVfxCount}</span>
            )}
          </div>
          <div className="mt-1 flex items-center gap-3 text-[10px] text-[#9fb3c8]">
            <span className="inline-flex items-center gap-1">
              <span className="inline-block w-2 h-2 rounded-xs bg-[#22d3ee]" /> Arena
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block w-2 h-2 rounded-xs bg-[#34d399]" /> LOD0 (Đầy đủ)
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block w-2 h-2 rounded-xs bg-[#fbbf24]" /> LOD1 (Tắt cỏ)
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block w-2 h-2 rounded-xs bg-[#60a5fa]" /> LOD2 (Silhouette)
            </span>
            <span className="ml-auto opacity-75">F3 để ẩn</span>
          </div>
        </div>
      )}

      {screen === 'boot' && (
        <WorldLoadOverlay
          progress={bootProgress}
          ready={false}
          error={null}
          onRetry={() => setScreen('boot')}
        />
      )}

      {screen === 'loading' && (
        <PreMatchVsScreen
          playerName={lobbyPrefs.playerName}
          playerRank={`${mobaProfile.rankName} ${mobaProfile.rankTier}`}
          selectedHero={selectedHero}
          selectedSkin={selectedSkin}
          selectedMode={selectedMode}
          selectedBotHero={selectedBotHero}
          progress={loadProgress}
          ready={worldReady}
          error={world3dError}
          onRetry={() => setLoadAttempt((prev) => prev + 1)}
          onCancel={() => setScreen('lobby')}
        />
      )}
    </main>
  );
}
