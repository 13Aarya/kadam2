import { sportLabel } from '../lib/format.js';

/** The shape of a route, drawn from its coordinates. No map service is needed. */
export function RouteTrace({ activity, className = '', stroke = 3.5, overlay = false }) {
  const { route } = activity;
  if (!route || route.length < 2) {
    return (
      <div className={`grid place-items-center bg-leaf text-sm font-medium text-granite ${className}`}>
        {activity.isIndoor ? sportLabel(activity.sport) : 'No route'}
      </div>
    );
  }
  const squash = Math.cos((route[0][0] * Math.PI) / 180);
  const xs = route.map((p) => p[1] * squash);
  const ys = route.map((p) => -p[0]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const size = Math.max(x1 - x0, y1 - y0) || 1;
  const pts = xs.map((x, i) => [((x - (x0 + x1) / 2) / size) * 84 + 50, ((ys[i] - (y0 + y1) / 2) / size) * 84 + 50]);
  return (
    <svg viewBox="0 0 100 100" className={`${overlay ? '' : 'bg-leaf'} ${className}`} role="img" aria-label={`Route of ${activity.title}`}>
      <polyline points={pts.map((p) => p.map((n) => n.toFixed(1)).join()).join(' ')} fill="none" stroke={overlay ? '#ffb703' : '#17705a'} strokeWidth={overlay ? 2.2 : stroke} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={pts[0][0]} cy={pts[0][1]} r="3.6" fill={overlay ? '#fff' : '#ffb703'} stroke="#0f3d33" strokeWidth="1.5" />
    </svg>
  );
}
