/*
# Create profiles table for user management

1. New Tables
- `profiles`
  - `id` (uuid, primary key, references auth.users on delete cascade)
  - `email` (text, unique, not null)
  - `role` (text, default 'USER', check ADMIN/USER)
  - `status` (text, default 'ACTIVE', check ACTIVE/PENDING/BLOCKED)
  - `credits_remaining` (integer, default 10)
  - `created_at` (timestamptz, default now(), not null)

2. Security Changes
- Enable RLS on `profiles`.
- Policy "Allow admin full access": any user whose email is 'harshilzala47@gmail.com'
  can SELECT, UPDATE, and DELETE all rows (FOR ALL with admin email check).
- Policy "Allow users to read their own profile": authenticated users can SELECT
  their own row where auth.uid() = id.
- Policy "Allow users to update their own profile": authenticated users can UPDATE
  their own row where auth.uid() = id.

3. Trigger
- `on_auth_user_created`: AFTER INSERT on auth.users, creates a profiles row.
  - If email = 'harshilzala47@gmail.com' => role 'ADMIN', credits 9999.
  - Otherwise => role 'USER', credits 10.

4. Important Notes
- This table coexists with the older `user_profiles` table; the app now reads from `profiles`.
- The `decrement_credit()` function is updated to operate on `profiles` instead of `user_profiles`.
- New users default to ACTIVE status with 10 credits (no approval wait).
- Admin email hardcoded: harshilzala47@gmail.com.
- Idempotent: uses IF NOT EXISTS and DROP IF EXISTS.
*/

CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text UNIQUE NOT NULL,
  role text NOT NULL DEFAULT 'USER' CHECK (role IN ('ADMIN', 'USER')),
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'PENDING', 'BLOCKED')),
  credits_remaining integer NOT NULL DEFAULT 10,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

-- Admin full access (SELECT, UPDATE, DELETE on all rows)
DROP POLICY IF EXISTS "Allow admin full access" ON profiles;
CREATE POLICY "Allow admin full access" ON profiles
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM auth.users WHERE id = auth.uid() AND email = 'harshilzala47@gmail.com')
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM auth.users WHERE id = auth.uid() AND email = 'harshilzala47@gmail.com')
  );

-- Users can read their own profile
DROP POLICY IF EXISTS "Allow users to read their own profile" ON profiles;
CREATE POLICY "Allow users to read their own profile" ON profiles
  FOR SELECT TO authenticated
  USING (auth.uid() = id);

-- Users can update their own profile
DROP POLICY IF EXISTS "Allow users to update their own profile" ON profiles;
CREATE POLICY "Allow users to update their own profile" ON profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Trigger: auto-create profile on signup
CREATE OR REPLACE FUNCTION handle_new_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.email = 'harshilzala47@gmail.com' THEN
    INSERT INTO profiles (id, email, role, status, credits_remaining)
    VALUES (NEW.id, NEW.email, 'ADMIN', 'ACTIVE', 9999)
    ON CONFLICT (id) DO NOTHING;
  ELSE
    INSERT INTO profiles (id, email, role, status, credits_remaining)
    VALUES (NEW.id, NEW.email, 'USER', 'ACTIVE', 10)
    ON CONFLICT (id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_profile ON auth.users;
CREATE TRIGGER on_auth_user_created_profile
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_profile();

-- Update decrement_credit to use profiles table
CREATE OR REPLACE FUNCTION decrement_credit()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  cur integer;
BEGIN
  SELECT credits_remaining INTO cur FROM profiles WHERE id = auth.uid();
  IF cur IS NULL THEN
    RAISE EXCEPTION 'No profile found';
  END IF;
  IF cur <= 0 THEN
    RETURN 0;
  END IF;
  UPDATE profiles SET credits_remaining = cur - 1 WHERE id = auth.uid();
  RETURN cur - 1;
END;
$$;

GRANT EXECUTE ON FUNCTION decrement_credit() TO authenticated;
