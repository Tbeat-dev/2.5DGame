import { useState } from 'react';
import { Crown, Gift, Plus, Shield, Star, Swords, Trophy } from 'lucide-react';
import {
  type MobaProfileState,
  RANKED_MILESTONES,
  type RankedMilestone,
} from '../../game/mobaProfile';
import type { HeroId, ZoroSkinId } from '../../game/types';
import { HeroPortrait } from '../HeroPortrait';
import { CelestialPageHeader, CelestialToast } from './CelestialPrimitives';

interface RankedScreenProps {
  playerName: string;
  selectedHero: HeroId;
  selectedSkin: ZoroSkinId;
  profile: MobaProfileState;
  onClaimMilestone: (milestone: RankedMilestone) => boolean;
  onStartRankedMatch: () => void;
  onOpenParty: () => void;
  onOpenShop: () => void;
  onBack: () => void;
}

const LEADERBOARD = [
  { rank: 1, name: 'Valkyrie_Z', guild: 'NOVA', stars: 48, img: '/ui/celestial/ranked/lb_2.jpg' },
  { rank: 2, name: 'Kaelen_SG', guild: 'AURA', stars: 42, img: '/ui/celestial/ranked/lb_3.jpg' },
  { rank: 3, name: 'Ignis_VN', guild: 'SOL', stars: 39, img: '/ui/celestial/ranked/lb_4.jpg' },
  { rank: 4, name: 'Aurelius', guild: 'SYLVAN', stars: 35, img: '/ui/celestial/ranked/lb_5.jpg' },
];

