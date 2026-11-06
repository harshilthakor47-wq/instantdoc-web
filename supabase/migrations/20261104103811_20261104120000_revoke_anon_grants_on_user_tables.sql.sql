/*
# Revoke anon grants on user-owned tables

## Context
This app requires authentication (email/password sign-in). All user-facing data
tables (invoices, profiles, user_profiles) have RLS policies scoped to
`TO authenticated` with `auth.uid()` ownership checks. However, the `anon`
role still holds CRUD grants on these tables from earlier migrations.

When RLS is enabled, the `anon` role's policies return zero rows (there are no
`anon`-scoped policies), so data is not currently exposed. But the grants
violate least-privilege: if an `anon`-scoped policy were ever accidentally
added, `anon` would immediately have full CRUD. Removing the grants ensures
the database enforces "authenticated only" at the privilege level, not just
at the policy level.

## Changes
1. `invoices` — REVOKE SELECT, INSERT, UPDATE, DELETE FROM anon
   (authenticated retains full CRUD; policies are already owner-scoped).
2. `profiles` — REVOKE SELECT, INSERT, UPDATE, DELETE FROM anon
   (authenticated retains full CRUD via admin + self-access policies).
3. `user_profiles` — REVOKE SELECT, INSERT, UPDATE, DELETE FROM anon
   (authenticated retains SELECT + UPDATE via own-profile policies).
   INSERT and DELETE are also revoked from authenticated because no INSERT or
   DELETE policy exists on user_profiles (profiles are auto-created by a
   trigger, and deletion cascades from auth.users). Keeping the grants would
   be dead privilege that RLS blocks anyway.

## Security Impact
- `anon` can no longer reach invoices, profiles, or user_profiles through the
  Data API. Unauthenticated requests get `42501 permission denied`.
- Authenticated users retain exactly the access they need, bounded by RLS.
- No data is lost, no policies changed, no columns altered.
*/

REVOKE SELECT, INSERT, UPDATE, DELETE ON invoices FROM anon;
REVOKE SELECT, INSERT, UPDATE, DELETE ON profiles FROM anon;
REVOKE SELECT, INSERT, UPDATE, DELETE ON user_profiles FROM anon;

-- user_profiles has no INSERT or DELETE policy, so those grants are dead
-- privilege on authenticated too. Remove them so the grant surface matches
-- the actual policy surface.
REVOKE INSERT, DELETE ON user_profiles FROM authenticated;
