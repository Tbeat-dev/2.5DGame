import {
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type ReactNode,
} from 'react';
import {
  computeNavBarLayoutMetrics,
  navBarAtlas,
  resolveNavBarByPreset,
  resolveNavBarSpec,
  resolveNavDividerSpec,
  resolveNavEmblemSpec,
  type NavBarName,
  type NavBarPresetRole,
  type NavDividerName,
  type NavEmblemName,
} from '../ui/NavigationBarAtlas';

export type NavBarState = 'normal' | 'hover' | 'selected' | 'disabled';
export type NavBarTone = 'silver' | 'arcane' | 'gold' | 'crimson' | 'emerald';
export type NavBarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';
export type NavBarContentLayout = 'centered' | 'split';

const SIZE_HEIGHT_PX: Record<NavBarSize, number> = {
  xs: 32,
  sm: 38,
  md: 44,
  lg: 52,
  xl: 62,
};

const TONE_GLOW: Record<NavBarTone, { selectedFilter: string; hoverFilter: string; tint: string }> = {
  silver: {
    selectedFilter:
      'brightness(1.25) contrast(1.08) drop-shadow(0 0 10px rgba(226, 240, 255, 0.72))',
    hoverFilter: 'brightness(1.14) drop-shadow(0 0 7px rgba(220, 236, 255, 0.52))',
    tint: 'rgba(226, 240, 255, 0.08)',
  },
  arcane: {
    selectedFilter:
      'brightness(1.22) saturate(1.18) drop-shadow(0 0 10px rgba(59, 240, 228, 0.68))',
    hoverFilter: 'brightness(1.13) drop-shadow(0 0 7px rgba(140, 245, 240, 0.48))',
    tint: 'rgba(59, 240, 228, 0.14)',
  },
  gold: {
    selectedFilter:
      'brightness(1.22) sepia(0.28) saturate(1.4) drop-shadow(0 0 10px rgba(255, 209, 102, 0.7))',
    hoverFilter: 'brightness(1.14) drop-shadow(0 0 7px rgba(255, 224, 140, 0.5))',
    tint: 'rgba(255, 209, 102, 0.15)',
  },
  crimson: {
    selectedFilter:
      'brightness(1.2) saturate(1.22) drop-shadow(0 0 10px rgba(255, 71, 105, 0.72))',
    hoverFilter: 'brightness(1.12) drop-shadow(0 0 7px rgba(255, 110, 140, 0.5))',
    tint: 'rgba(255, 71, 105, 0.16)',
  },
  emerald: {
    selectedFilter:
      'brightness(1.2) saturate(1.18) drop-shadow(0 0 10px rgba(74, 222, 128, 0.68))',
    hoverFilter: 'brightness(1.12) drop-shadow(0 0 7px rgba(134, 239, 172, 0.48))',
    tint: 'rgba(74, 222, 128, 0.14)',
  },
};

function useNavAtlasReady(): boolean {
  const [ready, setReady] = useState(() => navBarAtlas.isReady());
  useEffect(() => {
    setReady(navBarAtlas.isReady());
    return navBarAtlas.subscribe(() => setReady(navBarAtlas.isReady()));
  }, []);
  return ready;
}

export interface NavigationBarProps
  extends Omit<ButtonHTMLAttributes<HTMLElement>, 'children'> {
  variant?: number | NavBarName;
  preset?: NavBarPresetRole;
  state?: NavBarState;
  selected?: boolean;
  tone?: NavBarTone;
  size?: NavBarSize;
  barHeight?: number;
  layout?: NavBarContentLayout;
  as?: 'button' | 'div';
  emblem?: number | NavEmblemName;
  leftSlot?: ReactNode;
  rightSlot?: ReactNode;
  children?: ReactNode;
  contentClassName?: string;
}

