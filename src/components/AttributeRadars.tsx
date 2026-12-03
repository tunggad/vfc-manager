import { useTranslations } from "next-intl";
import { attrsOf, requiredSets } from "@/domain/positions";
import type { PlayerView } from "@/server/players";
import { RadarChart } from "./RadarChart";

/**
 * One radar per attribute set (outfield / goalkeeper) with the combined values
 * (self-evaluation ×2 + ratings from others), one decimal.
 */
/** stacked: always one column (for narrow containers such as the player fly-in). */
export function AttributeRadars({ player, stacked = false }: { player: PlayerView; stacked?: boolean }) {
  const t = useTranslations();
  const sets = requiredSets(player.positions);
  return (
    <div className={`grid gap-x-10 gap-y-6 ${sets.length > 1 && !stacked ? "md:grid-cols-2" : ""}`}>
      {sets.map((s) => (
        <div key={s} className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-semibold">{t(`eval.set_${s}`)}</h2>
            <span className="text-xs text-slate-500">{t("rate.ratedBy", { count: player.peerCounts[s] ?? 0 })}</span>
          </div>
          {(() => {
            const values = player.attributes[s];
            if (!values || Object.keys(values).length === 0)
              return <p className="rounded-lg bg-slate-100 p-2 text-sm text-slate-600">{t("rate.noValues")}</p>;
            return (
              <>
                <RadarChart
                  title={t(`eval.set_${s}`)}
                  axes={attrsOf(s).map((a) => ({ label: t(`attrs.${a}`), value: values[a] }))}
                />
                <p className="text-center text-xs text-slate-500">{t("rate.radarCombined")}</p>
              </>
            );
          })()}
        </div>
      ))}
    </div>
  );
}
