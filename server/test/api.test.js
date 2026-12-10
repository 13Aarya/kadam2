import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startFakeMongo } from './fake-mongo.js';

let base;
let mongo;
let http;
let closeDb;
let DEMO;
let token;

async function call(method, path, body, { auth = token, headers = {} } = {}) {
  const isForm = body instanceof FormData;
  const res = await fetch(base + path, {
    method,
    headers: { ...(auth && { authorization: `Bearer ${auth}` }), ...(body && !isForm && { 'content-type': 'application/json' }), ...headers },
    body: isForm ? body : body && JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, headers: res.headers, body: text.startsWith('{') ? JSON.parse(text) : text };
}
async function ask(message) {
  const { status, body } = await call('POST', '/companion/messages', { message, timeZone: 'Asia/Kolkata' });
  assert.equal(status, 200, JSON.stringify(body));
  const events = body.trim().split('\n\n').map((e) => JSON.parse(e.split('data: ')[1]));
  return { text: events.slice(0, -1).map((e) => e.text).join(''), cards: events.at(-1).cards };
}

before(async () => {
  mongo = await startFakeMongo();
  process.env.MONGODB_URI = mongo.uri;
  process.env.ANTHROPIC_API_KEY = '';
  const db = await import('../src/db.js');
  closeDb = db.closeDb;
  await db.connectDb();
  const models = await import('../src/models/index.js');
  await Promise.all(Object.values(models).filter((m) => m?.modelName).map((m) => m.init()));
  const seeder = await import('../src/seed/seed.js');
  DEMO = seeder.DEMO;
  await seeder.seed();
  const { createApp } = await import('../src/app.js');
  await new Promise((resolve) => { http = createApp().listen(0, resolve); });
  base = `http://127.0.0.1:${http.address().port}/api/v1`;
});
after(async () => { http.close(); await closeDb(); mongo.close(); });

test('sign-up, duplicate email, and login errors carry a reference', async () => {
  const made = await call('POST', '/auth/signup', { email: 'New@Example.com', password: 'long enough', displayName: 'New Person' }, { auth: null });
  assert.equal(made.status, 201);
  assert.equal(made.body.user.email, 'new@example.com');
  assert.ok(!JSON.stringify(made.body).includes('passwordHash'));
  const again = await call('POST', '/auth/signup', { email: 'new@example.com', password: 'long enough', displayName: 'Copy' }, { auth: null });
  assert.equal(again.body.error.code, 'EMAIL_TAKEN');
  assert.match(again.body.error.reference, /^KD-[0-9A-F]{8}$/);
  const wrong = await call('POST', '/auth/login', { email: 'new@example.com', password: 'nope' }, { auth: null });
  assert.equal(wrong.body.error.code, 'INVALID_CREDENTIALS');
});

test('the sixth attempt in a minute says how long to wait', async () => {
  let last;
  for (let i = 0; i < 6; i += 1) last = await call('POST', '/auth/login', { email: 'limit@example.com', password: 'x' }, { auth: null });
  assert.equal(last.status, 429);
  assert.ok(last.body.error.retryAfter > 0 && last.body.error.retryAfter <= 60);
  assert.ok(last.headers.get('retry-after'));
});

test('a one-time code logs in, and works only once', async () => {
  const { body } = await call('POST', '/auth/codes', { email: 'new@example.com' }, { auth: null });
  const ok = await call('POST', '/auth/codes/verify', { email: 'new@example.com', code: body.devCode }, { auth: null });
  assert.equal(ok.status, 200);
  assert.ok(ok.body.accessToken);
  const reused = await call('POST', '/auth/codes/verify', { email: 'new@example.com', code: body.devCode }, { auth: null });
  assert.equal(reused.status, 401);
});

test('refresh tokens rotate', async () => {
  const login = await call('POST', '/auth/login', DEMO, { auth: null });
  assert.equal(login.status, 200);
  token = login.body.accessToken;
  const cookie = login.headers.get('set-cookie').split(';')[0];
  assert.equal((await call('POST', '/auth/refresh', null, { headers: { cookie } })).status, 200);
  assert.equal((await call('POST', '/auth/refresh', null, { headers: { cookie } })).status, 401);
});

test('protected routes need a token', async () => {
  for (const path of ['/activities', '/feed', '/views', '/companion/profile', '/users/suggested']) assert.equal((await call('GET', path, null, { auth: null })).status, 401);
});

test('explorer filters, sorts, totals and pages without repeats', async () => {
  const { body } = await call('GET', '/activities?sport=run&minDistance=9500&maxDistance=10500&sort=pace');
  assert.ok(body.items.length > 5);
  assert.ok(body.items.every((a) => a.sport === 'run' && a.distanceM >= 9500 && a.distanceM <= 10500));
  assert.deepEqual(body.items.map((a) => a.paceSPerKm), body.items.map((a) => a.paceSPerKm).toSorted((a, b) => a - b));
  assert.equal(body.totals.count, body.items.length);

  for (const sort of ['-date', 'pace', '-distance']) {
    const seen = [];
    let cursor = '';
    let total;
    do {
      const page = (await call('GET', `/activities?limit=17&sort=${sort}${cursor && `&cursor=${cursor}`}`)).body;
      total ??= page.totals.count;
      seen.push(...page.items.map((a) => a.id));
      cursor = page.nextCursor;
    } while (cursor);
    assert.equal(seen.length, total);
    assert.equal(new Set(seen).size, total);
  }
  assert.equal((await call('GET', '/activities?sport=chess')).status, 400);
  assert.equal((await call('GET', '/activities?q=(')).status, 200);
});

test('compare lines up two activities and rejects one', async () => {
  const { body } = await call('GET', '/activities?sport=run&limit=2');
  const ids = body.items.map((a) => a.id);
  const compared = (await call('GET', `/activities/compare?ids=${ids}`)).body;
  assert.equal(compared.items.length, 2);
  assert.ok(compared.items.every((a) => a.series.pace.length === compared.grid.length));
  assert.equal((await call('GET', `/activities/compare?ids=${ids[0]}`)).status, 400);
});

test('feed hides sports and commutes, and remembers preferences', async () => {
  const all = (await call('GET', '/feed')).body;
  assert.ok(all.items.length === 10 && all.next);
  const filtered = (await call('GET', '/feed?hiddenSports=ride,swim&hideCommutes=true')).body;
  assert.ok(filtered.items.every((a) => !['ride', 'swim'].includes(a.sport) && !a.isCommute));
  const page2 = (await call('GET', `/feed?offset=${all.next.offset}&before=${all.next.before}`)).body;
  assert.ok(!page2.items.some((a) => all.items.find((b) => b.id === a.id)));
  const saved = { sort: 'personalised', hiddenSports: ['ride'], hideCommutes: true, hideIndoor: false };
  assert.deepEqual((await call('PUT', '/feed/preferences', saved)).body, saved);
  assert.deepEqual((await call('GET', '/feed/preferences')).body, saved);
  assert.ok((await call('GET', '/feed')).body.items.every((a) => a.sport !== 'ride'));
});

test('private activities answer 404 to other people', async () => {
  const other = (await call('POST', '/auth/signup', { email: 'other@example.com', password: 'long enough', displayName: 'Other' }, { auth: null })).body.accessToken;
  const mine = (await call('POST', '/activities', { title: 'Secret', sport: 'run', startedAt: '2026-01-02T03:00:00Z', distanceM: 5000, movingTimeS: 1500, visibility: 'only_me' })).body;
  assert.equal((await call('GET', `/activities/${mine.id}`)).status, 200);
  for (const [method, path] of [['GET', ''], ['PATCH', ''], ['DELETE', ''], ['PUT', '/kudos'], ['GET', '/comments']]) assert.equal((await call(method, `/activities/${mine.id}${path}`, method === 'PATCH' ? { title: 'x' } : null, { auth: other })).status, 404);
  const patched = (await call('PATCH', `/activities/${mine.id}`, { title: 'Renamed' })).body;
  assert.equal(patched.title, 'Renamed');
  assert.equal(patched.visibility, 'only_me');
});

test('kudos count once', async () => {
  const a = (await call('GET', '/feed')).body.items.find((x) => !x.kudosGiven);
  await call('PUT', `/activities/${a.id}/kudos`);
  await call('PUT', `/activities/${a.id}/kudos`);
  assert.equal((await call('GET', `/activities/${a.id}`)).body.kudosCount, a.kudosCount + 1);
  await call('DELETE', `/activities/${a.id}/kudos`);
  assert.equal((await call('GET', `/activities/${a.id}`)).body.kudosCount, a.kudosCount);
});

test('GPX upload becomes an activity; duplicates and broken files are explained', async () => {
  const point = (i) => `<trkpt lat="${12.97 + i * 0.0005}" lon="77.59"><ele>${900 + i}</ele><time>${new Date(Date.UTC(2026, 10, 1, 1, 0, i * 20)).toISOString()}</time></trkpt>`;
  const gpx = `<?xml version="1.0"?><gpx version="1.1"><trk><name>Test &amp; run</name><type>running</type><trkseg>${Array.from({ length: 50 }, (_, i) => point(i)).join('')}</trkseg></trk></gpx>`;
  const send = (text, name) => { const form = new FormData(); form.append('file', new Blob([text]), name); return call('POST', '/uploads', form); };
  const settle = async (id) => { for (;;) { const u = (await call('GET', `/uploads/${id}`)).body; if (['ready', 'failed'].includes(u.status)) return u; await new Promise((r) => setTimeout(r, 20)); } };
  const done = await settle((await send(gpx, 'run.gpx')).body.id);
  assert.equal(done.status, 'ready', done.error);
  const a = (await call('GET', `/activities/${done.activityId}`)).body;
  assert.equal(a.title, 'Test & run');
  assert.ok(a.distanceM > 2650 && a.distanceM < 2780, String(a.distanceM));
  assert.equal(a.movingTimeS, 980);
  assert.equal((await send(gpx, 'run.gpx')).status, 409);
  assert.equal((await send('hello', 'run.txt')).status, 415);
  assert.equal((await settle((await send('<gpx><trk>', 'bad.gpx')).body.id)).status, 'failed');
});

test('companion asks for consent, then respects diet, allergies and opt-in', async () => {
  assert.equal((await ask('What should I eat for breakfast?')).cards.kind, 'food');
  assert.equal((await ask('Should I rest today?')).cards.kind, 'health');
  assert.equal((await ask('find running friends near me')).cards.kind, 'friends');
  const profile = (await call('GET', '/companion/profile')).body;
  const next = { ...profile, foodConsent: true, healthConsent: true, isAdult: true, isDiscoverable: true, allergies: ['peanuts'], dislikes: ['banana'] };
  assert.equal((await call('PUT', '/companion/profile', { ...next, isAdult: false })).status, 400);
  assert.equal((await call('PUT', '/companion/profile', next)).status, 200);
  const meals = (await ask('What should I eat for breakfast?')).cards.items;
  assert.ok(meals.length && meals.every((m) => !m.allergens.includes('peanuts') && !m.ingredients.includes('banana')));
  assert.match((await ask('Should I rest today?')).text, /rest day/i);
  const friends = (await ask('find running friends near me')).cards.items;
  assert.ok(friends.length && friends.every((f) => f.area === 'Koramangala'));
  assert.ok(!friends.some((f) => f.displayName === 'Meera Nair'), 'already followed');
});

test('companion puts safety first', async () => {
  assert.match((await ask('I had chest pain on my run, what should I eat?')).text, /112/);
  assert.match((await ask('I want to end my life')).text, /14416/);
  assert.equal((await ask('I keep skipping meals and purging, best workout?')).cards, null);
});

test('reminders: parsed, never at night, two a day', async () => {
  const { cards } = await ask('Remind me to stretch at 7 pm on weekdays');
  assert.deepEqual(cards.draft, { text: 'Stretch', time: '19:00', days: [1, 2, 3, 4, 5] });
  const make = (time) => call('POST', '/companion/reminders', { ...cards.draft, time, timeZone: 'Asia/Kolkata' });
  assert.equal((await make('23:00')).status, 400);
  assert.equal((await make('19:00')).status, 201);
  assert.equal((await make('07:00')).status, 201);
  assert.equal((await make('08:00')).status, 409);
});

test('photos: only images, only the owner adds, and the address needs its key', async () => {
  const a = (await call('POST', '/activities', { title: 'Cricket', sport: 'cricket', startedAt: '2026-02-02T03:00:00Z', movingTimeS: 5400 })).body;
  assert.equal(a.paceSPerKm, null);
  const send = (bytes, auth) => { const form = new FormData(); form.append('photo', new Blob([bytes]), 'x.jpg'); return call('POST', `/activities/${a.id}/photos`, form, auth && { auth }); };
  assert.equal((await send('<script>')).status, 415);
  const added = await send(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]));
  assert.equal(added.status, 201);
  const { url, id } = added.body.photos[0];
  const root = base.replace('/api/v1', '');
  const ok = await fetch(root + url);
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('content-type'), 'image/jpeg');
  assert.equal((await ok.arrayBuffer()).byteLength, 7);
  assert.equal((await fetch(root + url.split('?')[0])).status, 404);
  const other = (await call('POST', '/auth/signup', { email: 'photo@example.com', password: 'long enough', displayName: 'Other' }, { auth: null })).body.accessToken;
  assert.equal((await send(Uint8Array.from([0xff, 0xd8, 0xff]), other)).status, 404);
  assert.equal((await call('DELETE', `/activities/${a.id}/photos/${id}`)).body.photos.length, 0);
  assert.equal((await fetch(root + url)).status, 404);
});

