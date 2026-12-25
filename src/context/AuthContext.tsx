/**
 * Auth context: holds the current user (or null) and exposes login/logout.
 *
 * On mount it calls GET /auth/me to restore an existing cookie session, so a
 * page refresh keeps the student signed in. The JWT stays in the httpOnly
 * cookie and is never read by JS.
 */
import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from 'react';
import type { CurrentUser } from '../types';
import { api } from '../lib/api';

interface AuthState {
  user: CurrentUser | null;
  loading: boolean; // initial session check in flight
  error: string | null;
  otpRequired: boolean; // backend asked for a TOTP code (2FA admin account)
}

interface AuthContextValue extends AuthState {
  login: (email: string, password: string, otpCode?: string) => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/**
 * Map a failed login to the next error/OTP state.
 *
 * The sasha_lms backend answers 401 "otp_required" for 2FA-enrolled admin
 * accounts; a wrong TOTP code comes back as a plain message with no marker.
 * Once OTP mode starts it stays on (wrong code keeps the field up) until a
 * login succeeds or a different account-level failure occurs.
 */
export function mapLoginError(
  err: unknown,
  wasOtpRequired: boolean,
): { error: string; otpRequired: boolean } {
  const message = err instanceof Error ? err.message : 'Login failed';
  if (message === 'otp_required') {
    return {
      error: 'Enter the 6-digit code from your authenticator app.',
      otpRequired: true,
    };
  }
  return { error: message, otpRequired: wasOtpRequired };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    loading: true,
    error: null,
    otpRequired: false,
  });

  // Restore session on mount.
  useEffect(() => {
    let cancelled = false;
    api
      .me()
      .then((user) => {
        if (!cancelled)
          setState({ user, loading: false, error: null, otpRequired: false });
      })
      .catch(() => {
        // network error or 401 — treat as logged out
        if (!cancelled)
          setState({ user: null, loading: false, error: null, otpRequired: false });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (email: string, password: string, otpCode?: string) => {
    // Keep `loading` reserved for the initial session check so AppShell does
    // not unmount AuthScreen (wiping form inputs/errors) during sign-in.
    setState((s) => ({ ...s, error: null }));
    try {
      const { user } = await api.login(email, password, otpCode);
      setState({ user, loading: false, error: null, otpRequired: false });
    } catch (err) {
      // Updater form: this callback is memoised with [] deps, so reading
      // `state` directly would capture a stale closure.
      setState((s) => ({
        user: null,
        loading: false,
        ...mapLoginError(err, s.otpRequired),
      }));
      throw err;
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } finally {
      setState({ user: null, loading: false, error: null, otpRequired: false });
    }
  }, []);

  const clearError = useCallback(() => {
    setState((s) => ({ ...s, error: null }));
  }, []);

  return (
    <AuthContext.Provider value={{ ...state, login, logout, clearError }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an <AuthProvider>');
  return ctx;
}
