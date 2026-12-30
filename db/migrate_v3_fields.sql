-- ============================================================
-- Migrasi v3 — Sinkronisasi field aplikasi <-> database
-- Idempotent: aman dijalankan berulang kali.
--   psql "$DATABASE_URL" -f db/migrate_v3_fields.sql
-- ============================================================

-- 1. Field form yang sebelumnya tidak punya kolom (hilang diam-diam)
ALTER TABLE members        ADD COLUMN IF NOT EXISTS region          VARCHAR(120);
ALTER TABLE budgets        ADD COLUMN IF NOT EXISTS department      VARCHAR(120);
ALTER TABLE ar_invoices    ADD COLUMN IF NOT EXISTS activity_code   VARCHAR(20);
ALTER TABLE ar_invoices    ADD COLUMN IF NOT EXISTS description     TEXT;
ALTER TABLE cash_advances  ADD COLUMN IF NOT EXISTS notes           TEXT;
ALTER TABLE ap_invoices    ADD COLUMN IF NOT EXISTS description     TEXT;
ALTER TABLE ap_invoices    ADD COLUMN IF NOT EXISTS payment_method  VARCHAR(30);
ALTER TABLE ap_invoices    ADD COLUMN IF NOT EXISTS pay_date_plan   DATE;
ALTER TABLE ap_invoices    ADD COLUMN IF NOT EXISTS bank_info       VARCHAR(200);

-- 1b. Konsistensi panjang kolom: pastors.blood_type disamakan dengan members (VARCHAR 10)
ALTER TABLE pastors ALTER COLUMN blood_type TYPE VARCHAR(10);

-- 2. State alur kerja (approver chain, tahap pembayaran, draft baris jurnal,
--    alasan penolakan, tanggal persetujuan, dsb.) — satu kolom JSONB per tabel.
ALTER TABLE cash_receipts       ADD COLUMN IF NOT EXISTS workflow JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE ar_invoices         ADD COLUMN IF NOT EXISTS workflow JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE journal_approvals   ADD COLUMN IF NOT EXISTS workflow JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE cash_advances       ADD COLUMN IF NOT EXISTS workflow JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE advance_settlements ADD COLUMN IF NOT EXISTS workflow JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE cash_expenses       ADD COLUMN IF NOT EXISTS workflow JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE ap_invoices         ADD COLUMN IF NOT EXISTS workflow JSONB NOT NULL DEFAULT '{}'::jsonb;

-- 3. Koleksi client-side yang sebelumnya tidak pernah dikirim ke server
--    (draft Jurnal Penerimaan & Jurnal Piutang).
CREATE TABLE IF NOT EXISTS app_collections (
    name        VARCHAR(60) PRIMARY KEY,
    data        JSONB       NOT NULL DEFAULT '[]'::jsonb,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- Koreksi awal penyusutan aset tetap
-- Data lama menyimpan dep_start yang dipaksa ke bulan Neraca Pembuka,
-- sehingga akumulasi penyusutan aset yang dibeli sebelum sistem dipakai
-- terhitung nol. Penyusutan seharusnya berjalan sejak bulan perolehan.
-- ============================================================
UPDATE fixed_assets
   SET dep_start = to_char(purchase_date, 'YYYY-MM')
 WHERE purchase_date IS NOT NULL
   AND (dep_start IS NULL OR dep_start <> to_char(purchase_date, 'YYYY-MM'));

-- ============================================================
-- Status posting Jurnal Umum
-- Buku Besar hanya mencatat jurnal yang sudah diposting. Jurnal
-- umum yang sudah ada sebelum aturan ini diberlakukan dianggap
-- sudah diposting agar Buku Besar lama tidak berubah.
-- ============================================================
-- Kolom ditambahkan dengan default 'Posted' agar seluruh baris LAMA otomatis
-- berstatus Posted, lalu defaultnya diubah menjadi 'Draft' untuk baris BARU.
-- Blok hanya berjalan bila kolom belum ada, sehingga menjalankan ulang berkas
-- ini tidak akan mengubah jurnal yang sengaja disimpan sebagai draft.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_name = 'general_journals' AND column_name = 'status') THEN
    ALTER TABLE general_journals ADD COLUMN status VARCHAR(15) NOT NULL DEFAULT 'Posted';
    ALTER TABLE general_journals ALTER COLUMN status SET DEFAULT 'Draft';
    ALTER TABLE general_journals ADD COLUMN posted_date DATE;
    ALTER TABLE general_journals ADD COLUMN posted_by   VARCHAR(120);
    UPDATE general_journals SET posted_date = journal_date;
  END IF;
