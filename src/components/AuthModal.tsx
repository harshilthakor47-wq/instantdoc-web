import { useState, useEffect, useRef, useCallback } from 'react';
import { Mail, Lock, Loader2, AlertCircle, X, CheckCircle2 } from 'lucide-react';
import { DocuPulseIcon } from '@/components/DocuPulseLogo';
import { supabase, getSignupAllowed, getTrialSettings, ensureGuestSession } from '@/lib/supabase';
import { getErrorMessage } from '@/utils/errorHandler';

const GOOGLE_CLIENT_ID = '863338258435-vijptbpb2a0pp6u12uvgnh5n4eei58o6.apps.googleusercontent.com';

type Mode = 'login' | 'signup';

interface AuthModalProps {
  isOpen: boolean;
  initialMode?: Mode;
  onClose?: () => void;
}

interface GoogleCredentialResponse {
  credential: string;
}

interface GoogleAccountsId {
  initialize: (config: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    auto_select: boolean;
    cancel_on_tap_outside: boolean;
  }) => void;
  renderButton: (
    element: HTMLElement,
    options: { theme: string; size: string; width: number; text: string }
  ) => void;
  cancel: () => void;
}

interface GoogleAccountsNamespace {
  accounts: { id: GoogleAccountsId };
}

declare global {
  interface Window {
    google?: GoogleAccountsNamespace;
  }
}

