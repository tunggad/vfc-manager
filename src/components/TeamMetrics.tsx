/**
 * One compact row of team metrics. Strength (the balancing target) is the big tile;
 * team spirit (admins only), defense and attack are small tiles next to it.
 * No hooks, so server and client components can use it.
 */

const signed = (d: number) => `${d > 0 ? "+" : "−"}${Math.abs(d).toFixed(1)}`;

function Diff({ value, avg, className = "" }: { value: number; avg: number; className?: string }) {
  const d = value - avg;
  if (Math.abs(d) < 0.05) return <span className={`text-slate-400 ${className}`}>±0</span>;
  return <span className={`${d > 0 ? "text-pitch-700" : "text-red-700"} ${className}`}>{signed(d)}</span>;
}

export type Metric = { value: number; avg: number };
export type MetricLabels = {
  power: string;
  defense: string;
  offense: string;
  /** Short tile labels; the full names go into the tooltip and screen-reader text. */
  defenseShort: string;
  offenseShort: string;
  morale?: { title: string; short: string; good: string; ok: string; low: string; none: string };
};

function moraleTone(value: number | null, l: NonNullable<MetricLabels["morale"]>) {
  if (value === null) return { box: "border-slate-200 bg-slate-50 text-slate-500", bar: "bg-slate-300", word: l.none, icon: "–" };
  if (value >= 6.5) return { box: "border-emerald-300 bg-emerald-50 text-emerald-800", bar: "bg-emerald-600", word: l.good, icon: "▲" };
  if (value >= 5) return { box: "border-sky-200 bg-sky-50 text-sky-900", bar: "bg-sky-600", word: l.ok, icon: "●" };
  return { box: "border-amber-300 bg-amber-50 text-amber-900", bar: "bg-amber-500", word: l.low, icon: "▼" };
}

const small = "min-w-0 rounded-md border px-1.5 py-1";
const smallLabel = "truncate text-[10px] font-medium leading-tight";

export function TeamMetrics({
  power,
  defense,
  offense,
  morale,
  labels,
}: {
  power: Metric;
  defense?: Metric | null;
  offense?: Metric | null;
  /** Team spirit (shown to everyone). `null` = team too small to show it; omit to hide the tile. */
  morale?: number | null;
  labels: MetricLabels;
}) {
  const showMorale = morale !== undefined && labels.morale;
  const tone = showMorale ? moraleTone(morale, labels.morale!) : null;
  const cols = 1 + (showMorale ? 1 : 0) + (defense ? 1 : 0) + (offense ? 1 : 0);
  const grid = ["grid-cols-1", "grid-cols-[1.4fr_1fr]", "grid-cols-[1.4fr_1fr_1fr]", "grid-cols-[1.4fr_1fr_1fr_1fr]"][cols - 1];
  return (
    <div className={`grid items-stretch gap-1 ${grid}`}>
      <div className="flex flex-col justify-center rounded-md border border-pitch-600/40 bg-pitch-50 px-2 py-1 text-pitch-900">
        <p className="text-[10px] font-semibold uppercase leading-tight tracking-wide text-pitch-700">{labels.power}</p>
        <p className="leading-none">
          <span className="text-2xl font-bold tabular-nums">{power.value.toFixed(1)}</span>
          <Diff value={power.value} avg={power.avg} className="ml-1 text-[11px] font-medium" />
        </p>
      </div>
      {showMorale && tone && (
        <div className={`${small} ${tone.box}`} title={`${labels.morale!.title}: ${tone.word}`}>
          <p className={smallLabel}>
            <span aria-hidden>{labels.morale!.short}</span>
            <span className="sr-only">{labels.morale!.title}</span>
          </p>
          <p className="whitespace-nowrap text-sm font-semibold tabular-nums">
            <span aria-hidden className="text-[11px]">♥</span> {morale === null ? "–" : morale.toFixed(1)}{" "}
            <span aria-hidden className="text-[10px]">{tone.icon}</span>
            <span className="sr-only"> {tone.word}</span>
          </p>
          {morale !== null && (
            <div className="relative mt-0.5 h-1 rounded-full bg-white/80" aria-hidden>
              <div className={`h-full rounded-full ${tone.bar}`} style={{ width: `${((morale - 1) / 9) * 100}%` }} />
              <div className="absolute inset-y-[-1px] left-1/2 w-px bg-slate-400" />
            </div>
          )}
        </div>
      )}
      {(
        [
          [labels.defense, labels.defenseShort, defense],
          [labels.offense, labels.offenseShort, offense],
        ] as const
      ).map(([label, short, m]) =>
        m ? (
          <div key={label} className={`${small} border-slate-200 bg-slate-50`} title={label}>
            <p className={`${smallLabel} text-slate-500`}>
              <span aria-hidden>{short}</span>
              <span className="sr-only">{label}</span>
            </p>
            <p className="text-sm font-semibold tabular-nums">{m.value.toFixed(1)}</p>
            <Diff value={m.value} avg={m.avg} className="block text-[10px] leading-tight" />
          </div>
        ) : null,
      )}
    </div>
  );
}
