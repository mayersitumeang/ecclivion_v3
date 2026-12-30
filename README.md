# Ecclivion — Church Finance & Management

Aplikasi manajemen & keuangan gereja. Rilis pertama ini berisi **Modul Database Anggota**
lengkap dengan dashboard analitik (5 KPI, 5 visual, 5 slicer) menggunakan data
GKI Kemang Pratama (1.198 anggota) yang diimpor dari berkas Excel sumber.

## Teknologi
| Lapisan | Teknologi |
|---|---|
| Database | PostgreSQL 14+ (skema + seed lengkap tersedia) |
| API | Node.js + Express + `pg` |
| Frontend | HTML/CSS/JS + Chart.js, font Plus Jakarta Sans |

## Cara Menjalankan

### 1. Siapkan database (pilih salah satu)

**Opsi A — Docker (paling mudah):**
```bash
docker compose up -d        # otomatis membuat DB + skema + seed 1.198 anggota
```

**Opsi B — PostgreSQL lokal:**
```bash
createdb ecclivion
psql -d ecclivion -f db/schema.sql
psql -d ecclivion -f db/seed.sql
```

### 2. Jalankan aplikasi
```bash
npm install
cp .env.example .env        # sesuaikan DATABASE_URL bila perlu
npm start
```
Buka **http://localhost:3000**

## Struktur
```
ecclivion/
├── db/
│   ├── schema.sql      # tabel members, departments, titles, ministry,
│   │                   # member_families, member_status + view v_members
│   └── seed.sql        # seluruh data dari Excel (1.198 anggota + lookup)
├── server/index.js     # REST API: /api/bootstrap, CRUD /api/members
├── public/             # frontend (sidebar, dashboard, modul anggota)
└── docker-compose.yml  # PostgreSQL siap pakai
```

