import { ApiError } from '../lib/errors.js';
import { readToken } from '../lib/tokens.js';

export function requireAuth(req, res, next) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  try {
    if (scheme !== 'Bearer') throw new Error('missing');
    req.userId = readToken(token, 'access').sub;
  } catch {
    throw new ApiError(401, 'UNAUTHENTICATED', 'Log in to continue.');
  }
  next();
}