END $$;

-- ============================================================
-- Lebar kolom status
-- Alur kerja memakai label panjang seperti "Diajukan untuk Jurnal"
-- (21 karakter) yang melampaui VARCHAR(20), sehingga penyimpanan
-- gagal dengan galat "value too long". Seluruh kolom status
-- disamakan menjadi VARCHAR(30) agar label alur kerja muat.
-- ============================================================
ALTER TABLE cash_advances       ALTER COLUMN status           TYPE VARCHAR(30);
ALTER TABLE advance_settlements ALTER COLUMN status           TYPE VARCHAR(30);
ALTER TABLE advance_settlements ALTER COLUMN requester_status TYPE VARCHAR(30);
ALTER TABLE advance_settlements ALTER COLUMN checker_status   TYPE VARCHAR(30);
ALTER TABLE advance_settlements ALTER COLUMN approver_status  TYPE VARCHAR(30);
ALTER TABLE advance_settlements ALTER COLUMN finance_status   TYPE VARCHAR(30);
ALTER TABLE cash_expenses       ALTER COLUMN status           TYPE VARCHAR(30);
ALTER TABLE cash_receipts       ALTER COLUMN status           TYPE VARCHAR(30);
ALTER TABLE ap_invoices         ALTER COLUMN status           TYPE VARCHAR(30);
ALTER TABLE ap_invoices         ALTER COLUMN payment_status   TYPE VARCHAR(30);
ALTER TABLE ar_invoices         ALTER COLUMN status           TYPE VARCHAR(30);
ALTER TABLE ar_invoices         ALTER COLUMN payment_status   TYPE VARCHAR(30);
ALTER TABLE journal_approvals   ALTER COLUMN status           TYPE VARCHAR(30);
ALTER TABLE journal_approvals   ALTER COLUMN approval_type    TYPE VARCHAR(30);
ALTER TABLE budgets             ALTER COLUMN status           TYPE VARCHAR(30);
ALTER TABLE general_journals    ALTER COLUMN status           TYPE VARCHAR(30);

-- ============================================================
-- Anggaran pengeluaran/penerimaan menunjuk KODE KEGIATAN
-- Menu Anggaran tidak memiliki kolom Akun COA; kolom budget_account
-- pada invoice berisi kode kegiatan (mis. 02.01.01.02), bukan kode
-- akun. Karena itu:
--   1. foreign key ke chart_of_accounts dilepas, dan
--   2. lebar kolom disamakan dengan activity_code (VARCHAR 20)
--      agar kode kegiatan bertingkat muat.
-- Akun COA tetap dipilih terpisah saat input invoice (akun utang)
-- dan saat pembuatan Jurnal Utang / Jurnal Pengeluaran.
-- ============================================================
ALTER TABLE ap_invoices DROP CONSTRAINT IF EXISTS ap_invoices_budget_account_fkey;
ALTER TABLE ar_invoices DROP CONSTRAINT IF EXISTS ar_invoices_budget_account_fkey;
ALTER TABLE ap_invoices ALTER COLUMN budget_account TYPE VARCHAR(20);
ALTER TABLE ar_invoices ALTER COLUMN budget_account TYPE VARCHAR(20);

-- ============================================================
-- JURNAL KOREKSI (Reversal & Correcting Entry)
-- Jurnal yang sudah diposting tidak boleh dihapus demi menjaga
-- integritas buku dan jejak audit. Koreksi dilakukan dengan
-- menerbitkan jurnal balik (Reversal) dan jurnal pembetulan
-- (Correcting), melalui alur draft -> diajukan -> disetujui.
-- ============================================================
ALTER TABLE general_journals ADD COLUMN IF NOT EXISTS origin_ref        VARCHAR(60);
ALTER TABLE general_journals ADD COLUMN IF NOT EXISTS origin_module     VARCHAR(60);
ALTER TABLE general_journals ADD COLUMN IF NOT EXISTS correction_group  VARCHAR(60);
ALTER TABLE general_journals ADD COLUMN IF NOT EXISTS correction_reason TEXT;
ALTER TABLE general_journals ADD COLUMN IF NOT EXISTS submitted_by      VARCHAR(120);
ALTER TABLE general_journals ADD COLUMN IF NOT EXISTS submit_date       DATE;
ALTER TABLE general_journals ADD COLUMN IF NOT EXISTS approver_name     VARCHAR(120);
ALTER TABLE general_journals ADD COLUMN IF NOT EXISTS approver_id       INTEGER;
ALTER TABLE general_journals ADD COLUMN IF NOT EXISTS approved_date     DATE;
ALTER TABLE general_journals ADD COLUMN IF NOT EXISTS reject_reason     TEXT;

