import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api.js';
import { photoUrl } from '../lib/photos.js';
import { useAuth } from '../lib/auth.jsx';
import { useDemo } from '../lib/useDemo.js';

function useCountdown(seconds) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    setLeft(seconds);
    if (!seconds) return undefined;
    const end = Date.now() + seconds * 1000;
    const t = setInterval(() => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000))), 250);
    return () => clearInterval(t);
  }, [seconds]);
  return left;
}

const HELP = {
  RATE_LIMITED: 'This pause protects your account. What you typed is still here.',
  CHECK_FAILED: 'This can happen with strict privacy settings or a shared network. Confirm your email with a code instead.',
  EMAIL_TAKEN: 'Log in with it, or get a code by email if you forgot the password.',
  INVALID_CREDENTIALS: 'Check both and try again, or log in with a code by email.',
  AUTH_UNAVAILABLE: 'The problem is on our side, not yours. Nothing you typed was lost.',
  CODES_UNAVAILABLE: 'Log in with your password, or try again later.',
  NETWORK: 'Nothing you typed was lost.',
};

/** Names the problem, shows any wait, and always offers a next step. */
function AuthErrorPanel({ error, left, mode, email, onCode, onRetry }) {
  const box = useRef(null);
  useEffect(() => { box.current?.focus(); }, [error]);
  const known = HELP[error.code];
  return (
    <div ref={box} tabIndex={-1} role="alert" className="mb-5 rounded-md border-l-4 border-laterite bg-[#fbeee9] p-4 outline-none">
      <p className="font-semibold">{error.message}</p>
      {known && <p className="mt-1">{known}</p>}
      {left > 0 && <p className="mt-2 tnum font-semibold" aria-hidden="true">You can try again in {left} s</p>}
      {known && (
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
          {error.code === 'EMAIL_TAKEN' && <Link className="link" to={`/login?email=${encodeURIComponent(email)}`}>Log in instead</Link>}
          {['AUTH_UNAVAILABLE', 'NETWORK'].includes(error.code) && <button type="button" className="link" onClick={onRetry}>Try again</button>}
          {error.code !== 'NETWORK' && <button type="button" className="link" onClick={onCode}>{mode === 'signup' && error.code !== 'EMAIL_TAKEN' ? 'Confirm with an email code' : 'Email me a code'}</button>}
        </div>
      )}
      {error.reference && <p className="mt-3 text-sm text-granite">Reference for support: <span className="select-all font-semibold">{error.reference}</span></p>}
    </div>
  );
}

const SIMULATED = { RATE_LIMITED: 'Too many attempts', CHECK_FAILED: 'Browser check failed', AUTH_UNAVAILABLE: 'Service unavailable' };

