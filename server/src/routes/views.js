import { Router } from 'express';
import { z } from 'zod';
import { ApiError, notFound, parse } from '../lib/errors.js';
import { SavedView } from '../models/index.js';

export const views = Router();
const name = z.string().trim().min(1, 'Name this view.').max(40);
const view = (v) => ({ id: String(v._id), name: v.name, query: v.query, isDefault: v.isDefault });

views.get('/', async (req, res) => res.json({ items: (await SavedView.find({ userId: req.userId }).sort({ name: 1 }).lean()).map(view) }));

views.post('/', async (req, res) => {
  const body = parse(z.object({ name, query: z.string().max(1000) }), req.body);
  if ((await SavedView.countDocuments({ userId: req.userId })) >= 30) throw new ApiError(400, 'TOO_MANY', 'You can keep up to 30 views.');
  if (await SavedView.exists({ userId: req.userId, name: body.name })) throw new ApiError(409, 'NAME_TAKEN', 'You already have a view with this name.');
  res.status(201).json(view(await SavedView.create({ ...body, userId: req.userId })));
});

views.patch('/:id', async (req, res) => {
  const body = parse(z.object({ name: name.optional(), isDefault: z.boolean().optional() }), req.body);
  const saved = await SavedView.findOne({ _id: req.params.id, userId: req.userId });
  if (!saved) throw notFound('This view');
  if (body.isDefault) await SavedView.updateMany({ userId: req.userId }, { $set: { isDefault: false } });
  saved.set(body);
  await saved.save();
  res.json(view(saved));
});

views.delete('/:id', async (req, res) => {
  const { deletedCount } = await SavedView.deleteOne({ _id: req.params.id, userId: req.userId });
  if (!deletedCount) throw notFound('This view');
  res.status(204).end();
});
