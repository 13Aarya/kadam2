import { Activity, CompanionProfile, Follow, HiddenAthlete, Meal, SPORTS, User } from '../models/index.js';
import { escapeRegex } from '../lib/activities.js';

const DAY = 86400_000;

export async function profileOf(userId) {
  return (await CompanionProfile.findOne({ userId })) ?? new CompanionProfile({ userId });
}

const localDay = (date, timeZone) => new Intl.DateTimeFormat('en-CA', { timeZone, dateStyle: 'short' }).format(date);

/** Tool 1: recent training, worked out from the athlete's own activities. */
export async function trainingSummary(userId, timeZone) {
  const now = Date.now();
  const rows = await Activity.find({ userId, deletedAt: null, startedAt: { $gte: new Date(now - 35 * DAY) } }).sort({ startedAt: -1 }).lean();
  const within = (from, to) => rows.filter((a) => now - a.startedAt >= from * DAY && now - a.startedAt < to * DAY);
  const sum = (list, key) => list.reduce((n, a) => n + a[key], 0);
  const last7 = within(0, 7);
  const before = within(7, 35);
  const active = new Set(rows.map((a) => localDay(a.startedAt, timeZone)));
  // A streak may end today or yesterday, so an early-morning question still counts last night's run.
  let streak = 0;
  let day = active.has(localDay(new Date(now), timeZone)) ? 0 : 1;
  while (active.has(localDay(new Date(now - day * DAY), timeZone))) { streak += 1; day += 1; }
  const weekMinutes = Math.round(sum(last7, 'movingTimeS') / 60);
  const usualMinutes = Math.round(sum(before, 'movingTimeS') / 60 / 4);
  const last = rows[0];
  return {
    activities: last7.length,
    distanceKm: Math.round(sum(last7, 'distanceM') / 100) / 10,
    climbM: Math.round(sum(last7, 'elevationGainM')),
    weekMinutes,
    usualMinutes,
    streak,
    last: last ? { title: last.title, sport: SPORTS[last.sport].label, daysAgo: Math.floor((now - last.startedAt) / DAY) } : null,
  };
}

const clashes = (meal, words) =>
  words.some((w) => [...meal.ingredients, meal.name].some((i) => new RegExp(`\\b${escapeRegex(w.trim())}`, 'i').test(i)));

/** Tool 2: meals from the checked list that fit diet, allergies and dislikes. */
export async function findMeals(profile, mealTime, skip = []) {
  if (!profile.foodConsent) return [];
  const query = { mealTime };
  if (profile.diet !== 'any') query.diets = profile.diet;
  const meals = (await Meal.find(query).lean())
    .filter((m) => !m.allergens.some((a) => profile.allergies.includes(a)))
    .filter((m) => !clashes(m, [...profile.dislikes, ...profile.allergies].filter((w) => w.trim())))
    .sort((a, b) => b.goals.includes(profile.goal) - a.goals.includes(profile.goal));
  const fresh = meals.filter((m) => !skip.includes(m.name));
  return (fresh.length ? fresh : meals).slice(0, 3).map((m) => ({ id: String(m._id), name: m.name, why: m.why, ingredients: m.ingredients, allergens: m.allergens, mealTime }));
}

/** Tool 3: athletes in the same area who share a sport. Both sides must have opted in. */
export async function findFriends(userId, profile) {
  if (!profile.isDiscoverable || !profile.isAdult || !profile.area) return [];
  const sameArea = { $regex: `^${escapeRegex(profile.area.trim())}$`, $options: 'i' };
  const [others, following, blocks, mine] = await Promise.all([
    CompanionProfile.find({ userId: { $ne: userId }, isDiscoverable: true, isAdult: true, area: sameArea }).lean(),
    Follow.find({ followerId: userId }).lean(),
    HiddenAthlete.find({ $or: [{ userId }, { hiddenUserId: userId, isBlocked: true }] }).lean(),
    Activity.find({ userId, deletedAt: null }).select('sport').lean(),
  ]);
  const skip = new Set([...following.map((f) => String(f.followeeId)), ...blocks.flatMap((b) => [String(b.userId), String(b.hiddenUserId)])]);
  const ids = others.map((p) => p.userId).filter((id) => !skip.has(String(id)));
  const mySports = [...new Set(mine.map((a) => a.sport))];
  const theirs = await Activity.find({ userId: { $in: ids }, sport: { $in: mySports }, visibility: 'everyone', deletedAt: null, startedAt: { $gte: new Date(Date.now() - 60 * DAY) } }).select('userId sport').lean();
  const shared = new Map();
  for (const a of theirs) shared.set(String(a.userId), new Set([...(shared.get(String(a.userId)) ?? []), a.sport]));
  const users = await User.find({ _id: { $in: [...shared.keys()] } }).lean();
  return users
    .map((u) => ({ id: String(u._id), displayName: u.displayName, area: profile.area, sports: [...shared.get(String(u._id))] }))
    .sort((a, b) => b.sports.length - a.sports.length)
    .slice(0, 5);
}