export function AuthPage({ mode }) {
  const signup = mode === 'signup';
  const { status, signIn } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const demo = useDemo();
  const meta = useQuery({ queryKey: ['meta'], queryFn: () => api('/meta'), staleTime: Infinity });
  const [form, setForm] = useState({ displayName: '', email: params.get('email') ?? '', password: '', code: '' });
  const [step, setStep] = useState('form'); // form, code
  const [sent, setSent] = useState(null);
  const [signupToken, setSignupToken] = useState(null);
  const [show, setShow] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [simulate, setSimulate] = useState('');
  const left = useCountdown(error?.code === 'RATE_LIMITED' ? error.retryAfter : 0);

  // Only paths inside Kadam are accepted, so a crafted link cannot send people elsewhere.
  const asked = params.get('next') ?? '';
  const next = /^\/(?![/\\])/.test(asked) ? asked : '/feed';
  if (status === 'in') return <Navigate to={next} replace />;

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const run = async (work) => {
    setBusy(true);
    setError(null);
    try { await work(); } catch (err) { setError(err); } finally { setBusy(false); }
  };
  const finish = (session) => { signIn(session); navigate(next, { replace: true }); };

  const submit = () => run(async () => {
    const headers = simulate ? { 'x-simulate': simulate } : undefined;
    setSimulate('');
    const body = signup ? { displayName: form.displayName, email: form.email, password: form.password, ...(signupToken && { signupToken }) } : { email: form.email, password: form.password };
    finish(await api(signup ? '/auth/signup' : '/auth/login', { method: 'POST', body, headers }));
  });
  const sendCode = () => run(async () => {
    setSent(await api('/auth/codes', { method: 'POST', body: { email: form.email } }));
    setForm((f) => ({ ...f, code: '' }));
    setStep('code');
  });
  const verify = () => run(async () => {
    const result = await api('/auth/codes/verify', { method: 'POST', body: { email: form.email, code: form.code.trim() } });
    if (result.accessToken) return finish(result);
    // A new address: the email is confirmed, so return to sign-up with everything still filled in.
    setSignupToken(result.signupToken);
    setStep('form');
    if (!signup) navigate(`/signup?email=${encodeURIComponent(form.email)}`);
  });
  const onSubmit = (work) => (e) => { e.preventDefault(); if (!busy && !left) work(); };

  return (
    <div className="mx-auto grid max-w-5xl gap-10 px-4 py-10 md:grid-cols-[1fr_22rem] md:py-16">
      <div className="max-w-md">
        <h1 className="text-4xl wide">{step === 'code' ? 'Check your email' : signup ? 'Create an account' : 'Log in'}</h1>
        {step === 'form' && <p className="mb-6 mt-2 text-granite">{signup ? <>Already have one? <Link className="link" to="/login">Log in</Link></> : <>New here? <Link className="link" to="/signup">Create an account</Link></>}</p>}
        {step === 'code' && <p className="mb-6 mt-2">Enter the 6-digit code for <strong>{form.email}</strong>. It works for 10 minutes.</p>}
        {error && <AuthErrorPanel error={error} left={left} mode={mode} email={form.email} onCode={sendCode} onRetry={submit} />}
        {signupToken && step === 'form' && <p role="status" className="mb-5 rounded-md bg-leaf p-4 font-medium">Email confirmed. Press “Create account” to finish.</p>}

        {step === 'form' ? (
          <form onSubmit={onSubmit(submit)} className="space-y-4">
            {signup && <div><label className="label" htmlFor="name">Name</label><input id="name" className="field" value={form.displayName} onChange={set('displayName')} autoComplete="name" required minLength={2} maxLength={60} /></div>}
            <div><label className="label" htmlFor="email">Email</label><input id="email" type="email" className="field" value={form.email} onChange={set('email')} autoComplete="email" required /></div>
            <div>
              <label className="label" htmlFor="password">Password</label>
              <div className="relative">
                <input id="password" type={show ? 'text' : 'password'} className="field pr-20" value={form.password} onChange={set('password')} autoComplete={signup ? 'new-password' : 'current-password'} required minLength={signup ? 8 : 1} maxLength={72} aria-describedby={signup ? 'password-help' : undefined} />
                <button type="button" className="absolute inset-y-0 right-0 px-4 text-sm font-semibold text-fern" onClick={() => setShow(!show)} aria-pressed={show}>{show ? 'Hide' : 'Show'}</button>
              </div>
              {signup && <p id="password-help" className="mt-1 text-sm text-granite">At least 8 characters.</p>}
            </div>
            <button className="btn-primary w-full" disabled={busy || left > 0}>{left > 0 ? `Wait ${left} s` : busy ? 'One moment…' : signup ? 'Create account' : 'Log in'}</button>
            {!signup && <button type="button" className="link" onClick={() => (form.email ? sendCode() : document.getElementById('email').focus())}>Log in with an email code</button>}
          </form>
        ) : (
          <form onSubmit={onSubmit(verify)} className="space-y-4">
            {sent?.devCode && <p className="rounded-md bg-leaf p-4">Development mode: no email is sent. Your code is <strong className="tnum select-all">{sent.devCode}</strong></p>}
            <div><label className="label" htmlFor="code">Code</label><input id="code" className="field tnum text-2xl tracking-[0.3em]" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} value={form.code} onChange={set('code')} required autoFocus /></div>
            <button className="btn-primary w-full" disabled={busy || left > 0}>Confirm</button>
            <div className="flex gap-5"><button type="button" className="link" onClick={sendCode} disabled={busy}>Send a new code</button><button type="button" className="link" onClick={() => { setStep('form'); setError(null); }}>Go back</button></div>
          </form>
        )}
      </div>

      <aside className="space-y-4 self-start">
        {meta.data?.demo && <div className="relative overflow-hidden rounded-lg bg-monsoon p-6 pt-40 text-white">
          <img src={photoUrl('trail_run')} alt="" className="absolute inset-0 size-full object-cover" /><div className="shade-up absolute inset-0" />
          <div className="relative"><h2 className="text-xl wide">Just looking?</h2>
          <p className="mb-4 mt-2 text-leaf">The demo account has six months of sample training.</p>
          <button className="btn-sun w-full" onClick={demo.start} disabled={demo.busy}>{demo.busy ? 'Opening the demo…' : 'Try the demo account'}</button>
          {demo.error && <p role="alert" className="mt-3">{demo.error}</p>}</div>
        </div>}
        {import.meta.env.DEV && step === 'form' && (
          <div className="rounded-lg border border-dashed border-granite p-4 text-sm">
            <label className="label" htmlFor="simulate">Show a failure on the next attempt</label>
            <select id="simulate" className="field" value={simulate} onChange={(e) => setSimulate(e.target.value)}>
              <option value="">None</option>
              {Object.entries(SIMULATED).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <p className="mt-2 text-granite">For demonstrations. It appears only in development.</p>
          </div>
        )}
      </aside>
    </div>
  );
}
