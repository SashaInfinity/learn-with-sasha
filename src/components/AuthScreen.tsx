/**
 * Auth screen: email + password login against the shared sasha_lms account.
 *
 * The left column is registered as Sasha's anchor, so she sits inside the space
 * reserved for her instead of floating over the form. The card uses the same
 * original logo, fields and buttons as every other screen.
 */
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useVoice } from '../context/VoiceContext';
import { useSashaAnchor } from '../hooks/useSashaAnchor';
import { validateLogin } from '../lib/validation';
import Button from './ui/Button';
import { LogoMark } from './ui/Logo';
import { ArrowRightIcon, EyeIcon, EyeOffIcon } from './IconComponents';

export default function AuthScreen() {
  const { login, error, clearError, loading, otpRequired } = useAuth();
  const { setMood, speak, muted } = useVoice();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  // Field errors are only shown after the first submit attempt — validation
  // shouldn't scold while the student is still typing.
  const [showFieldErrors, setShowFieldErrors] = useState(false);
  const anchorRef = useRef<HTMLDivElement | null>(null);
  // min 0.1: the auth column's reserve box can be small enough that fitScale's
  // 0.3 default floor would clamp her scale up and overflow the box.
  useSashaAnchor(anchorRef, 'auth', { fillY: 0.92, min: 0.1, max: 1.6 });

  useEffect(() => {
    setMood('idle');
    return () => setMood('idle');
  }, [setMood]);

  useEffect(() => {
    if (error) {
      setMood('shake');
      const t = setTimeout(() => setMood('idle'), 700);
      return () => clearTimeout(t);
    }
  }, [error, setMood]);

  const fieldErrors = validateLogin(email, password, otpRequired, otp);

  const doSubmit = async () => {
    if (Object.keys(fieldErrors).length > 0) {
      setShowFieldErrors(true);
      setMood('shake');
      setTimeout(() => setMood('idle'), 700);
      return;
    }
    setSubmitting(true);
    setMood('thinking');
    try {
      await login(email.trim(), password, otpRequired ? otp : undefined);
      if (!muted) speak('Welcome back!');
    } catch {
      /* error surfaced via context */
    } finally {
      setSubmitting(false);
      setMood('idle');
    }
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void doSubmit();
  };

  const busy = submitting || loading;

  return (
    <div className="lws-auth">
      <div className="lws-auth-grid">
        {/* Sasha's column: greeting bubble above her anchor box. */}
        <div className="lws-auth-aside">
          <div className="lws-bubble lws-auth-bubble">
            <span className="text-sm font-semibold text-[color:var(--lws-ink-800)]">
              Sign in and let&apos;s begin.
            </span>
          </div>
          <div ref={anchorRef} className="lws-auth-anchor" aria-hidden />
        </div>

        <div className="lws-card-raised lws-auth-card">
          <div className="mb-8 text-center">
            <div className="flex justify-center mb-4">
              <LogoMark size={48} />
            </div>
            <h1 className="text-[26px] font-extrabold tracking-tight text-[color:var(--lws-ink)]">
              Welcome back
            </h1>
            <p className="text-sm text-[color:var(--lws-muted)] mt-1.5">
              Use your Sasha account to continue learning
            </p>
          </div>

          <form onSubmit={onSubmit} className="lws-auth-form" noValidate>
            <div className="lws-field">
              <input
                id="login-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                autoFocus
                placeholder=" "
                value={email}
                aria-invalid={showFieldErrors && !!fieldErrors.email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) clearError();
                }}
              />
              <label htmlFor="login-email">Email address</label>
            </div>
            {showFieldErrors && fieldErrors.email && (
              <p className="lws-field-error" role="alert">
                {fieldErrors.email}
              </p>
            )}

            <div className="lws-field lws-field-password">
              <input
                id="login-password"
                name="password"
                type={showPwd ? 'text' : 'password'}
                autoComplete="current-password"
                required
                placeholder=" "
                value={password}
                aria-invalid={showFieldErrors && !!fieldErrors.password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) clearError();
                }}
              />
              <label htmlFor="login-password">Password</label>
              <button
                type="button"
                className="lws-field-toggle"
                onClick={() => setShowPwd((s) => !s)}
                aria-label={showPwd ? 'Hide password' : 'Show password'}
                aria-pressed={showPwd}
                aria-controls="login-password"
                tabIndex={0}
              >
                {showPwd ? (
                  <EyeOffIcon width={18} height={18} />
                ) : (
                  <EyeIcon width={18} height={18} />
                )}
              </button>
            </div>
            {showFieldErrors && fieldErrors.password && (
              <p className="lws-field-error" role="alert">
                {fieldErrors.password}
              </p>
            )}

            {otpRequired && (
              <div className="lws-field">
                <input
                  id="login-otp"
                  name="otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  required
                  minLength={6}
                  maxLength={6}
                  pattern="\d{6}"
                  placeholder=" "
                  aria-describedby="login-otp-hint"
                  value={otp}
                  onChange={(e) => {
                    setOtp(e.target.value.replace(/\D/g, '').slice(0, 6));
                    if (error) clearError();
                  }}
                />
                <label htmlFor="login-otp">Authenticator code</label>
                <p
                  id="login-otp-hint"
                  className="text-xs text-[color:var(--lws-muted)] mt-1.5 px-1"
                >
                  6-digit code from your authenticator app
                </p>
              </div>
            )}
            {otpRequired && showFieldErrors && fieldErrors.otp && (
              <p className="lws-field-error" role="alert">
                {fieldErrors.otp}
              </p>
            )}

            <div className="lws-auth-forgot">
              <a
                href="https://sashainfinity.com/forgot-password"
                target="_blank"
                rel="noreferrer"
              >
                Forgot password?
              </a>
            </div>

            {error && (
              <p role="alert" className="lws-alert">
                {error}
              </p>
            )}

            <Button type="submit" variant="primary" size="lg" block disabled={busy}>
              {busy && (
                <span
                  className="lws-voice-spinner"
                  aria-hidden
                  style={{ width: 16, height: 16 }}
                />
              )}
              {busy ? 'Signing in…' : 'Sign In'}
              {!busy && (
                <ArrowRightIcon width={16} height={16} className="lws-btn-arrow" />
              )}
            </Button>
          </form>

          <p className="lws-auth-footer">
            Don&apos;t have an account?{' '}
            <a href="https://sashainfinity.com" target="_blank" rel="noreferrer">
              Create one on sashainfinity.com
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
