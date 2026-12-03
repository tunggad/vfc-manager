import { useTranslations } from "next-intl";
import { attrsOf, requiredSets } from "@/domain/positions";
import { PROVISIONAL_BELOW } from "@/domain/scoring";
import type { PlayerView } from "@/server/players";
import { RadarChart } from "./RadarChart";

/**
 * One radar per attribute set (outfield / goalkeeper). Hidden until 3 others rated
 * the set, so nobody can work out a single rater's values.
 */
export function AttributeRadars({ player }: { player: PlayerView }) {
  const t = useTranslations();
  const sets = requiredSets(player.positions);
  return (
    <div className={`grid gap-x-10 gap-y-6 ${sets.length > 1 ? "md:grid-cols-2" : ""}`}>
      {sets.map((s) => (
        <div key={s} className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-semibold">{t(`eval.set_${s}`)}</h2>
            <span className="text-xs text-slate-500">{t("rate.ratedBy", { count: player.peerCounts[s] ?? 0 })}</span>
          </div>
          {(player.peerCounts[s] ?? 0) < PROVISIONAL_BELOW ? (
            <p className="rounded-lg bg-slate-100 p-2 text-sm text-slate-600">
              {t("rate.detailsHidden", { min: PROVISIONAL_BELOW })}
            </p>
          ) : (
            <RadarChart
              title={t(`eval.set_${s}`)}
              axes={attrsOf(s).map((a) => ({ label: t(`attrs.${a}`), value: player.attributes[s]?.[a] }))}
            />
          )}
        </div>
      ))}
    </div>
  );
}
