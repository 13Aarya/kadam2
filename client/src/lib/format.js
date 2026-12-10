import { SPORTS, sportLabel } from '@shared/sports.js';

export { SPORTS, sportLabel };
export const VISIBILITY = { everyone: 'Everyone', followers: 'Followers', only_me: 'Only me' };

export const km = (m, digits = 1) => `${(m / 1000).toFixed(digits)} km`;
export const metres = (m) => `${Math.round(m).toLocaleString('en-IN')} m`;

export function duration(s) {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.round(s % 60);
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m ${String(sec).padStart(2, '0')}s`;
}
export function pace(s) {
  if (!s) return '–';
  const t = Math.round(s);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} /km`;
}
/** Each sport is read the way its athletes read it: km/h, min/km or min/100 m. Null when only time matters. */
export function effort(a) {
  const kind = SPORTS[a.sport]?.effort;
  if (!a.paceSPerKm || !kind) return null;
  if (kind === 'speed') return `${(3600 / a.paceSPerKm).toFixed(1)} km/h`;
  if (kind === 'pace100') return pace(a.paceSPerKm / 10).replace('/km', '/100 m');
  return pace(a.paceSPerKm);
}
export const effortName = (a) => (SPORTS[a.sport]?.effort === 'speed' ? 'Speed' : 'Pace');

/** The numbers worth showing for an activity. Cricket has no distance, so it shows none. */
export const facts = (a) => [
  ...(a.distanceM ? [['Distance', km(a.distanceM, a.distanceM < 10000 ? 2 : 1)]] : []),
  ['Time', duration(a.movingTimeS)],
  ...(effort(a) ? [[effortName(a), effort(a)]] : []),
  ...(a.elevationGainM ? [['Climb', metres(a.elevationGainM)]] : []),
  ...(a.avgHeartRate ? [['Heart rate', `${a.avgHeartRate} bpm`]] : []),
];

export const date = (d, withYear = true) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(withYear && { year: 'numeric' }) });
export const dateTime = (d) => new Date(d).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
export function ago(d) {
  const hours = (Date.now() - new Date(d)) / 3600_000;
  if (hours < 1) return 'Less than an hour ago';
  if (hours < 24) return `${Math.floor(hours)} h ago`;
  return dateTime(d);
}
