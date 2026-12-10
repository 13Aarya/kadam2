import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { KudosButton } from '../components/Kudos.jsx';
import { PageLoading, PageState, Problem } from '../components/PageState.jsx';
import { RouteTrace } from '../components/RouteTrace.jsx';
import { Avatar } from '../components/Shell.jsx';
import { SportPhoto } from '../components/SportPhoto.jsx';
import { WeekCard } from '../components/WeekCard.jsx';
import { api } from '../lib/api.js';
import { ago, facts, sportLabel } from '../lib/format.js';

function FeedControls({ prefs, sports, onChange, saveFailed, onRetry }) {
  const toggle = (s) => onChange({ ...prefs, hiddenSports: prefs.hiddenSports.includes(s) ? prefs.hiddenSports.filter((x) => x !== s) : [...prefs.hiddenSports, s] });
  const shown = [...new Set([...sports, ...prefs.hiddenSports])];
  const hiding = prefs.hiddenSports.length + prefs.hideCommutes + prefs.hideIndoor;
  return (
    <section aria-label="Feed controls" className="mb-5">
      <div className="flex items-center gap-2 text-sm">
        {[['latest', 'Latest'], ['personalised', 'For you']].map(([v, label]) => <button key={v} className="chip" aria-pressed={prefs.sort === v} onClick={() => onChange({ ...prefs, sort: v })}>{label}</button>)}
        {hiding > 0 && <button className="link ml-auto" onClick={() => onChange({ ...prefs, hiddenSports: [], hideCommutes: false, hideIndoor: false })}>Show everything</button>}
      </div>
      <div className="no-bar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Show in feed">
        {shown.map((code) => <button key={code} className="chip shrink-0" aria-pressed={!prefs.hiddenSports.includes(code)} onClick={() => toggle(code)}>{sportLabel(code)}</button>)}
        <button className="chip shrink-0" aria-pressed={!prefs.hideCommutes} onClick={() => onChange({ ...prefs, hideCommutes: !prefs.hideCommutes })}>Commutes</button>
        <button className="chip shrink-0" aria-pressed={!prefs.hideIndoor} onClick={() => onChange({ ...prefs, hideIndoor: !prefs.hideIndoor })}>Indoor</button>
      </div>
      {saveFailed && <p role="alert" className="mt-2 text-sm font-medium text-laterite">Your feed changed, but the setting was not saved for next time. <button className="link" onClick={onRetry}>Save again</button></p>}
    </section>
  );
}

/** The athlete's own photo if there is one. Otherwise a photo of the sport, with the route drawn over it. */
export function Cover({ a, className = '' }) {
  const own = a.photos?.[0];
  return (
    <div className={`relative overflow-hidden bg-fern ${className}`}>
      {own ? <img src={own.url} alt={`Photo from ${a.title}`} loading="lazy" className="size-full object-cover" /> : <SportPhoto sport={a.sport} className="size-full" />}
      {!own && a.route?.length > 1 && <><div className="absolute inset-0 bg-night/45" /><RouteTrace activity={a} overlay className="absolute inset-0 m-auto size-[78%]" /></>}
      <span className="absolute left-3 top-3 rounded-full bg-white px-3 py-1 text-sm font-semibold">{sportLabel(a.sport)}</span>
    </div>
  );
}

function FeedItem({ a }) {
  return (
    <article className="panel overflow-hidden">
      <div className="flex items-center gap-3 p-4">
        <Avatar name={a.athlete.displayName} />
        <div className="min-w-0"><p className="font-bold">{a.athlete.displayName}</p><p className="truncate text-sm text-granite">{ago(a.startedAt)}{a.athlete.homeArea && `, ${a.athlete.homeArea}`}</p></div>
      </div>
      <Link to={`/activities/${a.id}`} tabIndex={-1} aria-hidden="true" className="block"><Cover a={a} className="aspect-[16/9] w-full" /></Link>
      <div className="p-5">
        <h2 className="text-2xl leading-tight wide"><Link to={`/activities/${a.id}`} className="hover:underline">{a.title}</Link></h2>
        <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2 tnum">{facts(a).slice(0, 4).map(([k, v]) => <div key={k}><dt className="text-sm text-granite">{k}</dt><dd className="text-xl font-bold">{v}</dd></div>)}</dl>
        <div className="mt-4 flex flex-wrap items-center gap-2"><KudosButton activity={a} /><Link className="chip" to={`/activities/${a.id}#comments`}>{a.commentCount ? `${a.commentCount} comment${a.commentCount > 1 ? 's' : ''}` : 'Comment'}</Link></div>
      </div>
    </article>
  );
}