## Fitur Modul Database Anggota
- **Modul Anggaran** (bagian Keuangan, di atas Kas & Bank, keduanya dengan tombol Export PDF & Excel) — *Daftar Anggaran*: perbandingan anggaran tahun sebelumnya vs tahun berjalan per kegiatan (115 kegiatan dari berkas sumber; toggle Penerimaan/Pengeluaran, filter Tahun, 4 kartu ringkasan, kolom No/Kode Kegiatan/Kegiatan/Anggaran 2024-2025/Anggaran 2025-2026/Varian Rp & % dengan chip berwarna/Realisasi/% Capai, baris TOTAL, pencarian, pengaturan jumlah entri + paginasi, dan tambah/ubah/hapus dengan Kegiatan tertaut ke menu Kegiatan); *Anggaran Penerimaan* (di bawah Daftar Anggaran, dengan Export PDF & Excel): entry anggaran penerimaan per kegiatan sesuai berkas sumber — kolom Tahun, Kegiatan, Akun COA (tertaut ke Chart of Accounts), Anggaran tahun sebelumnya & berjalan, Catatan, Status (Approved/Draft/Ditolak), 3 kartu ringkasan (total, realisasi, sisa target), tombol "Copy dari tahun sebelumnya", detail per entry, dan tambah/ubah/hapus; *Anggaran Pengeluaran* (di bawah Anggaran Penerimaan, dengan Export PDF & Excel yang mengikuti filter aktif): entry anggaran pengeluaran per kegiatan dan departemen sesuai berkas sumber — filter Tahun/Departemen/Status + Reset Filter, 3 kartu ringkasan (total anggaran pengeluaran, realisasi, sisa anggaran), kolom Departemen (otomatis dari menu Kegiatan), Kegiatan + kode, Anggaran tahun sebelumnya & berjalan, Varian Rp & % dengan chip berwarna, Realisasi, % Serap, Status, baris TOTAL, paginasi bernomor, detail per entry, dan tambah/ubah/hapus; *Approval Anggaran* (di bawah Anggaran Pengeluaran, dengan Export PDF & Excel yang mengikuti filter aktif): workflow persetujuan pengajuan anggaran — filter Tahun/Tipe/Departemen/Status + Reset, kolom Tipe (chip Penerimaan/Pengeluaran), Departemen, Nama Kegiatan, Total Anggaran, Diajukan Oleh, Disetujui Oleh, Tgl Approval, Status; entry baru dari menu Anggaran Penerimaan/Pengeluaran otomatis berstatus Draft dengan pencatatan pengaju, pengajuan Draft tampil teratas dan disetujui (✓) atau ditolak (✕) dari tabel maupun halaman detail dengan pencatatan penyetuju & tanggal approval otomatis (kolom `submitted_by`, `approved_by`, `approval_date` pada tabel `budgets`); *Penerimaan Tunai* (di bawah Approval Anggaran, dengan Export PDF & Excel yang mengikuti filter aktif): pencatatan penerimaan kas & bank sesuai berkas sumber — filter Tahun/Bulan dengan tombol Terapkan & Reset, kolom Tanggal, No. Bukti (penomoran otomatis), Nama Kegiatan (tertaut ke menu Kegiatan dan ke entry Anggaran Penerimaan), Tipe Dana, Pelanggan (saran dari menu Customer), No. Rekening Bank (akun 111xx tertaut ke Chart of Accounts), Nominal, Nomor Referensi, Keterangan, Status, baris TOTAL, dan paginasi bernomor; prosedur jurnal: entry baru berstatus Draft, tombol Jurnal memposting nominal ke realisasi Anggaran Penerimaan kegiatan terkait (tahun buku Juli–Juni), penghapusan/pengubahan entry terjurnal menyesuaikan realisasi kembali (tabel `cash_receipts`, endpoint `/api/cash-receipts`); *Penerimaan Dengan Penagihan* (di bawah Penerimaan Tunai, dengan Export PDF & Excel): invoice penagihan piutang sesuai berkas sumber — kolom Tanggal, No Invoice (penomoran & nomor Form otomatis) dengan Ref, Pelanggan (tertaut menu Customer), Departemen, Tipe Dana, Anggaran (akun pendapatan tertaut Chart of Accounts dan entry Anggaran Penerimaan), No Rekening Bank/Piutang (111xx/112xx tertaut COA), Jatuh Tempo, Status Pembayaran, Nominal, Disetujui Oleh, Status, Sumber (Opening Balance/Input Manual), baris TOTAL dengan sisa piutang; prosedur dikoreksi: invoice baru Draft → disetujui (pencatatan penyetuju) → tombol Terima Pelunasan menandai Lunas + tanggal dan otomatis menambah realisasi Anggaran Penerimaan pada akun terkait (dengan fallback tahun buku), penghapusan invoice lunas mengembalikan realisasi, dan tombol Jurnal Penerimaan menampilkan ringkasan jurnal debit kas/bank–kredit pendapatan atas invoice lunas (tabel `ar_invoices`, endpoint `/api/ar-invoices`); *Approval Penerimaan* (di bawah Penerimaan Dengan Penagihan, dengan Export PDF & Excel yang mengikuti filter aktif): antrean persetujuan terpadu untuk Penerimaan Tunai dan Penerimaan Dengan Penagihan — filter Tahun/Departemen/Status/Tipe + Reset Filter (Status: All, Draft, Pending, Ditolak, Disetujui, Sudah Dijurnal; Tipe: Semua, Tunai, Penagihan), kolom Jenis, Tanggal, No. Bukti, Departemen/Tipe Dana, Nominal, Disetujui Oleh, Status, dan Aksi (setujui/tolak untuk entry Pending). Prosedur dikoreksi: penerimaan tunai kini melewati alur Draft → Ajukan (Pending) → Disetujui/Ditolak melalui menu ini → baru bisa dijurnal (Sudah Dijurnal), sehingga tidak lagi melompati persetujuan; penyetuju tercatat otomatis (kolom `approved_by` pada `cash_receipts`); *Jurnal Piutang* (di bawah Jurnal Penerimaan, dengan Export PDF & Excel): buku jurnal pengakuan piutang yang dibangun otomatis dari invoice penagihan yang mengakui pendapatan (akun kredit bertipe Pendapatan) — 4 kartu KPI (Total Jurnal, Terposting, Total Debit, Total Kredit), kolom No Jurnal (AR- + ref/form/nomor invoice, tertaut ke invoice sumber), Modul (Piutang Sewa), Tanggal, Akun Debit (akun piutang) & Akun Kredit (akun pendapatan) tertaut Chart of Accounts, Nominal, Keterangan, Status (Posted/Draft), baris TOTAL, pencarian, dan paginasi. Prosedur & field: ditambahkan kolom `receivable_account` (akun piutang untuk sisi debit) pada `ar_invoices` karena jurnal piutang mendebit akun piutang dan mengkredit pendapatan — berbeda dari akun bank pelunasan; jurnal berstatus Draft dapat diedit (Edit Jurnal Piutang) dan diajukan (Ajukan Approval) sehingga masuk antrean Approval Penerimaan sebelum menjadi Posted; *Approval Jurnal (Penerimaan)* (di bawah Jurnal Piutang, dengan Export PDF & Excel yang mengikuti filter aktif): antrean persetujuan jurnal lintas modul secara bertingkat — filter Tahun, Departemen, Tipe Approval (Semua/Penerimaan/Piutang), Status (Semua/Menunggu/Sudah Dijurnal/Ditolak), dan Tampilkan (Perlu Persetujuan Saya/Semua Approval) + Reset. Kolom No. Referensi, Deskripsi, Jumlah (Rp), Departemen, Menyetujui (progres bertingkat got/needed), Status, Tgl Submit, dan Aksi (lihat, Setujui hijau, Tolak merah dengan alasan, hapus). Prosedur bertingkat: setiap persetujuan menambah jumlah approval terkumpul; bila memenuhi jumlah yang dibutuhkan, status menjadi Sudah Dijurnal; penolakan mencatat alasan dan penyetuju. Field yang ditambahkan: tabel `journal_approvals` (`ref_no`, `approval_type`, `approvals_needed`, `approvals_got`, `approver`, `status`, `submit_date`, `reject_reason`) dengan endpoint `/api/journal-approvals`; *Pengeluaran Uang Muka* (di bawah Approval Jurnal Penerimaan, dengan Export PDF & Excel di daftar dan di detail): pengajuan & pertanggungjawaban uang muka kegiatan — daftar dengan kolom Tanggal, Nomor Form (ADV-REQ-, otomatis), Departemen, Program, Penanggung Jawab, Nominal, No. Pertanggungjawaban (ADV-STL-, tertaut detail), Status, dan Aksi; modal Detail Pengajuan Uang Muka memuat informasi umum (PIC, Kode Kegiatan tertaut Kegiatan/Anggaran Pengeluaran, No. Referensi/TOR), Informasi Pembayaran (metode, tanggal, akun Uang Muka debit 11501 & akun Kas/Bank kredit tertaut Chart of Accounts), Ringkasan Anggaran & Nominal (Anggaran Tersedia, Sudah Digunakan, Nilai Diajukan, Sisa Anggaran), Baris Jurnal (debit Uang Muka / kredit Kas-Bank), dan Rincian Kebutuhan (keterangan/unit/harga satuan/nilai) dengan tombol Simpan PDF. Field & tabel yang ditambahkan: `cash_advances` (mis. `tor_reference`, `payment_method`, `payment_date`, `advance_account`, `settlement_no`, `status`) dan `cash_advance_items` (rincian kebutuhan) dengan endpoint `/api/cash-advances`; prosedur: uang muka mendebit Uang Muka (11501) dan mengkredit Kas/Bank, serta membebani realisasi Anggaran Pengeluaran kegiatan terkait saat dijurnal; *Approval Uang Muka* (di bawah Pengeluaran Uang Muka, dengan Export PDF & Excel yang mengikuti filter aktif): antrean persetujuan & penjurnalan pengajuan uang muka — filter Departemen dan Status (Semua Proses/Pending/Draft/Rejected/Approved/Diajukan untuk Jurnal/Sudah Dijurnal) + Reset Filter, kolom Tanggal, No. Form, Departemen, Program, PIC, Nominal, Disetujui Oleh, Status, dan Aksi. Prosedur berjenjang yang dikoreksi & diselaraskan dengan menu Pengeluaran Uang Muka: Draft → Ajukan (Pending) → Setujui/Tolak (Approved/Rejected, penyetuju tercatat) → Ajukan untuk Jurnal (Diajukan untuk Jurnal) → Posting Jurnal (Sudah Dijurnal). Saat diposting, jurnal mendebit Uang Muka (11501) & mengkredit Kas/Bank, membebani realisasi Anggaran Pengeluaran kegiatan terkait, dan No. Pertanggungjawaban (ADV-STL-) dibuat otomatis. Kosakata status pada tabel `cash_advances` diselaraskan menjadi Draft/Pending/Approved/Rejected/Diajukan untuk Jurnal/Sudah Dijurnal; *Pertanggungjawaban Uang Muka* (di bawah Approval Uang Muka, dengan Export PDF & Excel di daftar dan input/Cetak PDF di detail): pertanggungjawaban realisasi uang muka kegiatan — daftar dengan filter Departemen (Filter/Reset), kolom Tanggal, Nomor Form (ADV-STL-, otomatis), No. Uang Muka (ADV-REQ-), Departemen, Program, Penanggung Jawab, Status (Posted/Diajukan/Draft/Ditolak), Biaya (total aktual), dan Aksi. Detail Pertanggungjawaban memuat empat bagian sesuai desain: Informasi Kegiatan (nomor form uang muka & pertanggungjawaban, status, bidang, kode kegiatan, reference TOR/KAK, nama kegiatan, PIC, tanggal pengajuan uang muka & pertanggungjawaban), Ringkasan Keuangan (Jumlah Uang Muka, Total Pengeluaran, Sisa Uang Muka, dan blok Setoran Pengembalian Sisa: tanggal/nilai/metode/akun), Rincian Pengeluaran Aktual (Kode Akun COA tertaut Chart of Accounts, Nama Akun, Keterangan, Jumlah, dengan Total Biaya Aktual), dan Status Persetujuan berantai 4 peran (Pemohon/PIC · Mengetahui/Checker · Menyetujui/Approver · Membayar/Finance). Field & tabel yang ditambahkan: `advance_settlements` (mencakup jumlah uang muka vs aktual, sisa & setoran pengembalian, empat kolom peran persetujuan) dan `settlement_items` (rincian pengeluaran aktual per akun COA) dengan endpoint `/api/settlements`. Prosedur: total aktual dihitung dari rincian, sisa uang muka (uang muka − aktual) otomatis diusulkan sebagai setoran pengembalian, dan rantai persetujuan mencatat pemohon → checker → approver → finance; *Pengeluaran Tunai* (di bawah Pertanggungjawaban Uang Muka, dengan Export PDF & Excel di daftar dan Cetak PDF di detail): pencatatan pengeluaran kas/bank per kegiatan — filter Tahun/Bulan (Terapkan/Reset), kolom Tanggal, No. Bukti (TUNAI-, otomatis), Nama Kegiatan (tertaut Kegiatan & Anggaran Pengeluaran), Kategori, Vendor (tertaut menu Vendor), No. Rekening Bank (tertaut CoA), Nominal, Nomor Referensi, Keterangan, Status (Draft/Diajukan Jurnal/Sudah Dijurnal/Ditolak), dan Aksi. Form Tambah/Ubah sesuai desain: Tanggal Bukti, No Bukti, No Referensi, Departemen, Nama Kegiatan, Tipe Dana, Vendor (opsional), Akun Pengeluaran (Debit), No Rekening Bank (Kredit), Nominal, Keterangan. Detail memuat jurnal pengeluaran (debit akun beban / kredit kas-bank) dengan tombol Cetak PDF. Field yang ditambahkan: kolom `expense_account` (Akun Pengeluaran/Debit) pada tabel `cash_expenses` — dibutuhkan form namun tidak ada di kolom Excel, karena setiap pengeluaran mendebit akun beban tertentu (mis. 58100 Biaya administrasi bank, 57300 Biaya PPh) dan mengkredit Kas/Bank; endpoint `/api/cash-expenses`. Prosedur: entry baru berstatus Draft → Ajukan Jurnal (Diajukan Jurnal) → Posting Jurnal (Sudah Dijurnal) yang membebani realisasi Anggaran Pengeluaran kegiatan terkait; *Pengeluaran Dengan Penagihan* / Pengeluaran Dari Penagihan (di bawah Pengeluaran Tunai, dengan Export PDF & Excel di daftar dan Cetak PDF di detail): utang usaha / invoice vendor (accounts payable) — daftar dengan kolom Tanggal, No Invoice (+Form+Ref), Vendor (tertaut menu Vendor), Departemen, Tipe Dana, Anggaran, No Rekening Bank/Utang (tertaut CoA), Jatuh Tempo, Status Pembayaran (Belum Lunas/Lunas), Nominal, Disetujui Oleh, Status (Draft/Approved/Ditolak), Sumber (Opening Balance/Input Manual), dan Aksi (lihat, Cetak PDF, catat pelunasan). Tombol Export, Jurnal Utang Pengeluaran (jurnal turunan: debit beban/anggaran, kredit Utang), dan Tambah Invoice. Form Tambah Invoice sesuai desain: Vendor, Nomor Invoice, Tanggal, Tanggal Jatuh Tempo, No Referensi, Tipe Dana, Departemen, Nama Anggaran Pengeluaran, No. Rekening Bank (akun utang 21xxx), Keterangan, dan tabel Item yang Ditagih (Nama Tagihan, Satuan, Qty, Harga, Total) dengan grand total. Field & tabel yang ditambahkan: `ap_invoices` (mirror accounts-receivable untuk sisi utang; mencakup `payable_account`, `budget_account`, `source`) dan `ap_invoice_items` (item tagihan) dengan endpoint `/api/ap-invoices`, plus vendor baru BPK Gunung Mulia. Prosedur akuntansi: pengakuan utang mendebit akun beban/anggaran pengeluaran dan mengkredit Utang (21xxx); pelunasan mendebit Utang dan mengkredit Kas/Bank; *Approval Pengeluaran* (di bawah Pengeluaran Dengan Penagihan, dengan Export PDF & Excel yang mengikuti filter aktif): antrean persetujuan pengeluaran terpadu untuk Pengeluaran Tunai (Tipe=Tunai) dan Pengeluaran Dengan Penagihan (Tipe=Penagihan) — filter Tahun/Departemen/Status/Tipe + Reset Filter (Status: Semua, Draft, Pending, Rejected, Approved, Sudah Dijurnal; Tipe: Semua, Tunai, Penagihan), kolom Tipe, Tanggal, No. Bukti, Departemen, Kategori/Vendor, Nominal, Disetujui Oleh, Status, dan Aksi (lihat detail; Ajukan untuk Draft; Setujui/Tolak untuk Pending; Posting Jurnal untuk Tunai yang Approved). Prosedur berjenjang: Draft → Ajukan (Pending) → Setujui/Tolak (Approved/Rejected, penyetuju tercatat) → untuk Tunai, Posting Jurnal (Sudah Dijurnal) mendebit akun beban & mengkredit Kas/Bank serta membebani realisasi Anggaran Pengeluaran. Koreksi/penambahan: status kedua sumber dinormalisasi ke satu kosakata approval terpadu (helper `normExpStatus`) sehingga Pengeluaran Tunai dan Pengeluaran Dengan Penagihan tampil konsisten dalam satu antrean; *Jurnal Pengeluaran* (di bawah Approval Pengeluaran, dengan Export PDF & Excel di daftar dan Cetak PDF di detail): buku jurnal terpadu semua modul pengeluaran yang dibangun otomatis (read-only) dari Pengeluaran Tunai (No Jurnal EXP-*, cocok dengan pengajuan di Approval Jurnal), Pengeluaran Uang Muka (ADV-REQ-*), dan Pertanggungjawaban Uang Muka (ADV-STL-*) — 4 kartu KPI (Total Jurnal, Total Posted, Total Debit, Total Kredit), kolom No Jurnal, Modul, Tanggal, Nominal, Status Posting (Draft/Posted), dan Aksi (ikon Status Approval Jurnal untuk semua baris; ikon Detail Jurnal untuk baris Draft), baris TOTAL, pencarian, dan paginasi. Detail Jurnal Pengeluaran memuat No Jurnal, Modul, Tanggal, Status Posting, Status Approval, Total, Keterangan, Baris Jurnal (debit/kredit akun tertaut Chart of Accounts dengan Total), dan Rantai Approval bertahap (mis. Step 1 - Sinode GKI, pending); popup Status Approval Jurnal menampilkan rantai persetujuan ringkas. Prosedur: jurnal bersifat turunan sehingga selalu sinkron dengan modul sumber; status posting mengikuti status penjurnalan masing-masing entri; *Approval Jurnal Pengeluaran* (di bawah Jurnal Utang, dengan Export PDF & Excel yang mengikuti filter aktif): persetujuan jurnal pengeluaran secara bertingkat — filter Tahun (default 2025-2026), Departemen, Tipe Approval (default Pengeluaran; opsi Semua/Pengeluaran/Utang), Status (Semua/Menunggu/Sudah Dijurnal/Ditolak), dan Tampilkan (Perlu Persetujuan Saya/Semua Approval) + Reset. Kolom No. Referensi, Deskripsi, Jumlah (Rp), Departemen, Menyetujui (got/needed), Status, Tgl Submit, dan Aksi (lihat detail, Setujui, Tolak, Hapus). Menggunakan tabel `journal_approvals` yang sama dengan Approval Jurnal Penerimaan (JA_TYPES diperluas dengan Pengeluaran & Utang). Alur "Proses Approval": di menu Jurnal Utang, entri berstatus Draft memiliki tombol **Proses Approval** di kolom Aksi; saat diklik, jurnal utang tersebut masuk ke Approval Jurnal Pengeluaran sebagai pengajuan (type=Utang, status=Menunggu) untuk disetujui/ditolak bertingkat (Setujui menaikkan got hingga needed lalu status menjadi Sudah Dijurnal, penyetuju tercatat). Koreksi prosedur: fungsi bersama `decideJournalApproval`/`deleteJournalApproval` sebelumnya me-redraw hanya tabel Approval Penerimaan (mengakses S.jApp yang tidak ada saat dipanggil dari menu pengeluaran); ditambahkan helper `redrawJournalApprovalTable()` yang me-redraw tabel approval mana pun yang sedang tampil; *Kas & Bank* (menu Keuangan, kini fungsional — sebelumnya "SEGERA"): buku kas & bank terpadu yang merekam SEMUA mutasi masuk/keluar dari seluruh modul penerimaan & pengeluaran yang telah final, sehingga saldo tiap rekening terkendali dan dapat direkonsiliasi. Sumber mutasi (otomatis, read-only): MASUK dari Penerimaan Tunai (Sudah Dijurnal), Penerimaan Dengan Penagihan/AR yang Lunas, dan setoran pengembalian sisa Pertanggungjawaban Uang Muka; KELUAR dari Pengeluaran Tunai (Sudah Dijurnal), Pencairan Pengeluaran Uang Muka (Sudah Dijurnal), dan Pengeluaran Dengan Penagihan/AP yang Lunas. Menu menampilkan 3 kartu KPI (Total Kas Masuk, Total Kas Keluar, Saldo Kas & Bank), kartu Saldo per Rekening yang dapat diklik untuk memfilter, tabel Mutasi (Tanggal, No. Referensi, Modul, Rekening, Uraian, Masuk, Keluar, Saldo berjalan) dengan filter Rekening/Modul/Arah, filter periode Tahun & Bulan serta rentang Tanggal Mulai–Tanggal Akhir (KPI dan kartu saldo per rekening ikut menyesuaikan periode; teks filter tercantum di export) + pencarian, baris TOTAL, dan Export PDF & Excel (Excel memuat sheet Mutasi, Saldo per Rekening, dan Info). Hanya akun kas/bank riil (111xx Aset Detail) yang dihitung — helper isCashBankCode menyaring agar field bank yang keliru berisi akun piutang/utang tidak ikut terhitung. Selain itu, pada Chart of Accounts, setiap akun kas/bank (111xx) kini memiliki tombol Detail yang membuka modal mutasi rekening tersebut (KPI Kas Masuk/Keluar/Saldo Akhir + tabel mutasi dengan saldo berjalan) lengkap dengan Export PDF & Excel per rekening. Saldo total buku besar tepat sama dengan jumlah saldo seluruh rekening (rekonsiliasi terverifikasi). Prosedur diperiksa: mutasi hanya diakui saat transaksi final (posted/lunas), konsisten dengan status penjurnalan tiap modul; *Neraca Pembuka* (bagian baru **Akuntansi (ISAK 35)** setelah Keuangan; subjudul "Laporan Keuangan Standar Entitas Keagamaan & ISAK 35"): saldo awal neraca pembuka (OB) sesuai desain — header Tanggal Neraca Pembuka/Nomor Referensi/Keterangan, banner petunjuk, tabel Akun/Debit/Kredit/Rincian/Catatan/Aksi (21 akun ter-seed dari berkas, total debit = kredit = Rp 19.335.244.276,67), panel Ringkasan Saldo (ikon timbangan, status Seimbang/Tidak Seimbang, Total Debit, Total Kredit, Selisih), dan tombol Terposting/Posting, Buka Kunci, **Export Excel & Cetak/PDF** (menggantikan CSV). Tabel `opening_balance` + `opening_balance_lines`, endpoint PUT `/api/opening-balance`. Khusus akun kategori **Piutang** dan **Utang**, nilai baris TIDAK diinput manual melainkan diturunkan otomatis dari invoice bersumber "Opening Balance" (AR untuk piutang, AP untuk utang) — tombol "Invoice Piutang/Utang" pada kolom Rincian membuka modal daftar invoice tersebut beserta tautan ke menu Penerimaan/Pengeluaran Dengan Penagihan (INV-AR-005 dikoreksi sumbernya menjadi Opening Balance agar piutang 11201 = Rp 50 jt; utang 21100 = INV-AP-001 Rp 150 jt). Prosedur: Draf dapat diedit (tambah/hapus baris, debit-kredit saling mengosongkan); Posting hanya diizinkan bila neraca **seimbang**; setelah Terposting seluruh input terkunci dan **saldo awal mengalir ke Kas & Bank** sebagai mutasi "Neraca Pembuka" per akun 111xx (teruji: 11101 +15 jt, 11102 +268,9 jt, 11103 +1,24 M, 11104 +200 jt; KPI & kartu saldo menyesuaikan); Buka Kunci mengembalikan ke Draf dan menarik saldo awal dari Kas & Bank; *Jurnal Umum* (bagian Akuntansi ISAK 35, di bawah Neraca Pembuka, dengan Export PDF & Excel yang mengikuti filter aktif): buku jurnal umum bergaya dua sisi sesuai desain — banner penjelasan (jurnal umum untuk transaksi non-kas: penyusutan aset tetap, penghapusan piutang, accrued expenses, reklasifikasi akun), filter Tipe (Semua/JU Jurnal Umum/JP Jurnal Penyesuaian/Otomatis dari modul) dan rentang tanggal (Dari–s.d.), tombol muat ulang serta **Tambah Jurnal**. Tabel No. Jurnal/Tipe/Tanggal/Keterangan/Kode Akun/Nama Akun/Debit/Kredit/Aksi dengan baris jurnal ber-rowspan per entri dan baris TOTAL (debit = kredit). Isi tabel adalah gabungan: (1) **jurnal manual** (tabel `general_journals` + `general_journal_lines`, endpoint `/api/general-journals`) untuk transaksi non-kas — form Tambah/Ubah dengan No. Jurnal otomatis (JU-xxxxx), Tipe JU/JP, Tanggal, Referensi, Keterangan, dan baris jurnal multi-akun yang **wajib seimbang** (debit=kredit, minimal 2 baris, validasi akun) sebelum tersimpan, contoh ter-seed JU-00001 penyusutan gedung (D 55100 / K 22301 Rp 50 jt); dan (2) **jurnal otomatis** yang diturunkan dari seluruh modul (penerimaan tunai D bank/K pendapatan; piutang AR D piutang/K pendapatan; pelunasan AR D bank/K piutang; pengeluaran tunai D beban/K bank; uang muka D 11501/K bank; pertanggungjawaban D beban aktual + D bank pengembalian / K uang muka; pengakuan utang AP D beban/K utang; pelunasan AP D utang/K bank). Prosedur/koreksi: entri otomatis bersifat **read-only** di Jurnal Umum (ikon lihat saja, tidak bisa diedit/dihapus) agar satu sumber kebenaran tetap di modul asalnya; entri manual dapat diedit/dihapus; jurnal manual yang menyentuh akun kas/bank 111xx otomatis mengalir ke buku Kas & Bank (modul "Jurnal Umum"); tiga entri contoh desain (ADV-REQ-00001, AR-001/SEWA/I/2026, INV-AR-001) tampil persis dengan baris debit/kreditnya; *Buku Besar* (bagian Akuntansi ISAK 35, di bawah Jurnal Umum): buku besar (general ledger) per akun sesuai desain — pemilih akun (cari & pilih dari seluruh akun Detail), **3 mode filter periode** dalam tombol tersegmen: Rentang Tanggal (Tanggal Mulai–Akhir), Bulan (bulan + tahun kalender), dan Tahun (tahun fiskal Jul–Jun, default aktif), tombol ⟳ Terapkan, serta **Export Excel & Cetak/PDF** (menggantikan CSV) yang mengikuti akun & periode terpilih. Tabel Tanggal/Referensi/Keterangan/Debit/Kredit/Saldo dengan baris pertama **SALDO AWAL** (miring), saldo berjalan per baris, dan footer TOTAL MUTASI + SALDO AKHIR; keadaan kosong "Pilih akun untuk menampilkan buku besar." Prosedur pembukuan yang diverifikasi: (1) **sumber tunggal** — seluruh baris diambil dari jurnal terpadu (generalJournalEntries: manual JU/JP + jurnal otomatis semua modul) sehingga buku besar tidak pernah menyimpang dari jurnal; (2) **saldo awal = neraca pembuka Terposting + mutasi sebelum periode filter** (persis subjudul desain; baris kategori Piutang/Utang OB memakai nilai turunan invoice); (3) **orientasi saldo normal** — akun bersaldo normal Debit dihitung debit−kredit, bersaldo normal Kredit dihitung kredit−debit (field normal_balance CoA); (4) **rekonsiliasi terverifikasi** — saldo akhir 11102 mode Tahun = Rp 308.795.326,32, tepat sama dengan kartu rekening di Kas & Bank; piutang 11201 setahun fiskal: awal 50 jt + pengakuan 150 jt − pelunasan 50 jt − 150 jt = 0; pendapatan 44300 (normal Kredit) = 150 jt; mode Bulan Feb 2026 membawa saldo awal OB+mutasi Januari, mode Rentang membawa OB+mutasi sebelum tanggal mulai; *Neraca Percobaan* (bagian Akuntansi ISAK 35, di bawah Buku Besar): trial balance sesuai desain dan berkas — judul kartu dengan chip keseimbangan (✓ SEIMBANG / ✗ TIDAK SEIMBANG), **3 mode filter periode** dalam tombol tersegmen (Rentang Tanggal dengan Dari–Sampai Tanggal, default aktif; Bulan + tahun kalender; Tahun fiskal Jul–Jun), tombol ⟳ Terapkan serta **Export Excel & Cetak/PDF** mengikuti periode terpilih. Tabel berkolom persis berkas: Kode, Nama Akun, Kategori (chip Aset/Kewajiban/Aset Neto ⁄ Dana/Pendapatan/Beban dipetakan dari tipe CoA), lalu tiga pasang kolom **Saldo Awal / Mutasi Periode / Saldo Akhir** masing-masing Debit & Kredit, dengan baris TOTAL keenam kolom dan hanya menampilkan akun bersaldo/bermutasi. Prosedur pembukuan ISAK 35 yang diverifikasi: (1) sumber tunggal jurnal terpadu — angka sama dengan Buku Besar & Jurnal Umum; (2) saldo awal = Neraca Pembuka Terposting + mutasi jurnal sebelum periode (OB selalu saldo awal, tidak pernah tercatat sebagai mutasi periode); (3) saldo neto ditempatkan pada kolom Debit bila positif dan Kredit bila negatif; (4) keseimbangan diverifikasi pada ketiga pasangan (saldo awal D=K Rp 19.335.244.276,67; mutasi D=K; saldo akhir D=K) di seluruh mode; (5) **kesinambungan antar-periode teruji** — saldo akhir Januari 2026 = saldo awal Februari 2026 hingga sen; baris kunci cocok dengan berkas contoh (11201 piutang SA 50 jt + mutasi D 150 jt K 50 jt = akhir 150 jt; 11501 uang muka mutasi D 12,3 jt = K 12,3 jt saldo nol; 21100 utang K 150 jt); *Laporan Keuangan* (bagian Akuntansi ISAK 35, di bawah Neraca Percobaan; filter **Tahun** fiskal Jul–Jun dan **Bulan** dalam tahun fiskal + Terapkan; **Export Excel & Cetak/PDF** per laporan aktif): satu menu berisi 4 laporan ISAK 35 dalam tab tersegmen, semuanya dari sumber jurnal terpadu yang sama dengan Buku Besar & Neraca Percobaan, dengan **prinsip dana** (klasifikasi akun ke Dana Tanpa/Dengan Pembatasan dari fund_type/nama akun CoA): (1) **Laporan Posisi Keuangan** per tanggal akhir periode — rincian Aset, Liabilitas, dan Aset Neto terpisah Tanpa & Dengan Pembatasan, chip keseimbangan (terverifikasi Aset Rp 23.909.155.673,67 = Liabilitas + Aset Neto); (2) **Laporan Penghasilan Komprehensif** — seksi Dana Tanpa Pembatasan dan Dana Dengan Pembatasan masing-masing berisi rincian Pendapatan, Beban, dan **Surplus (Defisit)** per dana, ditutup Total Surplus (Defisit) Penghasilan Komprehensif; (3) **Laporan Perubahan Aset Neto** — per dana: Saldo Awal (aset neto Neraca Pembuka + akumulasi surplus pra-periode) + Surplus (Defisit) periode = Saldo Akhir, dengan total akhir yang terverifikasi identik dengan Aset Neto di Laporan Posisi Keuangan; (4) **Laporan Arus Kas metode langsung** — penerimaan & pengeluaran kas per modul, kenaikan bersih, kas awal (termasuk Neraca Pembuka, tanpa penghitungan ganda), kas akhir yang terverifikasi sama persis dengan total saldo di menu Kas & Bank. Prosedur yang diperiksa: pengakuan beban invoice AP ber-"utang" akun bank ditunda hingga pembayaran (D beban / K bank saat Lunas) sehingga tidak menimbulkan mutasi bank fiktif — invoice tersebut tampil sebagai jurnal Draft di Jurnal Utang hingga diproses; kesinambungan saldo antar-periode dan keseimbangan seluruh laporan teruji hingga sen; *Tutup Buku* (bagian Akuntansi ISAK 35, di bawah Laporan Keuangan; **Export Excel & Cetak/PDF**): proses jurnal penutup (closing) sesuai desain — kartu kiri "Proses Jurnal Penutup (Closing)" berisi banner peringatan oranye, **Tanggal Akhir Periode (Penutupan)**, **Akun Dana/Aset Neto Tujuan**, kotak **Total Surplus / (Defisit)** dengan rincian Total Pendapatan | Total Beban serta pecahan per dana, dan tombol 🔒 Posting Jurnal Penutup (nonaktif bila tidak ada saldo nominal). Kartu kanan berisi **Pratinjau Akun Penutupan** (Kode/Nama Akun/Saldo/Debit (Entri)/Kredit (Entri) + baris Aset Neto dan TOTAL ENTRI) dan **Riwayat Jurnal Penutup Periode Ini** (No. Jurnal/Tanggal/Keterangan/Total Nilai/Aksi: lihat detail & batalkan). **Koreksi ISAK 35 yang diterapkan**: (1) penutupan dilakukan **per dana**, bukan ke satu akun tunggal — opsi default "Otomatis per Dana" memetakan surplus Dana Tanpa Pembatasan ke 31000 dan Dana Dengan Pembatasan ke 32000 (akun 30000 hanyalah header sehingga tidak dipakai sebagai tujuan), dengan opsi memilih akun detail tertentu bila diperlukan; (2) jurnal penutup disimpan sebagai tipe jurnal baru **PEN** di Jurnal Umum (nomor JPen-xxxxx) sehingga ikut mengalir ke Buku Besar & Neraca Percobaan — teruji akun nominal (44300, 55100, dll.) menjadi **nol** setelah penutupan dan saldo 31000 bertambah sebesar surplus, neraca percobaan tetap seimbang; (3) **mesin laporan dibuat sadar-PEN** agar tidak terjadi salah saji: Laporan Penghasilan Komprehensif memakai surplus **operasional** (mengecualikan jurnal penutup) sehingga tetap menampilkan Surplus (Defisit) per dana walau buku sudah ditutup, sedangkan Laporan Posisi Keuangan menghitung Aset Neto dari saldo OB + mutasi jurnal akun Aset Neto + surplus buku, sehingga identitas Aset = Liabilitas + Aset Neto dan angka Aset Neto **tidak berubah** sebelum maupun sesudah tutup buku (terverifikasi Rp 20.171.926.548,67, tetap seimbang); Laporan Perubahan Aset Neto memisahkan Surplus (Defisit) periode dari mutasi langsung/jurnal penutup; (4) posting memvalidasi keseimbangan entri (D=K) dan meminta konfirmasi; riwayat menyediakan **pembatalan** jurnal penutup yang otomatis memulihkan pratinjau dan saldo nominal; *Setting Pengguna* (bagian **Pengaturan**, di atas Chart of Accounts; **Export Excel & Cetak/PDF** di header): dua tab sesuai desain. Tab **Setting Pengguna** — seksi *Identitas & Kontak Organisasi* (unggah Logo Organisasi dengan validasi JPEG/PNG/WebP maks 5 MB, Kode Pengguna*, Nama*, Email*, Telepon, Mobile*, Alamat*) dan seksi *Konfigurasi Keuangan & Sistem* (Bulan Awal Pembukuan; **Bulan Akhir Pembukuan dihitung otomatis** dan tidak dapat diedit sehingga periode selalu 12 bulan; Tanggal Neraca Pembuka; Pengaturan Waktu Sesi Berakhir; Tanggal Aktivasi Langganan yang hanya dapat diubah Super Admin), tombol Batal & Simpan Perubahan. Tab **Tanda Tangan** — daftar tanda tangan (kolom Tanda Tangan/Nama Penanda Tangan/Jabatan/Dibuat/Diperbarui/Aksi) dengan Tambah/Ubah/Hapus, unggah gambar, pencarian, dan pemilihan jumlah entri. Tabel `org_settings` + `signatures`, endpoint `/api/settings` dan `/api/signatures`. **Integrasi ke seluruh aplikasi**: pengaturan menjadi sumber tunggal lewat helper `SET()/fiscalStartMonth()/fiscalEndMonth()/fiscalMonthOrder()/fiscalYearOf()/fiscalRange()/obDateSet()` — seluruh logika tahun buku yang sebelumnya dipaku Juli–Juni kini mengikuti Bulan Awal Pembukuan, mencakup penentuan tahun buku transaksi (`receiptFiscalYear`/`expenseFiscalYear`), mode Tahun di **Buku Besar** dan **Neraca Percobaan**, serta periode dan urutan daftar bulan di **Laporan Keuangan** (teruji: mengubah Bulan Awal ke April langsung menggeser periode ketiga menu menjadi 1 Apr 2025–31 Mar 2026 dan urutan bulan menjadi April, Mei, Juni). **Tanggal Neraca Pembuka** menjadi tanggal transaksi pertama di sistem: menu Neraca Pembuka mengambil tanggalnya dari sini (kolomnya read-only dengan penunjuk ke Setting Pengguna), field ini otomatis terkunci saat neraca pembuka sudah Terposting ("🔒 Tidak dapat diubah karena neraca pembuka sudah diposting"), dan pencatatan jurnal bertanggal lebih awal ditolak lewat guard `beforeObDate()` (teruji: jurnal 1 Des 2025 ditolak saat OB 1 Jan 2026); *User Management* (bagian **Pengaturan**, di bawah Setting Pengguna; **Export Excel & PDF** di header, mengikuti filter pencarian): sesuai desain, terdiri dari tampilan daftar dan formulir. **Daftar Pengguna** — kolom Nama Pengguna, Email, Nama Gereja, Nama Lengkap, Departemen, Peran, Status (chip hijau Active / abu Inactive), dan Aksi (hapus & ubah), dengan header dapat disortir, pemilihan jumlah entri, pencarian, dan pagination (Sebelumnya / 1 / Selanjutnya). **Form Tambah/Ubah Pengguna** — Username*, Email*, Nama Lengkap*, Telepon, Nama Gereja, Departemen (--Pilih Departemen--), Peran* (--Pilih Peran--: super_admin/admin/user), User Level (--Tidak Ada--, menentukan jenjang pada rantai approval), Password*, Konfirmasi Password*, sakelar **Aktif**, serta tombol Kembali & Simpan. Tabel `app_users` dengan endpoint `/api/users`. **Pemeriksaan & koreksi prosedur keamanan**: (1) kata sandi **tidak pernah disimpan polos** — server melakukan hash **scrypt + salt acak** (`hashPassword`/`verifyPassword`), dan `password_hash` sengaja tidak pernah dikirim ke klien maupun ikut ter-export; (2) validasi berlapis: field wajib, format email, **keunikan Username & Email** (dicek di klien dan ditegakkan ulang di server plus batasan UNIQUE di skema), panjang password minimal 8 karakter, dan **kecocokan Konfirmasi Password**; (3) saat mengubah pengguna, password boleh dikosongkan yang berarti **tidak diubah**; (4) **proteksi Super Admin terakhir** — sistem menolak menghapus, menurunkan peran, maupun menonaktifkan Super Admin aktif yang terakhir (ditegakkan di klien dan server) agar aplikasi tidak pernah kehilangan akses administratif; *Role Management & Permission Management* (bagian **Pengaturan**, di bawah User Management; masing-masing dengan **Export Excel & PDF** di header): RBAC lengkap dengan tabel `roles`, `permissions`, dan `role_permissions` (endpoint `/api/roles`; izin sengaja **tidak punya endpoint tulis**). **Permission Management** sesuai desain — judul "Daftar Izin", badge biru "Permissions bersifat read-only dan dikelola secara global", Tampilkan N entri, Cari, kolom **Nama Izin / Nama Guard / Deskripsi / Jumlah Peran / Dibuat** (header dapat disortir), dan pagination bernomor; 74 izin global ter-seed (guard `web`) mencakup seluruh modul, dan kolom Jumlah Peran dapat diklik untuk melihat peran pemilik izin beserta tautan ke Role Management. **Role Management** — daftar peran (Nama Peran + chip SISTEM, Deskripsi, Jumlah Izin, Jumlah Pengguna, Status, Aksi) dan form dengan **matriks izin berkelompok per modul** (Pilih Semua / Kosongkan / Toggle per grup) yang bersumber langsung dari katalog izin. **Revisi & prosedur yang ditegakkan**: (1) karena kolom "Jumlah Peran" hanya bermakna bila peran adalah data, peran dinaikkan dari teks bebas menjadi entitas — dropdown **Peran di User Management kini bersumber dari daftar peran aktif**, bukan konstanta; (2) **super_admin bypass** seluruh izin (akses penuh implisit, tidak menyimpan baris `role_permissions` sehingga tidak ikut dihitung pada Jumlah Peran — persis angka pada desain), bersifat read-only dan tidak dapat diubah/dihapus/dinonaktifkan; (3) peran **bawaan sistem** (super_admin, admin, user) tidak dapat dihapus dan namanya terkunci, meski daftar izinnya tetap dapat disesuaikan; (4) nama peran wajib unik dan `super_admin` dicadangkan; (5) **integritas referensial**: peran yang masih dipakai pengguna tidak dapat dihapus maupun dinonaktifkan (ditegakkan di klien dan server); (6) perubahan izin di Role Management langsung tercermin pada kolom Jumlah Peran di Permission Management (teruji hidup: mencabut `create_expense` dari admin menurunkan hitungannya seketika); *Audit Logs* (bagian **Pengaturan**, di bawah Donor; **Export Excel & PDF** di header, mengikuti seluruh filter aktif): halaman "Users Activity Log" sesuai desain — kolom Pengguna, Tabel, Aktivitas, Tanggal, dan Aksi (ikon mata), dengan pemilihan jumlah entri, pencarian, header dapat disortir, dan pagination bernomor bercelah (1 2 3 … 14). Tabel `audit_logs` + endpoint `/api/audit-logs`. **Pemeriksaan prosedur & perbaikan yang diterapkan** — desain awal hanya memuat 4 kolom yang tidak cukup untuk keperluan audit, sehingga ditambahkan: (1) **waktu lengkap** (tanggal + jam), bukan hanya tanggal; (2) **Modul** yang ramah dibaca di samping nama tabel teknis; (3) **ID Record & label data** agar jelas baris mana yang tersentuh; (4) **rincian perubahan** `changes` (JSONB) berisi nilai *sebelum → sesudah* per field, ditampilkan pada modal detail lewat ikon mata; (5) **Alamat IP** dan **User Agent** untuk menelusuri asal aktivitas; (6) **Status** Berhasil/Gagal, sehingga percobaan yang ditolak pun terekam; (7) jenis aktivitas diperluas dari sekadar UPDATE menjadi delapan — CREATE, UPDATE, DELETE, LOGIN, LOGOUT, APPROVE, POST, EXPORT — masing-masing dengan chip berwarna; (8) **filter** Aktivitas, Tabel, Pengguna, serta rentang Tanggal Mulai–Akhir, lengkap dengan tombol Reset Filter. **Prinsip append-only ditegakkan**: jejak audit hanya dapat ditambah dan dibaca — endpoint PUT dan DELETE sengaja menolak dengan HTTP 405, tidak ada tombol ubah/hapus di antarmuka, dan badge di header menyatakan sifat ini secara terbuka, sehingga riwayat tidak dapat disunting untuk menutupi jejak. **Terintegrasi dengan modul nyata** lewat helper `logAudit()` + `auditDiff()`: menambah/mengubah/menghapus pengguna, membuat/mengubah/menghapus peran (termasuk perubahan jumlah izin), dan menyimpan Setting Pengguna semuanya terekam otomatis beserta diff per field-nya; aktivitas Export pun mencatat dirinya sendiri (teruji: mengubah nama & peran pengguna menghasilkan entri UPDATE dengan dua baris perubahan `full_name` dan `role`); *Backup & Restore* (bagian **Pengaturan**, di bawah Donor/Audit Logs): dua kartu sesuai desain — **Buat Backup** (hijau) dan **Restore Database** (oranye, dengan peringatan merah bahwa data akan ditimpa) — ditambah panel **Riwayat Backup** (dengan chip jumlah file dan keadaan kosong "Belum ada backup yang tersimpan di server") dan **Riwayat Restore**. Tabel `backups` + `restore_history`, endpoint `/api/backups` dan `/api/restores`. **Keamanan nyata, bukan sekadar label**: berkas dienkripsi di **sisi klien** memakai **AES-256-GCM** (mode terautentikasi) dengan kunci diturunkan lewat **PBKDF2-SHA256 210.000 iterasi** dari frasa sandi, memakai salt dan IV acak per berkas; frasa sandi **tidak pernah dikirim ke server maupun disimpan**, dan verifikasi membuktikan berkas `.enc` tidak membocorkan data polos maupun frasa sandi. **Pemeriksaan prosedur & perbaikan yang diterapkan**: (1) ditambahkan **frasa sandi + konfirmasi** dengan syarat kekuatan (min. 12 karakter, huruf besar/kecil/angka) — desain awal tidak punya mekanisme kunci sama sekali; (2) **checksum SHA-256** atas data asli disimpan di amplop dan **dihitung ulang saat restore**, sehingga backup yang tidak utuh ditolak; (3) **validasi berlapis sebelum data disentuh** — magic header, versi format, kecocokan versi skema, keutuhan bagian terenkripsi, autentikasi AES-GCM (frasa sandi salah maupun berkas yang diutak-atik sama-sama ditolak), dan **kelengkapan 11 tabel inti**; (4) **backup pengaman otomatis (jenis "Pra-Restore") dibuat sebelum menimpa**, agar restore yang keliru masih dapat dibalikkan; (5) **konfirmasi bertingkat** — ringkasan pemeriksaan lalu ketik ulang kata `RESTORE`, karena tindakan ini merusak dan tidak boleh sekali klik; (6) riwayat backup & restore **dikecualikan dari salinan** agar tidak ikut tertimpa; (7) metadata diperkaya: nama berkas, ukuran, jumlah tabel & baris, versi skema/aplikasi, checksum, algoritma, jenis (Manual/Pra-Restore), status, dan catatan; (8) seluruh aktivitas **tercatat di Audit Logs** lewat aktivitas baru `BACKUP` dan `RESTORE`. **Dua bug ditemukan & diperbaiki saat pengujian**: `b64enc` meluapkan call stack pada berkas besar (diperbaiki menjadi enkode base64 per potongan), dan — yang jauh lebih berbahaya — daftar tabel yang diketik manual **melewatkan 6 tabel nyata** (`assets`, `advance_settlements`, `journal_approvals`, `settings`, `pastor_families`, `pastor_assignments`), sehingga backup tidak lengkap dan restore justru akan menghilangkan data; daftar kini **diturunkan otomatis** dari data hidup (26 → 32 tabel) dan restore terbukti memulihkan seluruh data persis seperti semula; **SENTRAL LAPORAN** (bagian baru di sidebar, tepat di atas Pengaturan) — Unified Reports Console berisi 4 menu: *Laporan Posisi Keuangan*, *Laporan Penghasilan Komprehensif*, *Laporan Perubahan Aset Neto*, dan *Laporan Arus Kas*. Konsol sesuai desain: panel PERIODE LAPORAN (Bulanan / Tahunan / Tanggal), panel OPSIONAL & TAMPILAN (Dalam Nominal: Normal/Ribuan/Jutaan; Tampilkan Lebih Detail; Komparasi; Sembunyikan detail bernilai 0), baris tombol (Cari Transaksi, Kurs Penutup, Grafik, Preview) plus **Export Excel & PDF** di header, lalu kartu laporan berkop (logo + nama organisasi dari Setting Pengguna + judul + periode) dengan kolom Kode / Akun-Kategori / Saldo. Keempat laporan memakai mesin perhitungan yang sama dengan menu Laporan Keuangan lewat `FR_OVERRIDE`, sehingga angkanya tidak mungkin berbeda. Komparasi menambah kolom periode pembanding. **KOREKSI ISAK 35 YANG PENTING** — pemeriksaan menemukan bahwa akun **Akumulasi Penyusutan (22301–22304)** bertipe `Liabilitas` dan selama ini **disajikan sebagai Liabilitas**. Itu salah: menurut ISAK 35/PSAK, akumulasi penyusutan adalah **kontra-aset** yang mengurangi Aset Tetap, bukan utang kepada pihak mana pun. Akibat kekeliruan ini, Aset dan Liabilitas sama-sama menggelembung **Rp 3.522.854.125** (neraca tetap "seimbang", tetapi menyesatkan: liabilitas gereja tampak 21x lipat lebih besar dari yang sebenarnya). Koreksi yang diterapkan: helper `isKontraAset()` (kode 223xx), Laporan Posisi Keuangan kini menyajikan Aset Tetap secara **NETO** (harga perolehan dikurangi akumulasi penyusutan, dengan baris "Nilai Buku Aset Tetap"), Liabilitas hanya memuat utang riil (21100 Utang Penerbit + 22100 Utang BPJS = Rp 164.375.000), Neraca Percobaan menggolongkan 223xx sebagai Aset, dan tampilan lama Laporan Keuangan ikut menampilkan akumulasi penyusutan sebagai pengurang. Terverifikasi tetap seimbang sampai sen: Jumlah Aset (neto) 15.812.390.151,67 = Liabilitas 164.375.000 + Aset Neto 15.648.015.151,67, selisih 0. Penyajian juga dirapikan sesuai ISAK 35: Aset Lancar / Aset Tidak Lancar, Liabilitas Jangka Pendek / Jangka Panjang, dan Aset Neto dipisah **Tanpa Pembatasan** dan **Dengan Pembatasan dari Pemberi Sumber Daya**; *Dashboard Anggaran*: 5 KPI (anggaran penerimaan & pengeluaran beserta varian, surplus/defisit, realisasi penerimaan, penyerapan pengeluaran) dan 5 grafik profesional (anggaran vs realisasi, komposisi penerimaan, pengeluaran terbesar, varian penerimaan, % capai) — tabel `budgets`, endpoint `/api/budgets`.
- **Database Pendeta** (bagian Manajemen, di bawah Database Gereja, dengan tombol Export PDF & Excel yang mengikuti filter aktif, plus export PDF & Excel data pribadi per pendeta dari halaman detail) — data pendeta sesuai berkas sumber dengan Foto sebelum Nama, bagian Informasi Pribadi (nama, jenis kelamin, golongan darah, universitas, pendidikan, KTP, alamat, gereja tertaut ke Database Gereja, tanggal & tempat lahir, suku, email, telepon) dan Informasi Pentahbisan (tanggal & gereja sebagai penatua/pendeta, emeritus, pemberhentian, meninggal, status, catatan); halaman detail juga memuat sub-tabel Hubungan Keluarga dan Penugasan Pelayanan yang bisa ditambah/dihapus (tabel `pastors`, `pastor_families`, `pastor_assignments`; endpoint `/api/pastors`, `/api/pastor-families`, `/api/pastor-assignments`).
- **Database Gereja** (bagian Manajemen, di bawah Klasis, dengan tombol Export PDF & Excel yang mengikuti filter aktif, plus export PDF & Excel data per gereja dari halaman datanya) — 235 gereja GKI dari berkas sumber dengan field Klasis (tertaut ke menu Klasis), Foto (sebelum Nama; unggah dengan kompresi otomatis, tampil di tabel dan export), Nama, Alamat, Telepon, Faks, Email, Tanggal Institusi, Sidi Pria/Wanita, Baptisan Pria/Wanita, serta Total Sidi/Baptisan/Anggota yang dihitung otomatis; dilengkapi pencarian + filter Klasis serta tambah/ubah/hapus (tabel `churches`, endpoint `/api/churches`).
- **Klasis** (bagian Manajemen, di bawah Sinode Wilayah, dengan tombol Export PDF & Excel yang mengikuti filter aktif) — 19 klasis GKI dari berkas sumber dengan field Sinode Induk, Nama, Alamat, Telepon, Faks, dan Email; kolom Sinode Induk tertaut ke daftar menu Sinode Wilayah, dilengkapi pencarian + filter Sinode Induk serta tambah/ubah/hapus (tabel `klasis`, endpoint `/api/klasis`).
- **Sinode Wilayah** (bagian Manajemen, di atas Database Anggota, dengan tombol Export PDF & Excel) — daftar kantor sinode wilayah GKI dengan field Nama, Alamat, Telepon, Faks, dan Email sesuai berkas sumber; dilengkapi pencarian serta tambah/ubah/hapus (tabel `synods`, endpoint `/api/synods`).
- **Kegiatan** (menu Pengaturan, dengan tombol Export PDF & Excel yang mengikuti filter aktif) — 114 kegiatan dari berkas sumber dengan field Nomor, Kode (pola bertingkat 01.00.01.01), Nama Kegiatan, Departemen, Tipe (Penerimaan/Pengeluaran), Deskripsi, dan Status; dilengkapi pencarian serta filter Departemen & Tipe dan tambah/ubah/hapus (tabel `activities`, endpoint `/api/activities`).
- **Customer, Vendor & Donor** (menu Pengaturan, masing-masing dengan tombol Export PDF & Excel) — data relasi usaha dengan 16 field: Kode (otomatis berurut), Nama, Alamat, Kelurahan, Kecamatan, Kota, Provinsi, Negara, Kode Pos, Nomor Telepon, Email, Website, NPWP, Nama PIC, Mobile Phone, dan Keterangan; dilengkapi pencarian serta tambah/ubah/hapus (tabel `contacts`, endpoint `/api/contacts`).
- **Aset Tetap** (bagian Manajemen, 3 menu, masing-masing dengan tombol Export PDF & Excel) — *Daftar Aset Tetap*: register aset dengan field lengkap (kode, nama, kategori, jenis sumber, lokasi, tanggal & harga pembelian, nilai buku otomatis, nilai residu, umur penyusutan, mulai penyusutan otomatis mengikuti neraca pembuka Jan 2026, kondisi, status, foto terkompresi ≤200KB, nomor & dokumen PDF legalitas ≤5MB, deskripsi, serta pemetaan 3 akun CoA); *Depresiasi Aset Tetap*: metode Straight Line & Double Declining dengan pergantian metode langsung di tabel dan modal jadwal penyusutan tahunan; *Jurnal Depresiasi*: jurnal bulanan Debit Biaya Penyusutan / Kredit Akumulasi Penyusutan per periode — semua kode akun dapat diklik menuju Chart of Accounts (tabel `fixed_assets`, endpoint `/api/assets`).
- **Chart of Accounts** (menu Pengaturan, dengan tombol Export PDF & Excel yang mengikuti filter aktif) — bagan akun keuangan berisi 198 akun dari berkas sumber dengan field Kode, Nama Akun, Tipe Akun, Kategori, Klasifikasi (Header/Detail), Saldo Normal, Tipe Dana, Status, dan Deskripsi; dilengkapi pencarian, filter tipe & klasifikasi, serta tambah/ubah/hapus (tabel `chart_of_accounts`, endpoint `/api/accounts`). Menu Bidang & Departemen dan Jabatan kini juga berada di bagian Pengaturan.
- **Export dashboard** — tombol PDF & Excel pada bilah slicer Dashboard: PDF berisi ringkasan KPI dan kelima grafik sebagai gambar, Excel berisi 6 sheet data agregat (KPI, pertumbuhan, gender, usia, pendidikan, suku). Keduanya mengikuti filter slicer yang sedang aktif.
- **Export PDF & Excel** — dari halaman Database Anggota (seluruh daftar sesuai filter, beserta sheet/halaman Data Keluarga & Data Pelayanan) dan dari detail tiap anggota (profil lengkap termasuk foto, keluarga, dan pelayanan). Pustaka Chart.js, SheetJS, jsPDF di-bundle lokal pada `public/vendor/` sehingga berjalan tanpa internet.

