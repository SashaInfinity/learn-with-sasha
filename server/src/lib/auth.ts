/**
 * Auth: proxy to the existing sasha_lms FastAPI backend.
 *
 * - login: forwards {email,password} to AUTH_BACKEND_URL/auth/login, then sets
 *   the returned access_token in an httpOnly cookie (the token never reaches
 *   browser JS).
 * - requireAuth middleware: reads the cookie, calls AUTH_BACKEND_URL/auth/me to
 *   validate the token and resolve the current user. We validate remotely so we
 *   don't need to share the backend's SECRET_KEY or know its hashing scheme.
 */
import type { NextFunction, Request, Response } from 'express';
import { config } from './config.js';

export interface CurrentUser {
  id: number;
  email: string;
  username: string;
  display_name: string;
  role: string;
  status: string;
}

/** Cookie options for the auth token (httpOnly, Secure in prod, SameSite=lax). */
export function cookieOptions(hostname?: string) {
  const isLocalHost =
    hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
  const useProdCookie = config.isProd && !isLocalHost;
  const opts: {
    httpOnly: true;
    secure: boolean;
    sameSite: 'lax';
    path: '/';
    maxAge: number;
    domain?: string;
  } = {
    httpOnly: true,
    secure: useProdCookie,
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days; refresh handled by FastAPI
  };
  // Only pin a domain in production (where frontend + API share a parent
  // domain). On localhost/dev, omit it so the cookie takes the request host —
  // otherwise hitting 127.0.0.1 or localhost with a prod domain gets rejected.
  if (useProdCookie && config.cookieDomain) {
    opts.domain = config.cookieDomain;
  }
  return opts;
}

/** Forward login to the FastAPI backend. Returns the parsed TokenResponse.
 *
 * `otpCode` carries the 6-digit TOTP code on the second attempt after the
 * backend answered 401 "otp_required" (2FA-enrolled admin accounts). */
export async function proxyLogin(
  email: string,
  password: string,
  otpCode?: string,
  clientIp?: string
) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  // The backend rate-limits logins per client IP. Without this header every
  // site login shares the proxy's own IP — 5 wrong passwords from ANY user
  // would lock out ALL users for an hour.
  if (clientIp) headers['X-Forwarded-For'] = clientIp;
  let res: globalThis.Response;
  try {
    res = await fetch(`${config.authBackendUrl}/auth/login`, {
      method: 'POST',
      headers,
      body: JSON.stringify(
        otpCode ? { email, password, otp_code: otpCode } : { email, password }
      ),
    });
  } catch {
    const err = new Error('Auth backend unreachable') as Error & { status: number };
    err.status = 502;
    throw err;
  }
  if (!res.ok) {
    const detail = await safeErrorDetail(res);
    const err = new Error(detail) as Error & { status: number };
    err.status = res.status;
    throw err;
  }
  return (await res.json()) as {
    access_token: string;
    refresh_token?: string;
    token_type: string;
    expires_in: number;
    user: unknown;
  };
}

/** Validate a bearer token by calling /auth/me on the FastAPI backend. */
export async function fetchMe(token: string): Promise<CurrentUser | null> {
  try {
    const res = await fetch(`${config.authBackendUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const user = (await res.json()) as Partial<CurrentUser>;
    if (typeof user.id !== 'number') return null;
    return {
      id: user.id,
      email: user.email ?? '',
      username: user.username ?? '',
      display_name: user.display_name ?? '',
      role: user.role ?? 'student',
      status: user.status ?? 'active',
    };
  } catch {
    return null;
  }
}

/** Express middleware: require a valid session, attach req.user. */
export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token = req.cookies?.[config.authCookieName] as string | undefined;
  if (!token) {
    res.status(401).json({ error: 'Not authenticated' });
    return;
  }
  const user = await fetchMe(token);
  if (!user) {
    res.clearCookie(config.authCookieName, cookieOptions(req.hostname));
    res.status(401).json({ error: 'Session expired' });
    return;
  }
  req.user = user;
  next();
}

async function safeErrorDetail(res: globalThis.Response): Promise<string> {
  try {
    const body = (await res.json()) as { detail?: unknown };
    return typeof body?.detail === 'string' ? body.detail : JSON.stringify(body);
  } catch {
    return `Upstream error (${res.status})`;
  }
}
