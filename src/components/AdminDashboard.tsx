import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Shield,
  X,
  Loader2,
  CheckCircle2,
  Ban,
  RefreshCw,
  Users,
  ToggleLeft,
  ToggleRight,
  Inbox,
  CreditCard,
  Save,
  IndianRupee,
  Gauge,
  PencilLine,
  Megaphone,
  CreditCard as CardIcon,
  Crown,
  Gift,
} from 'lucide-react';
import {
  UserProfile,
  ProfileStatus,
  PlanTier,
  AppPlatformSettings,
  adminListProfiles,
  adminUpdateProfile,
  adminSetProfileCredits,
  adminSetSignupSetting,
  adminSetPaymentsEnabled,
  adminSetNotice,
  getSignupAllowed,
  getPlatformSettings,
  creditsDisplay,
  dailyUsageDisplay,
  isCreditsExpired,
} from '@/lib/supabase';
import {
  getPlanSettings,
  fetchPlanSettingsFromDB,
  savePlanSettingsToDB,
  type PlanSettings,
} from '@/lib/planSettings';

interface AdminDashboardProps {
  isOpen: boolean;
  onClose: () => void;
}

const CREDIT_OPTIONS: { label: string; value: number }[] = [
  { label: '10', value: 10 },
  { label: '25', value: 25 },
  { label: '50', value: 50 },
  { label: 'Unlimited', value: 9999 },
];

