import { useState } from 'react';
import {
  Crown,
  Flame,
  Mail,
  Maximize2,
  MessageSquare,
  Minimize2,
  Settings,
  Shield,
  ShoppingBag,
  Swords,
  Trophy,
  User,
  Users,
  X,
} from 'lucide-react';
import { getHeroSpec } from '../catalog/tanks/registry';
import type { MobaProfileState } from '../game/mobaProfile';
import type {
  FpsLimitOption,
  GraphicsPresetPreference,
  LobbyPreferences,
  Screen,
} from '../game/screenState';
import { HeroPortrait } from './HeroPortrait';
import { CelestialCurrencyBar, CelestialToast } from './celestial/CelestialPrimitives';

interface LobbyScreenProps {
  preferences: LobbyPreferences;
  profile: MobaProfileState;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onUpdatePreferences: (patch: Partial<LobbyPreferences>) => void;
  onPlayNow: () => void;
  onNavigate: (target: Screen) => void;
  onOpenAdvancedSettings: () => void;
}

const QUALITY_OPTIONS: { id: GraphicsPresetPreference; label: string }[] = [
  { id: 'low', label: 'Thấp' },
  { id: 'medium', label: 'Vừa' },
  { id: 'high', label: 'Cao' },
  { id: 'auto', label: 'Tự động' },
];

const FPS_OPTIONS: { value: FpsLimitOption; label: string }[] = [
  { value: 30, label: '30 FPS' },
  { value: 60, label: '60 FPS' },
  { value: 0, label: 'Không giới hạn' },
];

interface EventBanner {
  id: string;
  tag: string;
  title: string;
  sub: string;
  image: string;
  target: Screen;
  detail: string;
}

const EVENT_BANNERS: EventBanner[] = [
  {
    id: 'evt_dragon',
    tag: 'SỰ KIỆN',
    title: 'Long Thần Nhật Thực',
    sub: 'Quay nhận ngoại trang SSR',
    image: '/ui/celestial/lobby/event_dragon.jpg',
    target: 'shop',
    detail: 'Mùa lễ hội Long Thần đang diễn ra tại Cửa Hàng Tinh Quang với ưu đãi giảm giá tới 24%.',
  },
  {
    id: 'evt_sakura',
    tag: 'MÙA 4',
    title: 'Hứa Nguyện Anh Đào',
    sub: 'Nhận quà mốc Xếp Hạng',
    image: '/ui/celestial/lobby/event_sakura.jpg',
    target: 'ranked',
    detail: 'Hoàn thành mốc trận đấu trong Xếp Hạng để mở khóa Vàng và Kim Cương miễn phí.',
  },
];

