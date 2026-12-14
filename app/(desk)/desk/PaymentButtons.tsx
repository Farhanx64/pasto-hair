"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { PaymentMethod, PaymentStatus } from "@/src/lib/desk/summary";

const METHODS: { value: PaymentMethod; label: string }[] = [
  { value: "cash", label: "Cash" },
  { value: "apple_pay", label: "Apple Pay" },
  { value: "other", label: "Other" },
];

const LABEL: Record<PaymentMethod, string> = { cash: "Cash", apple_pay: "Apple Pay", other: "Other" };

export function PaymentButtons({
  id,
  total,
  status,
  method,
  amountPaid,
}: {
  id: string | number;
  total: number;
  status: PaymentStatus;
  method: PaymentMethod | null;
  amountPaid: number | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [amount, setAmount] = useState(String(amountPaid ?? total));
  const [error, setError] = useState<string | null>(null);

  async function save(next: PaymentStatus, nextMethod?: PaymentMethod) {
    setError(null);
    const parsed = Number(amount);
    const res = await fetch("/api/desk/payment", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id,
        status: next,
        method: nextMethod,
        amount: next === "paid" && Number.isFinite(parsed) ? parsed : undefined,
      }),
    });
    if (!res.ok) {
      setError("Didn't save. Try again.");
      return;
    }
    startTransition(() => router.refresh());
  }

  const busy = pending;

  if (status === "paid" || status === "no_show") {
    return (
      <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-[rgb(var(--tint-rgb)/0.05)] px-3 py-2">
        <span className={`text-sm font-semibold ${status === "paid" ? "text-accent" : "text-destructive"}`}>
          {status === "paid"
            ? `Paid ${(amountPaid ?? total).toLocaleString("en-US", { style: "currency", currency: "USD" })} · ${LABEL[method ?? "other"]}`
            : "No-show"}
        </span>
        <button
          type="button"
          disabled={busy}
          onClick={() => save("unpaid")}
          className="h-11 px-3 text-sm text-muted underline-offset-4 hover:underline disabled:opacity-60"
        >
          Undo
        </button>
      </div>
    );
  }

  return (
    <div className="mt-3">
      <label className="flex items-center gap-2 text-sm text-muted">
        Got $
        <input
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
          aria-label="Amount collected, tip included"
          className="h-11 w-24 rounded-lg border border-[rgb(var(--tint-rgb)/0.15)] bg-background px-3 text-foreground outline-none focus:border-accent"
        />
        <span className="text-xs">tip included</span>
      </label>
      <div className="mt-2 grid grid-cols-4 gap-2">
        {METHODS.map((m) => (
          <button
            key={m.value}
            type="button"
            disabled={busy}
            onClick={() => save("paid", m.value)}
            className="h-11 rounded-xl bg-accent px-1 text-sm font-semibold text-background disabled:opacity-60"
          >
            {m.label}
          </button>
        ))}
        <button
          type="button"
          disabled={busy}
          onClick={() => save("no_show")}
          className="h-11 rounded-xl border border-[rgb(var(--destructive-rgb)/0.5)] px-1 text-sm font-semibold text-destructive disabled:opacity-60"
        >
          No-show
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
