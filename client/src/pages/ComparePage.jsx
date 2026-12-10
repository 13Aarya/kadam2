import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { LineChart } from '../components/LineChart.jsx';
import { PageState } from '../components/PageState.jsx';
import { api } from '../lib/api.js';
import { date, duration, effort, km, metres, pace } from '../lib/format.js';

const STYLES = [['#17705a'], ['#c25a00', '9 5'], ['#2b62b8', '3 4'], ['#8a2d86', '14 4 3 4']];
const METRICS = { pace: ['Pace', pace, true], altitude: ['Altitude', metres], heartRate: ['Heart rate', (v) => `${Math.round(v)} bpm`] };
const ROWS = [
  ['Distance', (a) => a.distanceM, (v) => km(v, 2), 1], ['Moving time', (a) => a.movingTimeS, duration, 0], ['Pace or speed', (a) => a.paceSPerKm, (v, a) => effort(a) ?? 'Not measured', -1],
  ['Climb', (a) => a.elevationGainM, metres, 1], ['Average heart rate', (a) => a.avgHeartRate, (v) => `${v} bpm`, 0],
];

export function ComparePage() {
  const [params] = useSearchParams();
  const ids = params.get('ids') ?? '';
  const [metric, setMetric] = useState('pace');
  const query = useQuery({ queryKey: ['compare', ids], queryFn: () => api(`/activities/compare?ids=${encodeURIComponent(ids)}`) });
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <Link to="/activities" className="link">Back to activities</Link>
      <h1 className="mb-5 mt-3 text-3xl wide">Compare</h1>
      <PageState query={query}>{({ grid, items }) => {
        const [label, format, flip] = METRICS[metric];
        const lines = items.map((a, i) => ({ name: `${a.title}, ${date(a.startedAt, false)}`, values: a.series[metric], colour: STYLES[i][0], dash: STYLES[i][1] }));
        return (
          <>
            <section className="panel p-4 sm:p-6">
              <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="What to compare">{Object.entries(METRICS).map(([k, [name]]) => <button key={k} className="chip" aria-pressed={metric === k} onClick={() => setMetric(k)}>{name}</button>)}</div>
              <LineChart grid={grid} lines={lines} format={format} flip={flip} label={flip ? `${label}, faster is higher` : label} />
            </section>
            <div className="panel mt-6 overflow-x-auto">
              <table className="w-full min-w-[36rem] text-left tnum">
                <thead><tr className="border-b border-line"><td className="p-4" />{items.map((a, i) => <th key={a.id} scope="col" className="p-4 align-top"><span className="mb-2 block h-1.5 w-10 rounded-full" style={{ background: STYLES[i][0] }} /><Link className="hover:underline" to={`/activities/${a.id}`}>{a.title}</Link><span className="block text-sm font-normal text-granite">{date(a.startedAt)}</span></th>)}</tr></thead>
                <tbody>{ROWS.map(([name, get, show, better]) => {
                  const values = items.map(get);
                  const best = better && new Set(values).size > 1 ? (better > 0 ? Math.max(...values) : Math.min(...values.filter((v) => v !== null))) : null;
                  return <tr key={name} className="border-b border-line last:border-0"><th scope="row" className="p-4 font-medium text-granite">{name}</th>{items.map((a, i) => <td key={a.id} className={`p-4 ${best !== null && values[i] === best ? 'font-bold' : ''}`}>{values[i] === null ? 'Not recorded' : show(values[i], a)}</td>)}</tr>;
                })}</tbody>
              </table>
            </div>
            <p className="mt-3 text-sm text-granite">Bold marks the longest, fastest and highest.</p>
          </>
        );
      }}</PageState>
    </div>
  );
}
