import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { RefreshToken } from '../models/index.js';

export const keyedHash = (value) => crypto.createHmac('sha256', config.hashSecret).update(String(value)).digest('hex');

export const signAccess = (userId) =>
  jwt.sign({ sub: String(userId), use: 'access' }, config.jwtSecret, { expiresIn: config.accessTtlSeconds });

export function readToken(token, use) {
  const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
  if (payload.use !== use) throw new Error('wrong token type');
  return payload;
}

export const signSignupToken = (email) => jwt.sign({ email, use: 'signup' }, config.jwtSecret, { expiresIn: '15m' });

const COOKIE = 'kadam_refresh';
const cookieOptions = { httpOnly: true, sameSite: 'strict', secure: config.isProd, path: '/api/v1/auth' };

export async function issueRefresh(res, userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + config.refreshTtlDays * 86400_000);
  await RefreshToken.create({ userId, tokenHash: keyedHash(token), expiresAt });
  res.cookie(COOKIE, token, { ...cookieOptions, expires: expiresAt });
}

/** Each refresh token works once. Returns the user id, or null. */
export async function consumeRefresh(req) {
  const token = req.cookies?.[COOKIE];
  if (!token) return null;
  const row = await RefreshToken.findOneAndDelete({ tokenHash: keyedHash(token) });
  return row && row.expiresAt > new Date() ? row.userId : null;
}

export const clearRefresh = (res) => res.clearCookie(COOKIE, cookieOptions);
