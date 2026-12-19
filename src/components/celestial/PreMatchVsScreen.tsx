import { useState } from 'react';
import { Shield, Swords, UserPlus } from 'lucide-react';
import { getHeroSpec } from '../../catalog/tanks/registry';
import { getHeroStaticPreviewUrl } from '../../game/screenState';
import type { GameMode, HeroId, ZoroSkinId } from '../../game/types';
import type { WorldLoadProgress } from '../../render3d/WorldRenderer';
import { HeroPortrait } from '../HeroPortrait';
import { CelestialCornerFrame } from './CelestialPrimitives';

interface PreMatchVsScreenProps {
  playerName: string;
  playerRank: string;
  selectedHero: HeroId;
  selectedSkin: ZoroSkinId;
  selectedMode: GameMode;
  selectedBotHero: HeroId;
  progress: WorldLoadProgress;
  ready: boolean;
  error: string | null;
  onRetry: () => void;
  onCancel?: () => void;
}

export function PreMatchVsScreen({
  playerName,
  playerRank,
  selectedHero,
  selectedSkin,
  selectedMode,
  selectedBotHero,
  progress,
  ready,
  error,
  onRetry,
  onCancel,
}: PreMatchVsScreenProps) {
  const [bgFailed, setBgFailed] = useState(false);
  const [allyImgErr, setAllyImgErr] = useState(false);
  const [enemyImgErr, setEnemyImgErr] = useState(false);

  if (ready) return null;

  const allySpec = getHeroSpec(selectedHero);
  const enemySpec = getHeroSpec(selectedBotHero);
  const clampedPercent = Math.max(0, Math.min(100, Math.round(progress.percent)));
  const isPvp = selectedMode === 'pvp';

  const modeTitle = isPvp ? 'ĐẤU 1V1 TRỰC DIỆN' : 'TRƯỜNG LUYỆN';
  const modeSub = isPvp ? 'CELESTIAL DUEL · SYLVAN SANCTUM' : 'Luyện Chiêu & Kiểm Tra Sát Thương';

  return (
    <div
      data-testid="prematch-vs-screen"
      className="fixed inset-0 z-40 overflow-hidden bg-[#060918] text-[#f8f5ec] font-ca-body select-none flex flex-col justify-between"
      role="status"
      aria-live="polite"
      aria-label="Màn hình chờ vào trận VS"
    >
      {/* Split Celestial vs Crimson Sky */}
      {!bgFailed && (
        <img
          src="/ui/celestial/vs/bg.jpg"
          alt="Celestial vs Crimson Battle Sky"
          onError={() => setBgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover object-center z-0"
        />
      )}
      <div
        aria-hidden="true"
        className="absolute inset-0 z-[1]"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(8,12,28,0.12) 0%, rgba(6,9,24,0.68) 65%, rgba(4,7,18,0.94) 100%)',
        }}
      />
      <CelestialCornerFrame />

      {/* Top Tournament Crest */}
      <div className="relative z-20 flex flex-col items-center pt-5 sm:pt-7 px-4">
        <div className="ca-glass-pill ca-chamfer-sm px-7 sm:px-10 py-2 text-center border-[#f6d06b]/65">
          <div className="font-ca-display text-sm sm:text-lg font-extrabold tracking-[0.18em] ca-gold-text">
            {modeTitle}
          </div>
          <div className="font-ca-hud text-[10px] font-bold tracking-[0.2em] text-[#a9cbef] uppercase">
            {modeSub}
          </div>
        </div>
      </div>

      {/* Face-off Arena Grid */}
      <div className="relative z-20 flex-1 flex items-center justify-center px-3 sm:px-6 md:px-10 py-3 min-h-0">
        <div className="w-full max-w-6xl grid grid-cols-[1fr_auto_1fr] lg:grid-cols-[0.6fr_1.15fr_auto_1.15fr_0.6fr] gap-2.5 sm:gap-4 items-center">
          {/* 4 Reserved Ally Slots (Desktop) */}
          <div className="hidden lg:flex flex-col gap-2.5">
            {[2, 3, 4, 5].map((slot) => (
              <div
                key={`ally-slot-${slot}`}
                className="h-16 rounded-lg border border-dashed border-[#38bdf8]/35 bg-[#081530]/65 backdrop-blur-sm flex items-center justify-center gap-2 text-[#7dd3fc]/60"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span className="font-ca-hud text-[10px] font-bold uppercase tracking-widest">
                  Đồng Đội {slot}
                </span>
              </div>
            ))}
          </div>

          {/* Ally Hero Spotlight Card */}
          <div className="relative h-[280px] sm:h-[360px] md:h-[400px] ca-chamfer-md overflow-hidden border-2 border-[#38bdf8]/80 bg-gradient-to-b from-[#0b1f48]/95 via-[#08142e]/95 to-[#050b1d] shadow-[0_0_40px_rgba(56,189,248,0.28)] flex flex-col justify-between">
            <img
              src="/ui/celestial/vs/ally_sample.jpg"
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover object-top opacity-35"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#050a1b] via-[#07112b]/45 to-transparent" />

            {/* Top Badges */}
            <div className="relative z-10 flex items-center justify-between gap-1.5 p-2 sm:p-3">
              <span className="px-1.5 sm:px-2 py-0.5 rounded bg-[#0284c7]/80 border border-[#7dd3fc]/70 font-ca-hud text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-white whitespace-nowrap">
                {playerRank}
              </span>
              <span className="px-1.5 sm:px-2 py-0.5 rounded bg-[#07152e]/85 border border-[#f6d06b]/50 font-ca-hud text-[9px] sm:text-[10px] font-bold text-[#fff1b8] tabular-nums shrink-0">
                {clampedPercent}%
              </span>
            </div>

            {/* Hero Sprite Preview */}
            <div className="relative z-10 flex-1 flex items-center justify-center p-2">
              {allyImgErr ? (
                <HeroPortrait
                  heroId={selectedHero}
                  zoroSkin={selectedSkin}
                  className="w-24 h-24 sm:w-32 sm:h-32 drop-shadow-[0_12px_24px_rgba(0,0,0,0.8)]"
                />
              ) : (
                <img
                  src={getHeroStaticPreviewUrl(selectedHero)}
                  alt={allySpec.name}
                  onError={() => setAllyImgErr(true)}
                  className="h-28 sm:h-48 w-auto object-contain [image-rendering:pixelated] drop-shadow-[0_12px_28px_rgba(56,189,248,0.45)]"
                />
              )}
            </div>

            {/* Bottom Info */}
            <div className="relative z-10 p-3 sm:p-4 text-center">
              <div className="font-ca-display text-sm sm:text-xl font-bold text-white tracking-wide truncate">
                {allySpec.name}
              </div>
              <div className="font-ca-hud text-[10px] sm:text-xs font-semibold text-[#7dd3fc] uppercase tracking-wider truncate">
                {allySpec.roleLabel}
              </div>
              <div className="mt-1.5 pt-1.5 border-t border-white/15 flex items-center justify-center gap-1.5">
                <Shield className="w-3 h-3 text-[#f6d06b]" />
                <span className="text-[11px] sm:text-xs font-semibold text-[#fff1b8] truncate">
                  {playerName || 'Chiến Binh'}
                </span>
              </div>
            </div>
          </div>

          {/* Center Glowing VS Crest */}
          <div className="flex flex-col items-center justify-center px-1 sm:px-3">
            <div className="relative w-14 h-14 sm:w-24 sm:h-24 flex items-center justify-center">
              <div className="absolute inset-0 rotate-45 rounded-lg border-2 border-[#f6d06b]/70 bg-[#0b1024]/85 shadow-[0_0_32px_rgba(246,208,107,0.55),inset_0_0_18px_rgba(251,55,88,0.4)] ca-pulse-glow" />
              <div className="relative z-10 font-ca-display text-2xl sm:text-4xl font-extrabold italic ca-gold-text drop-shadow-[0_0_16px_rgba(246,208,107,0.85)] pr-0.5">
                VS
              </div>
            </div>
            <Swords className="w-4 h-4 sm:w-5 sm:h-5 text-[#fb7185] mt-3 sm:mt-4 opacity-90" />
          </div>

          {/* Enemy Hero / Dummy Spotlight Card */}
          <div className="relative h-[280px] sm:h-[360px] md:h-[400px] ca-chamfer-md overflow-hidden border-2 border-[#fb3758]/80 bg-gradient-to-b from-[#3b0c22]/95 via-[#210917]/95 to-[#0d0610] shadow-[0_0_40px_rgba(251,55,88,0.28)] flex flex-col justify-between">
            <img
              src="/ui/celestial/vs/enemy_sample.jpg"
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover object-top opacity-35"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0d050c] via-[#1c0814]/45 to-transparent" />

            {/* Top Badges */}
            <div className="relative z-10 flex items-center justify-between gap-1.5 p-2 sm:p-3">
              <span className="px-1.5 sm:px-2 py-0.5 rounded bg-[#be123c]/85 border border-[#fda4af]/65 font-ca-hud text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-white whitespace-nowrap">
                {isPvp ? 'AI BOT' : 'LUYỆN TẬP'}
              </span>
              <span className="px-1.5 sm:px-2 py-0.5 rounded bg-[#1b0812]/85 border border-[#fb7185]/50 font-ca-hud text-[9px] sm:text-[10px] font-bold text-[#fecdd3] tabular-nums shrink-0">
                {clampedPercent}%
              </span>
            </div>

            {/* Enemy Sprite Preview */}
            <div className="relative z-10 flex-1 flex items-center justify-center p-2">
              {enemyImgErr ? (
                <HeroPortrait
                  heroId={selectedBotHero}
                  className="w-24 h-24 sm:w-32 sm:h-32 drop-shadow-[0_12px_24px_rgba(0,0,0,0.8)]"
                />
              ) : (
                <img
                  src={getHeroStaticPreviewUrl(selectedBotHero)}
                  alt={isPvp ? enemySpec.name : 'Hình Nhân Tập Luyện'}
                  onError={() => setEnemyImgErr(true)}
                  className="h-28 sm:h-48 w-auto object-contain [image-rendering:pixelated] drop-shadow-[0_12px_28px_rgba(251,55,88,0.45)]"
                />
              )}
            </div>

            {/* Bottom Info */}
            <div className="relative z-10 p-3 sm:p-4 text-center">
              <div className="font-ca-display text-sm sm:text-xl font-bold text-white tracking-wide truncate">
                {isPvp ? enemySpec.name : 'Hình Nhân'}
              </div>
              <div className="font-ca-hud text-[10px] sm:text-xs font-semibold text-[#fda4af] uppercase tracking-wider truncate">
                {isPvp ? enemySpec.roleLabel : 'Mục Tiêu Thử Nghiệm'}
              </div>
              <div className="mt-1.5 pt-1.5 border-t border-white/15 flex items-center justify-center gap-1.5">
                <Swords className="w-3 h-3 text-[#fb7185] shrink-0" />
                <span className="text-[11px] sm:text-xs font-semibold text-[#fecdd3] whitespace-nowrap">
                  {isPvp ? 'Đối Thủ Máy' : 'Bù Nhìn Đấu'}
                </span>
              </div>
            </div>
          </div>

          {/* 4 Reserved Enemy Slots (Desktop) */}
          <div className="hidden lg:flex flex-col gap-2.5">
            {[2, 3, 4, 5].map((slot) => (
              <div
                key={`enemy-slot-${slot}`}
                className="h-16 rounded-lg border border-dashed border-[#fb3758]/35 bg-[#200816]/65 backdrop-blur-sm flex items-center justify-center gap-2 text-[#fda4af]/60"
              >
                <Swords className="w-3.5 h-3.5" />
                <span className="font-ca-hud text-[10px] font-bold uppercase tracking-widest">
                  Đối Thủ {slot}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Status Bar */}
      <div className="relative z-20 px-4 sm:px-10 pb-5 sm:pb-7">
        {error ? (
          <div className="ca-glass-panel ca-chamfer-sm max-w-lg mx-auto p-4 text-center border-rose-400/55">
            <p className="text-xs text-rose-200 mb-3">{error}</p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={onRetry}
                className="ca-cta-gold ca-chamfer-sm px-6 py-2 text-xs font-ca-display font-bold uppercase cursor-pointer"
              >
                Thử Lại
              </button>
              {onCancel && (
                <button
                  type="button"
                  onClick={onCancel}
                  className="ca-glass-pill ca-chamfer-sm px-5 py-2 text-xs font-ca-hud font-bold uppercase text-[#dbeafe] cursor-pointer"
                >
                  Về Sảnh
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="max-w-3xl mx-auto">
            <div className="flex items-center justify-between text-xs mb-1.5 px-1">
              <span className="font-ca-hud font-semibold tracking-wider text-[#dbeafe] truncate">
                {progress.stageLabel || 'Đang khởi tạo đấu trường 3D...'}
              </span>
              <span className="font-ca-display font-bold ca-gold-text tabular-nums shrink-0 ml-3">
                {clampedPercent}%
              </span>
            </div>
            <div className="relative h-2.5 rounded-full bg-[#060a1b]/90 border border-[#f6d06b]/60 overflow-hidden">
              <div
                className="h-full transition-all duration-200 ease-out ca-shimmer"
                style={{
                  width: `${Math.max(5, clampedPercent)}%`,
                  background:
                    'linear-gradient(90deg, #38bdf8 0%, #f6d06b 50%, #fb3758 100%)',
                }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
