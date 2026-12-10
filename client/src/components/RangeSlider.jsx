import { useEffect, useState } from 'react';

/** Two handles on one track. Arrow keys work because both are real range inputs. */
export function RangeSlider({ label, limit, step, from, to, format, onCommit }) {
  const top = Math.max(step, Math.ceil(limit / step) * step);
  const [value, setValue] = useState([from ?? 0, to ?? top]);
  useEffect(() => setValue([from ?? 0, Math.min(to ?? top, top)]), [from, to, top]);
  const [a, b] = value;
  useEffect(() => {
    const now = [from ?? 0, Math.min(to ?? top, top)];
    if (a === now[0] && b === now[1]) return undefined;
    const t = setTimeout(() => onCommit(a > 0 ? a : null, b < top ? b : null), 300);
    return () => clearTimeout(t);
  }, [a, b]); // eslint-disable-line react-hooks/exhaustive-deps
  const pct = (v) => `${(v / top) * 100}%`;
  const shared = { type: 'range', min: 0, max: top, step, className: 'range' };
  return (
    <fieldset>
      <legend className="label">{label}</legend>
      <p className="mb-1 text-sm tnum text-granite">{a === 0 && b === top ? 'Any' : `${format(a)} to ${format(b)}${b === top ? ' or more' : ''}`}</p>
      <div className="relative mx-0.5 h-7">
        <div className="absolute inset-x-0 top-3 h-1 rounded-full bg-line" />
        <div className="absolute top-3 h-1 rounded-full bg-fern" style={{ left: pct(a), right: `calc(100% - ${pct(b)})` }} />
        <input {...shared} style={{ zIndex: a > top / 2 ? 2 : 1 }} value={a} aria-label={`${label}, lowest`} aria-valuetext={format(a)} onChange={(e) => setValue([Math.min(Number(e.target.value), b), b])} />
        <input {...shared} style={{ zIndex: 1 }} value={b} aria-label={`${label}, highest`} aria-valuetext={format(b)} onChange={(e) => setValue([a, Math.max(Number(e.target.value), a)])} />
      </div>
    </fieldset>
  );
}
