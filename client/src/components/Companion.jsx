import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AthleteRow } from '../pages/FeedPage.jsx';
import { companionUrl, faceUrl, pose } from '../brand/index.js';
import { api, streamMessage } from '../lib/api.js';
import { Icon } from './Icon.jsx';
import { km, metres } from '../lib/format.js';

export const openCompanion = () => window.dispatchEvent(new Event('kadam:companion'));
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const STARTERS = ['Should I rest today?', 'What can I eat before a long run?', 'Find people near me', 'Remind me to stretch at 7 pm', 'How was my week?'];

function ConsentCard({ kind, onAllowed }) {
  const queries = useQueryClient();
  const allow = useMutation({
    mutationFn: async () => api('/companion/profile', { method: 'PUT', body: { ...(await api('/companion/profile')), [`${kind}Consent`]: true } }),
    onSuccess: (p) => { queries.setQueryData(['companion-profile'], p); onAllowed(); },
  });
  if (kind === 'friends') return <Link className="btn-primary mt-3" to="/companion/settings#nearby">Open nearby settings</Link>;
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      <button className="btn-primary" disabled={allow.isPending || allow.isSuccess} onClick={() => allow.mutate()}>{allow.isSuccess ? 'Allowed' : 'Allow'}</button>
      <Link className="btn-quiet" to="/companion/settings">Review settings</Link>
      {allow.isError && <p role="alert" className="w-full text-sm text-laterite">{allow.error.message}</p>}
    </div>
  );
}

function ReminderCard({ draft }) {
  const queries = useQueryClient();
  const [r, setR] = useState(draft);
  const save = useMutation({
    mutationFn: () => api('/companion/reminders', { method: 'POST', body: { ...r, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone } }),
    onSuccess: () => { queries.invalidateQueries({ queryKey: ['reminders'] }); if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); },
  });
  if (save.isSuccess) return <p role="status" className="mt-3 rounded-md bg-leaf p-3 font-medium">Reminder on: {r.text}, {r.time}. Change it in <Link className="link" to="/companion/settings#reminders">companion settings</Link>.</p>;
  return (
    <form className="mt-3 space-y-3 rounded-md border border-line p-3" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <input className="field" aria-label="Reminder text" value={r.text} maxLength={140} required onChange={(e) => setR({ ...r, text: e.target.value })} />
      <input type="time" className="field w-36" aria-label="Time" value={r.time} required onChange={(e) => setR({ ...r, time: e.target.value })} />
      <div className="flex flex-wrap gap-1">{DAYS.map((d, i) => <button key={d} type="button" className="chip px-2.5" aria-pressed={r.days.includes(i)} onClick={() => setR({ ...r, days: r.days.includes(i) ? r.days.filter((x) => x !== i) : [...r.days, i].sort() })}>{d}</button>)}</div>
      <button className="btn-primary w-full" disabled={save.isPending}>Turn on reminder</button>
      {save.isError && <p role="alert" className="text-sm text-laterite">{save.error.message}</p>}
    </form>
  );
}

function Athletes({ items }) {
  const [hidden, setHidden] = useState([]);
  const hide = useMutation({ mutationFn: (a) => api(`/companion/hidden-athletes/${a.id}`, { method: 'PUT', body: {} }), onSuccess: (r, a) => setHidden((h) => [...h, a.id]) });
  return <ul className="mt-2 divide-y divide-line">{items.filter((a) => !hidden.includes(a.id)).map((a) => <AthleteRow key={a.id} athlete={a} onHide={hide.mutate} />)}</ul>;
}

