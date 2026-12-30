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

-- Pengguna aplikasi (kata sandi bawaan ter-hash scrypt: Superadmin123!, Admin123!, User123!)
INSERT INTO app_users (username, email, full_name, role, user_level, password_hash, is_active) VALUES
  ('sinode',     'sinode@example.com', 'Sinode GKI',              'admin',       NULL, 'scrypt:7122c494f4dca69bb8e6ccf1a2a3c0e1:1dd06c30a762a7a0c1157690324b4ee5e3cc10d128d4406d7cedc38131bb11eeaef3d7ad3371dfb32febf2f2e5aedbe63064c11198c04be3add90618b82e78d3', TRUE),
  ('superadmin', 'system@example.com', 'Akun Sytem (Developer)',  'super_admin', NULL, 'scrypt:442bdc06fe67231b4788a33ac689790d:a86574fbaa3e90128b7dc4a12cef2b5dccd8263072f9db7a5eb82c27071e2076103418d216621ec1f1da2026b67bba695768a10ada7a3ed01cd7d745eb3fc02d', TRUE),
  ('user',       'user@example.com',   'Pengguna Standar',        'user',        NULL, 'scrypt:31a3c044d66d74c1ac40845b129a1ecc:c67df5e5b0879c5e017be6da76824f2de0751d72e4d74774ac707c1f1af66d58a8649953996739d92e4e8d990eb5cf7ac18b73c8815b585bffef372a7963cf9d', TRUE);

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
