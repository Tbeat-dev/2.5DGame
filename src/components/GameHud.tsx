import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import { resolveHeroBasicAttackStats } from '../game/basicAttack';
import type { MinimapState } from '../game/engine';
import { formatKeyCodeLabel, type KeyBindings } from '../game/keybindings';
import { getRpgEffectiveSkillCost } from '../game/rules';
import { SMART_CAST_THRESHOLD_MS, type SkillSlot } from '../game/skillTargeting';
import type { HeroId, HUDState } from '../game/types';
import { getHeroSpec } from '../catalog/tanks/registry';
import { ZORO_SKINS } from '../catalog/zoroCatalog';
import { GameMinimap } from './GameMinimap';
import { HeroPortrait } from './HeroPortrait';
import { NavigationBar } from './NavigationBar';
import { VirtualJoystick } from './VirtualJoystick';

const JOYSTICK_MAX_RADIUS_PX = 52;
const JOYSTICK_DRAG_MOVE_THRESHOLD_PX = 10;

const SQUAD_QUICK_SWITCH_HEROES: readonly HeroId[] = ['apocalypse', 'naruto', 'zoro', 'thor'];

interface SkillDragState {
  slot: SkillSlot;
  pointerId: number;
  startX: number;
  startY: number;
  dx: number;
  dy: number;
  startedAt: number;
  inCancel: boolean;
  moved: boolean;
}

interface GameHudProps {
  hud: HUDState;
  keyBindings: KeyBindings;
  hpFillRef: RefObject<HTMLDivElement | null>;
  hpGhostRef: RefObject<HTMLDivElement | null>;
  manaFillRef: RefObject<HTMLDivElement | null>;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onOpenSettings: () => void;
  onSkillAimStart: (slot: SkillSlot) => boolean;
  onSkillAimMove: (slot: SkillSlot, normX: number, normY: number, isCanceled: boolean) => void;
  onSkillAimRelease: (slot: SkillSlot, smartCast: boolean) => void;
  onSkillAimCancel: () => void;
  onBasicAttackHoldChange: (held: boolean) => void;
  onMoveJoystickChange: (x: number, y: number) => void;
  onTriggerHeal: () => void;
  onTriggerFlash: () => void;
  onSwitchHero: (heroId: HeroId) => void;
  getMinimapState: () => MinimapState;
}

const SKILL_ARC_LAYOUT: Record<SkillSlot, { stylePos: { left?: number; right?: number; bottom: number }; sizeClass: string; isUlt: boolean }> = {
  q: { stylePos: { left: 42, bottom: 16 }, sizeClass: 'w-14 h-14', isUlt: false },
  e: { stylePos: { left: 66, bottom: 92 }, sizeClass: 'w-14 h-14', isUlt: false },
  r: { stylePos: { right: 24, bottom: 132 }, sizeClass: 'w-16 h-16', isUlt: true },
};

