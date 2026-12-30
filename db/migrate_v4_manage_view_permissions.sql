-- ============================================================
-- Migrasi v4 — Pemisahan Permission Manage & View (RBAC Idempotent)
-- Aman dijalankan berulang kali (idempotent):
--   psql "$DATABASE_URL" -f db/migrate_v4_manage_view_permissions.sql
--
-- Prinsip:
--   manage_* = tambah, edit, update, hapus, approve, reject, submit
--   view_*   = hanya menampilkan data (read-only)
-- ============================================================

-- ============================================================
-- 1. Pastikan seluruh Peran Bawaan Sistem Tersedia
-- ============================================================

INSERT INTO roles (name, description, is_system, is_active) VALUES
  ('super_admin', 'Akses penuh ke seluruh sistem (bypass seluruh izin)', TRUE, TRUE),
  ('admin',       'Administrator gereja — operasional keuangan & database', TRUE, TRUE),
  ('bendahara',   'Bendahara — menyetujui workflow keuangan & uang muka', FALSE, TRUE),
  ('user',        'Pengguna standar — akses lihat terbatas', TRUE, TRUE),
  ('Auditor',     'Auditor internal/eksternal — audit & pemeriksaan menyeluruh (read-only)', FALSE, TRUE),
  ('viewer',      'Pengamat data — hak akses hanya lihat (read-only)', FALSE, TRUE)
ON CONFLICT (name) DO NOTHING;

-- ============================================================
-- 2. Master Izin Global (Granular, View, dan Manage)
-- ============================================================

