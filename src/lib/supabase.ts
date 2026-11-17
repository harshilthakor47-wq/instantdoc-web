import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export interface InvoiceRow {
  id: string;
  user_id: string;
  vendor_name: string;
  gstin: string;
  invoice_number: string;
  invoice_date: string;
  taxable_amount: string;
  cgst: string;
  sgst: string;
  igst: string;
  total_amount: string;
  file_name: string;
  created_at: string;
}

export const EMPTY_ROW: Omit<InvoiceRow, 'id' | 'created_at' | 'user_id'> = {
  vendor_name: '',
  gstin: '',
  invoice_number: '',
  invoice_date: '',
  taxable_amount: '',
  cgst: '',
  sgst: '',
  igst: '',
  total_amount: '',
  file_name: '',
};

export const FIELD_KEYS: (keyof Omit<InvoiceRow, 'id' | 'created_at'>)[] = [
  'vendor_name',
  'gstin',
  'invoice_number',
  'invoice_date',
  'taxable_amount',
  'cgst',
  'sgst',
  'igst',
  'total_amount',
];

export const FIELD_LABELS: Record<string, string> = {
  vendor_name: 'Vendor Name',
  gstin: 'GSTIN',
  invoice_number: 'Invoice Number',
  invoice_date: 'Date',
  taxable_amount: 'Taxable Amount',
  cgst: 'CGST',
  sgst: 'SGST',
  igst: 'IGST',
  total_amount: 'Total Amount',
};

export const ADMIN_EMAIL = 'harshilzala47@gmail.com';

export type UserRole = 'ADMIN' | 'USER';
export type ProfileStatus = 'ACTIVE' | 'PENDING' | 'BLOCKED';

export interface UserProfile {
  id: string;
  email: string;
  role: UserRole;
  status: ProfileStatus;
  credits_remaining: number;
  credits_expires_at: string | null;
  created_at: string;
}

export function isAdminEmail(email?: string | null): boolean {
  return !!email && email.toLowerCase() === ADMIN_EMAIL.toLowerCase();
}

export function creditsLabel(credits: number): string {
  return credits >= 9999 ? 'Unlimited' : String(credits);
}

export function isCreditsExpired(expiresAt: string | null): boolean {
  if (!expiresAt) return false;
  return new Date(expiresAt).getTime() < Date.now();
}

export function daysUntilExpiry(expiresAt: string | null): number | null {
  if (!expiresAt) return null;
  const ms = new Date(expiresAt).getTime() - Date.now();
  if (ms <= 0) return 0;
  return Math.ceil(ms / (1000 * 60 * 60 * 24));
}

export function creditsDisplay(credits: number, expiresAt: string | null): string {
  if (credits >= 9999) return 'Unlimited';
  const days = daysUntilExpiry(expiresAt);
  if (days === 0) return `${credits} (Expired)`;
  if (days !== null) return `${credits} (${days}d left)`;
  return String(credits);
}

export interface TrialSettings {
  defaultTrialCredits: number;
  validityDays: number;
}

export async function getTrialSettings(): Promise<TrialSettings> {
  const { data } = await supabase
    .from('app_settings')
    .select('default_trial_credits, validity_days')
    .eq('id', 1)
    .maybeSingle();
  if (!data) return { defaultTrialCredits: 150, validityDays: 15 };
  return {
    defaultTrialCredits: typeof data.default_trial_credits === 'number' ? data.default_trial_credits : 150,
    validityDays: typeof data.validity_days === 'number' ? data.validity_days : 15,
  };
}

export async function adminSetTrialSettings(credits: number, days: number): Promise<boolean> {
  const { error } = await supabase
    .from('app_settings')
    .update({
      default_trial_credits: Math.max(0, Math.floor(credits)),
      validity_days: Math.max(1, Math.floor(days)),
      updated_at: new Date().toISOString(),
    })
    .eq('id', 1);
  return !error;
}

export async function fetchUserProfile(userId: string): Promise<UserProfile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();
  if (error || !data) return null;
  return data as UserProfile;
}

export async function decrementUserCredit(): Promise<number | null> {
  const { data, error } = await supabase.rpc('decrement_credit');
  if (!error && data !== null && data !== undefined) {
    return data as number;
  }
  const { data: authData } = await supabase.auth.getUser();
  const user = authData?.user;
  if (!user) return null;

  const { data: prof } = await supabase
    .from('profiles')
    .select('credits_remaining')
    .eq('id', user.id)
    .maybeSingle();

  if (!prof || prof.credits_remaining <= 0) return null;
  const nextCredits = prof.credits_remaining - 1;

  const { error: updErr } = await supabase
    .from('profiles')
    .update({ credits_remaining: nextCredits })
    .eq('id', user.id);

  if (updErr) return null;
  return nextCredits;
}

