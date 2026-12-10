const PATHS = {
  home: 'M4 11 12 4l8 7v9h-5.5v-5.5h-5V20H4z',
  list: 'M4 6h16M4 12h16M4 18h10',
  record: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z',
  add: 'M12 15.5V4.5m0 0L7.5 9M12 4.5 16.5 9M5 15v4.5h14V15',
  chat: 'M4 11a8 8 0 1 1 4.2 7L4 20l1.2-4.2A8 8 0 0 1 4 11z',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20c.8-3.6 3.8-5.5 7.5-5.5s6.7 1.9 7.5 5.5',
};
export function Icon({ name, className = 'size-6' }) {
  return <svg viewBox="0 0 24 24" className={className} aria-hidden="true"><path d={PATHS[name]} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />{name === 'record' && <circle cx="12" cy="12" r="4" fill="currentColor" />}</svg>;
}
