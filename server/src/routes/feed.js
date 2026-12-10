import { Router } from 'express';
import { z } from 'zod';
import { withContext } from '../lib/activities.js';
import { ApiError, parse } from '../lib/errors.js';
import { Activity, FeedPreference, Follow, Kudos, SPORT_CODES } from '../models/index.js';

export const feed = Router();

const prefsSchema = z.object({
  sort: z.enum(['latest', 'personalised']),
  hiddenSports: z.array(z.enum(SPORT_CODES)).max(SPORT_CODES.length),
  hideCommutes: z.boolean(),
  hideIndoor: z.boolean(),
});
const view = (p) => ({ sort: p?.sort ?? 'latest', hiddenSports: p?.hiddenSports ?? [], hideCommutes: p?.hideCommutes ?? false, hideIndoor: p?.hideIndoor ?? false });

feed.get('/preferences', async (req, res) => res.json(view(await FeedPreference.findOne({ userId: req.userId }).lean())));

feed.put('/preferences', async (req, res) => {
  const body = parse(prefsSchema, req.body);
  const saved = await FeedPreference.findOneAndUpdate({ userId: req.userId }, { $set: body }, { upsert: true, returnDocument: 'after' });
  res.json(view(saved));
});

/** Sports that followed athletes really do, so the controls stay short. */
feed.get('/sports', async (req, res) => {
  const following = await Follow.find({ followerId: req.userId }).lean();
  const rows = await Activity.find({ userId: { $in: following.map((f) => f.followeeId) }, deletedAt: null, visibility: { $ne: 'only_me' } }).select('sport').sort({ startedAt: -1 }).limit(500).lean();
  const counts = {};
  for (const a of rows) counts[a.sport] = (counts[a.sport] ?? 0) + 1;
  res.json({ items: Object.keys(counts).sort((a, b) => counts[b] - counts[a]) });
});

const flag = z.enum(['true', 'false']).transform((v) => v === 'true').optional();
const querySchema = z.object({
  sort: z.enum(['latest', 'personalised']).optional(),
  hiddenSports: z.string().transform((v) => v.split(',').filter(Boolean)).pipe(z.array(z.enum(SPORT_CODES))).optional(),
  hideCommutes: flag,
  hideIndoor: flag,
  offset: z.coerce.number().int().min(0).max(500).default(0),
  before: z.iso.datetime().optional(),
});
const PAGE = 10;

/** Saved preferences apply unless the same setting is sent with the request. */
feed.get('/', async (req, res) => {
  const { offset, before, ...sent } = parse(querySchema, req.query);
  const saved = view(await FeedPreference.findOne({ userId: req.userId }).lean());
  const prefs = { ...saved, ...Object.fromEntries(Object.entries(sent).filter(([, v]) => v !== undefined)) };

  const following = await Follow.find({ followerId: req.userId }).lean();
  // "before" pins the list to the first page's moment, so new activities cannot shift later pages.
  const asOf = before ? new Date(before) : new Date();
  if (Number.isNaN(asOf.getTime())) throw new ApiError(400, 'INVALID_INPUT', 'The page position is not valid.');
  const filter = { userId: { $in: following.map((f) => f.followeeId) }, deletedAt: null, visibility: { $ne: 'only_me' }, endedAt: { $lte: asOf } };
  if (prefs.hiddenSports.length) filter.sport = { $nin: prefs.hiddenSports };
  if (prefs.hideCommutes) filter.isCommute = false;
  if (prefs.hideIndoor) filter.isIndoor = false;

  let rows;
  if (prefs.sort === 'latest') {
    rows = await Activity.find(filter).sort({ endedAt: -1, _id: -1 }).skip(offset).limit(PAGE + 1).lean();
  } else {
    const [recent, given] = await Promise.all([
      Activity.find(filter).sort({ endedAt: -1 }).limit(150).lean(),
      Kudos.find({ userId: req.userId }).sort({ createdAt: -1 }).limit(60).lean(),
    ]);
    const liked = await Activity.find({ _id: { $in: given.map((k) => k.activityId) } }).select('sport userId').lean();
    const count = (key) => liked.reduce((m, a) => m.set(String(a[key]), (m.get(String(a[key])) ?? 0) + 1), new Map());
    const sports = count('sport');
    const people = count('userId');
    const total = liked.length || 1;
    // Favourite athletes and sports raise an activity; each day of age lowers it.
    const score = (a) =>
      (3 * (people.get(String(a.userId)) ?? 0)) / total + (2 * (sports.get(a.sport) ?? 0)) / total - (asOf - a.endedAt) / 86400_000 / 5;
    rows = recent.sort((a, b) => score(b) - score(a)).slice(offset, offset + PAGE + 1);
  }
  const items = await withContext(rows.slice(0, PAGE), req.userId);
  res.json({ items, following: following.length, next: rows.length > PAGE ? { offset: offset + PAGE, before: asOf.toISOString() } : null });
});
