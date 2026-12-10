import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { PageState } from '../components/PageState.jsx';
import { api } from '../lib/api.js';

const GOALS = { stay_active: 'Stay active', endurance: 'Go further', speed: 'Get faster', strength: 'Get stronger' };
const DIETS = { any: 'Anything', vegetarian: 'Vegetarian', eggetarian: 'Vegetarian with eggs', vegan: 'Vegan', jain: 'Jain' };
const ALLERGENS = ['milk', 'nuts', 'peanuts', 'gluten', 'soy', 'egg', 'fish', 'sesame'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function Reminders() {
  const queries = useQueryClient();
  const list = useQuery({ queryKey: ['reminders'], queryFn: () => api('/companion/reminders') });
  const refresh = () => queries.invalidateQueries({ queryKey: ['reminders'] });
  const edit = useMutation({ mutationFn: ({ id, ...body }) => api(`/companion/reminders/${id}`, { method: 'PATCH', body }), onSuccess: refresh });
  const remove = useMutation({ mutationFn: (id) => api(`/companion/reminders/${id}`, { method: 'DELETE' }), onSuccess: refresh });
  return (
    <section id="reminders" className="panel scroll-mt-24 p-6">
      <h2 className="text-xl font-bold">Reminders</h2>
      <p className="mt-1 text-granite">Reminders appear while Kadam is open in a browser tab. At most two a day, and none from 22:00 to 06:00.</p>
      <ul className="mt-3 divide-y divide-line">
        {list.data?.items.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-3 py-3"><span className="text-xl tnum wide">{r.time}</span><span className="min-w-0 flex-1"><span className="block font-medium">{r.text}</span><span className="text-sm text-granite">{r.days.length === 7 ? 'Every day' : r.days.map((d) => DAYS[d]).join(', ')}{r.isActive ? '' : '. Paused'}</span></span>
            <button className="chip" onClick={() => edit.mutate({ id: r.id, isActive: !r.isActive })}>{r.isActive ? 'Pause' : 'Turn on'}</button><button className="chip" onClick={() => remove.mutate(r.id)}>Delete</button></li>
        ))}
        {list.data?.items.length === 0 && <li className="py-3">None yet. Tell the companion “Remind me to stretch at 7 pm”.</li>}
      </ul>
      {(edit.error || remove.error || list.error) && <p role="alert" className="text-laterite">{(edit.error || remove.error || list.error).message}</p>}
    </section>
  );
}

function Form({ initial }) {
  const queries = useQueryClient();
  const [p, setP] = useState(initial);
  const [dislikes, setDislikes] = useState(initial.dislikes.join(', '));
  useEffect(() => { setP(initial); setDislikes(initial.dislikes.join(', ')); }, [initial]);
  useEffect(() => { if (window.location.hash) document.querySelector(window.location.hash)?.scrollIntoView(); }, []);
  const save = useMutation({
    mutationFn: () => api('/companion/profile', { method: 'PUT', body: { ...p, dislikes: dislikes.split(',').map((d) => d.trim()).filter(Boolean) } }),
    onSuccess: (saved) => queries.setQueryData(['companion-profile'], saved),
  });
  const set = (changes) => { save.reset(); setP({ ...p, ...changes }); };
  const check = (k, label, help) => <label className="flex gap-3"><input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-[#17705a]" checked={p[k]} onChange={(e) => set({ [k]: e.target.checked, ...(k === 'isAdult' && !e.target.checked && { isDiscoverable: false }) })} /><span><span className="font-semibold">{label}</span><span className="block text-granite">{help}</span></span></label>;
  return (
    <form className="space-y-6" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <section className="panel space-y-5 p-6">
        <h2 className="text-xl font-bold">Goal and food</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label className="label" htmlFor="goal">Goal</label><select id="goal" className="field" value={p.goal} onChange={(e) => set({ goal: e.target.value })}>{Object.entries(GOALS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
          <div><label className="label" htmlFor="diet">Diet</label><select id="diet" className="field" value={p.diet} onChange={(e) => set({ diet: e.target.value })}>{Object.entries(DIETS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        </div>
        <fieldset><legend className="label">Allergies</legend><div className="flex flex-wrap gap-2">{ALLERGENS.map((a) => <button key={a} type="button" className="chip" aria-pressed={p.allergies.includes(a)} onClick={() => set({ allergies: p.allergies.includes(a) ? p.allergies.filter((x) => x !== a) : [...p.allergies, a] })}>{a}</button>)}</div></fieldset>
        <div><label className="label" htmlFor="dislikes">Foods you dislike, separated by commas</label><input id="dislikes" className="field" value={dislikes} placeholder="onion, banana" onChange={(e) => { save.reset(); setDislikes(e.target.value); }} /></div>
      </section>
      <section className="panel space-y-4 p-6">
        <h2 className="text-xl font-bold">What the companion may use</h2>
        {check('healthConsent', 'My recent activities, for rest and training advice', 'General guidance only, not medical advice.')}
        {check('foodConsent', 'My diet and allergies, for meal ideas', 'Always check the ingredients yourself if you have an allergy.')}
        <p className="text-sm text-granite">You can turn these off at any time. Chats are deleted after 90 days, or when you press “Delete chat”.</p>
      </section>
      <section id="nearby" className="panel scroll-mt-24 space-y-4 p-6">
        <h2 className="text-xl font-bold">People nearby</h2>
        <div className="max-w-sm"><label className="label" htmlFor="area">Your area</label><input id="area" className="field" value={p.area} maxLength={60} placeholder="Koramangala" onChange={(e) => set({ area: e.target.value })} /><p className="mt-1 text-sm text-granite">The neighbourhood name only, never your address.</p></div>
        {check('isAdult', 'I am 18 or older', 'Needed before you can appear to other athletes.')}
        {p.isAdult && check('isDiscoverable', 'Show me to athletes in my area who also opted in', 'They see your name, area and shared sports.')}
      </section>
      <div className="flex flex-wrap items-center gap-4"><button className="btn-primary" disabled={save.isPending}>Save settings</button>{save.isSuccess && <p role="status" className="font-medium">Settings saved</p>}{save.isError && <p role="alert" className="font-medium text-laterite">{save.error.message}</p>}</div>
    </form>
  );
}

export function CompanionSettingsPage() {
  const query = useQuery({ queryKey: ['companion-profile'], queryFn: () => api('/companion/profile') });
  return <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 pb-24"><h1 className="text-3xl wide">Companion settings</h1><PageState query={query}>{(data) => <Form initial={data} />}</PageState><Reminders /></div>;
}
