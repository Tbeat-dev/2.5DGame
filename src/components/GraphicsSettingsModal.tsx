import { useEffect, useState } from 'react';
import {
  DEFAULT_KEY_BINDINGS,
  formatKeyCodeLabel,
  KEYBIND_ACTION_LIST,
  type KeyAction,
  type KeyBindings,
  rebindKeyAction,
} from '../game/keybindings';
import {
  CAMERA_PRESETS,
  type CameraPresetId,
  GRAPHICS_PRESETS,
  type GraphicsQualityPreset,
  type GraphicsSettings,
  MAX_CAMERA_Y_ANGLE_DEG,
  MAX_CAMERA_Y_YAW_DEG,
  MAX_RENDER_DISTANCE_M,
  MIN_CAMERA_Y_ANGLE_DEG,
  MIN_CAMERA_Y_YAW_DEG,
  MIN_RENDER_DISTANCE_M,
  type ShadowQuality,
} from '../render3d/WorldRenderer';
import { AtlasDivider, NavigationBar } from './NavigationBar';

interface GraphicsSettingsModalProps {
  open: boolean;
  settings: GraphicsSettings;
  keyBindings: KeyBindings;
  cameraPreset?: CameraPresetId;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onChangeCameraPreset?: (preset: CameraPresetId) => void;
  onChange: (next: GraphicsSettings) => void;
  onChangeKeyBindings: (next: KeyBindings) => void;
  onClose: () => void;
}

type SettingsTab = 'graphics' | 'controls';

const MODIFIER_ONLY_CODES = new Set([
  'ShiftLeft',
  'ShiftRight',
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  'MetaLeft',
  'MetaRight',
]);

const WASD_PRESET_BINDINGS: KeyBindings = {
  moveUp: 'KeyW',
  moveDown: 'KeyS',
  moveLeft: 'KeyA',
  moveRight: 'KeyD',
  basicAttack: 'Space',
  skillQ: 'KeyQ',
  skillE: 'KeyE',
  skillR: 'KeyR',
  spellHeal: 'KeyC',
  spellFlash: 'KeyF',
  openChest: 'KeyG',
};

const PRESET_OPTIONS: { id: GraphicsQualityPreset; label: string; meta: string }[] = [
  { id: 'low', label: 'Thấp', meta: '15m' },
  { id: 'medium', label: 'Trung Bình', meta: '35m' },
  { id: 'high', label: 'Cao', meta: '70m' },
];

const DISTANCE_QUICK_STEPS = [15, 35, 70, 120] as const;
const Y_ANGLE_QUICK_STEPS = [-10, 0, 10, 20] as const;
const Y_YAW_QUICK_STEPS = [-90, -45, 0, 45, 90] as const;

const SHADOW_OPTIONS: { id: ShadowQuality; label: string }[] = [
  { id: 'off', label: 'Tắt' },
  { id: 'low', label: 'Thấp' },
  { id: 'high', label: 'Cao' },
];

const RESOLUTION_OPTIONS: { value: number; label: string }[] = [
  { value: 0.75, label: '75%' },
  { value: 0.85, label: '85%' },
  { value: 1.0, label: '100%' },
];

