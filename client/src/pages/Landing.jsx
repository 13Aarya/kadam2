import { GROUPS, SPORTS } from '@shared/sports.js';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { companionUrl, pose } from '../brand/index.js';
import { Icon } from '../components/Icon.jsx';
import { SportPhoto } from '../components/SportPhoto.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { photoUrl } from '../lib/photos.js';
import { useDemo } from '../lib/useDemo.js';

const STEPS = [
  ['Record it', 'Press start on your phone and go. Kadam draws your route as you move, and keeps it if the browser closes.'],
  ['Find it again', 'Ask for “10 km runs since June, fastest first”. Save the search and reopen it with one press.'],
  ['See what changed', 'Put up to four activities side by side and read pace, climb and heart rate at the same kilometre.'],
  ['Decide what you follow', 'Hide sports, commutes or indoor sessions inside your feed. It changes at once and stays that way.'],
];

function Start({ demo, center = false }) {
  const { status } = useAuth();
  const meta = useQuery({ queryKey: ['meta'], queryFn: () => api('/meta'), staleTime: Infinity });
  if (status === 'in') return <Link to="/feed" className="btn-sun text-lg">Open Kadam</Link>;
  return (
    <div className={`flex flex-wrap gap-3 ${center ? 'justify-center' : ''}`}>
      <Link to="/signup" className="btn-sun text-lg">Create an account</Link>
      {meta.data?.demo && <button className="btn bg-white text-lg text-monsoon hover:bg-leaf" onClick={demo.start} disabled={demo.busy}>{demo.busy ? 'Opening the demo…' : 'Try the demo'}</button>}
      {demo.error && <p role="alert" className="w-full max-w-md rounded-md bg-white p-3 font-medium text-laterite">{demo.error}</p>}
    </div>
  );
}

function Flyover() {
  const track = useRef(null);
  const canvas = useRef(null);
  const numbers = useRef([]);
  const [plain, setPlain] = useState(false);
  useEffect(() => {
    let scene; let gone = false; const undo = [];
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const build = async () => {
      try {
        const { createFlyover } = await import('../three/flyover.js');
        if (gone) return;
        scene = createFlyover(canvas.current, { still, onMove: ({ km, altitude, grade }) => {
          const [a, b, c] = numbers.current;
          if (a) { a.textContent = km.toFixed(1); b.textContent = Math.round(altitude).toLocaleString('en-IN'); c.textContent = Math.max(0, grade).toFixed(1); }
        } });
      } catch (err) { console.warn('3D view unavailable:', err); if (!gone) setPlain(true); return; }
      const box = canvas.current.parentElement;
      const onScroll = () => { const { top, height } = track.current.getBoundingClientRect(); scene.setProgress(Math.min(1, Math.max(0, -top / (height - box.clientHeight)))); };
      const size = new ResizeObserver(() => { scene.resize(box.clientWidth, box.clientHeight); onScroll(); });
      const seen = new IntersectionObserver(([e]) => scene.play(e.isIntersecting));
      size.observe(box); seen.observe(box);
      window.addEventListener('scroll', onScroll, { passive: true });
      undo.push(() => { size.disconnect(); seen.disconnect(); window.removeEventListener('scroll', onScroll); scene.dispose(); });
    };
    // Building the hill takes a moment, so it waits until the visitor is about to reach it.
    const near = new IntersectionObserver(([e]) => { if (e.isIntersecting) { near.disconnect(); build(); } }, { rootMargin: '900px' });
    near.observe(track.current);
    return () => { gone = true; near.disconnect(); undo.forEach((f) => f()); };
  }, []);
  return (
    <section ref={track} className="relative bg-night text-white" aria-label="What Kadam does">
      <div className="sticky top-0 h-dvh overflow-hidden bg-gradient-to-b from-[#7fa3bd] to-[#6b7a4a]">
        {!plain && <canvas ref={canvas} className="block size-full" aria-hidden="true" />}
        <div className="absolute inset-0 bg-gradient-to-t from-night/80 via-night/15 to-transparent md:bg-gradient-to-r md:from-night/65 md:via-night/10" />
        {!plain && (
          <dl className="absolute right-5 top-5 flex gap-6 text-right tnum md:bottom-10 md:right-10 md:top-auto md:gap-10" aria-hidden="true">
            {[['Distance', 'km'], ['Altitude', 'm'], ['Gradient', '%']].map(([k, unit], i) => <div key={k}><dt className="text-sm">{k}</dt><dd className="text-2xl wide md:text-4xl"><span ref={(el) => { numbers.current[i] = el; }}>0</span><span className="ml-1 text-base">{unit}</span></dd></div>)}
          </dl>
        )}
      </div>
      <div className="relative -mt-[100dvh]">
        {STEPS.map(([title, text]) => (
          <div key={title} className="mx-auto flex h-dvh max-w-7xl items-end px-5 pb-14 md:items-center md:pb-0">
            <div className="max-w-md"><h2 className="text-4xl leading-none wide md:text-6xl">{title}</h2><p className="mt-4 text-lg leading-relaxed md:text-xl">{text}</p></div>
          </div>
        ))}
      </div>
    </section>
  );
}

