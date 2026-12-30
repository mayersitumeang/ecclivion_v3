/* Ecclivion — 16b-mode-offline.js
   MODE OFFLINE (BACA SAJA) — OTOMATIS
   1. Saat online, salinan data disimpan BERKALA di browser (IndexedDB), terenkripsi
      AES-256-GCM dengan kunci turunan PBKDF2 dari PASSWORD LOGIN pengguna
      (memakai fungsi enkripsi yang sama dengan menu Backup & Restore).
   2. Bila server/database tidak dapat dihubungi saat login, pengguna cukup login
      seperti biasa: password membuka salinan terakhir di perangkat ini.
   3. Bila server mati di tengah sesi, aplikasi otomatis beralih ke baca saja.
   Selama mode offline hasPerm() hanya mengizinkan izin view_* dan semua permintaan
   simpan ke server ditolak (00-inti.js).
   Bergantung pada 13-pengaturan.js (BR_*, b64enc, b64dec, brSha256) dan
   harus dimuat sebelum 17-auth-init.js. */
"use strict";

const OFF_DB = 'ecclivion-offline';
const OFF_SIMPAN_MENIT = 15;          // salinan diperbarui tiap 15 menit selama online
const OFF_CEK_DETIK = 30;             // pemeriksaan server tiap 30 detik
const OFF_SKIP = ['backups', 'restore_history'];
let offKunci = null, offUserId = null, offTimerSimpan = null, offTimerCek = null, offGagalCek = 0;

/* ---------- IndexedDB ---------- */
function offDb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(OFF_DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('snaps'); r.result.createObjectStore('alias'); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function offGet(store, key) {
  const db = await offDb();
  return new Promise((res, rej) => {
    const q = db.transaction(store).objectStore(store).get(key);
    q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
  });
}
async function offPut(entries) {   // [[store, key, value], ...] dalam satu transaksi
  const db = await offDb();
  return new Promise((res, rej) => {
    const tx = db.transaction(['snaps', 'alias'], 'readwrite');
    entries.forEach(([s, k, v]) => tx.objectStore(s).put(v, k));
    tx.oncomplete = res; tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error);
  });
}

/* Kunci dari password (sama seperti brKey, tetapi dapat disimpan sementara di tab ini) */
async function offTurunkanKunci(password, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: BR_KDF_IT, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
}

async function cekServerSiap() {
  try {
    const r = await fetch('/api/health', { cache: 'no-store', signal: AbortSignal.timeout(6000) });
    return r.ok;
  } catch (_) { return false; }
}

const fmtWaktuOffline = v => {
  const d = new Date(v);
  return isNaN(d) ? '—' : d.toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

/* ---------- 1. Simpan berkala saat online ---------- */
/* Dipanggil sesudah login online berhasil: siapkan kunci dari password yang baru diketik */
async function siapkanKunciOffline(user, password) {
  try {
    const id = String(user.id);
    const lama = await offGet('snaps', id).catch(() => null);
    const salt = lama && lama.salt ? b64dec(lama.salt) : crypto.getRandomValues(new Uint8Array(16));
    offKunci = await offTurunkanKunci(password, salt);
    offUserId = id;
    /* Disimpan di sessionStorage (hilang saat tab ditutup) agar muat ulang halaman tetap menyimpan */
    sessionStorage.setItem('ecclivion_offkey', JSON.stringify({ id, salt: b64enc(salt),
      k: b64enc(await crypto.subtle.exportKey('raw', offKunci)) }));
  } catch (err) { console.warn('[offline] kunci tidak dapat disiapkan:', err); }
}

async function pulihkanKunciSesi() {
  if (offKunci) return true;
  try {
    const s = JSON.parse(sessionStorage.getItem('ecclivion_offkey') || 'null');
    if (!s || !S.auth || String(S.auth.id) !== s.id) return false;
    offKunci = await crypto.subtle.importKey('raw', b64dec(s.k), 'AES-GCM', true, ['encrypt', 'decrypt']);
    offUserId = s.id;
    return true;
  } catch (_) { return false; }
}

async function simpanSalinanOffline(data) {
  if (!offKunci || !offUserId || !S.auth || S.offline || S.demo) return;
  try {
    const salinan = {};
    Object.keys(data).filter(k => !OFF_SKIP.includes(k)).forEach(k => { salinan[k] = data[k]; });
    const payload = JSON.stringify(salinan);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, offKunci, new TextEncoder().encode(payload));
    const sesi = JSON.parse(sessionStorage.getItem('ecclivion_offkey') || '{}');
    const rec = { user: S.auth, saved_at: new Date().toISOString(), schema_version: BR_SCHEMA,
      salt: sesi.salt, iv: b64enc(iv), ciphertext: b64enc(ct), checksum: await brSha256(payload) };
    const alias = [S.auth.email, S.auth.username].filter(Boolean).map(a => ['alias', String(a).trim().toLowerCase(), offUserId]);
    await offPut([['snaps', offUserId, rec], ...alias]);
  } catch (err) { console.warn('[offline] salinan gagal disimpan:', err); }
}

