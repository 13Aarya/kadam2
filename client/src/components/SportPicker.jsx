import { GROUPS, SPORTS } from '@shared/sports.js';
import { useRef, useState } from 'react';
import { SportPhoto } from './SportPhoto.jsx';

/** Every activity with its photo, grouped and searchable, in the browser's own dialog. */
export function SportPicker({ value, onChange, className = '' }) {
  const dialog = useRef(null);
  const [q, setQ] = useState('');
  const match = Object.entries(SPORTS).filter(([, s]) => s.label.toLowerCase().includes(q.trim().toLowerCase()));
  const choose = (code) => { onChange(code); dialog.current.close(); };
  return (
    <>
      <button type="button" className={`flex min-h-14 w-full items-center gap-3 rounded-md border border-[#8fa3a8] bg-white pr-4 text-left hover:border-monsoon ${className}`} onClick={() => { setQ(''); dialog.current.showModal(); }}>
        <SportPhoto sport={value} className="h-14 w-20 shrink-0 rounded-l-md" />
        <span className="flex-1 font-semibold">{SPORTS[value].label}</span>
        <span className="text-sm font-semibold text-fern">Change</span>
      </button>
      <dialog ref={dialog} aria-label="Choose an activity" className="m-auto h-[min(48rem,92dvh)] w-[min(60rem,96vw)] overflow-hidden rounded-lg bg-white p-0 text-monsoon" onClick={(e) => e.target === dialog.current && dialog.current.close()}>
        <div className="flex h-full flex-col">
          <div className="flex items-center gap-3 border-b border-line p-4">
            <input type="search" className="field" placeholder={`Search ${Object.keys(SPORTS).length} activities`} aria-label="Search activities" value={q} onChange={(e) => setQ(e.target.value)} />
            <button type="button" className="btn-quiet" onClick={() => dialog.current.close()}>Close</button>
          </div>
          <div className="flex-1 space-y-6 overflow-y-auto p-4">
            {Object.entries(GROUPS).map(([group, name]) => {
              const items = match.filter(([, s]) => s.group === group);
              return items.length > 0 && (
                <section key={group}>
                  <h3 className="mb-2 font-bold">{name}</h3>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                    {items.map(([code, s]) => (
                      <button key={code} type="button" aria-pressed={code === value} onClick={() => choose(code)} className="group relative h-28 overflow-hidden rounded-md text-left aria-pressed:outline-4 aria-pressed:outline-marigold">
                        <SportPhoto sport={code} className="size-full" />
                        <span className="shade-up absolute inset-0 flex items-end p-2.5 font-semibold text-white">{s.label}</span>
                      </button>
                    ))}
                  </div>
                </section>
              );
            })}
            {!match.length && <p>No activity matches “{q}”. Choose Workout and describe it in the title.</p>}
          </div>
        </div>
      </dialog>
    </>
  );
}
