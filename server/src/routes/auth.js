import crypto from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { config } from '../config.js';
import { ApiError, parse } from '../lib/errors.js';
import { RateLimiter } from '../lib/limits.js';
import { canSendMail, sendCode } from '../lib/mail.js';
import { clearRefresh, consumeRefresh, issueRefresh, keyedHash, readToken, signAccess, signSignupToken } from '../lib/tokens.js';
import { AuthAttempt, AuthCode, User } from '../models/index.js';

export const auth = Router();

const limiter = new RateLimiter(5, 60_000);
const email = z.email('Enter an email address like name@example.com.').trim().toLowerCase().max(200);
const password = z.string().min(8, 'Use at least 8 characters for the password.').max(72, 'Use at most 72 characters for the password.');
export const publicUser = (u) => ({ id: String(u._id), email: u.email, displayName: u.displayName, homeArea: u.homeArea, bio: u.bio, weeklyGoalMinutes: u.weeklyGoalMinutes });

const reference = () => `KD-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

/** Runs an auth action. Every failure is logged and leaves with a reference the athlete can quote. */
function attempt(action, handler) {
  return async (req, res) => {
    const who = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const log = (outcome, ref = reference()) =>
      AuthAttempt.create({ reference: ref, action, outcome, emailHash: who && keyedHash(who), ipHash: keyedHash(req.ip) })
        .then(() => ref);
    try {
      // Development only: lets you see each recovery path without breaking anything.
      const forced = !config.isProd && req.get('x-simulate');
      if (forced === 'CHECK_FAILED') throw new ApiError(403, 'CHECK_FAILED', 'We could not confirm this browser.');
      if (forced === 'AUTH_UNAVAILABLE') throw new ApiError(503, 'AUTH_UNAVAILABLE', 'Sign-up and login are temporarily unavailable.');
      const wait = forced === 'RATE_LIMITED' ? 12 : limiter.take(`${action}:${who}:${req.ip}`);
      if (wait) throw new ApiError(429, 'RATE_LIMITED', 'Too many attempts in the last minute.', { retryAfter: wait });
      await handler(req, res);
      await log('OK').catch(() => {});
    } catch (err) {
      const error = err instanceof ApiError ? err : new ApiError(503, 'AUTH_UNAVAILABLE', 'Sign-up and login are temporarily unavailable.');
      if (error !== err) console.error(err);
      const ref = reference();
      await log(error.code, ref).catch(() => {});
      error.extra = { ...error.extra, reference: ref };
      throw error;
    }
  };
}

async function startSession(res, user, status = 200) {
  await issueRefresh(res, user._id);
  res.status(status).json({ accessToken: signAccess(user._id), user: publicUser(user) });
}

const signupSchema = z.object({
  email,
  password,
  displayName: z.string().trim().min(2, 'Enter the name other athletes will see.').max(60),
  signupToken: z.string().optional(),
});

auth.post('/signup', attempt('signup', async (req, res) => {
  const body = parse(signupSchema, req.body);
  if (body.signupToken) {
    let confirmed;
    try { confirmed = readToken(body.signupToken, 'signup'); } catch { /* handled below */ }
    if (confirmed?.email !== body.email) throw new ApiError(403, 'CHECK_FAILED', 'That email confirmation has expired.');
  }
  if (await User.exists({ email: body.email })) throw new ApiError(409, 'EMAIL_TAKEN', 'This email already has an account.');
  let user;
  try {
    user = await User.create({ email: body.email, displayName: body.displayName, passwordHash: await bcrypt.hash(body.password, 11) });
  } catch (err) {
    if (err.code === 11000) throw new ApiError(409, 'EMAIL_TAKEN', 'This email already has an account.');
    throw err;
  }
  await startSession(res, user, 201);
}));

// Compared against when the email is unknown, so both cases take the same time.
const decoyHash = bcrypt.hashSync(crypto.randomUUID(), 11);

auth.post('/login', attempt('login', async (req, res) => {
  const body = parse(z.object({ email, password: z.string().min(1, 'Enter your password.').max(72) }), req.body);
  const user = await User.findOne({ email: body.email });
  const ok = await bcrypt.compare(body.password, user?.passwordHash ?? decoyHash);
  if (!user || !ok) throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
  await startSession(res, user);
}));

auth.post('/codes', attempt('code', async (req, res) => {
  const body = parse(z.object({ email }), req.body);
  if (config.isProd && !canSendMail) throw new ApiError(503, 'CODES_UNAVAILABLE', 'Email codes are not available at the moment.');
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  const emailHash = keyedHash(body.email);
  await AuthCode.deleteMany({ emailHash });
  await AuthCode.create({ emailHash, codeHash: keyedHash(`${body.email}:${code}`), expiresAt: new Date(Date.now() + 10 * 60_000) });
  if (canSendMail) await sendCode(body.email, code);
  // Without an email service, development shows the code on screen so that the flow can be tried.
  res.status(202).json({ sent: true, ...(!config.isProd && !canSendMail && { devCode: code }) });
}));

auth.post('/codes/verify', attempt('verify', async (req, res) => {
  const body = parse(z.object({ email, code: z.string().regex(/^\d{6}$/, 'Enter the 6 digits from the email.') }), req.body);
  // The try is counted before comparing, so parallel guesses cannot share one attempt.
  const row = await AuthCode.findOneAndUpdate(
    { emailHash: keyedHash(body.email), expiresAt: { $gt: new Date() }, tries: { $lt: 5 } },
    { $inc: { tries: 1 } },
  );
  if (!row) throw new ApiError(401, 'CODE_EXPIRED', 'This code has expired or was tried too often. Ask for a new one.');
  if (row.codeHash !== keyedHash(`${body.email}:${body.code}`)) throw new ApiError(401, 'CODE_INCORRECT', 'That code does not match. Check the latest email.');
  await AuthCode.deleteOne({ _id: row._id });
  const user = await User.findOne({ email: body.email });
  if (user) return startSession(res, user);
  res.json({ signupToken: signSignupToken(body.email) });
}));

auth.post('/refresh', async (req, res) => {
  const userId = await consumeRefresh(req);
  const user = userId && (await User.findById(userId));
  if (!user) {
    clearRefresh(res);
    throw new ApiError(401, 'UNAUTHENTICATED', 'Log in to continue.');
  }
  await startSession(res, user);
});

auth.post('/logout', async (req, res) => {
  await consumeRefresh(req);
  clearRefresh(res);
  res.status(204).end();
});
