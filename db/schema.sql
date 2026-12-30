-- ============================================================
-- ECCLIVION — Church Finance & Management
-- Modul: Database Anggota (Member Management)
-- Database : PostgreSQL 14+
-- ============================================================

BEGIN;

DROP TABLE IF EXISTS ministry CASCADE;
DROP TABLE IF EXISTS member_families CASCADE;
DROP TABLE IF EXISTS members CASCADE;
DROP TABLE IF EXISTS departments CASCADE;
DROP TABLE IF EXISTS titles CASCADE;
DROP TABLE IF EXISTS member_status CASCADE;

-- ------------------------------------------------------------
-- Lookup: status keanggotaan
-- ------------------------------------------------------------
CREATE TABLE member_status (
    id            INTEGER PRIMARY KEY,
    member_status VARCHAR(50) NOT NULL,
    remarks       TEXT
);

-- ------------------------------------------------------------
-- Lookup: departemen / badan pelayanan
-- ------------------------------------------------------------
CREATE TABLE departments (
    department_id   INTEGER PRIMARY KEY,
    department_name VARCHAR(120) NOT NULL,
    remarks         TEXT,
    kode_unit       VARCHAR(10),                                  -- kode 4 digit, mis. 0200
    level           VARCHAR(10)  NOT NULL DEFAULT 'bidang',       -- bidang | bpj
    bpj_type        VARCHAR(40),                                  -- Komisi, Team, PokJa, Panitia…
    parent_id       INTEGER REFERENCES departments(department_id),-- induk bidang bagi BPJ
    keterangan      TEXT,
    status          VARCHAR(20)  NOT NULL DEFAULT 'Aktif'
);
CREATE UNIQUE INDEX departments_kode_unit_uq
  ON departments (kode_unit) WHERE kode_unit IS NOT NULL;

-- ------------------------------------------------------------
-- Lookup: jabatan pelayanan
-- ------------------------------------------------------------
CREATE TABLE titles (
    title_id   INTEGER PRIMARY KEY,
    title_name VARCHAR(80) NOT NULL,
    remarks    TEXT
);

