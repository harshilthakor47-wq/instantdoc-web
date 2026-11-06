/*
# Add user_id to invoices table and switch to owner-scoped RLS

1. Modified Tables
- `invoices`
  - Add `user_id` column (uuid, NOT NULL, defaults to auth.uid()) linked to auth.users
  - Add foreign key constraint referencing auth.users(id) ON DELETE CASCADE

2. Security Changes
- Drop existing anon/public CRUD policies (single-tenant policies)
- RLS remains enabled
- Create 4 new owner-scoped policies (SELECT/INSERT/UPDATE/DELETE) for authenticated users only
- All policies check auth.uid() = user_id
- user_id column has DEFAULT auth.uid() so frontend inserts that omit user_id still satisfy WITH CHECK

3. Important Notes
- Breaking change: app now requires authentication (Supabase email/password)
- Existing shared test data (1 row from anon era) is deleted since it has no owner
- The anon role can no longer access any invoices — only authenticated users
*/

-- Clean up existing anon-era rows that have no owner
DELETE FROM invoices;

-- Add user_id column with default
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS user_id uuid;
ALTER TABLE invoices ALTER COLUMN user_id SET NOT NULL;
ALTER TABLE invoices ALTER COLUMN user_id SET DEFAULT auth.uid();

-- Add foreign key constraint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'invoices_user_id_fkey'
  ) THEN
    ALTER TABLE invoices
      ADD CONSTRAINT invoices_user_id_fkey
      FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;
END $$;

-- Create index for faster user-scoped queries
CREATE INDEX IF NOT EXISTS invoices_user_id_idx ON invoices(user_id);

-- Drop old single-tenant policies
DROP POLICY IF EXISTS "anon_select_invoices" ON invoices;
DROP POLICY IF EXISTS "anon_insert_invoices" ON invoices;
DROP POLICY IF EXISTS "anon_update_invoices" ON invoices;
DROP POLICY IF EXISTS "anon_delete_invoices" ON invoices;

-- Create new owner-scoped policies (authenticated only)
DROP POLICY IF EXISTS "select_own_invoices" ON invoices;
CREATE POLICY "select_own_invoices" ON invoices FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_invoices" ON invoices;
CREATE POLICY "insert_own_invoices" ON invoices FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_invoices" ON invoices;
CREATE POLICY "update_own_invoices" ON invoices FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_invoices" ON invoices;
CREATE POLICY "delete_own_invoices" ON invoices FOR DELETE
  TO authenticated USING (auth.uid() = user_id);