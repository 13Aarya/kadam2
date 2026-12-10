import crypto from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import { paceOf } from '../lib/activities.js';
import { ApiError, notFound } from '../lib/errors.js';
import { parseTrack } from '../lib/files.js';
import { Activity, SPORT_CODES, Stream, Upload, VISIBILITY } from '../models/index.js';

export const uploads = Router();
const receive = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024, files: 1 } });
const view = (u) => ({ id: String(u._id), fileName: u.fileName, status: u.status, error: u.error ?? null, activityId: u.activityId ? String(u.activityId) : null });

async function processFile(upload, buffer, type, chosen) {
  try {
    await Upload.updateOne({ _id: upload._id }, { $set: { status: 'processing' } });
    const { activity, stream } = parseTrack(buffer.toString('utf8'), type);
    const created = await Activity.create({ ...activity, ...chosen, userId: upload.userId, paceSPerKm: paceOf(activity.distanceM, activity.movingTimeS) });
    await Stream.create({ ...stream, activityId: created._id });
    await Upload.updateOne({ _id: upload._id }, { $set: { status: 'ready', activityId: created._id } });
  } catch (err) {
    await Upload.updateOne({ _id: upload._id }, { $set: { status: 'failed', error: err.message } });
  }
}

uploads.post('/', receive.single('file'), async (req, res) => {
  if (!req.file) throw new ApiError(400, 'INVALID_INPUT', 'Choose a file to upload.', { field: 'file' });
  const type = req.file.originalname.split('.').pop().toLowerCase();
  if (!['gpx', 'tcx'].includes(type)) throw new ApiError(415, 'FILE_TYPE', 'Kadam reads GPX and TCX files. Export your activity in one of those formats.');
  // A recording made in Kadam also sends what the athlete chose.
  const chosen = {};
  if (SPORT_CODES.includes(req.body.sport)) chosen.sport = req.body.sport;
  if (VISIBILITY.includes(req.body.visibility)) chosen.visibility = req.body.visibility;
  if (typeof req.body.title === 'string' && req.body.title.trim()) chosen.title = req.body.title.trim().slice(0, 120);
  const fileSha256 = crypto.createHash('sha256').update(req.file.buffer).digest('hex');
  const same = await Upload.findOne({ userId: req.userId, fileSha256, status: { $ne: 'failed' } });
  if (same) {
    const alive = !same.activityId || (await Activity.exists({ _id: same.activityId, deletedAt: null }));
    if (alive) throw new ApiError(409, 'DUPLICATE_FILE', 'You already uploaded this file.', { activityId: same.activityId });
  }
  const upload = await Upload.create({ userId: req.userId, fileName: req.file.originalname.slice(0, 200), fileSha256 });
  setImmediate(() => processFile(upload, req.file.buffer, type, chosen).catch((err) => console.error(err)));
  res.status(202).json(view(upload));
});

uploads.get('/:id', async (req, res) => {
  const upload = await Upload.findOne({ _id: req.params.id, userId: req.userId });
  if (!upload) throw notFound('This upload');
  res.json(view(upload));
});