function Cards({ cards, ask, last }) {
  switch (cards?.type) {
    case 'consent': return last ? <ConsentCard kind={cards.kind} onAllowed={() => ask()} /> : null;
    case 'reminder': return last ? <ReminderCard draft={cards.draft} /> : null;
    case 'athletes': return <Athletes items={cards.items} />;
    case 'urgent': return <div className="mt-3 flex flex-wrap gap-2">{cards.numbers.map((n) => <a key={n} href={`tel:${n}`} className="btn bg-laterite text-white">Call {n}</a>)}</div>;
    case 'stats': return <dl className="mt-3 grid grid-cols-3 gap-2 tnum">{[['Distance', km(cards.distanceKm * 1000)], ['Climb', metres(cards.climbM)], ['Days in a row', cards.streak]].map(([k, v]) => <div key={k}><dt className="text-xs text-granite">{k}</dt><dd className="font-bold">{v}</dd></div>)}</dl>;
    case 'meals': return (
      <div className="mt-3 space-y-2">
        {cards.items.map((m) => <div key={m.id} className="rounded-md border border-line p-3"><p className="font-semibold">{m.name}</p><p className="text-sm">{m.why}</p><p className="mt-1 text-sm text-granite">{m.ingredients.join(', ')}. {m.allergens.length ? `Contains ${m.allergens.join(', ')}.` : 'No listed allergens.'}</p></div>)}
        {last && <button className="link text-sm" onClick={() => ask(`Something else for ${cards.mealTime} to eat`)}>Show other ideas</button>}
      </div>
    );
    default: return null;
  }
}

/** Asks for due reminders while Kadam is open, and shows them in the page and as a notification. */
function useReminders() {
  const [due, setDue] = useState([]);
  useEffect(() => {
    const check = async () => {
      const result = await api('/companion/reminders/due', { method: 'POST' }).catch(() => null);
      if (!result?.items.length) return;
      setDue((d) => [...d, ...result.items]);
      if ('Notification' in window && Notification.permission === 'granted') result.items.forEach((r) => { try { new Notification('Kadam', { body: r.text, icon: '/icon-192.png' }); } catch { /* some phones allow this only from a service worker */ } });
    };
    check();
    const t = setInterval(check, 30_000);
    return () => clearInterval(t);
  }, []);
  return [due, (id) => setDue((d) => d.filter((r) => r.id !== id))];
}

