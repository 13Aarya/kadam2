import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { SportPicker } from '../components/SportPicker.jsx';
import { api } from '../lib/api.js';
import { SPORTS, VISIBILITY } from '../lib/format.js';

const STATUS = { sending: 'Sending', queued: 'Waiting', processing: 'Reading the file', ready: 'Ready', failed: 'Not added' };
let nextKey = 0;

function Uploads() {
  const queries = useQueryClient();
  const [files, setFiles] = useState([]);
  const [over, setOver] = useState(false);
  const update = (key, changes) => setFiles((list) => list.map((f) => (f.key === key ? { ...f, ...changes } : f)));

  async function send(file) {
    nextKey += 1;
    const key = nextKey;
    const type = file.name.split('.').pop().toLowerCase();
    const early = !['gpx', 'tcx'].includes(type) ? 'Kadam reads GPX and TCX files. Export your activity in one of those formats.' : file.size > 25 * 1024 * 1024 ? 'Files can be up to 25 MB.' : null;
    setFiles((list) => [{ key, name: file.name, status: early ? 'failed' : 'sending', error: early }, ...list]);
    if (early) return;
    try {
      const body = new FormData();
      body.append('file', file);
      let upload = await api('/uploads', { method: 'POST', body });
      for (let tries = 0; !['ready', 'failed'].includes(upload.status); tries += 1) {
        if (tries > 60) throw new Error('This file is taking too long to read. Check your activities in a few minutes.');
        update(key, { status: upload.status });
        await new Promise((r) => setTimeout(r, tries ? 2000 : 400));
        upload = await api(`/uploads/${upload.id}`);
      }
      update(key, upload);
      ['activities', 'facets', 'week'].forEach((k) => queries.invalidateQueries({ queryKey: [k] }));
    } catch (err) {
      update(key, { status: 'failed', error: err.message, activityId: err.activityId });
    }
  }
  const take = (list) => [...list].slice(0, 15).forEach(send);
  return (
    <section>
      <h2 className="mb-3 text-xl font-bold">Upload a file</h2>
      <label onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files); }}
        className={`grid cursor-pointer place-items-center rounded-lg border-2 border-dashed p-10 text-center focus-within:outline-3 focus-within:outline-fern ${over ? 'border-monsoon bg-leaf' : 'border-[#8fa3a8] bg-white'}`}>
        <input type="file" accept=".gpx,.tcx" multiple className="sr-only" onChange={(e) => { take(e.target.files); e.target.value = ''; }} />
        <span className="text-lg font-semibold">Drop GPX or TCX files here, or <span className="text-fern underline underline-offset-4">choose files</span></span>
        <span className="mt-1 text-granite">Up to 15 at once, 25 MB each</span>
      </label>
      <ul className="mt-4 space-y-2" aria-live="polite">{files.map((f) => (
        <li key={f.key} className={`rounded-md bg-white p-4 ${f.status === 'failed' ? 'border-l-4 border-laterite' : ''}`}>
          <div className="flex justify-between gap-3"><span className="truncate font-medium">{f.name}</span><span className="shrink-0 text-sm">{STATUS[f.status]}</span></div>
          {f.error && <p className="mt-1 text-sm">{f.error}</p>}
          {f.activityId && <Link className="link text-sm" to={`/activities/${f.activityId}`}>Open the activity</Link>}
        </li>
      ))}</ul>
    </section>
  );
}

const localNow = () => { const d = new Date(Date.now() - 3600_000); return new Date(d - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); };

function ManualForm() {
  const navigate = useNavigate();
  const queries = useQueryClient();
  const [f, setF] = useState({ title: '', sport: 'run', startedAt: localNow(), km: '', hours: '0', minutes: '', elevation: '', visibility: 'followers', isCommute: false, isIndoor: false, description: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const input = (k, label, props) => <div><label className="label" htmlFor={k}>{label}</label><input id={k} className="field" value={f[k]} onChange={set(k)} {...props} /></div>;
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const made = await api('/activities', { method: 'POST', body: {
        title: f.title, description: f.description, sport: f.sport, startedAt: new Date(f.startedAt).toISOString(), distanceM: SPORTS[f.sport].effort ? Math.round(Number(f.km || 0) * 1000) : 0,
        movingTimeS: Number(f.hours || 0) * 3600 + Number(f.minutes || 0) * 60, elevationGainM: SPORTS[f.sport].effort ? Number(f.elevation || 0) : 0, visibility: f.visibility, isCommute: f.isCommute, isIndoor: f.isIndoor } });
      ['activities', 'facets', 'week'].forEach((k) => queries.invalidateQueries({ queryKey: [k] }));
      navigate(`/activities/${made.id}`);
    } catch (err) { setError(err.message); setBusy(false); }
  }
  return (
    <section>
      <h2 className="mb-3 text-xl font-bold">Type it in</h2>
      <form onSubmit={submit} className="panel grid grid-cols-2 gap-4 p-5">
        <div className="col-span-2">{input('title', 'Title', { required: true, maxLength: 120, placeholder: 'Morning run' })}</div>
        <div className="col-span-2"><span className="label">Activity</span><SportPicker value={f.sport} onChange={(sport) => setF({ ...f, sport, isIndoor: Boolean(SPORTS[sport].indoor) })} /></div>
        <div className="col-span-2">{input('startedAt', 'Started', { type: 'datetime-local', required: true })}</div>
        {SPORTS[f.sport].effort && <>{input('km', 'Distance (km)', { type: 'number', min: 0, step: 'any', inputMode: 'decimal' })}{input('elevation', 'Climb (m)', { type: 'number', min: 0, step: 1 })}</>}
        {input('hours', 'Hours', { type: 'number', min: 0, max: 160, step: 1 })}
        {input('minutes', 'Minutes', { type: 'number', min: 0, max: 59, step: 1, required: true })}
        <div className="col-span-2"><label className="label" htmlFor="visibility">Who can see it</label><select id="visibility" className="field" value={f.visibility} onChange={set('visibility')}>{Object.entries(VISIBILITY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        {[['isCommute', 'Commute'], ['isIndoor', 'Indoor']].map(([k, label]) => <label key={k} className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-[#17705a]" checked={f[k]} onChange={set(k)} /> {label}</label>)}
        {error && <p role="alert" className="col-span-2 font-medium text-laterite">{error}</p>}
        <button className="btn-primary col-span-2" disabled={busy}>Add activity</button>
      </form>
    </section>
  );
}

export function AddPage() {
  return <div className="mx-auto max-w-6xl px-4 py-8"><h1 className="mb-6 text-3xl wide">Upload</h1><div className="grid gap-8 lg:grid-cols-2"><Uploads /><ManualForm /></div></div>;
}