/* Dipanggil setiap kali aplikasi masuk secara online */
async function mulaiPerlindunganOffline() {
  hentikanPerlindunganOffline();
  if (S.demo || S.offline) return;
  if (await pulihkanKunciSesi()) {
    simpanSalinanOffline(S.data);
    offTimerSimpan = setInterval(async () => {
      if (S.offline) return;
      try {   /* ambil data terbaru, termasuk perubahan pengguna lain */
        const r = await fetch('/api/bootstrap', { headers: authHeaders(), cache: 'no-store' });
        if (r.ok) simpanSalinanOffline(await r.json());
      } catch (_) { }
    }, OFF_SIMPAN_MENIT * 60 * 1000);
  }
  offGagalCek = 0;
  offTimerCek = setInterval(pantauServer, OFF_CEK_DETIK * 1000);
}
function hentikanPerlindunganOffline() {
  clearInterval(offTimerSimpan); clearInterval(offTimerCek);
  offTimerSimpan = offTimerCek = null;
}
function lupakanKunciOffline() {
  hentikanPerlindunganOffline();
  offKunci = null; offUserId = null;
  sessionStorage.removeItem('ecclivion_offkey');
}

/* ---------- 3. Server mati di tengah sesi → baca saja otomatis ---------- */
async function pantauServer() {
  if (!S.auth) return;
  const ok = await cekServerSiap();
  if (!S.offline) {
    offGagalCek = ok ? 0 : offGagalCek + 1;
    if (offGagalCek >= 2) {            // dua kali berturut-turut, hindari salah deteksi sesaat
      S.offline = { sumber: 'sesi', saved_at: new Date().toISOString() };
      buildShell(); route();
      Swal.fire({ icon: 'warning', title: 'Koneksi ke server terputus',
        html: 'Aplikasi beralih ke <b>Mode Offline (baca saja)</b>. Data yang sudah tampil tetap dapat dilihat '
          + 'dan di-export, tetapi perubahan tidak dapat disimpan sampai server kembali terhubung.' });
    }
  } else if (S.offline.sumber === 'sesi' && ok && !S.offline.pulih) {
    S.offline.pulih = true;
    const r = await Swal.fire({ icon: 'success', title: 'Server kembali terhubung',
      text: 'Muat ulang halaman untuk kembali bekerja secara normal.', confirmButtonText: 'Muat ulang sekarang',
      showCancelButton: true, cancelButtonText: 'Nanti' });
    if (r.isConfirmed) location.reload();
  }
}

/* ---------- 2. Login saat server mati → pakai salinan terakhir ---------- */
async function loginOffline(identitas, password) {
  const alias = String(identitas || '').trim().toLowerCase();
  const id = await offGet('alias', alias).catch(() => null);
  const rec = id ? await offGet('snaps', id).catch(() => null) : null;
  if (!rec) throw new Error('Belum ada data offline untuk akun ini di perangkat ini. Data offline tersimpan otomatis setelah Anda pernah login secara online di perangkat dan browser ini.');
  let plain;
  try {
    const key = await offTurunkanKunci(password, b64dec(rec.salt));
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64dec(rec.iv) }, key, b64dec(rec.ciphertext));
    plain = new TextDecoder().decode(pt);
  } catch (_) {
    throw new Error('Email/username atau password salah.');
  }
  if (await brSha256(plain) !== rec.checksum) throw new Error('Data offline di perangkat ini rusak dan tidak dapat dipakai.');
  const data = JSON.parse(plain);
  data.backups = []; data.restore_history = [];
  clearAuthToken();
  S.offline = { sumber: 'perangkat', saved_at: rec.saved_at };
  S.auth = rec.user;
  await prepareAppData(data);
  enterApp();
  Swal.fire({ icon: 'info', title: 'Mode Offline (baca saja)',
    html: `Server tidak dapat dihubungi, sehingga Anda masuk memakai <b>data terakhir yang tersimpan di perangkat ini</b>, `
      + `yaitu data per <b>${esc(fmtWaktuOffline(rec.saved_at))}</b>.<br><br>`
      + `Data dapat dilihat dan di-export, tetapi tidak dapat diubah. Transaksi sesudah waktu tersebut belum tampil.` });
}

/* Spanduk yang selalu terlihat selama mode offline */
function offlineBanner() {
  if (!S.offline) return '';
  const ket = S.offline.sumber === 'sesi'
    ? 'Koneksi ke server terputus. Data yang tampil adalah data sesi ini.'
    : `Data per ${esc(fmtWaktuOffline(S.offline.saved_at))} (salinan terakhir di perangkat ini).`;
  return `<div class="offline-banner" role="status">
    <b>Mode Offline · Baca Saja</b><span>${ket} Perubahan tidak dapat disimpan.</span>
    <button type="button" class="ob-exit" onclick="logout()">Keluar</button>
  </div>`;
}

/* Kerangka aplikasi disimpan di cache browser agar halaman tetap terbuka saat server mati.
   Service worker hanya berjalan di HTTPS atau localhost. */
if ('serviceWorker' in navigator && (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname))) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(err => console.warn('[offline] service worker:', err)));
}