export function Companion() {
  const queries = useQueryClient();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [live, setLive] = useState(null); // { question, text }
  const [error, setError] = useState('');
  const [due, dismiss] = useReminders();
  const input = useRef(null);
  const button = useRef(null);
  const log = useRef(null);
  const abort = useRef(null);
  const history = useQuery({ queryKey: ['companion-messages'], queryFn: () => api('/companion/messages'), enabled: open });
  const items = history.data?.items ?? [];

  useEffect(() => { const show = () => setOpen(true); window.addEventListener('kadam:companion', show); return () => window.removeEventListener('kadam:companion', show); }, []);
  useEffect(() => { if (open) input.current?.focus(); }, [open]);
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }); }, [items.length, live?.text, open]);
  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => { if (window.innerWidth < 640) setOpen(false); }, [pathname]);

  const close = () => { setOpen(false); button.current?.focus(); };
  async function ask(text) {
    // With no text, repeat the last question. The consent card uses this.
    const question = (text ?? items.findLast((m) => m.role === 'user')?.text ?? '').trim();
    if (!question || live) return;
    setDraft('');
    setError('');
    setLive({ question, text: '' });
    abort.current = new AbortController();
    try {
      await streamMessage(question, { signal: abort.current.signal, onText: (t) => setLive((l) => ({ ...l, text: l.text + t })) });
      await queries.invalidateQueries({ queryKey: ['companion-messages'] });
    } catch (err) {
      if (err.name !== 'AbortError') { setError(err.message); setDraft(question); }
    } finally { setLive(null); }
  }
  const clear = useMutation({ mutationFn: () => api('/companion/messages', { method: 'DELETE' }), onSuccess: () => queries.setQueryData(['companion-messages'], { items: [] }) });
  const bubble = (role) => (role === 'user' ? 'ml-auto w-fit max-w-[85%] rounded-lg rounded-br-sm bg-monsoon px-4 py-2.5 text-white' : 'max-w-[95%] rounded-lg rounded-bl-sm bg-white px-4 py-3');

  return (
    <>
      {due.length > 0 && (
        <div className="fixed left-4 right-4 top-20 z-50 space-y-2 sm:left-auto sm:w-80" role="alert">
          {due.map((r) => <div key={r.id} className="stone flex items-center justify-between gap-3 !rounded-lg border-t-8 border-marigold p-4 shadow-xl">{companionUrl && <img src={pose('rest')} alt="" className="h-16" />}<p className="flex-1 font-semibold">{r.text}</p><button className="link" onClick={() => dismiss(r.id)}>Done</button></div>)}
        </div>
      )}
      <button ref={button} className="btn-sun fixed bottom-6 right-6 z-30 h-14 rounded-full shadow-lg max-lg:hidden" aria-expanded={open} aria-label="Ask the companion" onClick={() => setOpen(!open)}>
        {companionUrl ? <img src={faceUrl} alt="" className="-ml-3 size-11 rounded-full object-contain" /> : <Icon name="chat" />}Companion
      </button>
      {open && (
        <section role="dialog" aria-label="Companion" onKeyDown={(e) => e.key === 'Escape' && close()} className="fixed inset-0 z-40 flex flex-col overflow-hidden bg-mist sm:inset-auto sm:bottom-6 sm:right-6 sm:h-[min(44rem,calc(100dvh-6rem))] sm:w-[25rem] sm:rounded-lg sm:shadow-2xl">
          <header className="flex items-center gap-4 bg-marigold px-4 py-3">
            {companionUrl && <img src={faceUrl} alt="" className="-my-1 size-11 object-contain" />}<h2 className="text-lg wide">Companion</h2>
            {items.length > 0 && <button className="ml-auto text-sm font-medium underline underline-offset-4" onClick={() => clear.mutate()}>Delete chat</button>}
            <button className={`grid size-10 place-items-center rounded-md text-2xl hover:bg-white/40 ${items.length ? '' : 'ml-auto'}`} aria-label="Close" onClick={close}>×</button>
          </header>
          <div ref={log} className="flex-1 space-y-3 overflow-y-auto p-4">
            {history.isError && <p role="alert">{history.error.message} <button className="link" onClick={() => history.refetch()}>Try again</button></p>}
            {history.isSuccess && !items.length && !live && (
              <div>{companionUrl && <img src={pose('wave')} alt="" className="mx-auto mb-3 h-44 object-contain" />}<p className="mb-4 text-lg">Ask about rest, food, people near you, or set a reminder. This is general guidance, not medical advice.</p>
                <div className="flex flex-col items-start gap-2">{STARTERS.map((s) => <button key={s} className="chip" onClick={() => ask(s)}>{s}</button>)}</div></div>
            )}
            {items.map((m, i) => <div key={m.id} className={bubble(m.role)}><p className="whitespace-pre-wrap">{m.text}</p>{m.cards && <Cards cards={m.cards} ask={ask} last={i === items.length - 1 && !live} />}</div>)}
            {live && <><div className={bubble('user')}>{live.question}</div><div className={bubble('assistant')} aria-busy="true">{live.text || <span className="flex items-center gap-3">{companionUrl && <img src={pose('think')} alt="" className="h-16" />}Thinking…</span>}</div></>}
            {error && <p role="alert" className="rounded-md border-l-4 border-laterite bg-white p-3">{error}</p>}
          </div>
          <p className="sr-only" aria-live="polite">{!live && items.at(-1)?.role === 'assistant' ? items.at(-1).text : ''}</p>
          <form className="flex gap-2 border-t border-line bg-white p-3" onSubmit={(e) => { e.preventDefault(); if (draft.trim()) ask(draft); }}>
            <input ref={input} className="field" aria-label="Message" placeholder="Ask the companion" value={draft} maxLength={600} onChange={(e) => setDraft(e.target.value)} />
            <button className="btn-primary" disabled={!!live || !draft.trim()}>Send</button>
          </form>
        </section>
      )}
    </>
  );
}
