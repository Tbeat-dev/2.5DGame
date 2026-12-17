import { useEffect, useRef } from 'react';
import type { MinimapState } from '../game/engine';

interface GameMinimapProps {
  getMinimapState: () => MinimapState;
  isPvp: boolean;
  compact?: boolean;
}

const MAX_ENEMY_DOTS = 24;
const MAX_CHEST_DOTS = 8;

export function GameMinimap({ getMinimapState, isPvp, compact = false }: GameMinimapProps) {
  const playerRingRef = useRef<SVGCircleElement | null>(null);
  const playerDotRef = useRef<SVGCircleElement | null>(null);
  const playerDirRef = useRef<SVGLineElement | null>(null);
  const botDotRef = useRef<SVGCircleElement | null>(null);
  const enemyRefs = useRef<(SVGCircleElement | null)[]>([]);
  const chestRefs = useRef<(SVGRectElement | null)[]>([]);
  const getStateRef = useRef(getMinimapState);
  getStateRef.current = getMinimapState;

  useEffect(() => {
    let rafId = 0;
    let lastTick = 0;

    const toSvg = (nx: number, ny: number) => ({
      x: 10 + nx * 100,
      y: 10 + ny * 100,
    });

    const sync = (now: number) => {
      if (now - lastTick >= 48) {
        lastTick = now;
        const st = getStateRef.current();
        const pPos = toSvg(st.playerX, st.playerY);
        if (playerRingRef.current) {
          playerRingRef.current.setAttribute('cx', pPos.x.toFixed(1));
          playerRingRef.current.setAttribute('cy', pPos.y.toFixed(1));
        }
        if (playerDotRef.current) {
          playerDotRef.current.setAttribute('cx', pPos.x.toFixed(1));
          playerDotRef.current.setAttribute('cy', pPos.y.toFixed(1));
        }
        if (playerDirRef.current) {
          const dx = Math.cos(st.playerFacing) * 7.5;
          const dy = Math.sin(st.playerFacing) * 7.5;
          playerDirRef.current.setAttribute('x1', pPos.x.toFixed(1));
          playerDirRef.current.setAttribute('y1', pPos.y.toFixed(1));
          playerDirRef.current.setAttribute('x2', (pPos.x + dx).toFixed(1));
          playerDirRef.current.setAttribute('y2', (pPos.y + dy).toFixed(1));
        }

        if (botDotRef.current) {
          if (st.bot) {
            const bPos = toSvg(st.bot.nx, st.bot.ny);
            botDotRef.current.setAttribute('cx', bPos.x.toFixed(1));
            botDotRef.current.setAttribute('cy', bPos.y.toFixed(1));
            botDotRef.current.style.display = 'inline';
          } else {
            botDotRef.current.style.display = 'none';
          }
        }

        for (let i = 0; i < MAX_ENEMY_DOTS; i++) {
          const el = enemyRefs.current[i];
          if (!el) continue;
          const marker = st.enemies[i];
          if (marker) {
            const pos = toSvg(marker.nx, marker.ny);
            el.setAttribute('cx', pos.x.toFixed(1));
            el.setAttribute('cy', pos.y.toFixed(1));
            el.style.display = 'inline';
          } else {
            el.style.display = 'none';
          }
        }

        for (let i = 0; i < MAX_CHEST_DOTS; i++) {
          const el = chestRefs.current[i];
          if (!el) continue;
          const ch = st.chests[i];
          if (ch) {
            const pos = toSvg(ch.nx, ch.ny);
            el.setAttribute('x', (pos.x - 2).toFixed(1));
            el.setAttribute('y', (pos.y - 2).toFixed(1));
            el.style.display = 'inline';
          } else {
            el.style.display = 'none';
          }
        }
      }
      rafId = requestAnimationFrame(sync);
    };

    rafId = requestAnimationFrame(sync);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <div
      data-testid="hud-minimap"
      className={`relative rounded bg-[#10131B]/78 backdrop-blur-md border border-[#DFE2ED]/25 overflow-hidden shrink-0 ${
        compact
          ? 'w-20 h-20 sm:w-24 sm:h-24 md:w-28 md:h-28'
          : 'w-24 h-24 md:w-32 md:h-32'
      }`}
    >
      <span className="absolute top-1 left-1 w-2 h-2 border-t border-l border-[#E6C875]/80 pointer-events-none" />
      <span className="absolute top-1 right-1 w-2 h-2 border-t border-r border-[#E6C875]/80 pointer-events-none" />
      <span className="absolute bottom-1 left-1 w-2 h-2 border-b border-l border-[#E6C875]/80 pointer-events-none" />
      <span className="absolute bottom-1 right-1 w-2 h-2 border-b border-r border-[#E6C875]/80 pointer-events-none" />

      <svg className="w-full h-full" viewBox="0 0 120 120" fill="none" aria-label="Bản đồ nhỏ">
        {/* Arena courtyard & perimeter */}
        <rect
          x="10"
          y="10"
          width="100"
          height="100"
          rx="4"
          stroke="rgba(223,226,237,0.16)"
          strokeWidth="1.2"
          fill="rgba(16,24,36,0.45)"
        />
        <rect
          x="44"
          y="42"
          width="32"
          height="36"
          rx="2"
          stroke="rgba(230,200,117,0.22)"
          strokeWidth="1.2"
          fill="rgba(223,226,237,0.06)"
        />
        {/* Water pools matching world coordinates */}
        <ellipse cx="38.9" cy="74.6" rx="9" ry="7.8" fill="rgba(56,189,248,0.25)" />
        <ellipse cx="83.3" cy="42.3" rx="7.8" ry="6.6" fill="rgba(56,189,248,0.25)" />

        {/* Unopened Chests */}
        {Array.from({ length: MAX_CHEST_DOTS }, (_, i) => (
          <rect
            key={`chest-${i}`}
            ref={(el) => {
              chestRefs.current[i] = el;
            }}
            width="4"
            height="4"
            rx="0.8"
            fill="#E6C875"
            style={{ display: 'none' }}
          />
        ))}

        {/* Enemy Markers */}
        {Array.from({ length: MAX_ENEMY_DOTS }, (_, i) => (
          <circle
            key={`en-${i}`}
            ref={(el) => {
              enemyRefs.current[i] = el;
            }}
            r="2.7"
            fill="#F87171"
            style={{ display: 'none' }}
          />
        ))}

        {/* PvP Bot Marker */}
        {isPvp && (
          <circle
            ref={botDotRef}
            r="3.8"
            fill="#F87171"
            stroke="#10131B"
            strokeWidth="1"
            style={{ display: 'none' }}
          />
        )}

        {/* Player Facing & Marker */}
        <circle ref={playerRingRef} cx="60" cy="60" r="6.5" fill="rgba(56,189,248,0.22)" />
        <line
          ref={playerDirRef}
          x1="60"
          y1="60"
          x2="67"
          y2="60"
          stroke="#FFE5A0"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <circle
          ref={playerDotRef}
          cx="60"
          cy="60"
          r="3.6"
          fill="#FFE5A0"
          stroke="#10131B"
          strokeWidth="1"
        />
      </svg>
    </div>
  );
}
