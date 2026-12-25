/**
 * proxyLogin must forward the 6-digit TOTP code to the FastAPI backend so
 * 2FA-enrolled admin accounts can sign in through learn-with-sasha.
 *
 * Backend contract (sasha_lms schemas/auth.py LoginRequest):
 *   { email, password, otp_code?: string }  — 401 {"detail":"otp_required"}
 *   when the account has 2FA enabled and no code was supplied.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

const fetchMock = vi.fn();

vi.mock('../config.js', () => ({
  config: { authBackendUrl: 'http://backend.test/api/v1' },
}));

vi.stubGlobal('fetch', fetchMock);

import { proxyLogin } from '../auth.js';

const okToken = {
  access_token: 'tok',
  token_type: 'bearer',
  expires_in: 1800,
};

afterEach(() => {
  fetchMock.mockReset();
});

function lastBody(): Record<string, unknown> {
  return JSON.parse(fetchMock.mock.calls[0][1].body);
}

describe('proxyLogin', () => {
  it('sends otp_code when provided', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(okToken), { status: 200 }));
    await proxyLogin('a@b.com', 'pw', '123456');
    expect(lastBody()).toEqual({ email: 'a@b.com', password: 'pw', otp_code: '123456' });
  });

  it('omits otp_code when not provided (student login unchanged)', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(okToken), { status: 200 }));
    await proxyLogin('a@b.com', 'pw');
    expect(lastBody()).toEqual({ email: 'a@b.com', password: 'pw' });
  });

  it('surfaces the otp_required detail from a 401', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ detail: 'otp_required' }), { status: 401 })
    );
    await expect(proxyLogin('a@b.com', 'pw', '000000')).rejects.toMatchObject({
      message: 'otp_required',
      status: 401,
    });
  });

  it('forwards the client IP so the backend rate-limits per user, not per proxy', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(okToken), { status: 200 }));
    await proxyLogin('a@b.com', 'pw', undefined, '203.0.113.7');
    const [, init] = fetchMock.mock.calls[0];
    expect(init.headers['X-Forwarded-For']).toBe('203.0.113.7');
  });

  it('omits X-Forwarded-For when no client IP is known', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(okToken), { status: 200 }));
    await proxyLogin('a@b.com', 'pw');
    const [, init] = fetchMock.mock.calls[0];
    expect(init.headers['X-Forwarded-For']).toBeUndefined();
  });
});
