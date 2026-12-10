import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PageState } from '../components/PageState.jsx';
import { WeekCard } from '../components/WeekCard.jsx';
import { api, request } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';

function Profile({ me }) {
  const queries = useQueryClient();
  const { updateUser } = useAuth();
  const [f, setF] = useState({ displayName: me.displayName, homeArea: me.homeArea, bio: me.bio, weeklyGoalMinutes: me.weeklyGoalMinutes });
  const save = useMutation({
    mutationFn: () => api('/account', { method: 'PATCH', body: { ...f, weeklyGoalMinutes: Number(f.weeklyGoalMinutes) } }),
    onSuccess: (user) => { updateUser(user); queries.setQueryData(['account'], user); queries.invalidateQueries({ queryKey: ['week'] }); },
  });
  const field = (k, label, props) => <div><label className="label" htmlFor={k}>{label}</label><input id={k} className="field" value={f[k]} onChange={(e) => { save.reset(); setF({ ...f, [k]: e.target.value }); }} {...props} /></div>;
  return (
    <form className="panel grid gap-4 p-6 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <h2 className="text-xl font-bold sm:col-span-2">Profile</h2>
      {field('displayName', 'Name', { required: true, minLength: 2, maxLength: 60 })}
      {field('homeArea', 'Area', { maxLength: 60, placeholder: 'Koramangala' })}
      <div className="sm:col-span-2">{field('bio', 'About you', { maxLength: 200 })}</div>
      <div>{field('weeklyGoalMinutes', 'Weekly goal, in active minutes', { type: 'number', min: 10, max: 3000, step: 5, required: true })}<p className="mt-1 text-sm text-granite">The World Health Organization suggests at least 150 minutes of moderate activity a week for adults.</p></div>
      <div className="flex items-center gap-4 sm:col-span-2"><button className="btn-primary" disabled={save.isPending}>Save profile</button>{save.isSuccess && <span role="status" className="font-medium">Profile saved</span>}{save.isError && <span role="alert" className="text-laterite">{save.error.message}</span>}</div>
    </form>
  );
}

export function AccountPage() {
  const { user, signOut, clear } = useAuth();
  const query = useQuery({ queryKey: ['account'], queryFn: () => api('/account') });
  const [password, setPassword] = useState(null);
  const download = useMutation({
    mutationFn: async () => {
      const url = URL.createObjectURL(await (await request('/account/export')).blob());
      Object.assign(document.createElement('a'), { href: url, download: 'kadam-data.json' }).click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  });
  const remove = useMutation({ mutationFn: () => api('/account', { method: 'DELETE', body: { password } }), onSuccess: clear });
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <div className="flex items-center justify-between"><h1 className="text-3xl wide">Account</h1><button className="btn-quiet lg:hidden" onClick={signOut}>Log out</button></div>
      <WeekCard />
      <PageState query={query} rows={1}>{(me) => <Profile me={me} />}</PageState>
      <section className="panel flex flex-wrap items-center justify-between gap-4 p-6"><div><h2 className="text-xl font-bold">Companion</h2><p className="text-granite">Goal, diet, allergies, people nearby and reminders.</p></div><Link className="btn-quiet" to="/companion/settings">Companion settings</Link></section>
      <section className="panel space-y-4 p-6">
        <h2 className="text-xl font-bold">Your data</h2>
        <p>You are signed in as {user.email}.</p>
        <button className="btn-quiet" disabled={download.isPending} onClick={() => download.mutate()}>Download my data</button>
        {download.isError && <p role="alert" className="text-laterite">{download.error.message}</p>}
        <div className="border-t border-line pt-4">
          {password === null ? <button className="font-semibold text-laterite underline" onClick={() => setPassword('')}>Delete my account</button> : (
            <form className="max-w-sm space-y-3" onSubmit={(e) => { e.preventDefault(); remove.mutate(); }}>
              <p className="font-semibold">This removes your account, activities, photos and chats for good. It cannot be undone.</p>
              <div><label className="label" htmlFor="confirm">Your password</label><input id="confirm" type="password" autoComplete="current-password" className="field" required value={password} onChange={(e) => setPassword(e.target.value)} /></div>
              {remove.isError && <p role="alert" className="text-laterite">{remove.error.message}</p>}
              <div className="flex gap-3"><button className="btn bg-laterite text-white" disabled={remove.isPending}>Delete account for good</button><button type="button" className="btn-quiet" onClick={() => { setPassword(null); remove.reset(); }}>Keep it</button></div>
            </form>
          )}
        </div>
      </section>
      <p className="text-sm text-granite"><Link className="link" to="/design">Design notes</Link>, <Link className="link" to="/credits">photo credits</Link></p>
    </div>
  );
}
