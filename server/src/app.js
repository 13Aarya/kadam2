import fs from 'node:fs';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { config } from './config.js';
import { ApiError } from './lib/errors.js';
import { requireAuth } from './middleware/auth.js';
import { errorHandler } from './middleware/errors.js';
import { activities } from './routes/activities.js';
import { auth } from './routes/auth.js';
import { account } from './routes/account.js';
import { companion } from './routes/companion.js';
import { feed } from './routes/feed.js';
import { activityPhotos, photos } from './routes/photos.js';
import { uploads } from './routes/uploads.js';
import { User } from './models/index.js';
import { users } from './routes/users.js';
import { views } from './routes/views.js';

export function createApp() {
  const app = express();
  if (config.isProd) app.set('trust proxy', 1); // the host's proxy passes the real address
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        'img-src': ["'self'", 'data:', 'blob:', 'https://tile.openstreetmap.org', 'https://thumb.wikimedia.org', 'https://upload.wikimedia.org'],
        'upgrade-insecure-requests': null,
      },
    },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' }, // OpenStreetMap asks for a referrer
  }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  const api = express.Router();
  api.get('/health', (req, res) => {
    const ok = mongoose.connection.readyState === 1;
    res.status(ok ? 200 : 503).json({ ok });
  });
  api.get('/meta', async (req, res) => res.json({ demo: config.demo && !!(await User.exists({ email: 'demo@kadam.app' })) }));
  api.use('/auth', auth);
  api.use('/photos', photos);
  api.use('/activities', requireAuth, activityPhotos);
  api.use('/account', requireAuth, account);
  api.use('/activities', requireAuth, activities);
  api.use('/feed', requireAuth, feed);
  api.use('/views', requireAuth, views);
  api.use('/users', requireAuth, users);
  api.use('/uploads', requireAuth, uploads);
  api.use('/companion', requireAuth, companion);
  api.use((req) => { throw new ApiError(404, 'NOT_FOUND', `No endpoint at ${req.method} ${req.path}.`); });
  app.use('/api/v1', api);

  // After "npm run build" the API also serves the website, so one process is enough.
  const dist = path.resolve(config.root, '../client/dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist));
    app.get('/{*path}', (req, res) => res.sendFile(path.join(dist, 'index.html')));
  }
  app.use(errorHandler);
  return app;
}