export async function getSignupAllowed(): Promise<boolean> {
  const { data } = await supabase
    .from('app_settings')
    .select('allow_signups')
    .eq('id', 1)
    .maybeSingle();
  return data?.allow_signups === true;
}

export async function adminListProfiles(): Promise<UserProfile[]> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: true });
  if (error || !data) return [];
  return data as UserProfile[];
}

export async function adminUpdateProfile(
  id: string,
  status: ProfileStatus,
  credits: number
): Promise<boolean> {
  const { error } = await supabase.rpc('admin_update_profile', {
    p_id: id,
    p_status: status,
    p_credits: credits,
  });
  return !error;
}

export async function adminSetProfileCredits(
  id: string,
  credits: number,
  days: number
): Promise<boolean> {
  const { error } = await supabase.rpc('admin_set_profile_credits', {
    p_id: id,
    p_credits: Math.max(0, Math.floor(credits)),
    p_days: Math.max(0, Math.floor(days)),
  });
  return !error;
}

export async function adminSetSignupSetting(allow: boolean): Promise<boolean> {
  const { error } = await supabase
    .from('app_settings')
    .update({ allow_signups: allow, updated_at: new Date().toISOString() })
    .eq('id', 1);
  return !error;
}

export interface AppPlatformSettings {
  payments_enabled: boolean;
  notice_text: string;
  notice_active: boolean;
}

const DEFAULT_PLATFORM: AppPlatformSettings = {
  payments_enabled: false,
  notice_text: '',
  notice_active: false,
};

export async function getPlatformSettings(): Promise<AppPlatformSettings> {
  const { data } = await supabase
    .from('app_settings')
    .select('payments_enabled, notice_text, notice_active')
    .eq('id', 1)
    .maybeSingle();
  if (!data) return DEFAULT_PLATFORM;
  return {
    payments_enabled: data.payments_enabled === true,
    notice_text: typeof data.notice_text === 'string' ? data.notice_text : '',
    notice_active: data.notice_active === true,
  };
}

export async function adminSetPaymentsEnabled(enabled: boolean): Promise<boolean> {
  const { error } = await supabase
    .from('app_settings')
    .update({ payments_enabled: enabled, updated_at: new Date().toISOString() })
    .eq('id', 1);
  return !error;
}

export async function adminSetNotice(text: string, active: boolean): Promise<boolean> {
  const { error } = await supabase
    .from('app_settings')
    .update({ notice_text: text, notice_active: active, updated_at: new Date().toISOString() })
    .eq('id', 1);
  return !error;
}

function getOrCreateGuestDeviceId(): string {
  const KEY = 'dp_guest_device_id';
  try {
    let id = localStorage.getItem(KEY);
    if (!id) {
      id = typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : 'dev_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
      localStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    return '';
  }
}

export async function ensureGuestSession() {
  const { data: { session } } = await supabase.auth.getSession();
  if (session) return session;

  const deviceId = getOrCreateGuestDeviceId();

  // 1. Check Device ID + IP status: existing guest, already upgraded to Google, or brand new
  const { data: ipStatus } = await supabase.rpc('get_existing_guest_login', {
    p_device_id: deviceId || null,
  });

  if (ipStatus?.status === 'upgraded') {
    return null;
  }

  if (ipStatus?.status === 'guest' && ipStatus?.email && ipStatus?.password) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: ipStatus.email,
      password: ipStatus.password,
    });
    if (!error && data?.session) {
      return data.session;
    }
  }

  // 2. Brand new device & IP: create one-time Guest ID and lock both Device ID and IP
  const { data, error } = await supabase.auth.signInAnonymously();
  if (!error && data?.session) {
    await supabase.rpc('register_guest_ip', {
      p_user_id: data.session.user.id,
      p_device_id: deviceId || null,
    });
    return data.session;
  }
  return null;
}

export async function linkOrSignInWithGoogle() {
  const { data: { user } } = await supabase.auth.getUser();
  if (user?.is_anonymous) {
    return supabase.auth.linkIdentity({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
  }
  return supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin },
  });
}
