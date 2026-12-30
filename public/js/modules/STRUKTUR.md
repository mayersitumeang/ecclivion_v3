# Struktur Modul Ecclivion

Sejak versi ini, `app.js` dan `styles.css` tidak lagi berupa satu berkas raksasa. Isinya sama persis, hanya dipecah supaya lebih mudah dicari dan diubah.

## Aturan yang wajib dijaga

**Urutan pemuatan tidak boleh diubah.** Modul terdahulu menyediakan fungsi dan konstanta untuk modul berikutnya, dan `17-auth-init.js` harus selalu paling akhir karena berisi `init()` yang menjalankan aplikasi.

Urutannya diatur di `public/index.html`. Kalau menambah modul baru, sisipkan tagnya di posisi yang tepat.

**Ini bukan ES Module.** Tidak ada `import`/`export`. Semua modul dimuat sebagai skrip biasa dan berbagi satu ruang lingkup global, persis seperti sebelumnya. Karena itu tidak ada proses build: ubah berkas, tekan refresh, selesai.

## Modul JavaScript (`public/js/modules/`)

| Berkas | Baris | Isi |
|---|---:|---|
| `00-inti.js` | 459 | Konstanta, ikon, state `S`, `PAGES` (daftar menu), kerangka tampilan |
| `01-dashboard.js` | 276 | Dashboard |
| `02-anggota.js` | 149 | Database Anggota |
| `03-export.js` | 1.469 | Kop berkas, ExcelJS, jembatan Excel, penangkap isi modal, export PDF |
| `04-keluarga.js` | 320 | Keluarga & Pelayanan |
| `05-aset-tetap.js` | 741 | Aset Tetap, depresiasi, jurnal depresiasi |
| `06-kontak.js` | 208 | Customer, Vendor, Donor |
| `07-organisasi.js` | 1.642 | Kegiatan, Sinode, Klasis, Gereja, Pendeta |
| `08-anggaran.js` | 1.665 | Daftar anggaran, anggaran penerimaan & pengeluaran, approval |
| `09a-penerimaan-tunai.js` | 544 | Penerimaan Tunai: listing, form, detail, approval, export |
| `09b-penerimaan-penagihan.js` | 819 | Invoice penagihan: listing, form, detail, cetak invoice |
| `09c-approval-penerimaan.js` | 256 | Antrean Approval Penerimaan (tunai & penagihan) |
| `09d-jurnal-penerimaan-alur.js` | 382 | Buat draft jurnal penerimaan, ajukan, setujui |
| `09e-jurnal-penerimaan.js` | 238 | Menu Jurnal Penerimaan (buku) |
| `09f-jurnal-piutang-alur.js` | 148 | Buat draft jurnal piutang dari invoice |
| `09g-penerimaan-uang.js` | 333 | Pelunasan invoice (Penerimaan Uang) |
| `09h-jurnal-piutang.js` | 231 | Menu Jurnal Piutang (buku) |
| `09i-approval-jurnal.js` | 401 | Approval Jurnal Penerimaan |
| `10a-uang-muka.js` | 835 | Pengeluaran Uang Muka: listing, form, detail, jurnalnya |
| `10b-approval-uang-muka.js` | 329 | Approval Uang Muka |
| `10c-pertanggungjawaban.js` | 612 | Pertanggungjawaban Uang Muka dan jurnalnya |
| `10d-pengeluaran-tunai.js` | 593 | Pengeluaran Tunai: listing, form, detail, approval |
| `10e-pengeluaran-penagihan.js` | 1.143 | Invoice penagihan, jurnal utang, pembayaran, jurnal pembayaran |
| `10f-approval-pengeluaran.js` | 345 | Antrean Approval Pengeluaran |
| `10g-jurnal-pengeluaran.js` | 520 | Menu Jurnal Pengeluaran |
| `10h-jurnal-utang.js` | 239 | Menu Jurnal Utang |
| `10i-approval-jurnal-pengeluaran.js` | 393 | Approval Jurnal Pengeluaran |
| `11-kas-bank.js` | 430 | Kas & Bank |
| `12-akuntansi.js` | 1.927 | Neraca pembuka, jurnal umum, buku besar, neraca percobaan, laporan, tutup buku |
| `13-pengaturan.js` | 1.702 | Setting pengguna, user, role, permission, audit log, backup |
| `14-sentral-laporan.js` | 1.229 | Sentral Laporan |
| `15-master-data.js` | 1.580 | Master data & Chart of Accounts |
| `16-pemeriksaan.js` | 456 | Pemeriksaan Sistem |
| `17-auth-init.js` | 174 | Login, konfirmasi akses, dan `init()` — **selalu terakhir** |

## Modul CSS (`public/css/modules/`)

`00-dasar` · `01-navigasi` · `02-konten` · `03-tabel` · `04-modal-form` · `05-anggota` · `06-anggaran` · `07-akuntansi` · `08-pengaturan` · `09-laporan` · `10-login` · `11-invoice` · `12-pemeriksaan`

## Cara mencari kode

Sebelumnya harus menyisir 22.778 baris. Sekarang cukup lihat menunya:

- Ada masalah di Pengeluaran Dengan Penagihan → `10-pengeluaran.js`
- Export PDF/Excel salah → `03-export.js`
- Menu tidak muncul di sidebar → `00-inti.js`
- Laporan keuangan tidak balance → `12-akuntansi.js`

## Kalau menambah menu baru

1. Buat berkas modul di `public/js/modules/`, beri nomor sesuai posisinya
2. Daftarkan tagnya di `index.html` **sebelum** `17-auth-init.js`
3. Tambahkan entri di `PAGES` (ada di `00-inti.js`)
4. Tambahkan tombol navigasinya, juga di `00-inti.js`

## Catatan penting

Berkas `10-pengeluaran.js` masih 5.004 baris dan `09-penerimaan.js` 3.347 baris. Keduanya masih layak dipecah lagi nanti, misalnya memisahkan uang muka dari pengeluaran tunai. Pemecahan lanjutan bisa dilakukan kapan saja dengan cara yang sama, tanpa mengubah perilaku aplikasi.

Pemecahan berkas membuat kode lebih mudah ditemukan, tetapi tidak dengan sendirinya mencegah kesalahan seperti tombol atau field ganda. Yang mencegahnya adalah membuat fungsi bersama untuk hal-hal yang berulang, seperti yang sudah dilakukan pada export modal.


## Catatan pemecahan lanjutan

`09-penerimaan.js` dan `10-pengeluaran.js` dipecah lagi menjadi sembilan submodul masing-masing.
Pemecahan dilakukan tepat pada batas bagian yang sudah ada, tanpa memindahkan satu baris pun,
sehingga hasil gabungannya identik byte-per-byte dengan berkas sebelumnya.

Penamaannya memakai huruf (`09a`, `09b`, ...) supaya urutan pemuatan tetap terbaca jelas
dan mudah menyisipkan submodul baru di tengah bila diperlukan.
