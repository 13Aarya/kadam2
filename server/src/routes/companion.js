import { Router } from 'express';
import { z } from 'zod';
import { answer, reword } from '../companion/reply.js';
import { findFriends, findMeals, profileOf } from '../companion/tools.js';
import { ApiError, notFound, parse } from '../lib/errors.js';
import { RateLimiter } from '../lib/limits.js';
import { CompanionMessage, CompanionProfile, HiddenAthlete, Reminder } from '../models/index.js';

export const companion = Router();

const ALLERGENS = ['milk', 'nuts', 'peanuts', 'gluten', 'soy', 'egg', 'fish', 'sesame'];
const profileSchema = z.object({
  goal: z.enum(['stay_active', 'endurance', 'speed', 'strength']),
  diet: z.enum(['any', 'vegetarian', 'vegan', 'jain', 'eggetarian']),
  allergies: z.array(z.enum(ALLERGENS)).max(8),
  dislikes: z.array(z.string().trim().min(2).max(30)).max(12),
  area: z.string().trim().max(60),
  healthConsent: z.boolean(),
  foodConsent: z.boolean(),
  isAdult: z.boolean(),
  isDiscoverable: z.boolean(),
});
const FIELDS = Object.keys(profileSchema.shape);
const profileView = (p) => Object.fromEntries(FIELDS.map((k) => [k, p[k]]));

companion.get('/profile', async (req, res) => res.json(profileView(await profileOf(req.userId))));

companion.put('/profile', async (req, res) => {
  const body = parse(profileSchema, req.body);
  if (body.isDiscoverable && !body.isAdult) throw new ApiError(400, 'INVALID_INPUT', 'Confirm you are 18 or older to appear to other athletes.', { field: 'isAdult' });
  if (body.isDiscoverable && !body.area) throw new ApiError(400, 'INVALID_INPUT', 'Choose an area to appear to other athletes.', { field: 'area' });
  const saved = await CompanionProfile.findOneAndUpdate({ userId: req.userId }, { $set: body }, { upsert: true, returnDocument: 'after' });
  res.json(profileView(saved));
});

const zone = z.string().max(60).refine((tz) => {
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; }
}, 'That time zone is not known.');

const messageLimit = new RateLimiter(30, 3600_000);

/** Answers as server-sent events: several "text" events, then one "done" event with any cards. */
companion.post('/messages', async (req, res) => {
  const body = parse(z.object({ message: z.string().trim().min(1, 'Write a message first.').max(600), timeZone: zone.default('Asia/Kolkata') }), req.body);
  const wait = messageLimit.take(req.userId);
  if (wait) throw new ApiError(429, 'RATE_LIMITED', 'You have sent 30 messages this hour.', { retryAfter: wait });

  const profile = await profileOf(req.userId);
  const previous = await CompanionMessage.find({ userId: req.userId, role: 'assistant' }).sort({ createdAt: -1 }).limit(4).lean();
  const skipMeals = previous.flatMap((m) => (m.cards?.type === 'meals' ? m.cards.items.map((i) => i.name) : []));
  const result = await answer({ userId: req.userId, text: body.message, profile, timeZone: body.timeZone, skipMeals });
  const text = (await reword(body.message, result)) ?? result.text;

  const now = Date.now();
  await CompanionMessage.create({ userId: req.userId, role: 'user', text: body.message, createdAt: new Date(now) });
  const saved = await CompanionMessage.create({ userId: req.userId, role: 'assistant', text, cards: result.cards ?? null, createdAt: new Date(now + 1) });

  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  let open = true;
  res.on('close', () => { open = false; });
  for (const word of text.match(/\S+\s*/g) ?? []) {
    if (!open) return;
    send('text', { text: word });
    await new Promise((r) => setTimeout(r, 18));
  }
  send('done', { id: String(saved._id), cards: saved.cards });
  res.end();
});

companion.get('/messages', async (req, res) => {
  const rows = await CompanionMessage.find({ userId: req.userId }).sort({ createdAt: -1 }).limit(60).lean();
  res.json({ items: rows.reverse().map((m) => ({ id: String(m._id), role: m.role, text: m.text, cards: m.cards })) });
});

companion.delete('/messages', async (req, res) => {
  await CompanionMessage.deleteMany({ userId: req.userId });
  res.status(204).end();
});

