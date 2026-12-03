/**
 * eFootball-style radar ("diamond") of attribute values on the 1–5 scale.
 * One series: the polygon is green, all text stays in slate text colors.
 * Every axis is labeled with its name and value, so no legend is needed.
 */
export type RadarAxis = { label: string; value: number | undefined };

const R = 92; // radius of the 5.0 ring
const LEVELS = [1, 2, 3, 4, 5];

const point = (i: number, n: number, v: number) => {
  const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
  const r = (R * v) / 5;
  return [r * Math.cos(a), r * Math.sin(a)] as const;
};
const path = (pts: (readonly [number, number])[]) => pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

export function RadarChart({ axes, title }: { axes: RadarAxis[]; title: string }) {
  const n = axes.length;
  const values = axes.map((a) => a.value ?? 0);

  return (
    <figure className="mx-auto w-full max-w-sm">
      <svg viewBox="-180 -140 360 285" role="img" aria-label={`${title}: ${axes.map((a) => `${a.label} ${a.value?.toFixed(1) ?? "–"}`).join(", ")}`} className="h-auto w-full overflow-visible">
        {/* grid rings at 1–5 */}
        {LEVELS.map((lv) => (
          <polygon
            key={lv}
            points={path(axes.map((_, i) => point(i, n, lv)))}
            fill={lv === 5 ? "#f8fafc" : "none"}
            stroke="#e2e8f0"
            strokeWidth={lv === 5 ? 1.5 : 1}
          />
        ))}
        {/* spokes */}
        {axes.map((_, i) => {
          const [x, y] = point(i, n, 5);
          return <line key={i} x1={0} y1={0} x2={x} y2={y} stroke="#e2e8f0" strokeWidth={1} />;
        })}
        {/* the player's shape */}
        <polygon
          points={path(values.map((v, i) => point(i, n, v)))}
          fill="#15803d"
          fillOpacity={0.28}
          stroke="#15803d"
          strokeWidth={2}
          strokeLinejoin="round"
        />
        {values.map((v, i) => {
          const [x, y] = point(i, n, v);
          return (
            <circle key={i} cx={x} cy={y} r={4} fill="#15803d" stroke="#fff" strokeWidth={2}>
              <title>{`${axes[i].label}: ${axes[i].value?.toFixed(1) ?? "–"}`}</title>
            </circle>
          );
        })}
        {/* labels outside each corner: name + value */}
        {axes.map((a, i) => {
          const [x, y] = point(i, n, 5.9);
          const anchor = Math.abs(x) < 8 ? "middle" : x > 0 ? "start" : "end";
          const dy = y < -40 ? -14 : y > 40 ? 4 : -6;
          return (
            <text key={i} x={x} y={y + dy} textAnchor={anchor} className="fill-slate-600" fontSize={12}>
              <tspan x={x} dy={0}>{a.label}</tspan>
              <tspan x={x} dy={16} className="fill-slate-900" fontSize={15} fontWeight={800}>
                {a.value?.toFixed(1) ?? "–"}
              </tspan>
            </text>
          );
        })}
      </svg>
    </figure>
  );
}
