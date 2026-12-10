import { useEffect, useRef } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { logoUrl } from '../brand/index.js';
import { useAuth } from '../lib/auth.jsx';
import { Companion, openCompanion } from './Companion.jsx';
import { Icon } from './Icon.jsx';

const LINKS = [['/feed', 'Home', 'home'], ['/activities', 'Activities', 'list'], ['/record', 'Record', 'record'], ['/add', 'Upload', 'add'], ['/account', 'Account', 'user']];
const PHONE = [LINKS[0], LINKS[1], LINKS[2], [null, 'Companion', 'chat'], LINKS[4]];
const TITLES = { '/feed': 'Home', '/activities': 'Activities', '/activities/compare': 'Compare', '/record': 'Record', '/add': 'Upload', '/account': 'Account', '/companion/settings': 'Companion settings', '/login': 'Log in', '/signup': 'Create an account', '/design': 'Design notes', '/credits': 'Photo credits' };

export const Logo = ({ className = '' }) => (
  <Link to="/" className={`flex items-center gap-2.5 text-xl wide ${className}`} aria-label="Kadam home"><img src={logoUrl} alt="" className="size-9 object-contain" />Kadam</Link>
);
export const Avatar = ({ name, className = 'size-10' }) => (
  <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-full bg-leaf text-sm font-bold text-monsoon ${className}`}>{name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}</span>
);

function PublicHeader({ overPhoto }) {
  return (
    <header className={overPhoto ? 'absolute inset-x-0 top-0 z-30 text-white' : 'sticky top-0 z-30 border-b border-line bg-white'}>
      <div className="mx-auto flex h-18 max-w-7xl items-center gap-2 px-5">
        <Logo />
        <nav aria-label="Main" className="ml-auto flex items-center gap-1 sm:gap-3">
          <Link to="/login" className="rounded-md px-3 py-2.5 font-semibold underline-offset-4 hover:underline">Log in</Link>
          <Link to="/signup" className={overPhoto ? 'btn-sun' : 'btn-primary'}>Sign up</Link>
        </nav>
      </div>
    </header>
  );
}

function SideBar({ user, signOut }) {
  const item = ({ isActive }) => `flex items-center gap-3 rounded-md px-3 py-2.5 font-semibold ${isActive ? 'bg-leaf' : 'hover:bg-mist'}`;
  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-white p-4 lg:flex">
      <Logo className="mb-6 px-2" />
      <nav aria-label="Main" className="space-y-1">
        {LINKS.map(([to, label, icon]) => <NavLink key={to} to={to} className={item}><Icon name={icon} />{label}</NavLink>)}
        <button className={`${item({})} w-full`} onClick={() => openCompanion()}><Icon name="chat" />Companion</button>
      </nav>
      <div className="mt-auto border-t border-line pt-4">
        <div className="flex items-center gap-3 px-2"><Avatar name={user.displayName} /><span className="min-w-0 truncate font-semibold">{user.displayName}</span></div>
        <button className="mt-2 w-full rounded-md px-2 py-2 text-left text-granite hover:bg-mist" onClick={signOut}>Log out</button>
      </div>
    </aside>
  );
}

function TabBar() {
  const look = 'flex flex-1 flex-col items-center gap-0.5 py-2 text-xs font-semibold';
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
      {PHONE.map(([to, label, icon]) => to
        ? <NavLink key={label} to={to} className={({ isActive }) => `${look} ${isActive ? 'text-fern' : 'text-granite'}`}><Icon name={icon} className={icon === 'record' ? 'size-7 text-laterite' : 'size-6'} />{label}</NavLink>
        : <button key={label} className={`${look} text-granite`} onClick={() => openCompanion()}><Icon name={icon} />{label}</button>)}
    </nav>
  );
}

/** Two layouts, used everywhere: a plain header for visitors, and the app frame after login. */
export function Shell({ children }) {
  const { status, user, signOut } = useAuth();
  const { pathname } = useLocation();
  const main = useRef(null);
  const first = useRef(true);
  const landing = pathname === '/';
  const inApp = status === 'in' && !landing;

  useEffect(() => {
    document.title = landing ? 'Kadam: every kilometre leaves a mark' : `${TITLES[pathname] ?? 'Activity'} | Kadam`;
    if (first.current) { first.current = false; return; }
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [pathname, landing]);

  return (
    <div className={inApp ? 'flex min-h-dvh' : 'relative flex min-h-dvh flex-col'}>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-white focus:p-3">Skip to content</a>
      {inApp ? <SideBar user={user} signOut={signOut} /> : status !== 'in' && <PublicHeader overPhoto={landing} />}
      {landing && status === 'in' && <div className="absolute left-5 top-4 z-30 text-white"><Logo /></div>}
      <main id="main" ref={main} tabIndex={-1} className={`min-w-0 flex-1 outline-none ${inApp ? 'pb-24 lg:pb-8' : ''}`}>{children}</main>
      {!inApp && (
        <footer className="relative bg-night text-white">
          <div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-x-8 gap-y-3 px-5 py-8 text-sm">
            <p>Kadam means “step” in Hindi.</p>
            <nav aria-label="Footer" className="flex gap-6 underline underline-offset-4"><Link to="/design">Design notes</Link><Link to="/credits">Photo credits</Link></nav>
          </div>
        </footer>
      )}
      {inApp && <><TabBar /><Companion /></>}
    </div>
  );
}
