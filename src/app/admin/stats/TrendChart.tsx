import type { Series } from '@/lib/server/stats';

const W = 300;
const H = 72;
const fmt = new Intl.NumberFormat('en');
const dayLabel = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

function change(s: Series) {
  if (s.previous === 0) return s.total === 0 ? 'No activity in either period' : 'New this period';
  const pct = Math.round(((s.total - s.previous) / s.previous) * 100);
  if (pct === 0) return 'Same as the previous 30 days';
  return `${pct > 0 ? '↑' : '↓'} ${Math.abs(pct)}% vs the previous 30 days`;
}

/**
 * One metric over 30 days as thin columns (FR-27). One series, so no legend: the card title
 * names it. Each column has a hover/focus tooltip, and the numbers are also in a table.
 */
export default function TrendChart({ s }: { s: Series }) {
  const max = Math.max(1, ...s.days.map((d) => d.value));
  const slot = W / s.days.length;
  const bar = Math.min(slot - 2, 8); // 2px surface gap between neighbours
  const id = `trend-${s.key}`;
  return (
    <section className="side-card trend-card" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`} className="trend-title">{s.label}</h3>
      <p className="trend-total">{fmt.format(s.total)}</p>
      <p className="trend-change">{change(s)}</p>
      <svg viewBox={`0 0 ${W} ${H + 1}`} className="trend-svg" role="img" aria-labelledby={`${id}-title ${id}-desc`} preserveAspectRatio="none">
        <desc id={`${id}-desc`}>Daily {s.label.toLowerCase()} for the last 30 days, highest {fmt.format(max)} in one day.</desc>
        <line x1="0" x2={W} y1={H + 0.5} y2={H + 0.5} className="trend-axis" />
        {s.days.map((d, i) => {
          const h = d.value === 0 ? 0 : Math.max(2, (d.value / max) * (H - 4));
          const x = i * slot + (slot - bar) / 2;
          const r = Math.min(2, h / 2, bar / 2);
          // Rounded data end, square at the baseline
          const path = h === 0 ? '' : `M${x},${H} V${H - h + r} Q${x},${H - h} ${x + r},${H - h} H${x + bar - r} Q${x + bar},${H - h} ${x + bar},${H - h + r} V${H} Z`;
          return (
            <g key={d.day} className="trend-col">
              <title>{`${dayLabel(d.day)}: ${fmt.format(d.value)}`}</title>
              <rect x={i * slot} y="0" width={slot} height={H} className="trend-hit" />
              {path && <path d={path} className="trend-bar" />}
            </g>
          );
        })}
      </svg>
      <p className="trend-range"><span>{dayLabel(s.days[0].day)}</span><span>Today</span></p>
      <details className="trend-table">
        <summary>Show daily numbers</summary>
        <div className="table-wrap">
          <table>
            <caption className="visually-hidden">{s.label} per day</caption>
            <thead><tr><th scope="col">Day</th><th scope="col">{s.label}</th></tr></thead>
            <tbody>
              {[...s.days].reverse().map((d) => <tr key={d.day}><td>{dayLabel(d.day)}</td><td>{fmt.format(d.value)}</td></tr>)}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
