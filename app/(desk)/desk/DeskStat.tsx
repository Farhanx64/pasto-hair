export function Stat({
  label,
  value,
  sub,
  accent,
  warn,
}: {
  label: string;
  value: string;
  sub?: string;
  accent?: boolean;
  warn?: boolean;
}) {
  return (
    <div
      className={`desk-stat ${accent ? "desk-stat-collected" : ""} ${warn ? "desk-stat-warning" : ""}`}
    >
      <p className="text-xs uppercase tracking-wider text-muted">{label}</p>
      <p
        className={`font-heading text-2xl font-semibold ${accent ? "text-accent" : ""} ${warn ? "text-[var(--destructive)]" : ""}`}
      >
        {value}
      </p>
      {sub && <p className="text-xs text-muted">{sub}</p>}
    </div>
  );
}
