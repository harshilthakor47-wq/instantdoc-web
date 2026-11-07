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
  created_at: string;
}

export function isAdminEmail(email?: string | null): boolean {
  return !!email && email.toLowerCase() === ADMIN_EMAIL.toLowerCase();
}

export function creditsLabel(credits: number): string {
  return credits >= 9999 ? 'Unlimited' : String(credits);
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
  if (error || data === null || data === undefined) return null;
  return data as number;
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
  const { error } = await supabase
    .from('profiles')
    .update({ status, credits_remaining: credits })
    .eq('id', id);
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
