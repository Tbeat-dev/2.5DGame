import { Maximize2, Minimize2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { GraphicsSettingsModal } from './components/GraphicsSettingsModal';
import { MobaDebugOverlay } from './components/MobaDebugOverlay';
import { NavigationBar } from './components/NavigationBar';
import { StateModals } from './components/StateModals';
import { TitleOverlay } from './components/TitleOverlay';
import { WorldLoadOverlay } from './components/WorldLoadOverlay';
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
import type { GameMode, HeroId, HUDState, ZoroSkinId } from './game/types';
import { PLAYABLE_HERO_ORDER } from './catalog/tanks/registry';
import {
  CAMERA_PRESETS,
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

  const [hud, setHud] = useState<HUDState>(INITIAL_HUD);
  const [selectedHero, setSelectedHero] = useState<HeroId>('zoro');
  const [selectedSkin, setSelectedSkin] = useState<ZoroSkinId>('593');
  const [selectedMode, setSelectedMode] = useState<GameMode>('pve');
  const [selectedBotHero, setSelectedBotHero] = useState<HeroId>('apocalypse');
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

  useEffect(() => {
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
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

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
    engineRef.current = engine;

    const params = new URLSearchParams(window.location.search);
    const heroParam = params.get('hero') as HeroId | null;
    const modeParam = params.get('mode') === 'pvp' ? 'pvp' : 'pve';
    const botParam = params.get('bot') as HeroId | null;

    const validHero = heroParam && PLAYABLE_HERO_ORDER.includes(heroParam) ? heroParam : undefined;
    const validBot = botParam && PLAYABLE_HERO_ORDER.includes(botParam) ? botParam : undefined;

    if (validHero) setSelectedHero(validHero);
    setSelectedMode(modeParam);
    if (validBot) setSelectedBotHero(validBot);

    if (validHero || modeParam === 'pvp' || validBot) {
      engine.setHeroSelection(validHero ?? 'zoro', undefined, modeParam, validBot);
    }

    engine.startLoop();

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const engine = engineRef.current;
    const container = world3dContainerRef.current;
    if (!engine || !container) return;

    let cancelled = false;
    let rafId: number | null = null;
    let cancelNextFrame: (() => void) | null = null;
    let renderer3d: WorldRenderer;

    try {
      renderer3d = new WorldRenderer(container);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Trình duyệt không khởi tạo được WebGL 3D';
      setWorldReady(false);
      setWorld3dError(msg);
      return;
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
      if (cancelled) return;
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

    renderer3d
      .loadWorld((progress) => {
        if (!cancelled) {
          setLoadProgress(progress);
        }
      })
      .then(() => {
        if (cancelled) return;
        engine.setExternal3DCollision(renderer3d.buildExternalCollisionConfig());
        const params = new URLSearchParams(window.location.search);
        if (params.get('autostart') === '1') {
          const heroParam = params.get('hero') as HeroId | null;
          const modeParam = params.get('mode') === 'pvp' ? 'pvp' : 'pve';
          const botParam = params.get('bot') as HeroId | null;
          const validHero = heroParam && PLAYABLE_HERO_ORDER.includes(heroParam) ? heroParam : undefined;
          const validBot = botParam && PLAYABLE_HERO_ORDER.includes(botParam) ? botParam : undefined;
          engine.startNewGame(validHero, undefined, modeParam, validBot);
        }
        setLoadProgress({ percent: 100, stageLabel: 'Sẵn sàng chiến đấu!' });
        setWorldReady(true);
        lastTime = performance.now();
        renderLoop(lastTime);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : 'Không tải được map 3D';
        setWorld3dError(msg);
      });

    const debugApi = {
      getStats: () => renderer3d.getChunkDebugStats(),
      setCulling: (enabled: boolean, bypassFrustum = false) => {
        renderer3d.setChunkCullingEnabled(enabled, bypassFrustum);
        setChunkDebugStats(renderer3d.getChunkDebugStats());
      },
      toggleDebug: () => {
        const next = renderer3d.toggleChunkDebug();
        setChunkDebugOpen(next);
        setChunkDebugStats(next ? renderer3d.getChunkDebugStats() : null);
        return next;
      },
      setStressVfx: (count: number) => {
        renderer3d.setDebugStressVfxCount(count);
      },
    };
    (window as unknown as Record<string, unknown>).__sylvanDebug = debugApi;

    return () => {
      cancelled = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      cancelNextFrame?.();
      cancelNextFrame = null;
      domCanvas.removeEventListener('webglcontextlost', onContextLost);
      delete (window as unknown as Record<string, unknown>).__sylvanDebug;
      renderer3d.setOnCameraYAnglesChange(null);
      engine.clearAimPoint();
      engine.setExternalRenderMode(false);
      engine.setExternal3DCollision(null);
      renderer3d.dispose();
      renderer3dRef.current = null;
    };
  }, [loadAttempt]);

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

  const handleSelectHero = (heroId: HeroId, zoroSkin?: ZoroSkinId) => {
    setSelectedHero(heroId);
    if (zoroSkin) {
      setSelectedSkin(zoroSkin);
    }
    engineRef.current?.setHeroSelection(heroId, zoroSkin, selectedMode, selectedBotHero);
    renderer3dRef.current?.requestImmediateSync();
  };

  const handleSelectMode = (mode: GameMode) => {
    setSelectedMode(mode);
    engineRef.current?.setHeroSelection(selectedHero, selectedSkin, mode, selectedBotHero);
    renderer3dRef.current?.requestImmediateSync();
  };

  const handleSelectBotHero = (botHero: HeroId) => {
    setSelectedBotHero(botHero);
    engineRef.current?.setHeroSelection(selectedHero, selectedSkin, selectedMode, botHero);
    renderer3dRef.current?.requestImmediateSync();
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

      {/* Lobby Fullscreen Toggle (visible on title lobby screen) */}
      {hud.phase === 'title' && (
        <div className="fixed top-2.5 right-3 sm:top-4 sm:right-4 z-20 pointer-events-auto">
          <NavigationBar
            variant={isFullscreen ? 'capsule_glow' : 'capsule_wide'}
            selected={isFullscreen}
            tone="arcane"
            barHeight={38}
            tabIndex={-1}
            data-testid="lobby-fullscreen-button"
            aria-label={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
            aria-pressed={isFullscreen}
            title={isFullscreen ? 'Thoát toàn màn hình (Esc)' : 'Mở toàn màn hình'}
            leftSlot={
              isFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5 text-[#7dd3fc] shrink-0" aria-hidden="true" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5 text-[#7dd3fc] shrink-0" aria-hidden="true" />
              )
            }
            onClick={(e) => {
              e.currentTarget.blur();
              handleToggleFullscreen();
            }}
            contentClassName="px-3.5"
            className="text-[11px] font-bold text-[#e6f7ff] whitespace-nowrap touch-manipulation"
          >
            {isFullscreen ? 'Thoát Toàn Màn Hình' : 'Toàn Màn Hình'}
          </NavigationBar>
        </div>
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

      {/* Camera Presets + Graphics Settings Trigger on Title Screen (moved into HUD/Modal during gameplay to keep combat cluster clear) */}
      {worldReady && hud.phase === 'title' && (
        <nav
          aria-label="Điều hướng camera và cài đặt"
          className="fixed bottom-2 right-2 sm:bottom-3 sm:right-3 z-20 flex items-center justify-end gap-1 pointer-events-auto"
        >
          <div className="hidden lg:flex items-center gap-1">
            {(['hd2d', 'close', 'iso'] as const).map((presetId) => {
              const isSelected = cameraPreset === presetId;
              const shortLabel =
                presetId === 'hd2d' ? 'HD-2D' : CAMERA_PRESETS[presetId].label;
              return (
                <NavigationBar
                  key={presetId}
                  variant={isSelected ? 'capsule_glow' : 'capsule_sm'}
                  selected={isSelected}
                  tone="gold"
                  barHeight={28}
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setCameraPreset(presetId);
                  }}
                  contentClassName="px-2.5"
                  className={`text-[10px] font-bold whitespace-nowrap ${
                    isSelected ? 'text-[#fff7d6]' : 'text-[#cbd8e6]'
                  }`}
                >
                  {shortLabel}
                </NavigationBar>
              );
            })}

            <NavigationBar
              variant={graphicsSettings.unlockYAxis ? 'capsule_glow' : 'capsule_ornate'}
              selected={graphicsSettings.unlockYAxis}
              tone="gold"
              barHeight={28}
              tabIndex={-1}
              data-testid="quick-toggle-unlock-y"
              title="Mở khóa trục Y camera: Kéo chuột giữa, Alt+Chuột trái hoặc phím [ ] để xoay camera"
              onClick={(e) => {
                e.currentTarget.blur();
                setGraphicsSettings((prev) => ({
                  ...prev,
                  unlockYAxis: !prev.unlockYAxis,
                }));
              }}
              contentClassName="px-2.5"
              className={`text-[10px] font-bold whitespace-nowrap ${
                graphicsSettings.unlockYAxis ? 'text-[#ffd166]' : 'text-[#b7c8da]'
              }`}
            >
              Cam Y: {graphicsSettings.unlockYAxis ? 'Mở' : 'Khóa'}
            </NavigationBar>
          </div>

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
            className="text-[10px] font-bold text-[#e6f7ff] tabular-nums whitespace-nowrap"
          >
            Cài Đặt · {graphicsSettings.renderDistanceMeters}m
          </NavigationBar>
        </nav>
      )}

      {hud.phase === 'title' && (
        <TitleOverlay
          selectedHero={selectedHero}
          selectedSkin={selectedSkin}
          selectedMode={selectedMode}
          selectedBotHero={selectedBotHero}
          keyBindings={keyBindings}
          onSelectHero={handleSelectHero}
          onSelectMode={handleSelectMode}
          onSelectBotHero={handleSelectBotHero}
          onStart={() => {
            engineRef.current?.startNewGame(selectedHero, selectedSkin, selectedMode, selectedBotHero);
            renderer3dRef.current?.requestImmediateSync();
          }}
        />
      )}

      {hud.phase !== 'title' && (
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
        visible={mobaDebugOpen && hud.phase !== 'title'}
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

      <StateModals
        hud={hud}
        onResume={() => engineRef.current?.togglePause()}
        onRestart={() =>
          engineRef.current?.startNewGame(selectedHero, selectedSkin, selectedMode, selectedBotHero)
        }
        onReturnTitle={() => engineRef.current?.returnToTitle()}
      />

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

      <WorldLoadOverlay
        progress={loadProgress}
        ready={worldReady}
        error={world3dError}
        onRetry={() => setLoadAttempt((prev) => prev + 1)}
      />
    </main>
  );
}