function Activities() {
  const [group, setGroup] = useState('foot');
  const items = Object.entries(SPORTS).filter(([, s]) => s.group === group);
  return (
    <section className="bg-white py-20 md:py-28">
      <div className="mx-auto max-w-7xl px-5">
        <h2 className="max-w-[18ch] text-4xl leading-none wide md:text-6xl">Whatever gets you moving</h2>
        <p className="mt-4 max-w-[52ch] text-lg">{Object.keys(SPORTS).length} activities, from a morning walk to kabaddi. Each one is measured the way its athletes think about it.</p>
        <div className="no-bar -mx-5 my-8 flex gap-2 overflow-x-auto px-5" role="group" aria-label="Kinds of activity">
          {Object.entries(GROUPS).map(([k, label]) => <button key={k} className="chip shrink-0" aria-pressed={group === k} onClick={() => setGroup(k)}>{label}</button>)}
        </div>
        <ul className="grid auto-rows-[10rem] grid-cols-2 gap-2 md:auto-rows-[13rem] md:grid-cols-4 md:gap-3">
          {items.map(([code, s], i) => (
            <li key={code} className={`relative overflow-hidden rounded-md ${i === 0 ? 'col-span-2 row-span-2' : ''}`}>
              <SportPhoto sport={code} className="size-full" />
              <span className={`shade-up absolute inset-0 flex items-end p-4 font-bold text-white ${i === 0 ? 'text-3xl wide' : 'text-lg'}`}>{s.label}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const CHAT = [['me', 'Should I rest today?'], ['you', 'Take a rest day. You have been active 6 days in a row, and your body adapts to training while you recover. A gentle walk is fine if you want to move.'], ['me', 'What can I eat before a long run?'], ['you', 'Idli with sambar. It is steamed, low in fat, and the lentils add protein.']];

export function Landing() {
  const demo = useDemo();
  return (
    <>
      <section className="relative flex h-dvh min-h-[36rem] items-end overflow-hidden bg-night text-white md:items-center">
        <img src={photoUrl('hero')} alt="Sunrise above a sea of clouds at Nandi Hills, Karnataka" fetchPriority="high" className="absolute inset-0 size-full object-cover" />
        <div className="shade-side absolute inset-0 max-md:hidden" /><div className="shade-up absolute inset-0 md:hidden" />
        <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-night/60 to-transparent" />
        <div className="relative mx-auto w-full max-w-7xl px-5 pb-14 md:pb-0">
          <h1 className="max-w-[11ch] text-[clamp(2.9rem,7.4vw,6.75rem)] leading-[0.94] wide">Every kilometre leaves a mark</h1>
          <p className="mb-7 mt-5 max-w-[36ch] text-lg leading-snug md:text-2xl">Record your activities, understand them, and know what to do next.</p>
          <Start demo={demo} />
        </div>
      </section>
      <Flyover />
      <Activities />
      <section className="bg-leaf">
        <div className="mx-auto grid max-w-7xl gap-12 px-5 py-20 md:grid-cols-2 md:items-center md:py-28">
          <div>
            {companionUrl && <img src={pose('wave')} alt="Kadam’s companion, a smiling kilometre stone, waving" loading="lazy" className="mb-6 h-56 object-contain md:h-72" />}
            <h2 className="text-4xl leading-none wide md:text-6xl">Ask before you overdo it</h2>
            <p className="mt-5 max-w-[46ch] text-lg leading-relaxed">The companion reads your recent training, suggests meals that fit your diet, reminds you to move, and finds people nearby who do the same sport. It asks before using anything, and sends warning signs to a doctor, not a chat.</p>
          </div>
          <div className="space-y-3 text-lg" aria-label="Example conversation">
            {CHAT.map(([who, text]) => <p key={text} className={who === 'me' ? 'ml-auto w-fit max-w-[80%] rounded-lg rounded-br-sm bg-monsoon px-5 py-3 text-white' : 'max-w-[88%] rounded-lg rounded-bl-sm bg-white px-5 py-4'}>{text}</p>)}
          </div>
        </div>
      </section>
      <section className="relative overflow-hidden bg-night text-white">
        <img src={photoUrl('dusk')} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
        <div className="relative mx-auto flex min-h-[70dvh] max-w-7xl flex-col justify-center px-5 py-24">
          <h2 className="mb-8 max-w-[14ch] text-4xl leading-none wide md:text-7xl">Go out. Kadam remembers.</h2>
          <Start demo={demo} />
          <p className="mt-10 flex max-w-xl items-start gap-3 text-leaf"><Icon name="user" className="mt-0.5 size-5 shrink-0" />Your data stays yours. Download all of it, or delete your account, whenever you like.</p>
        </div>
      </section>
    </>
  );
}
