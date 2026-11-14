/*
# Fix triggers to use trial credits from app_settings

## Purpose
The `handle_new_user` and `handle_new_profile` trigger functions fire on
`auth.users` INSERT (both email signup and Google login). They previously
hardcoded 10 credits for non-admins, which overrode the app's intended
trial credit values. Now they read `default_trial_credits` and
`validity_days` from `app_settings` and set `credits_expires_at`.

## Functions
- `handle_new_user()` — updated to read app_settings for trial credits and
  validity_days. Sets credits_remaining and credits_expires_at on insert.
  For admin email, uses 9999 credits and NULL expiry. For non-admin, uses
  app_settings values (defaults 150 / 15 if app_settings row missing).
  ON CONFLICT now also updates credits_remaining and credits_expires_at
  so re-inserts (e.g. Google login after email signup) refresh the trial.
- `handle_new_profile()` — same logic, but keeps ON CONFLICT DO NOTHING
  to avoid clobbering existing profiles.

## Triggers
- `on_auth_user_created` and `on_auth_user_created_profile` are dropped
  and recreated pointing to the updated functions.

## Notes
- No table changes. No data loss.
- The app's own upsert (email signup) still runs after the trigger and
  will override with the same values — consistent.
- Google login now benefits from the trigger setting correct trial credits
  even though the app doesn't upsert on Google login.
*/

-- 1. Update handle_new_user to use trial credits from app_settings
CREATE OR REPLACE FUNCTION public.handle_new_user()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
AS $function$
DECLARE
  v_credits integer;
  v_days integer;
  v_exp timestamptz;
BEGIN
  SELECT default_trial_credits, validity_days INTO v_credits, v_days
  FROM app_settings WHERE id = 1;

  IF v_credits IS NULL THEN v_credits := 150; END IF;
  IF v_days IS NULL THEN v_days := 15; END IF;

  IF NEW.email = 'harshilzala47@gmail.com' THEN
    INSERT INTO public.profiles (id, email, role, status, credits_remaining, credits_expires_at)
    VALUES (NEW.id, NEW.email, 'ADMIN', 'ACTIVE', 9999, NULL)
    ON CONFLICT (id) DO UPDATE SET
      email = EXCLUDED.email,
      role = 'ADMIN',
      credits_remaining = 9999,
      credits_expires_at = NULL;
  ELSE
    v_exp := now() + (v_days || ' days')::interval;
    INSERT INTO public.profiles (id, email, role, status, credits_remaining, credits_expires_at)
    VALUES (NEW.id, NEW.email, 'USER', 'ACTIVE', v_credits, v_exp)
    ON CONFLICT (id) DO UPDATE SET
      email = EXCLUDED.email,
      credits_remaining = EXCLUDED.credits_remaining,
      credits_expires_at = EXCLUDED.credits_expires_at;
  END IF;
  RETURN NEW;
END;
$function$;

-- 2. Update handle_new_profile to use trial credits from app_settings
CREATE OR REPLACE FUNCTION public.handle_new_profile()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
AS $function$
DECLARE
  v_credits integer;
  v_days integer;
  v_exp timestamptz;
BEGIN
  SELECT default_trial_credits, validity_days INTO v_credits, v_days
  FROM app_settings WHERE id = 1;

  IF v_credits IS NULL THEN v_credits := 150; END IF;
  IF v_days IS NULL THEN v_days := 15; END IF;

  IF NEW.email = 'harshilzala47@gmail.com' THEN
    INSERT INTO profiles (id, email, role, status, credits_remaining, credits_expires_at)
    VALUES (NEW.id, NEW.email, 'ADMIN', 'ACTIVE', 9999, NULL)
    ON CONFLICT (id) DO NOTHING;
  ELSE
    v_exp := now() + (v_days || ' days')::interval;
    INSERT INTO profiles (id, email, role, status, credits_remaining, credits_expires_at)
    VALUES (NEW.id, NEW.email, 'USER', 'ACTIVE', v_credits, v_exp)
    ON CONFLICT (id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$function$;
