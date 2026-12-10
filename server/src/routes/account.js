import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { activityView } from '../lib/activities.js';
import { ApiError, notFound, parse } from '../lib/errors.js';
import { RateLimiter } from '../lib/limits.js';
import { clearRefresh } from '../lib/tokens.js';
import * as M from '../models/index.js';
import { publicUser } from './auth.js';

export const account = Router();
const me = async (req) => (await M.User.findById(req.userId)) ?? (() => { throw notFound('Your account'); })();

account.get('/', async (req, res) => res.json(publicUser(await me(req))));

account.patch('/', async (req, res) => {
  const body = parse(z.object({
    displayName: z.string().trim().min(2, 'Enter the name other athletes will see.').max(60),
    homeArea: z.string().trim().max(60),
    bio: z.string().trim().max(200),
    weeklyGoalMinutes: z.number().int().min(10, 'Choose at least 10 minutes.').max(3000),
  }).partial(), req.body);
  const user = await me(req);
  user.set(body);
  await user.save();
  res.json(publicUser(user));
});

/** Minutes for each of the last 7 days, in the athlete's own time zone. */
account.get('/week', async (req, res) => {
  const offset = Math.max(-900, Math.min(900, Number(req.get('x-tz-offset')) || 0)) * 60_000;
  const local = (d) => new Date(d.getTime() - offset).toISOString().slice(0, 10);
  const user = await me(req);
  const rows = await M.Activity.find({ userId: req.userId, deletedAt: null, startedAt: { $gte: new Date(Date.now() - 8 * 86400_000) } }).lean();
  const days = Array.from({ length: 7 }, (_, i) => ({ date: local(new Date(Date.now() - (6 - i) * 86400_000)), minutes: 0 }));
  let distanceM = 0;
  let activities = 0;
  for (const a of rows) {
    const day = days.find((d) => d.date === local(a.startedAt));
    if (!day) continue;
    day.minutes += Math.round(a.movingTimeS / 60);
    distanceM += a.distanceM;
    activities += 1;
  }
  res.json({ days, minutes: days.reduce((n, d) => n + d.minutes, 0), goal: user.weeklyGoalMinutes, distanceM, activities });
});

/** Everything Kadam holds about the athlete, as one file. */
account.get('/export', async (req, res) => {
  const own = { userId: req.userId };
  const [user, activities, comments, views, reminders, messages, profile] = await Promise.all([
    me(req), M.Activity.find({ ...own, deletedAt: null }).lean(), M.Comment.find(own).lean(), M.SavedView.find(own).lean(),
    M.Reminder.find(own).lean(), M.CompanionMessage.find(own).lean(), M.CompanionProfile.findOne(own).lean(),
  ]);
  res.set('Content-Disposition', 'attachment; filename="kadam-data.json"');
  res.json({ exportedAt: new Date(), account: publicUser(user), activities: activities.map((a) => activityView(a)), comments, savedViews: views, reminders, companion: { profile, messages } });
});

const deleteLimit = new RateLimiter(5, 15 * 60_000);

account.delete('/', async (req, res) => {
  const wait = deleteLimit.take(req.userId);
  if (wait) throw new ApiError(429, 'RATE_LIMITED', 'Too many attempts. Try again later.', { retryAfter: wait });
  const { password } = parse(z.object({ password: z.string().min(1, 'Enter your password.').max(72) }), req.body);
  const user = await me(req);
  if (user.email === 'demo@kadam.app') throw new ApiError(403, 'DEMO_ACCOUNT', 'The demo account cannot be deleted.');
  if (!(await bcrypt.compare(password, user.passwordHash))) throw new ApiError(403, 'INVALID_CREDENTIALS', 'That password is incorrect.');

  const own = { userId: user._id };
  const activityIds = (await M.Activity.find(own).select('_id').lean()).map((a) => a._id);
  const given = await M.Kudos.find(own).lean();
  const written = await M.Comment.find(own).lean();
  if (given.length) await M.Activity.updateMany({ _id: { $in: given.map((k) => k.activityId) } }, { $inc: { kudosCount: -1 } });
  for (const c of written) await M.Activity.updateOne({ _id: c.activityId }, { $inc: { commentCount: -1 } });
  for (const model of [M.Stream, M.Kudos, M.Comment, M.Photo]) await model.deleteMany({ activityId: { $in: activityIds } });
  for (const model of [M.Activity, M.Kudos, M.Comment, M.SavedView, M.FeedPreference, M.RefreshToken, M.Upload, M.CompanionProfile, M.CompanionMessage, M.Reminder, M.HiddenAthlete]) await model.deleteMany(own);
  await M.Follow.deleteMany({ $or: [{ followerId: user._id }, { followeeId: user._id }] });
  await M.HiddenAthlete.deleteMany({ hiddenUserId: user._id });
  await user.deleteOne();
  clearRefresh(res);
  res.status(204).end();
});
