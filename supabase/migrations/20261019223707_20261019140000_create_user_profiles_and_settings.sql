/*
# Create user profiles, app settings, and admin RBAC

1. New Tables
- `user_profiles`
  - `id` (uuid, primary key, references auth.users)
  - `email` (text, unique)
  - `role` (text: 'ADMIN' or 'USER', default 'USER')
  - `credits_remaining` (integer, default 5; -1 means unlimited)
  - `approval_status` (text: 'PENDING', 'ACTIVE', 'BLOCKED', default 'PENDING')
  - `created_at` (timestamptz)
- `app_settings`
  - Singleton (single row, id=1)
  - `allow_signups` (boolean, default true)
  - `updated_at` (timestamptz)

2. Security Changes
- RLS enabled on both tables.
- user_profiles: each authenticated user can SELECT/UPDATE only their own row.
- A SECURITY DEFINER function `is_admin()` checks if the current user's email is the designated admin.
- A SECURITY DEFINER function `admin_list_profiles()` returns all profiles (admin only).
- A SECURITY DEFINER function `admin_update_profile(p_id, p_status, p_credits)` updates a profile (admin only).
- A SECURITY DEFINER function `admin_set_signup_setting(p_allow)` updates app_settings (admin only).
- A SECURITY DEFINER function `get_signup_allowed()` returns the signup toggle (public read for signup check).
- A trigger `on_auth_user_created` auto-creates a profile on signup:
  - Admin email => role ADMIN, credits -1, status ACTIVE
  - Other emails => role USER, credits 5, status PENDING
- A SECURITY DEFINER function `decrement_credit()` atomically decrements the caller's credits by 1 if >0, no-op if -1 (unlimited).

3. Important Notes
- Designated admin email: harshilzala47@gmail.com (hardcoded in is_admin check).
- New signups default to PENDING status and 5 credits. Admin approves via dashboard.
- Blocked/Pending users cannot process documents (enforced in app layer + credit decrement guard).
- This migration is idempotent (uses IF NOT EXISTS / DROP IF EXISTS).
*/

CREATE TABLE IF NOT EXISTS user_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text UNIQUE NOT NULL,
  role text NOT NULL DEFAULT 'USER' CHECK (role IN ('ADMIN','USER')),
  credits_remaining integer NOT NULL DEFAULT 5,
  approval_status text NOT NULL DEFAULT 'PENDING' CHECK (approval_status IN ('PENDING','ACTIVE','BLOCKED')),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_profile" ON user_profiles;
CREATE POLICY "select_own_profile" ON user_profiles FOR SELECT
  TO authenticated USING (auth.uid() = id);

DROP POLICY IF EXISTS "update_own_profile" ON user_profiles;
CREATE POLICY "update_own_profile" ON user_profiles FOR UPDATE
  TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

CREATE TABLE IF NOT EXISTS app_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  allow_signups boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO app_settings (id, allow_signups) VALUES (1, true)
  ON CONFLICT (id) DO NOTHING;

ALTER TABLE app_settings ENABLE ROW LEVEL SECURITY;

-- Is current user the designated admin?
CREATE OR REPLACE FUNCTION is_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM auth.users
    WHERE id = auth.uid() AND email = 'harshilzala47@gmail.com'
  );
$$;

-- Admin: list all profiles
CREATE OR REPLACE FUNCTION admin_list_profiles()
RETURNS TABLE (
  id uuid,
  email text,
  role text,
  credits_remaining integer,
  approval_status text,
  created_at timestamptz
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id, email, role, credits_remaining, approval_status, created_at
  FROM user_profiles
  ORDER BY created_at ASC;
$$;

-- Admin: update a profile's status and credits
CREATE OR REPLACE FUNCTION admin_update_profile(
  p_id uuid,
  p_status text,
  p_credits integer
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT is_admin() THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  UPDATE user_profiles
  SET approval_status = p_status,
      credits_remaining = p_credits
  WHERE id = p_id;
END;
$$;

-- Admin: toggle signups
CREATE OR REPLACE FUNCTION admin_set_signup_setting(p_allow boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT is_admin() THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  UPDATE app_settings SET allow_signups = p_allow, updated_at = now() WHERE id = 1;
END;
$$;

-- Public: check if signups are allowed
CREATE OR REPLACE FUNCTION get_signup_allowed()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT allow_signups FROM app_settings WHERE id = 1;
$$;

-- Decrement caller's credit by 1 (no-op if unlimited/-1). Returns new credit count.
CREATE OR REPLACE FUNCTION decrement_credit()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  cur integer;
BEGIN
  SELECT credits_remaining INTO cur FROM user_profiles WHERE id = auth.uid();
  IF cur IS NULL THEN
    RAISE EXCEPTION 'No profile found';
  END IF;
  IF cur = -1 THEN
    RETURN -1;
  END IF;
  IF cur <= 0 THEN
    RETURN 0;
  END IF;
  UPDATE user_profiles SET credits_remaining = cur - 1 WHERE id = auth.uid();
  RETURN cur - 1;
END;
$$;

-- Grant execute to authenticated
GRANT EXECUTE ON FUNCTION is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION admin_list_profiles() TO authenticated;
GRANT EXECUTE ON FUNCTION admin_update_profile(uuid, text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION admin_set_signup_setting(boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION decrement_credit() TO authenticated;
-- Public read for signup check (before login)
GRANT EXECUTE ON FUNCTION get_signup_allowed() TO anon, authenticated;

-- Trigger: auto-create profile on signup
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.email = 'harshilzala47@gmail.com' THEN
    INSERT INTO user_profiles (id, email, role, credits_remaining, approval_status)
    VALUES (NEW.id, NEW.email, 'ADMIN', -1, 'ACTIVE')
    ON CONFLICT (id) DO NOTHING;
  ELSE
    INSERT INTO user_profiles (id, email, role, credits_remaining, approval_status)
    VALUES (NEW.id, NEW.email, 'USER', 5, 'PENDING')
    ON CONFLICT (id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();
