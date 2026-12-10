import { useId, useRef, useState } from 'react';
import { km } from '../lib/format.js';

const M = { top: 16, right: 22, bottom: 34, left: 88 };

function ticks(lo, hi, count = 4) {
  const raw = (hi - lo) / count || 1;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw);
  const out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(v);
  return out;
}

/** Several lines over distance. Move the pointer, or use the arrow keys, to read one point on all of them. */
export function LineChart({ grid, lines, format, flip = false, label, area = false, small = false }) {
  const [W, H] = small ? [560, 260] : [1000, 340];
  const svg = useRef(null);
  const [at, setAt] = useState(null);
  const help = useId();
  const values = lines.flatMap((l) => l.values).filter((v) => v !== null);
  if (!values.length) return <p className="grid h-40 place-items-center rounded-md bg-mist text-granite">This was not recorded for these activities.</p>;
  let [lo, hi] = [Math.min(...values), Math.max(...values)];
  const pad = (hi - lo) * 0.08 || 1;
  [lo, hi] = [lo - pad, hi + pad];
  const x = (d) => M.left + (d / grid.at(-1)) * (W - M.left - M.right);
  const y = (v) => { const t = (v - lo) / (hi - lo); return M.top + (flip ? t : 1 - t) * (H - M.top - M.bottom); };
  const path = (vs) => vs.map((v, i) => (v === null ? '' : `${i && vs[i - 1] !== null ? 'L' : 'M'}${x(grid[i]).toFixed(1)},${y(v).toFixed(1)}`)).join('');
  const move = (e) => {
    const box = svg.current.getBoundingClientRect();
    const d = ((((e.clientX - box.left) / box.width) * W - M.left) / (W - M.left - M.right)) * (grid.length - 1);
    setAt(Math.min(grid.length - 1, Math.max(0, Math.round(d))));
  };
  const keys = (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    setAt((i) => Math.min(grid.length - 1, Math.max(0, (i ?? 0) + step)));
  };
  return (
    <div>
      <div className="mb-2 flex min-h-7 flex-wrap items-center gap-x-5 gap-y-1 text-sm tnum" aria-live="polite">
        <span className="font-semibold">{at === null ? label : `At ${km(grid[at])}`}</span>
        {lines.map((l) => (lines.length > 1 || at !== null) && (
          <span key={l.name} className="inline-flex items-center gap-1.5"><svg width="22" height="8" aria-hidden="true"><line x1="0" x2="22" y1="4" y2="4" stroke={l.colour} strokeWidth="3.5" strokeDasharray={l.dash} /></svg>{lines.length > 1 && l.name}{at !== null && <strong>{l.values[at] === null ? 'finished' : format(l.values[at])}</strong>}</span>
        ))}
      </div>
      <p id={help} className="sr-only">Use the left and right arrow keys to read values along the distance.</p>
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className="w-full touch-pan-y" role="img" aria-label={`${label} by distance`} aria-describedby={help} tabIndex={0} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)} onKeyDown={keys}>
        {ticks(lo, hi).map((v) => <g key={v}><line x1={M.left} x2={W - M.right} y1={y(v)} y2={y(v)} stroke="#dbe4e7" /><text x={M.left - 8} y={y(v) + 5} textAnchor="end" fontSize="15" fill="#4d5f65">{format(v)}</text></g>)}
        {ticks(0, grid.at(-1) / 1000, small ? 4 : 6).map((d) => <text key={d} x={x(d * 1000)} y={H - 8} textAnchor="middle" fontSize="15" fill="#4d5f65">{+d.toFixed(2)} km</text>)}
        {area && lines.map((l) => <path key={l.name} d={`${path(l.values)}L${x(grid.at(-1))},${H - M.bottom}L${M.left},${H - M.bottom}Z`} fill={l.colour} opacity="0.16" />)}
        {lines.map((l) => <path key={l.name} d={path(l.values)} fill="none" stroke={l.colour} strokeWidth="2.75" strokeDasharray={l.dash} strokeLinejoin="round" />)}
        {at !== null && <line x1={x(grid[at])} x2={x(grid[at])} y1={M.top} y2={H - M.bottom} stroke="#0f3d33" />}
        {at !== null && lines.map((l) => l.values[at] !== null && <circle key={l.name} cx={x(grid[at])} cy={y(l.values[at])} r="5" fill={l.colour} stroke="#fff" strokeWidth="2" />)}
      </svg>
    </div>
  );
}
