"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import { addonAllowedFor } from "@/src/lib/booking/addons";

type ServiceOption = { id: string; name: string; price: number; durationMinutes: number };
type AddonOption = ServiceOption & { services?: (string | { id?: string | null } | null)[] | null };

export function AddAppointment({
  date,
  services,
  addons,
}: {
  date: string;
  services: ServiceOption[];
  addons: AddonOption[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [serviceId, setServiceId] = useState(services[0]?.id ?? "");
  const [addonIds, setAddonIds] = useState<string[]>([]);

  const offered = addons.filter((a) => addonAllowedFor(a, serviceId));

  function pickService(id: string) {
    setServiceId(id);
    setAddonIds((ids) => ids.filter((x) => addons.some((a) => a.id === x && addonAllowedFor(a, id))));
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    const res = await fetch("/api/desk/appointments", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: form.get("name"),
        phone: form.get("phone"),
        email: form.get("email"),
        notes: form.get("notes"),
        date: form.get("date"),
        time: form.get("time"),
        serviceId,
        addonIds,
      }),
    });
    setBusy(false);
    if (!res.ok) {
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      setError(data?.error ?? "Didn't save. Try again.");
      return;
    }
    setOpen(false);
    setAddonIds([]);
    const picked = String(form.get("date"));
    startTransition(() => {
      if (picked !== date) router.push(`?date=${picked}`);
      else router.refresh();
    });
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="desk-add-button">
        <Plus size={18} aria-hidden="true" /> Add appointment
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="desk-add-form">
      <div className="desk-add-head">
        <h3>New appointment</h3>
        <button type="button" onClick={() => setOpen(false)} aria-label="Close">
          <X size={20} />
        </button>
      </div>
      <div className="desk-add-grid">
        <label>
          Name
          <input name="name" required autoComplete="off" />
        </label>
        <label>
          Phone
          <input name="phone" type="tel" required autoComplete="off" />
        </label>
        <label className="desk-add-wide">
          Email <span>optional, sends them a confirmation</span>
          <input name="email" type="email" autoComplete="off" />
        </label>
        <label>
          Date
          <input name="date" type="date" required defaultValue={date} />
        </label>
        <label>
          Time
          <input name="time" type="time" required step={300} />
        </label>
        <label className="desk-add-wide">
          Service
          <select value={serviceId} onChange={(e) => pickService(e.target.value)} required>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} · ${s.price} · {s.durationMinutes} min
              </option>
            ))}
          </select>
        </label>
        {offered.length > 0 && (
          <fieldset className="desk-add-wide">
            <legend>Add-ons</legend>
            <div className="desk-add-addons">
              {offered.map((a) => (
                <label key={a.id}>
                  <input
                    type="checkbox"
                    checked={addonIds.includes(a.id)}
                    onChange={(e) =>
                      setAddonIds((ids) => (e.target.checked ? [...ids, a.id] : ids.filter((x) => x !== a.id)))
                    }
                  />
                  {a.name} +${a.price}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <label className="desk-add-wide">
          Note <span>optional</span>
          <input name="notes" autoComplete="off" />
        </label>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy || pending} className="desk-payment-button desk-add-submit">
        {busy || pending ? "Saving…" : "Add to the books"}
      </button>
    </form>
  );
}
