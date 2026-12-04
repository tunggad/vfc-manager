/** Small presentational pieces for team cards. No hooks, so server and client components can use them. */

const signed = (d: number) => `${d > 0 ? "+" : "−"}${Math.abs(d).toFixed(1)}`;

/** A team total with its difference to the average of all teams. */
export function LineMeter({ label, value, avg }: { label: string; value: number; avg: number }) {
  const diff = value - avg;
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5">
      <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className="text-lg font-semibold leading-tight tabular-nums">
        {value.toFixed(1)}
        {Math.abs(diff) >= 0.05 && (
          <span className={`ml-1 text-xs font-medium ${diff > 0 ? "text-pitch-700" : "text-red-700"}`}>{signed(diff)}</span>
        )}
      </p>
    </div>
  );
}

export type MoraleLabels = { title: string; good: string; ok: string; low: string; none: string };

/** Team spirit (1–10, neutral 5.5): tone, icon, word and a scale bar, so it does not rely on color alone. */
export function MoraleBadge({ value, labels }: { value: number | null; labels: MoraleLabels }) {
  const tone =
    value === null
      ? { box: "border-slate-200 bg-slate-50 text-slate-500", bar: "bg-slate-300", word: labels.none, icon: "–" }
      : value >= 6.5
        ? { box: "border-emerald-300 bg-emerald-50 text-emerald-800", bar: "bg-emerald-600", word: labels.good, icon: "▲" }
        : value >= 5
          ? { box: "border-sky-200 bg-sky-50 text-sky-900", bar: "bg-sky-600", word: labels.ok, icon: "●" }
          : { box: "border-amber-300 bg-amber-50 text-amber-900", bar: "bg-amber-500", word: labels.low, icon: "▼" };
  const pct = value === null ? 0 : ((value - 1) / 9) * 100;
  return (
    <div className={`rounded-lg border px-2.5 py-1.5 ${tone.box}`}>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[11px] font-medium uppercase tracking-wide">♥ {labels.title}</p>
        <p className="whitespace-nowrap">
          <span className="text-lg font-semibold tabular-nums">{value === null ? "–" : value.toFixed(1)}</span>
          <span className="ml-1.5 text-xs font-medium">
            <span aria-hidden>{tone.icon}</span> {tone.word}
          </span>
        </p>
      </div>
      {value !== null && (
        <div className="relative mt-1 h-1.5 rounded-full bg-white/80" aria-hidden>
          <div className={`h-full rounded-full ${tone.bar}`} style={{ width: `${pct}%` }} />
          {/* neutral 5.5 */}
          <div className="absolute inset-y-[-2px] left-1/2 w-px bg-slate-400" />
        </div>
      )}
    </div>
  );
}