INSERT INTO permissions (name, guard_name, description, created_at) VALUES
  -- Izin View
  ('view_synod',            'web', 'Melihat data sinode wilayah',                                  NOW()),
  ('view_classis',          'web', 'Melihat data klasis',                                          NOW()),
  ('view_church',           'web', 'Melihat database gereja',                                      NOW()),
  ('view_pastor',           'web', 'Melihat database pendeta',                                     NOW()),
  ('view_family',           'web', 'Melihat data keluarga',                                        NOW()),
  ('view_service',          'web', 'Melihat data pelayanan',                                       NOW()),
  ('view_member',           'web', 'Melihat database anggota',                                     NOW()),
  ('view_asset',            'web', 'Melihat daftar aset tetap',                                    NOW()),
  ('view_depreciation',     'web', 'Melihat depresiasi & jurnal depresiasi',                       NOW()),
  ('view_coa',              'web', 'Melihat chart of accounts',                                    NOW()),
  ('view_department',       'web', 'Melihat bidang & departemen',                                  NOW()),
  ('view_position',         'web', 'Melihat jabatan & status pendeta',                             NOW()),
  ('view_master_data',      'web', 'Melihat master data (wilayah, suku, golongan darah, pekerjaan)', NOW()),
  ('view_customer',         'web', 'Melihat data customer',                                        NOW()),
  ('view_vendor',           'web', 'Melihat data vendor',                                          NOW()),
  ('view_donor',            'web', 'Melihat data donor',                                           NOW()),
  ('view_budget',           'web', 'Melihat daftar anggaran',                                      NOW()),
  ('view_budget_dashboard', 'web', 'Melihat dashboard anggaran',                                   NOW()),
  ('view_receipt',          'web', 'Melihat daftar penerimaan',                                    NOW()),
  ('view_receivable_journal','web','Melihat jurnal piutang',                                       NOW()),
  ('view_advance',          'web', 'Melihat data uang muka & pertanggungjawaban',                  NOW()),
  ('view_advance_request',  'web', 'Melihat pengajuan uang muka',                                  NOW()),
  ('view_expense',          'web', 'Melihat daftar pengeluaran',                                   NOW()),
  ('view_payable_journal',  'web', 'Melihat jurnal utang pengeluaran',                             NOW()),
  ('view_cash_bank',        'web', 'Melihat buku kas & bank',                                      NOW()),
  ('view_opening_balance',  'web', 'Melihat neraca pembuka',                                       NOW()),
  ('view_general_journal',  'web', 'Melihat jurnal umum',                                          NOW()),
  ('view_general_ledger',   'web', 'Melihat buku besar',                                           NOW()),
  ('view_trial_balance',    'web', 'Melihat neraca percobaan',                                     NOW()),
  ('view_financial_report', 'web', 'Melihat laporan keuangan ISAK 35',                             NOW()),
  ('view_settings',         'web', 'Melihat setting pengguna & organisasi',                         NOW()),
  ('view_user',             'web', 'Melihat daftar pengguna aplikasi',                              NOW()),
  ('view_role',             'web', 'Melihat daftar peran dan hak aksesnya',                         NOW()),
  ('view_permission',       'web', 'Melihat daftar izin global',                                   NOW()),
  ('view_audit_log',        'web', 'Melihat jejak audit (audit logs)',                              NOW()),
  ('view_backup',           'web', 'Melihat riwayat backup & restore',                             NOW()),
  ('view_diagnostics',      'web', 'Melihat halaman pemeriksaan sistem',                           NOW()),
  ('synod_stats',           'web', 'Melihat statistik sinode wilayah',                             NOW()),
  ('classist_stats',        'web', 'Melihat stats classist',                                       NOW()),
  ('church_stats',          'web', 'Melihat Statistik Gereja untuk role Gereja',                   NOW()),

  -- Izin Manage Terpadu
  ('manage_synod',          'web', 'Kelola sinode wilayah (tambah, edit, hapus)',                  NOW()),
  ('manage_classis',        'web', 'Kelola klasis (tambah, edit, hapus)',                          NOW()),
  ('manage_church',         'web', 'Kelola database gereja (tambah, edit, hapus)',                 NOW()),
  ('manage_pastor',         'web', 'Kelola database pendeta (tambah, edit, hapus)',                NOW()),
  ('manage_member',         'web', 'Kelola data anggota (tambah, edit, hapus)',                    NOW()),
  ('manage_asset',          'web', 'Kelola aset tetap (tambah, edit, hapus)',                      NOW()),
  ('manage_depreciation',   'web', 'Kelola perhitungan & jurnal depresiasi',                       NOW()),
  ('manage_coa',            'web', 'Kelola chart of accounts (tambah, edit, hapus)',               NOW()),
  ('manage_department',     'web', 'Kelola bidang & departemen (tambah, edit, hapus)',             NOW()),
  ('manage_position',       'web', 'Kelola jabatan & status (tambah, edit, hapus)',                NOW()),
  ('manage_master_data',    'web', 'Kelola master data (wilayah, suku, golongan darah, pekerjaan)', NOW()),
  ('manage_customer',       'web', 'Kelola data customer (tambah, edit, hapus)',                   NOW()),
  ('manage_vendor',         'web', 'Kelola data vendor (tambah, edit, hapus)',                     NOW()),
  ('manage_donor',          'web', 'Kelola data donor (tambah, edit, hapus)',                      NOW()),
  ('manage_budget',         'web', 'Kelola anggaran (tambah, edit, hapus, approve)',               NOW()),
  ('manage_receipt',        'web', 'Kelola penerimaan (tambah, edit, hapus, approve, jurnal)',     NOW()),
  ('manage_expense',        'web', 'Kelola pengeluaran (tambah, edit, hapus, approve, jurnal)',    NOW()),
  ('manage_advance',        'web', 'Kelola uang muka (tambah, edit, submit, approve, jurnal)',    NOW()),
  ('manage_cash_bank',      'web', 'Kelola kas & bank',                                            NOW()),
  ('manage_journal',        'web', 'Kelola jurnal umum & penyesuaian (tambah, edit, posting)',     NOW()),
  ('manage_opening_balance','web', 'Kelola neraca pembuka (edit, post, unlock)',                  NOW()),
  ('manage_closing',        'web', 'Kelola tutup buku & pembatalan jurnal penutup',                NOW()),
  ('manage_settings',       'web', 'Kelola setting pengguna & organisasi',                          NOW()),
  ('manage_user',           'web', 'Kelola pengguna aplikasi (tambah, edit, hapus)',               NOW()),
  ('manage_role',           'web', 'Kelola peran dan hak akses (tambah, edit, hapus)',             NOW()),
  ('manage_backup',         'web', 'Kelola backup & restore (buat backup, restore database)',     NOW()),

  -- Izin Granular Alur & Mutasi
  ('create_advance_request',      'web', 'Buat pengajuan uang muka baru',                          NOW()),
  ('edit_advance_request',        'web', 'Edit pengajuan uang muka',                               NOW()),
  ('delete_advance_request',      'web', 'Hapus pengajuan uang muka',                              NOW()),
  ('approve_advance_request',     'web', 'Approve pengajuan uang muka',                            NOW()),
  ('create_advance_journal_draft','web', 'Buat draft jurnal pengajuan uang muka',                  NOW()),
  ('approve_advance_journal',     'web', 'Approve jurnal pengajuan uang muka',                     NOW()),
  ('create_advance_settlement',   'web', 'Buat pertanggungjawaban uang muka',                      NOW()),
  ('approve_advance_settlement',  'web', 'Approve pertanggungjawaban uang muka',                   NOW()),
  ('create_expense',              'web', 'Buat pengeluaran baru',                                  NOW()),
  ('edit_expense',                'web', 'Edit pengeluaran',                                       NOW()),
  ('delete_expense',              'web', 'Hapus pengeluaran',                                      NOW()),
  ('approve_expense',             'web', 'Approve pengeluaran tunai & penagihan',                  NOW()),
  ('post_expense_journal',        'web', 'Posting jurnal pengeluaran',                             NOW()),
  ('approve_expense_journal',     'web', 'Approve jurnal pengeluaran',                             NOW()),
  ('create_receipt',              'web', 'Buat penerimaan baru',                                   NOW()),
  ('edit_receipt',                'web', 'Edit penerimaan',                                        NOW()),
  ('delete_receipt',              'web', 'Hapus penerimaan',                                       NOW()),
  ('approve_receipt',             'web', 'Approve penerimaan tunai & penagihan',                   NOW()),
  ('post_receipt_journal',        'web', 'Posting jurnal penerimaan',                              NOW()),
  ('approve_receipt_journal',     'web', 'Approve jurnal penerimaan',                              NOW()),
  ('create_budget',               'web', 'Buat anggaran baru',                                     NOW()),
  ('edit_budget',                 'web', 'Edit anggaran',                                          NOW()),
  ('delete_budget',               'web', 'Hapus anggaran',                                         NOW()),
  ('approve_budget',              'web', 'Approve anggaran penerimaan & pengeluaran',              NOW()),
  ('export_cash_bank',            'web', 'Export buku kas & bank',                                 NOW()),
  ('edit_opening_balance',        'web', 'Edit saldo awal neraca pembuka',                         NOW()),
  ('post_opening_balance',        'web', 'Posting neraca pembuka',                                 NOW()),
  ('unlock_opening_balance',      'web', 'Buka kunci neraca pembuka',                              NOW()),
  ('create_general_journal',      'web', 'Buat jurnal umum manual',                                NOW()),
  ('edit_general_journal',        'web', 'Edit jurnal umum manual',                                NOW()),
  ('delete_general_journal',      'web', 'Hapus jurnal umum manual',                               NOW()),
  ('export_financial_report',     'web', 'Export laporan keuangan',                                NOW()),
  ('post_closing_journal',        'web', 'Posting jurnal penutup (tutup buku)',                    NOW()),
  ('cancel_closing_journal',      'web', 'Batalkan jurnal penutup',                                NOW()),
  ('create_asset',                'web', 'Tambah aset tetap',                                      NOW()),
  ('edit_asset',                  'web', 'Edit aset tetap',                                        NOW()),
  ('delete_asset',                'web', 'Hapus aset tetap',                                       NOW()),
  ('create_member',               'web', 'Tambah data anggota',                                    NOW()),
  ('edit_member',                 'web', 'Edit data anggota',                                      NOW()),
  ('delete_member',               'web', 'Hapus data anggota',                                     NOW()),
  ('finance_approver',            'web', 'Menyetujui atau menolak workflow keuangan',              NOW())
