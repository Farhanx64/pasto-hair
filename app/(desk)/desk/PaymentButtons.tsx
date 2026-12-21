"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { PaymentMethod, PaymentStatus } from "@/src/lib/desk/summary";

const METHODS: PaymentMethod[] = ["cash", "cash_app", "apple_pay", "other"];

const LABEL: Record<PaymentMethod, string> = {
  cash: "Cash",
  cash_app: "Cash App",
  apple_pay: "Apple Pay",
  other: "Other",
};

function MethodIcon({ method }: { method: PaymentMethod }) {
  if (method === "cash") {
    return (
      <span aria-hidden="true" className="text-xl leading-none">
        💵
      </span>
    );
  }
  if (method === "cash_app") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22">
        <rect width="24" height="24" rx="6" fill="#00D64F" />
        <text
          x="12"
          y="17.5"
          textAnchor="middle"
          fontSize="16"
          fontWeight="800"
          fontFamily="system-ui, sans-serif"
          fill="#fff"
        >
          $
        </text>
      </svg>
    );
  }
  if (method === "apple_pay") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
        <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" />
      </svg>
    );
  }
  return <span>Other</span>;
}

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
            ? (
                <span className="inline-flex items-center gap-1.5">
                  {`Paid ${(amountPaid ?? total).toLocaleString("en-US", { style: "currency", currency: "USD" })} ·`}
                  <MethodIcon method={method ?? "other"} />
                  {(method ?? "other") !== "other" && <span className="sr-only">{LABEL[method ?? "other"]}</span>}
                </span>
              )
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
            key={m}
            type="button"
            disabled={busy}
            onClick={() => save("paid", m)}
            aria-label={`Paid with ${LABEL[m]}`}
            title={LABEL[m]}
            className="desk-payment-button"
          >
            <MethodIcon method={m} />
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