- **Foto anggota** — unggah foto pada form tambah/ubah (otomatis diperkecil, tersimpan di kolom `photo`), tampil di tabel dan halaman detail.
- **Relasi terhubung** — halaman detail anggota menampilkan Data Keluarga (pasangan, anak/tanggungan, kepala keluarga) dan Data Pelayanan; nama yang tertaut dapat diklik untuk membuka detail anggota terkait.
- **Dashboard** — 5 KPI (Total Anggota, Anggota Aktif, Rata-rata Usia,
  Anggota Baru 12 bulan, % Sudah Baptis), 5 visual (pertumbuhan per tahun +
  kumulatif, komposisi gender, kelompok usia per gender, tingkat pendidikan,
  latar belakang suku), dan 5 slicer (Status, Gender, Kelompok Usia,
  Pendidikan, Suku) yang memfilter seluruh KPI & grafik secara real-time.
- **Database Anggota** — pencarian, filter, sortir, paginasi, detail lengkap,
  tambah/ubah/hapus (tersimpan ke PostgreSQL).
- **Data Keluarga & Pelayanan** — relasi keluarga dan riwayat penempatan
  pelayanan per departemen dan jabatan.
- **Modul Keuangan** — Kas & Bank, Penerimaan, Pengeluaran, Laporan
  (placeholder untuk tahap pengembangan berikutnya).