export function RankedScreen({
  playerName,
  selectedHero,
  selectedSkin,
  profile,
  onClaimMilestone,
  onStartRankedMatch,
  onOpenParty,
  onOpenShop,
  onBack,
}: RankedScreenProps) {
  const [queueMode, setQueueMode] = useState<'solo' | 'party'>('solo');
  const [toast, setToast] = useState<string | null>(null);

  const protectionPct = Math.round((profile.protectionPoints / profile.protectionMax) * 100);

  return (
    <div
      data-testid="ranked-screen"
      className="fixed inset-0 z-10 overflow-hidden bg-[#060918] text-[#f8f5ec] font-ca-body select-none flex flex-col"
    >
      <img
        src="/ui/celestial/ranked/bg.jpg"
        alt=""
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover object-center opacity-50 z-0"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 z-[1] pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(6,9,24,0.82) 0%, rgba(6,9,24,0.28) 42%, rgba(6,9,24,0.94) 100%)',
        }}
      />

      <CelestialPageHeader
        title="ĐẤU XẾP HẠNG"
        subtitle="Mùa 4: Tinh Quang Bất Diệt · Còn 24 ngày"
        onBack={onBack}
        currencies={profile.currencies}
        onAddCurrency={onOpenShop}
      />

      <div className="relative z-20 flex-1 min-h-0 overflow-y-auto ca-scrollbar px-3 sm:px-6 pb-4 flex flex-col justify-between gap-4">
        {/* Main Row: Left Rank Emblem | Right Leaderboard */}
        <div className="grid grid-cols-1 lg:grid-cols-[1.05fr_0.95fr] gap-4 items-center my-auto">
          {/* Left: Sculpted Rank Emblem + Stars + Protection Gauge */}
          <div className="ca-glass-panel ca-chamfer-md p-5 sm:p-6 flex flex-col items-center text-center">
            <div className="relative w-28 h-28 sm:w-36 sm:h-36 flex items-center justify-center mb-3">
              <div className="absolute inset-2 rotate-45 rounded-2xl bg-gradient-to-br from-[#38bdf8] via-[#4f46e5] to-[#c084fc] border-2 border-[#fff1b8] shadow-[0_0_40px_rgba(192,132,252,0.55)] ca-pulse-glow" />
              <div className="relative z-10 flex flex-col items-center">
                <Crown className="w-10 h-10 sm:w-12 sm:h-12 text-[#fff8d6] drop-shadow" />
                <span className="font-ca-display text-xs font-extrabold text-[#fff1b8] tracking-widest mt-1">
                  {profile.rankTier}
                </span>
              </div>
            </div>

            <div className="font-ca-display text-2xl sm:text-3xl font-extrabold ca-gold-text tracking-wider">
              {profile.rankName} {profile.rankTier}
            </div>
            <div className="text-xs font-ca-hud text-[#9ec5f0] mt-0.5 uppercase tracking-widest">
              Tỉ lệ thắng: {profile.winRatePct}% · {profile.totalMatches} trận mùa này
            </div>

            {/* 5 Star Slots */}
            <div className="flex items-center gap-2 mt-4">
              {Array.from({ length: profile.maxStars }).map((_, idx) => {
                const filled = idx < profile.stars;
                return (
                  <div
                    key={idx}
                    className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full border flex items-center justify-center ${
                      filled
                        ? 'bg-[#f6d06b]/25 border-[#fff1b8] shadow-[0_0_16px_rgba(246,208,107,0.65)]'
                        : 'bg-[#071029]/80 border-white/20'
                    }`}
                  >
                    <Star
                      className={`w-4 h-4 sm:w-5 sm:h-5 ${
                        filled ? 'text-[#fff1b8] fill-[#f6d06b]' : 'text-slate-600'
                      }`}
                    />
                  </div>
                );
              })}
            </div>

            {/* Rank Protection Gauge */}
            <div className="w-full max-w-sm mt-5">
              <div className="flex items-center justify-between text-[11px] font-ca-hud font-bold mb-1">
                <span className="inline-flex items-center gap-1 text-[#7dd3fc]">
                  <Shield className="w-3.5 h-3.5" />
                  ĐIỂM BẢO VỆ SAO
                </span>
                <span className="text-[#fff1b8] tabular-nums">
                  {profile.protectionPoints}/{profile.protectionMax}
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-[#060b1d] border border-[#38bdf8]/45 overflow-hidden">
                <div
                  className="h-full transition-all duration-300"
                  style={{
                    width: `${protectionPct}%`,
                    background: 'linear-gradient(90deg, #0284c7, #38bdf8, #f6d06b)',
                  }}
                />
              </div>
            </div>
          </div>

          {/* Right: Server Leaderboard */}
          <div className="ca-glass-panel ca-chamfer-md p-4 sm:p-5 flex flex-col gap-2.5">
            <div className="flex items-center justify-between border-b border-[#f6d06b]/25 pb-2.5">
              <div className="flex items-center gap-2">
                <Trophy className="w-4 h-4 text-[#f6d06b]" />
                <h2 className="font-ca-display text-sm sm:text-base font-bold ca-gold-text tracking-wider">
                  BẢNG XẾP HẠNG MÁY CHỦ
                </h2>
              </div>
              <span className="text-[10px] font-ca-hud font-bold text-[#9ec5f0] uppercase">
                Top Tinh Quang
              </span>
            </div>

            {LEADERBOARD.map((row) => (
              <div
                key={row.rank}
                className="rounded-lg border border-white/12 bg-[#07112b]/85 px-3 py-2 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-6 h-6 rounded-full font-ca-display text-xs font-extrabold flex items-center justify-center shrink-0 ${
                      row.rank === 1
                        ? 'bg-[#f6d06b] text-[#1c1002]'
                        : row.rank === 2
                        ? 'bg-slate-300 text-slate-900'
                        : row.rank === 3
                        ? 'bg-amber-700 text-amber-100'
                        : 'bg-white/10 text-[#cbd5e1]'
                    }`}
                  >
                    {row.rank}
                  </span>
                  <img
                    src={row.img}
                    alt={row.name}
                    className="w-9 h-9 rounded-md object-cover object-top border border-[#f6d06b]/45 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-white truncate">{row.name}</div>
                    <div className="text-[10px] font-ca-hud font-bold text-[#7dd3fc]">[{row.guild}]</div>
                  </div>
                </div>
                <div className="font-ca-hud text-xs sm:text-sm font-bold text-[#fff1b8] tabular-nums shrink-0">
                  {row.stars} ★
                </div>
              </div>
            ))}

            {/* Player rank highlight */}
            <div className="rounded-lg border border-[#38bdf8]/60 bg-[#0284c7]/20 px-3 py-2 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-6 h-6 rounded-full bg-[#38bdf8]/30 font-ca-hud text-[10px] font-bold text-[#bae6fd] flex items-center justify-center shrink-0">
                  #18
                </span>
                <HeroPortrait
                  heroId={selectedHero}
                  zoroSkin={selectedSkin}
                  className="w-9 h-9 rounded-md border border-[#38bdf8] shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold text-white truncate">
                    {playerName} (Bạn)
                  </div>
                  <div className="text-[10px] font-ca-hud font-bold text-[#fff1b8]">
                    [{profile.guildTag}] {profile.rankName} {profile.rankTier}
                  </div>
                </div>
              </div>
              <div className="font-ca-hud text-xs sm:text-sm font-bold text-[#fff8d6] shrink-0">
                {profile.stars} ★
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Row: Milestones Ribbon | Party Slots + Matchmaking CTA */}
        <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_0.8fr] gap-4 items-end">
          {/* Season Milestone Rewards */}
          <div className="ca-glass-panel ca-chamfer-sm p-3.5">
            <div className="flex items-center gap-1.5 font-ca-hud text-[11px] font-bold uppercase tracking-wider text-[#f6d06b] mb-2.5">
              <Gift className="w-3.5 h-3.5" />
              MỐC THƯỞNG MÙA 4 ({profile.totalMatches} trận)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {RANKED_MILESTONES.map((ms) => {
                const claimed = profile.claimedMilestones.includes(ms.id);
                const unlocked = profile.totalMatches >= ms.targetMatches;
                return (
                  <button
                    key={ms.id}
                    type="button"
                    data-testid={`milestone-${ms.id}`}
                    disabled={claimed || !unlocked}
                    onClick={() => {
                      const ok = onClaimMilestone(ms);
                      if (ok) {
                        setToast(`Đã nhận thưởng mốc ${ms.label}: ${ms.rewardLabel}!`);
                        window.setTimeout(() => setToast(null), 2400);
                      }
                    }}
                    className={`rounded-md border p-2 text-center transition-colors ${
                      claimed
                        ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200 cursor-default'
                        : unlocked
                        ? 'bg-[#f6d06b]/20 border-[#fff1b8] text-[#fff8d6] hover:bg-[#f6d06b]/35 cursor-pointer'
                        : 'bg-[#070f24]/80 border-white/10 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    <div className="font-ca-hud text-[10px] font-bold uppercase">{ms.requirement}</div>
                    <div className="text-[11px] font-bold mt-0.5">{ms.rewardLabel}</div>
                    <div className="text-[9px] font-ca-hud uppercase mt-0.5 opacity-90">
                      {claimed ? 'Đã nhận' : unlocked ? 'Bấm nhận' : 'Chưa mở'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Party Slots + Matchmaking CTA */}
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <div className="w-9 h-9 rounded-md border-2 border-[#f6d06b] overflow-hidden">
                  <HeroPortrait heroId={selectedHero} zoroSkin={selectedSkin} className="w-full h-full" />
                </div>
                {[2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-label={`Mời đồng đội ${n}`}
                    onClick={onOpenParty}
                    className="w-9 h-9 rounded-md border border-dashed border-[#38bdf8]/55 bg-[#081530]/75 flex items-center justify-center text-[#7dd3fc] hover:border-[#fff1b8] hover:text-white cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                ))}
              </div>
              <div className="flex rounded-md overflow-hidden border border-white/15 bg-[#060c1f]">
                <button
                  type="button"
                  onClick={() => setQueueMode('solo')}
                  className={`px-2.5 py-1.5 text-[10px] font-ca-hud font-bold uppercase cursor-pointer ${
                    queueMode === 'solo' ? 'bg-[#0284c7] text-white' : 'text-[#94a3b8]'
                  }`}
                >
                  Đơn
                </button>
                <button
                  type="button"
                  onClick={() => setQueueMode('party')}
                  className={`px-2.5 py-1.5 text-[10px] font-ca-hud font-bold uppercase cursor-pointer ${
                    queueMode === 'party' ? 'bg-[#0284c7] text-white' : 'text-[#94a3b8]'
                  }`}
                >
                  Tổ đội
                </button>
              </div>
            </div>

            <button
              type="button"
              data-testid="ranked-start-btn"
              onClick={onStartRankedMatch}
              className="ca-cta-gold ca-chamfer-sm w-full py-3 flex items-center justify-center gap-2 font-ca-display text-sm sm:text-base font-extrabold tracking-[0.14em] uppercase cursor-pointer"
            >
              <Swords className="w-5 h-5" />
              TÌM TRẬN XẾP HẠNG
            </button>
          </div>
        </div>
      </div>

      <CelestialToast message={toast} onClose={() => setToast(null)} />
    </div>
  );
}
