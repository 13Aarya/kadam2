import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { PageLoading, PageState, Problem } from '../components/PageState.jsx';
import { RangeSlider } from '../components/RangeSlider.jsx';
import { SportPhoto } from '../components/SportPhoto.jsx';
import { api } from '../lib/api.js';
import { SPORTS, date, duration, effort, km, metres, sportLabel } from '../lib/format.js';

const SORTS = { '-date': 'Newest first', date: 'Oldest first', pace: 'Fastest first', '-distance': 'Longest first', distance: 'Shortest first', '-elevation': 'Most climbing' };

/** Filters live in the address, so Back, bookmarks and shared links restore them. */
function useFilters() {
  const [params, setParams] = useSearchParams();
  const change = (changes) => setParams((prev) => {
    const next = new URLSearchParams(prev);
    for (const [key, value] of Object.entries(changes)) {
      next.delete(key);
      [value].flat().filter((v) => v !== null && v !== '' && v !== undefined).forEach((v) => next.append(key, v));
    }
    return next;
  }, { replace: true });
  return { params, change, replaceAll: (q) => setParams(new URLSearchParams(q)) };
}

function SearchBox({ value, onCommit }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  useEffect(() => {
    if (text === value) return undefined;
    const t = setTimeout(() => onCommit(text), 300);
    return () => clearTimeout(t);
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div><label className="label" htmlFor="q">Title or notes</label><input id="q" type="search" className="field" placeholder="Nandi Hills" value={text} onChange={(e) => setText(e.target.value)} /></div>;
}

function FilterPanel({ params, change, facets }) {
  const sports = params.getAll('sport');
  const num = (k) => (params.has(k) ? Number(params.get(k)) : undefined);
  const tri = (key, yes, no) => (
    <div><label className="label" htmlFor={key}>{yes}</label>
      <select id={key} className="field" value={params.get(key) ?? ''} onChange={(e) => change({ [key]: e.target.value })}><option value="">Included</option><option value="true">Only these</option><option value="false">{no}</option></select></div>
  );
  return (
    <div className="space-y-5">
      <SearchBox value={params.get('q') ?? ''} onCommit={(q) => change({ q })} />
      <fieldset><legend className="label">Sport</legend>
        <div className="flex flex-wrap gap-2">{Object.entries(SPORTS).filter(([s]) => facets.sports[s] || sports.includes(s)).map(([s, { label }]) => (
          <button key={s} type="button" className="chip" aria-pressed={sports.includes(s)} onClick={() => change({ sport: sports.includes(s) ? sports.filter((x) => x !== s) : [...sports, s] })}>{label} <span className="tnum opacity-75">{facets.sports[s] ?? 0}</span></button>
        ))}</div>
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <div><label className="label" htmlFor="from">From</label><input id="from" type="date" className="field px-2" value={params.get('from') ?? ''} max={params.get('to') ?? undefined} onChange={(e) => change({ from: e.target.value })} /></div>
        <div><label className="label" htmlFor="to">To</label><input id="to" type="date" className="field px-2" value={params.get('to') ?? ''} min={params.get('from') ?? undefined} onChange={(e) => change({ to: e.target.value })} /></div>
      </div>
      <RangeSlider label="Distance" limit={facets.maxDistanceM} step={500} from={num('minDistance')} to={num('maxDistance')} format={(v) => km(v)} onCommit={(minDistance, maxDistance) => change({ minDistance, maxDistance })} />
      <RangeSlider label="Climb" limit={facets.maxElevationM} step={10} from={num('minElevation')} to={num('maxElevation')} format={metres} onCommit={(minElevation, maxElevation) => change({ minElevation, maxElevation })} />
      <div className="grid grid-cols-2 gap-3">{tri('commute', 'Commutes', 'Leave out')}{tri('indoor', 'Indoor', 'Leave out')}</div>
    </div>
  );
}

function SavedViews({ params, onOpen }) {
  const queries = useQueryClient();
  const views = useQuery({ queryKey: ['views'], queryFn: () => api('/views') });
  const [name, setName] = useState(null);
  const refresh = () => queries.invalidateQueries({ queryKey: ['views'] });
  const create = useMutation({ mutationFn: (body) => api('/views', { method: 'POST', body }), onSuccess: () => { setName(null); refresh(); } });
  const edit = useMutation({ mutationFn: ({ id, ...body }) => api(`/views/${id}`, { method: 'PATCH', body }), onSuccess: refresh });
  const remove = useMutation({ mutationFn: (id) => api(`/views/${id}`, { method: 'DELETE' }), onSuccess: refresh });
  const current = params.toString();
  const items = views.data?.items ?? [];

  // On a plain visit, open the view marked as default. Runs once, so "Clear" still works.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current || !views.data) return;
    opened.current = true;
    const preset = items.find((v) => v.isDefault);
    if (preset && !current) onOpen(preset.query);
  }, [views.data]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="mb-5 flex flex-wrap items-center gap-2">
      {items.map((v) => {
        const active = new URLSearchParams(v.query).toString() === current;
        return (
          <span key={v.id} className="inline-flex flex-wrap items-center gap-2">
            <button className="chip" aria-pressed={active} onClick={() => onOpen(v.query)}>{v.name}{v.isDefault ? ' (opens first)' : ''}</button>
            {active && <><button className="link text-sm" onClick={() => edit.mutate({ id: v.id, isDefault: !v.isDefault })}>{v.isDefault ? 'Stop opening first' : 'Open first'}</button><button className="link text-sm" onClick={() => remove.mutate(v.id)}>Delete view</button></>}
          </span>
        );
      })}
      {name === null
        ? current && !items.some((v) => new URLSearchParams(v.query).toString() === current) && <button className="link text-sm" onClick={() => setName('')}>Save these filters</button>
        : (
          <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); create.mutate({ name, query: current }); }}>
            <input className="field w-52" aria-label="Name for this view" placeholder="Name this view" autoFocus required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
            <button className="btn-primary" disabled={create.isPending}>Save view</button>
            <button type="button" className="link text-sm" onClick={() => { setName(null); create.reset(); }}>Cancel</button>
          </form>
        )}
      {create.isError && <p role="alert" className="text-sm font-medium text-laterite">{create.error.message}</p>}
    </div>
  );
}

