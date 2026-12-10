import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { KudosButton } from '../components/Kudos.jsx';
import { LineChart } from '../components/LineChart.jsx';
import { Photos } from '../components/PhotoAdder.jsx';
import { SportPicker } from '../components/SportPicker.jsx';
import { Cover } from './FeedPage.jsx';
import { PageState } from '../components/PageState.jsx';
import { Route3D, RouteMap } from '../components/RouteViews.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { VISIBILITY, dateTime, facts, metres, sportLabel } from '../lib/format.js';

function Comments({ activity }) {
  const queries = useQueryClient();
  const [body, setBody] = useState('');
  const list = useQuery({ queryKey: ['comments', activity.id], queryFn: () => api(`/activities/${activity.id}/comments`) });
  const add = useMutation({
    mutationFn: () => api(`/activities/${activity.id}/comments`, { method: 'POST', body: { body } }),
    onSuccess: () => { setBody(''); queries.invalidateQueries({ queryKey: ['comments', activity.id] }); },
  });
  return (
    <section id="comments" className="panel p-6">
      <h2 className="text-xl font-bold">Comments</h2>
      {list.isError && <p role="alert" className="mt-2 text-laterite">{list.error.message} <button className="link" onClick={() => list.refetch()}>Try again</button></p>}
      <ul className="mt-3 space-y-4">
        {list.data?.items.map((c) => <li key={c.id}><p className="text-sm"><strong>{c.athlete.displayName}</strong> <span className="text-granite">{dateTime(c.createdAt)}</span></p><p className="whitespace-pre-wrap break-words">{c.body}</p></li>)}
        {list.data?.items.length === 0 && <li className="text-granite">No comments yet. Write the first one.</li>}
      </ul>
      <form className="mt-5 flex gap-2" onSubmit={(e) => { e.preventDefault(); add.mutate(); }}>
        <input className="field" aria-label="Write a comment" placeholder="Write a comment" value={body} maxLength={2000} required onChange={(e) => setBody(e.target.value)} />
        <button className="btn-primary" disabled={add.isPending}>Post</button>
      </form>
      {add.isError && <p role="alert" className="mt-2 text-laterite">{add.error.message}</p>}
    </section>
  );
}

