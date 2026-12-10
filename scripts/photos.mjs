// Saves every photo into client/public/photos, so the live site does not depend on Wikimedia's servers.
import fs from 'node:fs/promises';
import { PHOTOS, remotePhoto } from '../shared/photos.js';

const dir = new URL('../client/public/photos/', import.meta.url);
const list = new URL('../client/src/data/localPhotos.json', import.meta.url);
await fs.mkdir(dir, { recursive: true });
const saved = [];
let failures = 0;
for (const key of Object.keys(PHOTOS)) {
  const file = new URL(`${key}.jpg`, dir);
  try {
    await fs.access(file);
    saved.push(key);
    continue;
  } catch { /* not saved yet */ }
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const res = await fetch(remotePhoto(key), { headers: { 'user-agent': 'Kadam/2.0 (student project; photo setup script)' } });
      if (!res.ok || !res.headers.get('content-type')?.startsWith('image/')) throw new Error(`status ${res.status}`);
      await fs.writeFile(file, Buffer.from(await res.arrayBuffer()));
      saved.push(key);
      failures = 0;
      console.log(`saved ${key}`);
      break;
    } catch (err) {
      if (attempt === 3) { failures += 1; console.warn(`could not save ${key}: ${err.message}. The site will use the online copy.`); break; }
      await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
  }
  if (failures === 3) {
    console.warn('Stopping: three photos in a row failed. Check the internet connection, then run this again.');
    break;
  }
  await new Promise((r) => setTimeout(r, 400));
}
await fs.writeFile(list, `${JSON.stringify(saved)}\n`);
console.log(`${saved.length} of ${Object.keys(PHOTOS).length} photos are stored in client/public/photos`);
