"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { PaymentMethod, PaymentStatus } from "@/src/lib/desk/summary";

const METHODS: { value: PaymentMethod; label: string }[] = [
  { value: "cash", label: "Cash" },
  { value: "apple_pay", label: "Apple Pay" },
  { value: "other", label: "Other" },
];

const LABEL: Record<PaymentMethod, string> = {
  cash: "Cash",
  apple_pay: "Apple Pay",
  other: "Other",
};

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
      <div className="desk-payment-result">
        <span
          className={`text-sm font-semibold ${status === "paid" ? "text-accent" : "text-destructive"}`}
        >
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
    <div className="desk-payment">
      <label className="flex items-center gap-2 text-sm text-muted">
        Collected $
        <input
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
          aria-label="Amount collected, tip included"
          className="h-11 w-24 rounded-lg border border-[rgb(var(--tint-rgb)/0.15)] bg-background px-3 text-foreground outline-none focus:border-accent"
        />
        <span className="text-xs">tip included</span>
      </label>
      <div className="desk-payment-actions">
        {METHODS.map((m) => (
          <button
            key={m.value}
            type="button"
            disabled={busy}
            onClick={() => save("paid", m.value)}
            className="desk-payment-button"
          >
            {m.label}
          </button>
        ))}
        <button
          type="button"
          disabled={busy}
          onClick={() => save("no_show")}
          className="desk-no-show"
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
