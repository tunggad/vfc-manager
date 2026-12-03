"use client";

import { useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { removeEntry } from "@/server/actions/tournaments";
import { FormError } from "@/components/FormError";

/**
 * Remove button for a list entry. When an admin removes someone else, a dialog asks for
 * a reason (shown to all members); removing yourself or your own guest only asks to confirm.
 */
export function RemoveEntryButton({ entryId, name, needsReason }: { entryId: number; name: string; needsReason: boolean }) {
  const t = useTranslations("week");
  const tc = useTranslations("common");
  const dialog = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  const run = (why?: string) =>
    start(async () => {
      const r = await removeEntry(entryId, why);
      setError(r.error);
      if (!r.error) dialog.current?.close();
    });

  const onClick = () => {
    if (!needsReason) {
      if (window.confirm(t("removeConfirm", { name }))) run();
      return;
    }
    setReason("");
    setError(undefined);
    dialog.current?.showModal();
  };

  return (
    <>
      <button type="button" className="btn-secondary px-2 py-1 text-xs" disabled={pending} onClick={onClick}>
        {t("remove")}
      </button>
      {!needsReason && <FormError code={error} />}
      {needsReason && (
        <dialog
          ref={dialog}
          aria-labelledby={`remove-${entryId}-title`}
          className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-xl p-0 shadow-2xl backdrop:bg-slate-900/40"
        >
          <form
            className="space-y-3 p-5"
            onSubmit={(e) => {
              e.preventDefault();
              run(reason);
            }}
          >
            <h2 id={`remove-${entryId}-title`} className="text-lg font-semibold">{t("removeTitle", { name })}</h2>
            <label className="block space-y-1">
              <span className="text-sm font-medium">{t("removeReason")}</span>
              <textarea
                required
                minLength={3}
                maxLength={200}
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="input"
                autoFocus
              />
            </label>
            <p className="text-xs text-slate-500">{t("removeReasonHint")}</p>
            <FormError code={error} />
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => dialog.current?.close()}>
                {tc("cancel")}
              </button>
              <button className="btn-danger" disabled={pending || reason.trim().length < 3}>
                {t("remove")}
              </button>
            </div>
          </form>
        </dialog>
      )}
    </>
  );
}
