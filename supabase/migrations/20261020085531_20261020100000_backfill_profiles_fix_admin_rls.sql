/*
# Backfill profiles and fix admin RLS policy

1. Trigger Update
- Recreate handle_new_user() to insert into public.profiles on every new auth user.
- Admin email (harshilzala47@gmail.com) => role ADMIN, credits 9999.
- All others => role USER, credits 10, status ACTIVE.
- ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email (idempotent re-runs).

2. One-Time Backfill
- Copy every existing auth.users row into public.profiles.
- Same admin/user credit logic. ON CONFLICT DO NOTHING.

3. RLS Policy Update
- Drop old "Allow admin full access" and "Allow users to read their own profile" policies.
- Create single "Admin can view all profiles" policy:
  - FOR ALL to authenticated.
  - USING: admin email via auth.jwt() OR own row (auth.uid() = id).
  - WITH CHECK: same condition.
- This lets the admin read all rows via supabase.from('profiles').select('*').

4. Important Notes
- Idempotent: trigger dropped+recreated, backfill uses ON CONFLICT DO NOTHING.
- No data loss: no DROP TABLE, no DELETE.
*/

-- 1. Trigger function
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, role, status, credits_remaining)
  VALUES (
    new.id,
    new.email,
    CASE WHEN new.email = 'harshilzala47@gmail.com' THEN 'ADMIN' ELSE 'USER' END,
    'ACTIVE',
    CASE WHEN new.email = 'harshilzala47@gmail.com' THEN 9999 ELSE 10 END
  )
  ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 2. Backfill existing users
INSERT INTO public.profiles (id, email, role, status, credits_remaining)
SELECT
  id,
  email,
  CASE WHEN email = 'harshilzala47@gmail.com' THEN 'ADMIN' ELSE 'USER' END,
  'ACTIVE',
  CASE WHEN email = 'harshilzala47@gmail.com' THEN 9999 ELSE 10 END
FROM auth.users
ON CONFLICT (id) DO NOTHING;

-- 3. RLS policy update
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow admin full access" ON public.profiles;
DROP POLICY IF EXISTS "Allow users to read their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Allow users to update their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Admin can view all profiles" ON public.profiles;

CREATE POLICY "Admin can view all profiles"
ON public.profiles
FOR ALL
TO authenticated
USING (
  auth.jwt() ->> 'email' = 'harshilzala47@gmail.com'
  OR auth.uid() = id
)
WITH CHECK (
  auth.jwt() ->> 'email' = 'harshilzala47@gmail.com'
  OR auth.uid() = id
);
