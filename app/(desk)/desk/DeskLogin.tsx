"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LockKeyhole, ArrowRight } from "lucide-react";
import { Brand, Barcode } from "@/components/ui/Brand";
import { ThemeToggle } from "@/components/layout/ThemeToggle";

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
        body: JSON.stringify({
          email: form.get("email"),
          password: form.get("password"),
        }),
      });
      if (!res.ok) throw new Error();
      router.refresh();
    } catch {
      setError("That email and password didn't work.");
      setBusy(false);
    }
  }

  return (
    <div className="desk-login-shell">
      <header className="desk-header">
        <div className="desk-identity">
          <Brand />
          <span>THE DESK</span>
        </div>
        <ThemeToggle />
      </header>
      <div className="desk-login-grid">
        <aside className="desk-login-intro">
          <span className="section-kicker">BEHIND THE CHAIR</span>
          <h1>
            Good cuts. <br />
            Smooth <br />
            <span>running.</span>
          </h1>
          <p>
            Your schedule, your payments, your shop.
            <br />
            Everything in its place.
          </p>
          <Barcode />
        </aside>
        <section className="desk-login-card" aria-labelledby="desk-login-title">
          <span className="desk-lock">
            <LockKeyhole size={24} aria-hidden="true" />
          </span>
          <h2 id="desk-login-title">Back to business.</h2>
          <p>Sign in with your admin account.</p>
          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <label htmlFor="desk-email" className="desk-field-label">
              Email address
            </label>
            <input
              id="desk-email"
              name="email"
              type="email"
              autoComplete="username"
              required
              placeholder="Email"
              className="h-12 w-full rounded-xl border border-[rgb(var(--tint-rgb)/0.15)] bg-bg-elevated px-4 outline-none focus:border-accent"
            />
            <label htmlFor="desk-password" className="desk-field-label">
              Password
            </label>
            <input
              id="desk-password"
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
            <button type="submit" disabled={busy} className="desk-login-submit">
              {busy ? "Signing in…" : "Sign in"}
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </form>
          <p className="desk-private-note">
            <LockKeyhole size={13} aria-hidden="true" />
            Private access for the shop team.
          </p>
        </section>
      </div>
    </div>
  );
}
