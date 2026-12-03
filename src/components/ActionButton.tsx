"use client";

import { useState, useTransition } from "react";
import { FormError } from "./FormError";

type Props = {
  /** A server action, usually bound to its arguments with .bind(null, …). */
  action: () => Promise<{ error?: string }>;
  children: React.ReactNode;
  className?: string;
  /** Asks for confirmation first when set. */
  confirm?: string;
};

export function ActionButton({ action, children, className = "btn-secondary", confirm }: Props) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <span className="inline-flex flex-col gap-1">
      <button
        type="button"
        className={className}
        disabled={pending}
        onClick={() => {
          if (confirm && !window.confirm(confirm)) return;
          start(async () => setError((await action()).error));
        }}
      >
        {children}
      </button>
      <FormError code={error} />
    </span>
  );
}
