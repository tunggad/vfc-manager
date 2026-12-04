"use client";

import { useEffect, useRef, useState } from "react";
import { Link, usePathname } from "@/i18n/navigation";

export type NavItem = { href: string; label: string };

/** Burger button (top-left, below the lg breakpoint) that opens the navigation as a panel under the header. */
export function MobileMenu({ items, adminItems, labels }: { items: NavItem[]; adminItems: NavItem[]; labels: { menu: string; close: string; admin: string } }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const panel = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  // close on navigation
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && (setOpen(false), button.current?.focus());
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!panel.current?.contains(target) && !button.current?.contains(target)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`));
  const link = (i: NavItem) => (
    <Link
      key={i.href}
      href={i.href}
      aria-current={isActive(i.href) ? "page" : undefined}
      className={`block rounded-lg px-3 py-2.5 text-base ${isActive(i.href) ? "bg-white/15 font-semibold" : "hover:bg-white/10"}`}
    >
      {i.label}
    </Link>
  );

  return (
    <div className="lg:hidden">
      <button
        ref={button}
        type="button"
        className="-ml-2 flex h-10 w-10 items-center justify-center rounded-md hover:bg-white/10"
        aria-label={open ? labels.close : labels.menu}
        aria-expanded={open}
        aria-controls="mobile-menu"
        onClick={() => setOpen((o) => !o)}
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
        </svg>
      </button>
      {open && (
        <div ref={panel} id="mobile-menu" className="absolute inset-x-0 top-full border-t border-white/10 bg-pitch-900 px-3 pb-3 pt-2 shadow-lg">
          <nav className="space-y-0.5" aria-label={labels.menu}>
            {items.map(link)}
            {adminItems.length > 0 && (
              <>
                <p className="px-3 pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-white/60">{labels.admin}</p>
                {adminItems.map(link)}
              </>
            )}
          </nav>
        </div>
      )}
    </div>
  );
}