export function NavigationBar({
  variant,
  preset = 'menu',
  state,
  selected = false,
  tone = 'silver',
  size = 'md',
  barHeight,
  layout = 'centered',
  as = 'button',
  emblem,
  leftSlot,
  rightSlot,
  children,
  disabled = false,
  className = '',
  contentClassName = '',
  style,
  type = 'button',
  ...rest
}: NavigationBarProps) {
  const atlasReady = useNavAtlasReady();
  const rootRef = useRef<HTMLElement | null>(null);
  const [hovered, setHovered] = useState(false);
  const [boxSize, setBoxSize] = useState<{ w: number; h: number }>({
    w: 220,
    h: barHeight ?? SIZE_HEIGHT_PX[size],
  });

  const spec =
    variant !== undefined ? resolveNavBarSpec(variant) : resolveNavBarByPreset(preset);
  const targetH = barHeight ?? SIZE_HEIGHT_PX[size];

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setBoxSize((prev) =>
          Math.abs(prev.w - rect.width) < 0.5 && Math.abs(prev.h - rect.height) < 0.5
            ? prev
            : { w: rect.width, h: rect.height }
        );
      }
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [targetH]);

  const effectiveState: NavBarState = state
    ? state
    : disabled
      ? 'disabled'
      : selected
        ? 'selected'
        : hovered
          ? 'hover'
          : 'normal';

  const compositeUrl = atlasReady
    ? navBarAtlas.getCompositeBarUrl(spec, boxSize.w, targetH)
    : null;
  const emblemSpec = emblem !== undefined ? resolveNavEmblemSpec(emblem) : null;
  const emblemUrl = atlasReady && emblemSpec ? navBarAtlas.getEmblemUrl(emblemSpec) : null;

  const metrics = computeNavBarLayoutMetrics(spec, boxSize.w, Math.max(targetH, boxSize.h));
  const toneStyle = TONE_GLOW[tone];

  let frameFilter = 'brightness(0.95) drop-shadow(0 2px 6px rgba(0, 0, 0, 0.55))';
  if (effectiveState === 'hover') {
    frameFilter = toneStyle.hoverFilter;
  } else if (effectiveState === 'selected') {
    frameFilter = toneStyle.selectedFilter;
  } else if (effectiveState === 'disabled') {
    frameFilter = 'brightness(0.65) saturate(0.35)';
  }

  const stateTransform =
    effectiveState === 'hover'
      ? 'translateY(-0.5px)'
      : effectiveState === 'selected'
        ? 'scale(1.01)'
        : undefined;

  const frameLayer = compositeUrl ? (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible"
      style={{
        filter: frameFilter,
        opacity: effectiveState === 'disabled' ? 0.5 : 1,
        transition: 'filter 160ms ease, opacity 160ms ease',
      }}
    >
      <img
        src={compositeUrl}
        alt=""
        className="w-full block pointer-events-none select-none"
        style={{ height: `${metrics.renderHeight}px` }}
      />
      {effectiveState === 'selected' && (
        <div
          className="absolute inset-x-3 inset-y-1.5 rounded-full pointer-events-none"
          style={{ backgroundColor: toneStyle.tint }}
        />
      )}
    </div>
  ) : (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 rounded border border-slate-300/35 bg-[#1a2433]/90"
    />
  );

  const needsCenterScrim = layout === 'centered' && spec.mode === '5-zone' && Boolean(children);

  const innerContent =
    layout === 'split' ? (
      <div
        className={`relative z-10 w-full flex items-center justify-between gap-3 px-4 sm:px-6 ${contentClassName}`}
      >
        <div className="min-w-0 flex items-center gap-2 truncate">{leftSlot ?? children}</div>
        <div style={{ width: `${Math.max(24, metrics.centerWidth * 0.72)}px` }} className="shrink-0" />
        <div className="min-w-0 flex items-center justify-end gap-2 truncate">{rightSlot}</div>
      </div>
    ) : (
      <div
        className={`relative z-10 w-full flex items-center justify-center gap-1.5 px-3.5 sm:px-5 ${contentClassName}`}
      >
        {emblemUrl && (
          <img
            src={emblemUrl}
            alt=""
            aria-hidden="true"
            className="w-4 h-4 sm:w-5 sm:h-5 object-contain shrink-0 pointer-events-none"
          />
        )}
        {leftSlot && <span className="shrink-0 flex items-center">{leftSlot}</span>}
        {children && (
          <span
            className={`min-w-0 flex items-center justify-center gap-1.5 truncate ${
              needsCenterScrim ? 'px-4 py-0.5' : ''
            }`}
            style={{
              background: needsCenterScrim
                ? 'radial-gradient(closest-side, rgba(7, 11, 20, 0.78) 52%, rgba(7, 11, 20, 0) 100%)'
                : undefined,
              textShadow:
                '0 1px 3px rgba(0, 0, 0, 0.96), 0 0 8px rgba(7, 12, 20, 0.9)',
            }}
          >
            {children}
          </span>
        )}
        {rightSlot && <span className="shrink-0 flex items-center">{rightSlot}</span>}
      </div>
    );

  const commonStyle: CSSProperties = {
    minHeight: `${targetH}px`,
    transform: stateTransform,
    transition: 'transform 150ms cubic-bezier(0.16, 1, 0.3, 1)',
    ...style,
  };

  if (as === 'div') {
    return (
      <div
        ref={(node) => {
          rootRef.current = node;
        }}
        data-nav-variant={spec.name}
        data-nav-index={spec.index}
        data-nav-state={effectiveState}
        className={`relative inline-flex items-center justify-center select-none ${className}`}
        style={commonStyle}
        {...rest}
      >
        {frameLayer}
        {innerContent}
      </div>
    );
  }

  return (
    <button
      ref={(node) => {
        rootRef.current = node;
      }}
      type={type}
      disabled={disabled}
      data-nav-variant={spec.name}
      data-nav-index={spec.index}
      data-nav-state={effectiveState}
      onMouseEnter={(e) => {
        setHovered(true);
        rest.onMouseEnter?.(e);
      }}
      onMouseLeave={(e) => {
        setHovered(false);
        rest.onMouseLeave?.(e);
      }}
      className={`relative inline-flex items-center justify-center select-none bg-transparent border-0 p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e2f4ff] ${
        disabled ? 'cursor-not-allowed' : 'cursor-pointer active:scale-[0.985]'
      } ${className}`}
      style={commonStyle}
      {...rest}
    >
      {frameLayer}
      {innerContent}
    </button>
  );
}