ON CONFLICT (name) DO UPDATE
  SET description = EXCLUDED.description;

-- ============================================================
-- 3. Bersihkan role VIEWER dan AUDITOR dari SEMUA izin mutatif
-- ============================================================

DELETE FROM role_permissions
 WHERE role_id IN (SELECT role_id FROM roles WHERE name IN ('viewer', 'Auditor'))
   AND perm_id IN (
     SELECT perm_id FROM permissions
      WHERE name LIKE 'manage_%'
         OR name LIKE 'create_%'
         OR name LIKE 'edit_%'
         OR name LIKE 'delete_%'
         OR name LIKE 'approve_%'
         OR name LIKE 'post_%'
         OR name IN ('unlock_opening_balance', 'cancel_closing_journal', 'finance_approver')
   );

-- ============================================================
-- 4. Berikan SEMUA izin VIEW ke role VIEWER dan AUDITOR
-- ============================================================

INSERT INTO role_permissions (role_id, perm_id)
  SELECT r.role_id, p.perm_id
    FROM roles r, permissions p
   WHERE r.name IN ('viewer', 'Auditor')
     AND (p.name LIKE 'view_%' OR p.name IN ('synod_stats', 'classist_stats', 'church_stats'))
ON CONFLICT DO NOTHING;

-- ============================================================
-- 5. Berikan SEMUA izin ke role ADMIN
-- ============================================================

