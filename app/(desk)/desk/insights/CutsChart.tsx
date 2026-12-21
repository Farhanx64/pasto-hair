import type { Bucket } from "@/src/lib/desk/insights";

const SERIES = [
  { key: "paid", label: "Paid", cls: "insight-paid" },
  { key: "unpaid", label: "Unpaid", cls: "insight-unpaid" },
  { key: "noShow", label: "No-show", cls: "insight-noshow" },
  { key: "upcoming", label: "Coming up", cls: "insight-upcoming" },
] as const;

const H = 180;
const TOP = 22;
const BOTTOM = 26;
const LEFT = 26;
const GAP = 2;

function topRounded(x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, h, w / 2);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}

export function CutsChart({ buckets, title }: { buckets: Bucket[]; title: string }) {
  const totals = buckets.map((b) => b.paid + b.unpaid + b.noShow + b.upcoming);
  const peak = Math.max(1, ...totals);
  const step = Math.max(1, Math.ceil(peak / 4));
  const max = Math.ceil(peak / step) * step;
  const slot = 28;
  const width = LEFT + buckets.length * slot;
  const plotH = H - TOP - BOTTOM;
  const barW = Math.max(6, slot - 10);
  const labelEvery = buckets.length > 14 ? 5 : 1;
  const ticks = Array.from({ length: max / step + 1 }, (_, i) => i * step);

  return (
    <figure className="insight-chart">
      <div className="insight-legend" aria-hidden="true">
        {SERIES.map((s) => (
          <span key={s.key}>
            <i className={s.cls} />
            {s.label}
          </span>
        ))}
      </div>
      <div className="insight-scroll">
        <svg
          viewBox={`0 0 ${width} ${H}`}
          width={width}
          height={H}
          role="img"
          aria-label={`${title}. Cuts per ${buckets.length > 7 ? "day" : buckets[0]?.label.match(/[ap]$/) ? "hour" : "day"}, split into paid, unpaid, no-show and coming up. The table below has the numbers.`}
        >
          {ticks.map((t) => {
            const y = TOP + plotH - (t / max) * plotH;
            return (
              <g key={t}>
                <line x1={LEFT} x2={width} y1={y} y2={y} className="insight-grid" />
                <text x={LEFT - 6} y={y + 3} textAnchor="end" className="insight-axis">
                  {t}
                </text>
              </g>
            );
          })}
          {buckets.map((b, i) => {
            const x = LEFT + i * slot + (slot - barW) / 2;
            let y = TOP + plotH;
            const parts = SERIES.map((s) => ({ ...s, n: b[s.key] })).filter((p) => p.n > 0);
            const total = totals[i];
            return (
              <g key={b.key}>
                <title>
                  {`${b.label}: ${total} ${total === 1 ? "cut" : "cuts"}${parts.length ? ` (${parts.map((p) => `${p.n} ${p.label.toLowerCase()}`).join(", ")})` : ""}`}
                </title>
                <rect x={LEFT + i * slot} y={TOP} width={slot} height={plotH} className="insight-hit" />
                {parts.map((p, j) => {
                  const h = (p.n / max) * plotH;
                  const segH = Math.max(1, h - (j > 0 ? GAP : 0));
                  y -= h;
                  const isTop = j === parts.length - 1;
                  return isTop ? (
                    <path key={p.key} d={topRounded(x, y, barW, segH, 4)} className={p.cls} />
                  ) : (
                    <rect key={p.key} x={x} y={y + (j > 0 ? GAP : 0)} width={barW} height={segH} className={p.cls} />
                  );
                })}
                {b.unpaid > 0 && (
                  <text x={x + barW / 2} y={y - 6} textAnchor="middle" className="insight-flag">
                    {`${b.unpaid}!`}
                  </text>
                )}
                {i % labelEvery === 0 && (
                  <text x={x + barW / 2} y={H - 8} textAnchor="middle" className="insight-axis">
                    {b.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <details className="insight-table">
        <summary>See the numbers</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">When</th>
              <th scope="col">Paid</th>
              <th scope="col">Unpaid</th>
              <th scope="col">No-show</th>
              <th scope="col">Coming up</th>
            </tr>
          </thead>
          <tbody>
            {buckets
              .filter((_, i) => totals[i] > 0)
              .map((b) => (
                <tr key={b.key}>
                  <th scope="row">{b.label}</th>
                  <td>{b.paid}</td>
                  <td>{b.unpaid}</td>
                  <td>{b.noShow}</td>
                  <td>{b.upcoming}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
