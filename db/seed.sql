-- ============================================================
-- ECCLIVION — Seed data (sumber: data-anggota-GKI_Kemang-Pratama-final-26022026.xlsx)
-- ============================================================

BEGIN;


COMMIT;
-- Chart of Accounts

-- Aset Tetap (contoh data awal)

-- Customer, Vendor, Donor

-- Vendor tambahan untuk Pengeluaran Dengan Penagihan


-- Kegiatan

-- Sinode Wilayah

-- Klasis

-- Database Gereja

-- Database Pendeta

-- Hubungan keluarga & penugasan pendeta (contoh dari sumber)


-- Anggaran

-- Akun COA & catatan untuk anggaran penerimaan (menu Anggaran Penerimaan)
UPDATE budgets SET coa_account='44400', notes='Anggaran pendapatan dari Grafika' WHERE activity_code='40.00.02.04' AND budget_type='Penerimaan';
UPDATE budgets SET coa_account='44300', notes='Pendapatan sewa ruangan' WHERE activity_code='40.00.02.03' AND budget_type='Penerimaan';
UPDATE budgets SET coa_account='44200', notes='Anggaran pendapatan operasional' WHERE activity_code='40.00.02.02' AND budget_type='Penerimaan';
UPDATE budgets SET coa_account='44100', notes='Persembahan HUT GKI' WHERE activity_code='40.00.02.01' AND budget_type='Penerimaan';
UPDATE budgets SET coa_account='41300', notes='Anggaran penerimaan TJBSW Jawa Timur' WHERE activity_code='40.00.01.03' AND budget_type='Penerimaan';
UPDATE budgets SET coa_account='41200', notes='Anggaran penerimaan TJBSW Jawa Tengah' WHERE activity_code='40.00.01.02' AND budget_type='Penerimaan';
UPDATE budgets SET coa_account='41100', notes='Anggaran penerimaan TJBSW Jawa Barat' WHERE activity_code='40.00.01.01' AND budget_type='Penerimaan';

-- Kode kegiatan untuk dua entry pengeluaran yang sebelumnya tanpa kode (berkas Anggaran Pengeluaran)
UPDATE budgets SET activity_code='03.01.01.01' WHERE activity_name='Keikutsertaan Kegiatan WCC, WCRCI & PGI asal GKI' AND budget_type='Pengeluaran';
UPDATE budgets SET activity_code='03.01.02.01' WHERE activity_name='Menghadiri Undangan-undangan seminar' AND budget_type='Pengeluaran';

-- Tanggal approval dari berkas Approval Anggaran (27 April 2026)
UPDATE budgets SET approval_date='2026-04-27' WHERE status='Approved';

-- Penerimaan Tunai 2026

-- Penerimaan Dengan Penagihan (dari berkas sumber)

-- Penyetuju penerimaan tunai yang sudah dijurnal (workflow Approval Penerimaan)
UPDATE cash_receipts SET approved_by='Sinode GKI' WHERE status='Sudah Dijurnal';

-- Akun pendapatan (kredit jurnal penerimaan) untuk penerimaan tunai — dari berkas Jurnal Penerimaan
UPDATE cash_receipts SET income_account='41100' WHERE doc_number IN ('TJBS-001','TJBS-003','TJBS-006');  -- SW Jawa Barat
UPDATE cash_receipts SET income_account='41200' WHERE doc_number IN ('TJBS-002','TJBS-005');             -- SW Jawa Tengah
UPDATE cash_receipts SET income_account='41300' WHERE doc_number IN ('TJBS-004','TJBS-007');             -- SW Jawa Timur
UPDATE cash_receipts SET income_account='43100' WHERE doc_number='CASH-001';                             -- Pendapatan bunga deposito
UPDATE cash_receipts SET income_account='43200' WHERE doc_number IN ('CASH-002','CASH-003');             -- Pendapatan Jasa Giro

-- Akun Piutang (debit jurnal piutang) untuk invoice ber-pendapatan — dari berkas Jurnal Piutang
UPDATE ar_invoices SET receivable_account='11201' WHERE invoice_number IN ('INV-AR-005','INV-001');

-- Invoice draft manual (jurnal piutang berstatus Draft) — dari berkas Jurnal Piutang (AR-edd)

-- Approval Jurnal — pengajuan jurnal penerimaan yang menunggu persetujuan (dari berkas Approval Jurnal)