-- ------------------------------------------------------------
-- Tabel utama: anggota jemaat
-- ------------------------------------------------------------
CREATE TABLE members (
    id                         VARCHAR(20) PRIMARY KEY,          -- ex: GKIKP-0001
    name_of_church             VARCHAR(120),
    member_number              VARCHAR(30),
    photo                      TEXT,
    member_name                VARCHAR(150) NOT NULL,
    gender                     VARCHAR(10) CHECK (gender IN ('Pria','Wanita')),
    ethnic                     VARCHAR(50),
    blood_type                 VARCHAR(10),
    last_education             VARCHAR(30),
    occupation                 VARCHAR(80),
    identity_card              VARCHAR(40),
    address                    TEXT,
    date_become_member         DATE,
    birthday                   DATE,
    city_of_birth              VARCHAR(80),
    email                      VARCHAR(120),
    mobile                     VARCHAR(40),
    baptism_date               DATE,
    confession_date            DATE,                              -- tanggal sidi
    spouse                     VARCHAR(150),
    spouse_birthday            DATE,
    date_of_leaving_membership DATE,
    destination_church         VARCHAR(150),
    date_of_death              DATE,
    notes                      TEXT,
    region                     VARCHAR(120),                      -- Wilayah (master data regions)
    member_status_id           INTEGER REFERENCES member_status(id),
    created_at                 TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at                 TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_members_name    ON members (member_name);
CREATE INDEX idx_members_gender  ON members (gender);
CREATE INDEX idx_members_joined  ON members (date_become_member);
CREATE INDEX idx_members_status  ON members (member_status_id);

-- ------------------------------------------------------------
-- Anggota keluarga (anak / tanggungan)
-- ------------------------------------------------------------
CREATE TABLE member_families (
    family_id        VARCHAR(30) PRIMARY KEY,                     -- ex: GKIKP-0019-1
    member_id        VARCHAR(20) NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    child_member_id  VARCHAR(20) REFERENCES members(id),
    child_name       VARCHAR(150) NOT NULL,
    gender           VARCHAR(10),
    child_birthday   DATE,
    last_education   VARCHAR(30),
    occupation       VARCHAR(80),
    mobile_phone     VARCHAR(40),
    member_status_id INTEGER REFERENCES member_status(id)
);

-- ------------------------------------------------------------
-- Riwayat pelayanan anggota
-- ------------------------------------------------------------
CREATE TABLE ministry (
    ministry_id   SERIAL PRIMARY KEY,
    member_id     VARCHAR(20) NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    department_id INTEGER NOT NULL REFERENCES departments(department_id),
    title_id      INTEGER REFERENCES titles(title_id),
    period_start  DATE,
    period_end    DATE,
    doc_number    VARCHAR(60),
    doc_date      DATE,
    remarks       TEXT
);

CREATE INDEX idx_ministry_member ON ministry (member_id);

-- ------------------------------------------------------------
-- View: status efektif + usia (dipakai dashboard)
-- ------------------------------------------------------------
CREATE OR REPLACE VIEW v_members AS
SELECT m.*,
       CASE
         WHEN m.date_of_death IS NOT NULL THEN 'Meninggal'
         WHEN m.date_of_leaving_membership IS NOT NULL THEN 'Pindah'
         ELSE 'Aktif'
       END AS effective_status,
       DATE_PART('year', AGE(CURRENT_DATE, m.birthday))::int AS age,
       CASE
         WHEN DATE_PART('year', AGE(CURRENT_DATE, m.birthday)) < 13 THEN 'Anak (0-12)'
         WHEN DATE_PART('year', AGE(CURRENT_DATE, m.birthday)) < 18 THEN 'Remaja (13-17)'
         WHEN DATE_PART('year', AGE(CURRENT_DATE, m.birthday)) < 31 THEN 'Pemuda (18-30)'
         WHEN DATE_PART('year', AGE(CURRENT_DATE, m.birthday)) < 60 THEN 'Dewasa (31-59)'
         ELSE 'Senior (60+)'
       END AS age_group
FROM members m;

-- ------------------------------------------------------------
-- Trigger: updated_at otomatis
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_members_updated
BEFORE UPDATE ON members
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMIT;

-- ============================================================
-- Chart of Accounts (bagan akun keuangan)
-- ============================================================
CREATE TABLE chart_of_accounts (
    code            VARCHAR(10)  PRIMARY KEY,
    account_name    VARCHAR(150) NOT NULL,
    account_type    VARCHAR(30)  NOT NULL,   -- Aset, Liabilitas, Aset Netto, Pendapatan, Biaya
    category        VARCHAR(80),
    classification  VARCHAR(10)  NOT NULL DEFAULT 'Detail',  -- Header / Detail
    normal_balance  VARCHAR(10),             -- Debit / Kredit
    fund_type       VARCHAR(30),             -- Tanpa Pembatasan / Dengan Pembatasan
    status          VARCHAR(15)  NOT NULL DEFAULT 'Aktif',   -- Aktif / Nonaktif
    description     TEXT
);

-- ============================================================
-- Aset Tetap (fixed assets) & penyusutan
-- ============================================================
CREATE TABLE fixed_assets (
    code            VARCHAR(30)  PRIMARY KEY,               -- Kode Aset
    asset_name      VARCHAR(150) NOT NULL,                  -- Nama Aset
    category        VARCHAR(80)  NOT NULL,                  -- Kategori (Tanah, Gedung dan Bangunan, dst.)
    source_type     VARCHAR(40)  NOT NULL,                  -- Jenis Sumber (Pembelian, Hibah/Sumbangan, ...)
    location        VARCHAR(120),                           -- Lokasi
    purchase_date   DATE         NOT NULL,                  -- Tanggal Pembelian
    purchase_price  NUMERIC(18,2) NOT NULL,                 -- Harga Pembelian
    residual_value  NUMERIC(18,2) DEFAULT 0,                -- Nilai Residu
    useful_life     INTEGER,                                -- Umur Penyusutan (tahun)
    dep_start       VARCHAR(7),                             -- Perhitungan Penyusutan Dimulai (YYYY-MM)
    dep_method      VARCHAR(20)  DEFAULT 'Straight Line',   -- Straight Line / Double Declining
    condition       VARCHAR(30)  NOT NULL,                  -- Kondisi (Baik, Rusak Ringan, Rusak Berat)
    asset_status    VARCHAR(30)  DEFAULT 'Aktif',           -- Status Aset
    photo           TEXT,                                   -- Foto Aset (base64, maks ±200KB)
    legal_number    VARCHAR(80),                            -- Nomor Legalitas
    legal_doc_name  VARCHAR(200),                           -- nama berkas PDF legalitas
    legal_doc       TEXT,                                   -- Dokumen PDF Legalitas (base64, maks 5MB)
    description     TEXT,                                   -- Deskripsi
    asset_account   VARCHAR(10) REFERENCES chart_of_accounts(code),  -- CoA Akun Aset
    dep_expense_account VARCHAR(10) REFERENCES chart_of_accounts(code), -- Akun Biaya Penyusutan
    accum_dep_account   VARCHAR(10) REFERENCES chart_of_accounts(code), -- Akun Akumulasi Penyusutan
    no_depreciation BOOLEAN DEFAULT FALSE,                  -- Tidak / Berhenti Depresiasi
    book_value_override NUMERIC(18,2)                       -- Nilai Buku manual (hanya saat penyusutan berhenti)
);


-- ============================================================
-- Relasi usaha: Customer, Vendor, Donor
-- ============================================================
CREATE TABLE contacts (
    contact_type  VARCHAR(10)  NOT NULL,   -- customer / vendor / donor
    code          VARCHAR(30)  NOT NULL,   -- Kode
    contact_name  VARCHAR(150) NOT NULL,   -- Nama
    address       TEXT,                    -- Alamat
    village       VARCHAR(80),             -- Kelurahan
    district      VARCHAR(80),             -- Kecamatan
    city          VARCHAR(80),             -- Kota
    province      VARCHAR(80),             -- Provinsi
    country       VARCHAR(80) DEFAULT 'Indonesia',  -- Negara
    postal_code   VARCHAR(12),             -- Kode Pos
    phone         VARCHAR(30),             -- Nomor Telepon
    email         VARCHAR(120),            -- Email
    website       VARCHAR(150),            -- Website
    npwp          VARCHAR(30),             -- NPWP
    pic_name      VARCHAR(120),            -- Nama PIC
    mobile_phone  VARCHAR(30),             -- Mobile Phone
    remarks       TEXT,                    -- Keterangan
    PRIMARY KEY (contact_type, code)
);

-- ============================================================
-- Kegiatan (aktivitas penerimaan / pengeluaran)
-- ============================================================
CREATE TABLE activities (
    code           VARCHAR(20)  PRIMARY KEY,     -- Kode (mis. 01.00.01.01)
    activity_name  VARCHAR(200) NOT NULL,        -- Nama Kegiatan
    department     VARCHAR(120),                 -- Departemen
    activity_type  VARCHAR(20)  NOT NULL,        -- Tipe: Penerimaan / Pengeluaran
    description    TEXT,                         -- Deskripsi
    status         VARCHAR(15)  NOT NULL DEFAULT 'Aktif'   -- Aktif / Nonaktif
);

-- ============================================================
-- Sinode Wilayah
-- ============================================================
CREATE TABLE synods (
    synod_id   SERIAL       PRIMARY KEY,
    synod_name VARCHAR(150) NOT NULL,   -- Nama
    address    TEXT,                    -- Alamat
    phone      VARCHAR(30),             -- Telepon
    fax        VARCHAR(30),             -- Faks
    email      VARCHAR(120)             -- Email
);

-- ============================================================
-- Klasis
-- ============================================================
CREATE TABLE klasis (
    klasis_id    SERIAL       PRIMARY KEY,
    parent_synod VARCHAR(150),            -- Sinode Induk
    klasis_name  VARCHAR(150) NOT NULL,   -- Nama
    address      TEXT,                    -- Alamat
    phone        VARCHAR(30),             -- Telepon
    fax          VARCHAR(30),             -- Faks
    email        VARCHAR(120)             -- Email
);

-- ============================================================
-- Database Gereja
-- ============================================================
CREATE TABLE churches (
    church_id        SERIAL       PRIMARY KEY,
    klasis           VARCHAR(150),            -- Klasis
    photo            TEXT,                    -- Foto (data URI, dikompresi klien)
    church_name      VARCHAR(150) NOT NULL,   -- Nama
    address          TEXT,                    -- Alamat
    phone            VARCHAR(40),             -- Telepon
    fax              VARCHAR(40),             -- Faks
    email            VARCHAR(120),            -- Email
    latitude         VARCHAR(100),            -- Latitude
    longitude        VARCHAR(100),            -- Longitude
    institution_date DATE,                    -- Tanggal Institusi
    sidi_male        INTEGER NOT NULL DEFAULT 0,   -- Sidi Pria (dari tahun terbaru, backward compat)
    sidi_female      INTEGER NOT NULL DEFAULT 0,   -- Sidi Wanita
    baptism_male     INTEGER NOT NULL DEFAULT 0,   -- Baptisan Pria
    baptism_female   INTEGER NOT NULL DEFAULT 0,   -- Baptisan Wanita
    stats_yearly     JSONB   NOT NULL DEFAULT '[]'  -- Statistik per tahun [{year,sidi_m,sidi_f,bapt_m,bapt_f}]
    -- Total Sidi, Total Baptisan, Total Anggota dihitung otomatis
);

-- ============================================================
-- Database Pendeta
-- ============================================================
CREATE TABLE pastors (
    pastor_id        INTEGER      PRIMARY KEY,   -- ID
    photo            TEXT,                       -- Foto (data URI, dikompresi klien)
    pastor_name      VARCHAR(150) NOT NULL,      -- Nama
    gender           VARCHAR(15),                -- Jenis Kelamin
    blood_type       VARCHAR(10),                 -- Golongan Darah
    university       VARCHAR(150),               -- Lulusan Universitas
    last_education   VARCHAR(80),                -- Pendidikan Terakhir
    ktp              VARCHAR(25),                -- KTP
    address          TEXT,                       -- Alamat
    church           VARCHAR(150),               -- Gereja
    birthday         DATE,                       -- Tanggal Lahir
    birth_city       VARCHAR(80),                -- Kota Lahir
    ethnic           VARCHAR(40),                -- Suku
    email            VARCHAR(120),               -- Email
    phone            VARCHAR(40),                -- Telepon
    elder_date       DATE,                       -- Tgl Menjadi Penatua
    elder_church     VARCHAR(150),               -- Gereja Sebagai Penatua
    pastor_date      DATE,                       -- Tgl Menjadi Pendeta
    pastor_church    VARCHAR(150),               -- Gereja Sebagai Pendeta
    emeritus_date    DATE,                       -- Tanggal Emeritus
    termination_date DATE,                       -- Tanggal Pemberhentian
    death_date       DATE,                       -- Tanggal Meninggal
    status           VARCHAR(30) NOT NULL DEFAULT 'Aktif',  -- Aktif / Emeritus / Ditanggalkan / Meninggal Dunia
    notes            TEXT                        -- Catatan
);

CREATE TABLE pastor_families (
    pf_id      SERIAL PRIMARY KEY,
    pastor_id  INTEGER NOT NULL REFERENCES pastors(pastor_id) ON DELETE CASCADE,
    fam_name   VARCHAR(150) NOT NULL,   -- Nama
    relation   VARCHAR(30),             -- Hubungan (Istri/Suami/Anak/...)
    birthday   DATE,                    -- Tanggal Lahir
    occupation VARCHAR(100)             -- Pekerjaan
);

CREATE TABLE pastor_assignments (
    pa_id        SERIAL PRIMARY KEY,
    pastor_id    INTEGER NOT NULL REFERENCES pastors(pastor_id) ON DELETE CASCADE,
    church       VARCHAR(150),           -- Gereja
    title        VARCHAR(60),            -- Jabatan (Penatua/Pendeta/...)
    notes        TEXT,                   -- Catatan
    doc_number   VARCHAR(100),           -- No Dokumen
    doc_date     DATE,                   -- Tanggal Dokumen
    period_start DATE,                   -- Periode Mulai
    period_end   DATE                    -- Periode Berakhir
);

-- ============================================================
-- Anggaran (Budget)
-- ============================================================
CREATE TABLE budgets (
    budget_id     SERIAL        PRIMARY KEY,
    budget_type   VARCHAR(15)   NOT NULL,          -- Penerimaan / Pengeluaran
    activity_code VARCHAR(20)   NOT NULL,          -- Kode Kegiatan (tertaut menu Kegiatan)
    activity_name VARCHAR(200)  NOT NULL,          -- Kegiatan
    fiscal_year   VARCHAR(12)   NOT NULL DEFAULT '2025-2026',  -- Tahun anggaran berjalan
    budget_prev   NUMERIC(18,2) NOT NULL DEFAULT 0,   -- Anggaran tahun sebelumnya
    budget_cur    NUMERIC(18,2) NOT NULL DEFAULT 0,   -- Anggaran tahun berjalan
    realization   NUMERIC(18,2) NOT NULL DEFAULT 0,   -- Realisasi
    coa_account   VARCHAR(10) REFERENCES chart_of_accounts(code),  -- Akun COA
    department    VARCHAR(120),                       -- Departemen (anggaran pengeluaran)
    notes         TEXT,                                -- Catatan
    status        VARCHAR(30) NOT NULL DEFAULT 'Approved',         -- Draft / Approved / Ditolak
    submitted_by  VARCHAR(120),                       -- Diajukan oleh
    approved_by   VARCHAR(120),                       -- Disetujui oleh
    approval_date DATE                                -- Tgl Approval
    -- Varian (Rp), Varian (%), % Capai dihitung otomatis
);


-- ============================================================
-- Penerimaan Tunai (cash receipts)
-- ============================================================
CREATE TABLE cash_receipts (
    receipt_id    SERIAL        PRIMARY KEY,
    receipt_date  DATE          NOT NULL,                      -- Tanggal
    doc_number    VARCHAR(40)   NOT NULL,                      -- No. Bukti
    activity_code VARCHAR(20)   NOT NULL,                      -- Nama Kegiatan (tertaut menu Kegiatan & Anggaran Penerimaan)
    fund_type     VARCHAR(40)   NOT NULL DEFAULT 'Dana tanpa pembatasan',  -- Tipe Dana
    customer      VARCHAR(150),                                -- Pelanggan (tertaut menu Customer)
    bank_account  VARCHAR(10)   NOT NULL REFERENCES chart_of_accounts(code),  -- No. Rekening Bank (COA Aset)
    amount        NUMERIC(18,2) NOT NULL DEFAULT 0,            -- Nominal
    reference     VARCHAR(80),                                 -- Nomor Referensi
    description   TEXT,                                        -- Keterangan
    income_account VARCHAR(10)  REFERENCES chart_of_accounts(code),  -- Akun pendapatan (kredit jurnal penerimaan)
    status        VARCHAR(30)   NOT NULL DEFAULT 'Draft',      -- Draft / Pending / Disetujui / Ditolak / Sudah Dijurnal
    approved_by   VARCHAR(120),                             -- Disetujui oleh (workflow Approval Penerimaan)
    -- Prosedur: Draft -> diajukan (Pending) -> Disetujui/Ditolak -> Jurnal (Sudah Dijurnal);
    -- saat dijurnal, nominal menambah realisasi Anggaran Penerimaan kegiatan terkait
    workflow      JSONB NOT NULL DEFAULT '{}'::jsonb  -- State alur kerja (approvers, draft jurnal, dsb.)
);

-- ============================================================
-- Penerimaan Dengan Penagihan (AR invoices)
-- ============================================================
CREATE TABLE ar_invoices (
    invoice_id     SERIAL        PRIMARY KEY,
    invoice_date   DATE          NOT NULL,                    -- Tanggal
    invoice_number VARCHAR(40)   NOT NULL,                    -- No Invoice
    form_number    VARCHAR(60),                               -- Form (RCV-BILL-...)
    reference      VARCHAR(80),                               -- Ref
    customer       VARCHAR(150)  NOT NULL,                    -- Pelanggan (tertaut menu Customer)
    department     VARCHAR(100),                              -- Departemen
    fund_type      VARCHAR(40),                               -- Tipe Dana
    budget_account VARCHAR(20),                                       -- Kode kegiatan anggaran penerimaan (bukan akun COA)
    receivable_account VARCHAR(10) REFERENCES chart_of_accounts(code), -- Akun Piutang (debit jurnal piutang)
    bank_account   VARCHAR(10)   NOT NULL REFERENCES chart_of_accounts(code),  -- No Rekening Bank / Piutang
    due_date       DATE,                                      -- Jatuh Tempo
    payment_status VARCHAR(30)   NOT NULL DEFAULT 'Belum Lunas',  -- Belum Lunas / Lunas
    paid_date      DATE,                                      -- Tanggal pelunasan
    amount         NUMERIC(18,2) NOT NULL DEFAULT 0,          -- Nominal
    approved_by    VARCHAR(120),                              -- Disetujui Oleh
    status         VARCHAR(30)   NOT NULL DEFAULT 'Draft',    -- Draft / Pending / Approved / Ditolak
    source         VARCHAR(30)   NOT NULL DEFAULT 'Input Manual',  -- Opening Balance / Input Manual
    -- Prosedur: pelunasan invoice ber-Anggaran menambah realisasi Anggaran Penerimaan terkait
    activity_code VARCHAR(20),                        -- Kode Kegiatan
    description   TEXT,                               -- Keterangan
    workflow      JSONB NOT NULL DEFAULT '{}'::jsonb  -- State alur kerja (approvers, draft jurnal, dsb.)
);

-- ============================================================
-- Approval Jurnal (persetujuan jurnal lintas modul, bertingkat)
-- ============================================================
CREATE TABLE journal_approvals (
    approval_id     SERIAL       PRIMARY KEY,
    ref_no          VARCHAR(60)  NOT NULL,                    -- No. Referensi jurnal (mis. INC-TJBS-001, AR-001/SEWA/I/2026, EXP-8)
    approval_type   VARCHAR(30)  NOT NULL DEFAULT 'Penerimaan', -- Penerimaan / Piutang
    description     TEXT,                                     -- Deskripsi jurnal
    amount          NUMERIC(18,2) NOT NULL DEFAULT 0,         -- Jumlah (Rp)
    department      VARCHAR(100),                             -- Departemen
    approvals_needed INTEGER     NOT NULL DEFAULT 1,          -- Jumlah persetujuan bertingkat yang dibutuhkan
    approvals_got   INTEGER      NOT NULL DEFAULT 0,          -- Jumlah persetujuan terkumpul
    approver        VARCHAR(120),                             -- Penyetuju terakhir
    status          VARCHAR(30)  NOT NULL DEFAULT 'Menunggu', -- Menunggu / Sudah Dijurnal / Ditolak
    submit_date     DATE         NOT NULL DEFAULT CURRENT_DATE, -- Tgl Submit
    reject_reason   TEXT,                                   -- Alasan penolakan (opsional)
    workflow      JSONB NOT NULL DEFAULT '{}'::jsonb  -- State alur kerja (approvers, draft jurnal, dsb.)
);

-- ============================================================
-- Pengeluaran Uang Muka (cash advances)
-- ============================================================
CREATE TABLE cash_advances (
    advance_id      SERIAL       PRIMARY KEY,
    advance_date    DATE         NOT NULL,                    -- Tanggal
    form_number     VARCHAR(40)  NOT NULL,                    -- Nomor Form (ADV-REQ-xxxxx)
    department      VARCHAR(100),                             -- Departemen
    activity_code   VARCHAR(20),                              -- Kode Kegiatan (tertaut Kegiatan & Anggaran Pengeluaran)
    program         VARCHAR(150),                             -- Program / Nama Program
    pic             VARCHAR(120),                             -- Penanggung Jawab / PIC
    tor_reference   VARCHAR(80),                              -- No. Referensi / TOR
    payment_method  VARCHAR(40)  DEFAULT 'transfer',          -- Metode Pembayaran
    payment_date    DATE,                                     -- Tanggal Pembayaran
    bank_info       VARCHAR(150),                             -- Info Rekening
    advance_account VARCHAR(10)  REFERENCES chart_of_accounts(code),  -- Akun Uang Muka (Debit, mis. 11501)
    bank_account    VARCHAR(10)  REFERENCES chart_of_accounts(code),  -- Akun Kas/Bank (Kredit, mis. 11102)
    amount          NUMERIC(18,2) NOT NULL DEFAULT 0,         -- Nominal / Nilai Diajukan
    settlement_no   VARCHAR(40),                              -- No. Pertanggungjawaban (ADV-STL-xxxxx)
    approved_by     VARCHAR(120),                             -- Disetujui Oleh
    status          VARCHAR(30)  NOT NULL DEFAULT 'Draft',  -- Draft / Pending / Approved / Rejected / Diajukan untuk Jurnal / Sudah Dijurnal
    -- Prosedur: saat dijurnal, mendebit Uang Muka (11501) & mengkredit Kas/Bank; membebani realisasi anggaran kegiatan
    notes         TEXT,                               -- Keterangan tambahan
    workflow      JSONB NOT NULL DEFAULT '{}'::jsonb  -- State alur kerja (approvers, draft jurnal, dsb.)
);

CREATE TABLE cash_advance_items (
    item_id      SERIAL        PRIMARY KEY,
    advance_id   INTEGER       NOT NULL REFERENCES cash_advances(advance_id) ON DELETE CASCADE,
    description  VARCHAR(200)  NOT NULL,                       -- Keterangan
    unit         NUMERIC(12,2) NOT NULL DEFAULT 1,            -- Unit
    unit_price   NUMERIC(18,2) NOT NULL DEFAULT 0,            -- Harga Satuan
    line_no      INTEGER       NOT NULL DEFAULT 1
    -- Nilai = unit * unit_price (dihitung otomatis)
);

-- ============================================================
-- Pertanggungjawaban Uang Muka (advance settlements)
-- ============================================================
CREATE TABLE advance_settlements (
    settlement_id   SERIAL       PRIMARY KEY,
    settle_date     DATE         NOT NULL,                    -- Tanggal
    form_number     VARCHAR(40)  NOT NULL,                    -- Nomor Form Pertanggungjawaban (ADV-STL-...)
    advance_form    VARCHAR(40)  NOT NULL,                    -- No. Uang Muka (ADV-REQ-...)
    department      VARCHAR(100),                             -- Departemen / Bidang / Biro
    activity_code   VARCHAR(20),                              -- Kode Kegiatan
    program         VARCHAR(150),                             -- Nama Kegiatan / Program
    pic             VARCHAR(120),                             -- Penanggung Jawab / PIC
    reference_tor   VARCHAR(80),                              -- Reference (TOR/KAK)
    advance_amount  NUMERIC(18,2) NOT NULL DEFAULT 0,         -- Jumlah Uang Muka
    actual_amount   NUMERIC(18,2) NOT NULL DEFAULT 0,         -- Total Pengeluaran Aktual (Biaya)
    advance_sub_date DATE,                                    -- Tanggal Pengajuan Uang Muka
    settle_sub_date  DATE,                                    -- Tanggal Pengajuan Pertanggungjawaban
    -- Setoran pengembalian sisa (bila uang muka > aktual)
    return_amount   NUMERIC(18,2) NOT NULL DEFAULT 0,         -- Sisa Uang Muka (dikembalikan)
    return_date     DATE,                                     -- Tanggal Setor
    return_method   VARCHAR(40),                              -- Metode (Transfer Bank / Tunai)
    return_account  VARCHAR(10)  REFERENCES chart_of_accounts(code),  -- Nama Akun setoran
    -- Rantai persetujuan 4 peran
    requester_name  VARCHAR(120), requester_status VARCHAR(30) DEFAULT 'Diajukan',  -- Pemohon (PIC)
    checker_name    VARCHAR(120), checker_status   VARCHAR(30),  -- Mengetahui (Checker)
    approver_name   VARCHAR(120), approver_status  VARCHAR(30),  -- Menyetujui (Approver)
    finance_name    VARCHAR(120), finance_status   VARCHAR(30),  -- Membayar (Finance)
    status          VARCHAR(30)  NOT NULL DEFAULT 'Draft',  -- Draft / Diajukan / Posted / Ditolak
    workflow      JSONB NOT NULL DEFAULT '{}'::jsonb  -- State alur kerja (approvers, draft jurnal, dsb.)
);

CREATE TABLE settlement_items (
    item_id       SERIAL        PRIMARY KEY,
    settlement_id INTEGER       NOT NULL REFERENCES advance_settlements(settlement_id) ON DELETE CASCADE,
    account_code  VARCHAR(10)   REFERENCES chart_of_accounts(code),  -- Kode Akun (COA)
    description   VARCHAR(200)  NOT NULL,                     -- Keterangan
    amount        NUMERIC(18,2) NOT NULL DEFAULT 0,          -- Jumlah (Rp)
    line_no       INTEGER       NOT NULL DEFAULT 1
);

-- ============================================================
-- Pengeluaran Tunai (cash expenses)
-- ============================================================
CREATE TABLE cash_expenses (
    expense_id     SERIAL       PRIMARY KEY,
    expense_date   DATE         NOT NULL,                     -- Tanggal Bukti
    doc_number     VARCHAR(40)  NOT NULL,                     -- No. Bukti
    reference      VARCHAR(80),                               -- Nomor Referensi
    department     VARCHAR(100),                              -- Departemen
    activity_code  VARCHAR(20)  NOT NULL,                     -- Nama Kegiatan (tertaut Kegiatan & Anggaran Pengeluaran)
    category       VARCHAR(100),                              -- Kategori (nama kegiatan/kelompok)
    fund_type      VARCHAR(40)  NOT NULL DEFAULT 'Dana tanpa pembatasan',  -- Tipe Dana
    vendor         VARCHAR(150),                              -- Vendor (opsional, tertaut menu Vendor)
    expense_account VARCHAR(10) NOT NULL REFERENCES chart_of_accounts(code),  -- Akun Pengeluaran (Debit)
    bank_account   VARCHAR(10)  NOT NULL REFERENCES chart_of_accounts(code),  -- No. Rekening Bank (Kredit)
    amount         NUMERIC(18,2) NOT NULL DEFAULT 0,          -- Nominal
    description    TEXT,                                      -- Keterangan
    status         VARCHAR(30)  NOT NULL DEFAULT 'Draft',     -- Draft / Diajukan Jurnal / Sudah Dijurnal / Ditolak
    approved_by    VARCHAR(120),                            -- Disetujui oleh
    -- Prosedur: debit Akun Pengeluaran, kredit Kas/Bank; saat dijurnal membebani realisasi Anggaran Pengeluaran
    workflow      JSONB NOT NULL DEFAULT '{}'::jsonb  -- State alur kerja (approvers, draft jurnal, dsb.)
);

-- ============================================================
-- Pengeluaran Dengan Penagihan (accounts payable / vendor invoices)
-- ============================================================
CREATE TABLE ap_invoices (
    ap_id           SERIAL       PRIMARY KEY,
    invoice_date    DATE         NOT NULL,                    -- Tanggal
    invoice_number  VARCHAR(40)  NOT NULL,                    -- No Invoice
    form_number     VARCHAR(60),                              -- Form (PAY-BILL-...)
    reference       VARCHAR(60),                              -- No Referensi / Ref
    vendor          VARCHAR(150),                             -- Vendor
    department      VARCHAR(100),                             -- Departemen
    fund_type       VARCHAR(40)  DEFAULT 'Dana tanpa pembatasan',  -- Tipe Dana
    budget_account  VARCHAR(20),                              -- Kode kegiatan anggaran pengeluaran (bukan akun COA)
    payable_account VARCHAR(10)  NOT NULL REFERENCES chart_of_accounts(code),  -- No Rekening Bank / Utang (kredit)
    bank_account    VARCHAR(10)  REFERENCES chart_of_accounts(code),  -- Kas/Bank saat pelunasan
    due_date        DATE,                                     -- Jatuh Tempo
    payment_status  VARCHAR(30)  NOT NULL DEFAULT 'Belum Lunas',  -- Status Pembayaran (Belum Lunas / Lunas)
    paid_date       DATE,                                     -- Tanggal pelunasan
    amount          NUMERIC(18,2) NOT NULL DEFAULT 0,         -- Nominal
    approved_by     VARCHAR(120),                             -- Disetujui Oleh
    status          VARCHAR(30)  NOT NULL DEFAULT 'Draft',    -- Draft / Approved / Ditolak
    source          VARCHAR(30)  NOT NULL DEFAULT 'Input Manual',  -- Sumber (Opening Balance / Input Manual)
    -- Prosedur: pengakuan utang mendebit akun beban (budget) & mengkredit Utang (payable);
    --           pelunasan mendebit Utang & mengkredit Kas/Bank.
    description   TEXT,                               -- Keterangan
    payment_method VARCHAR(30),                       -- Metode pembayaran (transfer/tunai/cek)
    pay_date_plan DATE,                               -- Rencana tanggal bayar
    bank_info     VARCHAR(200),                       -- Info rekening vendor
    workflow      JSONB NOT NULL DEFAULT '{}'::jsonb  -- State alur kerja (approvers, draft jurnal, dsb.)
);

CREATE TABLE ap_invoice_items (
    item_id      SERIAL        PRIMARY KEY,
    ap_id        INTEGER       NOT NULL REFERENCES ap_invoices(ap_id) ON DELETE CASCADE,
    description  VARCHAR(200)  NOT NULL,                       -- Nama Tagihan
    unit         VARCHAR(40),                                 -- Satuan
    qty          NUMERIC(12,2) NOT NULL DEFAULT 1,            -- Qty
    unit_price   NUMERIC(18,2) NOT NULL DEFAULT 0,           -- Harga
    line_no      INTEGER       NOT NULL DEFAULT 1            -- Nilai/Total = qty * unit_price
);

-- ============================================================
-- Pengeluaran Dengan Penagihan (accounts payable invoices)
-- ============================================================

-- ============================================================
-- Akuntansi (ISAK 35) — Neraca Pembuka (Opening Balance)
-- ============================================================
CREATE TABLE opening_balance (
    ob_id       SERIAL       PRIMARY KEY,
    ob_date     DATE         NOT NULL,                        -- Tanggal Neraca Pembuka
    reference   VARCHAR(40)  NOT NULL DEFAULT 'OB',           -- Nomor Referensi
    description VARCHAR(200),                                 -- Keterangan
    status      VARCHAR(15)  NOT NULL DEFAULT 'Draft'         -- Draft / Posted (Terposting)
);

CREATE TABLE opening_balance_lines (
    line_id      SERIAL        PRIMARY KEY,
    ob_id        INTEGER       NOT NULL REFERENCES opening_balance(ob_id) ON DELETE CASCADE,
    account_code VARCHAR(10)   NOT NULL REFERENCES chart_of_accounts(code),
    category     VARCHAR(50),                                 -- Kategori Akun (Aset Lancar / Aset Tidak Lancar / Piutang / Utang / Kewajiban Jangka Panjang / Aset Neto)
    debit        NUMERIC(18,2) NOT NULL DEFAULT 0,
    credit       NUMERIC(18,2) NOT NULL DEFAULT 0,
    note         VARCHAR(200),                                -- Catatan saldo awal
    line_no      INTEGER       NOT NULL DEFAULT 1
    -- Kategori Piutang/Utang: nilai diturunkan dari invoice AR/AP bersumber 'Opening Balance'
);

-- ============================================================
-- Akuntansi (ISAK 35) — Jurnal Umum (manual, transaksi non-kas)
-- ============================================================
CREATE TABLE general_journals (
    gj_id        SERIAL       PRIMARY KEY,
    journal_no   VARCHAR(40)  NOT NULL,                       -- No. Jurnal (JU-xxxxx)
    journal_type VARCHAR(5)   NOT NULL DEFAULT 'JU',          -- JU (Umum) / JP (Penyesuaian)
    journal_date DATE         NOT NULL,
    reference    VARCHAR(80),                                 -- Referensi (opsional)
    description  TEXT,                                        -- Keterangan
    status       VARCHAR(30) NOT NULL DEFAULT 'Draft',        -- Draft / Diajukan / Posted
    origin_ref        VARCHAR(60),                            -- No. jurnal yang dikoreksi
    origin_module     VARCHAR(60),                            -- Menu asal jurnal yang dikoreksi
    correction_group  VARCHAR(60),                            -- Pengikat pasangan Reversal & Koreksi
    correction_reason TEXT,                                   -- Alasan koreksi (wajib)
    submitted_by      VARCHAR(120),
    submit_date       DATE,
    approver_name     VARCHAR(120),
    approver_id       INTEGER,
    approved_date     DATE,
    reject_reason     TEXT,
    posted_date  DATE,                                        -- Tanggal diposting ke Buku Besar
    posted_by    VARCHAR(120)                                 -- User yang memposting
);

CREATE TABLE general_journal_lines (
    line_id      SERIAL        PRIMARY KEY,
    gj_id        INTEGER       NOT NULL REFERENCES general_journals(gj_id) ON DELETE CASCADE,
    account_code VARCHAR(10)   NOT NULL REFERENCES chart_of_accounts(code),
    debit        NUMERIC(18,2) NOT NULL DEFAULT 0,
    credit       NUMERIC(18,2) NOT NULL DEFAULT 0,
    memo         VARCHAR(200),
    line_no      INTEGER       NOT NULL DEFAULT 1
);

-- ============================================================
-- Pengaturan — Setting Pengguna (identitas organisasi & konfigurasi sistem)
-- ============================================================
CREATE TABLE org_settings (
    setting_id         SERIAL       PRIMARY KEY,
    user_code          VARCHAR(40)  NOT NULL,               -- Kode Pengguna
    org_name           VARCHAR(150) NOT NULL,               -- Nama organisasi
    logo               TEXT,                                -- Logo (data URL / path)
    email              VARCHAR(120) NOT NULL,
    phone              VARCHAR(40),                         -- Telepon
    mobile             VARCHAR(40)  NOT NULL,
    address            TEXT         NOT NULL,
    fiscal_start_month INTEGER      NOT NULL DEFAULT 7,     -- Bulan Awal Pembukuan (1-12)
    -- Bulan Akhir Pembukuan dihitung otomatis: ((start + 10) % 12) + 1 → periode 12 bulan
    ob_date            DATE         NOT NULL,               -- Tanggal Neraca Pembuka = tanggal transaksi pertama
    session_timeout    INTEGER      NOT NULL DEFAULT 30,    -- Menit sebelum sesi berakhir
    activation_date    DATE                                 -- Tanggal Aktivasi Langganan (Super Admin)
);

CREATE TABLE signatures (
    sig_id      SERIAL       PRIMARY KEY,
    image       TEXT         NOT NULL,                      -- Gambar tanda tangan (data URL)
    signer_name VARCHAR(120) NOT NULL,                      -- Nama Penanda Tangan
    position    VARCHAR(80)  NOT NULL,                      -- Jabatan
    created_at  TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMP    NOT NULL DEFAULT NOW()
);

-- ============================================================
-- Pengaturan — User Management
-- ============================================================
CREATE TABLE app_users (
    user_id       SERIAL       PRIMARY KEY,
    username      VARCHAR(60)  NOT NULL UNIQUE,             -- Nama Pengguna
    email         VARCHAR(120) NOT NULL UNIQUE,
    full_name     VARCHAR(120) NOT NULL,                    -- Nama Lengkap
    phone         VARCHAR(40),                              -- Telepon
    church_id     INTEGER      REFERENCES churches(church_id),     -- Nama Gereja
    department_id INTEGER      REFERENCES departments(department_id),  -- Departemen
    role          VARCHAR(20)  NOT NULL,                    -- super_admin / admin / user
    user_level    VARCHAR(30),                              -- Jenjang approval (opsional)
    password_hash TEXT         NOT NULL,                    -- scrypt hash — kata sandi tidak pernah disimpan polos
    is_active     BOOLEAN      NOT NULL DEFAULT TRUE,       -- Aktif
    last_login    TIMESTAMP,
    created_at    TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMP    NOT NULL DEFAULT NOW()
);

-- ============================================================
-- Pengaturan — Role & Permission Management
-- ============================================================


-- ============================================================
-- Pengaturan — Role & Permission Management (RBAC)
-- ============================================================
CREATE TABLE roles (
    role_id     SERIAL       PRIMARY KEY,
    name        VARCHAR(40)  NOT NULL UNIQUE,          -- super_admin / admin / bendahara / user / kustom
    description VARCHAR(200),
    is_system   BOOLEAN      NOT NULL DEFAULT FALSE,   -- peran bawaan: tidak dapat dihapus/diganti nama
    is_active   BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMP    NOT NULL DEFAULT NOW()
);

-- Izin bersifat GLOBAL dan read-only bagi pengguna (dikelola lewat migrasi/seed)
CREATE TABLE permissions (
    perm_id     SERIAL       PRIMARY KEY,
    name        VARCHAR(60)  NOT NULL UNIQUE,          -- Nama Izin, mis. create_expense
    guard_name  VARCHAR(20)  NOT NULL DEFAULT 'web',   -- Nama Guard
    description VARCHAR(200),                          -- Deskripsi
    created_at  TIMESTAMP    NOT NULL DEFAULT NOW()
);

CREATE TABLE role_permissions (
    role_id INTEGER NOT NULL REFERENCES roles(role_id) ON DELETE CASCADE,
    perm_id INTEGER NOT NULL REFERENCES permissions(perm_id) ON DELETE CASCADE,
    set_by_superadmin BOOLEAN NOT NULL DEFAULT TRUE,
    PRIMARY KEY (role_id, perm_id)
);
-- Catatan: peran super_admin BYPASS seluruh izin (akses penuh implisit),
-- sehingga sengaja tidak menyimpan baris di role_permissions.


-- ============================================================
-- Pengaturan — Audit Logs (jejak audit, append-only)
-- ============================================================
CREATE TABLE audit_logs (
    log_id        BIGSERIAL    PRIMARY KEY,
    occurred_at   TIMESTAMP    NOT NULL DEFAULT NOW(),   -- Waktu kejadian (tanggal + jam)
    user_id       INTEGER      REFERENCES app_users(user_id),
    user_name     VARCHAR(120) NOT NULL,                 -- Disalin, agar tetap terbaca bila akun dihapus
    table_name    VARCHAR(60)  NOT NULL,                 -- Tabel yang tersentuh, mis. users
    module        VARCHAR(60),                           -- Nama modul yang ramah dibaca
    activity      VARCHAR(20)  NOT NULL,                 -- CREATE / UPDATE / DELETE / LOGIN / LOGOUT / APPROVE / POST / EXPORT
    record_id     VARCHAR(60),                           -- Kunci baris yang tersentuh
    record_label  VARCHAR(160),                          -- Label baris, mis. username / no. jurnal
    changes       JSONB,                                 -- [{field, before, after}] — rincian perubahan
    ip_address    VARCHAR(45),                           -- IPv4/IPv6
    user_agent    TEXT,                                  -- Peramban / perangkat
    status        VARCHAR(10)  NOT NULL DEFAULT 'Berhasil'  -- Berhasil / Gagal
);
CREATE INDEX idx_audit_occurred ON audit_logs (occurred_at DESC);
CREATE INDEX idx_audit_user     ON audit_logs (user_name);
CREATE INDEX idx_audit_table    ON audit_logs (table_name);
-- Catatan: jejak audit bersifat APPEND-ONLY. Tidak ada endpoint ubah/hapus,
-- sehingga riwayat tidak dapat disunting untuk menutupi jejak.

-- ============================================================
-- Pengaturan — Backup & Restore
-- ============================================================
CREATE TABLE backups (
    backup_id      SERIAL       PRIMARY KEY,
    file_name      VARCHAR(160) NOT NULL UNIQUE,        -- ecclivion-backup-YYYYMMDD-HHMM.enc
    created_at     TIMESTAMP    NOT NULL DEFAULT NOW(),
    created_by     VARCHAR(120) NOT NULL,
    size_bytes     BIGINT       NOT NULL,               -- Ukuran file terenkripsi
    table_count    INTEGER      NOT NULL,               -- Jumlah tabel dalam salinan
    row_count      INTEGER      NOT NULL,               -- Jumlah baris dalam salinan
    schema_version VARCHAR(20)  NOT NULL,               -- Untuk memeriksa kecocokan saat restore
    app_version    VARCHAR(20),
    checksum       VARCHAR(64)  NOT NULL,               -- SHA-256 data ASLI (sebelum enkripsi)
    cipher         VARCHAR(30)  NOT NULL DEFAULT 'AES-256-GCM',  -- Mode terautentikasi
    kdf            VARCHAR(40)  NOT NULL DEFAULT 'PBKDF2-SHA256-210000',
    kind           VARCHAR(20)  NOT NULL DEFAULT 'Manual',   -- Manual / Otomatis / Pra-Restore
    status         VARCHAR(20)  NOT NULL DEFAULT 'Tersedia', -- Tersedia / Rusak / Dihapus
    note           VARCHAR(200)
);
CREATE INDEX idx_backups_created ON backups (created_at DESC);

CREATE TABLE restore_history (
    restore_id     SERIAL       PRIMARY KEY,
    restored_at    TIMESTAMP    NOT NULL DEFAULT NOW(),
    restored_by    VARCHAR(120) NOT NULL,
    source_file    VARCHAR(160) NOT NULL,
    backup_taken   VARCHAR(160),                        -- Backup pengaman yang dibuat SEBELUM menimpa
    table_count    INTEGER,
    row_count      INTEGER,
    status         VARCHAR(20)  NOT NULL,               -- Berhasil / Gagal / Dibatalkan
    failure_reason VARCHAR(200)
);




-- Pengaturan — Status Pendeta (master data status, ditautkan ke pendeta)
CREATE TABLE pastor_statuses (
    status_id   SERIAL       PRIMARY KEY,
    name        VARCHAR(60)  NOT NULL UNIQUE,
    is_system   BOOLEAN      NOT NULL DEFAULT FALSE,   -- status bawaan tidak dapat dihapus
    created_at  TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMP    NOT NULL DEFAULT NOW()
);
-- Empat status bawaan


-- Settings / Master Data — Wilayah (dipakai pada Database Anggota)
CREATE TABLE regions (
    region_id   SERIAL       PRIMARY KEY,
    code        VARCHAR(40)  NOT NULL UNIQUE,   -- Kode Wilayah
    name        VARCHAR(120) NOT NULL,          -- Nama Wilayah
    notes       VARCHAR(200),                   -- Keterangan
    created_at  TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMP    NOT NULL DEFAULT NOW()
);



-- Pengaturan — Kategori Aset Tetap (master data, ditautkan ke aset)
CREATE TABLE asset_categories (
    category_id  SERIAL       PRIMARY KEY,
    name         VARCHAR(80)  NOT NULL UNIQUE,
    description  TEXT,
    active       BOOLEAN      NOT NULL DEFAULT TRUE,
    is_system    BOOLEAN      NOT NULL DEFAULT FALSE,   -- kategori bawaan tidak dapat dihapus
    created_at   TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMP    NOT NULL DEFAULT NOW()
);


-- Pengaturan — Status Aset Tetap (master data, ditautkan ke aset)
CREATE TABLE asset_statuses (
    status_id    SERIAL       PRIMARY KEY,
    name         VARCHAR(80)  NOT NULL UNIQUE,
    description  TEXT,
    active       BOOLEAN      NOT NULL DEFAULT TRUE,
    is_system    BOOLEAN      NOT NULL DEFAULT FALSE,   -- status bawaan tidak dapat dihapus
    created_at   TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMP    NOT NULL DEFAULT NOW()
);


-- Pengaturan — Status Anggota (master data, ditautkan ke anggota)
CREATE TABLE member_statuses (
    status_id    SERIAL       PRIMARY KEY,
    name         VARCHAR(80)  NOT NULL UNIQUE,
    description  TEXT,
    active       BOOLEAN      NOT NULL DEFAULT TRUE,
    is_system    BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at   TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMP    NOT NULL DEFAULT NOW()
);


-- Pengaturan — Data Suku (master data, ditautkan ke anggota)
CREATE TABLE ethnicities (
    ethnic_id    SERIAL       PRIMARY KEY,
    code         VARCHAR(20)  NOT NULL UNIQUE,   -- mis. SUKU-01
    name         VARCHAR(80)  NOT NULL UNIQUE,   -- mis. Batak
    notes        TEXT,                            -- kolom "Keterangan" pada berkas Excel
    active       BOOLEAN      NOT NULL DEFAULT TRUE,
    is_system    BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at   TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMP    NOT NULL DEFAULT NOW()
);


-- Pengaturan — Data Golongan Darah (master data, ditautkan ke anggota & pendeta)
CREATE TABLE blood_types (
    blood_id     SERIAL       PRIMARY KEY,
    code         VARCHAR(20)  NOT NULL UNIQUE,   -- mis. DARAH-1
    name         VARCHAR(20)  NOT NULL UNIQUE,   -- mis. A+
    notes        TEXT,                            -- kolom "Keterangan" pada berkas Excel
    active       BOOLEAN      NOT NULL DEFAULT TRUE,
    is_system    BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at   TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMP    NOT NULL DEFAULT NOW()
);


-- Pengaturan — Data Pekerjaan (master data, ditautkan ke anggota)
CREATE TABLE occupations (
    occ_id       SERIAL       PRIMARY KEY,
    code         VARCHAR(20)  NOT NULL UNIQUE,   -- mis. KERJA-01
    name         VARCHAR(120) NOT NULL UNIQUE,   -- mis. Wirausaha
    notes        TEXT,                            -- kolom "Keterangan" pada berkas Excel
    active       BOOLEAN      NOT NULL DEFAULT TRUE,
    is_system    BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at   TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMP    NOT NULL DEFAULT NOW()
);

-- ============================================================
-- Koleksi client-side yang dipersistenkan (draft jurnal alur)
-- ============================================================
CREATE TABLE app_collections (
    name        VARCHAR(60) PRIMARY KEY,
    data        JSONB       NOT NULL DEFAULT '[]'::jsonb,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
