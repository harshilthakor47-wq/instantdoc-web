/*
# Add platform controls to app_settings

## Purpose
Adds two administrative controls backed by the existing single-row
`app_settings` config store: a Razorpay payments on/off switch and a
system-wide broadcast notice (text + active flag) that renders as a
dismissible banner across all pages.

## 1. Modified Tables
- `app_settings` (existing single-row config table, id = 1):
  - `payments_enabled` (boolean, NOT NULL, default false) — when false the
    site hides the Razorpay checkout and shows a "15-Day Free Beta" badge.
  - `notice_text` (text, NOT NULL, default '') — the broadcast message.
  - `notice_active` (boolean, NOT NULL, default false) — when true (and
    notice_text is non-empty) the banner is shown to all visitors.

  All three columns are added with `IF NOT EXISTS` so the migration is safe
  to re-run. Because each has a NOT NULL default, the existing settings row
  (id = 1) is automatically backfilled — no separate UPDATE is required.

## 2. Security
- No policy or grant changes are needed. The existing policies already cover
  the new columns:
  - `app_settings_admin_all` (FOR ALL, TO authenticated, gated to the admin
    email via `auth.jwt()`) lets only the admin update the settings row,
    including the new columns.
  - `app_settings_select_all` (FOR SELECT, TO anon, authenticated, USING true)
    lets the anon-key frontend read the new columns so the banner and
    payments gate work for signed-out visitors too.
- Non-admin authenticated users retain read-only access; they cannot update
  any column because no UPDATE policy matches them.

## 3. Important Notes
- This migration is idempotent: re-running it has no effect.
- No data is dropped or renamed; existing `allow_signups` / `updated_at`
  columns are untouched.
*/

ALTER TABLE app_settings
  ADD COLUMN IF NOT EXISTS payments_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS notice_text text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS notice_active boolean NOT NULL DEFAULT false;