-- Pengeluaran Uang Muka (dari berkas & detail Pengeluaran Uang Muka)


-- Pertanggungjawaban Uang Muka (dari berkas + detail Image 2)


-- Pengeluaran Tunai (dari berkas) — debit akun beban, kredit kas/bank

-- Vendor tambahan (dari berkas Pengeluaran Dengan Penagihan)

-- Pengeluaran Dengan Penagihan (opening balance utang — dari berkas)


-- AP invoice yang mengakui beban (muncul di Jurnal Utang) — dari berkas Jurnal Utang Pengeluaran


-- Neraca Pembuka per 01/01/2026 (dari berkas)


-- Jurnal Umum manual — contoh transaksi non-kas: penyusutan aset tetap Januari 2026

-- Setting Pengguna (identitas & konfigurasi)


-- Pengguna aplikasi (password_hash contoh — di produksi dibuat lewat endpoint agar ter-hash scrypt)
INSERT INTO app_users (username, email, full_name, role, user_level, password_hash, is_active) VALUES
  ('sinode',     'sinode@example.com', 'Sinode GKI',              'admin',       NULL, 'seed:ganti-melalui-aplikasi', TRUE),
  ('superadmin', 'system@example.com', 'Akun Sytem (Developer)',  'super_admin', NULL, 'seed:ganti-melalui-aplikasi', TRUE),
  ('user',       'user@example.com',   'Pengguna Standar',        'user',        NULL, 'seed:ganti-melalui-aplikasi', TRUE);

-- Izin (read-only, dikelola global)

-- Peran (RBAC)
INSERT INTO roles (name, description, is_system, is_active) VALUES
  ('super_admin', 'Akses penuh ke seluruh sistem (bypass seluruh izin)', TRUE, TRUE),
  ('admin', 'Administrator gereja — operasional keuangan & database', TRUE, TRUE),
  ('bendahara', 'Bendahara — menyetujui workflow keuangan & uang muka', FALSE, TRUE),
  ('user', 'Pengguna standar — akses lihat terbatas', TRUE, TRUE);

