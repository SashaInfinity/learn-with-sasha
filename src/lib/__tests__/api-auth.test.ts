/**
 * api.login must carry the TOTP code (second login attempt after the backend
 * answers 401 "otp_required") so 2FA-enrolled admins can sign in.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../api';

const fetchMock = vi.fn();
vi.stubGlobal('fetch', fetchMock);

const user = { id: 4, email: 'a@b.com' };

afterEach(() => fetchMock.mockReset());

function loginBody(): Record<string, unknown> {
  const [, init] = fetchMock.mock.calls[0];
  return JSON.parse(init.body);
}

describe('api.login', () => {
  it('sends otp_code when provided', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ user }), { status: 200 }));
    await api.login('a@b.com', 'pw', '123456');
    expect(loginBody()).toEqual({ email: 'a@b.com', password: 'pw', otp_code: '123456' });
  });

  it('omits otp_code for the first attempt (unchanged student flow)', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ user }), { status: 200 }));
    await api.login('a@b.com', 'pw');
    expect(loginBody()).toEqual({ email: 'a@b.com', password: 'pw' });
  });

  it('throws an error carrying status 401 and the otp_required detail', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ error: 'otp_required' }), { status: 401 }),
    );
    await expect(api.login('a@b.com', 'pw')).rejects.toMatchObject({
      message: 'otp_required',
      status: 401,
    });
  });
});
