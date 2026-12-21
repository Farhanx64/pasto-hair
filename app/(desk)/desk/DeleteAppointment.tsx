"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

export function DeleteAppointment({ id, label }: { id: string | number; label: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/desk/appointments", {
      method: "DELETE",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    setBusy(false);
    if (!res.ok) {
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      setError(data?.error ?? "Didn't delete. Try again.");
      return;
    }
    startTransition(() => router.refresh());
  }

  if (!confirming) {
    return (
      <button type="button" onClick={() => setConfirming(true)} className="desk-delete">
        Delete
      </button>
    );
  }

  return (
    <div className="desk-delete-confirm">
      <span>Delete {label}?</span>
      <div>
        <button type="button" disabled={busy || pending} onClick={() => setConfirming(false)}>
          Keep
        </button>
        <button type="button" disabled={busy || pending} onClick={remove} className="desk-delete-yes">
          {busy || pending ? "Deleting…" : "Delete"}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
