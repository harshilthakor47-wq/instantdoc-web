/*
# Create invoices table (single-tenant, no auth)

1. New Tables
- `invoices` — stores extracted invoice data from Gemini OCR
  - `id` (uuid, primary key)
  - `vendor_name` (text) — vendor/company name from invoice
  - `gstin` (text) — GST identification number
  - `invoice_number` (text) — invoice number
  - `invoice_date` (text) — invoice date
  - `taxable_amount` (text) — taxable amount before tax
  - `cgst` (text) — Central GST amount
  - `sgst` (text) — State GST amount
  - `igst` (text) — Integrated GST amount
  - `total_amount` (text) — total invoice amount
  - `file_name` (text) — name of the uploaded source file
  - `created_at` (timestamptz) — record creation time

2. Security
- Enable RLS on `invoices`.
- Allow anon + authenticated CRUD because the data is intentionally shared/public (no sign-in screen).
*/

CREATE TABLE IF NOT EXISTS invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_name text DEFAULT '',
  gstin text DEFAULT '',
  invoice_number text DEFAULT '',
  invoice_date text DEFAULT '',
  taxable_amount text DEFAULT '',
  cgst text DEFAULT '',
  sgst text DEFAULT '',
  igst text DEFAULT '',
  total_amount text DEFAULT '',
  file_name text DEFAULT '',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_select_invoices" ON invoices;
CREATE POLICY "anon_select_invoices" ON invoices FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_invoices" ON invoices;
CREATE POLICY "anon_insert_invoices" ON invoices FOR INSERT
  TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_invoices" ON invoices;
CREATE POLICY "anon_update_invoices" ON invoices FOR UPDATE
  TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_invoices" ON invoices;
CREATE POLICY "anon_delete_invoices" ON invoices FOR DELETE
  TO anon, authenticated USING (true);
