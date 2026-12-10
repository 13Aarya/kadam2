import { useQueryClient } from '@tanstack/react-query';
import { SPORTS } from '@shared/sports.js';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { SportPicker } from '../components/SportPicker.jsx';
import { api } from '../lib/api.js';
import { VISIBILITY, duration, km, pace } from '../lib/format.js';

const KEY = 'kadam-recording';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
const store = (v) => { try { if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY); } catch { /* storage may be full or blocked */ } };
const rad = (d) => (d * Math.PI) / 180;
const between = (a, b) => 12742000 * Math.asin(Math.sqrt(Math.sin(rad(b[0] - a[0]) / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - a[1]) / 2) ** 2));
const escapeXml = (s) => s.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);

const toGpx = (segments, title) => `<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="Kadam"><trk><name>${escapeXml(title)}</name>${segments.filter((s) => s.length).map((s) => `<trkseg>${s.map(([lat, lng, t, alt]) => `<trkpt lat="${lat}" lon="${lng}">${alt === null ? '' : `<ele>${alt}</ele>`}<time>${new Date(t).toISOString()}</time></trkpt>`).join('')}</trkseg>`).join('')}</trk></gpx>`;

/** After a reload the recording waits, paused, with the time up to the last sign of life. */
function restore() {
  const saved = load();
  if (!saved || saved.state === 'ready') return BLANK;
  const lastSeen = Math.max(saved.seenAt ?? 0, saved.segments.flat().at(-1)?.[2] ?? 0);
  const ran = saved.resumedAt ? Math.max(0, lastSeen - saved.resumedAt) : 0;
  return { ...saved, state: saved.state === 'finished' ? 'finished' : 'paused', activeMs: saved.activeMs + ran, resumedAt: null };
}

const BLANK = { state: 'ready', sport: 'run', segments: [], startedAt: null, activeMs: 0, resumedAt: null };
const REFUSED = { 1: 'Kadam may not use your location. Allow it in the browser’s site settings, then press start again.', 2: 'Your location is not available at the moment. Move to open sky and try again.', 3: 'Finding your location is taking long. Stay in the open for a moment.' };

