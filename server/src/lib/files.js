import { XMLParser, XMLValidator } from 'fast-xml-parser';

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@', removeNSPrefix: true });
const list = (v) => (v === undefined || v === null || v === '' ? [] : Array.isArray(v) ? v : [v]);
const number = (v) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v));

const rad = (d) => (d * Math.PI) / 180;
export function metresBetween([aLat, aLng], [bLat, bLng]) {
  const h = Math.sin(rad(bLat - aLat) / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(rad(bLng - aLng) / 2) ** 2;
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

const thin = (xs, max) => (xs.length <= max ? xs : Array.from({ length: max }, (_, i) => xs[Math.round((i * (xs.length - 1)) / (max - 1))]));

const SPORT_WORDS = [['trail', 'trail_run'], ['run', 'run'], ['rid', 'ride'], ['bik', 'ride'], ['cycl', 'ride'], ['hik', 'hike'], ['walk', 'walk'], ['swim', 'swim']];
const guessSport = (text) => SPORT_WORDS.find(([w]) => String(text ?? '').toLowerCase().includes(w))?.[1];

function readGpx(root) {
  const tracks = list(root.gpx?.trk);
  // A new segment means the recording was paused, so the jump between segments is not counted.
  const points = tracks.flatMap((t) => list(t.trkseg)).flatMap((s) => list(s.trkpt).map((p, i) => ({ ...p, gap: i === 0 }))).map((p) => ({
    gap: p.gap,
    at: Date.parse(p.time),
    pos: [number(p['@lat']), number(p['@lon'])],
    alt: number(p.ele),
    hr: number(p.extensions?.TrackPointExtension?.hr),
  }));
  return { name: tracks[0]?.name, sport: guessSport(tracks[0]?.type), points };
}

function readTcx(root) {
  const activity = list(root.TrainingCenterDatabase?.Activities?.Activity)[0];
  const points = list(activity?.Lap).flatMap((l) => list(l.Track)).flatMap((t) => list(t.Trackpoint)).filter((p) => p.Position).map((p) => ({
    at: Date.parse(p.Time),
    pos: [number(p.Position.LatitudeDegrees), number(p.Position.LongitudeDegrees)],
    alt: number(p.AltitudeMeters),
    hr: number(p.HeartRateBpm?.Value),
  }));
  return { name: activity?.Notes, sport: guessSport(activity?.['@Sport']), points };
}

/** Turns a GPX or TCX file into an activity and its streams. Throws a message meant for the athlete. */
export function parseTrack(text, type) {
  if (XMLValidator.validate(text) !== true) throw new Error('The file is damaged or is not a real ' + type.toUpperCase() + ' file.');
  const { name, sport, points: raw } = (type === 'gpx' ? readGpx : readTcx)(parser.parse(text));
  const points = raw
    .filter((p) => Number.isFinite(p.at) && p.pos.every((n) => n !== null) && Math.abs(p.pos[0]) <= 90 && Math.abs(p.pos[1]) <= 180)
    .sort((a, b) => a.at - b.at);
  if (points.length < 2) throw new Error('The file has no timed GPS points, so there is nothing to show.');

  let distance = 0;
  let moving = 0;
  let gain = 0;
  let reference = points[0].alt ?? 0;
  const rows = points.map((p, i) => {
    if (i) {
      const prev = points[i - 1];
      const metres = p.gap ? 0 : metresBetween(prev.pos, p.pos);
      const seconds = p.gap ? 0 : (p.at - prev.at) / 1000;
      distance += metres;
      if (seconds > 0 && seconds < 300 && metres / seconds > 0.3) moving += seconds;
      // Climbing counts only after 3 m, which ignores GPS noise.
      if (p.alt !== null && Math.abs(p.alt - reference) >= 3) {
        if (p.alt > reference) gain += p.alt - reference;
        reference = p.alt;
      }
    }
    return { t: (p.at - points[0].at) / 1000, d: distance, alt: p.alt ?? reference, hr: p.hr, pos: p.pos };
  });
  const elapsed = rows.at(-1).t;
  const movingTimeS = Math.round(moving || elapsed);
  if (!movingTimeS) throw new Error('Every point in the file has the same time, so no duration can be worked out.');
  const pulses = rows.map((r) => r.hr).filter(Boolean);
  const kept = thin(rows, 400);
  const kmh = distance / 1000 / (movingTimeS / 3600);
  return {
    activity: {
      title: String(name ?? '').trim().slice(0, 120) || 'Uploaded activity',
      sport: sport ?? (kmh > 15 ? 'ride' : kmh > 7 ? 'run' : 'walk'),
      startedAt: new Date(points[0].at),
      endedAt: new Date(points.at(-1).at),
      distanceM: Math.round(distance),
      movingTimeS,
      elevationGainM: Math.round(gain),
      avgHeartRate: pulses.length ? Math.round(pulses.reduce((a, b) => a + b, 0) / pulses.length) : undefined,
      route: thin(rows.map((r) => r.pos), 80),
    },
    stream: {
      timeS: kept.map((r) => r.t),
      distanceM: kept.map((r) => Math.round(r.d)),
      altitudeM: kept.map((r) => r.alt),
      heartRate: pulses.length === rows.length ? kept.map((r) => r.hr) : [],
      latlng: kept.map((r) => r.pos),
    },
  };
}