export default function AuthModal({ isOpen, initialMode = 'login', onClose }: AuthModalProps) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const googleBtnRef = useRef<HTMLDivElement>(null);
  const googleCallbackRef = useRef<((response: GoogleCredentialResponse) => void) | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const handleGoogleSignInCallback = useCallback(
    async (response: GoogleCredentialResponse) => {
      setError(null);
      setInfo(null);
      setGoogleLoading(true);
      try {
        const { data, error: tokenError } = await supabase.auth.signInWithIdToken({
          provider: 'google',
          token: response.credential,
        });
        if (tokenError) {
          throw tokenError;
        }
        if (data?.user) {
          const userEmail = data.user.email ?? '';
          const isAdmin = userEmail.toLowerCase() === 'harshilzala47@gmail.com';
          const trial = await getTrialSettings();
          const expiryDate = new Date(Date.now() + trial.validityDays * 24 * 60 * 60 * 1000).toISOString();
          await supabase.from('profiles').upsert({
            id: data.user.id,
            email: userEmail,
            role: isAdmin ? 'ADMIN' : 'USER',
            status: 'ACTIVE',
            credits_remaining: isAdmin ? 9999 : trial.defaultTrialCredits,
            credits_expires_at: isAdmin ? null : expiryDate,
          }, { onConflict: 'id' });
          setInfo(`Welcome, ${userEmail || 'there'}!`);
          setTimeout(() => {
            onCloseRef.current?.();
          }, 600);
        }
      } catch (err) {
        setError(getErrorMessage(err));
      } finally {
        setGoogleLoading(false);
      }
    },
    []
  );

  googleCallbackRef.current = handleGoogleSignInCallback;

  useEffect(() => {
    if (!isOpen) return;
    if (mode) {
      setMode(initialMode);
    }
  }, [isOpen, initialMode, mode]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const renderGoogleButton = () => {
      if (cancelled) return;
      const clientId = GOOGLE_CLIENT_ID;
      if (!window.google?.accounts?.id) {
        setTimeout(renderGoogleButton, 200);
        return;
      }
      if (!googleBtnRef.current) return;

      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: (resp: GoogleCredentialResponse) => googleCallbackRef.current?.(resp),
        auto_select: false,
        cancel_on_tap_outside: true,
      });

      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: 'outline',
        size: 'large',
        width: googleBtnRef.current.offsetWidth || 360,
        text: 'continue_with',
      });
    };

    const timer = setTimeout(renderGoogleButton, 100);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (window.google?.accounts?.id) {
        window.google.accounts.id.cancel();
      }
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);

    try {
      if (mode === 'signup') {
        if (password.length < 6) {
          throw new Error('PASSWORD_TOO_SHORT');
        }
        const allowed = await getSignupAllowed();
        if (!allowed) {
          throw new Error('SIGNUPS_DISABLED');
        }
        const { data: signUpData, error: signUpError } = await supabase.auth.signUp({ email, password });
        if (signUpError) {
          if (signUpError.message.toLowerCase().includes('already registered') || signUpError.message.toLowerCase().includes('already been registered')) {
            throw new Error('EMAIL_EXISTS');
          }
          throw signUpError;
        }
        if (signUpData?.user) {
          const isAdminEmail = email.toLowerCase() === 'harshilzala47@gmail.com';
          const trial = await getTrialSettings();
          const expiryDate = new Date(Date.now() + trial.validityDays * 24 * 60 * 60 * 1000).toISOString();
          await supabase.from('profiles').upsert({
            id: signUpData.user.id,
            email,
            role: isAdminEmail ? 'ADMIN' : 'USER',
            status: 'ACTIVE',
            credits_remaining: isAdminEmail ? 9999 : trial.defaultTrialCredits,
            credits_expires_at: isAdminEmail ? null : expiryDate,
          }, { onConflict: 'id' });
        }
        setInfo('Account created. It is now awaiting approval by the admin.');
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
        if (signInError) {
          if (signInError.message.toLowerCase().includes('invalid login credentials')) {
            throw new Error('INVALID_CREDENTIALS');
          }
          throw signInError;
        }
        onClose?.();
      }
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      let msg: string;
      if (code === 'INVALID_CREDENTIALS') {
        msg = 'Incorrect email or password. Please try again.';
      } else if (code === 'EMAIL_EXISTS') {
        msg = 'This email is already registered. Please sign in instead.';
      } else if (code === 'PASSWORD_TOO_SHORT') {
        msg = 'Password must be at least 6 characters long.';
      } else if (code === 'SIGNUPS_DISABLED') {
        msg = 'New signups are currently disabled. Please contact Harshil (harshilzala47@gmail.com) for access.';
      } else if (code.toLowerCase().includes('password') && code.toLowerCase().includes('6')) {
        msg = 'Password must be at least 6 characters long.';
      } else {
        msg = getErrorMessage(err);
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const switchMode = () => {
    setMode(mode === 'login' ? 'signup' : 'login');
    setError(null);
    setInfo(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm dark:bg-black/70">
      <div className="dp-float-in relative w-full max-w-md mx-4">
        <div className="rounded-2xl bg-white shadow-2xl dark:bg-slate-900/80 dark:backdrop-blur-md dark:border dark:border-slate-800/80">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <DocuPulseIcon size={40} />
              <div>
                <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">
                  {mode === 'login' ? 'Welcome back' : 'Create account'}
                </h2>
                <p className="text-xs text-slate-400 dark:text-slate-500">
                  {mode === 'login' ? 'Sign in to your DocuPlus account' : 'Start using DocuPlus in seconds'}
                </p>
              </div>
            </div>
            {onClose && (
              <button
                onClick={onClose}
                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-300"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>

          {/* Body */}
          <div className="px-6 py-6 dark:bg-transparent">
            {/* Google Sign-In via GIS */}
            <div className="flex w-full items-center justify-center">
              {googleLoading ? (
                <div className="flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                  <Loader2 className="h-5 w-5 animate-spin text-slate-400 dark:text-slate-500" />
                  Signing in with Google...
                </div>
              ) : null}
              <div
                id="google-signin-btn"
                ref={googleBtnRef}
                className={googleLoading ? 'hidden' : 'w-full flex justify-center'}
              />
            </div>

            {/* Divider */}
            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
              <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">Or continue with email</span>
              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
            </div>

            {/* Email / Password Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-600 dark:text-slate-300">Email</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-4 text-sm text-slate-700 outline-none transition-all placeholder:text-slate-300 focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:placeholder:text-slate-600 dark:focus:border-blue-500 dark:focus:ring-blue-900/30"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-600 dark:text-slate-300">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-4 text-sm text-slate-700 outline-none transition-all placeholder:text-slate-300 focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:placeholder:text-slate-600 dark:focus:border-blue-500 dark:focus:ring-blue-900/30"
                />
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 dark:border-red-900/50 dark:bg-red-900/20">
                <AlertCircle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-red-500 dark:text-red-400" />
                <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
              </div>
            )}

            {info && (
              <div className="flex items-start gap-2.5 rounded-xl border border-green-200 bg-green-50 px-4 py-3 dark:border-green-900/50 dark:bg-green-900/20">
                <CheckCircle2 className="mt-0.5 h-4.5 w-4.5 shrink-0 text-green-500 dark:text-green-400" />
                <p className="text-sm text-green-700 dark:text-green-300">{info}</p>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="dp-shimmer-btn flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:bg-blue-700 hover:shadow-lg hover:scale-[1.02] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:scale-100"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {mode === 'login' ? 'Signing in...' : 'Creating account...'}
                </>
              ) : (
                mode === 'login' ? 'Sign in' : 'Create account'
              )}
            </button>
          </form>
            <button
            type="button"
            disabled={loading}
            onClick={async () => {
              await supabase.auth.signInAnonymously();
            }}
            className="mt-3 flex w-full items-center justify-center rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Continue as Guest
          </button>
          </div>

          {/* Switch mode */}
          <div className="border-t border-slate-100 px-6 py-4 text-center dark:border-slate-800">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {mode === 'login' ? "Don't have an account?" : 'Already have an account?'}{' '}
              <button
                onClick={switchMode}
                className="font-semibold text-blue-600 transition-colors hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
              >
                {mode === 'login' ? 'Sign up' : 'Sign in'}
              </button>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
