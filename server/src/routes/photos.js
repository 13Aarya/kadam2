import crypto from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import { activityView, owned, photoKey } from '../lib/activities.js';
import { ApiError, notFound } from '../lib/errors.js';
import { Activity, Photo } from '../models/index.js';

const MAX_PHOTOS = 6;
const receive = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });

/** Trusts the bytes, not the file name. */
function imageType(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

export const activityPhotos = Router();

activityPhotos.post('/:id/photos', receive.single('photo'), async (req, res) => {
  const activity = await owned(req.params.id, req.userId);
  if (!req.file) throw new ApiError(400, 'INVALID_INPUT', 'Choose a photo.', { field: 'photo' });
  const type = imageType(req.file.buffer);
  if (!type) throw new ApiError(415, 'FILE_TYPE', 'Use a JPEG, PNG or WebP photo.');
  if (activity.photos.length >= MAX_PHOTOS) throw new ApiError(409, 'TOO_MANY', `An activity can have up to ${MAX_PHOTOS} photos.`);
  const photo = await Photo.create({ activityId: activity._id, userId: req.userId, type, data: req.file.buffer });
  activity.photos.push(photo._id);
  await activity.save();
  res.status(201).json(activityView(activity));
});

activityPhotos.delete('/:id/photos/:photoId', async (req, res) => {
  const activity = await owned(req.params.id, req.userId);
  await Photo.deleteOne({ _id: req.params.photoId, activityId: activity._id });
  activity.photos = activity.photos.filter((p) => String(p) !== req.params.photoId);
  await activity.save();
  res.json(activityView(activity));
});

export const photos = Router();

photos.get('/:id', async (req, res) => {
  const given = Buffer.from(String(req.query.k ?? ''));
  const expected = Buffer.from(photoKey(req.params.id));
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) throw notFound('This photo');
  const photo = await Photo.findById(req.params.id);
  if (!photo || !(await Activity.exists({ _id: photo.activityId, deletedAt: null }))) throw notFound('This photo');
  res.set({ 'Content-Type': photo.type, 'Cache-Control': 'private, max-age=86400', 'Content-Security-Policy': "default-src 'none'" });
  res.send(photo.data);
});