export function GraphicsSettingsModal({
  open,
  settings,
  keyBindings,
  cameraPreset,
  isFullscreen = false,
  onToggleFullscreen,
  onChangeCameraPreset,
  onChange,
  onChangeKeyBindings,
  onClose,
}: GraphicsSettingsModalProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>('graphics');
  const [capturingAction, setCapturingAction] = useState<KeyAction | null>(null);

  useEffect(() => {
    if (!open) {
      setCapturingAction(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (capturingAction) {
        e.preventDefault();
        e.stopPropagation();
        if (e.code === 'Escape' || e.key === 'Escape') {
          setCapturingAction(null);
          return;
        }
        if (MODIFIER_ONLY_CODES.has(e.code)) {
          return;
        }
        onChangeKeyBindings(rebindKeyAction(keyBindings, capturingAction, e.code));
        setCapturingAction(null);
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [open, capturingAction, keyBindings, onChangeKeyBindings, onClose]);

  if (!open) {
    return null;
  }

  const applyPreset = (presetId: GraphicsQualityPreset) => {
    onChange({
      ...GRAPHICS_PRESETS[presetId],
      unlockYAxis: settings.unlockYAxis,
      cameraYOffsetDeg: settings.cameraYOffsetDeg,
      cameraYYawDeg: settings.cameraYYawDeg,
    });
  };

  const updatePartial = (patch: Partial<GraphicsSettings>) => {
    const nextDist = Math.max(
      MIN_RENDER_DISTANCE_M,
      Math.min(MAX_RENDER_DISTANCE_M, patch.renderDistanceMeters ?? settings.renderDistanceMeters)
    );
    const nextYDeg = Math.max(
      MIN_CAMERA_Y_ANGLE_DEG,
      Math.min(MAX_CAMERA_Y_ANGLE_DEG, patch.cameraYOffsetDeg ?? settings.cameraYOffsetDeg)
    );
    const nextYawDeg = Math.max(
      MIN_CAMERA_Y_YAW_DEG,
      Math.min(MAX_CAMERA_Y_YAW_DEG, patch.cameraYYawDeg ?? settings.cameraYYawDeg)
    );
    onChange({
      ...settings,
      ...patch,
      renderDistanceMeters: nextDist,
      cameraYOffsetDeg: nextYDeg,
      cameraYYawDeg: nextYawDeg,
    });
  };

  const summonerActions = KEYBIND_ACTION_LIST.filter((a) => a.group === 'summoner');
  const combatActions = KEYBIND_ACTION_LIST.filter((a) => a.group === 'combat');
  const moveActions = KEYBIND_ACTION_LIST.filter((a) => a.group === 'move');

  const renderKeyRow = (item: (typeof KEYBIND_ACTION_LIST)[number]) => {
    const isCapturing = capturingAction === item.action;
    const keyLabel = formatKeyCodeLabel(keyBindings[item.action]);
    return (
      <div
        key={item.action}
        className="flex items-center justify-between gap-3 px-2.5 py-2 rounded-md border border-white/10 bg-[#0a1019]"
      >
        <div className="min-w-0">
          <div className="text-xs font-semibold text-[#e6eff8] truncate">{item.label}</div>
          <div className="text-[10px] text-[#7f97af] truncate">{item.hint}</div>
        </div>
        <button
          type="button"
          tabIndex={-1}
          data-testid={`rebind-${item.action}`}
          onClick={(e) => {
            e.currentTarget.blur();
            setCapturingAction(isCapturing ? null : item.action);
          }}
          className={`shrink-0 min-w-[78px] px-2.5 py-1.5 rounded border text-xs font-extrabold tracking-wide transition-colors cursor-pointer ${
            isCapturing
              ? 'bg-[#2a2210] border-[#ffd166] text-[#ffd166] animate-pulse'
              : 'bg-[#122030] border-[#3bf0e4]/40 text-[#e6fcf9] hover:border-[#3bf0e4]'
          }`}
        >
          {isCapturing ? 'Nhấn phím...' : keyLabel}
        </button>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(6, 10, 16, 0.72)' }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="graphics-modal-title"
        data-testid="graphics-settings-modal"
        className="w-full max-w-lg max-h-[90dvh] overflow-y-auto touch-pan-y overscroll-y-contain mobile-scroll-y rounded-lg border border-white/15 bg-[#0f1724] p-5 md:p-6 shadow-[0_24px_60px_rgba(0,0,0,0.75)]"
      >
        <div className="flex items-start justify-between gap-4 pb-3 border-b border-white/10">
          <div>
            <h2
              id="graphics-modal-title"
              className="font-display-serif text-xl font-bold tracking-wide text-[#f2f6fc]"
            >
              Cài Đặt Game
            </h2>
            <p className="text-xs text-[#8ea6be] mt-0.5">
              Tùy chỉnh đồ họa 3D và phím điều khiển theo thói quen
            </p>
          </div>
          <NavigationBar
            variant="capsule_sm"
            tone="silver"
            barHeight={34}
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onClose();
            }}
            contentClassName="px-4"
            className="text-xs font-semibold text-[#cbd8e6]"
          >
            Đóng
          </NavigationBar>
        </div>

        <AtlasDivider variant="divider_lotus" height={16} className="mt-2" />

        {/* Settings Tab Switcher */}
        <div className="mt-2.5 grid grid-cols-2 gap-2.5">
          <NavigationBar
            variant={activeTab === 'graphics' ? 'capsule_glow' : 'capsule_wide'}
            selected={activeTab === 'graphics'}
            emblem="icon_compass"
            tone="arcane"
            barHeight={40}
            tabIndex={-1}
            data-testid="settings-tab-graphics"
            onClick={(e) => {
              e.currentTarget.blur();
              setCapturingAction(null);
              setActiveTab('graphics');
            }}
            className="w-full text-xs font-bold text-[#f2f8fc]"
          >
            Đồ Họa 3D
          </NavigationBar>
          <NavigationBar
            variant={activeTab === 'controls' ? 'capsule_glow' : 'capsule_wide'}
            selected={activeTab === 'controls'}
            emblem="icon_lightning"
            tone="arcane"
            barHeight={40}
            tabIndex={-1}
            data-testid="settings-tab-controls"
            onClick={(e) => {
              e.currentTarget.blur();
              setActiveTab('controls');
            }}
            className="w-full text-xs font-bold text-[#f2f8fc]"
          >
            Điều Khiển & Phím Tắt
          </NavigationBar>
        </div>

        {activeTab === 'controls' ? (
          <div className="mt-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
              <div className="text-[11px] text-[#9ab1c8]">
                Bấm vào ô phím rồi nhấn phím mới để đổi (tự hoán đổi nếu trùng).
              </div>
              <div className="flex items-center gap-1.5">
                <NavigationBar
                  variant="capsule_sm"
                  tone="gold"
                  barHeight={32}
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setCapturingAction(null);
                    onChangeKeyBindings({ ...WASD_PRESET_BINDINGS });
                  }}
                  contentClassName="px-3.5"
                  className="text-[11px] font-semibold text-[#ffd166]"
                >
                  Mẫu WASD (1/2)
                </NavigationBar>
                <NavigationBar
                  variant="capsule_sm"
                  tone="arcane"
                  barHeight={32}
                  tabIndex={-1}
                  data-testid="reset-keybindings"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setCapturingAction(null);
                    onChangeKeyBindings({ ...DEFAULT_KEY_BINDINGS });
                  }}
                  contentClassName="px-3.5"
                  className="text-[11px] font-semibold text-[#9dece5]"
                >
                  Mặc Định (1/F)
                </NavigationBar>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#6ee7b7]">
                Phép Bổ Trợ
              </div>
              {summonerActions.map(renderKeyRow)}
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#8ba4bd]">
                Kỹ Năng & Tương Tác
              </div>
              {combatActions.map(renderKeyRow)}
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#8ba4bd]">
                Di Chuyển
              </div>
              {moveActions.map(renderKeyRow)}
            </div>
          </div>
        ) : (
        <div className="mt-4 space-y-5">
          {onToggleFullscreen && (
            <div className="flex items-center justify-between gap-3 rounded-md border border-white/10 bg-[#0b121c] px-3 py-2.5">
              <div>
                <div className="text-xs font-bold text-[#e6f7ff]">Chế Độ Toàn Màn Hình</div>
                <div className="text-[11px] text-[#8ea6be]">
                  Ẩn thanh địa chỉ trình duyệt khi hỗ trợ
                </div>
              </div>
              <NavigationBar
                variant={isFullscreen ? 'capsule_glow' : 'capsule_wide'}
                selected={isFullscreen}
                tone="arcane"
                barHeight={38}
                tabIndex={-1}
                data-testid="settings-fullscreen-button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleFullscreen();
                }}
                contentClassName="px-3.5"
                className="shrink-0 text-[11px] font-bold text-[#e6f7ff] whitespace-nowrap touch-manipulation"
              >
                {isFullscreen ? 'Thoát Toàn Màn Hình' : 'Toàn Màn Hình'}
              </NavigationBar>
            </div>
          )}
          {cameraPreset && onChangeCameraPreset && (
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#8ba4bd] mb-2">
                Góc Camera
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(['hd2d', 'close', 'iso'] as const).map((presetId) => {
                  const active = cameraPreset === presetId;
                  const shortLabel = presetId === 'hd2d' ? 'HD-2D' : CAMERA_PRESETS[presetId].label;
                  return (
                    <NavigationBar
                      key={presetId}
                      variant={active ? 'capsule_glow' : 'capsule_sm'}
                      selected={active}
                      tone="gold"
                      barHeight={38}
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onChangeCameraPreset(presetId);
                      }}
                      className={`w-full text-xs font-bold ${
                        active ? 'text-[#fff7d6]' : 'text-[#cbd8e6]'
                      }`}
                    >
                      {shortLabel}
                    </NavigationBar>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quality Presets */}
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#8ba4bd] mb-2">
              Mức Đồ Họa Nhanh
            </div>
            <div className="grid grid-cols-3 gap-2">
              {PRESET_OPTIONS.map((opt) => {
                const isMatched =
                  settings.preset === opt.id &&
                  settings.renderDistanceMeters === GRAPHICS_PRESETS[opt.id].renderDistanceMeters &&
                  settings.shadows === GRAPHICS_PRESETS[opt.id].shadows &&
                  Math.abs(settings.resolutionScale - GRAPHICS_PRESETS[opt.id].resolutionScale) < 0.02 &&
                  settings.brazierLights === GRAPHICS_PRESETS[opt.id].brazierLights;
                return (
                  <NavigationBar
                    key={opt.id}
                    variant={isMatched ? 'capsule_glow' : 'capsule_sm'}
                    selected={isMatched}
                    tone="arcane"
                    barHeight={46}
                    tabIndex={-1}
                    data-testid={`gfx-preset-${opt.id}`}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      applyPreset(opt.id);
                    }}
                    className="w-full text-center text-[#f2f8fc]"
                  >
                    <div className="flex flex-col items-center leading-tight">
                      <span className="text-xs font-bold">{opt.label}</span>
                      <span className="text-[10px] text-[#9cc2dc] tabular-nums">{opt.meta}</span>
                    </div>
                  </NavigationBar>
                );
              })}
            </div>
          </div>

          {/* Render Distance (Minimum 15m) */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="render-distance-slider"
                className="text-[11px] font-bold uppercase tracking-wider text-[#8ba4bd]"
              >
                Tầm Nhìn Render
              </label>
              <span
                data-testid="render-distance-value"
                className="text-sm font-bold text-[#3bf0e4] tabular-nums"
              >
                {settings.renderDistanceMeters}m
              </span>
            </div>
            <input
              id="render-distance-slider"
              data-testid="render-distance-slider"
              type="range"
              min={MIN_RENDER_DISTANCE_M}
              max={MAX_RENDER_DISTANCE_M}
              step={5}
              value={settings.renderDistanceMeters}
              onChange={(e) =>
                updatePartial({ renderDistanceMeters: Number(e.target.value) })
              }
              className="w-full accent-[#3bf0e4] cursor-pointer"
            />
            <div className="flex items-center justify-between text-[10px] text-[#7e96ae] mt-1">
              <span>Tối thiểu {MIN_RENDER_DISTANCE_M}m</span>
              <div className="flex items-center gap-1">
                {DISTANCE_QUICK_STEPS.map((dist) => (
                  <button
                    key={dist}
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      updatePartial({ renderDistanceMeters: dist });
                    }}
                    className={`px-1.5 py-0.5 rounded tabular-nums transition-colors cursor-pointer ${
                      settings.renderDistanceMeters === dist
                        ? 'bg-[#3bf0e4] text-[#07111a] font-bold'
                        : 'bg-[#0a1019] text-[#9eb4ca] hover:bg-white/10'
                    }`}
                  >
                    {dist}m
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Shadows */}
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#8ba4bd] mb-2">
              Đổ Bóng Mặt Trời
            </div>
            <div className="grid grid-cols-3 gap-2">
              {SHADOW_OPTIONS.map((opt) => (
                <NavigationBar
                  key={opt.id}
                  variant={settings.shadows === opt.id ? 'capsule_glow' : 'capsule_sm'}
                  selected={settings.shadows === opt.id}
                  tone="gold"
                  barHeight={36}
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    updatePartial({ shadows: opt.id });
                  }}
                  className={`w-full text-xs font-semibold ${
                    settings.shadows === opt.id ? 'text-[#ffd166]' : 'text-[#b7c9dc]'
                  }`}
                >
                  {opt.label}
                </NavigationBar>
              ))}
            </div>
          </div>

          {/* Resolution Scale */}
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#8ba4bd] mb-2">
              Độ Nét Phân Giải
            </div>
            <div className="grid grid-cols-3 gap-2">
              {RESOLUTION_OPTIONS.map((opt) => {
                const active = Math.abs(settings.resolutionScale - opt.value) < 0.02;
                return (
                  <NavigationBar
                    key={opt.value}
                    variant={active ? 'capsule_glow' : 'capsule_sm'}
                    selected={active}
                    tone="arcane"
                    barHeight={36}
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      updatePartial({ resolutionScale: opt.value });
                    }}
                    className={`w-full text-xs font-semibold tabular-nums ${
                      active ? 'text-[#a6fff8]' : 'text-[#b7c9dc]'
                    }`}
                  >
                    {opt.label}
                  </NavigationBar>
                );
              })}
            </div>
          </div>

          {/* Brazier Lights */}
          <div className="flex items-center justify-between pt-1">
            <div>
              <div className="text-xs font-semibold text-[#e2ecf6]">
                Viền Sáng Lưới 3D & Phản Chiếu
              </div>
              <div className="text-[11px] text-[#7f97af]">
                Bật vòng tâm đấu trường và phản chiếu bề mặt
              </div>
            </div>
            <NavigationBar
              variant={settings.brazierLights ? 'capsule_glow' : 'capsule_sm'}
              selected={settings.brazierLights}
              tone="arcane"
              barHeight={34}
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                updatePartial({ brazierLights: !settings.brazierLights });
              }}
              className={`min-w-[104px] text-xs font-bold ${
                settings.brazierLights ? 'text-[#a6fff8]' : 'text-[#9db3c9]'
              }`}
            >
              {settings.brazierLights ? 'Đang Bật' : 'Đang Tắt'}
            </NavigationBar>
          </div>

          {/* Unlock Camera Y-Axis */}
          <div className="pt-3 border-t border-white/10 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-[#e2ecf6]">
                  Mở Khóa Trục Y Camera
                </div>
                <div className="text-[11px] text-[#7f97af]">
                  Kéo chuột giữa, Alt+Chuột trái hoặc phím [ ] để xoay trục Y camera
                </div>
              </div>
              <NavigationBar
                variant={settings.unlockYAxis ? 'capsule_glow' : 'capsule_sm'}
                selected={settings.unlockYAxis}
                tone="gold"
                barHeight={34}
                tabIndex={-1}
                data-testid="toggle-unlock-y-axis"
                onClick={(e) => {
                  e.currentTarget.blur();
                  updatePartial({ unlockYAxis: !settings.unlockYAxis });
                }}
                className={`shrink-0 min-w-[108px] text-xs font-bold ${
                  settings.unlockYAxis ? 'text-[#ffd166]' : 'text-[#9db3c9]'
                }`}
              >
                {settings.unlockYAxis ? 'Đang Mở' : 'Đang Khóa'}
              </NavigationBar>
            </div>

            {settings.unlockYAxis && (
              <div className="space-y-3">
                {/* Camera Y-axis Rotation (Yaw) */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="camera-y-yaw-slider"
                      className="text-[11px] font-bold uppercase tracking-wider text-[#8ba4bd]"
                    >
                      Xoay Trục Y Camera
                    </label>
                    <span
                      data-testid="camera-y-yaw-value"
                      className="text-sm font-bold text-[#ffd166] tabular-nums"
                    >
                      {settings.cameraYYawDeg > 0
                        ? `+${settings.cameraYYawDeg}°`
                        : `${settings.cameraYYawDeg}°`}
                    </span>
                  </div>
                  <input
                    id="camera-y-yaw-slider"
                    data-testid="camera-y-yaw-slider"
                    type="range"
                    min={MIN_CAMERA_Y_YAW_DEG}
                    max={MAX_CAMERA_Y_YAW_DEG}
                    step={5}
                    value={settings.cameraYYawDeg}
                    onChange={(e) =>
                      updatePartial({ cameraYYawDeg: Number(e.target.value) })
                    }
                    className="w-full accent-[#ffd166] cursor-pointer"
                  />
                  <div className="flex items-center justify-between text-[10px] text-[#7e96ae] mt-1">
                    <span>Phím [ / ] hoặc Alt+Cuộn</span>
                    <div className="flex items-center gap-1">
                      {Y_YAW_QUICK_STEPS.map((deg) => (
                        <button
                          key={deg}
                          type="button"
                          tabIndex={-1}
                          onClick={(e) => {
                            e.currentTarget.blur();
                            updatePartial({ cameraYYawDeg: deg });
                          }}
                          className={`px-1.5 py-0.5 rounded tabular-nums transition-colors cursor-pointer ${
                            settings.cameraYYawDeg === deg
                              ? 'bg-[#ffd166] text-[#07111a] font-bold'
                              : 'bg-[#0a1019] text-[#9eb4ca] hover:bg-white/10'
                          }`}
                        >
                          {deg > 0 ? `+${deg}°` : `${deg}°`}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Camera Y Elevation (Pitch) */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="camera-y-angle-slider"
                      className="text-[11px] font-bold uppercase tracking-wider text-[#8ba4bd]"
                    >
                      Độ Cao / Góc Nâng Camera
                    </label>
                    <span
                      data-testid="camera-y-angle-value"
                      className="text-sm font-bold text-[#3bf0e4] tabular-nums"
                    >
                      {settings.cameraYOffsetDeg > 0
                        ? `+${settings.cameraYOffsetDeg}°`
                        : `${settings.cameraYOffsetDeg}°`}
                    </span>
                  </div>
                  <input
                    id="camera-y-angle-slider"
                    data-testid="camera-y-angle-slider"
                    type="range"
                    min={MIN_CAMERA_Y_ANGLE_DEG}
                    max={MAX_CAMERA_Y_ANGLE_DEG}
                    step={1}
                    value={settings.cameraYOffsetDeg}
                    onChange={(e) =>
                      updatePartial({ cameraYOffsetDeg: Number(e.target.value) })
                    }
                    className="w-full accent-[#3bf0e4] cursor-pointer"
                  />
                  <div className="flex items-center justify-between text-[10px] text-[#7e96ae] mt-1">
                    <span>Shift + Cuộn</span>
                    <div className="flex items-center gap-1">
                      {Y_ANGLE_QUICK_STEPS.map((deg) => (
                        <button
                          key={deg}
                          type="button"
                          tabIndex={-1}
                          onClick={(e) => {
                            e.currentTarget.blur();
                            updatePartial({ cameraYOffsetDeg: deg });
                          }}
                          className={`px-1.5 py-0.5 rounded tabular-nums transition-colors cursor-pointer ${
                            settings.cameraYOffsetDeg === deg
                              ? 'bg-[#3bf0e4] text-[#07111a] font-bold'
                              : 'bg-[#0a1019] text-[#9eb4ca] hover:bg-white/10'
                          }`}
                        >
                          {deg > 0 ? `+${deg}°` : `${deg}°`}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
        )}

        <div className="mt-6 pt-3 border-t border-white/10 flex justify-end">
          <NavigationBar
            variant="capsule_glow"
            selected
            tone="arcane"
            barHeight={40}
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onClose();
            }}
            contentClassName="px-7"
            className="min-w-[132px] text-xs font-bold text-[#f4fbff]"
          >
            Xong
          </NavigationBar>
        </div>
      </div>
    </div>
  );
}