## Status keanggotaan
Status efektif dihitung otomatis oleh view `v_members`:
`Meninggal` (ada tanggal wafat) → `Pindah` (ada tanggal keluar) → selain itu `Aktif`.


## Koreksi Buku Besar & konvensi Neraca Pembuka (Sentral Laporan)

*Buku Besar* di Sentral Laporan kini sesuai desain: **filter "Pilih Akun Buku Besar"** (Semua Akun atau satu akun), kartu per akun dengan pita judul biru muda (`Akun: 11102 - Bank di BCA (A/C 54700305)` di kiri, `Saldo Awal` rata kanan), dan tabel Tanggal / Ref / Keterangan / Debit / Kredit / Saldo berjalan, ditutup baris JUMLAH MUTASI & SALDO AKHIR. Export Excel/PDF mengikuti akun yang dipilih.

**KOREKSI PEMBUKUAN — Neraca Pembuka adalah voucher bertanggal, bukan saldo abadi.**
Sebelumnya OB selalu dilebur ke *saldo awal* tanpa memedulikan tanggalnya. Itu keliru, dan menimbulkan ketidakkonsistenan antar laporan: Transaksi/Jurnal menghitung OB sebagai transaksi Januari, sedangkan Neraca Percobaan menghitungnya sebagai saldo awal — sehingga total mutasi keduanya tidak mungkin bertemu.

