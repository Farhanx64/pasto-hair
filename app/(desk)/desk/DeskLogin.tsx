"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function DeskLogin() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/users/login", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
      });
      if (!res.ok) throw new Error();
      router.refresh();
    } catch {
      setError("That email and password didn't work.");
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-6">
      <h1 className="font-heading text-3xl font-semibold uppercase tracking-widest text-accent">Pasto Desk</h1>
      <p className="mt-1 text-sm text-muted">Sign in with your admin account.</p>
      <form onSubmit={onSubmit} className="mt-6 space-y-3">
        <input
          name="email"
          type="email"
          autoComplete="username"
          required
          placeholder="Email"
          className="h-12 w-full rounded-xl border border-[rgb(var(--tint-rgb)/0.15)] bg-bg-elevated px-4 outline-none focus:border-accent"
        />
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          placeholder="Password"
          className="h-12 w-full rounded-xl border border-[rgb(var(--tint-rgb)/0.15)] bg-bg-elevated px-4 outline-none focus:border-accent"
        />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={busy}
          className="h-12 w-full rounded-xl bg-accent font-semibold text-background disabled:opacity-60"
        >
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  );
}