export function AthleteRow({ athlete, onHide }) {
  const queries = useQueryClient();
  const follow = useMutation({
    mutationFn: (on) => api(`/users/${athlete.id}/follow`, { method: on ? 'PUT' : 'DELETE' }),
    onSuccess: () => ['feed', 'feed-sports'].forEach((k) => queries.invalidateQueries({ queryKey: [k] })),
  });
  const following = follow.isSuccess && follow.variables;
  return (
    <li className="flex flex-wrap items-center gap-3 py-3">
      <Avatar name={athlete.displayName} />
      <div className="min-w-0 flex-1"><p className="font-semibold">{athlete.displayName}</p><p className="text-sm text-granite">{[athlete.area ?? athlete.homeArea, athlete.sports.slice(0, 3).map((s) => sportLabel(s).toLowerCase()).join(', ')].filter(Boolean).join(': ')}</p></div>
      <div className="flex gap-2">
        {onHide && !following && <button className="chip" onClick={() => onHide(athlete)}>Hide</button>}
        <button className="chip" aria-pressed={!!following} disabled={follow.isPending} onClick={() => follow.mutate(!following)}>{following ? 'Following' : 'Follow'}</button>
      </div>
      {follow.isError && <p role="alert" className="w-full text-sm text-laterite">{follow.error.message}</p>}
    </li>
  );
}

function Feed({ initial }) {
  const [prefs, setPrefs] = useState(initial);
  const queries = useQueryClient();
  const save = useMutation({ mutationFn: (p) => api('/feed/preferences', { method: 'PUT', body: p }), onSuccess: (p) => queries.setQueryData(['feed-preferences'], p) });
  const query = new URLSearchParams({ sort: prefs.sort, hiddenSports: prefs.hiddenSports.join(), hideCommutes: prefs.hideCommutes, hideIndoor: prefs.hideIndoor }).toString();
  const feed = useInfiniteQuery({
    queryKey: ['feed', query],
    queryFn: ({ pageParam, signal }) => api(`/feed?${query}${pageParam ? `&offset=${pageParam.offset}&before=${pageParam.before}` : ''}`, { signal }),
    initialPageParam: null,
    getNextPageParam: (page) => page.next,
    placeholderData: keepPreviousData,
  });
  const sports = useQuery({ queryKey: ['feed-sports'], queryFn: () => api('/feed/sports') });
  const suggested = useQuery({ queryKey: ['suggested'], queryFn: () => api('/users/suggested'), staleTime: Infinity });
  const change = (p) => { setPrefs(p); save.mutate(p); };
  const items = feed.data?.pages.flatMap((p) => p.items) ?? [];
  const following = feed.data?.pages[0].following;
  return (
    <div className="mx-auto grid max-w-6xl gap-8 px-4 py-6 lg:grid-cols-[minmax(0,40rem)_20rem] lg:justify-center lg:py-8">
      <div className="min-w-0">
        <h1 className="mb-4 text-3xl wide">Home</h1>
        <div className="mb-6 lg:hidden"><WeekCard /></div>
        <FeedControls prefs={prefs} sports={sports.data?.items ?? []} onChange={change} saveFailed={save.isError} onRetry={() => save.mutate(prefs)} />
        {feed.isPending ? <PageLoading onRetry={feed.refetch} /> : feed.isError && !feed.data ? <Problem error={feed.error} onRetry={feed.refetch} /> : (
          <div className={`space-y-6 ${feed.isPlaceholderData ? 'opacity-60' : ''}`} aria-busy={feed.isPlaceholderData}>
            {items.map((a) => <FeedItem key={a.id} a={a} />)}
            {!items.length && <div className="panel p-6"><h2 className="text-lg font-bold">{following ? 'Nothing matches these settings' : 'You are not following anyone yet'}</h2><p className="mt-1">{following ? 'Turn a sport back on above to see more.' : 'Follow a few athletes and their activities will appear here.'}</p></div>}
            {feed.hasNextPage && <button className="btn-quiet w-full" disabled={feed.isFetchingNextPage} onClick={() => feed.fetchNextPage()}>{feed.isFetchingNextPage ? 'Loading…' : 'Show older activities'}</button>}
          </div>
        )}
      </div>
      <aside className={`space-y-6 self-start lg:sticky lg:top-8 ${following === 0 ? 'max-lg:order-first' : ''}`}>
        <div className="hidden lg:block"><WeekCard /></div>
        {suggested.data?.items.length > 0 && <section className="panel p-5"><h2 className="font-bold">Athletes to follow</h2><ul className="divide-y divide-line">{suggested.data.items.map((u) => <AthleteRow key={u.id} athlete={u} />)}</ul></section>}
      </aside>
    </div>
  );
}

export function FeedPage() {
  const prefs = useQuery({ queryKey: ['feed-preferences'], queryFn: () => api('/feed/preferences'), staleTime: Infinity });
  return <PageState query={prefs}>{(data) => <Feed initial={data} />}</PageState>;
}
