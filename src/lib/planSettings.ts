import { supabase } from '@/lib/supabase';

export interface PlanSettings {
  // Paid Plus Plan settings
  monthlyPrice: number;
  paidCredits: number;
  paidValidityDays: number;
  paidDailyLimit: number; // 0 = No daily limit
  subtitle: string;
  // Free Trial settings (new signups)
  defaultTrialCredits: number;
  validityDays: number;
  freeDailyLimit: number; // 0 = No daily limit
  // Backwards-compatible alias
  dailyFileQuota: number;
}

const STORAGE_KEY = 'docuplus_plan_settings';
const DEFAULT_SETTINGS: PlanSettings = {
  monthlyPrice: 999,
  paidCredits: 1500,
  paidValidityDays: 30,
  paidDailyLimit: 0,
  subtitle: 'High-speed Gemini OCR & drafting for Indian advocates',
  defaultTrialCredits: 150,
  validityDays: 15,
  freeDailyLimit: 10,
  dailyFileQuota: 0,
};

export const DEFAULT_PLAN_SETTINGS = DEFAULT_SETTINGS;

export function getPlanSettings(): PlanSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<PlanSettings>;
    const paidDaily =
      typeof parsed.paidDailyLimit === 'number'
        ? parsed.paidDailyLimit
        : typeof parsed.dailyFileQuota === 'number'
          ? parsed.dailyFileQuota
          : DEFAULT_SETTINGS.paidDailyLimit;

    return {
      monthlyPrice: typeof parsed.monthlyPrice === 'number' ? parsed.monthlyPrice : DEFAULT_SETTINGS.monthlyPrice,
      paidCredits: typeof parsed.paidCredits === 'number' ? parsed.paidCredits : DEFAULT_SETTINGS.paidCredits,
      paidValidityDays:
        typeof parsed.paidValidityDays === 'number' ? parsed.paidValidityDays : DEFAULT_SETTINGS.paidValidityDays,
      paidDailyLimit: paidDaily,
      subtitle: typeof parsed.subtitle === 'string' ? parsed.subtitle : DEFAULT_SETTINGS.subtitle,
      defaultTrialCredits:
        typeof parsed.defaultTrialCredits === 'number'
          ? parsed.defaultTrialCredits
          : DEFAULT_SETTINGS.defaultTrialCredits,
      validityDays: typeof parsed.validityDays === 'number' ? parsed.validityDays : DEFAULT_SETTINGS.validityDays,
      freeDailyLimit:
        typeof parsed.freeDailyLimit === 'number' ? parsed.freeDailyLimit : DEFAULT_SETTINGS.freeDailyLimit,
      dailyFileQuota: paidDaily,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function savePlanSettings(settings: PlanSettings): void {
  try {
    const normalized: PlanSettings = {
      ...settings,
      dailyFileQuota: settings.paidDailyLimit,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    window.dispatchEvent(new CustomEvent('docuplus-plan-settings-changed'));
  } catch {
    // ignore storage errors
  }
}

export async function fetchPlanSettingsFromDB(): Promise<PlanSettings> {
  const cached = getPlanSettings();
  const { data, error } = await supabase
    .from('app_settings')
    .select(
      'monthly_price, paid_credits, paid_validity_days, paid_daily_limit, daily_file_quota, plan_subtitle, default_trial_credits, validity_days, free_daily_limit'
    )
    .eq('id', 1)
    .maybeSingle();

  if (error || !data) return cached;

  const paidDaily =
    typeof data.paid_daily_limit === 'number'
      ? data.paid_daily_limit
      : typeof data.daily_file_quota === 'number'
        ? data.daily_file_quota
        : cached.paidDailyLimit;

  const synced: PlanSettings = {
    monthlyPrice: typeof data.monthly_price === 'number' ? Number(data.monthly_price) : cached.monthlyPrice,
    paidCredits: typeof data.paid_credits === 'number' ? data.paid_credits : cached.paidCredits,
    paidValidityDays:
      typeof data.paid_validity_days === 'number' ? data.paid_validity_days : cached.paidValidityDays,
    paidDailyLimit: paidDaily,
    subtitle:
      typeof data.plan_subtitle === 'string' && data.plan_subtitle.trim()
        ? data.plan_subtitle
        : cached.subtitle,
    defaultTrialCredits:
      typeof data.default_trial_credits === 'number' ? data.default_trial_credits : cached.defaultTrialCredits,
    validityDays: typeof data.validity_days === 'number' ? data.validity_days : cached.validityDays,
    freeDailyLimit: typeof data.free_daily_limit === 'number' ? data.free_daily_limit : cached.freeDailyLimit,
    dailyFileQuota: paidDaily,
  };
  savePlanSettings(synced);
  return synced;
}

export async function savePlanSettingsToDB(settings: PlanSettings): Promise<boolean> {
  savePlanSettings(settings);
  const paidDaily = Math.max(0, Math.floor(settings.paidDailyLimit) || 0);
  const freeDaily = Math.max(0, Math.floor(settings.freeDailyLimit) || 0);
  const { error } = await supabase
    .from('app_settings')
    .update({
      monthly_price: Math.max(0, Number(settings.monthlyPrice) || 0),
      paid_credits: Math.max(1, Math.floor(settings.paidCredits) || 1),
      paid_validity_days: Math.max(1, Math.floor(settings.paidValidityDays) || 1),
      paid_daily_limit: paidDaily,
      daily_file_quota: paidDaily,
      plan_subtitle: settings.subtitle,
      default_trial_credits: Math.max(0, Math.floor(settings.defaultTrialCredits) || 0),
      validity_days: Math.max(1, Math.floor(settings.validityDays) || 1),
      free_daily_limit: freeDaily,
      updated_at: new Date().toISOString(),
    })
    .eq('id', 1);

  if (!error) {
    await supabase.rpc('admin_sync_free_daily_limit', { p_limit: freeDaily });
  }
  return !error;
}

export const RAZORPAY_KEY_ID = import.meta.env.VITE_RAZORPAY_KEY_ID || 'rzp_test_placeholder';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

export function loadRazorpay(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.Razorpay) {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Razorpay checkout'));
    document.head.appendChild(script);
  });
}