function Explorer({ facets }) {
  const { params, change, replaceAll } = useFilters();
  const navigate = useNavigate();
  const [chosen, setChosen] = useState([]);
  const [open, setOpen] = useState(false);
  const filters = params.toString();
  const list = useInfiniteQuery({
    queryKey: ['activities', filters],
    queryFn: ({ pageParam, signal }) => { const q = new URLSearchParams(filters); if (pageParam) q.set('cursor', pageParam); return api(`/activities?${q}`, { signal }); },
    initialPageParam: null,
    getNextPageParam: (page) => page.nextCursor,
    placeholderData: keepPreviousData, // keep the old rows visible while new ones load
  });
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  const totals = list.data?.pages[0].totals;
  const toggle = (a) => setChosen((c) => (c.some((x) => x.id === a.id) ? c.filter((x) => x.id !== a.id) : c.length < 4 ? [...c, a] : c));

  if (!facets.total) {
    return <div className="mx-auto max-w-3xl px-4 py-16"><h1 className="text-3xl wide">No activities yet</h1><p className="mb-6 mt-3 text-lg">Upload a file from your watch, or type in your last one. It will appear here.</p><Link className="btn-primary" to="/add">Add your first activity</Link></div>;
  }
  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <h1 className="mb-4 text-3xl wide">Activities</h1>
      <SavedViews params={params} onOpen={replaceAll} />
      <div className="grid gap-6 lg:grid-cols-[19rem_1fr]">
        <section aria-label="Filters" className="panel self-start p-5 lg:sticky lg:top-6 lg:max-h-[calc(100dvh-3rem)] lg:overflow-y-auto">
          <button className="flex w-full justify-between font-bold lg:hidden" aria-expanded={open} onClick={() => setOpen(!open)}><span>Filters</span><span>{open ? 'Close' : 'Open'}</span></button>
          <div className={open ? 'mt-4 lg:mt-0' : 'hidden lg:block'}>
            <FilterPanel params={params} change={change} facets={facets} />
            {filters && <button className="link mt-5" onClick={() => replaceAll('')}>Clear all filters</button>}
          </div>
        </section>
        <div className="min-w-0 pb-20">
          {list.isPending ? <PageLoading onRetry={list.refetch} /> : list.isError && !list.data ? <Problem error={list.error} onRetry={list.refetch} /> : (
            <div className={list.isPlaceholderData ? 'opacity-60' : ''} aria-busy={list.isPlaceholderData}>
              <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
                <dl className="flex flex-wrap gap-x-8 gap-y-2 tnum">
                  {totals && [['Activities', totals.count], ['Distance', km(totals.distanceM, 0)], ['Moving time', duration(totals.movingTimeS)], ['Climb', metres(totals.elevationGainM)]].map(([k, v]) => <div key={k}><dt className="text-sm text-granite">{k}</dt><dd className="text-2xl wide">{v}</dd></div>)}
                </dl>
                <p className="sr-only" role="status">{totals?.count} activities found</p>
                <label className="flex items-center gap-2 text-sm font-semibold">Sort <select className="field w-auto" value={params.get('sort') ?? '-date'} onChange={(e) => change({ sort: e.target.value === '-date' ? null : e.target.value })}>{Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
              </div>
              <ul className="panel divide-y divide-line">
                {items.map((a) => {
                  const on = chosen.some((x) => x.id === a.id);
                  return (
                    <li key={a.id} className={`flex items-center gap-3 p-3 sm:gap-4 ${on ? 'bg-leaf' : ''}`}>
                      <label className="grid size-9 shrink-0 place-items-center"><input type="checkbox" className="size-5 accent-[#17705a]" checked={on} disabled={!on && chosen.length === 4} onChange={() => toggle(a)} aria-label={`Compare ${a.title}, ${date(a.startedAt)}`} /></label>
                      {a.photos[0] ? <img src={a.photos[0].url} alt="" loading="lazy" className="size-16 shrink-0 rounded-md object-cover" /> : <SportPhoto sport={a.sport} className="size-16 shrink-0 rounded-md" />}
                      <div className="min-w-0 flex-1">
                        <Link to={`/activities/${a.id}`} className="block truncate font-semibold hover:underline">{a.title}</Link>
                        <p className="truncate text-sm text-granite">{sportLabel(a.sport)}, {date(a.startedAt)}{a.isCommute ? ', commute' : ''}{a.visibility === 'only_me' ? ', only me' : ''}</p>
                        <p className="text-sm tnum 2xl:hidden">{[a.distanceM ? km(a.distanceM) : duration(a.movingTimeS), effort(a)].filter(Boolean).join(', ')}</p>
                      </div>
                      <dl className="hidden gap-4 text-right tnum 2xl:flex">
                        {[['Distance', a.distanceM ? km(a.distanceM) : '–', 'w-20'], ['Time', duration(a.movingTimeS), 'w-20'], ['Effort', effort(a) ?? '–', 'w-28'], ['Climb', a.elevationGainM ? metres(a.elevationGainM) : '–', 'w-16']].map(([k, v, w]) => <div key={k} className={w}><dt className="sr-only">{k}</dt><dd className="font-medium">{v}</dd></div>)}
                      </dl>
                    </li>
                  );
                })}
                {!items.length && <li className="p-6"><p className="font-semibold">No activity matches all of these filters.</p><button className="link mt-2" onClick={() => replaceAll('')}>Clear all filters</button></li>}
              </ul>
              {list.hasNextPage && <button className="btn-quiet mt-4 w-full" disabled={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>{list.isFetchingNextPage ? 'Loading…' : 'Show more'}</button>}
            </div>
          )}
        </div>
      </div>
      {chosen.length > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(3.75rem+env(safe-area-inset-bottom))] z-20 lg:bottom-0 lg:left-60 border-t-4 border-marigold bg-monsoon text-white" role="region" aria-label="Activities to compare">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 lg:pr-52">
            <p className="font-semibold">{chosen.length === 1 ? 'Choose one more to compare' : `${chosen.length} activities chosen`}</p>
            <button className="underline underline-offset-4" onClick={() => setChosen([])}>Clear</button>
            <button className="btn-sun ml-auto" disabled={chosen.length < 2} onClick={() => navigate(`/activities/compare?ids=${chosen.map((a) => a.id).join()}`)}>Compare</button>
          </div>
        </div>
      )}
    </div>
  );
}

export function ExplorerPage() {
  const facets = useQuery({ queryKey: ['facets'], queryFn: () => api('/activities/facets') });
  return <PageState query={facets}>{(data) => <Explorer facets={data} />}</PageState>;
}
