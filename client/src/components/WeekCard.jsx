import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { companionUrl, pose } from '../brand/index.js';
import { api } from '../lib/api.js';

export function WeekCard() {
  const week = useQuery({ queryKey: ['week'], queryFn: () => api('/account/week') });
  if (!week.data) return <div className="h-44 animate-pulse rounded-lg bg-[#dfe8e5]" />;
  const { days, minutes, goal } = week.data;
  const top = Math.max(30, ...days.map((d) => d.minutes));
  const left = goal - minutes;
  return (
    <section className="relative rounded-lg bg-monsoon p-5 text-white" aria-label="Last 7 days">
      {left <= 0 && companionUrl && <img src={pose('celebrate')} alt="" className="absolute right-4 top-4 h-24" />}
      <p className="text-leaf">Last 7 days</p>
      <p className="mt-1 text-5xl tnum wide">{minutes}</p>
      <p className="mt-1">active minutes, goal {goal}</p>
      <div className="mt-5 flex h-28 items-end gap-2">
        {days.map((d) => (
          <div key={d.date} className="flex h-full flex-1 flex-col justify-end text-center text-xs">
            <span className="mb-1 tnum">{d.minutes || ''}</span>
            <span className={`rounded-t-sm ${d.minutes ? 'bg-marigold' : 'bg-white/20'}`} style={{ height: `${Math.max(3, (d.minutes / top) * 68)}%` }} />
            <span className="mt-1.5">{new Date(`${d.date}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'narrow' })}</span>
          </div>
        ))}
      </div>
      <p className="mt-4">{left > 0 ? `${left} minutes to your goal.` : 'You reached your goal. Rest counts too.'} <Link to="/account" className="underline underline-offset-4">Change goal</Link></p>
    </section>
  );
}
