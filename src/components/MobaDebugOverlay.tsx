import type { MobaAutoAttackDebugSnapshot } from '../game/basicAutoAttack';

interface MobaDebugOverlayProps {
  visible: boolean;
  snapshot: MobaAutoAttackDebugSnapshot | null;
  onSetASOverride: (asOverride: number | null, bonusASOverride: number | null) => void;
  onClose: () => void;
}

export function MobaDebugOverlay({
  visible,
  snapshot,
  onSetASOverride,
  onClose,
}: MobaDebugOverlayProps) {
  if (!visible || !snapshot) return null;

  const stateColor =
    snapshot.state === 'windup'
      ? 'text-amber-300'
      : snapshot.state === 'backswing'
        ? 'text-sky-300'
        : snapshot.state === 'chase'
          ? 'text-emerald-300'
          : snapshot.state === 'turn'
            ? 'text-purple-300'
            : 'text-slate-300';

  return (
    <div
      data-testid="moba-debug-overlay"
      className="fixed top-36 left-3 z-40 w-64 rounded-lg border border-white/15 bg-slate-950/85 p-3 font-mono text-[11px] leading-snug text-slate-100 backdrop-blur-md shadow-xl select-none"
    >
      <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-1.5">
        <span className="font-bold tracking-wide text-amber-200">
          MOBA AA DEBUG [B]
        </span>
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer rounded px-1.5 py-0.5 text-[10px] text-slate-400 hover:bg-white/10 hover:text-white"
        >
          ✕
        </button>
      </div>

      <div className="grid grid-cols-2 gap-x-2 gap-y-1">
        <span className="text-slate-400">Hero</span>
        <span className="text-right font-semibold uppercase">
          {snapshot.heroId} {snapshot.enabled ? '(MOBA)' : '(Legacy)'}
        </span>

        <span className="text-slate-400">State</span>
        <span className={`text-right font-bold uppercase ${stateColor}`}>
          {snapshot.state}
        </span>

        <span className="text-slate-400">AS / Bonus</span>
        <span className="text-right">
          {snapshot.attackAS.toFixed(2)} / +{Math.round(snapshot.bonusAS * 100)}%
        </span>

        <span className="text-slate-400">attackCycle</span>
        <span className="text-right">{snapshot.attackCycleSec.toFixed(3)}s</span>

        <span className="text-slate-400">windup / back</span>
        <span className="text-right">
          {snapshot.windupSec.toFixed(3)}s / {snapshot.backswingSec.toFixed(3)}s
        </span>

        <span className="text-slate-400">Next AA in</span>
        <span className="text-right font-semibold text-cyan-300">
          {snapshot.cooldownRemainingSec.toFixed(3)}s
        </span>

        <span className="text-slate-400">Target ID</span>
        <span className="text-right">{snapshot.targetId ?? '—'}</span>

        <span className="text-slate-400">Edge Dist</span>
        <span className="text-right">
          {snapshot.targetDistMeters !== null
            ? `${snapshot.targetDistMeters.toFixed(2)}m / ${snapshot.attackRangeMeters.toFixed(2)}m`
            : `— / ${snapshot.attackRangeMeters.toFixed(2)}m`}
        </span>

        <span className="text-slate-400">Variant</span>
        <span className="text-right truncate">
          #{(snapshot.attackIndex % 4) + 1} {snapshot.variantName}
        </span>

        <span className="text-slate-400">Hit / Miss</span>
        <span className="text-right">
          {snapshot.hitsLanded} / {snapshot.hitsMissed}
        </span>

        <span className="text-slate-400">Last Result</span>
        <span className="text-right text-[10px] text-amber-200">{snapshot.lastHitResult}</span>
      </div>

      <div className="mt-2.5 flex gap-1.5 border-t border-white/10 pt-2">
        <button
          type="button"
          onClick={() => onSetASOverride(1.0, null)}
          className="flex-1 cursor-pointer rounded bg-white/10 px-1.5 py-1 text-[10px] font-semibold hover:bg-amber-500/30"
        >
          AS 1.0
        </button>
        <button
          type="button"
          onClick={() => onSetASOverride(null, 1.0)}
          className="flex-1 cursor-pointer rounded bg-white/10 px-1.5 py-1 text-[10px] font-semibold hover:bg-sky-500/30"
        >
          +100% AS
        </button>
        <button
          type="button"
          onClick={() => onSetASOverride(null, null)}
          className="flex-1 cursor-pointer rounded bg-white/10 px-1.5 py-1 text-[10px] font-semibold hover:bg-emerald-500/30"
        >
          Reset
        </button>
      </div>
    </div>
  );
}
