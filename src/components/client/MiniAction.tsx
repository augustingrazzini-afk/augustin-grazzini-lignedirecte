"use client";
import { useActionState } from "react";
import type { FormState } from "@/app/actions";

/** Petit bouton branché sur une Server Action (avec confirmation facultative), et son message. */
export function MiniAction({ action, id, label, confirm: ask, danger }: { action: (s: FormState, f: FormData) => Promise<FormState>; id: string; label: string; confirm?: string; danger?: boolean }) {
  const [state, run, pending] = useActionState(action, null);
  return (
    <form action={run} style={{ display: "inline-flex", gap: 6, alignItems: "center" }} onSubmit={(e) => { if (ask && !window.confirm(ask)) e.preventDefault(); }}>
      <input type="hidden" name="id" value={id} />
      <button className={`btn sm${danger ? " danger" : ""}`} disabled={pending}>{pending ? "…" : label}</button>
      {state?.error && <span className="small" style={{ color: "var(--red, #B3261E)" }} role="alert">{state.error}</span>}
      {state?.ok && <span className="small muted" role="status">✓ {state.ok}</span>}
    </form>
  );
}
