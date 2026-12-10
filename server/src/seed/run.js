import { closeDb, connectDb } from '../db.js';
import { seed } from './seed.js';

// Replaces the sample athletes only. Accounts that people created are kept.
await connectDb();
await seed();
await closeDb();
