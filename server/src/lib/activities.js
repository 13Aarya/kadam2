import { Activity, Follow, Kudos, User } from '../models/index.js';
import { notFound } from './errors.js';
import { keyedHash } from './tokens.js';

/** An <img> cannot send a login token, so the address carries a key given only to people who may see the activity. */
export const photoKey = (id) => keyedHash(`photo:${id}`).slice(0, 32);
const photoView = (id) => ({ id: String(id), url: `/api/v1/photos/${id}?k=${photoKey(id)}` });

export const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const paceOf = (distanceM, movingTimeS) => (distanceM > 0 ? Math.round(movingTimeS / (distanceM / 1000)) : 99999);

export function activityView(a, { user, given = false } = {}) {
  return {
    id: String(a._id),
    userId: String(a.userId),
    sport: a.sport,
    title: a.title,
    description: a.description,
    startedAt: a.startedAt,
    endedAt: a.endedAt,
    distanceM: a.distanceM,
    movingTimeS: a.movingTimeS,
    elevationGainM: a.elevationGainM,
    paceSPerKm: a.paceSPerKm === 99999 ? null : a.paceSPerKm,
    avgHeartRate: a.avgHeartRate ?? null,
    isCommute: a.isCommute,
    isIndoor: a.isIndoor,
    visibility: a.visibility,
    route: a.route,
    photos: (a.photos ?? []).map(photoView),
    kudosCount: a.kudosCount,
    commentCount: a.commentCount,
    kudosGiven: given,
    ...(user ? { athlete: { id: String(user._id), displayName: user.displayName, homeArea: user.homeArea } } : {}),
  };
}

/** Adds the athlete and whether the reader gave kudos, using one query for each. */
export async function withContext(activities, readerId) {
  const [users, kudos] = await Promise.all([
    User.find({ _id: { $in: [...new Set(activities.map((a) => String(a.userId)))] } }).lean(),
    Kudos.find({ userId: readerId, activityId: { $in: activities.map((a) => a._id) } }).lean(),
  ]);
  const byId = new Map(users.map((u) => [String(u._id), u]));
  const given = new Set(kudos.map((k) => String(k.activityId)));
  return activities.map((a) => activityView(a, { user: byId.get(String(a.userId)), given: given.has(String(a._id)) }));
}

/** Every read goes through here. A hidden activity answers 404, so its existence is not revealed. */
export async function readable(id, readerId) {
  const a = await Activity.findOne({ _id: id, deletedAt: null });
  if (!a) throw notFound('This activity');
  if (String(a.userId) === String(readerId) || a.visibility === 'everyone') return a;
  if (a.visibility === 'followers' && (await Follow.exists({ followerId: readerId, followeeId: a.userId }))) return a;
  throw notFound('This activity');
}

export async function owned(id, userId) {
  const a = await Activity.findOne({ _id: id, userId, deletedAt: null });
  if (!a) throw notFound('This activity');
  return a;
}
