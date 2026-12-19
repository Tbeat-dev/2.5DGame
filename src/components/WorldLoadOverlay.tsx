import { useEffect, useState } from 'react';
import { Shield, Sparkles, Wifi } from 'lucide-react';
import type { WorldLoadProgress } from '../render3d/WorldRenderer';
import { CelestialCornerFrame } from './celestial/CelestialPrimitives';

interface WorldLoadOverlayProps {
  progress: WorldLoadProgress;
  ready: boolean;
  error: string | null;
  onRetry: () => void;
  modeBadge?: string;
}

const LOADING_TIPS = [
  'Dùng phím Q / E / R hoặc chạm vòng kỹ năng bên phải để tung chiêu và giữ nút để ngắm hướng.',
  'Sử dụng chiêu R của Naruto để gọi phân thân đồng bộ — khi bạn dùng E, phân thân cũng sẽ tung E theo!',
  'Panda kích hoạt khiên độc khi dùng chiêu Q để hấp thụ sát thương và phản hồi kẻ địch áp sát.',
  'Có thể điều chỉnh chất lượng đồ họa và giới hạn FPS trong mục Cài Đặt ở Sảnh Chính.',
  'Trong chế độ Xếp Hạng, tích lũy đủ điểm bảo vệ sao sẽ giúp bạn không bị trừ sao khi thất bại.',
];