Aturan yang kini berlaku seragam di Transaksi/Jurnal, Buku Besar, dan Neraca Percobaan:
- Bila tanggal OB jatuh **di dalam** periode laporan (mis. 01-01-2026 pada laporan Januari 2026) → OB adalah **mutasi periode**, dan **saldo awal = 0**.
- Bila tanggal OB **sebelum** periode dimulai → OB menjadi bagian **saldo awal**.

Terverifikasi (Januari 2026):
- Buku Besar 11102 cocok dengan desain sampai sen: Saldo Awal 0 → OB debit 268.945.326,32 → ADV-REQ-00001 kredit 9.100.000 → 259.845.326,32 → ADV-STL-00003 debit 100.000 → 259.945.326,32 → INV-AR-001 debit 50.000.000 → 309.945.326,32 → … → saldo akhir 308.795.326,32.
- **Total mutasi Neraca Percobaan = total debet Transaksi/Jurnal = 20.115.694.276,67** (sebelumnya tidak pernah bertemu).
- Saldo akhir seluruh 28 akun Buku Besar cocok dengan Neraca Percobaan.
- Total Aset Neraca Percobaan = Jumlah Aset Laporan Posisi Keuangan = 16.406.240.151,67.
- Neraca Percobaan modul Akuntansi tetap ✓ SEIMBANG.


## Laporan Anggaran dan Realisasi (Sentral Laporan)

Menu baru di bawah Neraca Percobaan, sesuai desain: kolom **Nama Kegiatan / Anggaran**, **Pagu Anggaran**, **Realisasi**, dan **Persentase** (bilah kemajuan berwarna). Dua filter di header konsol:
- **Filter Anggaran**: Semua · Anggaran Penerimaan dan Realisasi · Anggaran Pengeluaran dan Realisasi.
- **Filter Bidang/Departemen**: pratinjau per bidang/departemen (aktifkan "Tampilkan Lebih Detail" untuk memunculkan kolom departemennya).

Export Excel & PDF mengikuti kedua filter.

### KOREKSI BESAR — Realisasi dahulu diketik manual

Pemeriksaan menemukan bahwa **"Realisasi" adalah kolom isian di form Anggaran** (`fInput('realization', …)`), dan di beberapa tempat ditambah lewat penghitung tersimpan setiap transaksi disetujui. Artinya angka realisasi **bisa diisi berapa pun tanpa ada transaksi yang mendukungnya**, dan penghitung tersimpan mudah melenceng (terhitung ganda, tidak berbalik saat jurnal dibatalkan). Pada data demo, 33 dari 115 baris anggaran memiliki realisasi tepat sama dengan pagu — 100% realisasi tanpa satu pun jurnal pendukung.

Perbaikan yang diterapkan:
1. Realisasi kini **selalu dihitung dari jurnal yang sudah diposting**, lewat `budgetRealisasi(kode, jenis, periode)`:
   - Anggaran **Penerimaan** → mutasi **kredit akun Pendapatan**.
   - Anggaran **Pengeluaran** → mutasi **debit akun Beban**.
   - Dicocokkan menurut **kode kegiatan** yang melekat pada transaksi sumbernya.
   - Transaksi yang baru **diajukan dan belum dijurnal tidak dihitung**.
2. **Kode kegiatan & departemen kini melekat pada jurnal** pengeluaran tunai, pertanggungjawaban uang muka, dan pengakuan utang — sebelumnya hanya jurnal penerimaan yang membawanya, sehingga realisasi pengeluaran mustahil tertelusuri.
3. **Input Realisasi manual dicabut** dari ketiga form Anggaran (kini tampil sebagai kolom terkunci hasil hitung), dan seluruh penambahan penghitung tersimpan dihapus. Kontrol pagu (sisa anggaran) pun kini memakai realisasi nyata.
4. Anggaran mendapat kolom **department** (skema + form) agar realisasi dapat ditelusuri per Bidang/Departemen.
5. Realisasi disajikan **akumulatif sejak awal tahun buku (year-to-date)** sampai akhir periode terpilih, karena pagu adalah pagu setahun — membandingkan realisasi sebulan dengan pagu setahun akan menyesatkan.
6. Kaki laporan menampilkan **peringatan transparansi**: jurnal terposting yang **tanpa kode kegiatan** tidak masuk anggaran mana pun. Pada data demo: pendapatan Rp 150.000.000 (AR-001/SEWA/I/2026) dan beban Rp 50.000.000 (JU-00001 penyusutan).

Terverifikasi: realisasi penerimaan Rp 4.435.911.397 (80,21% dari pagu) dan pengeluaran Rp 12.000.000 (0,21%) — seluruhnya dapat ditelusuri ke 12 jurnal terposting ber-kode kegiatan.


## Daftar Aset Tetap (Sentral Laporan)

Menu baru di bawah Laporan Anggaran dan Realisasi, sesuai desain (judul kartu "AKTIVA TETAP"): kolom **Kode, Nama Aset, Lokasi, Tanggal Perolehan, Harga Perolehan, Status** — ditambah sesuai permintaan: **Akumulasi Penyusutan**, **Nilai Buku**, dan kolom **Aksi** (ikon mata → detail). **Filter Status**: Semua, Aktif, Rusak, Afkir, Dijual (chip berwarna per status). Export Excel & PDF di header daftar, dan **export Excel & PDF tersendiri di modal detail** tiap aset.

Akumulasi penyusutan dan nilai buku **dihitung** (bukan disimpan) memakai mesin yang sudah ada — `accumUpTo()` dan `bookValue()` — sesuai metode (Straight Line / Double Declining), masa manfaat, nilai residu, dan bulan mulai penyusutan tiap aset, sampai akhir periode yang dipilih. Modal detail menampilkan seluruh atribut aset, akun terkait (aset / akum. penyusutan / beban), dan **skedul penyusutan tahunan** lengkap.

### Pemeriksaan proses — temuan penting (rekonsiliasi register vs buku besar)

Register aset tetap ternyata **tidak sinkron** dengan saldo akun aset tetap (12xxx) di buku besar yang berasal dari Neraca Pembuka. Contoh: Neraca Pembuka mencatat Gedung Rp 12.000.000.000 dan Tanah Rp 5.000.000.000, sedangkan register aset hanya berisi Gedung Rp 4.800.000.000 dan Tanah Rp 2.500.000.000. Artinya sebagian aset tetap tercatat di buku besar tetapi **belum dirinci** di register, sehingga penyusutannya tidak dihitung.

Ini bukan hal yang bisa "dirapikan" dengan menyamakan angka secara diam-diam. Yang benar adalah **melaporkannya secara terbuka**: kaki laporan kini menampilkan peringatan yang merinci harga perolehan menurut register (Rp 8.055.000.000) vs saldo akun aset tetap menurut buku besar (Rp 17.402.500.000), beserta nilai buku register vs Aset Tetap neto di Neraca — sehingga pengurus tahu persis apa yang harus dilengkapi. Ketika register sudah lengkap, kaki laporan otomatis berubah menjadi "✓ cocok".


## Status Pendeta (Pengaturan)

Menu baru di bagian Pengaturan, di bawah Jabatan, sesuai desain. Judul kartu "Daftar Status Pendeta"; kolom **Nama, Dibuat, Diperbarui, Aksi** (hapus + ubah); pemilihan jumlah entri, pencarian, header dapat disortir, pagination, plus **Export Excel & PDF** dan tombol **Tambah Status**. Empat status bawaan: **Aktif, Emeritus, Ditanggalkan, Meninggal Dunia**. Tabel `pastor_statuses` + endpoint `/api/pastor-statuses` (CRUD).

**Tersambung ke Database Pendeta**: setiap nama status adalah tautan — klik "Emeritus" akan membuka Database Pendeta dengan filter status Emeritus sudah aktif (memakai `S.pendeta.status` yang memang sudah ada di menu pendeta). Di samping tiap nama ada chip **jumlah pendeta** berstatus itu (mis. "2 pendeta"), dihitung langsung dari data pendeta.

**Proses & guard**: nama status wajib & unik (ditolak bila duplikat, di klien dan server); status **bawaan tidak dapat dihapus** (tombol hapus non-aktif, namanya masih boleh disesuaikan); status yang **masih dipakai pendeta tidak dapat dihapus** (dicegah dengan pesan berapa pendeta yang memakainya). Daftar status pada filter Database Pendeta kini **diturunkan dari master data ini** (bukan lagi array statis), sehingga status baru yang ditambahkan langsung muncul sebagai pilihan filter. Semua perubahan tercatat di Audit Logs (CREATE/UPDATE/DELETE/EXPORT).


## Data Wilayah (Pengaturan)

Menu baru di bagian Pengaturan, di bawah Status Pendeta, sesuai desain. Breadcrumb "Settings / Master Data / Wilayah", judul kartu "Daftar Wilayah"; kolom **Kode Wilayah, Nama Wilayah, Keterangan, Dibuat, Diperbarui, Aksi** (hapus + ubah); pemilihan jumlah entri, pencarian, header dapat disortir, pagination, plus **Export Excel & PDF** dan tombol **Tambah Wilayah**. Empat wilayah bawaan (Wilayah 1–4, tanggal 2026-06-23 13:38 sesuai desain). Tabel `regions` + endpoint `/api/regions` (CRUD); kolom `region` ditambahkan pada `members`.

**Tersambung ke Database Anggota** (kolom Wilayah anggota bersumber dari master data ini):
- Setiap **Nama Wilayah** adalah tautan — klik "Wilayah 1" membuka Database Anggota dengan filter Wilayah 1 aktif (`S.tbl.region`). Di tiap baris ada chip jumlah anggota (mis. "169 anggota").
- Form Tambah/Ubah Anggota memiliki **dropdown Wilayah** yang pilihannya diambil dari Data Wilayah (`regionList()`), setelah kolom Alamat.
- Tabel Database Anggota memiliki **kolom Wilayah**, dan toolbar-nya punya **filter Wilayah** (`#mRegion`).

**Proses & guard**: kode wilayah wajib & unik (ditolak bila duplikat, di klien dan server); wilayah yang **masih dipakai anggota tidak dapat dihapus** (dicegah dengan pesan berapa anggota yang memakainya). **Rename wilayah ikut memperbarui anggota**: mengubah "Wilayah 2" menjadi "Wilayah Timur" otomatis memindahkan seluruh 169 anggota terkait (cascade), sehingga tidak ada anggota dengan wilayah yatim. Semua perubahan tercatat di Audit Logs (modul "Wilayah").


## Kategori Aset Tetap (Pengaturan)

Menu baru di bagian Pengaturan, di bawah Data Wilayah, sesuai desain. Breadcrumb "Settings / Kategori Aset", judul "Daftar Kategori Aset"; kolom **Nama, Deskripsi, Status, Dibuat, Diperbarui, Aksi** (hapus + ubah); pemilihan jumlah entri, pencarian, header dapat disortir, pagination, plus **Export Excel & PDF** dan tombol **Tambah Kategori**. Lima kategori bawaan (Furniture, Gedung dan Bangunan, Kenderaan Bermotor, Peralatan Kantor, Tanah) dengan tanggal sesuai desain. Tabel `asset_categories` + endpoint `/api/asset-categories` (CRUD).

### Menjadikan kategori sebagai master data yang proper

Sebelumnya kategori aset hanyalah array statis di kode (`ASSET_CATS`) yang muncul sebagai datalist di form aset — tanpa deskripsi, status, atau jejak waktu. Kini kategori adalah master data sungguhan:
- **Field yang ditambahkan** (sesuai kebutuhan yang tampak di desain): **Deskripsi**, **Status aktif/nonaktif**, serta **Dibuat/Diperbarui** (jejak waktu). Ditambah `is_system` untuk menandai kategori bawaan.
- Form **Aset Tetap** kini memakai **dropdown kategori** yang bersumber dari master data ini (bukan lagi datalist bebas), sehingga kategori aset selalu konsisten. Hanya kategori **aktif** yang muncul sebagai pilihan — menonaktifkan kategori menyembunyikannya dari form tanpa menghapus data historis.
- **Daftar Aset Tetap** (Sentral Laporan) mendapat **Filter Kategori**, dan setiap **Nama Kategori** di menu ini adalah tautan yang membuka Daftar Aset Tetap terfilter kategori tersebut. Di tiap baris ada chip jumlah aset (mis. "1 aset").

