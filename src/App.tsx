import { useState, useEffect, useRef } from 'react';
import {
  LogOut,
  ChevronDown,
  User,
  Scale,
  Shield,
  AlertCircle,
  LandPlot,
  FileText,
  Sparkles,
  Megaphone,
  X,
} from 'lucide-react';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import {
  supabase,
  UserProfile,
  fetchUserProfile,
  isAdminEmail,
  creditsLabel,
  isCreditsExpired,
  isDailyLimitReached,
  getEffectiveDailyUsed,
  getPlatformSettings,
  AppPlatformSettings,
  ensureGuestSession,
} from '@/lib/supabase';
import AuthModal from '@/components/AuthModal';
import AdvocateOCR from '@/components/AdvocateOCR';
import LandRecords from '@/components/LandRecords';
import AdminDashboard from '@/components/AdminDashboard';
import LegalFooter from '@/components/LegalFooter';
import LegalModal from '@/components/LegalModal';
import TemplatesPage from '@/components/TemplatesPage';
import PricingModal from '@/components/PricingModal';
import DocuPulseLogo, { DocuPulseIcon } from '@/components/DocuPulseLogo';
import ThemeToggle from '@/components/ThemeToggle';
import { useTheme } from '@/hooks/useTheme';
import { getPlanSettings, fetchPlanSettingsFromDB, type PlanSettings } from '@/lib/planSettings';
import { useProcessingLock, type ActiveTaskLocation } from '@/lib/processingLock';
import ProcessingBanner from '@/components/ProcessingBanner';

type AppMode = 'advocate' | 'land';
type PageView = 'app' | 'templates';