export function RecordPage() {
  const navigate = useNavigate();
  const queries = useQueryClient();
  const [rec, setRec] = useState(restore);
  const [, tick] = useState(0);
  const [problem, setProblem] = useState('');
  const [title, setTitle] = useState('');
  const [visibility, setVisibility] = useState('followers');
  const [saving, setSaving] = useState(false);
  const [accuracy, setAccuracy] = useState(null);
  const [discard, setDiscard] = useState(false);
  const map = useRef(null);
  const box = useRef(null);
  const gps = !SPORTS[rec.sport].indoor && SPORTS[rec.sport].effort !== null;
  const running = rec.state === 'running';

  useEffect(() => { store(rec.state === 'ready' ? null : rec); }, [rec]);
  useEffect(() => { if (!running) return undefined; const t = setInterval(() => setRec((r) => ({ ...r, seenAt: Date.now() })), 1000); return () => clearInterval(t); }, [running]);

  // Follow the position while running, and keep the screen awake: browsers stop GPS on a locked phone.
  useEffect(() => {
    if (!running) return undefined;
    let lock;
    const awake = () => { if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').then((l) => { lock = l; }, () => {}); };
    awake();
    document.addEventListener('visibilitychange', awake);
    let watch;
    if (gps) {
      if (!navigator.geolocation) setProblem('This browser cannot read a location. Time is still recorded.');
      else watch = navigator.geolocation.watchPosition(({ coords, timestamp }) => {
        setProblem('');
        setAccuracy(Math.round(coords.accuracy));
        if (coords.accuracy > 50) return; // too vague to draw
        const point = [+coords.latitude.toFixed(6), +coords.longitude.toFixed(6), timestamp, coords.altitude === null ? null : Math.round(coords.altitude)];
        setRec((r) => {
          const segments = r.segments.slice();
          const last = segments.at(-1) ?? [];
          const prev = last.at(-1);
          if (prev && (point[2] <= prev[2] || between(prev, point) < 3)) return r;
          segments[Math.max(0, segments.length - 1)] = [...last, point];
          return { ...r, segments };
        });
      }, (err) => setProblem(REFUSED[err.code]), { enableHighAccuracy: true, maximumAge: 1000, timeout: 30000 });
    }
    return () => { if (watch !== undefined) navigator.geolocation.clearWatch(watch); document.removeEventListener('visibilitychange', awake); lock?.release().catch(() => {}); };
  }, [running, gps]);

  useEffect(() => {
    let gone = false;
    if (!gps) return undefined;
    import('leaflet').then(({ default: L }) => {
      if (gone) return;
      const m = L.map(box.current, { zoomControl: false }).setView([12.9763, 77.5929], 13);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(m);
      map.current = { m, line: L.polyline([], { color: '#17705a', weight: 6 }).addTo(m), dot: L.circleMarker([0, 0], { radius: 9, color: '#fff', weight: 3, fillColor: '#a63d24', fillOpacity: 1 }) };
      tick((n) => n + 1);
    });
    return () => { gone = true; map.current?.m.remove(); map.current = null; };
  }, [gps]);
  const points = rec.segments.flat().length;
  useEffect(() => {
    const last = rec.segments.flat().at(-1);
    if (!map.current || !last) return;
    const now = last.slice(0, 2);
    map.current.line.setLatLngs(rec.segments.map((s) => s.map(([a, b]) => [a, b])));
    map.current.dot.setLatLng(now).addTo(map.current.m);
    map.current.m.setView(now, Math.max(16, map.current.m.getZoom()), { animate: true });
  });

  const distance = rec.segments.reduce((sum, s) => sum + s.reduce((d, p, i) => (i ? d + between(s[i - 1], p) : 0), 0), 0);
  const seconds = Math.floor((rec.activeMs + (rec.resumedAt ? Date.now() - rec.resumedAt : 0)) / 1000);
  const start = () => setRec((r) => ({ ...r, state: 'running', startedAt: r.startedAt ?? Date.now(), resumedAt: Date.now(), segments: [...r.segments, []] }));
  const pause = (state) => setRec((r) => ({ ...r, state, activeMs: r.activeMs + (r.resumedAt ? Date.now() - r.resumedAt : 0), resumedAt: null }));
  const reset = () => { setRec({ ...BLANK, sport: rec.sport }); setDiscard(false); setProblem(''); };

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    setProblem('');
    const name = title.trim() || `${SPORTS[rec.sport].label}, ${new Date(rec.startedAt).toLocaleDateString('en-IN', { weekday: 'long' })}`;
    try {
      let id;
      if (points >= 2 && distance > 20) {
        const body = new FormData();
        body.append('sport', rec.sport); body.append('title', name); body.append('visibility', visibility);
        body.append('file', new Blob([toGpx(rec.segments, name)], { type: 'application/gpx+xml' }), 'recording.gpx');
        let up = await api('/uploads', { method: 'POST', body });
        for (let i = 0; !['ready', 'failed'].includes(up.status) && i < 60; i += 1) { await new Promise((r) => setTimeout(r, 500)); up = await api(`/uploads/${up.id}`); }
        if (up.status !== 'ready') throw new Error(up.error ?? 'The recording is still being saved. Try again in a moment.');
        id = up.activityId;
      } else {
        id = (await api('/activities', { method: 'POST', body: { title: name, sport: rec.sport, startedAt: new Date(rec.startedAt).toISOString(), movingTimeS: Math.max(1, seconds), isIndoor: Boolean(SPORTS[rec.sport].indoor), visibility } })).id;
      }
      store(null);
      ['activities', 'facets', 'week'].forEach((k) => queries.invalidateQueries({ queryKey: [k] }));
      navigate(`/activities/${id}`, { replace: true });
    } catch (err) { setProblem(`${err.message} Your recording is still here.`); setSaving(false); }
  }

  const stats = [['Time', duration(seconds)], ...(gps ? [['Distance', km(distance, 2)], ['Average pace', distance > 50 ? pace(seconds / (distance / 1000)) : '–']] : [])];
  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 lg:grid-cols-[1fr_22rem] lg:py-8">
      <div className="relative h-[34dvh] overflow-hidden rounded-lg bg-leaf lg:h-[calc(100dvh-4rem)]">
        {gps ? <div ref={box} className="size-full" aria-label="Your route so far" /> : <div className="grid size-full place-items-center p-8 text-center text-lg">{SPORTS[rec.sport].label} is recorded by time.</div>}
        {gps && running && <p className="absolute left-3 top-3 z-10 rounded-md bg-white px-3 py-1.5 text-sm font-medium">{accuracy === null ? 'Finding your location…' : accuracy > 50 ? `Weak signal, within ${accuracy} m` : `Within ${accuracy} m`}</p>}
      </div>
      <div className="space-y-5">
        <h1 className="text-3xl wide">{rec.state === 'finished' ? 'Save your activity' : 'Record'}</h1>
        {rec.state === 'ready' && <SportPicker value={rec.sport} onChange={(sport) => setRec({ ...rec, sport })} />}
        <dl className="grid grid-cols-2 gap-4 tnum lg:grid-cols-1">{stats.map(([k, v], i) => <div key={k} className={i === 0 ? 'col-span-2 lg:col-span-1' : ''}><dt className="text-granite">{k}</dt><dd className={`wide ${i === 0 ? 'text-6xl' : 'text-3xl'}`}>{v}</dd></div>)}</dl>
        {problem && <p role="alert" className="rounded-md border-l-4 border-laterite bg-white p-4">{problem}</p>}
        {rec.state === 'ready' && <><button className="btn-sun min-h-16 w-full text-xl" onClick={start}>Start</button><p className="text-granite">Keep this page open and the screen on. Browsers stop reading GPS when a phone is locked, so for long outings a watch file is safer.</p><Link className="link" to="/add">Upload a file or type it in</Link></>}
        {running && <button className="btn-primary min-h-16 w-full text-xl" onClick={() => pause('paused')}>Pause</button>}
        {rec.state === 'paused' && <div className="grid grid-cols-2 gap-3"><button className="btn-sun min-h-16 text-xl" onClick={start}>Resume</button><button className="btn-primary min-h-16 text-xl" onClick={() => setRec({ ...rec, state: 'finished' })}>Finish</button></div>}
        {rec.state === 'finished' && (
          <form className="space-y-4" onSubmit={save}>
            <div><label className="label" htmlFor="title">Title</label><input id="title" className="field" value={title} maxLength={120} placeholder={`${SPORTS[rec.sport].label} today`} onChange={(e) => setTitle(e.target.value)} /></div>
            <div><label className="label" htmlFor="visibility">Who can see it</label><select id="visibility" className="field" value={visibility} onChange={(e) => setVisibility(e.target.value)}>{Object.entries(VISIBILITY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
            <button className="btn-sun w-full" disabled={saving}>{saving ? 'Saving…' : 'Save activity'}</button>
            <button type="button" className="btn-quiet w-full" onClick={() => setRec({ ...rec, state: 'paused' })}>Keep recording</button>
          </form>
        )}
        {['paused', 'finished'].includes(rec.state) && (discard ? <p>Discard this recording? <button className="font-semibold text-laterite underline" onClick={reset}>Yes, discard it</button> <button className="link ml-2" onClick={() => setDiscard(false)}>Keep it</button></p> : <button className="font-semibold text-laterite underline" onClick={() => setDiscard(true)}>Discard recording</button>)}
      </div>
    </div>
  );
}
