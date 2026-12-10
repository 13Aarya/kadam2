import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { config } from './config.js';

const LOCAL = 'mongodb://127.0.0.1:27017/kadam';
let embedded;

mongoose.set('strictQuery', true);

async function connect(uri, timeout) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: timeout });
}

/**
 * Order: MONGODB_URI, then a MongoDB already running locally, then an embedded copy.
 * The embedded copy stores its files in server/.mongo-data, so data survives restarts.
 */
export async function connectDb() {
  if (config.mongoUri) {
    await connect(config.mongoUri, 10000);
    return 'MONGODB_URI';
  }
  try {
    await connect(LOCAL, 1500);
    return 'local MongoDB on port 27017';
  } catch {
    await mongoose.disconnect();
  }
  if (config.isProd) throw new Error('Set MONGODB_URI in production');

  console.log('No local MongoDB found. Starting an embedded one (the first run downloads it, which can take a few minutes)...');
  const { MongoMemoryServer } = await import('mongodb-memory-server-core');
  const dbPath = path.join(config.root, '.mongo-data');
  fs.mkdirSync(dbPath, { recursive: true });
  embedded = await MongoMemoryServer.create({
    instance: { dbPath, storageEngine: 'wiredTiger', dbName: 'kadam' },
  });
  await connect(embedded.getUri('kadam'), 10000);
  return 'embedded MongoDB (server/.mongo-data)';
}

export async function closeDb() {
  await mongoose.disconnect();
  if (embedded) await embedded.stop({ doCleanup: false });
}
