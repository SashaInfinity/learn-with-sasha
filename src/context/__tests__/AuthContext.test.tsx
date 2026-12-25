/**
 * OTP login flow in AuthContext.
 *
 * mapLoginError is the pure decision core: the backend answers
 * 401 "otp_required" for 2FA-enrolled admin accounts, and a wrong code comes
 * back as a plain message ("Invalid authentication code…") with no marker —
 * once OTP mode starts it must stay on until login succeeds.
 *
 * The React wiring (state flips across two login() calls) is covered by
 * AuthScreen usage; mapLoginError keeps the decisions honest without
 * React-act timing.
 */
import { describe, expect, it } from 'vitest';
import { mapLoginError } from '../AuthContext';

const otpRequiredErr = Object.assign(new Error('otp_required'), { status: 401 });
const wrongCodeErr = Object.assign(
  new Error('Invalid authentication code. Please try again.'),
  { status: 401 },
);
const wrongPasswordErr = Object.assign(new Error('Incorrect password'), { status: 401 });

describe('mapLoginError', () => {
  it('flags otp_required and shows a human prompt, not the raw detail', () => {
    const next = mapLoginError(otpRequiredErr, false);
    expect(next).toEqual({
      error: 'Enter the 6-digit code from your authenticator app.',
      otpRequired: true,
    });
    expect(next.error).not.toContain('otp_required');
  });

  it('stays in OTP mode on a wrong code (401 without marker)', () => {
    const next = mapLoginError(wrongCodeErr, true);
    expect(next).toEqual({
      error: 'Invalid authentication code. Please try again.',
      otpRequired: true,
    });
  });

  it('stays in OTP mode on a retry that still lacks the code', () => {
    const next = mapLoginError(otpRequiredErr, true);
    expect(next.otpRequired).toBe(true);
    expect(next.error).toMatch(/authenticator/i);
  });

  it('plain wrong-password error does not enter OTP mode', () => {
    const next = mapLoginError(wrongPasswordErr, false);
    expect(next).toEqual({ error: 'Incorrect password', otpRequired: false });
  });

  it('non-Error rejections still surface a message', () => {
    const next = mapLoginError('boom', false);
    expect(next).toEqual({ error: 'Login failed', otpRequired: false });
  });
});