-- Izin global (read-only, guard web)
INSERT INTO permissions (name, guard_name, description, created_at) VALUES
  ('approve_advance_journal', 'web', 'Approve jurnal pengajuan uang muka', '2026-06-03 11:43'),
  ('approve_advance_request', 'web', 'Approve pengajuan uang muka', '2026-03-10 15:16'),
  ('create_advance_journal_draft', 'web', 'Buat draft jurnal pengajuan uang muka', '2026-06-03 11:43'),
  ('create_advance_settlement', 'web', 'Buat pertanggungjawaban uang muka', '2026-03-10 15:16'),
  ('approve_advance_settlement', 'web', 'Approve pertanggungjawaban uang muka', '2026-03-10 15:16'),
  ('view_advance_request', 'web', 'Melihat pengajuan uang muka', '2026-03-10 15:16'),
  ('edit_advance_request', 'web', 'Edit pengajuan uang muka', '2026-03-10 15:16'),
  ('delete_advance_request', 'web', 'Hapus pengajuan uang muka', '2026-03-10 15:16'),
  ('church_stats', 'web', 'Melihat Statistik Gereja untuk role Gereja', '2026-03-10 22:16'),
  ('classist_stats', 'web', 'Melihat stats classist', '2026-03-10 22:16'),
  ('synod_stats', 'web', 'Melihat statistik sinode wilayah', '2026-03-10 22:16'),
  ('create_expense', 'web', 'Buat pengeluaran baru', '2026-03-10 15:16'),
  ('edit_expense', 'web', 'Edit pengeluaran', '2026-03-10 15:16'),
  ('delete_expense', 'web', 'Hapus pengeluaran', '2026-03-10 15:16'),
  ('view_expense', 'web', 'Melihat daftar pengeluaran', '2026-03-10 15:16'),
  ('approve_expense', 'web', 'Approve pengeluaran tunai & penagihan', '2026-03-10 15:16'),
  ('post_expense_journal', 'web', 'Posting jurnal pengeluaran', '2026-06-03 11:43'),
  ('approve_expense_journal', 'web', 'Approve jurnal pengeluaran', '2026-06-03 11:43'),
  ('view_payable_journal', 'web', 'Melihat jurnal utang pengeluaran', '2026-06-03 11:43'),
  ('finance_approver', 'web', 'Menyetujui atau menolak workflow keuangan', '2026-06-03 11:43'),
  ('create_receipt', 'web', 'Buat penerimaan baru', '2026-03-10 15:16'),
  ('edit_receipt', 'web', 'Edit penerimaan', '2026-03-10 15:16'),
  ('delete_receipt', 'web', 'Hapus penerimaan', '2026-03-10 15:16'),
  ('view_receipt', 'web', 'Melihat daftar penerimaan', '2026-03-10 15:16'),
  ('approve_receipt', 'web', 'Approve penerimaan tunai & penagihan', '2026-03-10 15:16'),
  ('post_receipt_journal', 'web', 'Posting jurnal penerimaan', '2026-06-03 11:43'),
  ('approve_receipt_journal', 'web', 'Approve jurnal penerimaan', '2026-06-03 11:43'),
  ('view_receivable_journal', 'web', 'Melihat jurnal piutang', '2026-06-03 11:43'),
  ('create_budget', 'web', 'Buat anggaran baru', '2026-03-10 15:16'),
  ('edit_budget', 'web', 'Edit anggaran', '2026-03-10 15:16'),
  ('delete_budget', 'web', 'Hapus anggaran', '2026-03-10 15:16'),
  ('view_budget', 'web', 'Melihat daftar anggaran', '2026-03-10 15:16'),
  ('approve_budget', 'web', 'Approve anggaran penerimaan & pengeluaran', '2026-03-10 15:16'),
  ('view_budget_dashboard', 'web', 'Melihat dashboard anggaran', '2026-03-10 15:16'),
  ('view_cash_bank', 'web', 'Melihat buku kas & bank', '2026-06-03 11:43'),
  ('export_cash_bank', 'web', 'Export buku kas & bank', '2026-06-03 11:43'),
  ('view_opening_balance', 'web', 'Melihat neraca pembuka', '2026-06-03 11:43'),
  ('edit_opening_balance', 'web', 'Edit saldo awal neraca pembuka', '2026-06-03 11:43'),
  ('post_opening_balance', 'web', 'Posting neraca pembuka', '2026-06-03 11:43'),
  ('unlock_opening_balance', 'web', 'Buka kunci neraca pembuka', '2026-06-03 11:43'),
  ('view_general_journal', 'web', 'Melihat jurnal umum', '2026-06-03 11:43'),
  ('create_general_journal', 'web', 'Buat jurnal umum manual', '2026-06-03 11:43'),
  ('edit_general_journal', 'web', 'Edit jurnal umum manual', '2026-06-03 11:43'),
  ('delete_general_journal', 'web', 'Hapus jurnal umum manual', '2026-06-03 11:43'),
  ('view_general_ledger', 'web', 'Melihat buku besar', '2026-06-03 11:43'),
  ('view_trial_balance', 'web', 'Melihat neraca percobaan', '2026-06-03 11:43'),
  ('view_financial_report', 'web', 'Melihat laporan keuangan ISAK 35', '2026-06-03 11:43'),
  ('export_financial_report', 'web', 'Export laporan keuangan', '2026-06-03 11:43'),
  ('post_closing_journal', 'web', 'Posting jurnal penutup (tutup buku)', '2026-06-03 11:43'),
  ('cancel_closing_journal', 'web', 'Batalkan jurnal penutup', '2026-06-03 11:43'),
  ('view_asset', 'web', 'Melihat daftar aset tetap', '2026-03-10 15:16'),
  ('create_asset', 'web', 'Tambah aset tetap', '2026-03-10 15:16'),
  ('edit_asset', 'web', 'Edit aset tetap', '2026-03-10 15:16'),
  ('delete_asset', 'web', 'Hapus aset tetap', '2026-03-10 15:16'),
  ('view_depreciation', 'web', 'Melihat depresiasi & jurnal depresiasi', '2026-03-10 15:16'),
  ('view_member', 'web', 'Melihat database anggota', '2026-03-10 22:16'),
  ('create_member', 'web', 'Tambah data anggota', '2026-03-10 22:16'),
  ('edit_member', 'web', 'Edit data anggota', '2026-03-10 22:16'),
  ('delete_member', 'web', 'Hapus data anggota', '2026-03-10 22:16'),
  ('view_family', 'web', 'Melihat data keluarga', '2026-03-10 22:16'),
  ('view_pastor', 'web', 'Melihat database pendeta', '2026-03-10 22:16'),
  ('view_church', 'web', 'Melihat database gereja', '2026-03-10 22:16'),
  ('view_service', 'web', 'Melihat data pelayanan', '2026-03-10 22:16'),
  ('view_coa', 'web', 'Melihat chart of accounts', '2026-03-10 15:16'),
  ('manage_coa', 'web', 'Kelola chart of accounts', '2026-03-10 15:16'),
  ('manage_department', 'web', 'Kelola bidang & departemen', '2026-03-10 15:16'),
  ('manage_position', 'web', 'Kelola jabatan', '2026-03-10 15:16'),
  ('manage_customer', 'web', 'Kelola data customer', '2026-03-10 15:16'),
  ('manage_vendor', 'web', 'Kelola data vendor', '2026-03-10 15:16'),
  ('manage_donor', 'web', 'Kelola data donor', '2026-03-10 15:16'),
  ('manage_settings', 'web', 'Kelola setting pengguna & organisasi', '2026-06-03 11:43'),
  ('manage_user', 'web', 'Kelola pengguna aplikasi', '2026-06-03 11:43'),
  ('manage_role', 'web', 'Kelola peran dan hak aksesnya', '2026-06-03 11:43'),
  ('view_permission', 'web', 'Melihat daftar izin global', '2026-06-03 11:43');

