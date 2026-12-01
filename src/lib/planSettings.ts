import { supabase } from '@/lib/supabase';

export interface PlanSettings {
  monthlyPrice: number;
  dailyFileQuota: number;
  subtitle: string;
  defaultTrialCredits: number;
  validityDays: number;
}

const STORAGE_KEY = 'docuplus_plan_settings';
const DEFAULT_SETTINGS: PlanSettings = {
  monthlyPrice: 549,
  dailyFileQuota: 50,
  subtitle: 'High-speed Gemini OCR & drafting for Indian advocates',
  defaultTrialCredits: 150,
  validityDays: 15,
};

export const DEFAULT_PLAN_SETTINGS = DEFAULT_SETTINGS;

export function getPlanSettings(): PlanSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<PlanSettings>;
    return {
      monthlyPrice: typeof parsed.monthlyPrice === 'number' ? parsed.monthlyPrice : DEFAULT_SETTINGS.monthlyPrice,
      dailyFileQuota: typeof parsed.dailyFileQuota === 'number' ? parsed.dailyFileQuota : DEFAULT_SETTINGS.dailyFileQuota,
      subtitle: typeof parsed.subtitle === 'string' ? parsed.subtitle : DEFAULT_SETTINGS.subtitle,
      defaultTrialCredits: typeof parsed.defaultTrialCredits === 'number' ? parsed.defaultTrialCredits : DEFAULT_SETTINGS.defaultTrialCredits,
      validityDays: typeof parsed.validityDays === 'number' ? parsed.validityDays : DEFAULT_SETTINGS.validityDays,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function savePlanSettings(settings: PlanSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    window.dispatchEvent(new CustomEvent('docuplus-plan-settings-changed'));
  } catch {
    // ignore storage errors
  }
}

export async function fetchPlanSettingsFromDB(): Promise<PlanSettings> {
  const cached = getPlanSettings();
  const { data, error } = await supabase
    .from('app_settings')
    .select('monthly_price, daily_file_quota, plan_subtitle, default_trial_credits, validity_days')
    .eq('id', 1)
    .maybeSingle();

  if (error || !data) return cached;

  const synced: PlanSettings = {
    monthlyPrice: typeof data.monthly_price === 'number' ? Number(data.monthly_price) : cached.monthlyPrice,
    dailyFileQuota: typeof data.daily_file_quota === 'number' ? data.daily_file_quota : cached.dailyFileQuota,
    subtitle: typeof data.plan_subtitle === 'string' && data.plan_subtitle.trim() ? data.plan_subtitle : cached.subtitle,
    defaultTrialCredits: typeof data.default_trial_credits === 'number' ? data.default_trial_credits : cached.defaultTrialCredits,
    validityDays: typeof data.validity_days === 'number' ? data.validity_days : cached.validityDays,
  };
  savePlanSettings(synced);
  return synced;
}

export async function savePlanSettingsToDB(settings: PlanSettings): Promise<boolean> {
  savePlanSettings(settings);
  const { error } = await supabase
    .from('app_settings')
    .update({
      monthly_price: Math.max(0, Number(settings.monthlyPrice) || 0),
      daily_file_quota: Math.max(1, Math.floor(settings.dailyFileQuota) || 1),
      plan_subtitle: settings.subtitle,
      default_trial_credits: Math.max(0, Math.floor(settings.defaultTrialCredits) || 0),
      validity_days: Math.max(1, Math.floor(settings.validityDays) || 1),
      updated_at: new Date().toISOString(),
    })
    .eq('id', 1);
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