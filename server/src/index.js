import { createApp } from './app.js';
import { config } from './config.js';
import { closeDb, connectDb } from './db.js';
import { User } from './models/index.js';
import { seed } from './seed/seed.js';

try {
  console.log(`Connected to ${await connectDb()}`);
  if (config.demo && !(await User.exists({}))) {
    console.log('The database is empty, adding sample athletes and activities...');
    await seed();
  }
  const server = createApp().listen(config.port, () => console.log(`API ready on http://localhost:${config.port}/api/v1`));
  server.on('error', (err) => {
    console.error(err.code === 'EADDRINUSE' ? `Port ${config.port} is in use. Close the other program or set PORT in server/.env.` : err);
    process.exit(1);
  });
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, async () => {
      server.close();
      await closeDb();
      process.exit(0);
    });
  }
} catch (err) {
  console.error(`Could not start: ${err.message}`);
  console.error('Check that MongoDB is running, or set MONGODB_URI in server/.env. The README has both options.');
  process.exit(1);
}
