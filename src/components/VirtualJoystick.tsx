import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

interface VirtualJoystickProps {
  disabled?: boolean;
  onChange: (x: number, y: number) => void;
}

const MAX_RADIUS_PX = 46;

export function VirtualJoystick({ disabled = false, onChange }: VirtualJoystickProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [thumb, setThumb] = useState<{ dx: number; dy: number; normX: number; normY: number; active: boolean }>({
    dx: 0,
    dy: 0,
    normX: 0,
    normY: 0,
    active: false,
  });

  const resetStick = () => {
    if (pointerIdRef.current !== null || thumb.active) {
      pointerIdRef.current = null;
      setThumb({ dx: 0, dy: 0, normX: 0, normY: 0, active: false });
      onChangeRef.current(0, 0);
    }
  };

  useEffect(() => {
    if (disabled) {
      pointerIdRef.current = null;
      setThumb({ dx: 0, dy: 0, normX: 0, normY: 0, active: false });
      onChangeRef.current(0, 0);
    }
  }, [disabled]);

  useEffect(() => {
    const handleBlur = () => {
      if (pointerIdRef.current !== null) {
        pointerIdRef.current = null;
        setThumb({ dx: 0, dy: 0, normX: 0, normY: 0, active: false });
        onChangeRef.current(0, 0);
      }
    };
    const handleVisibility = () => {
      if (document.hidden) handleBlur();
    };
    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const updateFromClient = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const radius = Math.max(26, Math.min(MAX_RADIUS_PX, rect.width * 0.36));
    if (dist > radius) {
      const ratio = radius / dist;
      dx *= ratio;
      dy *= ratio;
    }
    const normX = Number((dx / radius).toFixed(3));
    const normY = Number((dy / radius).toFixed(3));
    setThumb({ dx, dy, normX, normY, active: true });
    onChangeRef.current(normX, normY);
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    pointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic capture failures
    }
    updateFromClient(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    updateFromClient(e.clientX, e.clientY);
  };

  const handlePointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore release failures
    }
    pointerIdRef.current = null;
    setThumb({ dx: 0, dy: 0, normX: 0, normY: 0, active: false });
    onChangeRef.current(0, 0);
  };

  return (
    <div
      data-testid="virtual-joystick"
      data-joy-x={thumb.normX}
      data-joy-y={thumb.normY}
      className="pointer-events-auto flex items-center justify-center w-36 h-36 select-none"
    >
      <div
        ref={baseRef}
        role="slider"
        aria-label="Cần điều khiển di chuyển"
        aria-valuetext={`${thumb.normX}, ${thumb.normY}`}
        tabIndex={-1}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onLostPointerCapture={() => resetStick()}
        onContextMenu={(e) => e.preventDefault()}
        className={`relative w-32 h-32 rounded-full bg-[#10131B]/60 backdrop-blur-md border transition-colors flex items-center justify-center touch-none cursor-grab active:cursor-grabbing ${
          thumb.active ? 'border-[#E6C875]/75' : 'border-[#DFE2ED]/25'
        }`}
      >
        <span className="absolute top-2 left-1/2 -translate-x-1/2 w-0.5 h-2.5 bg-[#DFE2ED]/40 pointer-events-none" />
        <span className="absolute bottom-2 left-1/2 -translate-x-1/2 w-0.5 h-2.5 bg-[#DFE2ED]/40 pointer-events-none" />
        <span className="absolute left-2 top-1/2 -translate-y-1/2 w-2.5 h-0.5 bg-[#DFE2ED]/40 pointer-events-none" />
        <span className="absolute right-2 top-1/2 -translate-y-1/2 w-2.5 h-0.5 bg-[#DFE2ED]/40 pointer-events-none" />

        <div
          className="w-12 h-12 rounded-full bg-[#1C2027]/92 border border-[#E6C875]/85 flex items-center justify-center shadow-md pointer-events-none"
          style={{
            transform: `translate(${thumb.dx}px, ${thumb.dy}px)`,
          }}
        >
          <div className="w-3.5 h-3.5 rounded-full bg-[#E6C875]" />
        </div>
      </div>
    </div>
  );
}
