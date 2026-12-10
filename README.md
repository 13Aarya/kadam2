# Kadam

A full-stack activity tracker that began as a study of the Strava website. Five problems found there became five features here. It is an independent student project with its own name and design, and is not connected to Strava.

**Stack:** HTML5, Tailwind CSS, JavaScript, React, Three.js, Node.js, Express and MongoDB (Mongoose).

## Run it

You need [Node.js](https://nodejs.org) 20.19 or newer.

```
npm install
npm run dev
```

Open http://localhost:5173 and press **Try the demo account** (`demo@kadam.app` / `kadam-demo-1`).

### Database

Kadam uses the first of these that works:

1. `MONGODB_URI` in `server/.env` (copy `server/.env.example`). Use this for MongoDB Atlas.
2. MongoDB already running on your computer, on port 27017.
3. Its own copy of MongoDB. The first start downloads it, which needs internet and can take a few minutes. Data stays in `server/.mongo-data`.

An empty database is filled with sample athletes. `npm run seed` resets the sample athletes and keeps accounts that people created.

### Other commands

| Command | What it does |
|---|---|
| `npm run photos` | Saves all activity photos into the project, so the site stops loading them from Wikimedia |
| `npm test` | 17 API tests, using a small in-memory stand-in instead of MongoDB |
| `npm run build`, then `npm start` | Builds the website and serves everything from http://localhost:4000 |

## Logo and companion

The artwork is in `client/src/brand`. Its README says where each picture appears. Replace a file with the same name to change it.

## Put it online

You need a host that runs Node.js with HTTPS (GPS recording works only over HTTPS) and a MongoDB Atlas database.

1. Put the project on GitHub.
2. In Atlas, create a database and a user, and copy the connection string.
On [Render](https://render.com), choose New, then Blueprint, and pick the repository: `render.yaml` fills in everything except `MONGODB_URI`. On another host:

3. Create a web service from the repository:
   - Build: `npm install --include=dev && npm run photos && npm run build`
   - Start: `npm start`
4. Set these variables:

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` |
| `MONGODB_URI` | the Atlas connection string, with `/kadam` as the database name |
| `JWT_SECRET`, `HASH_SECRET` | two different long random strings |
| `SMTP_URL`, `MAIL_FROM` | your email provider, for one-time codes |
| `SEED_DEMO` | `true` to offer the demo account (optional) |

### Before inviting the public

- Publish a privacy policy and terms. Kadam stores locations, health answers and photos, so have them checked against India's Digital Personal Data Protection Act.
- Have a dietitian review `server/src/seed/meals.js`, and a clinician the warning signs in `server/src/companion/understand.js`.
- Add a way to report and remove photos and comments.
- OpenStreetMap's public tiles suit light use. With many visitors, switch to a paid tile provider.
- Turn on backups in Atlas.

## From analysis to feature

| Found on Strava | Built in Kadam | Where |
|---|---|---|
| Sign-up failed with only "Please try again later" | Named errors, countdown, email code, support reference | `/signup` |
| Filters appear only after choosing a sport; no saved searches | Activity explorer with live filters, totals, saved views and comparison | `/activities` |
| Feed order is four levels deep in settings | Controls inside the feed, applied at once and remembered | `/feed` |
| Headers change between pages; loading gives no explanation | One navigation, and a message with retry after 8 seconds | every page |
| Health, food, company and reminders need other apps | Companion chatbot | button at the bottom right |

## A five-minute demonstration

1. **Home:** scroll to fly up the hill, then look through the 55 activities.
2. **Sign up:** choose a failure in the dashed box, press Create account, then recover with an email code. The form keeps what you typed.
3. **Demo account, Home:** the weekly goal, and the feed controls. Turn off Ride and reload. It stays off.
4. **Record:** choose an activity, press Start, walk a little, and save.
5. **Activities:** open "10 km runs, fastest first", tick three runs and press Compare.
6. **Any activity:** drag the 3D route, switch to Map, and add a photo.
7. **Companion:** ask "Should I rest today?", "What can I eat before a long run?" and "Remind me to stretch at 7 pm". Then try "I had chest pain on my run" to see the safety answer.

## Structure

```
shared/                the 55 activities and their photos, used by both sides
client/src/pages       one file per page
client/src/components  shared parts, including the companion
client/src/three       the landing terrain and the 3D route
server/src/routes      REST API under /api/v1
server/src/companion   understand.js (intent), tools.js (data), reply.js (answers)
server/src/models      18 MongoDB collections
```

## How the companion works

Rules decide what a message is about, and emergencies are checked first. Tools then read only the data the athlete allowed. The answer is complete at this point, so the chatbot needs no AI key.

With `ANTHROPIC_API_KEY` in `server/.env`, Claude rewords training and progress answers. The message and a summary of recent training are then sent to Anthropic. Food, safety and nearby-athlete answers are never sent.

## Differences from the design document

- MongoDB replaces PostgreSQL, so tables became collections.
- JavaScript replaces TypeScript.
- Passwords use bcrypt, which installs without a compiler on Windows.
- Rate limits are kept in memory, and files are read in the same process. Redis and a separate worker would be needed for more than one server.
- Missing consent is answered with an Allow card in the chat.

## Photos

Activity photos come from Wikimedia Commons under licences that allow commercial use. Credits are on `/credits`; keep that page. They show the sport and are never presented as an athlete's own photo.

## Known limits

- Without `SMTP_URL`, one-time codes are shown on screen in development and are unavailable in production.
- GPS recording needs the page open and the screen on, because browsers stop it when a phone is locked.
- Reminders appear only while Kadam is open in a browser.
- GPX and TCX files work. FIT files do not.
- The meal list needs a dietitian's review and the warning signs a clinician's, before real use.
- Sample routes are generated and do not follow real roads.
