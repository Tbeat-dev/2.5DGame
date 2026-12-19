import { useState } from 'react';
import { Award, Check, Copy, Crown, History, Shield, Star, User } from 'lucide-react';
import { getHeroSpec } from '../../catalog/tanks/registry';
import type { MobaProfileState } from '../../game/mobaProfile';
import type { HeroId, ZoroSkinId } from '../../game/types';
import { HeroPortrait } from '../HeroPortrait';
import { CelestialPageHeader, CelestialToast } from './CelestialPrimitives';

interface ProfileScreenProps {
  playerName: string;
  selectedHero: HeroId;
  selectedSkin: ZoroSkinId;
  profile: MobaProfileState;
  onUpdateBio: (bio: string) => void;
  onSelectTitle: (title: string) => void;
  onBack: () => void;
  onOpenShop: () => void;
}

type ProfileTab = 'overview' | 'history' | 'stats' | 'heroes' | 'titles';

const TABS: { id: ProfileTab; label: string; icon: typeof User }[] = [
  { id: 'overview', label: 'Tổng Quan', icon: User },
  { id: 'history', label: 'Lịch Sử', icon: History },
  { id: 'stats', label: 'Chỉ Số', icon: Star },
  { id: 'heroes', label: 'Tướng Tủ', icon: Shield },
  { id: 'titles', label: 'Danh Hiệu', icon: Award },
];

const TITLES = [
  'Hộ Vệ Tinh Tú',
  'Đệ Nhất Kiếm Hào',
  'Nhẫn Giả Huyền Thoại',
  'Vua Đấu Trường',
  'Linh Hồn Rừng Sâu',
];

const MASTERY_PODIUM = [
  { heroId: 'zoro' as HeroId, name: 'Zoro', level: 'Bậc 9', matches: 64, winRate: '68%', img: '/ui/celestial/profile/mastery_2.jpg' },
  { heroId: 'naruto' as HeroId, name: 'Naruto', level: 'Bậc 8', matches: 39, winRate: '62%', img: '/ui/celestial/profile/mastery_3.jpg' },
  { heroId: 'panda' as HeroId, name: 'Panda', level: 'Bậc 6', matches: 25, winRate: '59%', img: '/ui/celestial/profile/mastery_4.jpg' },
];

function RadialStatArc({
  label,
  value,
  sub,
  pct,
  color,
}: {
  label: string;
  value: string;
  sub: string;
  pct: number;
  color: string;
}) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - Math.max(0.08, Math.min(1, pct / 100)));
  return (
    <div className="ca-glass-panel ca-chamfer-sm p-3.5 flex items-center gap-3">
      <div className="relative w-20 h-20 shrink-0">
        <svg viewBox="0 0 80 80" className="w-full h-full -rotate-90">
          <circle cx="40" cy="40" r={r} fill="none" stroke="rgba(148,163,184,0.2)" strokeWidth="6" />
          <circle
            cx="40"
            cy="40"
            r={r}
            fill="none"
            stroke={color}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={offset}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center font-ca-display text-xs font-bold text-white tabular-nums">
          {value}
        </div>
      </div>
      <div className="min-w-0">
        <div className="font-ca-hud text-xs font-bold uppercase tracking-wider text-[#9ec5f0]">
          {label}
        </div>
        <div className="text-[11px] text-[#cbd5e1] mt-0.5">{sub}</div>
      </div>
    </div>
  );
}

