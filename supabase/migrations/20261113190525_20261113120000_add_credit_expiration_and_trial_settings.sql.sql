/*
# Add credit expiration + trial credit settings

## Purpose
1. Adds `credits_expires_at` timestamp to both `profiles` and `user_profiles`
   so credits have a finite validity window (e.g. 15 days from grant).
2. Adds `default_trial_credits` and `validity_days` settings to the
   single-row `app_settings` config store so the admin can control how many
   credits and how many validity days new signups receive.
3. Updates the `admin_update_profile` SECURITY DEFINER function to also set
   `credits_expires_at`, and adds a new `admin_set_profile_credits` function
   that accepts both credits and expiry days.
4. Updates `decrement_credit` to refuse decrements when the expiration date
   has passed.
5. Updates `admin_list_profiles` to return `credits_expires_at`.

## 1. Modified Tables
### profiles (the app-facing table the frontend reads/writes)
- `credits_expires_at` (timestamptz, nullable) — when set, the user's
  credits are considered expired after this timestamp. NULL = no expiration.

### user_profiles (the admin-facing table the admin functions read)
- `credits_expires_at` (timestamptz, nullable) — same semantics.

Both columns default NULL; existing rows are unaffected.

### app_settings
- `default_trial_credits` (integer, NOT NULL, default 150)
- `validity_days` (integer, NOT NULL, default 15)

## 2. Functions
- `admin_update_profile` — updated to also set credits_expires_at on both
  tables. Uses validity_days from app_settings. Unlimited (9999) = 2099.
- `admin_set_profile_credits(p_id, p_credits, p_days)` — NEW admin-only
  SECURITY DEFINER function. Sets credits + expiry on both tables.
- `decrement_credit` — now checks credits_expires_at; returns 0 if expired.
- `admin_list_profiles` — DROP + recreate to return credits_expires_at.

## 3. Security
- `admin_set_profile_credits` is SECURITY DEFINER, admin-gated via is_admin(),
  EXECUTE revoked from PUBLIC/anon, granted to authenticated.
- No RLS changes — existing policies cover new columns.

## 4. Notes
- Idempotent. No data dropped. NULL expiry = never expires (admins).
*/

-- 1. Add credits_expires_at to both profile tables
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS credits_expires_at timestamptz;

ALTER TABLE user_profiles
  ADD COLUMN IF NOT EXISTS credits_expires_at timestamptz;

-- 2. Add trial credit settings to app_settings
ALTER TABLE app_settings
  ADD COLUMN IF NOT EXISTS default_trial_credits integer NOT NULL DEFAULT 150,
  ADD COLUMN IF NOT EXISTS validity_days integer NOT NULL DEFAULT 15;

-- 3. Drop and recreate admin_list_profiles with credits_expires_at
DROP FUNCTION IF EXISTS public.admin_list_profiles();

CREATE FUNCTION public.admin_list_profiles()
  RETURNS TABLE(id uuid, email text, role text, credits_remaining integer, approval_status text, created_at timestamp with time zone, credits_expires_at timestamptz)
  LANGUAGE sql
  SET search_path TO 'public'
AS $function$
SELECT id, email, role, credits_remaining, approval_status, created_at, credits_expires_at
FROM user_profiles
ORDER BY created_at ASC;
$function$;

-- 4. Update decrement_credit to check expiration
CREATE OR REPLACE FUNCTION public.decrement_credit()
  RETURNS integer
  LANGUAGE plpgsql
  SET search_path TO 'public'
AS $function$
DECLARE
  cur integer;
  exp timestamptz;
BEGIN
  SELECT credits_remaining, credits_expires_at INTO cur, exp
  FROM profiles WHERE id = auth.uid();

  IF cur IS NULL THEN
    RAISE EXCEPTION 'No profile found';
  END IF;

  IF cur <= 0 THEN
    RETURN 0;
  END IF;

  IF exp IS NOT NULL AND now() > exp THEN
    RETURN 0;
  END IF;

  UPDATE profiles SET credits_remaining = cur - 1 WHERE id = auth.uid();
  RETURN cur - 1;
END;
$function$;

-- 5. Update admin_update_profile to also set credits_expires_at
CREATE OR REPLACE FUNCTION public.admin_update_profile(p_id uuid, p_status text, p_credits integer)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
AS $function$
DECLARE
  v_days integer;
  v_exp timestamptz;
BEGIN
  IF NOT is_admin() THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  SELECT validity_days INTO v_days FROM app_settings WHERE id = 1;
  IF v_days IS NULL THEN v_days := 15; END IF;

  IF p_credits >= 9999 THEN
    v_exp := '2099-12-31'::timestamptz;
  ELSE
    v_exp := now() + (v_days || ' days')::interval;
  END IF;

  UPDATE user_profiles
  SET approval_status = p_status,
      credits_remaining = p_credits,
      credits_expires_at = v_exp
  WHERE id = p_id;

  UPDATE profiles
  SET status = p_status,
      credits_remaining = p_credits,
      credits_expires_at = v_exp
  WHERE id = p_id;
END;
$function$;

-- 6. New function: admin_set_profile_credits
CREATE OR REPLACE FUNCTION public.admin_set_profile_credits(p_id uuid, p_credits integer, p_days integer)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
AS $function$
DECLARE
  v_exp timestamptz;
BEGIN
  IF NOT is_admin() THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF p_credits >= 9999 THEN
    v_exp := '2099-12-31'::timestamptz;
  ELSE
    v_exp := now() + (GREATEST(p_days, 0) || ' days')::interval;
  END IF;

  UPDATE user_profiles
  SET credits_remaining = p_credits,
      credits_expires_at = v_exp
  WHERE id = p_id;

  UPDATE profiles
  SET credits_remaining = p_credits,
      credits_expires_at = v_exp
  WHERE id = p_id;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.admin_set_profile_credits(uuid, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_profile_credits(uuid, integer, integer) TO authenticated;
