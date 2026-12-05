"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { POSITION_LABEL } from "@/domain/positions";
import { loadPlayer } from "@/server/actions/players";
import type { PlayerView } from "@/server/players";
import { PlayerCard } from "./PlayerCard";
import { AttributeRadars } from "./AttributeRadars";

type Ctx = { open: (id: number, name: string) => void };
const FlyInContext = createContext<Ctx | null>(null);

/**
 * Wrap a list with this, then use <PlayerFlyInTrigger> on names: clicking one slides in
 * a panel with the player's card and attributes (from the right; full width on phones).
 */
/** meId null = a visitor who is not signed in (public view). */
export function PlayerFlyInProvider({ meId, children }: { meId: number | null; children: React.ReactNode }) {
  const t = useTranslations();
  const [state, setState] = useState<{ id: number; name: string } | null>(null);
  const [player, setPlayer] = useState<PlayerView | null | undefined>(undefined);
  const [visible, setVisible] = useState(false);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  const open = useCallback((id: number, name: string) => {
    opener.current = document.activeElement as HTMLElement | null;
    setState({ id, name });
    setPlayer(undefined);
    loadPlayer(id).then(setPlayer, () => setPlayer(null));
  }, []);

  const close = useCallback(() => setVisible(false), []);

  // Slide in after mounting; unmount after the slide-out transition.
  useEffect(() => {
    if (!state) return;
    const r = requestAnimationFrame(() => setVisible(true));
    closeBtn.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setVisible(false);
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(r);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [state]);

  const onTransitionEnd = () => {
    if (!visible) {
      setState(null);
      opener.current?.focus();
    }
  };

  return (
    <FlyInContext.Provider value={{ open }}>
      {children}
      {state && (
        <div className="fixed inset-0 z-30" role="dialog" aria-modal="true" aria-labelledby="flyin-title">
          <div
            className={`absolute inset-0 bg-slate-900/40 transition-opacity duration-200 ${visible ? "opacity-100" : "opacity-0"}`}
            onClick={close}
          />
          <aside
            onTransitionEnd={onTransitionEnd}
            className={`absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-white shadow-2xl transition-transform duration-200 ease-out ${
              visible ? "translate-x-0" : "translate-x-full"
            }`}
          >
            <header className="flex items-center gap-3 border-b border-slate-200 px-4 py-3">
              <h2 id="flyin-title" className="min-w-0 flex-1 truncate text-lg font-semibold">{state.name}</h2>
              <button ref={closeBtn} type="button" onClick={close} className="btn-secondary px-3 py-1" aria-label={t("common.close")}>
                ✕
              </button>
            </header>
            <div className="flex-1 space-y-5 overflow-y-auto p-4">
              {player === undefined && <p className="text-slate-500">{t("players.loading")}</p>}
              {player === null && <p className="text-slate-500">{t("errors.unknown")}</p>}
              {player && (
                <>
                  <PlayerCard player={player} className="mx-auto" />
                  {meId !== null && (
                    <dl className="grid grid-cols-3 gap-2 text-center text-sm">
                      <Fact label={t("profile.shirtNumber")} value={player.shirtNumber} />
                      <Fact label={t("profile.heightCm")} value={player.heightCm} />
                      <Fact label={t("profile.weightKg")} value={player.weightKg} />
                    </dl>
                  )}
                  {player.scores.length > 0 ? (
                    <p className="text-center text-sm text-slate-600">
                      {player.scores.map((s) => `${POSITION_LABEL[s.position]} ${s.total?.toFixed(1) ?? "–"}`).join(" · ")}
                    </p>
                  ) : (
                    <p className="text-center text-sm text-slate-500">{t("players.noProfile")}</p>
                  )}
                  <AttributeRadars player={player} stacked />
                </>
              )}
            </div>
            {player && (
              <footer className="border-t border-slate-200 p-4">
                <Link href={`/players/${player.id}`} className="btn w-full">
                  {player.id === meId ? t("players.openMine") : meId === null ? t("players.openPublic") : t("players.openFull")}
                </Link>
              </footer>
            )}
          </aside>
        </div>
      )}
    </FlyInContext.Provider>
  );
}

function Fact({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="rounded-lg bg-slate-50 px-2 py-2">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="font-semibold tabular-nums">{value ?? "–"}</dd>
    </div>
  );
}

/** Opens the fly-in from any element; null outside a PlayerFlyInProvider (e.g. public pages). */
export const usePlayerFlyIn = () => useContext(FlyInContext);

/** A player's name that opens the fly-in. */
export function PlayerFlyInTrigger({
  id,
  name,
  children,
  className = "max-w-full truncate text-left font-medium text-slate-900 underline decoration-slate-300 underline-offset-2 hover:text-pitch-700 hover:decoration-pitch-600",
  title,
}: {
  id: number;
  name: string;
  children?: React.ReactNode;
  className?: string;
  title?: string;
}) {
  const ctx = useContext(FlyInContext);
  return (
    <button type="button" onClick={() => ctx?.open(id, name)} className={className} title={title} aria-label={title}>
      {children ?? name}
    </button>
  );
}
