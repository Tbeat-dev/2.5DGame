import type { ReactNode } from 'react';
import { ChevronLeft, Coins, Gem, Plus, Zap } from 'lucide-react';
import { type Currencies, formatCompactNumber } from '../../game/mobaProfile';

interface CelestialCornerFrameProps {
  className?: string;
}

/**
 * Lightweight ornate antique-gold corner brackets framing full-screen MOBA views.
 */
export function CelestialCornerFrame({ className = '' }: CelestialCornerFrameProps) {
  return (
    <svg
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 w-full h-full z-10 ${className}`}
      viewBox="0 0 1600 900"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id="caFrameGold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fff1b8" stopOpacity="0.85" />
          <stop offset="50%" stopColor="#f6d06b" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#b98524" stopOpacity="0.75" />
        </linearGradient>
      </defs>
      {/* Subtle outer hairline */}
      <rect
        x="12"
        y="12"
        width="1576"
        height="876"
        fill="none"
        stroke="url(#caFrameGold)"
        strokeOpacity="0.28"
        strokeWidth="1.5"
      />
      {/* Top-left bracket */}
      <path d="M12 68 L12 12 L78 12" fill="none" stroke="url(#caFrameGold)" strokeWidth="2.5" />
      <path d="M20 46 L20 20 L52 20" fill="none" stroke="url(#caFrameGold)" strokeOpacity="0.55" strokeWidth="1" />
      {/* Top-right bracket */}
      <path d="M1588 68 L1588 12 L1522 12" fill="none" stroke="url(#caFrameGold)" strokeWidth="2.5" />
      <path d="M1580 46 L1580 20 L1548 20" fill="none" stroke="url(#caFrameGold)" strokeOpacity="0.55" strokeWidth="1" />
      {/* Bottom-left bracket */}
      <path d="M12 832 L12 888 L78 888" fill="none" stroke="url(#caFrameGold)" strokeWidth="2.5" />
      <path d="M20 854 L20 880 L52 880" fill="none" stroke="url(#caFrameGold)" strokeOpacity="0.55" strokeWidth="1" />
      {/* Bottom-right bracket */}
      <path d="M1588 832 L1588 888 L1522 888" fill="none" stroke="url(#caFrameGold)" strokeWidth="2.5" />
      <path d="M1580 854 L1580 880 L1548 880" fill="none" stroke="url(#caFrameGold)" strokeOpacity="0.55" strokeWidth="1" />
    </svg>
  );
}

interface CelestialBackButtonProps {
  onClick: () => void;
  label?: string;
  testId?: string;
}

export function CelestialBackButton({
  onClick,
  label = 'Quay Lại',
  testId = 'celestial-back-btn',
}: CelestialBackButtonProps) {
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      aria-label={label}
      className="ca-glass-pill ca-chamfer-sm group inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 text-xs font-ca-hud font-bold uppercase tracking-wider text-[#fff1b8] hover:border-[#fff1b8] hover:bg-[#1a2b5e]/90 transition-colors cursor-pointer whitespace-nowrap shrink-0"
    >
      <ChevronLeft className="w-4 h-4 text-[#f6d06b] group-hover:-translate-x-0.5 transition-transform" />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

interface CelestialCurrencyBarProps {
  currencies: Currencies;
  onAddCurrency?: (type: 'gold' | 'diamonds' | 'stamina') => void;
  compact?: boolean;
}

export function CelestialCurrencyBar({
  currencies,
  onAddCurrency,
  compact = false,
}: CelestialCurrencyBarProps) {
  return (
    <div className="flex items-center gap-1.5 sm:gap-2.5 flex-nowrap">
      {/* Gold */}
      <div className="ca-glass-pill rounded-full h-7 sm:h-8 pl-2 pr-1 flex items-center gap-1.5 text-xs font-ca-hud font-bold text-[#fff1b8] tabular-nums whitespace-nowrap">
        <Coins className="w-3.5 h-3.5 text-[#f6d06b] shrink-0" aria-hidden="true" />
        <span>{formatCompactNumber(currencies.gold)}</span>
        {onAddCurrency && (
          <button
            type="button"
            aria-label="Mua thêm Vàng"
            onClick={() => onAddCurrency('gold')}
            className="w-5 h-5 rounded-full bg-[#f6d06b]/20 hover:bg-[#f6d06b]/40 border border-[#f6d06b]/55 flex items-center justify-center text-[#fff1b8] cursor-pointer"
          >
            <Plus className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Diamonds */}
      <div className="ca-glass-pill rounded-full h-7 sm:h-8 pl-2 pr-1 flex items-center gap-1.5 text-xs font-ca-hud font-bold text-[#e0f2fe] tabular-nums whitespace-nowrap">
        <Gem className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" aria-hidden="true" />
        <span>{formatCompactNumber(currencies.diamonds)}</span>
        {onAddCurrency && (
          <button
            type="button"
            aria-label="Mua thêm Kim Cương"
            onClick={() => onAddCurrency('diamonds')}
            className="w-5 h-5 rounded-full bg-[#38bdf8]/20 hover:bg-[#38bdf8]/40 border border-[#38bdf8]/55 flex items-center justify-center text-[#bae6fd] cursor-pointer"
          >
            <Plus className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Stamina (hidden on ultra-narrow mobile) */}
      {!compact && (
        <div className="hidden md:flex ca-glass-pill rounded-full h-8 pl-2.5 pr-2.5 items-center gap-1.5 text-xs font-ca-hud font-bold text-[#fde68a] tabular-nums whitespace-nowrap">
          <Zap className="w-3.5 h-3.5 text-[#fbbf24] shrink-0" aria-hidden="true" />
          <span>
            {currencies.stamina}/{currencies.maxStamina}
          </span>
        </div>
      )}
    </div>
  );
}

interface CelestialPageHeaderProps {
  title: string;
  subtitle?: string;
  onBack: () => void;
  currencies: Currencies;
  onAddCurrency?: (type: 'gold' | 'diamonds' | 'stamina') => void;
  rightSlot?: ReactNode;
  backTestId?: string;
}

export function CelestialPageHeader({
  title,
  subtitle,
  onBack,
  currencies,
  onAddCurrency,
  rightSlot,
  backTestId,
}: CelestialPageHeaderProps) {
  return (
    <header className="relative z-20 flex items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6 pt-3 sm:pt-4 pb-2 shrink-0">
      <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
        <CelestialBackButton onClick={onBack} testId={backTestId} />
        <div className="min-w-0">
          <h1 className="font-ca-display text-base sm:text-xl md:text-2xl font-bold tracking-[0.08em] ca-gold-text truncate leading-tight">
            {title}
          </h1>
          {subtitle && (
            <p className="hidden sm:block text-[10px] font-ca-hud font-semibold uppercase tracking-[0.16em] text-[#9ec5f0] truncate">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {rightSlot}
        <CelestialCurrencyBar currencies={currencies} onAddCurrency={onAddCurrency} />
      </div>
    </header>
  );
}

interface CelestialToastProps {
  message: string | null;
  onClose: () => void;
}

export function CelestialToast({ message, onClose }: CelestialToastProps) {
  if (!message) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-16 left-1/2 -translate-x-1/2 z-50 ca-glass-pill rounded-full px-4 py-2 flex items-center gap-3 text-xs font-ca-body font-semibold text-[#fff8dc] border-[#f6d06b]/70 shadow-[0_8px_28px_rgba(0,0,0,0.65)]"
    >
      <span className="w-2 h-2 rotate-45 bg-[#38bdf8] shrink-0" aria-hidden="true" />
      <span>{message}</span>
      <button
        type="button"
        aria-label="Đóng thông báo"
        onClick={onClose}
        className="text-[#f6d06b] hover:text-white font-bold cursor-pointer pl-1"
      >
        ×
      </button>
    </div>
  );
}