function EditForm({ activity, onDone }) {
  const queries = useQueryClient();
  const navigate = useNavigate();
  const [form, setForm] = useState({ title: activity.title, description: activity.description, sport: activity.sport, visibility: activity.visibility, isCommute: activity.isCommute });
  const [sure, setSure] = useState(false);
  const refresh = () => ['activities', 'facets', 'activity'].forEach((k) => queries.invalidateQueries({ queryKey: [k] }));
  const save = useMutation({ mutationFn: () => api(`/activities/${activity.id}`, { method: 'PATCH', body: form }), onSuccess: () => { refresh(); onDone(); } });
  const remove = useMutation({ mutationFn: () => api(`/activities/${activity.id}`, { method: 'DELETE' }), onSuccess: () => { ['activities', 'facets'].forEach((k) => queries.invalidateQueries({ queryKey: [k] })); navigate('/activities', { replace: true }); } });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  return (
    <form className="panel mb-6 grid gap-4 p-6 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <div className="sm:col-span-2"><label className="label" htmlFor="title">Title</label><input id="title" className="field" value={form.title} onChange={set('title')} required maxLength={120} /></div>
      <div className="sm:col-span-2"><label className="label" htmlFor="notes">Notes</label><textarea id="notes" className="field" rows={3} value={form.description} onChange={set('description')} maxLength={2000} /></div>
      <div><span className="label">Activity</span><SportPicker value={form.sport} onChange={(sport) => setForm({ ...form, sport })} /></div>
      <div><label className="label" htmlFor="visibility">Who can see it</label><select id="visibility" className="field" value={form.visibility} onChange={set('visibility')}>{Object.entries(VISIBILITY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
      <label className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-[#17705a]" checked={form.isCommute} onChange={set('isCommute')} /> This was a commute</label>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <button className="btn-primary" disabled={save.isPending}>Save changes</button><button type="button" className="btn-quiet" onClick={onDone}>Cancel</button>
        <span className="ml-auto">{sure ? <>Delete this activity? <button type="button" className="font-semibold text-laterite underline" disabled={remove.isPending} onClick={() => remove.mutate()}>Yes, delete it</button> <button type="button" className="link ml-2" onClick={() => setSure(false)}>Keep it</button></> : <button type="button" className="font-semibold text-laterite underline" onClick={() => setSure(true)}>Delete activity</button>}</span>
      </div>
      {(save.error || remove.error) && <p role="alert" className="text-laterite sm:col-span-2">{(save.error || remove.error).message}</p>}
    </form>
  );
}

function Activity({ a }) {
  const { user } = useAuth();
  const mine = user.id === a.userId;
  const [view, setView] = useState('3d');
  const [editing, setEditing] = useState(false);
  const s = a.stream;
  const hasRoute = s?.latlng?.length > 1;
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <Link to={mine ? '/activities' : '/feed'} className="link">{mine ? 'Back to activities' : 'Back to feed'}</Link>
      <div className="mb-5 mt-3 flex flex-wrap items-start justify-between gap-4">
        <div><h1 className="text-3xl wide sm:text-4xl">{a.title}</h1><p className="mt-1 text-granite">{sportLabel(a.sport)}. {a.athlete.displayName}, {dateTime(a.startedAt)}{mine && `. Visible to: ${VISIBILITY[a.visibility].toLowerCase()}`}</p></div>
        {mine ? <button className="btn-quiet" onClick={() => setEditing(!editing)} aria-expanded={editing}>Edit</button> : <KudosButton activity={a} />}
      </div>
      {editing && <EditForm activity={a} onDone={() => setEditing(false)} />}
      <div className="grid overflow-hidden rounded-lg bg-white lg:grid-cols-[1fr_17rem]">
        {!hasRoute && <Cover a={a} className="h-[18rem] lg:h-[26rem]" />}
        {hasRoute && (
          <div className="relative h-[24rem] lg:h-[30rem]">
            {view === '3d' ? <Route3D stream={s} /> : <RouteMap stream={s} />}
            <div className="absolute right-3 top-3 z-10 flex gap-2" role="group" aria-label="Route view">{[['3d', '3D'], ['map', 'Map']].map(([k, label]) => <button key={k} className="chip" aria-pressed={view === k} onClick={() => setView(k)}>{label}</button>)}</div>
            {view === '3d' && <p className="pointer-events-none absolute bottom-3 left-4 text-sm">Drag to turn. Height is exaggerated.</p>}
          </div>
        )}
        <dl className={`grid gap-5 p-6 tnum grid-cols-2 content-center lg:grid-cols-1`}>
          {facts(a).map(([k, v]) => <div key={k}><dt className="text-sm text-granite">{k}</dt><dd className="text-2xl wide">{v}</dd></div>)}
        </dl>
      </div>
      <Photos activity={a} mine={mine} />
      {a.description && <p className="mt-5 max-w-[70ch] whitespace-pre-wrap text-lg">{a.description}</p>}
      {s && (
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          {s.altitudeM.length > 0 && <section className="panel p-5"><LineChart grid={s.distanceM} lines={[{ name: 'Altitude', values: s.altitudeM, colour: '#17705a' }]} format={metres} label="Altitude" area small /></section>}
          {s.heartRate.length > 0 && <section className="panel p-5"><LineChart grid={s.distanceM} lines={[{ name: 'Heart rate', values: s.heartRate, colour: '#a63d24' }]} format={(v) => `${Math.round(v)} bpm`} label="Heart rate" small /></section>}
        </div>
      )}
      <div className="mt-6"><Comments activity={a} /></div>
    </div>
  );
}

export function ActivityPage() {
  const { id } = useParams();
  const query = useQuery({ queryKey: ['activity', id], queryFn: () => api(`/activities/${id}`) });
  return <PageState query={query}>{(a) => <Activity key={a.id} a={a} />}</PageState>;
}