-- Pemetaan izin per peran (super_admin dikosongkan karena bypass akses penuh)
INSERT INTO role_permissions (role_id, perm_id)
  SELECT r.role_id, p.perm_id FROM roles r, permissions p
  WHERE r.name='admin' AND p.name IN ('approve_advance_journal', 'approve_advance_request', 'create_advance_journal_draft', 'create_advance_settlement', 'approve_advance_settlement', 'view_advance_request', 'edit_advance_request', 'delete_advance_request', 'create_expense', 'edit_expense', 'delete_expense', 'view_expense', 'approve_expense', 'post_expense_journal', 'approve_expense_journal', 'view_payable_journal', 'create_receipt', 'edit_receipt', 'delete_receipt', 'view_receipt', 'approve_receipt', 'post_receipt_journal', 'approve_receipt_journal', 'view_receivable_journal', 'create_budget', 'edit_budget', 'delete_budget', 'view_budget', 'approve_budget', 'view_budget_dashboard', 'view_cash_bank', 'export_cash_bank', 'view_opening_balance', 'edit_opening_balance', 'post_opening_balance', 'unlock_opening_balance', 'view_general_journal', 'create_general_journal', 'edit_general_journal', 'delete_general_journal', 'view_general_ledger', 'view_trial_balance', 'view_financial_report', 'export_financial_report', 'post_closing_journal', 'cancel_closing_journal', 'view_asset', 'create_asset', 'edit_asset', 'delete_asset', 'view_depreciation', 'view_member', 'create_member', 'edit_member', 'delete_member', 'view_family', 'view_pastor', 'view_church', 'view_service', 'view_coa', 'manage_coa', 'manage_department', 'manage_position', 'manage_customer', 'manage_vendor', 'manage_donor', 'synod_stats');
INSERT INTO role_permissions (role_id, perm_id)
  SELECT r.role_id, p.perm_id FROM roles r, permissions p
  WHERE r.name='bendahara' AND p.name IN ('approve_advance_journal', 'approve_advance_request', 'create_advance_journal_draft', 'create_advance_settlement', 'approve_advance_settlement', 'view_advance_request', 'view_expense', 'approve_expense', 'approve_expense_journal', 'view_payable_journal', 'view_receipt', 'approve_receipt', 'approve_receipt_journal', 'view_receivable_journal', 'view_budget', 'approve_budget', 'view_budget_dashboard', 'view_cash_bank', 'export_cash_bank', 'view_general_journal', 'view_general_ledger', 'view_trial_balance', 'view_financial_report', 'export_financial_report');
INSERT INTO role_permissions (role_id, perm_id)
  SELECT r.role_id, p.perm_id FROM roles r, permissions p
  WHERE r.name='user' AND p.name IN ('classist_stats', 'view_expense', 'view_receipt', 'view_budget', 'view_cash_bank', 'view_member', 'view_family', 'view_church', 'view_service', 'view_asset', 'view_coa', 'view_general_journal', 'view_general_ledger', 'view_trial_balance', 'view_financial_report', 'view_budget_dashboard');
