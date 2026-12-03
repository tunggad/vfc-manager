"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { POSITION_LABEL, type Position } from "@/domain/positions";

const OPEN_EVENT = "vfc:position-tip";
const TIP_WIDTH = 240;

/**
 * A position code that explains itself: click (or tap) shows a tooltip with the
 * position's name and role. Only one tooltip is open at a time; a click on it or outside it, or Escape, closes it.
 * Uses spans only, so it can sit inside a <p>.
 */
export function PositionBadge({
  position,
  children,
  className = "",
}: {
  position: Position;
  children?: React.ReactNode;
  className?: string;
}) {
  const t = useTranslations("positions");
  const id = useId();
  const [open, setOpen] = useState(false);
  const [alignRight, setAlignRight] = useState(false);
  const root = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const onOther = (e: Event) => (e as CustomEvent<string>).detail !== id && setOpen(false);
    window.addEventListener(OPEN_EVENT, onOther);
    return () => window.removeEventListener(OPEN_EVENT, onOther);
  }, [id]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const toggle = () => {
    if (!open) {
      const r = root.current!.getBoundingClientRect();
      setAlignRight(r.left + TIP_WIDTH > window.innerWidth - 8);
      window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: id }));
    }
    setOpen(!open);
  };

  return (
    <span ref={root} className="relative inline-block">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-describedby={open ? `${id}-tip` : undefined}
        className={`cursor-help underline decoration-dotted underline-offset-2 ${className}`}
      >
        {children ?? POSITION_LABEL[position]}
      </button>
      {open && (
        <span
          id={`${id}-tip`}
          role="tooltip"
          onClick={() => setOpen(false)}
          style={{ width: TIP_WIDTH }}
          className={`absolute top-full z-20 mt-1.5 block rounded-lg bg-slate-900 px-3 py-2 text-left text-sm font-normal text-white shadow-lg ${
            alignRight ? "right-0" : "left-0"
          }`}
        >
          <span className="block font-semibold">
            {POSITION_LABEL[position]} · {t(`${position}.name`)}
          </span>
          <span className="block text-slate-300">{t(`${position}.role`)}</span>
        </span>
      )}
    </span>
  );
}
