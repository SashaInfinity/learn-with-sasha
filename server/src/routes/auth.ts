/**
 * Auth routes.
 *
 * login  -> proxy to FastAPI, set httpOnly cookie, return the user (no token in body)
 * me     -> resolve current user from the cookie
 * logout -> clear the cookie
 */
import { z } from 'zod';
import { asyncRouter } from '../lib/async-router.js';
import { config } from '../lib/config.js';
import { cookieOptions, proxyLogin, fetchMe, type CurrentUser } from '../lib/auth.js';

export const authRouter = asyncRouter();

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  // 6-digit TOTP code, sent on the second attempt after the backend answers
  // 401 "otp_required" for 2FA-enrolled admin accounts.
  otp_code: z
    .string()
    .regex(/^\d{6}$/)
    .optional(),
});

authRouter.post('/login', async (req, res) => {
  const parsed = LoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid request', details: parsed.error.flatten() });
    return;
  }

  let tokenResp;
  try {
    tokenResp = await proxyLogin(
      parsed.data.email,
      parsed.data.password,
      parsed.data.otp_code,
      req.ip
    );
  } catch (err) {
    const status = (err as Error & { status?: number }).status ?? 500;
    res.status(status).json({ error: (err as Error).message });
    return;
  }

  // Validate to get the canonical user shape (and confirm the token works)
  // BEFORE handing out a cookie — otherwise a token the LMS won't accept still
  // leaves the browser holding a session cookie and a `{ user: null }` body it
  // reads as a successful login.
  let me: CurrentUser | null;
  try {
    me = await fetchMe(tokenResp.access_token);
  } catch {
    me = null;
  }
  if (!me) {
    res.status(502).json({ error: 'Auth backend accepted the login but rejected the token' });
    return;
  }

  res.cookie(config.authCookieName, tokenResp.access_token, cookieOptions(req.hostname));
  res.json({ user: me });
});

authRouter.get('/me', async (req, res) => {
  const token = req.cookies?.[config.authCookieName] as string | undefined;
  // Anonymous visitor: answer 200 {user: null} instead of 401 — a 401 here
  // makes the browser's network layer log a console error on every first
  // visit, polluting devtools and error monitoring.
  if (!token) {
    res.json({ user: null });
    return;
  }
  const user: CurrentUser | null = await fetchMe(token);
  if (!user) {
    // Expired/invalid token: same quiet 200, and drop the dead cookie.
    res.clearCookie(config.authCookieName, cookieOptions(req.hostname));
    res.json({ user: null });
    return;
  }
  res.json({ user });
});

authRouter.post('/logout', (req, res) => {
  res.clearCookie(config.authCookieName, cookieOptions(req.hostname));
  res.json({ ok: true });
});