**Proses & guard**: nama kategori wajib & unik (ditolak bila duplikat, di klien dan server); kategori **bawaan tidak dapat dihapus** (tombol hapus non-aktif); kategori yang **masih dipakai aset tidak dapat dihapus** (dicegah dengan pesan berapa aset yang memakainya). **Rename kategori ikut memperbarui aset** yang memakainya (cascade, di klien maupun server). Semua perubahan tercatat di Audit Logs (modul "Kategori Aset").


## Status Aset Tetap (Pengaturan)

Menu baru di bagian Pengaturan, di bawah Kategori Aset Tetap, sesuai desain. Judul "Daftar Status Aset"; kolom **Nama, Deskripsi, Status, Tanggal Dibuat, Aksi** (hapus + ubah); pemilihan jumlah entri, pencarian, header dapat disortir, pagination, plus **Export Excel & PDF** dan tombol **Tambah Status**. Lima status bawaan: **Aktif, Afkir/Tidak Digunakan, Rusak, Dijual, Hilang** (tanggal sesuai desain). Tabel `asset_statuses` + endpoint `/api/asset-statuses` (CRUD).

### Pemeriksaan menemukan inkonsistensi status yang serius

Sebelum menu ini, status aset tersebar di **tiga tempat yang tidak konsisten**:
- Form Aset Tetap memakai array `['Aktif','Tidak Digunakan','Dijual','Dihapusbukukan']`;
- data aset sebenarnya berisi `Aktif`, `Rusak`, `Afkir`;
- filter Daftar Aset Tetap memakai `['Aktif','Rusak','Afkir','Dijual']`.

Tidak satu pun cocok satu sama lain — form menawarkan "Dihapusbukukan" yang tak pernah ada di data, sementara "Rusak" dan "Afkir" yang ada di data justru tak muncul di form. Selain itu status di data ("Afkir") berbeda dari yang diminta desain ("Afkir/Tidak Digunakan").

Perbaikan:
- **Field yang ditambahkan** sesuai desain: **Deskripsi**, **Status aktif/nonaktif**, dan **Tanggal Dibuat** (plus `is_system` untuk status bawaan).
- Ketiga sumber status kini **diturunkan dari master data ini**: form Aset Tetap (hanya status aktif), filter Daftar Aset Tetap, dan tampilannya. Tidak ada lagi tiga daftar yang berbeda.
- Data aset yang berstatus "Afkir" **diselaraskan** menjadi "Afkir/Tidak Digunakan" agar cocok dengan master data.
- Chip warna diperluas untuk mengenali "Afkir/Tidak Digunakan" (abu-abu) dan "Hilang" (merah).

**Tautan ke Daftar Aset Tetap**: setiap Nama Status adalah tautan yang membuka Daftar Aset Tetap dengan filter status tersebut aktif. Di tiap baris ada chip jumlah aset (mis. Aktif "3 aset", Rusak "1 aset").

**Proses & guard**: nama wajib & unik; status **bawaan tidak dapat dihapus**; status yang **masih dipakai aset tidak dapat dihapus**; **rename status ikut memperbarui aset** yang memakainya (cascade, klien & server). Semua tercatat di Audit Logs (modul "Status Aset").


## Buku Kas & Bank (Sentral Laporan)

Menu baru di bawah Laporan Anggaran dan Realisasi, sesuai desain (judul kartu "BUKU KAS/BANK"): **filter Pilih Akun Kas/Bank** (Semua Akun atau satu akun), kartu per akun dengan pita judul biru muda (`Akun: 11102 - Bank di BCA (A/C 54700305)` di kiri, `Saldo Awal` rata kanan), dan tabel Tanggal / Ref / Keterangan / Debit / Kredit / Saldo berjalan, ditutup baris JUMLAH MUTASI & SALDO AKHIR. Export Excel & PDF di header (nama sheet Excel disanitasi dari karakter terlarang seperti "/").

### Sudah sesuai dengan Buku Besar Kas dan Bank?

Ya — secara struktural dijamin. Buku Kas & Bank memakai **mesin yang sama persis** dengan Buku Besar (`srBukuBesarData`), hanya difilter ke akun kas & setara kas. Jadi angka Buku Kas & Bank tidak mungkin berbeda dari Buku Besar untuk akun yang sama.

**Pemeriksaan definisi "kas/bank"**: yang ditampilkan hanya akun kas & setara kas — **11101 Kas Tunai, 11102 Bank BCA, 11103 Bank Mandiri, 11104 Deposito Berjangka** — via `cashBankAccounts()` (kode `111xx`, tipe Aset). Akun 11201+ (Piutang, Persediaan, Uang Muka, Biaya Dibayar Dimuka) memang bertipe Aset Lancar tetapi **bukan kas**, jadi tidak muncul di sini. Ini konsisten dengan definisi kas yang dipakai Laporan Arus Kas.

**Rekonsiliasi otomatis di kaki laporan**: total saldo akhir seluruh akun kas & bank diverifikasi cocok dengan (1) Buku Besar untuk akun yang sama, dan (2) saldo Kas & Setara Kas (111xx) pada Laporan Posisi Keuangan. Terverifikasi cocok sampai sen: akun 11102 Januari 2026 = Saldo Awal 0 → OB 268.945.326,32 → … → 308.795.326,32 (identik dengan Buku Besar dan sesuai desain); total seluruh kas & bank 2.271.344.276,67 cocok dengan Buku Besar dan Posisi Keuangan. Konvensi Neraca Pembuka mengikuti aturan yang sama dengan Buku Besar (OB di dalam periode → baris mutasi, saldo awal 0).


## Kesesuaian Database Anggota dengan file Excel + Status Anggota (Pengaturan)

Pemeriksaan terhadap file `data-anggota-GKI_Kemang-Pratama-final-10052026.xlsx` (23 kolom): seluruh kolom kini terpetakan ke field data anggota. Data memang sudah menyimpan semuanya, tetapi **form anggota belum menampilkan beberapa field** yang ada di Excel. Ditambahkan ke form: **No. Identitas (KTP)**, **Tanggal Lahir Pasangan**, **Status Anggota** (dropdown), serta bagian "Atestasi Keluar / Meninggal" berisi **Tanggal Keluar**, **Gereja Tujuan**, dan **Tanggal Meninggal**. Kolom Excel ↔ field: Nama→name, No Anggota→member_number, Nama Gereja→church, Jenis Kelamin→gender, Tanggal Lahir→birthday, Kota Lahir→birth_city, Suku→ethnic, Golongan Darah→blood, Pendidikan→edu, Pekerjaan→occ, No Identitas→idcard, Alamat→address, Wilayah→region, Sejak Menjadi Anggota→joined, Email→email, Nomor Telepon→mobile, Tanggal Baptis→baptism, Tanggal Sidi→sidi, Tanggal Keluar→leaving, Gereja Tujuan→dest_church, Tanggal Meninggal→death, Catatan→notes, Status Anggota→status.

**Menu Status Anggota** (baru, di Pengaturan di bawah Status Aset Tetap) — master data seperti Status Aset/Wilayah: kolom Nama, Deskripsi, Status, Tanggal Dibuat, Aksi; Export Excel & PDF; empat status bawaan (Aktif, Pindah, Meninggal, Non-Aktif). Tabel `member_statuses` + `/api/member-statuses` (CRUD). Sebelumnya status anggota hanya array statis `['Aktif','Pindah','Meninggal']` yang dihitung otomatis dari tanggal keluar/meninggal — kini dapat dipilih manual dari master data dan diperluas sesuai kebutuhan.

**Tautan Database Anggota ↔ menu terkait (semua diverifikasi berjalan)**:
- **Status Anggota → Database Anggota**: klik nama status membuka Database Anggota terfilter status itu (`S.tbl.status`). Chip jumlah anggota per status (Aktif 960, Pindah 169, Meninggal 69).
- **Data Wilayah → Database Anggota**: klik nama wilayah membuka Database Anggota terfilter wilayah itu (`S.tbl.region`) — tetap berfungsi.
- Form anggota: dropdown **Wilayah** (dari Data Wilayah) dan **Status Anggota** (dari Status Anggota) keduanya bersumber dari master data; filter status di toolbar juga diturunkan dari master data. Field baru terverifikasi tersimpan saat edit (idcard, gereja tujuan, tgl lahir pasangan, status).
- Guard: nama status unik, status bawaan & terpakai tak bisa dihapus, rename ikut memperbarui anggota (cascade).


## Data Suku (Pengaturan)

Menu baru di bagian Pengaturan, di bawah Status Anggota. Breadcrumb "Settings / Master Data / Suku", judul "Daftar Suku". **Kolom sesuai berkas `daftar-suku.xlsx`**: **Kode**, **Suku**, **Keterangan** — ditambah field yang diperlukan agar menu ini proper: **Status** (aktif/nonaktif) dan **Dibuat**, serta kolom **Aksi** (hapus + ubah). Pencarian, pemilihan jumlah entri, header dapat disortir, pagination, plus **Export Excel & PDF** dan tombol **Tambah Suku**. 14 suku bawaan diisi dari berkas Excel (SUKU-01 Batak … SUKU-14 Suku lainnya). Tabel `ethnicities` + endpoint `/api/ethnicities` (CRUD).

### Tautan ke Database Anggota

- Field **Suku** pada form anggota kini **dropdown** yang pilihannya diambil dari menu ini (sebelumnya isian teks bebas). Hanya suku **aktif** yang muncul, sehingga suku yang dinonaktifkan tidak lagi ditawarkan tanpa menghapus data historis. Form **Pendeta** juga ikut memakai dropdown yang sama agar konsisten.
- Toolbar Database Anggota mendapat **filter Suku**, dan setiap **nama suku** di menu ini adalah tautan yang membuka Database Anggota terfilter suku tersebut. Di tiap baris ada chip jumlah anggota (mis. Batak "443 anggota").

### Koreksi data yang ditemukan saat pemeriksaan

Data anggota memakai nilai **"Lain-Lain" (33 anggota)** yang tidak ada di berkas Excel — di sana namanya **"Suku lainnya"**. Karena field Suku kini dropdown dari master data, nilai lama itu akan menjadi pilihan yatim. Sudah **diselaraskan** menjadi "Suku lainnya", dan diverifikasi tidak ada lagi suku anggota yang berada di luar master data.

**Proses & guard**: kode dan nama suku wajib & unik (keduanya divalidasi, di klien dan server); kode baru **diusulkan otomatis** (SUKU-15, dst.) mengikuti pola berkas; suku **bawaan tidak dapat dihapus**; suku yang **masih dipakai anggota tidak dapat dihapus**; **rename suku ikut memperbarui anggota** yang memakainya (cascade, klien & server). Semua tercatat di Audit Logs (modul "Data Suku").


## Data Golongan Darah (Pengaturan)

Menu baru di bagian Pengaturan, di bawah Data Suku. Breadcrumb "Settings / Master Data / Golongan Darah", judul "Daftar Golongan Darah". **Kolom sesuai berkas `daftar-golongan-darah.xlsx`**: **Kode**, **Golongan Darah**, **Keterangan** — ditambah field yang diperlukan agar proper: **Status** (aktif/nonaktif), **Dibuat**, dan kolom **Aksi**. Pencarian, jumlah entri, sortir, pagination, plus **Export Excel & PDF** dan tombol **Tambah Golongan Darah**. Delapan golongan bawaan (DARAH-1 A+ … DARAH-8 O-). Tabel `blood_types` + endpoint `/api/blood-types` (CRUD).

### Tautan ke Database Anggota

- Field **Golongan Darah** pada form anggota kini **dropdown** dari menu ini (sebelumnya isian teks bebas). Hanya golongan **aktif** yang ditawarkan.
- Toolbar Database Anggota mendapat **filter Golongan Darah**, dan setiap nilai di menu ini adalah tautan yang membuka Database Anggota terfilter golongan tersebut. Tiap baris menampilkan chip jumlah data (mis. O+ "187 data").
- Form **Database Pendeta** ikut memakai dropdown yang sama.

### Koreksi yang ditemukan saat pemeriksaan

Ditemukan **tiga penulisan golongan darah yang berbeda** di tiga tempat:
1. Data anggota memakai `"O +"`, `"B +"`, `"A +"`, `"AB +"` — dengan spasi;
2. Berkas Excel memakai `"0+"` dan `"0-"` — dengan **angka nol**, bukan huruf O;
3. Form Pendeta memakai `['A','B','AB','O']` — **tanpa rhesus** sama sekali.

Karena field ini kini dropdown dari master data, ketiganya harus disatukan atau seluruh 449 anggota akan menjadi nilai yatim. Yang diterapkan: master data memakai penulisan medis yang benar (**huruf O**, tanpa spasi: A+, B+, AB+, O+, A-, B-, AB-, O-); **449 data anggota diselaraskan** ke penulisan itu; dan form Pendeta kini memakai daftar yang sama sehingga lengkap dengan rhesus. Diverifikasi tidak ada lagi nilai golongan darah di luar master data, baik pada anggota maupun pendeta.

**Proses & guard**: kode dan nama wajib & unik (klien + server); kode baru diusulkan otomatis (DARAH-9, dst.); golongan **bawaan tidak dapat dihapus**; yang **masih dipakai anggota/pendeta tidak dapat dihapus**; **rename ikut memperbarui anggota dan pendeta** (cascade, klien & server). Semua tercatat di Audit Logs (modul "Data Golongan Darah").


## Data Pekerjaan (Pengaturan)

Menu baru di bagian Pengaturan, di bawah Data Golongan Darah. Breadcrumb "Settings / Master Data / Pekerjaan", judul "Daftar Pekerjaan". **Kolom sesuai berkas `data-pekerjaan.xlsx`**: **Kode**, **Nama Pekerjaan**, **Keterangan** — ditambah field yang diperlukan agar proper: **Status** (aktif/nonaktif), **Dibuat**, dan kolom **Aksi**. Pencarian, jumlah entri, sortir, pagination, plus **Export Excel & PDF** dan tombol **Tambah Pekerjaan**. Sepuluh pekerjaan bawaan (KERJA-01 Wirausaha … KERJA-10 Lain-Lain). Tabel `occupations` + endpoint `/api/occupations` (CRUD).

### Tautan ke Database Anggota

- Field **Pekerjaan** pada form anggota kini **dropdown** dari menu ini (sebelumnya isian teks bebas). Hanya pekerjaan **aktif** yang ditawarkan. Form **Tambah Anggota Keluarga** ikut memakai dropdown yang sama.
- Toolbar Database Anggota mendapat **filter Pekerjaan**, dan setiap nama pekerjaan di menu ini adalah tautan yang membuka Database Anggota terfilter pekerjaan tersebut. Tiap baris menampilkan chip jumlah anggota (mis. Pelajar/Mahasiswa "302 anggota").

### Hasil pemeriksaan

