import { Router } from 'express';
import { ApiError, notFound } from '../lib/errors.js';
import { Activity, Follow, HiddenAthlete, User } from '../models/index.js';

export const users = Router();

/** Athletes with public activities whom the reader does not follow yet. */
users.get('/suggested', async (req, res) => {
  const [following, blocks, recent] = await Promise.all([
    Follow.find({ followerId: req.userId }).lean(),
    HiddenAthlete.find({ $or: [{ userId: req.userId }, { hiddenUserId: req.userId, isBlocked: true }] }).lean(),
    Activity.find({ visibility: 'everyone', deletedAt: null }).sort({ startedAt: -1 }).limit(300).select('userId sport').lean(),
  ]);
  const skip = new Set([req.userId, ...following.map((f) => String(f.followeeId)), ...blocks.flatMap((b) => [String(b.userId), String(b.hiddenUserId)])]);
  const sports = new Map();
  for (const a of recent) {
    const id = String(a.userId);
    if (!skip.has(id)) sports.set(id, new Set([...(sports.get(id) ?? []), a.sport]));
  }
  const found = await User.find({ _id: { $in: [...sports.keys()].slice(0, 6) } }).lean();
  res.json({ items: found.map((u) => ({ id: String(u._id), displayName: u.displayName, homeArea: u.homeArea, sports: [...sports.get(String(u._id))] })) });
});

users.put('/:id/follow', async (req, res) => {
  if (req.params.id === req.userId) throw new ApiError(400, 'INVALID_INPUT', 'You cannot follow yourself.');
  if (!(await User.exists({ _id: req.params.id }))) throw notFound('This athlete');
  if (await HiddenAthlete.exists({ userId: req.params.id, hiddenUserId: req.userId, isBlocked: true })) throw notFound('This athlete');
  try {
    await Follow.create({ followerId: req.userId, followeeId: req.params.id });
  } catch (err) {
    if (err.code !== 11000) throw err;
  }
  res.status(204).end();
});

users.delete('/:id/follow', async (req, res) => {
  await Follow.deleteOne({ followerId: req.userId, followeeId: req.params.id });
  res.status(204).end();
});