export function GameHud({
  hud,
  keyBindings,
  hpFillRef,
  hpGhostRef,
  manaFillRef,
  onToggleMute,
  onTogglePause,
  onRestart,
  onOpenSettings,
  onSkillAimStart,
  onSkillAimMove,
  onSkillAimRelease,
  onSkillAimCancel,
  onBasicAttackHoldChange,
  onMoveJoystickChange,
  onTriggerHeal,
  onTriggerFlash,
  onSwitchHero,
  getMinimapState,
}: GameHudProps) {
  const [skillDrag, setSkillDrag] = useState<SkillDragState | null>(null);
  const [basicAttackHeld, setBasicAttackHeld] = useState(false);
  const [questExpanded, setQuestExpanded] = useState(true);
  const skillDragRef = useRef<SkillDragState | null>(null);
  const basicAttackPointerIdRef = useRef<number | null>(null);
  const cancelZoneRef = useRef<HTMLDivElement | null>(null);

  const onSkillAimCancelRef = useRef(onSkillAimCancel);
  onSkillAimCancelRef.current = onSkillAimCancel;
  const onBasicAttackHoldChangeRef = useRef(onBasicAttackHoldChange);
  onBasicAttackHoldChangeRef.current = onBasicAttackHoldChange;

  useEffect(() => {
    const cancelAllActiveInputs = () => {
      if (skillDragRef.current) {
        skillDragRef.current = null;
        setSkillDrag(null);
      }
      onSkillAimCancelRef.current();
      if (basicAttackPointerIdRef.current !== null) {
        basicAttackPointerIdRef.current = null;
        setBasicAttackHeld(false);
        onBasicAttackHoldChangeRef.current(false);
      }
    };
    const handleVisibility = () => {
      if (document.hidden) cancelAllActiveInputs();
    };
    window.addEventListener('blur', cancelAllActiveInputs);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('blur', cancelAllActiveInputs);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  useEffect(() => {
    if (hud.phase !== 'playing') {
      if (skillDragRef.current) {
        skillDragRef.current = null;
        setSkillDrag(null);
      }
      if (basicAttackPointerIdRef.current !== null) {
        basicAttackPointerIdRef.current = null;
        setBasicAttackHeld(false);
        onBasicAttackHoldChangeRef.current(false);
      }
    }
  }, [hud.phase]);

  const isPointInCancelZone = (clientX: number, clientY: number): boolean => {
    const el = cancelZoneRef.current;
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    const pad = 18;
    return (
      clientX >= rect.left - pad &&
      clientX <= rect.right + pad &&
      clientY >= rect.top - pad &&
      clientY <= rect.bottom + pad
    );
  };

  const handleSkillPointerDown = (
    slot: SkillSlot,
    e: ReactPointerEvent<HTMLButtonElement>
  ) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const started = onSkillAimStart(slot);
    if (!started) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic capture failures
    }
    const next: SkillDragState = {
      slot,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      dx: 0,
      dy: 0,
      startedAt: performance.now(),
      inCancel: false,
      moved: false,
    };
    skillDragRef.current = next;
    setSkillDrag(next);
  };

  const handleSkillPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = skillDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.preventDefault();
    const rawDx = e.clientX - drag.startX;
    const rawDy = e.clientY - drag.startY;
    const dist = Math.hypot(rawDx, rawDy);
    const clampedDist = Math.min(JOYSTICK_MAX_RADIUS_PX, dist);
    const ratio = dist > 0.001 ? clampedDist / dist : 0;
    const clampedDx = rawDx * ratio;
    const clampedDy = rawDy * ratio;
    const normX = clampedDx / JOYSTICK_MAX_RADIUS_PX;
    const normY = clampedDy / JOYSTICK_MAX_RADIUS_PX;
    const inCancel = isPointInCancelZone(e.clientX, e.clientY);
    const moved = drag.moved || dist >= JOYSTICK_DRAG_MOVE_THRESHOLD_PX;

    const next: SkillDragState = {
      ...drag,
      dx: clampedDx,
      dy: clampedDy,
      inCancel,
      moved,
    };
    skillDragRef.current = next;
    setSkillDrag(next);
    onSkillAimMove(drag.slot, normX, normY, inCancel);
  };

  const handleSkillPointerUp = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = skillDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.preventDefault();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore release errors
    }
    const inCancel = isPointInCancelZone(e.clientX, e.clientY) || drag.inCancel;
    const elapsedMs = performance.now() - drag.startedAt;
    const smartCast = elapsedMs < SMART_CAST_THRESHOLD_MS && !drag.moved;

    skillDragRef.current = null;
    setSkillDrag(null);
    if (inCancel) {
      onSkillAimCancel();
    } else {
      onSkillAimRelease(drag.slot, smartCast);
    }
  };

  const handleSkillPointerCancel = (e?: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = skillDragRef.current;
    if (!drag) return;
    if (e && drag.pointerId !== e.pointerId) return;
    skillDragRef.current = null;
    setSkillDrag(null);
    onSkillAimCancel();
  };

  const handleBasicPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic capture failures
    }
    basicAttackPointerIdRef.current = e.pointerId;
    setBasicAttackHeld(true);
    onBasicAttackHoldChange(true);
  };

  const handleBasicPointerRelease = (e?: ReactPointerEvent<HTMLButtonElement>) => {
    if (basicAttackPointerIdRef.current === null) return;
    if (e && basicAttackPointerIdRef.current !== e.pointerId) return;
    if (e) {
      e.preventDefault();
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore release failures
      }
    }
    basicAttackPointerIdRef.current = null;
    setBasicAttackHeld(false);
    onBasicAttackHoldChange(false);
  };

  const lowHp = hud.hp > 0 && hud.hp <= Math.round(hud.maxHp * 0.28);
  const mins = Math.floor(hud.elapsedSeconds / 60);
  const secs = hud.elapsedSeconds % 60;
  const timeLabel = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const spec = getHeroSpec(hud.heroId);
  const basicStats = resolveHeroBasicAttackStats(hud.heroId);
  const zoroSkin = hud.heroId === 'zoro' ? ZORO_SKINS[hud.zoroSkin] : null;
  const hpRatio = hud.maxHp > 0 ? Math.max(0, Math.min(1, hud.hp / hud.maxHp)) : 0;
  const manaRatio = hud.maxMana > 0 ? Math.max(0, Math.min(1, hud.mana / hud.maxMana)) : 0;
  const shieldRatio = hud.maxHp > 0 ? Math.min(1, hud.shield / hud.maxHp) : 0;
  const botSpec = hud.bot ? getHeroSpec(hud.bot.heroId) : null;
  const copiedKakashiSkill =
    hud.heroId === 'kakashi' && hud.kakashiBorrowedHeroId
      ? getHeroSpec(hud.kakashiBorrowedHeroId).skills.e
      : null;

  const rCost = getRpgEffectiveSkillCost(
    {
      heroId: hud.heroId,
      sasukeIndraReadyTimer: hud.sasukeIndraReady ? 1 : 0,
      sasukeCounterMarkTimer: hud.sasukeCounterReady ? 1 : 0,
      kakashiBorrowedHeroId: hud.kakashiBorrowedHeroId,
      kakashiKamuiActive: hud.kakashiKamuiActive,
    },
    'r'
  );
  const rReady = hud.rCd <= 0 && (hud.rMaxCharges <= 1 || hud.rCharges > 0) && hud.mana >= rCost;

  const healSweepDeg =
    hud.healCd > 0 && hud.healMaxCd > 0 ? Math.min(360, (hud.healCd / hud.healMaxCd) * 360) : 0;
  const flashSweepDeg =
    hud.flashCd > 0 && hud.flashMaxCd > 0 ? Math.min(360, (hud.flashCd / hud.flashMaxCd) * 360) : 0;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none overflow-hidden">
      {lowHp && (
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 110px rgba(248, 113, 113, 0.38)',
          }}
        />
      )}

      {/* TOP ROW: Minimap + Quest (Left) | Match Score & Timer (Center) | Controls + Cancel Zone (Right) */}
      <div className="absolute top-2 left-2 right-2 sm:top-3 sm:left-3 sm:right-3 z-20 flex items-start justify-between gap-1.5 sm:gap-2">
        {/* TOP-LEFT: Live Tactical Minimap + Collapsible Quest Panel */}
        <div className="flex flex-col gap-1 sm:gap-1.5 pointer-events-auto shrink-0" data-hud-control="true">
          <GameMinimap getMinimapState={getMinimapState} isPvp={hud.mode === 'pvp'} compact />

          <div
            data-testid="hud-quest-panel"
            className="w-28 sm:w-40 md:w-48 rounded bg-[#10131B]/78 backdrop-blur-md border border-[#DFE2ED]/20 overflow-hidden"
          >
            <button
              type="button"
              tabIndex={-1}
              aria-expanded={questExpanded}
              onClick={(e) => {
                e.currentTarget.blur();
                setQuestExpanded((prev) => !prev);
              }}
              className="w-full min-h-[30px] sm:min-h-[34px] px-2 py-1 flex items-center justify-between text-left hover:bg-[#1C2027]/70 cursor-pointer"
            >
              <span className="flex items-center gap-1.5 min-w-0">
                <svg
                  className="w-3 h-3 text-[#E6C875] shrink-0"
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  aria-hidden="true"
                >
                  <path d="M8 1.5l2 4.5 4.5 2-4.5 2-2 4.5-2-4.5L1.5 8 6 6l2-4.5z" />
                </svg>
                <span className="text-[11px] sm:text-xs font-semibold text-[#FFE5A0] truncate">
                  Nhiệm vụ
                </span>
              </span>
              <svg
                className={`w-3.5 h-3.5 text-[#CFC5B3] transition-transform duration-150 shrink-0 ${
                  questExpanded ? 'rotate-0' : 'rotate-180'
                }`}
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                aria-hidden="true"
              >
                <path d="M4 10l4-4 4 4" />
              </svg>
            </button>

            {questExpanded && (
              <div className="px-2 pb-1.5 pt-1 border-t border-[#DFE2ED]/10 flex flex-col gap-0.5 text-[10px] sm:text-[11px]">
                {hud.mode === 'pvp' && botSpec ? (
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[#DFE2ED] truncate">Hạ Bot {botSpec.name}</span>
                    <span className="font-mono text-[#F87171] tabular-nums shrink-0" data-testid="hud-enemies">
                      {hud.enemiesRemaining}/1
                    </span>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[#DFE2ED] truncate">Đợt {hud.wave}/{hud.maxWaves} · Quái</span>
                      <span className="font-mono text-[#E6C875] tabular-nums shrink-0" data-testid="hud-enemies">
                        {hud.enemiesRemaining}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[#CFC5B3] truncate">Mở rương cổ khí</span>
                      <span className="font-mono text-[#34D399] tabular-nums shrink-0">
                        {hud.chestsOpened}/{hud.totalChests}
                      </span>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* TOP-CENTER: Match Score & Live Timer */}
        <div
          data-hud-control="true"
          data-testid="hud-match-bar"
          className="pointer-events-auto flex items-center gap-2 sm:gap-3.5 px-2.5 sm:px-4 py-1 sm:py-1.5 rounded-full bg-[#10131B]/78 backdrop-blur-md border border-[#DFE2ED]/25 shrink-0"
        >
          <span
            title="Số mạng hạ gục"
            className="text-sm sm:text-lg font-bold text-[#38BDF8] tabular-nums leading-none"
          >
            {hud.kills}
          </span>
          <div className="px-1.5 sm:px-2.5 border-x border-[#DFE2ED]/15 flex items-center">
            <span
              data-testid="hud-match-timer"
              className="font-mono text-[11px] sm:text-sm font-semibold text-[#FFE5A0] tabular-nums leading-none"
            >
              {timeLabel}
            </span>
          </div>
          <span
            title={hud.mode === 'pvp' ? 'Mục tiêu đối thủ' : 'Quái còn lại'}
            className="text-sm sm:text-lg font-bold text-[#F87171] tabular-nums leading-none"
          >
            {hud.enemiesRemaining}
          </span>
        </div>

        {/* TOP-RIGHT: Utility Controls + Settings + Circular Skill Cancel Drop Zone */}
        <div className="flex flex-col items-end gap-1.5 pointer-events-auto shrink-0" data-hud-control="true">
          <div className="flex items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              tabIndex={-1}
              aria-label={hud.muted ? 'Bật âm thanh (M)' : 'Tắt âm thanh (M)'}
              title={hud.muted ? 'Bật âm thanh (M)' : 'Tắt âm thanh (M)'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="w-8 h-8 sm:w-10 sm:h-10 md:w-11 md:h-11 rounded-full bg-[#10131B]/78 backdrop-blur-md border border-[#DFE2ED]/25 text-[#DFE2ED] flex items-center justify-center hover:border-[#E6C875] cursor-pointer"
            >
              {hud.muted ? (
                <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 sm:w-4 sm:h-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M11 5L6 9H2v6h4l5 4V5z" />
                  <line x1="23" y1="9" x2="17" y2="15" />
                  <line x1="17" y1="9" x2="23" y2="15" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 sm:w-4 sm:h-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M11 5L6 9H2v6h4l5 4V5z" />
                  <path d="M15.5 8.5a5 5 0 010 7" />
                </svg>
              )}
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Tạm dừng (Esc)"
              title="Tạm dừng (Esc)"
              onClick={(e) => {
                e.currentTarget.blur();
                onTogglePause();
              }}
              className="w-8 h-8 sm:w-10 sm:h-10 md:w-11 md:h-11 rounded-full bg-[#10131B]/78 backdrop-blur-md border border-[#DFE2ED]/25 text-[#DFE2ED] flex items-center justify-center hover:border-[#E6C875] cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 sm:w-4 sm:h-4" fill="currentColor">
                <rect x="6" y="5" width="4" height="14" rx="1" />
                <rect x="14" y="5" width="4" height="14" rx="1" />
              </svg>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Chơi lại"
              title="Chơi lại"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="w-8 h-8 sm:w-10 sm:h-10 md:w-11 md:h-11 rounded-full bg-[#10131B]/78 backdrop-blur-md border border-[#DFE2ED]/25 text-[#DFE2ED] flex items-center justify-center hover:border-[#E6C875] cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 sm:w-4 sm:h-4" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                <path d="M3 3v5h5" />
              </svg>
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="open-graphics-settings"
              aria-label="Cài đặt"
              title="Cài đặt đồ họa & phím"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenSettings();
              }}
              className="w-8 h-8 sm:w-10 sm:h-10 md:w-11 md:h-11 rounded-full bg-[#10131B]/78 backdrop-blur-md border border-[#DFE2ED]/25 text-[#DFE2ED] flex items-center justify-center hover:border-[#E6C875] cursor-pointer"
            >
              <svg
                className="w-4 h-4 sm:w-5 sm:h-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.84 1 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
            </button>
          </div>

          {/* Skill Cancel Drop Zone (visible while dragging any skill) */}
          {skillDrag && (
            <div
              ref={cancelZoneRef}
              data-testid="skill-cancel-zone"
              data-cancel-active={skillDrag.inCancel ? 'true' : 'false'}
              className={`pointer-events-none w-14 h-14 sm:w-16 sm:h-16 rounded-full backdrop-blur-md border-2 flex flex-col items-center justify-center text-[#DFE2ED] transition-transform duration-100 ${
                skillDrag.inCancel
                  ? 'bg-[#F87171]/90 border-white scale-110 shadow-[0_0_24px_rgba(248,113,113,0.9)]'
                  : 'bg-[#F87171]/25 border-[#F87171]'
              }`}
            >
              <svg
                className="w-4 h-4 text-white"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                aria-hidden="true"
              >
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
              <span className="text-[11px] font-bold leading-none mt-0.5">Hủy</span>
            </div>
          )}
        </div>
      </div>

      {/* MIDDLE-RIGHT: Live PvP Bot Status OR 1-4 Hero Quick-Switch Squad Strip (anchored cleanly in middle band) */}
      <div className="hud-squad-scale fixed right-2 sm:right-3 top-[38%] sm:top-[44%] -translate-y-1/2 z-15 pointer-events-none">
        {hud.mode === 'pvp' && hud.bot && botSpec ? (
          <aside
            aria-label="Đối thủ PvP"
            data-hud-control="true"
            className="pointer-events-auto flex flex-col gap-1 px-2.5 py-2 rounded-md bg-[#120e18]/85 backdrop-blur-md border border-[#F87171]/40 min-w-[152px] sm:min-w-[192px]"
          >
            <div className="flex items-center gap-2 pb-1 border-b border-white/10">
              <HeroPortrait
                heroId={hud.bot.heroId}
                zoroSkin={hud.bot.zoroSkin}
                className="w-7 h-7 rounded-full border border-[#F87171]/60 shrink-0"
              />
              <div className="min-w-0 leading-tight">
                <div className="text-[11px] font-bold text-[#ffe4e9] truncate">
                  BOT · {botSpec.name}
                </div>
                <div className="text-[10px] text-[#fda4af] tabular-nums" data-testid="hud-bot-hp">
                  {hud.bot.hp}/{hud.bot.maxHp} HP
                </div>
              </div>
              {hud.bot.stunned && (
                <span className="ml-auto px-1.5 py-0.5 rounded bg-amber-400/20 border border-amber-400/50 text-[9px] font-bold text-amber-200">
                  CHOÁNG
                </span>
              )}
            </div>
            <div className="relative h-1.5 bg-[#0A0E15] rounded-full overflow-hidden">
              <div
                className="absolute inset-y-0 left-0 bg-[#F87171]"
                style={{
                  width: `${Math.round((hud.bot.hp / Math.max(1, hud.bot.maxHp)) * 100)}%`,
                }}
              />
            </div>
            <div className="relative h-1 bg-[#0A0E15] rounded-full overflow-hidden">
              <div
                className="absolute inset-y-0 left-0 bg-[#38BDF8]"
                style={{
                  width: `${Math.round((hud.bot.mana / Math.max(1, hud.bot.maxMana)) * 100)}%`,
                }}
              />
            </div>
          </aside>
        ) : (
          <aside
            aria-label="Đội hình đổi tướng nhanh"
            data-hud-control="true"
            className="pointer-events-auto flex flex-col gap-1 sm:gap-1.5"
          >
            {SQUAD_QUICK_SWITCH_HEROES.map((heroId, idx) => {
              const memberSpec = getHeroSpec(heroId);
              const isCurrent = hud.heroId === heroId;
              const barColor =
                hpRatio <= 0.28 ? 'bg-[#F87171]' : isCurrent ? 'bg-[#34D399]' : 'bg-[#7BD0FF]/70';
              return (
                <button
                  key={heroId}
                  type="button"
                  tabIndex={-1}
                  data-testid={`squad-hero-${heroId}`}
                  title={`Phím ${idx + 1}: Đổi sang ${memberSpec.name}`}
                  aria-label={`Đổi tướng ${memberSpec.name} (Phím ${idx + 1})`}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSwitchHero(heroId);
                  }}
                  className={`flex flex-col items-center gap-0.5 p-1 rounded backdrop-blur-md border transition-transform cursor-pointer ${
                    isCurrent
                      ? 'bg-[#1C2027]/85 border-[#E6C875]/80 scale-105'
                      : 'bg-[#10131B]/65 border-[#DFE2ED]/18 hover:border-[#DFE2ED]/45'
                  }`}
                >
                  <div className="relative w-7 h-7 sm:w-9 sm:h-9 rounded-full overflow-hidden border border-[#DFE2ED]/35">
                    <HeroPortrait
                      heroId={heroId}
                      zoroSkin={heroId === 'zoro' ? hud.zoroSkin : undefined}
                      className="w-full h-full"
                    />
                    <span className="absolute top-0 left-0 px-1 rounded-br bg-[#0A0E15]/85 font-mono text-[8px] font-bold text-[#FFE5A0] leading-tight">
                      {idx + 1}
                    </span>
                    {isCurrent && rReady && (
                      <span
                        className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-[#E6C875] border border-[#10131B]"
                        title="Tuyệt chiêu sẵn sàng"
                      />
                    )}
                  </div>
                  <div className="w-7 sm:w-9 h-1 rounded-full bg-[#31353D] overflow-hidden">
                    <div
                      className={`h-full ${barColor}`}
                      style={{ width: isCurrent ? `${Math.round(hpRatio * 100)}%` : '100%' }}
                    />
                  </div>
                </button>
              );
            })}
          </aside>
        )}
      </div>

      {/* BOTTOM EPHEMERAL BANNERS & BUFF BADGES (floating cleanly above Health Hub) */}
      {(hud.bannerText ||
        hud.nearbyChestLabel ||
        hud.scatterShots > 0 ||
        hud.parryActive ||
        hud.reflectCharges > 0 ||
        hud.apocBurstReady ||
        hud.apocCastBurstCount > 0 ||
        hud.narutoCloneActive ||
        hud.narutoNineTailsActive ||
        hud.kakashiBorrowedHeroId !== null ||
        hud.kakashiEmpowerActive ||
        hud.kakashiStacks > 0 ||
        hud.kakashiKamuiActive ||
        hud.doraemonFlightActive ||
        hud.doraemonPortalActive ||
        hud.luffyChanneling ||
        hud.sasukeSusanooActive ||
        hud.sasukeIndraReady ||
        hud.sasukeCounterStanceActive ||
        hud.sasukeCounterReady ||
        hud.sasukeStealthActive ||
        hud.sasukeWards > 0 ||
        hud.silenceActive ||
        hud.rootActive ||
        hud.auraActive) && (
        <div className="pointer-events-none fixed left-1/2 -translate-x-1/2 bottom-[184px] sm:bottom-[86px] z-20 flex flex-col items-center gap-1 max-w-[92vw]">
          {hud.bannerText && (
            <NavigationBar
              as="div"
              variant="sylvan_leaf"
              selected
              tone="gold"
              barHeight={36}
              contentClassName="px-5 sm:px-7"
              className="min-w-[220px] text-[11px] sm:text-xs font-bold text-[#fff3c4] tracking-wide"
            >
              {hud.bannerText}
            </NavigationBar>
          )}
          {hud.nearbyChestLabel && (
            <NavigationBar
              as="div"
              variant="lotus_crest"
              selected
              tone="arcane"
              barHeight={34}
              contentClassName="px-5 sm:px-7"
              className="min-w-[200px] text-[11px] sm:text-xs font-bold text-[#d8fffa]"
            >
              {hud.nearbyChestLabel}
            </NavigationBar>
          )}

          <div className="flex flex-wrap items-center justify-center gap-1 text-[10px] font-bold">
            {hud.silenceActive && (
              <span className="px-2 py-0.5 rounded bg-fuchsia-950/90 border border-fuchsia-400/75 text-fuchsia-300">
                Câm Lặng
              </span>
            )}
            {hud.rootActive && (
              <span className="px-2 py-0.5 rounded bg-cyan-950/90 border border-cyan-400/75 text-cyan-300">
                Định Thân
              </span>
            )}
            {hud.scatterShots > 0 && (
              <span className="px-2 py-0.5 rounded bg-emerald-950/90 border border-emerald-400/60 text-emerald-300">
                Tán Xạ ×{hud.scatterShots}
              </span>
            )}
            {hud.narutoCloneActive && (
              <span
                data-testid="hud-naruto-clone-badge"
                className="px-2 py-0.5 rounded bg-orange-950/90 border border-orange-400/70 text-orange-300 tabular-nums"
              >
                Ảnh Phân Thân {hud.narutoCloneTimer.toFixed(1)}s
              </span>
            )}
            {hud.narutoNineTailsActive && (
              <span className="px-2 py-0.5 rounded bg-amber-950/90 border border-amber-400/75 text-amber-300">
                Cửu Vĩ Cuồng Nộ
              </span>
            )}
            {copiedKakashiSkill && (
              <span className="px-2 py-0.5 rounded bg-red-950/90 border border-red-400/70 text-red-300">
                Đã sao chép: {copiedKakashiSkill.shortName} ({formatKeyCodeLabel(keyBindings.skillQ)} · 0 MP)
              </span>
            )}
            {hud.kakashiEmpowerActive && (
              <span className="px-2 py-0.5 rounded bg-sky-950/90 border border-sky-400/70 text-sky-300">
                Lôi Độn Thuật
              </span>
            )}
            {hud.kakashiKamuiActive && (
              <span className="px-2 py-0.5 rounded bg-indigo-950/90 border border-indigo-400/70 text-indigo-300">
                Kamui ({formatKeyCodeLabel(keyBindings.skillR)} để hủy)
              </span>
            )}
            {hud.kakashiStacks > 0 && (
              <span className="px-2 py-0.5 rounded bg-cyan-950/90 border border-cyan-400/70 text-cyan-300">
                Ấn Ký ×{hud.kakashiStacks} (+{hud.kakashiStacks * 5}%)
              </span>
            )}
            {hud.parryActive && (
              <span className="px-2 py-0.5 rounded bg-amber-950/90 border border-amber-400/70 text-amber-300">
                Đỡ Đòn Tam Đao
              </span>
            )}
            {hud.reflectCharges > 0 && (
              <span className="px-2 py-0.5 rounded bg-yellow-950/90 border border-yellow-400/70 text-yellow-300">
                Phản Kiếm ×{hud.reflectCharges} ({formatKeyCodeLabel(keyBindings.skillR)} / Chuột Phải)
              </span>
            )}
            {(hud.apocBurstReady || hud.apocCastBurstCount > 0) && (
              <span className="px-2 py-0.5 rounded bg-orange-950/90 border border-orange-400/70 text-orange-300">
                Liên Xạ 3 Viên
              </span>
            )}
            {hud.doraemonFlightActive && (
              <span className="px-2 py-0.5 rounded bg-sky-950/90 border border-sky-400/70 text-sky-300">
                Chong Chóng Tre
              </span>
            )}
            {hud.doraemonPortalActive && (
              <span className="px-2 py-0.5 rounded bg-fuchsia-950/90 border border-fuchsia-400/70 text-fuchsia-300">
                Không Gian Thần Kỳ
              </span>
            )}
            {hud.luffyChanneling && (
              <span className="px-2 py-0.5 rounded bg-red-950/90 border border-red-400/75 text-red-200">
                Cao Su Liên Hoàn Đấm
              </span>
            )}
            {hud.sasukeSusanooActive && (
              <span className="px-2 py-0.5 rounded bg-purple-950/90 border border-purple-400/75 text-purple-200">
                Susanoo Huyết Nhãn
              </span>
            )}
            {hud.sasukeIndraReady && (
              <span className="px-2 py-0.5 rounded bg-indigo-950/90 border border-indigo-400/75 text-indigo-200">
                Mũi Tên Indra ({formatKeyCodeLabel(keyBindings.skillR)} · 0 MP)
              </span>
            )}
            {hud.sasukeCounterStanceActive && (
              <span className="px-2 py-0.5 rounded bg-slate-900/90 border border-indigo-400/75 text-indigo-200">
                Thuấn Thân (Miễn đòn)
              </span>
            )}
            {hud.sasukeCounterReady && (
              <span className="px-2 py-0.5 rounded bg-violet-950/90 border border-violet-400/75 text-violet-200">
                Phản Công ({formatKeyCodeLabel(keyBindings.skillE)} · 0 MP)
              </span>
            )}
            {hud.sasukeStealthActive && (
              <span className="px-2 py-0.5 rounded bg-purple-950/90 border border-fuchsia-400/70 text-fuchsia-200">
                Ẩn Thân
              </span>
            )}
            {hud.sasukeWards > 0 && (
              <span className="px-2 py-0.5 rounded bg-rose-950/90 border border-rose-400/70 text-rose-200">
                Sharingan ×{hud.sasukeWards}
              </span>
            )}
            {hud.auraActive &&
              !hud.narutoNineTailsActive &&
              !hud.kakashiEmpowerActive &&
              hud.kakashiBorrowedHeroId === null &&
              !hud.doraemonFlightActive &&
              !hud.doraemonPortalActive &&
              !hud.luffyChanneling &&
              !hud.sasukeSusanooActive &&
              !hud.sasukeCounterStanceActive && (
                <span className="px-2 py-0.5 rounded bg-teal-950/90 border border-teal-400/70 text-teal-200">
                  Hào Quang
                </span>
              )}
          </div>
        </div>
      )}

      {/* BOTTOM PERIMETER ANCHORS: Independent fixed corners so unscaled flex widths never push controls off narrow viewports */}
      {/* BOTTOM-LEFT: Virtual Movement Joystick returning vector (x, y) */}
      <div
        className="hud-joystick-scale fixed bottom-2 left-2 sm:bottom-3 sm:left-3 z-20 pointer-events-none"
        data-hud-control="true"
      >
        <VirtualJoystick
          disabled={hud.phase !== 'playing'}
          onChange={onMoveJoystickChange}
        />
      </div>

      {/* BOTTOM-CENTER: Resonant Health Hub (Resonance Emblem + Segmented MP & Pointed HP + Archetype) */}
      <div
        data-hud-control="true"
        data-testid="hud-health-hub"
        className="hud-health-scale fixed left-1/2 -translate-x-1/2 bottom-[154px] sm:bottom-3 z-20 pointer-events-auto flex items-center gap-2 sm:gap-2.5"
      >
          {/* Core Resonance Emblem */}
          <div className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-full border border-[#DFE2ED]/40 bg-[#10131B]/65 backdrop-blur-sm flex items-center justify-center shrink-0">
            <span className="absolute inset-1 rounded-full border border-[#E6C875]/55 pointer-events-none" />
            <HeroPortrait
              heroId={hud.heroId}
              zoroSkin={hud.zoroSkin}
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-full"
            />
          </div>

          {/* Segmented MP Gauge + Pointed Hexagonal HP Bar */}
          <div className="w-40 sm:w-44 md:w-56 lg:w-64 flex flex-col gap-1">
            {/* Segmented MP Gauge */}
            <div className="flex flex-col gap-0.5 px-1">
              <div className="flex items-center justify-between text-[10px] sm:text-[11px] font-semibold">
                <span className="text-[#CFC5B3]">MP</span>
                <span className="font-mono text-[#38BDF8] tabular-nums" data-testid="hud-mana">
                  {hud.mana}/{hud.maxMana}
                </span>
              </div>
              <div className="relative w-full h-2.5 border-b border-[#DFE2ED]/35 pb-0.5 bg-[#0A0E15]/80 overflow-hidden">
                <div
                  ref={manaFillRef}
                  className="absolute inset-y-0 left-0 right-0 bg-[#38BDF8] origin-left"
                  style={{ transform: `scaleX(${manaRatio})` }}
                />
                {/* Crisp segment dividers above scaled fill */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    backgroundImage:
                      'repeating-linear-gradient(90deg, transparent 0px, transparent 5px, rgba(16,19,27,0.92) 5px, rgba(16,19,27,0.92) 7px)',
                  }}
                />
              </div>
            </div>

            {/* Pointed Hexagonal HP Bar with Ghost Trail, Shield & Centered Tabular Value */}
            <div className="relative w-full h-5 flex items-center">
              <div
                className="absolute inset-0 bg-[#DFE2ED]/35"
                style={{
                  clipPath:
                    'polygon(9px 0%, calc(100% - 9px) 0%, 100% 50%, calc(100% - 9px) 100%, 9px 100%, 0% 50%)',
                }}
              />
              <div
                className="relative w-full h-4 mx-1 bg-[#31353D]/95 overflow-hidden flex items-center justify-center"
                style={{
                  clipPath:
                    'polygon(8px 0%, calc(100% - 8px) 0%, 100% 50%, calc(100% - 8px) 100%, 8px 100%, 0% 50%)',
                }}
              >
                <div
                  ref={hpGhostRef}
                  className="absolute inset-0 bg-[#F87171]/45 origin-left"
                  style={{ transform: `scaleX(${hpRatio})` }}
                />
                <div
                  ref={hpFillRef}
                  className={`absolute inset-0 origin-left transition-colors ${
                    lowHp ? 'bg-[#F87171]' : 'bg-[#DFE2ED]'
                  }`}
                  style={{ transform: `scaleX(${hpRatio})` }}
                />
                {shieldRatio > 0 && (
                  <div
                    className="absolute inset-y-0 right-0 bg-[#E6C875]/75"
                    style={{ width: `${Math.round(shieldRatio * 100)}%` }}
                  />
                )}
                <span
                  data-testid="hud-hp"
                  className={`relative z-10 font-mono text-xs sm:text-[13px] font-bold tabular-nums leading-none ${
                    lowHp ? 'text-white drop-shadow' : 'text-[#0A0E15]'
                  }`}
                >
                  {hud.hp}/{hud.maxHp}
                  {hud.shield > 0 ? ` (+${hud.shield})` : ''}
                </span>
              </div>
            </div>
          </div>

          {/* Archetype & Enhancement Label (never shows Lv.) */}
          <div className="shrink-0 flex flex-col justify-end self-end pb-0.5 leading-tight">
            <span className="text-[10px] font-semibold text-[#FFE5A0] truncate max-w-[70px]">
              {spec.name}
            </span>
            <span
              data-testid="hud-archetype"
              className="text-[11px] sm:text-xs font-bold text-[#DFE2ED] whitespace-nowrap"
            >
              {basicStats.label}
              {hud.swordLevel > 1 ? ` · +${hud.swordLevel - 1}` : ''}
            </span>
          </div>
      </div>

      {/* BOTTOM-RIGHT: Summoner Spells (Hồi Phục / Tốc Biến) + Concentric Arc Combat Cluster */}
      <div
        className="hud-combat-scale fixed bottom-2 right-2 sm:bottom-3 sm:right-3 z-20 pointer-events-none flex items-end gap-1.5 sm:gap-2"
        data-hud-control="true"
      >
          {/* Summoner Spells (stacked vertically on narrow <640px so nothing exceeds 390px) */}
          <div className="pointer-events-auto flex flex-col sm:flex-row items-center gap-2 pb-2">
            {/* Hồi Phục */}
            <button
              type="button"
              tabIndex={-1}
              data-testid="summoner-heal-slot"
              aria-label={`Hồi Phục (${formatKeyCodeLabel(keyBindings.spellHeal)})`}
              onClick={(e) => {
                e.currentTarget.blur();
                onTriggerHeal();
              }}
              style={{
                background:
                  hud.healCd > 0
                    ? 'rgba(16, 19, 27, 0.88)'
                    : 'radial-gradient(circle at 35% 28%, rgba(52,211,153,0.22), rgba(16,19,27,0.88) 72%)',
              }}
              className={`relative w-12 h-12 min-w-[48px] min-h-[48px] rounded-full backdrop-blur-md border text-[#34D399] flex items-center justify-center transition-transform duration-100 hover:scale-105 active:scale-95 cursor-pointer ${
                hud.healCd > 0 ? 'border-[#DFE2ED]/20 opacity-85' : 'border-[#34D399]/60'
              }`}
            >
              <span className="absolute inset-1 rounded-full border border-[#DFE2ED]/15 pointer-events-none" />
              <span className="absolute -top-0.5 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rotate-45 bg-[#34D399]/80 pointer-events-none" />
              <svg
                className="w-5 h-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M12 5v14M5 12h14" />
                <circle cx="12" cy="12" r="6" strokeOpacity="0.45" strokeWidth="1.25" />
              </svg>
              <span className="absolute -top-1.5 -right-1.5 px-1 py-0.5 rounded bg-[#31353D] border border-[#34D399]/50 font-mono text-[9px] font-bold text-[#FFE5A0] leading-none">
                {formatKeyCodeLabel(keyBindings.spellHeal)}
              </span>
              {hud.healCd > 0 && (
                <span
                  className="absolute inset-0 rounded-full flex items-center justify-center font-mono text-[11px] font-bold text-white tabular-nums"
                  style={{
                    background: `conic-gradient(rgba(10,14,21,0.88) ${healSweepDeg}deg, rgba(10,14,21,0.3) 0deg)`,
                  }}
                >
                  {hud.healCd >= 10 ? `${Math.ceil(hud.healCd)}` : hud.healCd.toFixed(1)}
                </span>
              )}
            </button>

            {/* Tốc Biến */}
            <button
              type="button"
              tabIndex={-1}
              data-testid="summoner-flash-slot"
              aria-label={`Tốc Biến (${formatKeyCodeLabel(keyBindings.spellFlash)})`}
              onClick={(e) => {
                e.currentTarget.blur();
                onTriggerFlash();
              }}
              style={{
                background:
                  hud.flashCd > 0
                    ? 'rgba(16, 19, 27, 0.88)'
                    : 'radial-gradient(circle at 35% 28%, rgba(230,200,117,0.22), rgba(16,19,27,0.88) 72%)',
              }}
              className={`relative w-12 h-12 min-w-[48px] min-h-[48px] rounded-full backdrop-blur-md border text-[#E6C875] flex items-center justify-center transition-transform duration-100 hover:scale-105 active:scale-95 cursor-pointer ${
                hud.flashCd > 0 ? 'border-[#DFE2ED]/20 opacity-85' : 'border-[#E6C875]/60'
              }`}
            >
              <span className="absolute inset-1 rounded-full border border-[#DFE2ED]/15 pointer-events-none" />
              <span className="absolute -top-0.5 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rotate-45 bg-[#E6C875]/80 pointer-events-none" />
              <svg
                className="w-5 h-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M13 2L5 13h6l-1 9 9-12h-6l0-8z" />
              </svg>
              <span className="absolute -top-1.5 -right-1.5 px-1 py-0.5 rounded bg-[#31353D] border border-[#E6C875]/50 font-mono text-[9px] font-bold text-[#FFE5A0] leading-none">
                {formatKeyCodeLabel(keyBindings.spellFlash)}
              </span>
              {hud.flashCd > 0 && (
                <span
                  className="absolute inset-0 rounded-full flex items-center justify-center font-mono text-[11px] font-bold text-white tabular-nums"
                  style={{
                    background: `conic-gradient(rgba(10,14,21,0.88) ${flashSweepDeg}deg, rgba(10,14,21,0.3) 0deg)`,
                  }}
                >
                  {hud.flashCd >= 10 ? `${Math.ceil(hud.flashCd)}` : hud.flashCd.toFixed(1)}
                </span>
              )}
            </button>
          </div>

          {/* Concentric Arc Skill Cluster + Astrolabe Basic Attack */}
          <div className="relative pointer-events-auto w-[224px] h-[206px] shrink-0">
            {/* Decorative Concentric Arc */}
            <svg
              className="absolute inset-0 w-full h-full pointer-events-none"
              viewBox="0 0 224 206"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M68 164 A 96 96 0 0 1 174 44"
                stroke="rgba(230,200,117,0.32)"
                strokeWidth="1"
                strokeDasharray="3 4"
              />
              <path
                d="M58 170 A 106 106 0 0 1 180 34"
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="1"
              />
            </svg>

            {/* Skill Slots Q / E / R */}
            {(['q', 'e', 'r'] as const).map((slot) => {
              const sk = spec.skills[slot];
              const borrowedE =
                hud.heroId === 'kakashi' && slot === 'q' && hud.kakashiBorrowedHeroId
                  ? getHeroSpec(hud.kakashiBorrowedHeroId).skills.e
                  : null;
              const isKamuiRecast =
                hud.heroId === 'kakashi' && slot === 'r' && hud.kakashiKamuiActive;
              const displayShortName = borrowedE
                ? borrowedE.shortName
                : isKamuiRecast
                  ? 'Hủy Kamui'
                  : sk.shortName;
              const cost = getRpgEffectiveSkillCost(
                {
                  heroId: hud.heroId,
                  sasukeIndraReadyTimer: hud.sasukeIndraReady ? 1 : 0,
                  sasukeCounterMarkTimer: hud.sasukeCounterReady ? 1 : 0,
                  kakashiBorrowedHeroId: hud.kakashiBorrowedHeroId,
                  kakashiKamuiActive: hud.kakashiKamuiActive,
                },
                slot
              );
              const cd = slot === 'q' ? hud.qCd : slot === 'e' ? hud.eCd : hud.rCd;
              const maxCd =
                slot === 'q' ? hud.qMaxCd : slot === 'e' ? hud.eMaxCd : hud.rMaxCd;
              const charges =
                slot === 'q' ? hud.qCharges : slot === 'e' ? hud.eCharges : hud.rCharges;
              const maxCharges =
                slot === 'q' ? hud.qMaxCharges : slot === 'e' ? hud.eMaxCharges : hud.rMaxCharges;
              const rechargeTimer =
                slot === 'q'
                  ? hud.qRechargeTimer
                  : slot === 'e'
                    ? hud.eRechargeTimer
                    : hud.rRechargeTimer;
              const iconUrl = borrowedE
                ? borrowedE.iconUrl ?? spec.avatarUrl
                : hud.heroId === 'zoro' && zoroSkin
                  ? slot === 'q'
                    ? zoroSkin.iconQUrl
                    : slot === 'e'
                      ? zoroSkin.iconEUrl
                      : sk.iconUrl
                  : sk.iconUrl ?? spec.avatarUrl;
              const onCd =
                !borrowedE && !isKamuiRecast && (cd > 0 || (maxCharges > 1 && charges <= 0));
              const needsCopyTarget =
                hud.heroId === 'kakashi' &&
                slot === 'q' &&
                !borrowedE &&
                !onCd &&
                !hud.kakashiCopyReady;
              const noMana =
                hud.mana < cost &&
                !(hud.heroId === 'zoro' && slot === 'r' && hud.reflectCharges > 0);
              const boundCode =
                slot === 'q'
                  ? keyBindings.skillQ
                  : slot === 'e'
                    ? keyBindings.skillE
                    : keyBindings.skillR;
              const keyLabel = formatKeyCodeLabel(boundCode);

              const isAimingThis = hud.aimingSlot === slot;
              const isDraggingThis = skillDrag?.slot === slot;
              const isCancelHighlight =
                isAimingThis && (hud.aimCanceled || Boolean(skillDrag?.inCancel));

              const layout = SKILL_ARC_LAYOUT[slot];
              const cdDisplay = cd > 0 ? cd : rechargeTimer;
              const sweepDeg =
                onCd && maxCd > 0 ? Math.min(360, (cdDisplay / maxCd) * 360) : 0;

              // Requirement #8: Never let inline radial-gradient mask Low-MP color shift
              const bgStyle = isCancelHighlight
                ? { backgroundColor: '#7F1D1D' }
                : isAimingThis
                  ? { backgroundColor: '#0C4A6E' }
                  : noMana && !onCd
                    ? { backgroundColor: '#384A63' }
                    : onCd
                      ? { backgroundColor: '#0A0E15' }
                      : layout.isUlt
                        ? {
                            backgroundColor: '#10131B',
                            backgroundImage:
                              'radial-gradient(circle at 35% 25%, rgba(255,229,160,0.26), rgba(16,19,27,0.88) 72%)',
                          }
                        : {
                            backgroundColor: '#10131B',
                            backgroundImage:
                              'radial-gradient(circle at 32% 28%, rgba(123,208,255,0.16), rgba(16,19,27,0.86) 72%)',
                          };

              return (
                <div
                  key={slot}
                  style={layout.stylePos}
                  className="absolute"
                >
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid={`skill-slot-${slot}`}
                    data-low-mp={noMana ? 'true' : 'false'}
                    aria-label={`${displayShortName} (${keyLabel})`}
                    onPointerDown={(e) => handleSkillPointerDown(slot, e)}
                    onPointerMove={handleSkillPointerMove}
                    onPointerUp={handleSkillPointerUp}
                    onPointerCancel={handleSkillPointerCancel}
                    onLostPointerCapture={() => handleSkillPointerCancel()}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      handleSkillPointerCancel();
                    }}
                    style={bgStyle}
                    className={`pointer-events-auto touch-none select-none cursor-pointer relative ${layout.sizeClass} min-w-[48px] min-h-[48px] rounded-full backdrop-blur-md flex items-center justify-center transition-transform duration-100 ${
                      isCancelHighlight
                        ? 'border-2 border-[#F87171] ring-2 ring-[#F87171]/80 text-white scale-95'
                        : isAimingThis
                          ? 'border-2 border-[#7BD0FF] ring-2 ring-[#38BDF8]/80 text-white scale-110'
                          : noMana && !onCd
                            ? 'border-2 border-[#4A5E78] text-[#DFE2ED]/45'
                            : layout.isUlt && !onCd
                              ? 'ulti-ready-glow border-2 border-[#E6C875] text-[#FFE5A0] hover:scale-105'
                              : onCd
                                ? 'border border-[#DFE2ED]/20 text-[#DFE2ED]/50'
                                : 'border border-[#DFE2ED]/45 text-[#DFE2ED] hover:border-[#E6C875] hover:scale-105'
                    }`}
                  >
                    <span
                      className={`absolute inset-1 rounded-full border pointer-events-none ${
                        layout.isUlt ? 'border-[#FFE5A0]/55' : 'border-[#DFE2ED]/15'
                      }`}
                    />
                    {layout.isUlt ? (
                      <>
                        <span className="absolute -top-1 left-1/2 -translate-x-1/2 w-2 h-2 rotate-45 bg-[#FFE5A0] border border-[#10131B] pointer-events-none" />
                        <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rotate-45 bg-[#E6C875] pointer-events-none" />
                        <span className="absolute -left-1 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rotate-45 bg-[#E6C875] pointer-events-none" />
                        <span className="absolute -right-1 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rotate-45 bg-[#E6C875] pointer-events-none" />
                      </>
                    ) : (
                      <span className="absolute -top-0.5 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rotate-45 bg-[#E6C875]/75 pointer-events-none" />
                    )}

                    {iconUrl ? (
                      <img
                        src={iconUrl}
                        alt={displayShortName}
                        draggable={false}
                        className={`w-[72%] h-[72%] rounded-full object-cover pointer-events-none ${
                          onCd
                            ? 'opacity-25 grayscale'
                            : noMana || needsCopyTarget
                              ? 'opacity-40 grayscale'
                              : 'opacity-90'
                        }`}
                      />
                    ) : (
                      <span className="text-xs font-extrabold pointer-events-none">{keyLabel}</span>
                    )}

                    {/* Keybind Pill */}
                    <span
                      className={`absolute -top-1.5 -right-1 px-1.5 py-0.5 rounded font-mono text-[10px] font-bold leading-none pointer-events-none ${
                        layout.isUlt
                          ? 'bg-[#FFE5A0] text-[#3D2F00]'
                          : 'bg-[#31353D] border border-[#E6C875]/60 text-[#FFE5A0]'
                      }`}
                    >
                      {keyLabel}
                    </span>

                    {/* MP Cost Badge */}
                    {!onCd && (
                      <span
                        className={`absolute -bottom-1.5 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded-full font-mono text-[9px] font-bold tabular-nums leading-none pointer-events-none border ${
                          noMana
                            ? 'bg-[#263244] border-[#4A5E78] text-[#94A3B8]'
                            : needsCopyTarget
                              ? 'bg-[#1C2027] border-[#E6C875]/60 text-[#FFE5A0]'
                              : 'bg-[#10131B]/95 border-[#38BDF8]/45 text-[#7BD0FF]'
                        }`}
                      >
                        {needsCopyTarget ? 'MT' : `${cost}`}
                      </span>
                    )}

                    {/* Charges Counter */}
                    {maxCharges > 1 && (
                      <span className="absolute -top-1.5 -left-1 px-1 py-0.5 rounded-full bg-[#10131B] border border-[#E6C875]/75 font-mono text-[9px] font-extrabold text-[#FFE5A0] tabular-nums leading-none pointer-events-none">
                        {charges}
                      </span>
                    )}

                    {/* Cooldown Conic Sweep */}
                    {onCd && (
                      <span
                        className="absolute inset-0 rounded-full flex items-center justify-center font-mono text-xs sm:text-sm font-extrabold text-white tabular-nums pointer-events-none"
                        style={{
                          background: `conic-gradient(rgba(10,14,21,0.88) ${sweepDeg}deg, rgba(10,14,21,0.28) 0deg)`,
                        }}
                      >
                        {cdDisplay >= 10 ? `${Math.ceil(cdDisplay)}` : cdDisplay.toFixed(1)}
                      </span>
                    )}
                  </button>

                  {/* Pointer Drag Aiming Mini-Joystick */}
                  {isDraggingThis && skillDrag && (
                    <div
                      aria-hidden="true"
                      data-testid="skill-joystick"
                      className={`pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-28 h-28 rounded-full border-2 z-30 flex items-center justify-center ${
                        skillDrag.inCancel
                          ? 'border-[#F87171]/90 bg-[#F87171]/15'
                          : 'border-[#7BD0FF]/90 bg-[#38BDF8]/15'
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-full border-2 shadow-lg ${
                          skillDrag.inCancel
                            ? 'bg-[#F87171]/90 border-white'
                            : 'bg-[#38BDF8]/90 border-white'
                        }`}
                        style={{
                          transform: `translate(${skillDrag.dx}px, ${skillDrag.dy}px)`,
                        }}
                      />
                    </div>
                  )}
                </div>
              );
            })}

            {/* Astrolabe Basic Attack Medallion */}
            <div
              style={{ right: 14, bottom: 12 }}
              className="absolute w-24 h-24 flex items-center justify-center pointer-events-none"
            >
              <svg
                className="absolute inset-0 w-full h-full pointer-events-none"
                viewBox="0 0 96 96"
                fill="none"
                aria-hidden="true"
              >
                <polygon
                  points="48,3 93,48 48,93 3,48"
                  stroke="rgba(230,200,117,0.42)"
                  strokeWidth="1"
                />
                <polygon
                  points="48,10 86,48 48,86 10,48"
                  stroke="rgba(255,255,255,0.18)"
                  strokeWidth="1"
                />
                <line x1="48" y1="0" x2="48" y2="96" stroke="rgba(255,255,255,0.2)" strokeWidth="1" />
                <line x1="0" y1="48" x2="96" y2="48" stroke="rgba(255,255,255,0.2)" strokeWidth="1" />
              </svg>
              <button
                type="button"
                tabIndex={-1}
                data-testid="mobile-basic-attack-btn"
                aria-label={`Đánh thường (Giữ ${formatKeyCodeLabel(keyBindings.basicAttack)})`}
                onPointerDown={handleBasicPointerDown}
                onPointerUp={handleBasicPointerRelease}
                onPointerCancel={handleBasicPointerRelease}
                onLostPointerCapture={() => handleBasicPointerRelease()}
                onContextMenu={(e) => e.preventDefault()}
                style={{
                  background: basicAttackHeld
                    ? 'radial-gradient(circle at 32% 28%, rgba(230,200,117,0.34), rgba(20,53,72,0.95) 74%)'
                    : 'radial-gradient(circle at 32% 28%, rgba(255,255,255,0.18), rgba(16,19,27,0.88) 74%)',
                }}
                className={`pointer-events-auto touch-none select-none cursor-pointer relative w-20 h-20 min-w-[48px] min-h-[48px] rounded-full backdrop-blur-md border-2 text-[#DFE2ED] flex flex-col items-center justify-center transition-transform duration-100 ${
                  basicAttackHeld
                    ? 'border-[#FFE5A0] ring-2 ring-[#38BDF8]/80 scale-95'
                    : 'border-[#DFE2ED]/55 hover:border-[#E6C875]'
                }`}
              >
                <span className="absolute inset-1.5 rounded-full border border-[#E6C875]/35 pointer-events-none" />
                <svg
                  className="w-8 h-8 pointer-events-none"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.65"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M19 3l2 2-10 10-2-2L19 3z" />
                  <path d="M7 13l4 4M4.5 19.5l3.5-3.5" />
                  <path d="M15 4l-1.5 1.5M19.5 8.5L18 10" stroke="#FFE5A0" />
                  <path
                    d="M6 7l1 1.5L8.5 9 7 9.5 6 11 5.5 9.5 4 9l1.5-.5L6 7z"
                    stroke="#FFE5A0"
                    strokeWidth="1.2"
                  />
                </svg>
                <span className="text-[9px] font-extrabold text-[#FFE5A0] leading-none pointer-events-none mt-0.5">
                  Đánh
                </span>
              </button>
            </div>
          </div>
        </div>
    </div>
  );
}
