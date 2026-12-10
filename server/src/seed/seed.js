import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { paceOf } from '../lib/activities.js';
import * as M from '../models/index.js';
import { meals } from './meals.js';

export const DEMO = { email: 'demo@kadam.app', password: 'kadam-demo-1' };
const DAY = 86400_000;

/** A small seeded random generator, so every install gets the same sample data. */
function randomFrom(seedValue) {
  let s = seedValue;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PLACES = {
  'Cubbon Park': [12.9763, 77.5929, 0.010, 905],
  'Ulsoor Lake': [12.9830, 77.6200, 0.009, 890],
  Lalbagh: [12.9507, 77.5848, 0.011, 900],
  Hosur: [12.9345, 77.6060, 0.014, 895],
  'Nandi Hills': [13.3702, 77.6835, 0.035, 920],
  'Turahalli Forest': [12.8840, 77.5260, 0.013, 860],
  'Sankey Tank': [13.0078, 77.5740, 0.008, 915],
};

const SPEED = { run: 2.85, trail_run: 2.3, ride: 6.6, walk: 1.45, hike: 1.15, swim: 0.8 };

/** Sports measured by time, such as cricket or yoga. */
const timed = ({ userId, sport, title, minutes, date, isIndoor = false, visibility = 'everyone', description = '', heart }) => ({
  activity: { _id: new M.Activity()._id, userId, sport, title, description, startedAt: date, endedAt: new Date(date.getTime() + minutes * 60_000), distanceM: 0, movingTimeS: minutes * 60, elevationGainM: 0, paceSPerKm: 99999, avgHeartRate: heart, isCommute: false, isIndoor, visibility, route: [] },
});

function build(rand, { userId, sport, title, place, km, climb, date, visibility = 'everyone', isCommute = false, isIndoor = false, fitness = 1, description = '' }) {
  const [lat, lng, size, base] = PLACES[place];
  const distanceM = Math.round(km * 1000);
  const n = 120;
  const phase = rand() * 6.28;
  const wobble = [rand() * 0.3, rand() * 0.22, rand() * 0.12];
  const speed = SPEED[sport] * fitness * (0.95 + rand() * 0.1);
  const alt = [];
  const pos = [];
  for (let i = 0; i <= n; i += 1) {
    const t = i / n;
    const angle = phase + t * 6.283;
    const r = size * (1 + wobble[0] * Math.sin(3 * angle) + wobble[1] * Math.cos(5 * angle) + wobble[2] * Math.sin(9 * angle)) * Math.min(1.6, 0.5 + km / 18);
    pos.push([+(lat + r * Math.sin(angle)).toFixed(6), +(lng + r * Math.cos(angle) * 1.15).toFixed(6)]);
    alt.push(+(base + climb * (0.82 * Math.sin(Math.PI * t) ** 1.6 + 0.09 * (1 - Math.cos(4 * Math.PI * t + phase * 0)))).toFixed(1));
  }
  let gain = 0;
  let clock = 0;
  const timeS = [0];
  const dist = [0];
  const heart = [Math.round(102 + rand() * 8)];
  for (let i = 1; i <= n; i += 1) {
    const step = distanceM / n;
    const slope = (alt[i] - alt[i - 1]) / step;
    gain += Math.max(0, alt[i] - alt[i - 1]);
    const pace = speed / (1 + Math.max(-0.12, slope * 5)) * (0.96 + rand() * 0.08);
    clock += step / pace;
    timeS.push(Math.round(clock));
    dist.push(Math.round(i * step));
    const effort = { run: 152, trail_run: 156, ride: 140, walk: 104, hike: 122, swim: 138 }[sport];
    const target = effort + slope * 220 + (i / n) * 8;
    heart.push(Math.round(heart[i - 1] * 0.82 + target * 0.18 + (rand() - 0.5) * 3));
  }
  const id = new M.Activity()._id;
  const moving = timeS[n];
  const outdoors = !isIndoor && sport !== 'swim';
  return {
    activity: {
      _id: id, userId, sport, title, description, startedAt: date, endedAt: new Date(date.getTime() + moving * 1000), distanceM, movingTimeS: moving,
      elevationGainM: outdoors ? Math.round(gain) : 0, paceSPerKm: paceOf(distanceM, moving), avgHeartRate: Math.round(heart.reduce((a, b) => a + b) / heart.length),
      isCommute, isIndoor, visibility, route: outdoors ? pos.filter((_, i) => i % 2 === 0) : [],
    },
    stream: { activityId: id, timeS, distanceM: dist, altitudeM: outdoors ? alt : [], heartRate: heart, latlng: outdoors ? pos : [] },
  };
}

const ATHLETES = [
  ['Meera Nair', 'Koramangala', ['run', 'ride'], 'Early runner, slow on purpose.'],
  ['Rohan Kulkarni', 'Koramangala', ['ride', 'run'], 'Chasing sunrises on two wheels.'],
  ['Ananya Iyer', 'Indiranagar', ['run', 'trail_run'], 'Trails over tarmac.'],
  ['Kabir Sheikh', 'Koramangala', ['run', 'walk'], 'Couch to 10K, week nine.'],
  ['Divya Rao', 'Jayanagar', ['ride', 'hike'], 'Will ride for filter coffee.'],
  ['Arjun Menon', 'Koramangala', ['swim', 'run'], 'Pool in the week, park at weekends.'],
  ['Tara DSouza', 'Koramangala', ['trail_run', 'hike'], 'Hills are the point.'],
];

const NAMES = {
  run: ['Easy loop', 'Tempo before work', 'Long run', 'Evening shakeout', 'Intervals', 'Recovery jog'],
  trail_run: ['Forest loops', 'Granite and mud', 'Trail repeats'],
  ride: ['Lake circuit', 'Coffee ride', 'Steady spin', 'Hill repeats'],
  walk: ['Evening walk', 'Walk with the dog'],
  hike: ['Boulder scramble', 'Sunrise hike'],
  swim: ['Laps', 'Technique session'],
};
const KM = { run: [4, 13], trail_run: [6, 14], ride: [18, 48], walk: [2, 5], hike: [5, 10], swim: [1, 2.2] };
const CLIMB = { run: [15, 60], trail_run: [90, 260], ride: [80, 260], walk: [5, 20], hike: [180, 360], swim: [0, 0] };
const HOME = { run: ['Cubbon Park', 'Lalbagh', 'Ulsoor Lake', 'Sankey Tank'], trail_run: ['Turahalli Forest'], ride: ['Hosur', 'Ulsoor Lake'], walk: ['Sankey Tank', 'Lalbagh'], hike: ['Nandi Hills'], swim: ['Ulsoor Lake'] };

export async function seed() {
  const rand = randomFrom(2648);
  const pick = (xs) => xs[Math.floor(rand() * xs.length)];
  const between = ([a, b]) => a + rand() * (b - a);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const at = (daysAgo, hour, minute = Math.floor(rand() * 50)) => new Date(today.getTime() - daysAgo * DAY + hour * 3600_000 + minute * 60_000);

  const emails = [DEMO.email, ...ATHLETES.map(([name]) => `${name.split(' ')[0].toLowerCase()}@sample.kadam.app`)];
  const old = (await M.User.find({ email: { $in: emails } }).lean()).map((u) => u._id);
  if (old.length) {
    const acts = (await M.Activity.find({ userId: { $in: old } }).select('_id').lean()).map((a) => a._id);
    for (const model of [M.Stream, M.Kudos, M.Comment, M.Photo]) await model.deleteMany({ activityId: { $in: acts } });
    for (const model of [M.Activity, M.Kudos, M.Comment, M.SavedView, M.FeedPreference, M.RefreshToken, M.Upload, M.CompanionProfile, M.CompanionMessage, M.Reminder, M.HiddenAthlete]) await model.deleteMany({ userId: { $in: old } });
    await M.Follow.deleteMany({ $or: [{ followerId: { $in: old } }, { followeeId: { $in: old } }] });
    await M.User.deleteMany({ _id: { $in: old } });
  }
  await M.Meal.deleteMany({});
  await M.Meal.insertMany(meals);

  const demo = await M.User.create({ email: DEMO.email, displayName: 'Demo Athlete', homeArea: 'Koramangala', bio: 'Sample account', passwordHash: await bcrypt.hash(DEMO.password, 10) });
  // Sample athletes cannot log in: their password is random and is not kept.
  const locked = await bcrypt.hash(crypto.randomUUID(), 10);
  const athletes = await M.User.insertMany(ATHLETES.map(([displayName, homeArea, , bio], i) => ({ email: emails[i + 1], displayName, homeArea, bio, passwordHash: locked })));

  const built = [];
  const add = (options) => built.push(build(rand, options));

  // The demo athlete: 26 weeks of training that slowly improves, ending with six active days in a row.
  for (let week = 25; week >= 1; week -= 1) {
    const fitness = 0.9 + (25 - week) * 0.006;
    const base = { userId: demo._id, fitness };
    const d = week * 7;
    add({ ...base, sport: 'run', title: 'Cubbon Park 10K', place: 'Cubbon Park', km: 10 + rand() * 0.15, climb: 42, date: at(d, 6) });
    add({ ...base, sport: 'run', title: pick(['Easy miles at Lalbagh', 'Tempo at Lalbagh', 'Evening shakeout']), place: 'Lalbagh', km: between([4, 8]), climb: between([15, 40]), date: at(d - 2, 18), visibility: 'followers' });
    add({ ...base, sport: 'ride', title: 'Ride to campus', place: 'Hosur', km: between([7.5, 8.5]), climb: 30, date: at(d - 3, 8), isCommute: true, visibility: 'only_me' });
    if (week % 2) add({ ...base, sport: 'ride', title: pick(['Long ride east', 'Sunday ride', 'Lake circuit']), place: 'Ulsoor Lake', km: between([28, 52]), climb: between([120, 280]), date: at(d - 5, 6) });
    if (week % 4 === 0) add({ ...base, sport: 'ride', title: 'Nandi Hills climb', place: 'Nandi Hills', km: between([60, 66]), climb: between([560, 610]), date: at(d - 6, 5), description: 'Up before the mist lifts.' });
    if (week % 3 === 0) add({ ...base, sport: 'swim', title: 'Pool laps', place: 'Ulsoor Lake', km: between([1, 1.8]), climb: 0, date: at(d - 4, 19), isIndoor: true });
    if (week % 5 === 0) add({ ...base, sport: 'trail_run', title: 'Turahalli trail loops', place: 'Turahalli Forest', km: between([7, 12]), climb: between([120, 220]), date: at(d - 6, 7) });
  }
  const strong = { userId: demo._id, fitness: 1.06 };
  add({ ...strong, sport: 'run', title: 'Easy miles at Lalbagh', place: 'Lalbagh', km: 6.2, climb: 30, date: at(6, 6) });
  add({ ...strong, sport: 'ride', title: 'Nandi Hills climb', place: 'Nandi Hills', km: 63.4, climb: 595, date: at(5, 5), description: 'Up before the mist lifts.' });
  add({ ...strong, sport: 'walk', title: 'Recovery walk', place: 'Sankey Tank', km: 3.4, climb: 10, date: at(4, 18) });
  add({ ...strong, sport: 'run', title: 'Cubbon Park 10K', place: 'Cubbon Park', km: 10.06, climb: 42, date: at(3, 6) });
  add({ ...strong, sport: 'ride', title: 'Ride to campus', place: 'Hosur', km: 8.1, climb: 30, date: at(2, 8), isCommute: true, visibility: 'only_me' });
  add({ ...strong, sport: 'run', title: 'Tempo at Lalbagh', place: 'Lalbagh', km: 7.5, climb: 34, date: at(1, 18), visibility: 'followers' });

  for (let week = 24; week >= 1; week -= 2) built.push(timed({ userId: demo._id, sport: week % 4 ? 'yoga' : 'badminton', title: week % 4 ? 'Slow evening yoga' : 'Badminton doubles', minutes: week % 4 ? 35 : 60, date: at(week * 7 - 1, 19), heart: week % 4 ? 92 : 138, isIndoor: true }));

  // Other athletes: about eight weeks each.
  ATHLETES.forEach(([, , sports], i) => {
    for (let n = 0; n < 16; n += 1) {
      const sport = sports[rand() < 0.65 ? 0 : 1];
      const commute = sport === 'ride' && rand() < 0.3;
      const daysAgo = Math.max(1, Math.round(n * 3.4 + rand() * 2));
      const place = pick(HOME[sport]);
      add({
        userId: athletes[i]._id, sport, place, title: commute ? 'Ride to work' : `${pick(NAMES[sport])}${sport === 'swim' ? '' : `, ${place}`}`,
        km: commute ? between([6, 11]) : between(KM[sport]), climb: between(CLIMB[sport]), date: at(daysAgo, pick([6, 6, 7, 18])), isCommute: commute, isIndoor: sport === 'swim', fitness: 0.9 + rand() * 0.25,
        visibility: n < 4 || rand() < 0.8 ? 'everyone' : 'followers',
      });
    }
  });

  const EXTRA = [[0, 'yoga', 'Sunrise yoga by the lake', 40, 2, 96], [1, 'cricket', 'Sunday league, 34 not out', 150, 4, 124], [2, 'climb', 'Granite practice at Ramanagara', 120, 3, 128], [4, 'badminton', 'Doubles with the office team', 70, 5, 141], [0, 'weights', 'Leg day', 50, 6, 118], [3, 'kabaddi', 'Evening practice', 60, 2, 149], [5, 'football', 'Five-a-side', 60, 3, 152], [6, 'dance', 'Bharatanatyam class', 75, 4, 126], [2, 'hiit', 'Park circuit', 30, 8, 155], [4, 'table_tennis', 'Lunch break rally', 35, 9, 112]];
  for (const [i, sport, title, minutes, daysAgo, heart] of EXTRA) built.push(timed({ userId: athletes[i]._id, sport, title, minutes, date: at(daysAgo, 18), heart }));

  // Kudos and comments on recent activities. Counts are set from what is really stored.
  const everyone = [demo, ...athletes];
  const kudos = [];
  const comments = [];
  const LINES = ['That climb looks brutal. Well done!', 'Same loop on Saturday?', 'Strong finish.', 'Lovely morning for it.', 'You are getting quick!'];
  for (const { activity } of built) {
    if (Date.now() - activity.startedAt > 70 * DAY || activity.visibility === 'only_me') continue;
    const fans = everyone.filter((u) => String(u._id) !== String(activity.userId) && rand() < 0.35);
    fans.forEach((u) => kudos.push({ activityId: activity._id, userId: u._id }));
    activity.kudosCount = fans.length;
    const commenter = pick(athletes);
    if (rand() < 0.25 && String(commenter._id) !== String(activity.userId)) {
      comments.push({ activityId: activity._id, userId: commenter._id, body: pick(LINES) });
      activity.commentCount = 1;
    }
  }
  await M.Activity.insertMany(built.map((b) => b.activity));
  await M.Stream.insertMany(built.filter((b) => b.stream).map((b) => b.stream));
  await M.Kudos.insertMany(kudos);
  await M.Comment.insertMany(comments);

  // The demo athlete follows four people. The others are left for the companion to find.
  await M.Follow.insertMany(athletes.slice(0, 5).filter((_, i) => i !== 3).map((u) => ({ followerId: demo._id, followeeId: u._id })));
  await M.Follow.insertMany(athletes.slice(0, 3).map((u) => ({ followerId: u._id, followeeId: demo._id })));
  await M.CompanionProfile.insertMany(athletes.map((u, i) => ({ userId: u._id, area: ATHLETES[i][1], isAdult: true, isDiscoverable: true })));
  await M.CompanionProfile.create({ userId: demo._id, goal: 'endurance', diet: 'vegetarian', area: 'Koramangala' });
  await M.SavedView.insertMany([
    { userId: demo._id, name: '10 km runs, fastest first', query: 'sport=run&minDistance=9500&maxDistance=10500&sort=pace' },
    { userId: demo._id, name: 'Big climbs', query: 'minElevation=400&sort=-elevation' },
  ]);
  console.log(`Sample data ready: ${everyone.length} athletes, ${built.length} activities, ${meals.length} meals. Log in with ${DEMO.email} / ${DEMO.password}`);
}