companion.get('/meals', async (req, res) => {
  const { mealTime } = parse(z.object({ mealTime: z.enum(['breakfast', 'lunch', 'dinner', 'snack']) }), req.query);
  const profile = await profileOf(req.userId);
  if (!profile.foodConsent) throw new ApiError(403, 'CONSENT_REQUIRED', 'Allow meal ideas in companion settings first.');
  res.json({ items: await findMeals(profile, mealTime) });
});

companion.get('/friend-suggestions', async (req, res) => {
  const profile = await profileOf(req.userId);
  if (!profile.isDiscoverable) throw new ApiError(403, 'CONSENT_REQUIRED', 'Turn on nearby athletes in companion settings first.');
  res.json({ items: await findFriends(req.userId, profile) });
});

companion.put('/hidden-athletes/:id', async (req, res) => {
  const { block } = parse(z.object({ block: z.boolean().default(false) }), req.body);
  await HiddenAthlete.updateOne({ userId: req.userId, hiddenUserId: req.params.id }, { $set: { isBlocked: block } }, { upsert: true });
  res.status(204).end();
});
companion.delete('/hidden-athletes/:id', async (req, res) => {
  await HiddenAthlete.deleteOne({ userId: req.userId, hiddenUserId: req.params.id });
  res.status(204).end();
});

const reminderSchema = z.object({
  text: z.string().trim().min(1, 'Say what the reminder is for.').max(140),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use a time like 06:30.').refine((t) => t >= '06:00' && t < '22:00', 'Reminders can be set from 06:00 to 21:59, so they never wake you.'),
  days: z.array(z.number().int().min(0).max(6)).min(1, 'Choose at least one day.').max(7).transform((d) => [...new Set(d)].sort()),
  timeZone: zone,
});
const reminderView = (r) => ({ id: String(r._id), text: r.text, time: r.time, days: r.days, timeZone: r.timeZone, isActive: r.isActive });

/** At most two active reminders on any day. */
async function checkDailyLimit(userId, days, exceptId) {
  const others = (await Reminder.find({ userId, isActive: true }).lean()).filter((r) => String(r._id) !== String(exceptId));
  if (days.some((d) => others.filter((r) => r.days.includes(d)).length >= 2)) throw new ApiError(409, 'DAILY_LIMIT', 'You already have two reminders on one of those days. Pause one first.');
}

companion.get('/reminders', async (req, res) => res.json({ items: (await Reminder.find({ userId: req.userId }).sort({ time: 1 }).lean()).map(reminderView) }));

companion.post('/reminders', async (req, res) => {
  const body = parse(reminderSchema, req.body);
  await checkDailyLimit(req.userId, body.days);
  res.status(201).json(reminderView(await Reminder.create({ ...body, userId: req.userId })));
});

function localNow(timeZone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hour12: false }).formatToParts(new Date()).map((p) => [p.type, p.value]));
  const minutes = (Number(parts.hour) % 24) * 60 + Number(parts.minute);
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes, day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday) };
}

/** The open app asks every 30 seconds. A reminder is due for 30 minutes and is handed out once a day. */
companion.post('/reminders/due', async (req, res) => {
  const due = [];
  for (const r of await Reminder.find({ userId: req.userId, isActive: true }).lean()) {
    const now = localNow(r.timeZone);
    const [h, m] = r.time.split(':').map(Number);
    const late = now.minutes - (h * 60 + m);
    if (!r.days.includes(now.day) || late < 0 || late > 30 || r.lastSentOn === now.date) continue;
    const claimed = await Reminder.updateOne({ _id: r._id, lastSentOn: { $ne: now.date } }, { $set: { lastSentOn: now.date } });
    if (claimed.modifiedCount) due.push(reminderView(r));
  }
  res.json({ items: due });
});

companion.patch('/reminders/:id', async (req, res) => {
  const body = parse(reminderSchema.partial().extend({ isActive: z.boolean().optional() }), req.body);
  const reminder = await Reminder.findOne({ _id: req.params.id, userId: req.userId });
  if (!reminder) throw notFound('This reminder');
  reminder.set(body);
  if (reminder.isActive) await checkDailyLimit(req.userId, reminder.days, reminder._id);
  await reminder.save();
  res.json(reminderView(reminder));
});

companion.delete('/reminders/:id', async (req, res) => {
  const { deletedCount } = await Reminder.deleteOne({ _id: req.params.id, userId: req.userId });
  if (!deletedCount) throw notFound('This reminder');
  res.status(204).end();
});