Berbeda dengan Data Suku dan Data Golongan Darah, kali ini **tidak ditemukan ketidakcocokan data**: kesembilan nilai pekerjaan yang dipakai anggota (Pelajar/Mahasiswa, Pegawai Swasta, Ibu Rumah Tangga, Wirausaha, Profesional, Lain-Lain, Pegawai Negeri Sipil, Pensiunan, TNI) semuanya sudah cocok persis dengan berkas Excel, sehingga tidak ada penyelarasan yang perlu dilakukan. Hanya "Dokter" yang belum dipakai anggota mana pun.

Dengan tambahan ini, **seluruh field pilihan pada Database Anggota kini bersumber dari master data**: Status Anggota, Wilayah, Suku, Golongan Darah, dan Pekerjaan — masing-masing punya menu Pengaturan sendiri, dropdown pada form, filter pada toolbar, dan tautan balik dari menu master ke daftar anggota terfilter.

**Proses & guard**: kode dan nama wajib & unik (klien + server); kode baru diusulkan otomatis (KERJA-11, dst.); pekerjaan **bawaan tidak dapat dihapus**; yang **masih dipakai anggota tidak dapat dihapus**; **rename ikut memperbarui anggota** (cascade, klien & server). Semua tercatat di Audit Logs (modul "Data Pekerjaan").


## Pendidikan Terakhir pada Database Pendeta

Field **Pendidikan Terakhir** pada form Database Pendeta diubah dari isian teks bebas menjadi **dropdown** dengan empat pilihan: **S-1, S-2, S-3, Lainnya** (`PASTOR_EDU`). Nilai yang sudah tersimpan sebelumnya tetap ditampilkan sebagai pilihan terpilih walau berada di luar keempat opsi, sehingga tidak ada data lama yang hilang.


## Export pada detail Database Pendeta

Detail tiap pendeta memiliki tombol **Export Excel** dan **Export PDF** pada footer modal (`expPdXls` / `expPdPdf`), kini bergaya hijau seragam dengan tombol export di menu-menu lain. Excel menghasilkan 3 sheet (Data Pribadi 25 field, Hubungan Keluarga, Penugasan Pelayanan); PDF memuat foto, Informasi Pribadi, Informasi Pentahbisan, Hubungan Keluarga, dan Penugasan Pelayanan — termasuk field **Pendidikan Terakhir** dan **Golongan Darah**. Kolom bernilai kosong sengaja tidak dicetak di PDF agar ringkas. Terverifikasi berfungsi untuk seluruh 6 pendeta.


## Tautan Sinode Wilayah ↔ Klasis ↔ Database Gereja

Ketiga menu sudah terhubung berantai dua arah dan terverifikasi berfungsi:
- **Sinode Wilayah → Klasis**: klik nama sinode membuka menu Klasis terfilter sinode tersebut (`S.klasis.synod`). Contoh: GKI Sinode Wilayah Jawa Barat → 8 klasis.
- **Klasis → Database Gereja**: klik nama klasis membuka Database Gereja terfilter klasis tersebut (`S.gereja.klasis`). Contoh: Klasis Jakarta Barat → 11 gereja. Tiap baris klasis menampilkan chip jumlah gereja.
- **Arah balik**: kolom "Sinode Induk" pada Klasis (`.kl-syn`) dan kolom "Klasis" pada Database Gereja (`.gj-kl`) juga dapat diklik untuk naik satu tingkat.
- **Breadcrumb berantai** di kepala daftar: `Sinode Wilayah › GKI Sinode Wilayah Jawa Barat › Klasis › Klasis Jakarta Barat — menampilkan 11 gereja`, dengan setiap ruas dapat diklik untuk kembali ke tingkat itu, plus tombol "Tampilkan semua gereja" untuk melepas filter (kembali ke 235 gereja).

Integritas data diperiksa: seluruh 19 nilai klasis pada data gereja cocok dengan master Klasis, dan ketiga nilai sinode pada data klasis cocok dengan master Sinode — tidak ada relasi yatim.

### Koreksi bug — "Invalid Date" pada Tgl Institusi

Kolom **Tgl Institusi** di Database Gereja menampilkan **"Invalid Date"**. Penyebabnya helper `fmtD()` selalu menempelkan `'T00:00:00'` ke string tanggal; ini benar untuk format `YYYY-MM-DD`, tetapi data gereja tersimpan sebagai ISO lengkap (`1905-03-03T00:00:00.000000Z`) sehingga hasilnya menjadi string tak valid. `fmtD()` kini mengenali kedua format dan mengembalikan `—` bila tanggal benar-benar tidak valid. Terverifikasi: tidak ada lagi "Invalid Date" di Database Gereja, dan tanggal pada menu lain (mis. Anggota Sejak) tetap tampil benar.


## Penghapusan menu Data Keluarga & Pelayanan (Manajemen)

Menu **Data Keluarga** dan **Pelayanan** dihapus dari bagian Manajemen (nav item, route, serta fungsi `renderFamilies()` dan `renderMinistry()`). Bagian Manajemen kini berisi: Dashboard, Sinode Wilayah, Klasis, Database Gereja, Database Pendeta, Database Anggota, Daftar Aset Tetap.

**Datanya sengaja dipertahankan.** Pemeriksaan sebelum penghapusan menunjukkan `S.data.families` dan `S.data.ministry` masih dipakai di 10 tempat di luar kedua menu itu — terutama pada **detail Database Anggota**, yang memiliki bagian **Data Keluarga** dan **Data Pelayanan** lengkap dengan tombol "Tambah Keluarga" dan "Tambah Pelayanan". Menghapus datanya akan merusak bagian tersebut. Terverifikasi setelah penghapusan: kedua bagian itu tetap utuh dan berfungsi, dan seluruh 68 menu lain tetap berjalan tanpa error.


## Format Laporan Arus Kas (ISAK 35) & laporan komparatif

### Laporan Arus Kas — metode langsung, tiga klasifikasi aktivitas

Format lama hanya menampilkan "Penerimaan Kas" dan "Pengeluaran Kas" yang dikelompokkan menurut **modul sumber** (Penerimaan Tunai, Uang Muka, dsb.). Itu tidak sesuai standar. Format baru mengikuti SAK/ISAK 35 seperti pada acuan:

- **AKTIVITAS OPERASI** → *Kas neto dari aktivitas operasi*
- **AKTIVITAS INVESTASI** → *Kas neto yang digunakan untuk aktivitas investasi*
- **AKTIVITAS PENDANAAN** → *Kas neto yang digunakan untuk aktivitas pendanaan*
- **KENAIKAN (PENURUNAN) NETO KAS DAN SETARA KAS**
- **KAS DAN SETARA KAS PADA AWAL PERIODE**
- **KAS DAN SETARA KAS PADA AKHIR PERIODE**

Klasifikasi ditentukan dari **akun lawan** pada jurnal kas (`akKlasifikasi()`), bukan dari modul sumbernya, karena satu modul dapat menghasilkan arus kas dari aktivitas yang berbeda: akun 12xxx dan akumulasi penyusutan → investasi; 22xxx (liabilitas jangka panjang) dan 3xxxx (aset neto/endowment) → pendanaan; sisanya (pendapatan, beban, modal kerja) → operasi. Berlaku sama di **menu Laporan Keuangan (Akuntansi)** dan **Sentral Laporan**, karena keduanya memakai mesin yang sama (`akPeriode()`).

**Dua koreksi akuntansi yang ditemukan saat pengerjaan:**
1. **Neraca Pembuka tampil sebagai arus kas aktivitas operasi.** Itu keliru — saldo pembuka adalah *KAS DAN SETARA KAS PADA AWAL PERIODE*, bukan arus kas dari suatu aktivitas. Kini OB yang bertanggal pada atau sebelum awal periode langsung menjadi kas awal (Rp 1.727.494.276,67), bukan lagi arus masuk operasi.
2. **Alokasi mutasi kas ke akun lawan.** Pembagian proporsional terhadap seluruh akun lawan menghasilkan angka menyesatkan (mis. "Biaya transportasi" tampil sebagai arus kas *masuk* Rp 146.497). Kini mutasi kas hanya dialokasikan ke akun lawan yang **berlawanan arah**: kas masuk bersumber dari akun bersaldo kredit, kas keluar mengalir ke akun bersaldo debit. Pertanggungjawaban uang muka kini tersaji benar sebagai arus keluar neto Rp 12.000.000 pada akun Uang Muka.

### Format perbandingan dengan tahun sebelumnya

*Laporan Arus Kas*, *Laporan Penghasilan Komprehensif*, dan *Laporan Perubahan Aset Neto* kini **selalu** disajikan komparatif dengan periode sebelumnya (`SR_ALWAYS_CMP`), tidak lagi bergantung pada centang "Komparasi" — sesuai lazimnya laporan keuangan. Kolom pembanding diberi label tahun (mis. "Th. 2025"). Pada Komprehensif, nilai pembanding kini terisi **sampai tingkat akun**, bukan hanya baris total. Pada Aset Neto, seluruh baris (saldo awal, surplus, mutasi langsung, saldo akhir) memiliki nilai pembanding.

Catatan teknis: label kolom pembanding sengaja diawali "Th. " karena kunci objek berupa angka murni akan dipindahkan ke urutan terdepan oleh JavaScript, sehingga kolom pembanding sempat muncul paling kiri pada export Excel.

### Hasil pemeriksaan seluruh menu laporan keuangan

- Kas akhir Arus Kas = Buku Kas/Bank = saldo 111xx pada Posisi Keuangan → **6.351.405.673,67** (ketiganya sama persis).
- Neraca Percobaan seimbang; Laporan Posisi Keuangan seimbang.
- Seluruh **10 laporan** di Sentral Laporan berhasil dirender dan diexport (Excel & PDF): tidak ada kegagalan, dan **0 dari 10 PDF** mengalami teks terpotong.
- Keempat tab Laporan Keuangan (Akuntansi) — Posisi, Komprehensif, Aset Neto, Arus Kas — berjalan normal.


## KOREKSI — Neraca Pembuka masuk kolom Saldo Awal, bukan Mutasi

Ditemukan ketidaksesuaian antara **Buku Besar** dan **Neraca Percobaan** pada modul Akuntansi:
- Buku Besar menyajikan Neraca Pembuka sebagai **SALDO AWAL** (akun 11102: Rp 268.945.326).
- Neraca Percobaan menyajikan Saldo Awal **0** dan memasukkan Neraca Pembuka ke kolom **Mutasi Debet** (Rp 321.095.326).

Perlakuan Buku Besar yang benar. Menurut praktik akuntansi yang berlaku di Indonesia, **Neraca Pembuka menetapkan posisi awal periode, bukan transaksi periode berjalan**; pada Neraca Saldo ia harus berada di kolom Saldo Awal, sedangkan kolom Mutasi hanya memuat transaksi periode.

Kekeliruan ini berasal dari perubahan pada sesi sebelumnya yang memaksa Neraca Pembuka menjadi mutasi agar total mutasi Neraca Percobaan sama dengan total debet Transaksi/Jurnal. Itu memperbaiki satu angka dengan mengorbankan penyajian yang benar — pertukaran yang keliru.

**Perbaikan yang diterapkan (seragam di seluruh sistem):**
1. `trialBalanceRows()` — Neraca Pembuka bertanggal pada atau sebelum awal periode → **kolom Saldo Awal**. Hanya bila tanggalnya jatuh setelah awal periode (kasus tak lazim) ia diperlakukan sebagai mutasi.
2. `srBukuBesarData()` (Buku Besar & Buku Kas/Bank di Sentral Laporan) — aturan yang sama, sehingga sejalan dengan Buku Besar modul Akuntansi.
3. *Transaksi/Jurnal* tetap menampilkan voucher **OB** sebagai jurnal pembuka (sesuai desain yang diminta), tetapi kaki laporan kini menjelaskan pemisahannya secara terbuka: total debet Rp 24.195.755.673,67 termasuk jurnal pembuka Rp 19.335.244.276,67; **mutasi transaksi periode di luar jurnal pembuka Rp 4.860.511.397,00 — persis sama dengan kolom Mutasi pada Neraca Percobaan.**

**Hasil verifikasi:**
- Buku Besar dan Neraca Percobaan cocok pada **seluruh 30 akun**, di ketiga kolom (Saldo Awal, Mutasi, Saldo Akhir) — 0 selisih.
- Neraca Percobaan seimbang pada ketiga pasang kolom: Saldo Awal 19.335.244.276,67; Mutasi 4.860.511.397,00; Saldo Akhir 23.971.155.673,67.
- Konsistensi antar periode: saldo akhir Januari (308.795.326,32) menjadi saldo awal Februari — benar.
- Total Aset Neraca Percobaan = Jumlah Aset Laporan Posisi Keuangan = 20.336.301.548,67.
- Kas akhir Arus Kas = Buku Kas/Bank = kas pada Posisi Keuangan = 6.351.405.673,67.
- Seluruh 10 laporan Sentral Laporan dan 5 menu Akuntansi berjalan normal; **20/20 export** (Excel & PDF) berhasil.


## Field Tahun mengikuti Periode Tahun Pembukuan (Setting Pengguna)

Sebelumnya daftar tahun pada setiap menu diambil dari **data yang kebetulan tersimpan** (`budgetYears()` membaca `S.data.budgets`, menu kas membaca tahun kalender dari tanggal transaksi), sehingga **tidak pernah mengikuti** setting "Bulan Awal Pembukuan". Label juga tidak seragam: sebagian menampilkan "2026", sebagian "2025-2026", dan ada belasan nilai `'2025-2026'` yang ditulis langsung di kode.

Kini ada **satu sumber otoritatif** yang mengikuti Setting Pengguna:
- `fiscalIsCalendar()` — apakah periode dimulai Januari.
- `fiscalLabel(y)` — bentuk label: **"2026"** bila Jan–Des, **"2025-2026"** bila bukan.
- `fiscalYearList()` — daftar tahun buku (dari data yang ada + tahun lalu/berjalan/berikutnya), selalu dibentuk ulang menurut setting.
- `fiscalStartYear(label)` / `fiscalNorm(label)` — membaca dan menormalkan label apa pun formatnya.
- `fiscalYearOf(date)` — label tahun buku sebuah tanggal.

**Perilaku sesuai permintaan:** bila Bulan Awal Pembukuan = **Januari**, seluruh field Tahun menampilkan **2025, 2026, 2027**. Bila = **April**, seluruhnya menampilkan **2024-2025, 2025-2026, 2026-2027**. Terverifikasi pada **seluruh menu ber-field Tahun**: Daftar Anggaran, Dashboard Anggaran, Anggaran Penerimaan, Anggaran Pengeluaran, Approval Anggaran, Penerimaan Tunai, Approval Penerimaan, Pengeluaran Tunai, Approval Pengeluaran, Approval Jurnal, Approval Jurnal Pengeluaran, Kas & Bank, Buku Besar, Neraca Percobaan, Laporan Keuangan, dan Sentral Laporan.

