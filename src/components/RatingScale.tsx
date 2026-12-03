"use client";

/** Row of five buttons (radio inputs) for a 1–5 rating. */
export function RatingScale({
  name,
  label,
  hint,
  value,
  onChange,
  required = true,
}: {
  name: string;
  label: string;
  hint?: string;
  value: number | undefined;
  onChange: (v: number) => void;
  required?: boolean;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-medium">{label}</span>
        {hint && <span className="text-right text-xs text-slate-500">{hint}</span>}
      </div>
      <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label={label}>
        {[1, 2, 3, 4, 5].map((v) => (
          <label key={v} className="cursor-pointer">
            <input
              type="radio"
              name={name}
              value={v}
              required={required}
              className="peer sr-only"
              checked={value === v}
              onChange={() => onChange(v)}
            />
            <span className="block rounded-lg border border-slate-300 py-2 text-center font-semibold peer-checked:border-pitch-600 peer-checked:bg-pitch-600 peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-pitch-100">
              {v}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}