export function WorldLoadOverlay({
  progress,
  ready,
  error,
  onRetry,
  modeBadge = 'SYLVAN SANCTUM · KHỞI TẠO',
}: WorldLoadOverlayProps) {
  const [tipIndex, setTipIndex] = useState(0);
  const [bgFailed, setBgFailed] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => {
      setTipIndex((prev) => (prev + 1) % LOADING_TIPS.length);
    }, 4200);
    return () => window.clearInterval(id);
  }, []);

  if (ready) {
    return null;
  }

  const clampedPercent = Math.max(0, Math.min(100, Math.round(progress.percent)));

  return (
    <div
      data-testid="world-load-overlay"
      className="fixed inset-0 z-40 overflow-hidden bg-[#060918] text-[#f8f5ec] font-ca-body select-none flex flex-col justify-between"
      role="status"
      aria-live="polite"
      aria-label="Đang tải Celestial Arcana"
    >
      {/* Full-bleed Key Art */}
      {!bgFailed && (
        <img
          src="/ui/celestial/loading/bg.jpg"
          alt="Sylvan Sanctum Key Art"
          onError={() => setBgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover object-center z-0"
        />
      )}
      {/* Atmospheric scrims */}
      <div
        aria-hidden="true"
        className="absolute inset-0 z-[1]"
        style={{
          background:
            'linear-gradient(180deg, rgba(6,10,26,0.72) 0%, rgba(6,10,26,0.12) 26%, rgba(6,10,26,0.12) 56%, rgba(6,10,26,0.92) 100%)',
        }}
      />
      <CelestialCornerFrame />

      {/* Top Header: Centered Match Crest + Server Status */}
      <div className="relative z-20 flex items-center justify-center px-5 pt-5 sm:pt-7">
        <div className="ca-glass-pill ca-chamfer-sm inline-flex items-center gap-3 px-6 sm:px-9 py-2 border-[#f6d06b]/60">
          <span className="w-2 h-2 rotate-45 bg-[#38bdf8] shadow-[0_0_10px_#38bdf8]" aria-hidden="true" />
          <span className="font-ca-display text-xs sm:text-sm md:text-base font-bold tracking-[0.16em] ca-gold-text whitespace-nowrap">
            {modeBadge}
          </span>
          <span className="w-2 h-2 rotate-45 bg-[#38bdf8] shadow-[0_0_10px_#38bdf8]" aria-hidden="true" />
        </div>

        <div className="hidden md:flex items-center gap-2 absolute right-8 top-6">
          <div className="ca-glass-pill rounded-full px-3 py-1 flex items-center gap-1.5 text-[11px] font-ca-hud font-bold text-[#7dd3fc]">
            <Shield className="w-3.5 h-3.5 text-[#f6d06b]" />
            <span>MÁY CHỦ Á CHÂU</span>
          </div>
          <div className="ca-glass-pill rounded-full px-3 py-1 flex items-center gap-1.5 text-[11px] font-ca-hud font-bold text-[#6ee7b7]">
            <Wifi className="w-3.5 h-3.5" />
            <span>SẴN SÀNG</span>
          </div>
        </div>
      </div>

      {/* Bottom Area: Tip + Ornate Gold Filigree Progress Bar */}
      <div className="relative z-20 w-full max-w-4xl mx-auto px-5 sm:px-10 pb-7 sm:pb-10">
        {error ? (
          <div className="ca-glass-panel ca-chamfer-md max-w-lg mx-auto p-5 text-center border-rose-400/50">
            <div className="font-ca-display text-sm font-bold text-rose-300 mb-1.5">
              Không tải được tài nguyên
            </div>
            <p className="text-xs text-rose-100/85 mb-4">{error}</p>
            <button
              type="button"
              onClick={onRetry}
              className="ca-cta-gold ca-chamfer-sm px-7 py-2.5 text-xs font-ca-display font-bold tracking-wider uppercase cursor-pointer"
            >
              Thử Lại
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {/* Rotating Tip */}
            <button
              type="button"
              onClick={() => setTipIndex((prev) => (prev + 1) % LOADING_TIPS.length)}
              className="mx-auto max-w-2xl text-center group cursor-pointer"
              title="Bấm để xem mẹo tiếp theo"
            >
              <div className="inline-flex items-center gap-1.5 text-[10px] font-ca-hud font-bold uppercase tracking-[0.2em] text-[#f6d06b] mb-1">
                <Sparkles className="w-3 h-3" />
                <span>MẸO CHIẾN ĐẤU</span>
              </div>
              <p className="text-xs sm:text-sm text-[#e8eefb]/92 leading-relaxed drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)] group-hover:text-white transition-colors">
                {LOADING_TIPS[tipIndex]}
              </p>
            </button>

            {/* Status & Percent */}
            <div className="flex items-center justify-between gap-4 px-1">
              <span className="font-ca-hud text-xs sm:text-sm font-semibold tracking-wider text-[#cfe4ff] truncate drop-shadow">
                {progress.stageLabel || 'Đang nạp giao diện và tài nguyên...'}
              </span>
              <span className="font-ca-display text-base sm:text-lg font-bold ca-gold-text tabular-nums shrink-0">
                {clampedPercent}%
              </span>
            </div>

            {/* Ornate Antique-Gold Filigree Bar */}
            <div className="relative h-5 flex items-center">
              {/* Left diamond jewel */}
              <div className="w-3.5 h-3.5 rotate-45 bg-[#f6d06b] border border-[#fff8d6] shadow-[0_0_12px_rgba(246,208,107,0.8)] shrink-0 z-10 -mr-1" />

              {/* Track */}
              <div className="relative flex-1 h-3 rounded-full bg-[#060b1d]/90 border border-[#f6d06b]/70 shadow-[0_0_18px_rgba(6,9,24,0.8),inset_0_2px_6px_rgba(0,0,0,0.85)] overflow-visible">
                <div className="absolute inset-0 rounded-full overflow-hidden">
                  <div
                    className="h-full transition-all duration-300 ease-out ca-shimmer"
                    style={{
                      width: `${Math.max(4, clampedPercent)}%`,
                      background:
                        'linear-gradient(90deg, #0284c7 0%, #38bdf8 38%, #f6d06b 78%, #fff3c4 100%)',
                      boxShadow: '0 0 16px rgba(56, 189, 248, 0.7)',
                    }}
                  />
                </div>
                {/* Glowing diamond tip tracking progress */}
                <div
                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rotate-45 bg-[#fff8d6] border border-[#38bdf8] shadow-[0_0_18px_#fff1b8,0_0_10px_#38bdf8] transition-all duration-300 ease-out"
                  style={{ left: `${Math.max(2, Math.min(99, clampedPercent))}%` }}
                />
              </div>

              {/* Right diamond jewel */}
              <div className="w-3.5 h-3.5 rotate-45 bg-[#38bdf8] border border-[#e0f2fe] shadow-[0_0_12px_rgba(56,189,248,0.8)] shrink-0 z-10 -ml-1" />
            </div>

            <div className="text-center text-[10px] font-ca-hud uppercase tracking-[0.22em] text-[#9cb4d6]/80">
              Sylvan Sanctum · Celestial Arcana Edition
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