**Perbaikan lain yang menyertai:**
1. `fiscalYearOf()` dahulu mengembalikan **"2026-2026"** saat periode Januari — kini "2026".
2. Field Tahun di Sentral Laporan sebelumnya berupa **isian angka bebas**; kini menjadi **pilihan tahun buku**, sehingga tak bisa diisi tahun yang tidak sah.
3. Urutan bulan di Sentral Laporan mengikuti periode pembukuan (periode April–Maret dimulai dari April, bukan Januari).
4. Seluruh filter tahun pada menu transaksi dahulu membandingkan **tahun kalender mentah** (`date.slice(0,4)`); kini membandingkan **tahun buku**, sehingga periode April–Maret tersaring benar.
5. Semua nilai `'2025-2026'` yang ditulis langsung di kode (10 tempat) dihapus.
6. Tahun default tiap menu kini memakai `defaultBudgetYear()` — tahun buku terbaru yang **benar-benar memiliki data**, bukan tahun mendatang yang masih kosong.
7. **Data anggaran tersimpan tidak diubah** saat setting berganti; pencocokan memakai tahun awal (`fiscalStartYear`), sehingga aman bolak-balik setting.

**Hasil verifikasi:** label berubah benar pada kedua setting; Neraca Percobaan dan Posisi Keuangan tetap seimbang; kas Arus Kas tetap cocok dengan Buku Kas/Bank; **20/20 export** seluruh laporan berhasil; dan setelah setting diubah bolak-balik, data anggaran tetap utuh (`2025-2026`) dengan 7 baris yang sama.


## Laporan Keuangan (Akuntansi ISAK 35) — komparatif & judul kolom mengikuti filter

Sebelumnya hanya tab *Arus Kas* yang menyajikan perbandingan; tab **Posisi Keuangan**, **Penghasilan Komprehensif**, dan **Perubahan Aset Neto** masih satu kolom. Judul kolomnya pun memakai tahun kalender (`frYearLabel`), bukan label periode yang dipilih pada filter.

**Perbaikan:**
1. **Keempat tab kini komparatif** dengan periode sebelumnya, sampai tingkat akun — bukan hanya baris total.
2. **Judul kolom mengikuti persis pilihan pada filter periode** lewat `frColLabel()`:
   - mode **Tahun**, periode Jan–Des → **"Tahun 2026"** dan **"Tahun 2025"**
   - mode **Tahun**, periode Apr–Mar → **"Tahun 2026-2027"** dan **"Tahun 2025-2026"**
   - mode **Bulan** Januari → **"Januari 2026"** / **"Januari 2025"**, atau **"Januari 2026-2027"** / **"Januari 2025-2026"** sesuai label pada field Tahun.
3. **Periode pembanding diperbaiki**: untuk mode Bulan, pembandingnya kini **bulan yang sama pada tahun buku sebelumnya** (Januari 2025-2026 vs Januari 2024-2025), bukan bulan sebelumnya — sesuai lazimnya perbandingan tahun-ke-tahun.
4. **Export Excel & PDF** kini ikut menyertakan kolom pembanding dengan judul yang sama. Baris export dibaca langsung dari tabel yang tampil, sehingga isinya dijamin identik dengan yang dilihat pengguna.

**Hasil verifikasi:** keempat tab menampilkan dua kolom pada kedua setting periode (Jan–Des dan Apr–Mar) dan kedua mode (Tahun dan Bulan) dengan judul yang benar; nilai pembanding terisi dan konsisten (saldo akhir 2025 = saldo awal 2026 pada Perubahan Aset Neto); **8/8 export** berhasil tanpa teks terpotong; Neraca Percobaan dan Posisi Keuangan tetap seimbang; kas Arus Kas tetap cocok dengan Buku Kas/Bank; dan seluruh 10 laporan Sentral Laporan tetap berjalan normal.


## Sentral Laporan — empat laporan keuangan pokok disamakan dengan modul Akuntansi

Perlakuan yang sama diterapkan pada *Laporan Posisi Keuangan*, *Laporan Penghasilan Komprehensif*, *Laporan Perubahan Aset Neto*, dan *Laporan Arus Kas* di Sentral Laporan:

1. **Keempatnya selalu komparatif.** *Laporan Posisi Keuangan* sebelumnya hanya menampilkan pembanding bila centang "Komparasi" diaktifkan — kini ikut wajib komparatif seperti tiga laporan lainnya (`SR_ALWAYS_CMP`). Centang "Komparasi" pada keempat laporan ini ditampilkan aktif dan dinonaktifkan, dengan keterangan "(selalu aktif)", agar tidak menyesatkan.
2. **Judul kolom mengikuti persis pilihan filter periode** lewat `srColLabel()` — menggantikan judul lama "Saldo" dan "Th. 2025":
   - mode **Tahunan** → **"Tahun 2026"** / **"Tahun 2025"**, atau **"Tahun 2026-2027"** / **"Tahun 2025-2026"**
   - mode **Bulanan** → **"Januari 2026"** / **"Januari 2025"**, atau **"Januari 2026-2027"** / **"Januari 2025-2026"**
   - mode **Tanggal** → **"Periode Ini"** / **"Periode Lalu"**
3. **Periode pembanding diselaraskan** dengan modul Akuntansi: mode Bulanan kini dibandingkan dengan **bulan yang sama pada tahun buku sebelumnya** (bukan bulan sebelumnya), dan mode Tanggal dengan **rentang yang sama satu tahun sebelumnya**.
4. **Export Excel & PDF** membawa judul kolom yang sama (baris header: `Kode | Akun/Kategori | Tahun 2026 | Tahun 2025`).

**Hasil verifikasi:** judul kolom benar pada 16 kombinasi (4 laporan × 2 setting periode × 2 mode); nilai pembanding terisi dan konsisten (Jumlah Aset Neto 2025 = 15.648.015.151,67 menjadi saldo awal 2026); **20/20 export** seluruh Sentral Laporan berhasil tanpa teks terpotong; Neraca Percobaan dan Posisi Keuangan tetap seimbang; kas Arus Kas tetap cocok dengan Buku Kas/Bank; dan keempat tab Laporan Keuangan di modul Akuntansi tetap normal.


## Kop identitas pada seluruh berkas export (PDF & Excel)

### Temuan

1. **Nama organisasi pada kop PDF ditulis langsung di kode**: `pdfHeader()` selalu mencetak `'Ecclivion — GKI Kemang Pratama'`, sehingga seluruh 71 export PDF menampilkan nama itu apa pun isi field **Nama** di Setting Pengguna.
2. **Logo PDF membaca `window.ECCLIVION_LOGO`**, bukan `SET().logo`. Logo yang diunggah pengguna baru terpakai setelah pengaturan disimpan ulang.
3. **Export Excel sama sekali tidak memiliki kop identitas** — 58 pemanggilan `XLSX.writeFile()` langsung menulis data mentah tanpa nama organisasi.

### Perbaikan

- **PDF** — `pdfHeader()` kini memakai `orgName()` (dari field Nama) dan `orgLogo()` (mengutamakan field Logo di Setting Pengguna, mundur ke logo bawaan bila kosong). Ukuran huruf nama menyesuaikan panjangnya agar tidak bertabrakan dengan subjudul di kanan, dan tata letak menyesuaikan bila logo tidak ada. Satu perubahan ini memperbaiki **seluruh export PDF** sekaligus.
- **Excel** — dipasang pembungkus `XLSX.writeFile` (via `installXlsxKop()`, dipanggil dari `libsReady('xlsx')`) yang menyisipkan blok identitas ke **setiap lembar kerja** tepat sebelum berkas ditulis: nama organisasi, alamat, kontak, serta keterangan dicetak kapan dan oleh siapa. Karena dipasang di satu titik, tidak ada export yang terlewat. Laporan yang sudah memiliki kop sendiri (Sentral Laporan) dideteksi dan **tidak digandakan**.
- Nama organisasi yang masih ditulis langsung di tempat lain (footer sidebar, kartu anggota PDF, nilai bawaan field Gereja pada form anggota) diganti dengan `orgName()`.

### Keterbatasan yang perlu diketahui

Pustaka Excel yang dipaketkan (**SheetJS Community Edition**) **tidak mendukung penyisipan gambar** ke dalam berkas `.xlsx`. Karena itu **logo tidak dapat ditanam pada berkas Excel**; yang disertakan adalah blok identitas organisasi lengkap. Logo tetap tampil pada **seluruh export PDF**. Bila logo pada Excel benar-benar diperlukan, pustaka perlu diganti (mis. ExcelJS) — perubahan yang cukup besar dan sebaiknya dipertimbangkan tersendiri.

### Verifikasi

Diuji pada **27 menu**: 24 berkas Excel dan 24 berkas PDF berhasil dibuat — **seluruhnya** memuat kop identitas, **tanpa satu pun kop ganda**, dan **seluruh PDF memuat logo**. Export Buku Besar memang menolak berjalan sebelum akun dipilih ("Pilih akun terlebih dahulu") — perilaku yang benar, dan setelah akun dipilih kop-nya normal. Diuji pula dengan mengganti Nama menjadi "GKI JEMAAT PERCOBAAN" dan mengunggah logo berbeda: kedua berkas langsung mengikuti identitas baru, dan nama lama tidak lagi muncul.


## ExcelJS untuk lima laporan keuangan pokok — logo tampil di berkas Excel

SheetJS Community Edition tidak dapat menanam gambar ke dalam `.xlsx`. Karena itu **ExcelJS 4.4.0** ditambahkan (`public/vendor/exceljs.min.js`, ±948 KB, diambil dari registry npm) dan dipakai khusus untuk export Excel pada:
- **Sentral Laporan**: Laporan Posisi Keuangan, Laporan Penghasilan Komprehensif, Laporan Perubahan Aset Neto, Laporan Arus Kas (`SR_EXCELJS`);
- **Akuntansi (ISAK 35)**: keempat tab Laporan Keuangan.

Menu lain tetap memakai SheetJS yang sudah teruji, lengkap dengan kop identitas teks — pendekatan bertahap ini menjaga agar 50+ export lainnya tidak ikut berisiko.

### Isi berkas Excel yang dihasilkan

- **Logo** dari field Logo di Setting Pengguna, ditanam sebagai gambar di pojok kiri atas. Tinggi dipatok 64 px dan **lebar dihitung dari dimensi asli** (lewat `logoDimensi()`) sehingga **rasio gambar terjaga** — terverifikasi: logo 360×345 → 67×64; logo 200×100 → 128×64. Bila logo tidak ada, tata letak menyesuaikan tanpa kolom kosong.
- **Identitas** di samping logo: nama organisasi, alamat, dan kontak — semuanya dari Setting Pengguna.
- **Judul laporan & periode** di tengah, **header tabel** berlatar navy dengan huruf putih, **panel beku** di baris header, filter otomatis, lebar kolom yang sesuai, serta perataan kanan untuk kolom angka.
- **Lembar "Info"** berisi organisasi, nama laporan, periode, pasangan kolom komparatif, skala nominal, standar (ISAK 35), waktu cetak, dan pencetak.

Berkas diunduh lewat `Blob` + `URL.createObjectURL` karena ExcelJS menghasilkan buffer, bukan menulis berkas langsung seperti SheetJS.

### Verifikasi

- **8 berkas ExcelJS** (4 Sentral Laporan + 4 tab Akuntansi): seluruhnya memuat `xl/media/image1.png` — logo benar-benar tertanam, PNG valid, terhubung ke lembar kerja lewat relasi drawing.
- **Export lain tidak terganggu**: 10/10 Excel dan 10/10 PDF di Sentral Laporan, 4/4 Excel dan 4/4 PDF di Laporan Keuangan — total **14/14 Excel dan 14/14 PDF** berhasil, **0 PDF** dengan teks terpotong.
- Menu yang masih memakai SheetJS (Transaksi/Jurnal, Buku Besar, Neraca Percobaan, Anggaran, Aset, Buku Kas/Bank) tetap memuat kop identitas teks.
- Mengganti Nama dan Logo di Setting Pengguna langsung tercermin pada berkas berikutnya (diuji dengan "GKI JEMAAT UJI" dan logo berbeda).
- Neraca Percobaan dan Posisi Keuangan tetap seimbang; kas Arus Kas tetap cocok dengan Buku Kas/Bank.

Ukuran berkas pratinjau bertambah dari ±3,5 MB menjadi ±4,4 MB karena pustaka ExcelJS ikut disematkan.


## Judul PDF disamakan dengan berkas Excel + kolom angka rata kanan

### Judul/kop PDF

Kelima laporan keuangan pokok (empat di Sentral Laporan dan empat tab Laporan Keuangan pada modul Akuntansi) sebelumnya memakai `pdfHeader()` — spanduk navy dengan judul di kiri dan subjudul di kanan. Kini memakai **`pdfKopLaporan()`** yang meniru tata letak berkas Excel:

- **Logo** di kiri atas (rasio gambar dijaga lewat `doc.getImageProperties()`);
- **Nama organisasi** navy tebal, dengan ukuran huruf menyesuaikan panjang nama;
- **Alamat** dan **kontak** di bawahnya (maksimal dua baris alamat agar rapi);
- garis pemisah, lalu **judul laporan** dan **periode** **rata tengah**.

Seluruhnya bersumber dari Setting Pengguna. Menu lain tetap memakai `pdfHeader()` yang sudah ada.

### Kolom angka rata kanan — bug yang ditemukan

Export PDF Sentral Laporan menentukan kolom angka dari **nama kolom** (`/debet|debit|kredit|saldo|periode lalu|mutasi/`). Setelah judul kolom diubah menjadi **"Tahun 2026"** dan **"Januari 2025-2026"**, tidak ada yang cocok dengan pola itu — akibatnya **kolom angka pada keempat laporan keuangan tidak lagi rata kanan**.

Perbaikan: kolom angka kini dideteksi dari **isi selnya** (pola `1.234.567,89` atau `(1.234.567,89)`) — sebuah kolom dianggap kolom angka bila ≥60% nilainya berbentuk angka. Pencocokan nama tetap dipertahankan sebagai jalur cepat. Perataan kanan juga diterapkan pada **baris header**, bukan hanya isi.

### Lebar kolom Excel

Pada contoh berkas terlihat judul kolom terpotong menjadi "Tahun 2025-20". Lebar kolom angka dinaikkan dari 22 menjadi **26** sehingga "Tahun 2025-2026" tampil utuh.

### Verifikasi

Diuji pada periode April–Maret (sesuai contoh) dan Januari–Desember. Untuk kedelapan berkas laporan keuangan: **logo tertanam di Excel**, **judul rata tengah di PDF**, dan **kolom angka rata kanan** — ketiganya terpenuhi seluruhnya. Total **14/14 export Excel dan 14/14 PDF** berhasil, **0 PDF** dengan teks terpotong, serta Neraca Percobaan, Posisi Keuangan, dan kecocokan kas tetap terjaga.