export default function AdminDashboard({ isOpen, onClose }: AdminDashboardProps) {
  const [isScrolling, setIsScrolling] = useState(false);
  const scrollTimerRef = useRef<number | null>(null);

  const handleModalScroll = () => {
    setIsScrolling(true);
    if (scrollTimerRef.current) window.clearTimeout(scrollTimerRef.current);
    scrollTimerRef.current = window.setTimeout(() => {
      setIsScrolling(false);
    }, 800);
  };

  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [signupsAllowed, setSignupsAllowed] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toggleBusy, setToggleBusy] = useState(false);
  const [planForm, setPlanForm] = useState<PlanSettings>(getPlanSettings);
  const [planSaved, setPlanSaved] = useState(false);
  const [planBusy, setPlanBusy] = useState(false);
  const [platform, setPlatform] = useState<AppPlatformSettings>({
    payments_enabled: false,
    notice_text: '',
    notice_active: false,
  });
  const [noticeInput, setNoticeInput] = useState('');
  const [noticeActive, setNoticeActive] = useState(false);
  const [paymentsBusy, setPaymentsBusy] = useState(false);
  const [noticeBusy, setNoticeBusy] = useState(false);
  const [noticeSaved, setNoticeSaved] = useState(false);
  const [manualCredits, setManualCredits] = useState<Record<string, string>>({});
  const [manualDays, setManualDays] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [list, dbPlan, allowed, plat] = await Promise.all([
        adminListProfiles(),
        fetchPlanSettingsFromDB(),
        getSignupAllowed(),
        getPlatformSettings(),
      ]);
      setPlanForm(dbPlan);
      setProfiles(list);
      setSignupsAllowed(allowed);
      setPlatform(plat);
      setNoticeInput(plat.notice_text);
      setNoticeActive(plat.notice_active);
    } catch {
      setProfiles([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) load();
  }, [isOpen, load]);

  if (!isOpen) return null;

  const update = async (profile: UserProfile, status: ProfileStatus, credits: number) => {
    setBusyId(profile.id);
    const ok = await adminUpdateProfile(profile.id, status, credits);
    if (ok) {
      setProfiles((prev) =>
        prev.map((p) => (p.id === profile.id ? { ...p, status, credits_remaining: credits } : p))
      );
    }
    setBusyId(null);
  };

  const resetUsage = async (profile: UserProfile) => {
    await setProfileCredits(
      profile,
      planForm.defaultTrialCredits || 150,
      planForm.validityDays || 15,
      'FREE',
      planForm.freeDailyLimit
    );
  };

  const setProfileCredits = async (
    profile: UserProfile,
    credits: number,
    days: number,
    planTier?: PlanTier,
    dailyLimit?: number
  ) => {
    setBusyId(profile.id);
    const ok = await adminSetProfileCredits(profile.id, credits, days, planTier, dailyLimit);
    if (ok) {
      const exp = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
      setProfiles((prev) =>
        prev.map((p) =>
          p.id === profile.id
            ? {
                ...p,
                credits_remaining: credits,
                credits_expires_at: credits >= 9999 ? null : exp,
                plan_tier: planTier ?? p.plan_tier,
                daily_limit: dailyLimit ?? p.daily_limit,
              }
            : p
        )
      );
    }
    setBusyId(null);
  };

  const grantPaidPlan = async (profile: UserProfile) => {
    await setProfileCredits(
      profile,
      planForm.paidCredits || 1500,
      planForm.paidValidityDays || 30,
      'PAID',
      planForm.paidDailyLimit
    );
  };

  const handleManualSet = async (profile: UserProfile) => {
    const creditsStr = manualCredits[profile.id] || '';
    const daysStr = manualDays[profile.id] || String(planForm.paidValidityDays || 30);
    const credits = parseInt(creditsStr, 10);
    const days = parseInt(daysStr, 10);
    if (isNaN(credits) || credits < 0) return;
    await setProfileCredits(profile, credits, isNaN(days) || days < 0 ? 30 : days);
  };

  const toggleSignups = async () => {
    setToggleBusy(true);
    const next = !signupsAllowed;
    const ok = await adminSetSignupSetting(next);
    if (ok) setSignupsAllowed(next);
    setToggleBusy(false);
  };

  const handleSavePlan = async () => {
    setPlanBusy(true);
    await savePlanSettingsToDB(planForm);
    setPlanBusy(false);
    setPlanSaved(true);
    setTimeout(() => setPlanSaved(false), 2500);
  };

  const togglePayments = async () => {
    setPaymentsBusy(true);
    const next = !platform.payments_enabled;
    const ok = await adminSetPaymentsEnabled(next);
    if (ok) setPlatform((p) => ({ ...p, payments_enabled: next }));
    setPaymentsBusy(false);
  };

  const handleSaveNotice = async () => {
    setNoticeBusy(true);
    const ok = await adminSetNotice(noticeInput.trim(), noticeActive);
    if (ok) {
      setPlatform((p) => ({ ...p, notice_text: noticeInput.trim(), notice_active: noticeActive }));
      setNoticeSaved(true);
      setTimeout(() => setNoticeSaved(false), 2500);
    }
    setNoticeBusy(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm dark:bg-black/70">
      <div
        onScroll={handleModalScroll}
        className={`max-h-[85vh] w-full max-w-5xl overflow-y-auto rounded-2xl bg-white shadow-2xl dark:border dark:border-slate-800/80 dark:bg-slate-900/80 dark:backdrop-blur-md [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:transition-colors [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar]:w-1 ${
          isScrolling
            ? '[&::-webkit-scrollbar-thumb]:bg-slate-400/60 dark:[&::-webkit-scrollbar-thumb]:bg-white/70'
            : '[&::-webkit-scrollbar-thumb]:bg-transparent'
        }`}
      >
        {/* Header */}
        <div className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-100 bg-white/95 px-6 py-4 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-slate-700 to-slate-900 shadow-md dark:from-slate-600 dark:to-slate-800">
              <Shield className="h-5 w-5 text-white" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">Admin User Management</h2>
              <p className="text-xs text-slate-400 dark:text-slate-500">
                Separate controls for Free Trial users and Paid Plus subscribers
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-300"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Section 1 & 2: Separate Free Trial vs Paid Plus Plan Settings */}
        <div className="space-y-4 border-b border-slate-100 bg-gradient-to-r from-indigo-50/60 to-violet-50/40 px-6 py-4 dark:border-slate-800 dark:from-indigo-950/20 dark:to-violet-950/10">
          {/* Card 1: Free Trial Settings */}
          <div className="rounded-xl border border-emerald-200/80 bg-white/80 p-4 dark:border-emerald-900/40 dark:bg-slate-900/60">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Gift className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span className="text-sm font-bold text-slate-700 dark:text-slate-200">
                  Free Trial Settings (New Visitors / Free Users)
                </span>
              </div>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                FREE TIER
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <CreditCard className="h-3 w-3" /> Default Trial Credits
                </label>
                <input
                  type="number"
                  min={0}
                  value={planForm.defaultTrialCredits}
                  onChange={(e) =>
                    setPlanForm((p) => ({ ...p, defaultTrialCredits: Math.max(0, Number(e.target.value) || 0) }))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 outline-none transition-all focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                />
              </div>
              <div>
                <label className="mb-1 flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <RefreshCw className="h-3 w-3" /> Trial Validity Days
                </label>
                <input
                  type="number"
                  min={1}
                  value={planForm.validityDays}
                  onChange={(e) =>
                    setPlanForm((p) => ({ ...p, validityDays: Math.max(1, Number(e.target.value) || 1) }))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 outline-none transition-all focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                />
              </div>
              <div>
                <label className="mb-1 flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <Gauge className="h-3 w-3" /> Free Daily Limit (0 = No limit)
                </label>
                <input
                  type="number"
                  min={0}
                  value={planForm.freeDailyLimit}
                  onChange={(e) =>
                    setPlanForm((p) => ({ ...p, freeDailyLimit: Math.max(0, Number(e.target.value) || 0) }))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 outline-none transition-all focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                />
              </div>
            </div>
          </div>

          {/* Card 2: Paid Plus Plan Settings */}
          <div className="rounded-xl border border-indigo-200/80 bg-white/80 p-4 dark:border-indigo-900/40 dark:bg-slate-900/60">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Crown className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <span className="text-sm font-bold text-slate-700 dark:text-slate-200">
                  Paid Plus Plan Settings (Razorpay Subscribers)
                </span>
              </div>
              <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300">
                PAID TIER
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <IndianRupee className="h-3 w-3" /> Plan Price (INR)
                </label>
                <input
                  type="number"
                  min={0}
                  value={planForm.monthlyPrice}
                  onChange={(e) =>
                    setPlanForm((p) => ({ ...p, monthlyPrice: Math.max(0, Number(e.target.value) || 0) }))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 outline-none transition-all focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                />
              </div>
              <div>
                <label className="mb-1 flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <CreditCard className="h-3 w-3" /> Paid Plan Credits
                </label>
                <input
                  type="number"
                  min={1}
                  value={planForm.paidCredits}
                  onChange={(e) =>
                    setPlanForm((p) => ({ ...p, paidCredits: Math.max(1, Number(e.target.value) || 1) }))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 outline-none transition-all focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                />
              </div>
              <div>
                <label className="mb-1 flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <RefreshCw className="h-3 w-3" /> Paid Validity Days
                </label>
                <input
                  type="number"
                  min={1}
                  value={planForm.paidValidityDays}
                  onChange={(e) =>
                    setPlanForm((p) => ({ ...p, paidValidityDays: Math.max(1, Number(e.target.value) || 1) }))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 outline-none transition-all focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                />
              </div>
              <div>
                <label className="mb-1 flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <Gauge className="h-3 w-3" /> Paid Daily Limit (0 = No limit)
                </label>
                <input
                  type="number"
                  min={0}
                  value={planForm.paidDailyLimit}
                  onChange={(e) =>
                    setPlanForm((p) => ({ ...p, paidDailyLimit: Math.max(0, Number(e.target.value) || 0) }))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 outline-none transition-all focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-4">
                <label className="mb-1 flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <PencilLine className="h-3 w-3" /> Paid Plan Subtitle
                </label>
                <input
                  type="text"
                  value={planForm.subtitle}
                  onChange={(e) => setPlanForm((p) => ({ ...p, subtitle: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none transition-all focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              onClick={handleSavePlan}
              disabled={planBusy}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-all duration-200 active:scale-95 disabled:opacity-60 ${
                planSaved
                  ? 'bg-green-500 text-white'
                  : 'bg-indigo-600 text-white shadow-sm hover:bg-indigo-700 hover:shadow-md'
              }`}
            >
              {planBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Saving...
                </>
              ) : planSaved ? (
                <>
                  <CheckCircle2 className="h-4 w-4" /> Saved!
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" /> Save All Plan Settings
                </>
              )}
            </button>
          </div>
        </div>

        {/* Platform Controls */}
        <div className="border-b border-slate-100 bg-gradient-to-r from-slate-50/80 to-blue-50/40 px-6 py-4 dark:border-slate-800 dark:from-slate-800/30 dark:to-slate-800/10">
          <div className="mb-3 flex items-center gap-2">
            <Shield className="h-4 w-4 text-slate-600 dark:text-slate-300" />
            <span className="text-sm font-bold text-slate-700 dark:text-slate-200">Platform Controls</span>
          </div>

          {/* Payments toggle */}
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900/50">
            <div className="flex items-center gap-2.5">
              <CardIcon className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <div>
                <div className="text-sm font-semibold text-slate-700 dark:text-slate-200">Enable Razorpay Payments</div>
                <div className="text-xs text-slate-400 dark:text-slate-500">
                  {platform.payments_enabled
                    ? 'Checkout is live — visitors can subscribe.'
                    : 'Payments hidden — site shows a free beta badge.'}
                </div>
              </div>
            </div>
            <button
              onClick={togglePayments}
              disabled={paymentsBusy}
              className="flex items-center gap-2 rounded-lg px-2 py-1 text-sm font-semibold transition-all disabled:opacity-60"
            >
              {paymentsBusy ? (
                <Loader2 className="h-5 w-5 animate-spin text-slate-500 dark:text-slate-400" />
              ) : platform.payments_enabled ? (
                <ToggleRight className="h-7 w-7 text-green-500" />
              ) : (
                <ToggleLeft className="h-7 w-7 text-slate-400 dark:text-slate-600" />
              )}
              <span
                className={
                  platform.payments_enabled ? 'text-green-600 dark:text-green-400' : 'text-slate-500 dark:text-slate-500'
                }
              >
                {platform.payments_enabled ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>

          {/* Notice field */}
          <div className="mt-3 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900/50">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Megaphone className="h-4 w-4 text-amber-500 dark:text-amber-400" />
                <div>
                  <div className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    System Notice (Broadcast Banner)
                  </div>
                  <div className="text-xs text-slate-400 dark:text-slate-500">
                    Shown as a dismissible banner across all pages when active.
                  </div>
                </div>
              </div>
              <button
                onClick={() => setNoticeActive((v) => !v)}
                className="flex items-center gap-2 rounded-lg px-2 py-1 text-sm font-semibold transition-all"
              >
                {noticeActive ? (
                  <ToggleRight className="h-7 w-7 text-green-500" />
                ) : (
                  <ToggleLeft className="h-7 w-7 text-slate-400 dark:text-slate-600" />
                )}
                <span className={noticeActive ? 'text-green-600 dark:text-green-400' : 'text-slate-500 dark:text-slate-500'}>
                  {noticeActive ? 'ON' : 'OFF'}
                </span>
              </button>
            </div>
            <textarea
              value={noticeInput}
              onChange={(e) => setNoticeInput(e.target.value)}
              rows={2}
              placeholder="Enter the broadcast message visitors will see…"
              className="w-full resize-none rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none transition-all placeholder:text-slate-400 focus:border-amber-400 focus:ring-2 focus:ring-amber-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:placeholder:text-slate-500"
            />
            <div className="mt-2 flex justify-end">
              <button
                onClick={handleSaveNotice}
                disabled={noticeBusy}
                className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-all duration-200 active:scale-95 disabled:cursor-not-allowed disabled:opacity-60 ${
                  noticeSaved
                    ? 'bg-green-500 text-white'
                    : 'bg-amber-500 text-white shadow-sm hover:bg-amber-600 hover:shadow-md'
                }`}
              >
                {noticeBusy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Saving…
                  </>
                ) : noticeSaved ? (
                  <>
                    <CheckCircle2 className="h-4 w-4" /> Saved!
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" /> Save Notice
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Global settings */}
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/60 px-6 py-3 dark:border-slate-800 dark:bg-slate-800/30">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-slate-500 dark:text-slate-400" />
            <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">Allow New Signups</span>
          </div>
          <button
            onClick={toggleSignups}
            disabled={toggleBusy}
            className="flex items-center gap-2 rounded-lg px-2 py-1 text-sm font-semibold transition-all disabled:opacity-60"
          >
            {toggleBusy ? (
              <Loader2 className="h-5 w-5 animate-spin text-slate-500 dark:text-slate-400" />
            ) : signupsAllowed ? (
              <ToggleRight className="h-7 w-7 text-green-500" />
            ) : (
              <ToggleLeft className="h-7 w-7 text-slate-400 dark:text-slate-600" />
            )}
            <span className={signupsAllowed ? 'text-green-600 dark:text-green-400' : 'text-slate-500 dark:text-slate-500'}>
              {signupsAllowed ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>

        {/* Users table */}
        <div className="overflow-x-auto">
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="h-6 w-6 animate-spin text-slate-400 dark:text-slate-500" />
            </div>
          ) : profiles.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-slate-400 dark:text-slate-500">
              <Inbox className="mb-2 h-8 w-8" />
              <p className="text-sm">No users registered yet.</p>
            </div>
          ) : (
            <table className="w-full border-collapse text-sm">
              <thead className="sticky top-0 z-10 bg-white dark:bg-slate-900">
                <tr className="border-b border-slate-200 dark:border-slate-800">
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Email
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Tier
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Status
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Credits & Daily Cap
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {profiles.map((p) => (
                  <tr
                    key={p.id}
                    className="border-b border-slate-100 hover:bg-slate-50/50 dark:border-slate-800 dark:hover:bg-slate-800/30"
                  >
                    <td className="px-4 py-3 text-sm font-medium text-slate-700 dark:text-slate-200">
                      <div className="flex items-center gap-2">
                        <span className="max-w-[190px] truncate">{p.email}</span>
                        {p.role === 'ADMIN' && (
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white dark:bg-slate-600">
                            Admin
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Joined {new Date(p.created_at).toLocaleDateString()}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {p.plan_tier === 'PAID' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-bold text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300">
                          <Crown className="h-3 w-3" /> PAID
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                          FREE
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="px-4 py-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
                      {isCreditsExpired(p.credits_expires_at) ? (
                        <span className="text-red-600 dark:text-red-400">
                          {creditsDisplay(p.credits_remaining, p.credits_expires_at)}
                        </span>
                      ) : (
                        creditsDisplay(p.credits_remaining, p.credits_expires_at)
                      )}
                      <div className="text-[11px] font-normal text-slate-400">{dailyUsageDisplay(p)}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {busyId === p.id ? (
                          <Loader2 className="h-4 w-4 animate-spin text-slate-400 dark:text-slate-500" />
                        ) : p.role === 'ADMIN' ? (
                          <span className="text-xs text-slate-400 dark:text-slate-500">Protected</span>
                        ) : (
                          <>
                            {p.status !== 'ACTIVE' && (
                              <button
                                onClick={() => update(p, 'ACTIVE', p.credits_remaining)}
                                className="flex items-center gap-1 rounded-md bg-green-50 px-2 py-1 text-xs font-semibold text-green-700 transition-colors hover:bg-green-100 dark:bg-green-900/20 dark:text-green-400 dark:hover:bg-green-900/40"
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                Approve
                              </button>
                            )}
                            {p.status !== 'BLOCKED' && (
                              <button
                                onClick={() => update(p, 'BLOCKED', p.credits_remaining)}
                                className="flex items-center gap-1 rounded-md bg-red-50 px-2 py-1 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 dark:bg-red-900/20 dark:text-red-400 dark:hover:bg-red-900/40"
                              >
                                <Ban className="h-3 w-3" />
                                Block
                              </button>
                            )}
                            <button
                              onClick={() => grantPaidPlan(p)}
                              className="flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-1 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-100 dark:bg-indigo-900/30 dark:text-indigo-300 dark:hover:bg-indigo-900/50"
                              title={`Grant Paid Plan (${planForm.paidCredits} credits, ${planForm.paidValidityDays} days)`}
                            >
                              <Crown className="h-3 w-3" />
                              Grant Paid
                            </button>
                            <div className="flex items-center gap-0.5 rounded-md bg-slate-100 p-0.5 dark:bg-slate-800">
                              {CREDIT_OPTIONS.map((opt) => (
                                <button
                                  key={opt.value}
                                  onClick={() => setProfileCredits(p, opt.value, planForm.validityDays || 15)}
                                  className={`rounded px-1.5 py-0.5 text-[11px] font-semibold transition-all ${
                                    p.credits_remaining === opt.value
                                      ? 'bg-white text-slate-800 shadow-sm dark:bg-slate-700 dark:text-slate-100'
                                      : 'text-slate-500 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-300'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              ))}
                            </div>
                            {/* Manual credits + days inputs */}
                            <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1 dark:bg-slate-800">
                              <input
                                type="number"
                                min={0}
                                placeholder="Credits"
                                value={manualCredits[p.id] || ''}
                                onChange={(e) =>
                                  setManualCredits((prev) => ({ ...prev, [p.id]: e.target.value }))
                                }
                                className="w-[60px] rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px] font-semibold text-slate-700 outline-none focus:border-indigo-400 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-200"
                              />
                              <input
                                type="number"
                                min={0}
                                placeholder="Days"
                                value={manualDays[p.id] ?? String(planForm.paidValidityDays || 30)}
                                onChange={(e) => setManualDays((prev) => ({ ...prev, [p.id]: e.target.value }))}
                                className="w-[50px] rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[11px] font-semibold text-slate-700 outline-none focus:border-indigo-400 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-200"
                              />
                              <button
                                onClick={() => handleManualSet(p)}
                                disabled={!manualCredits[p.id]}
                                className="rounded bg-indigo-600 px-2 py-0.5 text-[11px] font-bold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-indigo-500 dark:hover:bg-indigo-600"
                              >
                                Set
                              </button>
                            </div>
                            <button
                              onClick={() => resetUsage(p)}
                              className="flex items-center gap-1 rounded-md bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-700 transition-colors hover:bg-amber-100 dark:bg-amber-900/20 dark:text-amber-400 dark:hover:bg-amber-900/40"
                              title={`Reset to Free Trial (${planForm.defaultTrialCredits} credits, ${planForm.validityDays} days)`}
                            >
                              <RefreshCw className="h-3 w-3" />
                              Reset Free
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: ProfileStatus }) {
  const map: Record<ProfileStatus, { label: string; cls: string }> = {
    PENDING: { label: 'Pending', cls: 'bg-amber-100 text-amber-700' },
    ACTIVE: { label: 'Active', cls: 'bg-green-100 text-green-700' },
    BLOCKED: { label: 'Blocked', cls: 'bg-red-100 text-red-700' },
  };
  const cfg = map[status];
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${cfg.cls}`}>{cfg.label}</span>;
}