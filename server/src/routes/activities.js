import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { activityView, escapeRegex, owned, paceOf, readable, withContext } from '../lib/activities.js';
import { ApiError, notFound, parse } from '../lib/errors.js';
import { Activity, Comment, Kudos, SPORT_CODES, Stream, User, VISIBILITY } from '../models/index.js';

export const activities = Router();

const bool = z.enum(['true', 'false']).transform((v) => v === 'true').optional();
const num = z.coerce.number().min(0).optional();
const day = z.iso.date('Dates look like 2026-06-01.').optional();
const SORTS = { date: 'startedAt', distance: 'distanceM', elevation: 'elevationGainM', pace: 'paceSPerKm' };

const listSchema = z.object({
  q: z.string().trim().max(100).optional(),
  sport: z.union([z.string(), z.array(z.string())]).transform((v) => [v].flat()).pipe(z.array(z.enum(SPORT_CODES))).optional(),
  from: day,
  to: day,
  minDistance: num,
  maxDistance: num,
  minElevation: num,
  maxElevation: num,
  commute: bool,
  indoor: bool,
  sort: z.string().regex(/^-?(date|distance|elevation|pace)$/, 'Sort by date, distance, elevation or pace.').default('-date'),
  cursor: z.string().max(300).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

function range(min, max) {
  const r = {};
  if (min !== undefined) r.$gte = min;
  if (max !== undefined) r.$lte = max;
  return Object.keys(r).length ? r : undefined;
}

/** Calendar days are read in the athlete's time zone, sent by the browser as minutes from UTC. */
function buildFilter(query, userId, offsetMinutes) {
  const filter = { userId: new mongoose.Types.ObjectId(String(userId)), deletedAt: null };
  if (query.q) {
    const text = { $regex: escapeRegex(query.q), $options: 'i' };
    filter.$or = [{ title: text }, { description: text }];
  }
  if (query.sport?.length) filter.sport = { $in: query.sport };
  const midnight = (d, plusDays = 0) => new Date(Date.parse(`${d}T00:00:00Z`) + offsetMinutes * 60_000 + plusDays * 86400_000);
  if (query.from || query.to) {
    filter.startedAt = { ...(query.from && { $gte: midnight(query.from) }), ...(query.to && { $lt: midnight(query.to, 1) }) };
  }
  const distance = range(query.minDistance, query.maxDistance);
  if (distance) filter.distanceM = distance;
  const elevation = range(query.minElevation, query.maxElevation);
  if (elevation) filter.elevationGainM = elevation;
  if (query.commute !== undefined) filter.isCommute = query.commute;
  if (query.indoor !== undefined) filter.isIndoor = query.indoor;
  return filter;
}

const encodeCursor = (value, id) => Buffer.from(JSON.stringify([value, String(id)])).toString('base64url');
function decodeCursor(cursor) {
  try {
    const [value, id] = JSON.parse(Buffer.from(cursor, 'base64url').toString());
    if (!['string', 'number'].includes(typeof value) || !mongoose.isValidObjectId(id)) throw new Error();
    return [value, new mongoose.Types.ObjectId(id)];
  } catch {
    throw new ApiError(400, 'INVALID_INPUT', 'The page cursor is not valid.', { field: 'cursor' });
  }
}

activities.get('/', async (req, res) => {
  const query = parse(listSchema, req.query);
  const offset = Math.max(-900, Math.min(900, Number(req.get('x-tz-offset')) || 0));
  const filter = buildFilter(query, req.userId, offset);
  const descending = query.sort.startsWith('-');
  const field = SORTS[query.sort.replace('-', '')];
  const direction = descending ? -1 : 1;

  let page = filter;
  if (query.cursor) {
    const [raw, id] = decodeCursor(query.cursor);
    const value = field === 'startedAt' ? new Date(raw) : raw;
    const op = descending ? '$lt' : '$gt';
    page = { $and: [filter, { $or: [{ [field]: { [op]: value } }, { [field]: value, _id: { [op]: id } }] }] };
  }
  const [rows, totals] = await Promise.all([
    Activity.find(page).sort({ [field]: direction, _id: direction }).limit(query.limit + 1).lean(),
    query.cursor
      ? []
      : Activity.aggregate([
          { $match: filter },
          { $group: { _id: null, count: { $sum: 1 }, distanceM: { $sum: '$distanceM' }, movingTimeS: { $sum: '$movingTimeS' }, elevationGainM: { $sum: '$elevationGainM' } } },
        ]),
  ]);
  const items = rows.slice(0, query.limit);
  const last = items.at(-1);
  const { _id, ...sum } = totals[0] ?? { count: 0, distanceM: 0, movingTimeS: 0, elevationGainM: 0 };
  res.json({
    items: items.map((a) => activityView(a)),
    nextCursor: rows.length > query.limit ? encodeCursor(last[field], last._id) : null,
    ...(query.cursor ? {} : { totals: sum }),
  });
});

activities.get('/facets', async (req, res) => {
  const rows = await Activity.find({ userId: req.userId, deletedAt: null }).select('sport distanceM elevationGainM').lean();
  const sports = {};
  let maxDistanceM = 0;
  let maxElevationM = 0;
  for (const a of rows) {
    sports[a.sport] = (sports[a.sport] ?? 0) + 1;
    maxDistanceM = Math.max(maxDistanceM, a.distanceM);
    maxElevationM = Math.max(maxElevationM, a.elevationGainM);
  }
  res.json({ sports, maxDistanceM, maxElevationM, total: rows.length });
});

/** Linear interpolation of a stream at distance d. */
function sampleAt(xs, ys, d) {
  if (!ys?.length) return null;
  let i = xs.findIndex((x) => x >= d);
  if (i === -1) i = xs.length - 1;
  if (i === 0) return ys[0];
  const span = xs[i] - xs[i - 1] || 1;
  const t = Math.min(1, Math.max(0, (d - xs[i - 1]) / span));
  return ys[i - 1] + (ys[i] - ys[i - 1]) * t;
}

activities.get('/compare', async (req, res) => {
  const ids = [...new Set(String(req.query.ids ?? '').split(',').filter(Boolean))];
  if (ids.length < 2 || ids.length > 4) throw new ApiError(400, 'INVALID_INPUT', 'Choose two to four activities to compare.', { field: 'ids' });
  const list = await Promise.all(ids.map((id) => readable(id, req.userId)));
  const streams = await Stream.find({ activityId: { $in: ids } }).lean();
  const longest = Math.max(...list.map((a) => a.distanceM));
  const step = longest / 120 || 1;
  const grid = Array.from({ length: 121 }, (_, i) => Math.round(i * step));
  const items = list.map((a) => {
    const s = streams.find((x) => String(x.activityId) === String(a._id));
    const within = (fn) => grid.map((d) => (s && d <= a.distanceM + 1 ? fn(d) : null));
    // Pace is averaged over 400 m either side, or 2% of the activity if that is longer.
    const half = Math.max(400, a.distanceM * 0.02);
    return {
      ...activityView(a),
      series: {
        altitude: within((d) => sampleAt(s.distanceM, s.altitudeM, d)),
        heartRate: within((d) => sampleAt(s.distanceM, s.heartRate, d)),
        pace: within((d) => {
          const from = Math.max(0, d - half);
          const to = Math.min(a.distanceM, d + half);
          const time = sampleAt(s.distanceM, s.timeS, to) - sampleAt(s.distanceM, s.timeS, from);
          return to > from ? time / ((to - from) / 1000) : null;
        }),
      },
    };
  });
  res.json({ grid, items });
});

const manualSchema = z.object({
  title: z.string().trim().min(1, 'Give the activity a title.').max(120),
  description: z.string().max(2000).default(''),
  sport: z.enum(SPORT_CODES),
  startedAt: z.coerce.date().max(new Date(Date.now() + 86400_000 * 36500)),
  distanceM: z.coerce.number().min(0).max(2_000_000).default(0),
  movingTimeS: z.coerce.number().int().min(1, 'Enter how long it took.').max(604800),
  elevationGainM: z.coerce.number().min(0).max(30000).default(0),
  isCommute: z.boolean().default(false),
  isIndoor: z.boolean().default(false),
  visibility: z.enum(VISIBILITY).default('followers'),
});

activities.post('/', async (req, res) => {
  const body = parse(manualSchema, req.body);
  if (body.startedAt > new Date()) throw new ApiError(400, 'INVALID_INPUT', 'The start time is in the future.', { field: 'startedAt' });
  const created = await Activity.create({
    ...body,
    userId: req.userId,
    endedAt: new Date(body.startedAt.getTime() + body.movingTimeS * 1000),
    paceSPerKm: paceOf(body.distanceM, body.movingTimeS),
  });
  res.status(201).json(activityView(created));
});

activities.get('/:id', async (req, res) => {
  const a = await readable(req.params.id, req.userId);
  const [stream, [view]] = await Promise.all([Stream.findOne({ activityId: a._id }).lean(), withContext([a], req.userId)]);
  res.json({
    ...view,
    stream: stream && { timeS: stream.timeS, distanceM: stream.distanceM, altitudeM: stream.altitudeM, heartRate: stream.heartRate, latlng: stream.latlng },
  });
});

activities.patch('/:id', async (req, res) => {
  const body = parse(manualSchema.pick({ title: true, description: true, sport: true, isCommute: true, isIndoor: true, visibility: true }).partial(), req.body);
  // Zod fills defaults even for missing keys, so keep only what was sent.
  const changes = Object.fromEntries(Object.entries(body).filter(([key]) => key in (req.body ?? {})));
  const a = await owned(req.params.id, req.userId);
  a.set(changes);
  await a.save();
  res.json(activityView(a));
});

activities.delete('/:id', async (req, res) => {
  const a = await owned(req.params.id, req.userId);
  a.deletedAt = new Date();
  await a.save();
  res.status(204).end();
});

activities.put('/:id/kudos', async (req, res) => {
  const a = await readable(req.params.id, req.userId);
  if (String(a.userId) === req.userId) throw new ApiError(400, 'OWN_ACTIVITY', 'You cannot give kudos to your own activity.');
  try {
    await Kudos.create({ activityId: a._id, userId: req.userId });
    await Activity.updateOne({ _id: a._id }, { $inc: { kudosCount: 1 } });
  } catch (err) {
    if (err.code !== 11000) throw err; // already given
  }
  res.status(204).end();
});

activities.delete('/:id/kudos', async (req, res) => {
  const a = await readable(req.params.id, req.userId);
  const { deletedCount } = await Kudos.deleteOne({ activityId: a._id, userId: req.userId });
  if (deletedCount) await Activity.updateOne({ _id: a._id }, { $inc: { kudosCount: -1 } });
  res.status(204).end();
});

activities.get('/:id/comments', async (req, res) => {
  const a = await readable(req.params.id, req.userId);
  const rows = await Comment.find({ activityId: a._id }).sort({ createdAt: 1 }).limit(200).lean();
  const users = await User.find({ _id: { $in: rows.map((r) => r.userId) } }).lean();
  const names = new Map(users.map((u) => [String(u._id), u.displayName]));
  res.json({ items: rows.map((r) => ({ id: String(r._id), body: r.body, createdAt: r.createdAt, athlete: { id: String(r.userId), displayName: names.get(String(r.userId)) ?? 'Former athlete' } })) });
});

activities.post('/:id/comments', async (req, res) => {
  const a = await readable(req.params.id, req.userId);
  const { body } = parse(z.object({ body: z.string().trim().min(1, 'Write something first.').max(2000) }), req.body);
  const comment = await Comment.create({ activityId: a._id, userId: req.userId, body });
  await Activity.updateOne({ _id: a._id }, { $inc: { commentCount: 1 } });
  const user = await User.findById(req.userId).lean();
  if (!user) throw notFound('Your account');
  res.status(201).json({ id: String(comment._id), body, createdAt: comment.createdAt, athlete: { id: req.userId, displayName: user.displayName } });
});
