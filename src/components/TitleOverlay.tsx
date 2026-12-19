import { useMemo, useState } from 'react';
import { Shield, Sparkles, Swords } from 'lucide-react';
import {
  getHeroSpec,
  PLAYABLE_HERO_ORDER,
} from '../catalog/tanks/registry';
import { ZORO_SKINS } from '../catalog/zoroCatalog';
import { formatKeyCodeLabel, type KeyBindings } from '../game/keybindings';
import { computeHeroRadarStats, type Currencies } from '../game/mobaProfile';
import { getHeroStaticPreviewUrl } from '../game/screenState';
import type { GameMode, HeroId, ZoroSkinId } from '../game/types';
import { HeroPortrait } from './HeroPortrait';
import { CelestialPageHeader } from './celestial/CelestialPrimitives';

interface TitleOverlayProps {
  selectedHero: HeroId;
  selectedSkin: ZoroSkinId;
  selectedMode: GameMode;
  selectedBotHero: HeroId;
  keyBindings: KeyBindings;
  currencies: Currencies;
  onSelectHero: (heroId: HeroId, zoroSkin?: ZoroSkinId) => void;
  onSelectMode: (mode: GameMode) => void;
  onSelectBotHero: (botHero: HeroId) => void;
  onBackToLobby: () => void;
  onOpenShop: () => void;
  onStart: () => void;
}

type SkillTabKey = 'P' | 'Q' | 'E' | 'R';