-- ============================================================
-- BIDANG & DEPARTEMEN — struktur unit pelayanan
-- Tabel departments semula hanya menyimpan id, nama, dan catatan,
-- sehingga kode unit, tingkat (bidang/BPJ), jenis BPJ, induk
-- bidang, keterangan, dan status yang diisi di form hilang saat
-- disimpan. Akibatnya BPJ tidak menginduk ke bidangnya dan kolom
-- pada berkas export keluar kosong.
-- ============================================================
ALTER TABLE departments ADD COLUMN IF NOT EXISTS kode_unit  VARCHAR(10);
ALTER TABLE departments ADD COLUMN IF NOT EXISTS level      VARCHAR(10) NOT NULL DEFAULT 'bidang';
ALTER TABLE departments ADD COLUMN IF NOT EXISTS bpj_type   VARCHAR(40);
ALTER TABLE departments ADD COLUMN IF NOT EXISTS parent_id  INTEGER REFERENCES departments(department_id);
ALTER TABLE departments ADD COLUMN IF NOT EXISTS keterangan TEXT;
ALTER TABLE departments ADD COLUMN IF NOT EXISTS status     VARCHAR(20) NOT NULL DEFAULT 'Aktif';
CREATE UNIQUE INDEX IF NOT EXISTS departments_kode_unit_uq
  ON departments (kode_unit) WHERE kode_unit IS NOT NULL;

-- ============================================================
-- Proteksi permission yang diset oleh Super Admin
-- ============================================================
ALTER TABLE role_permissions ADD COLUMN IF NOT EXISTS set_by_superadmin BOOLEAN NOT NULL DEFAULT FALSE;

-- Perbarui kata sandi bawaan yang masih menggunakan placeholder seed
UPDATE app_users
   SET password_hash = 'scrypt:442bdc06fe67231b4788a33ac689790d:a86574fbaa3e90128b7dc4a12cef2b5dccd8263072f9db7a5eb82c27071e2076103418d216621ec1f1da2026b67bba695768a10ada7a3ed01cd7d745eb3fc02d'
 WHERE email = 'system@example.com' AND (password_hash LIKE 'seed:%' OR password_hash IS NULL);

UPDATE app_users
   SET password_hash = 'scrypt:7122c494f4dca69bb8e6ccf1a2a3c0e1:1dd06c30a762a7a0c1157690324b4ee5e3cc10d128d4406d7cedc38131bb11eeaef3d7ad3371dfb32febf2f2e5aedbe63064c11198c04be3add90618b82e78d3'
 WHERE email = 'sinode@example.com' AND (password_hash LIKE 'seed:%' OR password_hash IS NULL);

UPDATE app_users
   SET password_hash = 'scrypt:31a3c044d66d74c1ac40845b129a1ecc:c67df5e5b0879c5e017be6da76824f2de0751d72e4d74774ac707c1f1af66d58a8649953996739d92e4e8d990eb5cf7ac18b73c8815b585bffef372a7963cf9d'
 WHERE email = 'user@example.com' AND (password_hash LIKE 'seed:%' OR password_hash IS NULL);

-- ============================================================
-- Izin view_role — Melihat daftar peran (read-only, tanpa ubah)
-- Idempotent: ON CONFLICT DO NOTHING
-- ============================================================
INSERT INTO permissions (name, guard_name, description, created_at)
VALUES ('view_role', 'web', 'Melihat daftar peran dan hak aksesnya', NOW())
ON CONFLICT (name) DO NOTHING;

-- Berikan view_role ke role admin secara default
INSERT INTO role_permissions (role_id, perm_id)
SELECT r.role_id, p.perm_id
  FROM roles r, permissions p
 WHERE r.name = 'admin' AND p.name = 'view_role'
ON CONFLICT DO NOTHING;