export function ProfileScreen({
  playerName,
  selectedHero,
  selectedSkin,
  profile,
  onUpdateBio,
  onSelectTitle,
  onBack,
  onOpenShop,
}: ProfileScreenProps) {
  const [activeTab, setActiveTab] = useState<ProfileTab>('overview');
  const [copied, setCopied] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const handleCopyUid = () => {
    try {
      void navigator.clipboard?.writeText(profile.uid);
    } catch {
      // ignore clipboard errors
    }
    setCopied(true);
    setToast(`Đã sao chép UID: ${profile.uid}`);
    window.setTimeout(() => {
      setCopied(false);
      setToast(null);
    }, 2000);
  };

  return (
    <div
      data-testid="profile-screen"
      className="fixed inset-0 z-10 overflow-hidden bg-[#060918] text-[#f8f5ec] font-ca-body select-none flex flex-col"
    >
      <img
        src="/ui/celestial/profile/bg.jpg"
        alt=""
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover object-right opacity-45 z-0"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 z-[1] pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(6,9,24,0.82) 0%, rgba(6,9,24,0.5) 45%, rgba(6,9,24,0.92) 100%)',
        }}
      />

      <CelestialPageHeader
        title="HỒ SƠ CHIẾN BINH"
        subtitle={`${profile.guildName} · Cấp ${profile.level}`}
        onBack={onBack}
        currencies={profile.currencies}
        onAddCurrency={onOpenShop}
      />

      <div className="relative z-20 flex-1 min-h-0 flex flex-col md:flex-row gap-3 sm:gap-5 px-3 sm:px-6 pb-4 overflow-hidden">
        {/* Left Vertical Tabs */}
        <nav
          aria-label="Mục hồ sơ"
          className="flex md:flex-col gap-1.5 sm:gap-2 overflow-x-auto md:overflow-visible md:w-48 shrink-0 pb-1 md:pb-0"
        >
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = t.id === activeTab;
            return (
              <button
                key={t.id}
                type="button"
                data-testid={`profile-tab-${t.id}`}
                onClick={() => setActiveTab(t.id)}
                className={`ca-chamfer-sm flex items-center gap-2 px-3.5 py-2.5 text-left text-xs font-ca-hud font-bold uppercase tracking-wider border transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-gradient-to-r from-[#f6d06b]/30 to-[#0284c7]/25 border-[#fff1b8] text-[#fff8d6] shadow-[0_0_16px_rgba(246,208,107,0.3)]'
                    : 'bg-[#08122b]/80 border-white/12 text-[#a6bddc] hover:border-[#f6d06b]/55 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 text-[#f6d06b] shrink-0" />
                {t.label}
              </button>
            );
          })}
        </nav>

        {/* Main Content */}
        <div className="flex-1 min-h-0 overflow-y-auto ca-scrollbar flex flex-col gap-4 pr-1">
          {/* Identity Plate (Always visible) */}
          <div className="ca-glass-panel ca-chamfer-md p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-xl border-2 border-[#f6d06b] bg-[#07112b] overflow-hidden shrink-0 shadow-[0_0_24px_rgba(246,208,107,0.38)]">
                <HeroPortrait heroId={selectedHero} zoroSkin={selectedSkin} className="w-full h-full" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-ca-display text-lg sm:text-2xl font-bold text-white truncate">
                    {playerName}
                  </h2>
                  <span className="px-2 py-0.5 rounded bg-[#f6d06b]/20 border border-[#f6d06b]/65 font-ca-hud text-[10px] font-bold text-[#fff1b8] inline-flex items-center gap-1">
                    <Crown className="w-3 h-3" />
                    {profile.selectedTitle}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-[#9ec5f0] font-ca-hud font-semibold">
                  <span>[{profile.guildTag}] {profile.guildName}</span>
                  <span>·</span>
                  <button
                    type="button"
                    onClick={handleCopyUid}
                    className="inline-flex items-center gap-1 text-[#7dd3fc] hover:text-white cursor-pointer"
                  >
                    <span>UID: {profile.uid}</span>
                    {copied ? <Check className="w-3 h-3 text-emerald-300" /> : <Copy className="w-3 h-3" />}
                  </button>
                </div>
                <input
                  aria-label="Lời giới thiệu"
                  type="text"
                  maxLength={120}
                  value={profile.bio}
                  onChange={(e) => onUpdateBio(e.target.value)}
                  className="mt-1.5 w-full min-w-0 sm:w-[460px] bg-transparent border-b border-white/15 focus:border-[#38bdf8] text-xs text-[#cbd5e1] outline-none py-0.5"
                />
              </div>
            </div>

            {/* Mythic Rank Emblem */}
            <div className="ca-glass-pill ca-chamfer-sm px-4 py-2.5 flex items-center gap-3 shrink-0 border-[#f6d06b]/70">
              <div className="w-11 h-11 rotate-45 rounded-lg bg-gradient-to-br from-[#38bdf8] via-[#6366f1] to-[#c084fc] border-2 border-[#fff1b8] flex items-center justify-center shadow-[0_0_20px_rgba(192,132,252,0.55)]">
                <Crown className="w-5 h-5 text-[#fff8d6] -rotate-45" />
              </div>
              <div className="pl-1">
                <div className="text-[9px] font-ca-hud font-bold uppercase tracking-widest text-[#9ec5f0]">
                  Hạng Hiện Tại
                </div>
                <div className="font-ca-display text-sm sm:text-base font-bold ca-gold-text">
                  {profile.rankName} {profile.rankTier}
                </div>
                <div className="text-[11px] font-ca-hud font-bold text-[#fde68a]">
                  {profile.stars}/{profile.maxStars} ★
                </div>
              </div>
            </div>
          </div>

          {/* Tab Body */}
          {(activeTab === 'overview' || activeTab === 'stats') && (
            <div className="grid grid-cols-1 lg:grid-cols-[1.1fr_1fr] gap-4">
              {/* 2x2 Radial Combat Stats */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <RadialStatArc
                  label="Tỉ Lệ Thắng"
                  value={`${profile.winRatePct}%`}
                  sub="Phong độ mùa 4 ổn định"
                  pct={profile.winRatePct}
                  color="#38bdf8"
                />
                <RadialStatArc
                  label="Tổng Trận"
                  value={`${profile.totalMatches}`}
                  sub="PvP & Xếp Hạng"
                  pct={Math.min(100, (profile.totalMatches / 160) * 100)}
                  color="#f6d06b"
                />
                <RadialStatArc
                  label="Số Lần MVP"
                  value={`${profile.mvpCount}`}
                  sub="Dẫn đầu sát thương"
                  pct={Math.min(100, (profile.mvpCount / profile.totalMatches) * 100 * 2.2)}
                  color="#c084fc"
                />
                <RadialStatArc
                  label="KDA Trung Bình"
                  value={profile.avgKda.split(' ')[0]}
                  sub={profile.avgKda}
                  pct={78}
                  color="#34d399"
                />
              </div>

              {/* Hero Mastery Podium */}
              <div className="ca-glass-panel ca-chamfer-md p-4 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <div className="font-ca-display text-sm font-bold ca-gold-text tracking-wider">
                      VINH DANH THÔNG THẠO
                    </div>
                    <div className="text-[10px] font-ca-hud text-[#9ec5f0] uppercase tracking-widest">
                      Top 3 Anh Hùng Chủ Lực
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  {MASTERY_PODIUM.map((m, idx) => (
                    <div
                      key={m.heroId}
                      className="relative h-36 rounded-lg overflow-hidden border border-[#f6d06b]/45 bg-[#07112b] flex flex-col justify-end p-2"
                    >
                      <img src={m.img} alt={m.name} className="absolute inset-0 w-full h-full object-cover object-top" />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#050a1a] via-[#050a1a]/30 to-transparent" />
                      <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-[#07112b]/90 border border-[#f6d06b]/60 font-ca-hud text-[9px] font-bold text-[#fff1b8]">
                        #{idx + 1}
                      </span>
                      <div className="relative z-10">
                        <div className="font-ca-display text-xs font-bold text-white leading-tight">{m.name}</div>
                        <div className="font-ca-hud text-[10px] text-[#7dd3fc] font-semibold">
                          {m.matches} trận · {m.winRate}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'history' && (
            <div className="ca-glass-panel ca-chamfer-md p-4 flex flex-col gap-2.5">
              <div className="font-ca-display text-sm font-bold ca-gold-text mb-1">
                LỊCH SỬ ĐẤU GẦN ĐÂY
              </div>
              {profile.matchHistory.map((m) => {
                const ally = getHeroSpec(m.heroId);
                const enemy = getHeroSpec(m.enemyHeroId);
                const badgeClass =
                  m.result === 'win'
                    ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                    : m.result === 'loss'
                    ? 'bg-rose-500/20 border-rose-400/60 text-rose-200'
                    : 'bg-sky-500/20 border-sky-400/60 text-sky-200';
                const resultLabel =
                  m.result === 'win' ? 'CHIẾN THẮNG' : m.result === 'loss' ? 'THẤT BẠI' : 'LUYỆN TẬP';
                return (
                  <div
                    key={m.id}
                    className="rounded-lg border border-white/12 bg-[#071029]/85 p-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <HeroPortrait heroId={m.heroId} className="w-10 h-10 rounded-md border border-[#f6d06b]/45 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-bold text-white truncate">
                          {ally.name} <span className="text-[#94a3b8]">vs</span> {enemy.name}
                        </div>
                        <div className="text-[11px] font-ca-hud text-[#9ec5f0]">
                          {m.mode.toUpperCase()} · {m.durationLabel} · {m.timestampLabel}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right font-ca-hud text-xs font-bold text-[#fff1b8] tabular-nums">
                        {m.kda}
                      </div>
                      <span className={`px-2.5 py-1 rounded border font-ca-hud text-[10px] font-bold ${badgeClass}`}>
                        {resultLabel}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === 'heroes' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {MASTERY_PODIUM.map((m) => (
                <div key={m.heroId} className="ca-glass-panel ca-chamfer-sm overflow-hidden">
                  <div className="relative h-44">
                    <img src={m.img} alt={m.name} className="w-full h-full object-cover object-top" />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#060918] via-transparent to-transparent" />
                    <div className="absolute bottom-2 left-3 right-3 flex items-end justify-between">
                      <div>
                        <div className="font-ca-display text-base font-bold text-white">{m.name}</div>
                        <div className="text-[11px] font-ca-hud font-bold text-[#f6d06b]">{m.level}</div>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-[#0284c7]/80 font-ca-hud text-[10px] font-bold text-white">
                        {m.winRate} thắng
                      </span>
                    </div>
                  </div>
                  <div className="p-3 text-xs text-[#cbd5e1] flex justify-between font-ca-hud">
                    <span>Tổng trận: {m.matches}</span>
                    <span className="text-[#7dd3fc]">Thông thạo cao</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'titles' && (
            <div className="ca-glass-panel ca-chamfer-md p-4">
              <div className="font-ca-display text-sm font-bold ca-gold-text mb-3">
                CHỌN DANH HIỆU HIỂN THỊ
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {TITLES.map((title) => {
                  const active = profile.selectedTitle === title;
                  return (
                    <button
                      key={title}
                      type="button"
                      onClick={() => {
                        onSelectTitle(title);
                        setToast(`Đã trang bị danh hiệu "${title}"`);
                        window.setTimeout(() => setToast(null), 2000);
                      }}
                      className={`ca-chamfer-sm p-3 border text-left transition-colors cursor-pointer flex items-center justify-between ${
                        active
                          ? 'bg-[#f6d06b]/20 border-[#fff1b8] text-[#fff8d6]'
                          : 'bg-[#071029]/85 border-white/15 text-[#cbd5e1] hover:border-[#f6d06b]/55'
                      }`}
                    >
                      <span className="font-ca-display text-xs font-bold">{title}</span>
                      {active && <Check className="w-4 h-4 text-[#f6d06b]" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      <CelestialToast message={toast} onClose={() => setToast(null)} />
    </div>
  );
}
