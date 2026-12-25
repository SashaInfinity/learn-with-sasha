/**
 * Client-side form validation. Mirrors the server's expectations so obvious
 * mistakes never cost a round-trip: a syntactically valid email, a non-empty
 * password, and (only when the backend has asked for 2FA) a 6-digit code.
 * Errors are per-field so the form can show them next to the input.
 */

/** Field -> message. A field absent from the result is valid. */
export type LoginErrors = Partial<Record<'email' | 'password' | 'otp', string>>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateLogin(
  email: string,
  password: string,
  otpRequired: boolean,
  otp: string,
): LoginErrors {
  const errors: LoginErrors = {};
  const trimmedEmail = email.trim();
  if (!trimmedEmail) {
    errors.email = 'Enter your email address.';
  } else if (!EMAIL_RE.test(trimmedEmail)) {
    errors.email = 'That email address doesn’t look right.';
  }
  if (!password) {
    errors.password = 'Enter your password.';
  }
  if (otpRequired && !/^\d{6}$/.test(otp)) {
    errors.otp = 'Enter the 6-digit code.';
  }
  return errors;
}