INSERT INTO role_permissions (role_id, perm_id)
  SELECT r.role_id, p.perm_id
    FROM roles r, permissions p
   WHERE r.name = 'admin'
ON CONFLICT DO NOTHING;

-- ============================================================
-- 6. Mapping izin ke role BENDAHARA
-- ============================================================

INSERT INTO role_permissions (role_id, perm_id)
  SELECT r.role_id, p.perm_id
    FROM roles r, permissions p
   WHERE r.name = 'bendahara'
     AND p.name IN (
       -- View referensi & laporan
       'view_synod', 'view_classis', 'view_church', 'view_pastor', 'view_member',
       'view_family', 'view_service', 'view_asset', 'view_depreciation', 'view_coa',
       'view_department', 'view_position', 'view_master_data', 'view_customer',
       'view_vendor', 'view_donor', 'view_settings', 'view_user', 'view_role',
       'view_permission', 'view_budget', 'view_budget_dashboard', 'view_receipt',
       'view_receivable_journal', 'view_advance', 'view_advance_request', 'view_expense',
       'view_payable_journal', 'view_cash_bank', 'view_opening_balance', 'view_general_journal',
       'view_general_ledger', 'view_trial_balance', 'view_financial_report', 'export_cash_bank', 'export_financial_report',
       -- Manage Keuangan
       'manage_budget', 'manage_receipt', 'manage_expense', 'manage_advance',
       'manage_cash_bank', 'manage_journal',
       -- Workflow approvals & actions
       'approve_advance_journal', 'approve_advance_request', 'approve_advance_settlement',
       'create_advance_journal_draft', 'create_advance_settlement', 'approve_budget',
       'approve_expense', 'approve_expense_journal', 'approve_receipt', 'approve_receipt_journal'
     )
ON CONFLICT DO NOTHING;

-- ============================================================
-- 7. Mapping izin ke role USER (Standar)
-- ============================================================

INSERT INTO role_permissions (role_id, perm_id)
  SELECT r.role_id, p.perm_id
    FROM roles r, permissions p
   WHERE r.name = 'user'
     AND p.name IN (
       'view_synod', 'view_classis', 'view_church', 'view_pastor', 'view_member',
       'view_family', 'view_service', 'view_asset', 'view_department', 'view_position',
       'view_master_data', 'view_customer', 'view_vendor', 'view_donor', 'view_role',
       'view_permission', 'view_budget', 'view_receipt', 'view_expense', 'view_advance',
       'view_cash_bank', 'view_general_journal', 'view_general_ledger', 'view_trial_balance',
       'view_financial_report', 'view_budget_dashboard', 'classist_stats'
     )
ON CONFLICT DO NOTHING;
