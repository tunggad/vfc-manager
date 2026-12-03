import { useTranslations } from "next-intl";
import { attrsOf, requiredSets } from "@/domain/positions";
import { PROVISIONAL_BELOW } from "@/domain/scoring";
import type { PlayerView } from "@/server/players";
import { RadarChart } from "./RadarChart";

/**
 * One radar per attribute set (outfield / goalkeeper): the combined values once 3 others
 * rated the set, before that the self-evaluation.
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
          {(() => {
            // Below 3 ratings from others the combined values could reveal a single
            // rater's values, so the chart shows only the player's self-evaluation.
            const enough = (player.peerCounts[s] ?? 0) >= PROVISIONAL_BELOW;
            const values = enough ? player.attributes[s] : player.selfAttributes[s];
            if (!values) return <p className="rounded-lg bg-slate-100 p-2 text-sm text-slate-600">{t("rate.noValues")}</p>;
            return (
              <>
                <RadarChart
                  title={t(`eval.set_${s}`)}
                  axes={attrsOf(s).map((a) => ({ label: t(`attrs.${a}`), value: values[a] }))}
                />
                <p className="text-center text-xs text-slate-500">
                  {enough ? t("rate.radarCombined") : t("rate.radarSelf", { min: PROVISIONAL_BELOW })}
                </p>
              </>
            );
          })()}
        </div>
      ))}
    </div>
  );
}