export default function App() {
  const { theme, setTheme } = useTheme();
  const [user, setUser] = useState<SupabaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'signup'>('login');
  const [adminOpen, setAdminOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [mode, setMode] = useState<AppMode>('advocate');
  const [page, setPage] = useState<PageView>('app');
  const [legalModal, setLegalModal] = useState<'privacy' | 'terms' | null>(null);
  const [pricingOpen, setPricingOpen] = useState(false);
  const [planSettings, setPlanSettings] = useState<PlanSettings>(getPlanSettings);
  const { state: processingState } = useProcessingLock();
  const profileRef = useRef<HTMLDivElement>(null);
  const [platform, setPlatform] = useState<AppPlatformSettings>({
    payments_enabled: false,
    notice_text: '',
    notice_active: false,
  });
  const [noticeDismissed, setNoticeDismissed] = useState(false);

  useEffect(() => {
    let active = true;
    getPlatformSettings().then((s) => {
      if (active) setPlatform(s);
    });
    fetchPlanSettingsFromDB().then((ps) => {
      if (active) setPlanSettings(ps);
    });
    const channel = supabase
      .channel('app_settings_changes')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'app_settings' }, (payload) => {
        if (!active) return;
        const n = payload.new as Partial<AppPlatformSettings>;
        setPlatform((prev) => ({
          payments_enabled: n.payments_enabled ?? prev.payments_enabled,
          notice_text: n.notice_text ?? prev.notice_text,
          notice_active: n.notice_active ?? prev.notice_active,
        }));
        fetchPlanSettingsFromDB().then((ps) => {
          if (active) setPlanSettings(ps);
        });
        setNoticeDismissed(false);
      })
      .subscribe();
    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    ensureGuestSession().then((session) => {
      setUser(session?.user ?? null);
      setAuthReady(true);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      (async () => {
        setUser(session?.user ?? null);
        if (session?.user && !session.user.is_anonymous && !session.user.email?.toLowerCase().endsWith('@guest.local')) {
          setAuthModalOpen(false);
        }
      })();
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) {
      setProfile(null);
      return;
    }
    fetchUserProfile(user.id).then(setProfile);
  }, [user]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const onPlanChange = () => setPlanSettings(getPlanSettings());
    window.addEventListener('docuplus-plan-settings-changed', onPlanChange);
    return () => window.removeEventListener('docuplus-plan-settings-changed', onPlanChange);
  }, []);

  const isAdminUser = isAdminEmail(user?.email) || profile?.role === 'ADMIN';

  const isGuestUser = Boolean(
    user?.is_anonymous || user?.email?.toLowerCase().endsWith('@guest.local')
  );

  const isActivePlusUser =
    !isAdminUser &&
    profile?.plan_tier === 'PAID' &&
    profile?.status === 'ACTIVE' &&
    profile.credits_remaining > 0 &&
    !isCreditsExpired(profile.credits_expires_at);

  const canProcess = (): boolean => {
    if (!authReady) return false;
    if (!user) return false;
    if (isAdminUser) return true;
    const p = profile;
    if (!p) return false;
    if (p.status === 'PENDING' || p.status === 'BLOCKED') return false;
    if (p.credits_remaining <= 0) return false;
    if (isCreditsExpired(p.credits_expires_at)) return false;
    if (isDailyLimitReached(p)) return false;
    return true;
  };

  const guardMessage = (): string | null => {
    if (!authReady) return null;
    if (!user) return 'Please log in to process documents.';
    if (isAdminUser) return null;
    if (!profile) return 'Please log in to process documents.';
    if (profile.status === 'PENDING') return 'Account pending admin approval.';
    if (profile.status === 'BLOCKED')
      return 'Your account has been blocked. Please contact harshilzala47@gmail.com.';
    if (profile.credits_remaining <= 0)
      return '0 credits remaining. Upgrade to Plus or contact harshilzala47@gmail.com for access.';
    if (isCreditsExpired(profile.credits_expires_at))
      return 'Your plan validity has expired. Click Upgrade to Plus to unlock immediately.';
    if (isDailyLimitReached(profile)) {
      const cap = profile.daily_limit ?? 0;
      const used = getEffectiveDailyUsed(profile);
      return `Daily file limit reached (${used}/${cap} files used today). Upgrade to Plus for higher limits or try again tomorrow.`;
    }
    return null;
  };

  const refreshProfile = async () => {
    if (user) {
      const p = await fetchUserProfile(user.id);
      setProfile(p);
    }
  };

  const handleLogout = async () => {
    setProfileOpen(false);
    setProfile(null);
    setUser(null);
    try {
      await supabase.auth.signOut({ scope: 'local' });
      Object.keys(localStorage)
        .filter((k) => k.startsWith('sb-') && k.endsWith('-auth-token'))
        .forEach((k) => localStorage.removeItem(k));
    } catch {
      // ignore sign-out errors
    }
  };

  const openAuth = (m: 'login' | 'signup') => {
    setAuthModalMode(m);
    setAuthModalOpen(true);
  };

  const handleNavigateToActive = () => {
    const loc = processingState.activeLocation as ActiveTaskLocation | null;
    if (loc === 'advocate') {
      setPage('app');
      setMode('advocate');
    } else if (loc === 'land') {
      setPage('app');
      setMode('land');
    } else if (loc === 'templates') {
      setPage('templates');
    }
  };

  const guardMsg = guardMessage();
  const showNotice = platform.notice_active && platform.notice_text.trim().length > 0 && !noticeDismissed;

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <DocuPulseIcon size={48} />
      </div>
    );
  }

  if (!user) {
    return (
      <>
        {showNotice && (
          <div className="sticky top-0 z-50 flex items-center gap-3 border-b border-amber-300 bg-amber-50 px-4 py-2.5 dark:border-amber-700 dark:bg-amber-950/80">
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-amber-200 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-amber-800 dark:bg-amber-900 dark:text-amber-200">
              <Megaphone className="h-3 w-3" /> System Notice
            </span>
            <p className="flex-1 truncate text-sm font-medium text-amber-900 dark:text-amber-100">
              {platform.notice_text}
            </p>
            <button
              onClick={() => setNoticeDismissed(true)}
              className="shrink-0 rounded-md p-1 text-amber-700 transition-colors hover:bg-amber-100 dark:text-amber-300 dark:hover:bg-amber-900/60"
              aria-label="Dismiss notice"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-slate-50 to-blue-50/30 px-4 dark:bg-gradient-to-br dark:from-slate-950 dark:to-slate-900">
          <div className="absolute right-4 top-4 z-20">
            <ThemeToggle theme={theme} setTheme={setTheme} />
          </div>
          <div
            className="dp-glow pointer-events-none absolute left-1/2 top-1/2 h-[500px] w-[500px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl"
            style={{
              background:
                'radial-gradient(circle, rgba(6,182,212,0.5) 0%, rgba(79,70,229,0.3) 50%, transparent 70%)',
            }}
          />
          <div className="dp-float-in dp-float-hover relative z-10 flex flex-col items-center rounded-3xl border border-slate-200/80 bg-white/70 px-10 py-12 shadow-xl backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/60">
            <DocuPulseLogo size={56} className="mb-5" />
            <h1 className="bg-gradient-to-r from-slate-800 via-slate-700 to-blue-600 bg-clip-text text-3xl font-bold tracking-tight text-transparent dark:from-white dark:via-slate-100 dark:to-cyan-400">
              DocuPlus
            </h1>
            <p className="mt-2 max-w-sm text-sm text-slate-500 dark:text-slate-400">
              Complete your long hours task into seconds. Sign in to draft, process, and analyze legal documents
              instantly.
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <button
                onClick={() => openAuth('login')}
                className="dp-shimmer-btn rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:scale-[1.02] hover:bg-blue-700 hover:shadow-lg active:scale-[0.98]"
              >
                Sign in
              </button>
              <button
                onClick={() => openAuth('signup')}
                className="rounded-xl border border-slate-200 bg-white px-6 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition-all duration-200 hover:scale-[1.02] hover:border-blue-300 hover:text-blue-600 active:scale-[0.98] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-blue-500"
              >
                Sign up
              </button>
              <button
                type="button"
                onClick={async () => {
                  const session = await ensureGuestSession();
                  if (session?.user) {
                    setUser(session.user);
                  } else {
                    openAuth('login');
                  }
                }}
                className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50/80 px-6 py-2.5 text-sm font-semibold text-slate-700 transition-all duration-200 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Continue as Guest
              </button>
            </div>
          </div>
        </div>
        <AuthModal isOpen={authModalOpen} initialMode={authModalMode} onClose={() => setAuthModalOpen(false)} />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {showNotice && (
        <div className="sticky top-0 z-50 flex items-center gap-3 border-b border-amber-300 bg-amber-50 px-4 py-2.5 dark:border-amber-700 dark:bg-amber-950/80">
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-amber-200 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-amber-800 dark:bg-amber-900 dark:text-amber-200">
            <Megaphone className="h-3 w-3" /> System Notice
          </span>
          <p className="flex-1 truncate text-sm font-medium text-amber-900 dark:text-amber-100">
            {platform.notice_text}
          </p>
          <button
            onClick={() => setNoticeDismissed(true)}
            className="shrink-0 rounded-md p-1 text-amber-700 transition-colors hover:bg-amber-100 dark:text-amber-300 dark:hover:bg-amber-900/60"
            aria-label="Dismiss notice"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/80 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/80">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
          {/* Left: Brand */}
          <a
            href="/"
            onClick={() => setPage('app')}
            className="flex items-center gap-2.5 transition-opacity hover:opacity-90"
          >
            <DocuPulseLogo size={32} />
            <div className="hidden sm:block">
              <span className="text-sm font-bold text-slate-800 dark:text-slate-100">DocuPlus</span>
              <span className="ml-1 text-xs text-slate-400 dark:text-slate-500">/ instantdoc.in</span>
            </div>
          </a>

          {/* Center: Navigation */}
          <nav className="hidden items-center gap-1 md:flex">
            <button
              onClick={() => {
                setPage('app');
                setMode('advocate');
              }}
              className={`rounded-lg px-4 py-2 text-sm font-semibold transition-all duration-200 ${
                page === 'app' && mode === 'advocate'
                  ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100'
                  : 'text-slate-500 hover:bg-slate-100/70 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-200'
              }`}
            >
              Drafting
            </button>
            <button
              onClick={() => {
                setPage('app');
                setMode('land');
              }}
              className={`rounded-lg px-4 py-2 text-sm font-semibold transition-all duration-200 ${
                page === 'app' && mode === 'land'
                  ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100'
                  : 'text-slate-500 hover:bg-slate-100/70 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-200'
              }`}
            >
              7/12 & Title Search
            </button>
            <button
              onClick={() => setPage('templates')}
              className={`rounded-lg px-4 py-2 text-sm font-semibold transition-all duration-200 ${
                page === 'templates'
                  ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100'
                  : 'text-slate-500 hover:bg-slate-100/70 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-200'
              }`}
            >
              Templates
            </button>
          </nav>

          {/* Right: Actions */}
          <div className="flex items-center gap-2 sm:gap-2.5">
            {isActivePlusUser ? (
              <button
                onClick={() => setPricingOpen(true)}
                className="flex items-center gap-1.5 rounded-xl border border-amber-300/70 bg-gradient-to-r from-amber-500 to-orange-500 px-3.5 py-2 text-sm font-bold text-white shadow-md shadow-amber-500/20 transition-all duration-200 hover:scale-[1.03] active:scale-95 sm:px-4"
                title="Active DocuPlus Plus Subscription"
              >
                <Sparkles className="h-4 w-4" />
                <span>Plus</span>
              </button>
            ) : (
              <button
                onClick={() => setPricingOpen(true)}
                className="dp-shimmer-btn flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-3.5 py-2 text-sm font-bold text-white shadow-md shadow-indigo-500/20 transition-all duration-200 hover:scale-[1.04] hover:shadow-lg hover:shadow-indigo-500/30 active:scale-95 sm:px-4"
              >
                <Sparkles className="h-4 w-4" />
                <span className="hidden sm:inline">Upgrade to Plus</span>
                <span className="sm:hidden">Plus</span>
              </button>
            )}

            <ThemeToggle theme={theme} setTheme={setTheme} />

            {isAdminUser && (
              <button
                onClick={() => setAdminOpen(true)}
                className="flex items-center gap-1.5 rounded-xl bg-slate-800 px-3 py-2 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:scale-[1.02] hover:bg-slate-900 active:scale-95 dark:bg-slate-700 dark:hover:bg-slate-600"
              >
                <Shield className="h-4 w-4" />
                <span className="hidden lg:inline">Admin</span>
              </button>
            )}

            <div ref={profileRef} className="relative">
              <button
                onClick={() => setProfileOpen(!profileOpen)}
                className="flex items-center gap-2 rounded-xl bg-slate-100 px-2.5 py-2 text-sm font-medium text-slate-600 transition-all duration-200 hover:bg-slate-200 active:scale-95 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 text-xs font-bold text-white shadow-sm">
                  {user.email?.[0]?.toUpperCase() || 'U'}
                </div>
                <span className="hidden max-w-[120px] truncate text-slate-700 lg:inline dark:text-slate-200">
                  {user.email}
                </span>
                {!isAdminUser && profile && (
                  <span
                    className={`hidden rounded px-1.5 py-0.5 text-[10px] font-bold md:inline ${
                      profile.credits_remaining >= 9999
                        ? 'bg-slate-800 text-white dark:bg-slate-600'
                        : profile.credits_remaining === 0
                          ? 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400'
                          : 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400'
                    }`}
                  >
                    {creditsLabel(profile.credits_remaining)} {profile.credits_remaining >= 9999 ? '' : 'cr'}
                  </span>
                )}
                <ChevronDown
                  className={`h-4 w-4 text-slate-400 transition-transform dark:text-slate-500 ${
                    profileOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {profileOpen && (
                <div className="absolute right-0 top-full mt-2 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
                  <div className="border-b border-slate-100 px-4 py-3 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <User className="h-4 w-4 text-slate-400 dark:text-slate-500" />
                      <span className="text-xs font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500">
                        Account
                      </span>
                    </div>
                    <p className="mt-1.5 truncate text-sm font-semibold text-slate-700 dark:text-slate-200">
                      {user.email}
                    </p>
                    {profile && (
                      <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                        {profile.role === 'ADMIN'
                          ? 'Administrator'
                          : `${profile.plan_tier === 'PAID' ? 'Plus' : 'Free'} • Credits: ${creditsLabel(
                              profile.credits_remaining
                            )}`}
                      </p>
                    )}
                  </div>
                  {isAdminUser && (
                    <button
                      onClick={() => {
                        setProfileOpen(false);
                        setAdminOpen(true);
                      }}
                      className="flex w-full items-center gap-2.5 px-4 py-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Shield className="h-4 w-4" /> Admin Dashboard
                    </button>
                  )}
                  <button
                    onClick={() => {
                      setProfileOpen(false);
                      setPricingOpen(true);
                    }}
                    className="flex w-full items-center gap-2.5 px-4 py-3 text-sm font-medium text-indigo-600 transition-colors hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-900/20"
                  >
                    <Sparkles className="h-4 w-4" /> {isActivePlusUser ? 'Plus Plan Active' : 'Upgrade to Plus'}
                  </button>
                  {isGuestUser && (
                    <button
                      onClick={() => {
                        setProfileOpen(false);
                        openAuth('login');
                      }}
                      className="flex w-full items-center gap-2.5 px-4 py-3 text-sm font-medium text-blue-600 transition-colors hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-900/20"
                    >
                      <User className="h-4 w-4" /> Continue with Google
                    </button>
                  )}
                  <button
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2.5 px-4 py-3 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 dark:hover:bg-red-900/20"
                  >
                    <LogOut className="h-4 w-4" /> Log out
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Mobile nav */}
      <div className="mx-auto max-w-7xl px-4 pt-4 sm:px-6 md:hidden lg:px-8">
        <div className="flex items-center rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80">
          <button
            onClick={() => {
              setPage('app');
              setMode('advocate');
            }}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all duration-200 ${
              page === 'app' && mode === 'advocate'
                ? 'bg-white text-amber-700 shadow-sm dark:bg-slate-700 dark:text-amber-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Scale className="h-3.5 w-3.5" /> Drafting
          </button>
          <button
            onClick={() => {
              setPage('app');
              setMode('land');
            }}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all duration-200 ${
              page === 'app' && mode === 'land'
                ? 'bg-white text-emerald-700 shadow-sm dark:bg-slate-700 dark:text-emerald-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <LandPlot className="h-3.5 w-3.5" /> 7/12
          </button>
          <button
            onClick={() => setPage('templates')}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all duration-200 ${
              page === 'templates'
                ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-700 dark:text-indigo-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <FileText className="h-3.5 w-3.5" /> Templates
          </button>
        </div>
      </div>

      {page === 'templates' ? (
        <TemplatesPage
          profile={profile}
          onCreditUsed={refreshProfile}
          canProcess={canProcess()}
          guardMessage={guardMsg}
        />
      ) : (
        <main className="dp-slide-up mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          {guardMsg && !isAdminUser && (
            <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-900/50 dark:bg-amber-900/20">
              <AlertCircle className="h-4.5 w-4.5 mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <p className="text-sm text-amber-800 dark:text-amber-200">{guardMsg}</p>
            </div>
          )}

          {mode === 'advocate' ? (
            <AdvocateOCR
              profile={profile}
              onCreditUsed={refreshProfile}
              canProcess={canProcess()}
              guardMessage={guardMsg}
            />
          ) : (
            <LandRecords
              profile={profile}
              onCreditUsed={refreshProfile}
              canProcess={canProcess()}
              guardMessage={guardMsg}
            />
          )}
        </main>
      )}

      {isAdminUser && <AdminDashboard isOpen={adminOpen} onClose={() => setAdminOpen(false)} />}
      <PricingModal
        isOpen={pricingOpen}
        onClose={() => setPricingOpen(false)}
        userPlan={planSettings}
        paymentsEnabled={platform.payments_enabled}
        userEmail={user.email}
        isGuest={isGuestUser}
        isAlreadyPlus={isActivePlusUser}
        expiresAt={profile?.credits_expires_at}
        onRequireAuth={() => {
          setPricingOpen(false);
          openAuth('signup');
        }}
        onOpenGoogleAuth={() => {
          setPricingOpen(false);
          openAuth('login');
        }}
        onPaymentSuccess={refreshProfile}
      />
      <AuthModal isOpen={authModalOpen} initialMode={authModalMode} onClose={() => setAuthModalOpen(false)} />
      <LegalFooter onOpenPrivacy={() => setLegalModal('privacy')} onOpenTerms={() => setLegalModal('terms')} />
      {legalModal && <LegalModal type={legalModal} onClose={() => setLegalModal(null)} />}
      <ProcessingBanner onNavigate={handleNavigateToActive} />
    </div>
  );
}