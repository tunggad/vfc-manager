import { useTranslations } from "next-intl";
import { POSITION_LABEL } from "@/domain/positions";
import { tierOf, type Tier } from "@/domain/scoring";
import type { PlayerView } from "@/server/players";
import { CardPortrait } from "./CardPortrait";

export const TIER_STYLE: Record<Tier, { bg: string; text: string; accent: string }> = {
  none:   { bg: "linear-gradient(160deg,#cbd5e1 0%,#64748b 100%)", text: "#0f172a", accent: "rgba(15,23,42,.15)" },
  bronze: { bg: "linear-gradient(160deg,#e3a571 0%,#9c5a2c 55%,#5e3317 100%)", text: "#2a1407", accent: "rgba(42,20,7,.18)" },
  silver: { bg: "linear-gradient(160deg,#f8fafc 0%,#cbd5e1 45%,#7b8794 100%)", text: "#111827", accent: "rgba(17,24,39,.14)" },
  gold:   { bg: "linear-gradient(160deg,#fff3b0 0%,#f2c94c 40%,#b8860b 100%)", text: "#3b2a00", accent: "rgba(59,42,0,.16)" },
  legend: { bg: "linear-gradient(160deg,#3b1d72 0%,#120a2a 55%,#05040c 100%)", text: "#f5e9ff", accent: "rgba(196,160,255,.25)" },
};

export { initials } from "./CardPortrait";

/** eFootball-style card: score + positions top left, number top right, name at the bottom. */
export function PlayerCard({ player, className = "" }: { player: PlayerView; className?: string }) {
  const t = useTranslations("card");
  const [main, second] = player.scores;
  const tier = tierOf(main?.total);
  const s = TIER_STYLE[tier];

  return (
    <div
      className={`relative aspect-[5/7] w-64 overflow-hidden rounded-2xl shadow-xl ring-1 ring-black/10 select-none ${className}`}
      style={{ background: s.bg, color: s.text }}
    >
      {/* diagonal sheen */}
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(115deg,transparent_35%,rgba(255,255,255,.35)_45%,transparent_55%)]" />

      {player.artUrl ? (
        // AI portrait: picture on the right fading into the card, stats in their own column on the left
        <>
          <div className="absolute top-0 right-0 bottom-[17%] left-[24%]">
            <CardPortrait uid={`c${player.id}`} name={player.displayName} jersey={player.jersey} avatarUrl={player.avatarUrl} artUrl={player.artUrl} shade={s.accent} fade="left" />
          </div>
          <div className="absolute top-4 left-3 z-10 flex w-[3.75rem] flex-col items-center gap-1.5 leading-none">
            <span className="text-[2rem] font-black tabular-nums">{main?.total?.toFixed(1) ?? "–"}</span>
            <span className="text-base font-extrabold">{main ? POSITION_LABEL[main.position] : "?"}</span>
            <span className="h-px w-8" style={{ background: s.text, opacity: 0.35 }} />
            {second && (
              <span className="text-center text-[11px] font-bold leading-tight">
                {POSITION_LABEL[second.position]}
                <br />
                {second.total?.toFixed(1) ?? "–"}
              </span>
            )}
            {main?.total !== undefined && main.provisional && (
              <span className="mt-1 rounded bg-amber-400 px-1 py-0.5 text-[8px] font-bold text-amber-950 uppercase shadow">{t("provisional")}</span>
            )}
          </div>
        </>
      ) : (
        <>
          <div className="absolute inset-x-6 top-[16%] bottom-[21%]">
            <CardPortrait uid={`c${player.id}`} name={player.displayName} jersey={player.jersey} avatarUrl={player.avatarUrl} artUrl={null} shade={s.accent} />
          </div>
          <div className="absolute top-4 left-4 z-10 flex flex-col items-center leading-none">
            <span className="text-5xl font-black tabular-nums">{main?.total?.toFixed(1) ?? "–"}</span>
            <span className="mt-1 text-lg font-extrabold">{main ? POSITION_LABEL[main.position] : "?"}</span>
            {second && (
              <span className="mt-2 rounded px-1.5 py-0.5 text-xs font-bold" style={{ background: s.accent }}>
                {POSITION_LABEL[second.position]} {second.total?.toFixed(1) ?? "–"}
              </span>
            )}
          </div>
          {player.shirtNumber !== null && (
            <span className="absolute top-3 right-4 z-10 text-4xl font-black opacity-40 tabular-nums">{player.shirtNumber}</span>
          )}
        </>
      )}

      <div className="absolute inset-x-0 bottom-0 z-10 px-3 pt-2 pb-3 text-center" style={{ background: s.accent }}>
        <p className="truncate text-lg font-black tracking-wide uppercase">{player.displayName}</p>
        <p className="text-xs font-semibold opacity-80">
          {[
            player.shirtNumber !== null && `#${player.shirtNumber}`,
            player.heightCm && `${player.heightCm} cm`,
            player.weightKg && `${player.weightKg} kg`,
          ]
            .filter(Boolean)
            .join(" · ") || "VFC"}
        </p>
      </div>

      {!player.artUrl && main?.total !== undefined && main.provisional && (
        <span className="absolute top-[42%] -right-9 rotate-45 bg-amber-400 px-10 py-0.5 text-[10px] font-bold text-amber-950 uppercase shadow">
          {t("provisional")}
        </span>
      )}
    </div>
  );
}

/** Small card for lists and (later) the pitch: score, avatar, name, number. */
export function CompactCard({ player }: { player: PlayerView }) {
  const main = player.scores[0];
  const s = TIER_STYLE[tierOf(main?.total)];
  return (
    <div className="flex w-20 flex-col items-center overflow-hidden rounded-lg shadow ring-1 ring-black/10" style={{ background: s.bg, color: s.text }}>
      <div className="flex w-full items-center justify-between px-1.5 pt-1 text-xs font-black">
        <span className="tabular-nums">{main?.total?.toFixed(1) ?? "–"}</span>
        <span className="opacity-60">{player.shirtNumber ?? ""}</span>
      </div>
      <div className="h-11 w-11 overflow-hidden rounded">
        <CardPortrait uid={`s${player.id}`} name={player.displayName} jersey={player.jersey} avatarUrl={player.avatarUrl} artUrl={player.artUrl} shade={s.accent} number={false} />
      </div>
      <p className="w-full truncate px-1 pb-1 text-center text-[11px] font-bold">{player.displayName}</p>
    </div>
  );
}