export function TitleOverlay({
  selectedHero,
  selectedSkin,
  selectedMode,
  selectedBotHero,
  keyBindings,
  currencies,
  onSelectHero,
  onSelectMode,
  onSelectBotHero,
  onBackToLobby,
  onOpenShop,
  onStart,
}: TitleOverlayProps) {
  const [bgFailed, setBgFailed] = useState(false);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [activeSkillKey, setActiveSkillKey] = useState<SkillTabKey>('Q');

  const heroSpec = getHeroSpec(selectedHero);
  const botSpec = getHeroSpec(selectedBotHero);
  const radar = useMemo(() => computeHeroRadarStats(heroSpec), [heroSpec]);

  const previewUrl = getHeroStaticPreviewUrl(selectedHero);

  const skillEntries: {
    slot: SkillTabKey;
    keyLabel: string;
    name: string;
    cooldown: string;
    cost: string;
    color: string;
    iconUrl?: string;
    description: string;
  }[] = [
    {
      slot: 'P',
      keyLabel: 'NT',
      name: heroSpec.passiveName,
      cooldown: 'Nội tại',
      cost: 'Miễn phí',
      color: '#f6d06b',
      iconUrl: heroSpec.avatarUrl,
      description: heroSpec.passiveSummary,
    },
    {
      slot: 'Q',
      keyLabel: formatKeyCodeLabel(keyBindings.skillQ),
      name: heroSpec.skills.q.name,
      cooldown: heroSpec.skills.q.cooldownLabel,
      cost: heroSpec.skills.q.costLabel,
      color: heroSpec.skills.q.color,
      iconUrl: heroSpec.skills.q.iconUrl,
      description: heroSpec.skills.q.description,
    },
    {
      slot: 'E',
      keyLabel: formatKeyCodeLabel(keyBindings.skillE),
      name: heroSpec.skills.e.name,
      cooldown: heroSpec.skills.e.cooldownLabel,
      cost: heroSpec.skills.e.costLabel,
      color: heroSpec.skills.e.color,
      iconUrl: heroSpec.skills.e.iconUrl,
      description: heroSpec.skills.e.description,
    },
    {
      slot: 'R',
      keyLabel: formatKeyCodeLabel(keyBindings.skillR),
      name: heroSpec.skills.r.name,
      cooldown: heroSpec.skills.r.cooldownLabel,
      cost: heroSpec.skills.r.costLabel,
      color: heroSpec.skills.r.color,
      iconUrl: heroSpec.skills.r.iconUrl,
      description: heroSpec.skills.r.description,
    },
  ];

  const activeSkill =
    skillEntries.find((s) => s.slot === activeSkillKey) ?? skillEntries[1];

  // Radar polygon points (center 90,90, radius 64)
  const axes = [
    { label: 'Công', value: radar.offense },
    { label: 'Thủ', value: radar.durability },
    { label: 'Phép', value: radar.ability },
    { label: 'Cơ động', value: radar.mobility },
    { label: 'Tầm', value: radar.range },
  ];
  const valuePoly = axes
    .map((a, idx) => {
      const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / axes.length;
      const r = 56 * (a.value / 100);
      return `${(90 + Math.cos(angle) * r).toFixed(1)},${(86 + Math.sin(angle) * r).toFixed(1)}`;
    })
    .join(' ');
  const outerRing = axes
    .map((_, idx) => {
      const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / axes.length;
      return `${(90 + Math.cos(angle) * 56).toFixed(1)},${(86 + Math.sin(angle) * 56).toFixed(1)}`;
    })
    .join(' ');
  const midRing = axes
    .map((_, idx) => {
      const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / axes.length;
      return `${(90 + Math.cos(angle) * 32).toFixed(1)},${(86 + Math.sin(angle) * 32).toFixed(1)}`;
    })
    .join(' ');

  return (
    <div
      data-testid="title-overlay"
      className="fixed inset-0 z-10 overflow-hidden bg-[#060918] text-[#f8f5ec] font-ca-body select-none flex flex-col"
    >
      {/* Full-bleed Hero Stage Background (Zero 3D / Zero canvas) */}
      {!bgFailed && (
        <img
          src="/ui/celestial/heroes/bg.jpg"
          alt="Hero Details Stage"
          onError={() => setBgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover object-center opacity-55 z-0"
        />
      )}
      <div
        aria-hidden="true"
        className="absolute inset-0 z-[1] pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, rgba(6,9,24,0.92) 0%, rgba(6,9,24,0.38) 38%, rgba(6,9,24,0.32) 62%, rgba(6,9,24,0.92) 100%), linear-gradient(180deg, rgba(6,9,24,0.75) 0%, rgba(6,9,24,0.12) 25%, rgba(6,9,24,0.18) 70%, rgba(6,9,24,0.95) 100%)',
        }}
      />

      {/* Top Header */}
      <CelestialPageHeader
        title="ANH HÙNG & KỸ NĂNG"
        subtitle="Chọn chiến binh · Ngoại trang · Chế độ đấu"
        onBack={onBackToLobby}
        backTestId="select-back-lobby-btn"
        currencies={currencies}
        onAddCurrency={onOpenShop}
      />

      {/* Main 3-Column Stage */}
      <div className="relative z-20 flex-1 min-h-0 overflow-y-auto lg:overflow-hidden ca-scrollbar px-3 sm:px-6 pb-2 flex flex-col justify-between gap-3">
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[290px_1fr_340px] gap-3 sm:gap-4 items-center">
          {/* LEFT: Hero Identity + Radar Stat Chart + Mode */}
          <div className="flex flex-col gap-3 min-w-0">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#0284c7]/30 border border-[#38bdf8]/60 text-[10px] font-ca-hud font-bold uppercase tracking-[0.14em] text-[#bae6fd] mb-1.5">
                <Shield className="w-3 h-3 text-[#f6d06b]" />
                {heroSpec.roleLabel}
              </div>
              <h2
                data-testid="selected-hero-name"
                className="font-ca-display text-2xl sm:text-3xl font-extrabold tracking-wide text-white leading-tight drop-shadow"
              >
                {heroSpec.name}
              </h2>
              <div className="font-ca-hud text-xs font-semibold text-[#f6d06b] mt-0.5">
                {heroSpec.title}
              </div>
              <p className="mt-1.5 text-[11px] sm:text-xs text-[#cbd5e1]/90 leading-relaxed line-clamp-2">
                {heroSpec.introBark}
              </p>
            </div>

            {/* Combat Attribute Radar Chart */}
            <div className="ca-glass-panel ca-chamfer-sm px-3 py-2 flex items-center gap-2">
              <svg viewBox="0 0 180 172" className="w-32 h-32 sm:w-36 sm:h-36 shrink-0" aria-label="Biểu đồ thuộc tính tướng">
                <polygon points={outerRing} fill="rgba(14,28,64,0.45)" stroke="rgba(246,208,107,0.35)" strokeWidth="1" />
                <polygon points={midRing} fill="none" stroke="rgba(246,208,107,0.2)" strokeWidth="1" />
                {axes.map((a, idx) => {
                  const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / axes.length;
                  const x2 = 90 + Math.cos(angle) * 56;
                  const y2 = 86 + Math.sin(angle) * 56;
                  const lx = 90 + Math.cos(angle) * 73;
                  const ly = 86 + Math.sin(angle) * 70;
                  return (
                    <g key={a.label}>
                      <line x1="90" y1="86" x2={x2} y2={y2} stroke="rgba(148,163,184,0.25)" strokeWidth="1" />
                      <text
                        x={lx}
                        y={ly + 3}
                        textAnchor="middle"
                        fill="#dbeafe"
                        fontSize="9.5"
                        fontWeight="700"
                        className="font-ca-hud"
                      >
                        {a.label}
                      </text>
                    </g>
                  );
                })}
                <polygon
                  points={valuePoly}
                  fill="rgba(56,189,248,0.32)"
                  stroke="#38bdf8"
                  strokeWidth="2"
                />
                {axes.map((a, idx) => {
                  const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / axes.length;
                  const r = 56 * (a.value / 100);
                  return (
                    <circle
                      key={`dot-${a.label}`}
                      cx={90 + Math.cos(angle) * r}
                      cy={86 + Math.sin(angle) * r}
                      r="3"
                      fill="#fff1b8"
                      stroke="#38bdf8"
                      strokeWidth="1"
                    />
                  );
                })}
              </svg>

              <div className="flex-1 min-w-0 flex flex-col gap-1 text-[11px] font-ca-hud tabular-nums">
                <div className="flex justify-between">
                  <span className="text-[#94a3b8]">HP</span>
                  <span className="font-bold text-emerald-300">{heroSpec.baseHp}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#94a3b8]">MP</span>
                  <span className="font-bold text-sky-300">{heroSpec.baseMana}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#94a3b8]">AD / AP</span>
                  <span className="font-bold text-[#fff1b8]">
                    {heroSpec.baseAd} / {heroSpec.baseAp}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#94a3b8]">Tốc độ</span>
                  <span className="font-bold text-white">{heroSpec.speed}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#94a3b8]">Tầm đánh</span>
                  <span className="font-bold text-[#bae6fd]">{heroSpec.attackRange}</span>
                </div>
              </div>
            </div>

            {/* Mode Selector */}
            <div className="ca-glass-panel ca-chamfer-sm p-2.5">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  data-testid="mode-pve-btn"
                  onClick={() => onSelectMode('pve')}
                  className={`py-1.5 rounded text-xs font-ca-hud font-bold cursor-pointer border transition-colors ${
                    selectedMode === 'pve'
                      ? 'bg-[#0284c7]/40 border-[#38bdf8] text-white'
                      : 'bg-[#060c1f] border-white/10 text-[#94a3b8] hover:border-white/30'
                  }`}
                >
                  Trường Luyện
                </button>
                <button
                  type="button"
                  data-testid="mode-pvp-btn"
                  onClick={() => onSelectMode('pvp')}
                  className={`py-1.5 rounded text-xs font-ca-hud font-bold cursor-pointer border transition-colors ${
                    selectedMode === 'pvp'
                      ? 'bg-[#be123c]/45 border-[#fb7185] text-white'
                      : 'bg-[#060c1f] border-white/10 text-[#94a3b8] hover:border-white/30'
                  }`}
                >
                  PvP 1v1
                </button>
              </div>
              {selectedMode === 'pvp' && (
                <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-[#fda4af] font-ca-hud font-bold shrink-0">
                    Bot: {botSpec.name}
                  </span>
                  <select
                    aria-label="Chọn tướng Bot đối thủ"
                    value={selectedBotHero}
                    onChange={(e) => onSelectBotHero(e.target.value as HeroId)}
                    className="flex-1 min-w-0 rounded bg-[#070f24] border border-[#fb7185]/45 px-2 py-1 text-[11px] font-semibold text-white outline-none"
                  >
                    {PLAYABLE_HERO_ORDER.map((id) => (
                      <option key={id} value={id}>
                        {getHeroSpec(id).name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* CENTER: Hero Static Spotlight + Pedestal */}
          <div className="flex flex-col items-center justify-center relative py-2">
            <div className="relative flex flex-col items-center justify-center">
              <div
                aria-hidden="true"
                className="w-52 h-52 sm:w-64 sm:h-64 rounded-full blur-3xl opacity-35 absolute"
                style={{ backgroundColor: heroSpec.accent }}
              />
              {previewFailed ? (
                <HeroPortrait
                  heroId={selectedHero}
                  zoroSkin={selectedSkin}
                  className="relative z-10 w-36 h-36 sm:w-48 sm:h-48 drop-shadow-[0_16px_32px_rgba(0,0,0,0.85)]"
                />
              ) : (
                <img
                  key={`${selectedHero}-${selectedSkin}`}
                  src={previewUrl}
                  alt={heroSpec.name}
                  onError={() => setPreviewFailed(true)}
                  className="relative z-10 h-44 sm:h-56 md:h-64 w-auto object-contain [image-rendering:pixelated] drop-shadow-[0_20px_34px_rgba(0,0,0,0.85)] ca-float"
                />
              )}
              {/* Glowing Arcane Pedestal */}
              <div
                aria-hidden="true"
                className="w-44 sm:w-60 h-6 -mt-3 rounded-[100%] border border-[#f6d06b]/60 bg-gradient-to-b from-[#38bdf8]/25 to-[#060918]/80 shadow-[0_0_24px_rgba(56,189,248,0.45)]"
              />
            </div>

            {/* Zoro Skin Selector (if Zoro selected) */}
            {selectedHero === 'zoro' && (
              <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
                {Object.values(ZORO_SKINS).map((skin) => {
                  const active = selectedSkin === skin.id;
                  return (
                    <button
                      key={skin.id}
                      type="button"
                      onClick={() => onSelectHero('zoro', skin.id)}
                      className={`px-2.5 py-1 rounded-full border text-[10px] font-ca-hud font-bold cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#f6d06b]/25 border-[#fff1b8] text-[#fff8d6]'
                          : 'bg-[#070f24]/80 border-white/15 text-[#b8c7dc] hover:border-[#f6d06b]/55'
                      }`}
                    >
                      {skin.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* RIGHT: Jeweled Skill Arc + Active Tooltip Pill + CTA */}
          <div className="flex flex-col gap-3 min-w-0">
            <div className="ca-glass-panel ca-chamfer-md p-3.5 sm:p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-ca-hud text-[11px] font-bold uppercase tracking-[0.16em] text-[#f6d06b]">
                  <Sparkles className="w-3.5 h-3.5" />
                  BỘ KỸ NĂNG
                </div>
                <span className="font-ca-hud text-[10px] font-bold text-[#7dd3fc] uppercase">
                  Bấm để xem chi tiết
                </span>
              </div>

              {/* 4 Jeweled Skill Sockets */}
              <div className="flex items-center justify-between gap-2">
                {skillEntries.map((sk) => {
                  const active = sk.slot === activeSkill.slot;
                  return (
                    <button
                      key={sk.slot}
                      type="button"
                      onClick={() => setActiveSkillKey(sk.slot)}
                      aria-label={`Kỹ năng ${sk.keyLabel}: ${sk.name}`}
                      className={`group relative w-14 h-14 sm:w-16 sm:h-16 rounded-full p-1 transition-all cursor-pointer shrink-0 ${
                        active
                          ? 'bg-gradient-to-b from-[#fff1b8] via-[#f6d06b] to-[#b98524] shadow-[0_0_20px_rgba(246,208,107,0.65)] scale-105'
                          : 'bg-[#172852] border border-[#f6d06b]/45 hover:border-[#fff1b8]'
                      }`}
                    >
                      <div className="w-full h-full rounded-full overflow-hidden bg-[#060c1e] flex items-center justify-center">
                        {sk.iconUrl ? (
                          <img
                            src={sk.iconUrl}
                            alt={sk.name}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="font-ca-display text-sm font-bold text-white">
                            {sk.keyLabel}
                          </span>
                        )}
                      </div>
                      <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-1.5 py-0.2 rounded bg-[#070f24] border border-[#f6d06b]/80 font-ca-hud text-[9px] font-bold text-[#fff1b8]">
                        {sk.keyLabel}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Active Skill Tooltip Pill */}
              <div className="rounded-lg border border-[#38bdf8]/40 bg-[#050c20]/90 p-3 min-h-[108px]">
                <div className="flex items-start justify-between gap-2 mb-1">
                  <div className="font-ca-display text-xs sm:text-sm font-bold text-[#fff8d6] leading-snug">
                    {activeSkill.name}
                  </div>
                  <span className="px-2 py-0.5 rounded bg-[#0284c7]/30 border border-[#38bdf8]/50 font-ca-hud text-[10px] font-bold text-[#bae6fd] whitespace-nowrap shrink-0">
                    {activeSkill.cooldown}
                  </span>
                </div>
                <div className="text-[10px] font-ca-hud font-bold text-[#f6d06b] mb-1.5">
                  Tiêu hao: {activeSkill.cost}
                </div>
                <p className="text-[11px] sm:text-xs text-[#cbd5e1] leading-relaxed">
                  {activeSkill.description}
                </p>
              </div>

              {/* Action CTA */}
              <button
                type="button"
                data-testid="start-game-btn"
                onClick={onStart}
                className="ca-cta-gold ca-chamfer-sm w-full py-3 flex items-center justify-center gap-2 font-ca-display text-sm sm:text-base font-extrabold tracking-[0.12em] uppercase cursor-pointer"
              >
                <Swords className="w-4 h-4 sm:w-5 sm:h-5" />
                <span>{selectedMode === 'pvp' ? 'VÀO TRẬN PVP 1V1' : 'VÀO TRƯỜNG LUYỆN'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* BOTTOM: All 10 Playable Heroes Strip */}
        <div className="shrink-0 pb-1">
          <div className="flex items-center gap-2 overflow-x-auto ca-scrollbar py-1.5 px-1">
            {PLAYABLE_HERO_ORDER.map((heroId) => {
              const spec = getHeroSpec(heroId);
              const selected = heroId === selectedHero;
              return (
                <button
                  key={heroId}
                  type="button"
                  data-testid={`hero-card-${heroId}`}
                  onClick={() => {
                    setPreviewFailed(false);
                    onSelectHero(heroId);
                  }}
                  className={`group relative flex flex-col items-center shrink-0 w-[68px] sm:w-[82px] p-1 rounded-lg border transition-all cursor-pointer ${
                    selected
                      ? 'bg-gradient-to-b from-[#f6d06b]/30 to-[#0d1c44]/95 border-[#fff1b8] shadow-[0_0_16px_rgba(246,208,107,0.45)] -translate-y-0.5'
                      : 'bg-[#071029]/85 border-white/15 hover:border-[#f6d06b]/60'
                  }`}
                >
                  <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-md overflow-hidden border border-white/20 bg-[#050a18]">
                    <HeroPortrait
                      heroId={heroId}
                      zoroSkin={heroId === 'zoro' ? selectedSkin : undefined}
                      className="w-full h-full"
                    />
                  </div>
                  <span
                    className={`mt-1 text-[10px] font-ca-hud font-bold truncate w-full text-center ${
                      selected ? 'text-[#fff8d6]' : 'text-[#cbd5e1] group-hover:text-white'
                    }`}
                  >
                    {spec.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
