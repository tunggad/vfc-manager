/** Colors that link the members of a "play together" group (full class names for Tailwind). */
const STYLES = [
  { chip: "bg-violet-100 text-violet-800 ring-1 ring-violet-300", border: "border-l-violet-400" },
  { chip: "bg-rose-100 text-rose-800 ring-1 ring-rose-300", border: "border-l-rose-400" },
  { chip: "bg-teal-100 text-teal-800 ring-1 ring-teal-300", border: "border-l-teal-400" },
  { chip: "bg-orange-100 text-orange-800 ring-1 ring-orange-300", border: "border-l-orange-400" },
  { chip: "bg-indigo-100 text-indigo-800 ring-1 ring-indigo-300", border: "border-l-indigo-400" },
  { chip: "bg-lime-100 text-lime-800 ring-1 ring-lime-300", border: "border-l-lime-500" },
  { chip: "bg-fuchsia-100 text-fuchsia-800 ring-1 ring-fuchsia-300", border: "border-l-fuchsia-400" },
  { chip: "bg-cyan-100 text-cyan-800 ring-1 ring-cyan-300", border: "border-l-cyan-400" },
];

export const groupStyle = (color: number) => STYLES[color % STYLES.length];

/** The "🔗 A" chip. */
export function GroupChip({ label, color, title, className = "" }: { label: string; color: number; title?: string; className?: string }) {
  return (
    <span title={title} className={`inline-flex items-center rounded-full px-1.5 text-xs font-semibold ${groupStyle(color).chip} ${className}`}>
      <span aria-hidden>🔗</span>&nbsp;{label}
    </span>
  );
}