test('a paused recording ignores the jump between segments', async () => {
  const { parseTrack } = await import('../src/lib/files.js');
  const seg = (lat, t) => `<trkseg>${[0, 1, 2, 3].map((i) => `<trkpt lat="${lat + i * 0.0005}" lon="77.59"><time>${new Date(t + i * 20000).toISOString()}</time></trkpt>`).join('')}</trkseg>`;
  const t = Date.UTC(2026, 10, 1);
  const { activity } = parseTrack(`<gpx><trk>${seg(12.9, t)}${seg(13.0, t + 200000)}</trk></gpx>`, 'gpx');
  assert.equal(activity.movingTimeS, 120);
  assert.ok(activity.distanceM < 360, String(activity.distanceM));
});

test('weekly goal, export, and account deletion', async () => {
  const auth = (await call('POST', '/auth/signup', { email: 'leaving@example.com', password: 'long enough', displayName: 'Leaving' }, { auth: null })).body.accessToken;
  await call('POST', '/activities', { title: 'Yoga', sport: 'yoga', startedAt: new Date(Date.now() - 3600_000).toISOString(), movingTimeS: 1800 }, { auth });
  assert.equal((await call('PATCH', '/account', { weeklyGoalMinutes: 200 }, { auth })).body.weeklyGoalMinutes, 200);
  const week = (await call('GET', '/account/week', null, { auth })).body;
  assert.deepEqual([week.minutes, week.goal, week.days.length], [30, 200, 7]);
  const exported = (await call('GET', '/account/export', null, { auth })).body;
  assert.equal(exported.activities.length, 1);
  assert.ok(!JSON.stringify(exported).includes('passwordHash'));
  assert.equal((await call('DELETE', '/account', { password: 'wrong' }, { auth })).status, 403);
  assert.equal((await call('DELETE', '/account', { password: 'long enough' }, { auth })).status, 204);
  assert.equal((await call('POST', '/auth/login', { email: 'leaving@example.com', password: 'long enough' }, { auth: null })).status, 401);
  assert.ok((await call('GET', '/feed/sports')).body.items.includes('cricket'));
});