export function LobbyScreen({
  preferences,
  profile,
  isFullscreen,
  onToggleFullscreen,
  onUpdatePreferences,
  onPlayNow,
  onNavigate,
  onOpenAdvancedSettings,
}: LobbyScreenProps) {
  const [bgFailed, setBgFailed] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mailOpen, setMailOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const heroSpec = getHeroSpec(preferences.lastHero);
  const botSpec = getHeroSpec(preferences.lastBotHero);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2800);
  };

  const toggleMode = () => {
    const nextMode = preferences.lastMode === 'pvp' ? 'pve' : 'pvp';
    onUpdatePreferences({ lastMode: nextMode });
  };

  const dockItems: { id: Screen; label: string; icon: typeof Swords; active?: boolean }[] = [
    { id: 'select', label: 'Anh Hùng', icon: Swords },
    { id: 'profile', label: 'Hồ Sơ', icon: User },
    { id: 'shop', label: 'Cửa Hàng', icon: ShoppingBag },
    { id: 'ranked', label: 'Xếp Hạng', icon: Trophy },
    { id: 'party', label: 'Tổ Đội', icon: Users },
  ];

  return (
    <div
      data-testid="lobby-screen"
      className="fixed inset-0 z-10 overflow-hidden bg-[#060918] text-[#f8f5ec] font-ca-body select-none flex flex-col justify-between"
    >
      {/* Full-bleed Celestial Sanctuary Key Art (zero 3D / zero WebGL canvas) */}
      {!bgFailed && (
        <img
          src="/ui/celestial/lobby/bg.jpg"
          alt="Celestial Sanctuary"
          onError={() => setBgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover object-center z-0"
        />
      )}

      {/* Atmospheric vignette for crisp HUD contrast */}
      <div
        aria-hidden="true"
        className="absolute inset-0 z-[1] pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(6,10,26,0.72) 0%, rgba(6,10,26,0.08) 28%, rgba(6,10,26,0.12) 66%, rgba(6,10,26,0.88) 100%), linear-gradient(90deg, rgba(6,10,26,0.58) 0%, rgba(6,10,26,0) 28%, rgba(6,10,26,0) 72%, rgba(6,10,26,0.52) 100%)',
        }}
      />

      {/* TOP BAR */}
      <header className="relative z-20 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-4 px-3 sm:px-5 pt-3 sm:pt-4">
        {/* Top-left: Player Avatar Crest */}
        <button
          type="button"
          data-testid="lobby-profile-btn"
          onClick={() => onNavigate('profile')}
          className="group flex items-center gap-2 sm:gap-3 text-left ca-glass-panel ca-chamfer-sm pl-1.5 pr-3 py-1.5 hover:border-[#fff1b8] transition-colors cursor-pointer shrink-0"
        >
          <div className="relative w-10 h-10 sm:w-12 sm:h-12 rounded-md border-2 border-[#f6d06b] bg-[#0b1533] overflow-hidden shrink-0 shadow-[0_0_16px_rgba(246,208,107,0.35)]">
            <HeroPortrait
              heroId={preferences.lastHero}
              zoroSkin={preferences.lastSkin}
              className="w-full h-full"
            />
            <span className="absolute bottom-0 right-0 px-1 bg-[#0b1533]/95 border-tl border-[#f6d06b]/70 text-[9px] font-ca-hud font-bold text-[#fff1b8] tabular-nums">
              {profile.level}
            </span>
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span
                data-testid="lobby-player-name"
                className="font-ca-display text-xs sm:text-sm font-bold text-white group-hover:text-[#fff1b8] transition-colors truncate max-w-[105px] sm:max-w-[155px]"
              >
                {preferences.playerName}
              </span>
              <span className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-gradient-to-r from-[#f6d06b]/25 to-[#d6a13b]/25 border border-[#f6d06b]/60 text-[9px] font-ca-hud font-bold text-[#fff1b8]">
                <Crown className="w-2.5 h-2.5" />
                V{profile.vipLevel}
              </span>
            </div>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="px-1.5 py-0.2 rounded-sm bg-[#0284c7]/35 border border-[#38bdf8]/50 text-[9px] font-ca-hud font-bold text-[#bae6fd] tracking-wider">
                {profile.guildTag}
              </span>
              <span className="text-[10px] font-ca-hud font-semibold text-[#f6d06b] whitespace-nowrap">
                {profile.rankName} {profile.rankTier}
              </span>
            </div>
          </div>
        </button>

        {/* Top-right: Currencies & Utility Icons (always visible on mobile & desktop) */}
        <div className="flex items-center justify-end gap-1.5 sm:gap-2 w-full sm:w-auto">
          <CelestialCurrencyBar
            currencies={profile.currencies}
            onAddCurrency={() => onNavigate('shop')}
            compact
          />

          <button
            type="button"
            aria-label="Hộp thư"
            onClick={() => setMailOpen(true)}
            className="relative ca-glass-pill w-8 h-8 rounded-full flex items-center justify-center text-[#fff1b8] hover:border-[#fff1b8] cursor-pointer shrink-0"
          >
            <Mail className="w-3.5 h-3.5" />
            <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#fb3758] border border-[#060918]" />
          </button>

          <button
            type="button"
            aria-label="Tổ đội bạn bè"
            onClick={() => onNavigate('party')}
            className="hidden sm:flex ca-glass-pill w-8 h-8 rounded-full items-center justify-center text-[#bae6fd] hover:border-[#fff1b8] cursor-pointer shrink-0"
          >
            <Users className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            data-testid="lobby-settings-btn"
            aria-label="Cài Đặt"
            onClick={() => setSettingsOpen(true)}
            className="ca-glass-pill w-8 h-8 rounded-full flex items-center justify-center text-[#f6d06b] hover:border-[#fff1b8] cursor-pointer shrink-0"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            data-testid="lobby-fullscreen-button"
            aria-label={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
            onClick={onToggleFullscreen}
            className="ca-glass-pill w-8 h-8 rounded-full flex items-center justify-center text-[#7dd3fc] hover:border-[#fff1b8] cursor-pointer shrink-0"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </header>

      {/* MIDDLE: Subtle Brand Crest + Left Event Banners + Current Hero Tag */}
      <div className="relative z-20 flex-1 flex items-center justify-between px-3 sm:px-5 pointer-events-none">
        {/* Left: Compact Angled Event Banners */}
        <div className="hidden sm:flex flex-col gap-3 pointer-events-auto">
          {EVENT_BANNERS.map((ev) => (
            <button
              key={ev.id}
              type="button"
              onClick={() => {
                showToast(ev.detail);
                onNavigate(ev.target);
              }}
              className="group relative w-44 md:w-52 h-20 md:h-22 rounded-lg overflow-hidden border border-[#f6d06b]/55 bg-[#091229] text-left shadow-[0_8px_24px_rgba(0,0,0,0.65)] hover:border-[#fff1b8] hover:translate-x-1 transition-all cursor-pointer"
            >
              <img
                src={ev.image}
                alt={ev.title}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#060918]/92 via-[#060918]/45 to-transparent" />
              <div className="absolute inset-0 p-2.5 flex flex-col justify-between">
                <span className="inline-flex w-fit items-center gap-1 px-1.5 py-0.5 rounded bg-[#fb3758]/90 text-[9px] font-ca-hud font-bold uppercase tracking-wider text-white">
                  <Flame className="w-2.5 h-2.5" />
                  {ev.tag}
                </span>
                <div>
                  <div className="font-ca-display text-xs font-bold text-[#fff1b8] leading-tight">
                    {ev.title}
                  </div>
                  <div className="text-[10px] text-[#dbeafe]/85 truncate">{ev.sub}</div>
                </div>
              </div>
            </button>
          ))}
        </div>

        {/* Center Top Subtle Logo Watermark */}
        <div className="self-start mx-auto pt-1 sm:pt-0 text-center pointer-events-none">
          <div className="font-ca-display text-lg sm:text-2xl md:text-3xl font-extrabold tracking-[0.22em] ca-gold-text drop-shadow-[0_4px_16px_rgba(0,0,0,0.9)]">
            SYLVAN SANCTUM
          </div>
          <div className="font-ca-hud text-[9px] sm:text-[10px] font-bold tracking-[0.3em] text-[#bae6fd]/85 uppercase drop-shadow">
            CELESTIAL ARCANA · MOBA 2.5D
          </div>
        </div>

        {/* Right: Quick Hero Spotlight Pill */}
        <div className="hidden md:flex flex-col items-end gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={() => onNavigate('select')}
            className="ca-glass-panel ca-chamfer-sm px-3.5 py-2.5 text-right hover:border-[#fff1b8] transition-colors cursor-pointer"
          >
            <div className="text-[9px] font-ca-hud font-bold uppercase tracking-[0.2em] text-[#38bdf8]">
              Tướng Đang Chọn
            </div>
            <div
              data-testid="lobby-last-hero"
              className="font-ca-display text-base font-bold text-[#fff8d6] leading-tight"
            >
              {heroSpec.name}
            </div>
            <div className="text-[10px] text-[#b9d2f2]">{heroSpec.roleLabel}</div>
          </button>
        </div>
      </div>

      {/* BOTTOM BAR: Chat Strip | Curved Glass Dock | Mode Pill + Play CTA */}
      <footer className="relative z-20 flex flex-col lg:flex-row items-stretch lg:items-end justify-between gap-2.5 sm:gap-3 px-3 sm:px-5 pb-3 sm:pb-4">
        {/* Bottom-left: Subtle Chat Strip (desktop) */}
        <button
          type="button"
          onClick={() => onNavigate('party')}
          className="hidden xl:flex flex-col gap-1 ca-glass-panel rounded-lg px-3 py-2 w-60 text-left hover:border-[#f6d06b]/70 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-1.5 text-[10px] font-ca-hud font-bold text-[#f6d06b]">
            <MessageSquare className="w-3 h-3" />
            <span>KÊNH THẾ GIỚI · PHÒNG ĐỘI</span>
          </div>
          <p className="text-[11px] text-[#e2e8f0] truncate">
            <span className="text-[#7dd3fc] font-semibold">Lyra_Star:</span> Tìm 2 đồng đội đánh Rank!
          </p>
          <p className="text-[11px] text-[#cbd5e1] truncate">
            <span className="text-[#fde68a] font-semibold">Aurelius:</span> Đã sẵn sàng ở phòng 5v5.
          </p>
        </button>

        {/* Bottom-center: Curved Glass Navigation Dock */}
        <nav
          aria-label="Điều hướng sảnh chính"
          className="ca-glass-panel ca-chamfer-sm order-2 lg:order-1 mx-auto px-1.5 sm:px-3 py-1.5 flex items-center justify-center gap-1 sm:gap-2"
        >
          {dockItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`dock-${item.id}-btn`}
                onClick={() => onNavigate(item.id)}
                className="group relative flex flex-col items-center justify-center min-w-[56px] sm:min-w-[74px] px-2 py-1.5 rounded-md hover:bg-[#38bdf8]/15 transition-colors cursor-pointer"
              >
                <Icon className="w-4 h-4 sm:w-5 sm:h-5 text-[#f6d06b] group-hover:text-[#fff8d6] group-hover:-translate-y-0.5 transition-all" />
                <span className="mt-0.5 font-ca-hud text-[10px] sm:text-[11px] font-bold tracking-wide text-[#e2ecff] group-hover:text-white whitespace-nowrap">
                  {item.label}
                </span>
                <span className="absolute -bottom-0.5 w-1.5 h-1.5 rotate-45 bg-[#38bdf8] opacity-0 group-hover:opacity-100 transition-opacity" />
              </button>
            );
          })}
        </nav>

        {/* Bottom-right: Mode Selector Pill + Massive Winged Gold Play CTA */}
        <div className="order-1 lg:order-2 flex items-center justify-between lg:justify-end gap-2 sm:gap-3">
          <button
            type="button"
            data-testid="lobby-mode-toggle"
            onClick={toggleMode}
            className="ca-glass-pill ca-chamfer-sm px-3 sm:px-4 py-2 text-left hover:border-[#fff1b8] transition-colors cursor-pointer"
            title="Bấm để chuyển chế độ Trường Luyện / PvP 1v1"
          >
            <div className="text-[9px] font-ca-hud font-bold uppercase tracking-widest text-[#7dd3fc]">
              Chế Độ
            </div>
            <div className="font-ca-hud text-xs sm:text-sm font-bold text-[#fff1b8] whitespace-nowrap">
              {preferences.lastMode === 'pvp' ? `PvP 1v1 · ${botSpec.name}` : 'Trường Luyện'}
            </div>
          </button>

          <button
            type="button"
            data-testid="lobby-play-btn"
            onClick={onPlayNow}
            className="ca-cta-gold ca-chamfer-sm relative px-6 sm:px-10 py-2.5 sm:py-3.5 flex items-center gap-2.5 cursor-pointer shrink-0"
          >
            <Swords className="w-5 h-5 shrink-0" />
            <div className="text-left leading-none">
              <div className="font-ca-display text-sm sm:text-lg font-extrabold tracking-[0.12em] whitespace-nowrap">
                VÀO TRẬN
              </div>
              <div className="font-ca-hud text-[9px] sm:text-[10px] font-bold tracking-[0.16em] opacity-85 uppercase whitespace-nowrap mt-0.5">
                {heroSpec.name}
              </div>
            </div>
          </button>
        </div>
      </footer>

      {/* QUICK SETTINGS MODAL */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#040714]/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Cài đặt sảnh chính"
        >
          <div
            data-testid="lobby-settings-panel"
            className="ca-glass-panel ca-chamfer-md w-full max-w-xl p-5 sm:p-6 relative"
          >
            <div className="flex items-center justify-between border-b border-[#f6d06b]/25 pb-3 mb-4">
              <div className="flex items-center gap-2">
                <Settings className="w-4 h-4 text-[#f6d06b]" />
                <h2 className="font-ca-display text-base sm:text-lg font-bold ca-gold-text tracking-wider">
                  CÀI ĐẶT NHANH
                </h2>
              </div>
              <button
                type="button"
                aria-label="Đóng cài đặt"
                onClick={() => setSettingsOpen(false)}
                className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/15 flex items-center justify-center text-[#fff1b8] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col gap-4">
              {/* Player Name */}
              <div>
                <label
                  htmlFor="lobby-player-name"
                  className="block font-ca-hud text-xs font-bold uppercase tracking-wider text-[#9ec5f0] mb-1.5"
                >
                  Tên người chơi
                </label>
                <input
                  id="lobby-player-name"
                  data-testid="lobby-player-name-input"
                  type="text"
                  maxLength={24}
                  value={preferences.playerName}
                  onChange={(e) => onUpdatePreferences({ playerName: e.target.value })}
                  onBlur={() => {
                    if (!preferences.playerName.trim()) {
                      onUpdatePreferences({ playerName: 'Chiến Binh' });
                    }
                  }}
                  className="w-full rounded-md border border-[#f6d06b]/40 bg-[#060c1f] px-3 py-2 text-sm font-semibold text-white focus:border-[#38bdf8] outline-none"
                  placeholder="Chiến Binh"
                />
              </div>

              {/* Quality */}
              <div>
                <div className="font-ca-hud text-xs font-bold uppercase tracking-wider text-[#9ec5f0] mb-1.5">
                  Chất lượng đồ họa
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {QUALITY_OPTIONS.map((opt) => {
                    const active = preferences.qualityPreference === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`lobby-quality-${opt.id}`}
                        onClick={() => onUpdatePreferences({ qualityPreference: opt.id })}
                        className={`px-2 py-2 rounded-md border text-xs font-ca-hud font-bold cursor-pointer transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#0284c7]/35 border-[#38bdf8] text-[#e0f2fe]'
                            : 'bg-[#060c1f]/80 border-white/15 text-[#9fb5cb] hover:border-[#f6d06b]/60'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* FPS Limit */}
              <div>
                <div className="font-ca-hud text-xs font-bold uppercase tracking-wider text-[#9ec5f0] mb-1.5">
                  Giới hạn FPS
                </div>
                <div className="flex flex-wrap gap-2">
                  {FPS_OPTIONS.map((opt) => {
                    const active = preferences.fpsLimit === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        data-testid={`lobby-fps-${opt.value}`}
                        onClick={() => onUpdatePreferences({ fpsLimit: opt.value })}
                        className={`px-3.5 py-2 rounded-md border text-xs font-ca-hud font-bold whitespace-nowrap cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#0284c7]/35 border-[#38bdf8] text-[#e0f2fe]'
                            : 'bg-[#060c1f]/80 border-white/15 text-[#9fb5cb] hover:border-[#f6d06b]/60'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* VFX */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div>
                  <div className="font-ca-hud text-xs font-bold uppercase tracking-wider text-[#9ec5f0]">
                    Hiệu ứng kỹ năng (VFX)
                  </div>
                  <div className="text-[11px] text-[#94a3b8]">
                    Tắt để tối ưu hiệu năng trên máy yếu.
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    data-testid="lobby-vfx-on"
                    onClick={() => onUpdatePreferences({ vfxEnabled: true })}
                    className={`px-4 py-1.5 rounded-md border text-xs font-ca-hud font-bold cursor-pointer ${
                      preferences.vfxEnabled
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                        : 'bg-[#060c1f] border-white/15 text-[#94a3b8]'
                    }`}
                  >
                    Bật
                  </button>
                  <button
                    type="button"
                    data-testid="lobby-vfx-off"
                    onClick={() => onUpdatePreferences({ vfxEnabled: false })}
                    className={`px-4 py-1.5 rounded-md border text-xs font-ca-hud font-bold cursor-pointer ${
                      !preferences.vfxEnabled
                        ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                        : 'bg-[#060c1f] border-white/15 text-[#94a3b8]'
                    }`}
                  >
                    Tắt
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    setSettingsOpen(false);
                    onOpenAdvancedSettings();
                  }}
                  className="text-xs font-semibold text-[#7dd3fc] hover:text-white underline underline-offset-4 cursor-pointer"
                >
                  Cài đặt nâng cao & Phím tắt →
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  className="ca-cta-gold ca-chamfer-sm px-5 py-1.5 text-xs font-ca-display font-bold uppercase cursor-pointer"
                >
                  Xong
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MAIL MODAL */}
      {mailOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#040714]/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Hộp thư hệ thống"
        >
          <div className="ca-glass-panel ca-chamfer-md w-full max-w-md p-5">
            <div className="flex items-center justify-between border-b border-[#f6d06b]/25 pb-2.5 mb-3">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#f6d06b]" />
                <h2 className="font-ca-display text-sm font-bold ca-gold-text">HỘP THƯ THÁNH ĐIỆN</h2>
              </div>
              <button
                type="button"
                aria-label="Đóng hộp thư"
                onClick={() => setMailOpen(false)}
                className="text-[#fff1b8] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex flex-col gap-2.5 text-xs">
              <div className="rounded-md border border-[#f6d06b]/30 bg-[#08122b]/80 p-3">
                <div className="font-bold text-[#fff1b8]">Chào mừng đến với Celestial Arcana</div>
                <p className="text-[#cbd5e1] mt-1 leading-relaxed">
                  Giao diện sảnh MOBA mới đã sẵn sàng! Khám phá mục Anh Hùng, Xếp Hạng, Tổ Đội 5v5 và Cửa Hàng ngay từ thanh dock bên dưới.
                </p>
              </div>
              <div className="rounded-md border border-[#38bdf8]/30 bg-[#08122b]/80 p-3">
                <div className="font-bold text-[#7dd3fc]">Cập nhật tướng mới</div>
                <p className="text-[#cbd5e1] mt-1 leading-relaxed">
                  Phân thân của Naruto giờ đây đồng bộ sử dụng chiêu E theo người chơi; khiên Q của Panda sử dụng hiệu ứng khiên độc mới.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      <CelestialToast message={toast} onClose={() => setToast(null)} />
    </div>
  );
}