export interface AtlasDividerProps {
  variant?: number | NavDividerName;
  className?: string;
  height?: number;
}

export function AtlasDivider({
  variant = 'divider_lotus',
  className = '',
  height = 18,
}: AtlasDividerProps) {
  const atlasReady = useNavAtlasReady();
  const spec = resolveNavDividerSpec(variant);
  const url = atlasReady ? navBarAtlas.getDividerUrl(spec) : null;

  return (
    <div
      aria-hidden="true"
      data-nav-divider={spec.name}
      className={`w-full flex items-center justify-center pointer-events-none select-none ${className}`}
      style={{ height: `${height}px` }}
    >
      {url ? (
        <img
          src={url}
          alt=""
          className="h-full max-w-full object-contain opacity-90"
          style={{ filter: 'drop-shadow(0 0 6px rgba(226, 240, 255, 0.45))' }}
        />
      ) : (
        <div className="w-full h-px bg-white/15" />
      )}
    </div>
  );
}

export interface AtlasEmblemProps {
  emblem: number | NavEmblemName;
  size?: number;
  className?: string;
}

export function AtlasEmblem({ emblem, size = 22, className = '' }: AtlasEmblemProps) {
  const atlasReady = useNavAtlasReady();
  const spec = resolveNavEmblemSpec(emblem);
  const url = atlasReady ? navBarAtlas.getEmblemUrl(spec) : null;

  if (!url) return null;
  return (
    <img
      src={url}
      alt=""
      aria-hidden="true"
      data-nav-emblem={spec.name}
      className={`object-contain shrink-0 pointer-events-none select-none ${className}`}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        filter: 'drop-shadow(0 0 5px rgba(226, 240, 255, 0.45))',
      }}
    />
  );
}
