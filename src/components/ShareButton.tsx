"use client";

import { useState } from "react";

/** Shares a link with the Web Share API (phones), or copies it to the clipboard. */
export function ShareButton({ path, title, labels }: { path: string; title: string; labels: { share: string; copied: string } }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="btn-secondary"
      onClick={async () => {
        const url = new URL(path, window.location.origin).toString();
        if (navigator.share) {
          try {
            await navigator.share({ title, url });
            return;
          } catch {
            // cancelled or not allowed: fall back to copying
          }
        }
        await navigator.clipboard?.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
    >
      {copied ? `✓ ${labels.copied}` : `↗ ${labels.share}`}
    </button>
  );
}
