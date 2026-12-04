import { POSITION_LABEL } from "@/domain/positions";
import { tierOf } from "@/domain/scoring";
import { TIER_STYLE } from "./PlayerCard";

/**
 * An 8v8 pitch (portrait, own goal at the bottom). Children are positioned with normalised
 * coordinates via <PitchSpot>. No hooks, so server and client components can use it.
 */
export function Pitch({ children, className = "", innerRef }: { children?: React.ReactNode; className?: string; innerRef?: React.Ref<HTMLDivElement> }) {
  return (
    <div ref={innerRef} className={`relative aspect-[68/90] w-full overflow-hidden rounded-xl bg-pitch-700 shadow-inner ${className}`}>
      <svg viewBox="0 0 68 90" className="absolute inset-0 h-full w-full" preserveAspectRatio="none" aria-hidden>
        {Array.from({ length: 9 }, (_, i) => (
          <rect key={i} x="0" y={i * 10} width="68" height="5" fill="rgba(255,255,255,0.045)" />
        ))}
        <g fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="0.35">
          <rect x="2" y="2" width="64" height="86" />
          <line x1="2" y1="45" x2="66" y2="45" />
          <circle cx="34" cy="45" r="7" />
          <rect x="18" y="2" width="32" height="12" />
          <rect x="18" y="76" width="32" height="12" />
          <rect x="27" y="2" width="14" height="4.5" />
          <rect x="27" y="83.5" width="14" height="4.5" />
          <rect x="29" y="0.4" width="10" height="1.6" />
          <rect x="29" y="88" width="10" height="1.6" />
        </g>
        <circle cx="34" cy="45" r="0.6" fill="rgba(255,255,255,0.6)" />
      </svg>
      {children}
    </div>
  );
}

/** Centers its child on (x, y) of the pitch. */
export function PitchSpot({ x, y, children, className = "" }: { x: number; y: number; children: React.ReactNode; className?: string }) {
  return (
    <div className={`absolute -translate-x-1/2 -translate-y-1/2 ${className}`} style={{ left: `${x * 100}%`, top: `${y * 100}%` }}>
      {children}
    </div>
  );
}

export type CompactPlayer = {
  shortName: string;
  name: string;
  shirtNumber: number | null;
  score: number;
  /** Position shown on the card (the slot's or the player's). */
  label: keyof typeof POSITION_LABEL;
  isLead?: boolean;
  isGuest?: boolean;
};

/** Small card for the pitch and the bench: score, position, number, short name. About 60 px wide. */
export function CompactCard({ p, warn, highlight }: { p: CompactPlayer; warn?: string; highlight?: boolean }) {
  const s = TIER_STYLE[tierOf(p.score)];
  return (
    <div
      className={`relative flex w-[3.75rem] flex-col items-center overflow-hidden rounded-lg pb-1 pt-0.5 text-center shadow-md ring-1 sm:w-16 ${
        highlight ? "ring-2 ring-yellow-300" : warn ? "ring-2 ring-amber-400" : "ring-black/20"
      }`}
      style={{ background: s.bg, color: s.text }}
      title={warn ? `${p.name} · ${warn}` : p.name}
    >
      <div className="flex w-full items-start justify-between px-1 leading-none">
        <span className="text-[15px] font-black tabular-nums">{p.score.toFixed(1)}</span>
        {p.shirtNumber !== null && <span className="text-[10px] font-bold opacity-60 tabular-nums">{p.shirtNumber}</span>}
      </div>
      <span className="text-[9px] font-extrabold leading-tight">{POSITION_LABEL[p.label]}</span>
      <span className="mt-0.5 w-full truncate px-0.5 text-[11px] font-semibold leading-tight">{p.shortName}</span>
      {p.isLead && <span className="absolute bottom-0 left-0 rounded-tr bg-pitch-700 px-0.5 text-[7px] font-bold leading-tight text-white">C</span>}
      {p.isGuest && <span className="absolute bottom-1 right-1 h-1.5 w-1.5 rounded-full bg-sky-500 ring-1 ring-white" aria-hidden />}
      {warn && <span className="absolute left-0.5 top-4 text-[10px] font-black text-amber-600" aria-hidden>!</span>}
    </div>
  );
}

/** Empty template slot. */
export function EmptySlot({ label, active }: { label: keyof typeof POSITION_LABEL; active?: boolean }) {
  return (
    <div
      className={`flex h-[4.25rem] w-[3.75rem] items-center justify-center rounded-lg border-2 border-dashed text-[11px] font-bold sm:w-16 ${
        active ? "border-yellow-300 bg-white/25 text-white" : "border-white/50 bg-white/10 text-white/80"
      }`}
    >
      {POSITION_LABEL[label]}
    </div>
  );
}
