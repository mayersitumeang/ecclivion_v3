/* Ecclivion — 17-auth-init.js
   Placeholder, autentikasi, dan init
   Bagian dari app.js yang dipecah per modul. Urutan pemuatan
   ditentukan di index.html dan tidak boleh diubah. */
"use strict";
/* ============================================================
   PLACEHOLDER & PENGATURAN
   ============================================================ */
function renderSoon(title, desc) {
  $('#content').innerHTML = `
    <div class="placeholder">
      <div class="ph-ic">${IC.cash}</div>
      <h2>${esc(title)} — modul tahap berikutnya</h2>
      <p>${esc(desc)}</p>
    </div>`;
}

/* ============================================================
   AUTENTIKASI & MANAJEMEN SESI (Session Timeout)
   ============================================================ */
let sessionTimer = null;
let lastActivityTime = Date.now();
let activityListenersBound = false;

function getSessionTimeoutMs() {
  const mins = (S.data && S.data.settings && +S.data.settings.session_timeout) || 30;
  return Math.max(1, mins) * 60 * 1000;
}

function resetSessionTimer() {
  if (!S.auth) {
    stopSessionTimer();
    return;
  }
  lastActivityTime = Date.now();
  if (sessionTimer) clearTimeout(sessionTimer);
  const timeoutMs = getSessionTimeoutMs();
  sessionTimer = setTimeout(() => {
    onSessionExpired();
  }, timeoutMs);
}

function onSessionExpired() {
  if (!S.auth) return;
  stopSessionTimer();
  logout();
  const mins = (S.data && S.data.settings && S.data.settings.session_timeout) || 30;
  Swal.fire(`Sesi Anda telah berakhir karena tidak ada aktivitas selama ${mins} menit. Silakan login kembali.`);
}

function handleUserActivity() {
  if (!S.auth) return;
  const now = Date.now();
  if (now - lastActivityTime > 1000) {
    resetSessionTimer();
  }
}

function startSessionTimer() {
  stopSessionTimer();
  if (!S.auth) return;
  if (!activityListenersBound) {
    ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'].forEach(evt => {
      window.addEventListener(evt, handleUserActivity, { passive: true });
    });
    activityListenersBound = true;
  }
  resetSessionTimer();
}

function stopSessionTimer() {
  if (sessionTimer) {
    clearTimeout(sessionTimer);
    sessionTimer = null;
  }
}

const authName = () => (S.auth && (S.auth.full_name || S.auth.username)) || 'Admin Gereja';
const authRole = () => (S.auth && (S.auth.role || 'Pengguna')) || 'Sekretariat';
const authInitials = () => authName().trim().split(/\s+/).map(w => w[0] || '').slice(0, 2).join('').toUpperCase() || 'AD';
const authEmail = () => (S.auth && (S.auth.email || '')) || '';

function enterApp() {
  startSessionTimer();
  buildShell();
  if (!window.__ecclivionRouted) { window.addEventListener('hashchange', route); window.__ecclivionRouted = true; }
  if (!location.hash || location.hash === '#/login' || location.hash === '#') location.hash = '#/dashboard';
  route();
}

function openLogoutConfirm() {
  const box = modal(`
    <div class="modal ak-modal" role="dialog" aria-modal="true" aria-label="Konfirmasi keluar" style="max-width:430px">
      <button class="modal-x" aria-label="Tutup">✕</button>
      <div class="ak-body">
        <div class="ak-icon" aria-hidden="true" style="border-color:#F0C9C9;color:#C0392B">&#8631;</div>
        <h2>Keluar dari Ecclivion</h2>
        <p>Anda akan keluar dari sesi ini${authName() ? ` sebagai <b>${esc(authName())}</b>` : ''}. Lanjutkan?</p>
        <div class="ak-actions">
          <button class="btn ak-yes" id="loYes" style="background:#C0392B">Ya, Keluar</button>
          <button class="btn ak-no" id="loNo">Batal</button>
        </div>
      </div>
    </div>`);
  box.el.querySelector('#loNo').addEventListener('click', box.close);
  box.el.querySelector('#loYes').addEventListener('click', () => { box.close(); logout(); });
}
async function logout() {
  stopSessionTimer();
  const name = authName();
  try {
    await fetch('/api/auth/logout', { method: 'POST', headers: authHeaders() });
  } catch (_) { }
  clearAuthToken();
  lupakanKunciOffline();
  S.auth = null;
  S.offline = null;
  S.data = null;
  S.members = null;
  // tutup sisa modal/overlay yang mungkin masih terbuka
  document.querySelectorAll('.modal-back').forEach(m => m.remove());
  location.hash = '';
  renderLogin();
  toast(`Anda telah keluar${name ? ` — sampai jumpa, ${name}` : ''}`);
}

/* Mempersiapkan data aplikasi setelah login terverifikasi */
async function prepareAppData(data) {
  S.data = data || await loadData();   /* data diberikan langsung oleh Mode Offline */
  initCollectionSync();   /* persistenkan draft jurnal alur (receipt/receivable journals) */
  pasangViewerGlobal();   /* klik foto / dokumen PDF untuk melihat besar */
  /* Padankan data lama: tipe "Biaya" -> "Beban", kategori lama -> kategori akuntansi baku */
  (S.data.accounts || []).forEach(a => {
    if (a.type === 'Biaya') a.type = 'Beban';
    const c = coaCategoryNorm(a.category);
    if (c !== a.category) a.category = c;
  });
  /* Baris jurnal utang wajib memakai akun Chart of Accounts.
     Data lama yang terlanjur memakai kode anggaran dikosongkan agar dipilih ulang. */
  (S.data.ap_invoices || []).forEach(r => {
    if (r.journal_lines && r.journal_lines.some(l => !coaByCode(l.code))) r.journal_lines = null;
  });
  S.members = (S.data.members || []).map(enrich);
}

/* ---------- Google reCAPTCHA v2 di halaman login ---------- */
const loginCaptcha = { required: false, widgetId: null };
let recaptchaScript = null;

function loadRecaptchaScript() {
  if (!recaptchaScript) {
    recaptchaScript = new Promise((resolve, reject) => {
      window.__recaptchaReady = resolve;
      const s = document.createElement('script');
      s.src = 'https://www.google.com/recaptcha/api.js?onload=__recaptchaReady&render=explicit&hl=id';
      s.async = true;
      s.onerror = () => { s.remove(); recaptchaScript = null; reject(new Error('Skrip reCAPTCHA gagal dimuat')); };
      document.head.appendChild(s);
    });
  }
  return recaptchaScript;
}

async function mountLoginCaptcha() {
  loginCaptcha.required = false;
  loginCaptcha.widgetId = null;
  const box = document.getElementById('lgCaptcha');
  if (!box || S.demo) return;
  try {
    const res = await fetch('/api/auth/captcha-config');
    if (!res.ok) throw new Error(`captcha-config HTTP ${res.status}`);
    const cfg = await res.json();
    if (!cfg.enabled || !box.isConnected) return;
    loginCaptcha.required = true;
    box.hidden = false;
    await loadRecaptchaScript();
    if (!box.isConnected) return;   // halaman login sudah berganti saat skrip dimuat
    box.textContent = '';
    loginCaptcha.widgetId = grecaptcha.render(box, {
      sitekey: cfg.siteKey,
      size: box.clientWidth < 304 ? 'compact' : 'normal'
    });
  } catch (err) {
    console.error(err);
    if (!box.isConnected) return;
    box.hidden = false;
    box.textContent = 'Captcha gagal dimuat. Periksa koneksi internet, lalu muat ulang halaman.';
  }
}

const captchaResponse = () => loginCaptcha.widgetId === null ? '' : grecaptcha.getResponse(loginCaptcha.widgetId);

/* Token hanya berlaku satu kali, jadi harus dicentang ulang setelah login gagal/dibatalkan */
function resetLoginCaptcha() {
  if (loginCaptcha.widgetId !== null && document.getElementById('lgCaptcha')) grecaptcha.reset(loginCaptcha.widgetId);
}

/* Verifikasi login ke server lewat endpoint POST /api/auth/login */
/* Server mati → buka salinan offline terakhir di perangkat ini dengan password yang sama */
async function masukOffline(email, password) {
  tampilkanPilihanOffline();
  try { await loginOffline(email, password); return true; }
  catch (err) { Swal.fire({ icon: 'error', title: 'Tidak dapat masuk', text: err.message }); return false; }
}

async function doLogin(email, password, rememberMe = false, captchaToken = '') {
  if (loginServerMati) return masukOffline(email, password);
  let res;
  try {
    res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim(), password, captchaToken })
    });
  } catch (_) {
    return masukOffline(email, password);   // server tidak dapat dihubungi sama sekali
  }
  if (res.status >= 500) return masukOffline(email, password);   // server hidup, database mati
  try {
    const result = await res.json().catch(() => ({}));
    if (!res.ok) {
      Swal.fire(result.error || 'Login gagal. Periksa kembali email dan kata sandi Anda.');
      return false;
    }

    const confirmResult = await Swal.fire({
      title: 'Konfirmasi Akses',
      text: 'Apakah anda punya hak akses ke aplikasi ini?',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Ya',
      cancelButtonText: 'Tidak',
      confirmButtonColor: '#1e88e5',
      cancelButtonColor: '#eaedf1',
      reverseButtons: false
    });

    if (!confirmResult.isConfirmed) {
      clearAuthToken();
      return false;
    }

    setAuthToken(result.token, rememberMe);
    if (rememberMe) {
      localStorage.setItem('ecclivion_remember_email', email.trim());
      localStorage.setItem('ecclivion_remember_me', 'true');
    } else {
      localStorage.removeItem('ecclivion_remember_email');
      localStorage.removeItem('ecclivion_remember_me');
    }
    S.auth = result.user;
    await siapkanKunciOffline(result.user, password);
    await prepareAppData();
    enterApp();
    mulaiPerlindunganOffline();
    toast(`Selamat datang, ${authName()}`);
    return true;
  } catch (err) {
    Swal.fire(err.message || 'Terjadi kesalahan saat memuat data.');
    return false;
  }
}

function renderLogin() {
  /* Selalu logo Ecclivion — tidak mengikuti logo organisasi di Setting Pengguna */
  const logoSrc = window.ECCLIVION_BRAND_LOGO || window.ECCLIVION_LOGO || 'assets/logo.png';
  document.body.innerHTML = `
    <div class="login-wrap">
      <div class="login-left">
        <div class="ll-deco" aria-hidden="true"><span></span><span></span></div>
        <div class="login-logo">
          <div class="ll-3d">
            <div class="ll-tilt"><img src="${logoSrc}" alt="Logo Ecclivion"
               onerror="this.style.display='none'; this.insertAdjacentHTML('afterend', logoCadangan(64));"></div>
            <div class="ll-shadow" aria-hidden="true"></div>
          </div>
          <div class="login-word"><span class="lw1">Eccl</span><span class="lw2">ivion</span></div>
          <div class="login-tag">Church Finance &amp; Management</div>
          <p class="login-lead">Tertib, transparan, dan akuntabel dalam mengelola keuangan gereja.</p>
        </div>
      </div>
      <div class="login-right">
        <form class="login-form" id="loginForm" autocomplete="on" novalidate>
          <h1 class="login-title">Selamat Datang</h1>
          <p class="login-intro">Silahkan login untuk mengakses sistem Church Finance dan Management</p>
          <div class="lf-field">
            <label for="lgEmail">Email atau Nama Pengguna</label>
            <div class="in-wrap"><svg class="in-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg><input id="lgEmail" name="email" type="text" placeholder="Masukkan email atau username" autocomplete="username" autofocus></div>
          </div>
          <div class="lf-field">
            <div class="lf-row"><label for="lgPass">Password</label><a href="#" class="forgot" id="lgForgot">Lupa Password?</a></div>
            <div class="pass-wrap in-wrap"><svg class="in-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>
              <input id="lgPass" name="password" type="password" placeholder="••••••••••" autocomplete="current-password">
              <button type="button" class="eye-btn" id="lgEye" aria-label="Tampilkan password">${eyeIcon(false)}</button>
            </div>
          </div>
          <label class="remember"><input type="checkbox" id="lgRemember"> <span>Ingat Saya</span></label>
          <div class="lg-captcha" id="lgCaptcha" hidden>Memuat captcha…</div>
          <button type="submit" class="login-btn" id="lgSubmit">Login</button>
          <div class="login-foot">Belum punya akun? <a href="#" id="lgContact">Hubungi Admin</a></div>
          <div class="login-offline" id="lgOffline" hidden>
            <b>Server sedang tidak dapat dihubungi</b>
            <span>Silakan login seperti biasa. Anda akan masuk dalam <b>Mode Offline (baca saja)</b> memakai data terakhir yang tersimpan di perangkat ini.</span>
          </div>
        </form>
      </div>
    </div>`;
  const emailEl = document.getElementById('lgEmail');
  const passEl = document.getElementById('lgPass');
  const rememberEl = document.getElementById('lgRemember');

  // Muat data "Ingat Saya" yang tersimpan jika ada
  const savedEmail = localStorage.getItem('ecclivion_remember_email');
  const isRemembered = localStorage.getItem('ecclivion_remember_me') === 'true';
  if (isRemembered && savedEmail) {
    emailEl.value = savedEmail;
    rememberEl.checked = true;
    setTimeout(() => passEl && passEl.focus(), 60);
  }

  mountLoginCaptcha();
  loginServerMati = false;
  if (!S.demo) cekServerSiap().then(ok => { if (!ok) tampilkanPilihanOffline(); });
  pasangEfek3DLogin();

  let shown = false;
  document.getElementById('lgEye').addEventListener('click', () => {
    shown = !shown; passEl.type = shown ? 'text' : 'password';
    document.getElementById('lgEye').innerHTML = eyeIcon(shown);
  });
  document.getElementById('lgForgot').addEventListener('click', e => { e.preventDefault(); Swal.fire('Silakan hubungi Admin untuk mengatur ulang password Anda.'); });
  document.getElementById('lgContact').addEventListener('click', e => { e.preventDefault(); Swal.fire('Hubungi Admin gereja Anda untuk membuat akun di User Management.'); });
  document.getElementById('loginForm').addEventListener('submit', async e => {
    e.preventDefault();
    const email = emailEl.value.trim(), pass = passEl.value;
    const rememberMe = rememberEl.checked;
    if (!email) { Swal.fire('Masukkan email atau username Anda.'); emailEl.focus(); return; }
    if (!pass) { Swal.fire('Masukkan password Anda.'); passEl.focus(); return; }
    const captchaToken = captchaResponse();
    if (loginCaptcha.required && !captchaToken && !loginServerMati) {
      Swal.fire(loginCaptcha.widgetId === null
        ? 'Captcha belum termuat. Periksa koneksi internet, lalu muat ulang halaman.'
        : 'Centang "Saya bukan robot" terlebih dahulu.');
      return;
    }

    const submitBtn = document.getElementById('lgSubmit');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Memproses...';
    try {
      const ok = await doLogin(email, pass, rememberMe, captchaToken);
      if (!ok) resetLoginCaptcha();
    } finally {
      if (document.getElementById('lgSubmit')) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Login';
      }
    }
  });
}
/* Efek 3D: logo miring mengikuti mouse, hiasan bergerak berlapis (paralaks).
   Dimatikan bila pengguna memilih "kurangi gerakan" di sistem operasinya. */
function pasangEfek3DLogin() {
  const panel = document.querySelector('.login-left');
  if (!panel || matchMedia('(prefers-reduced-motion: reduce)').matches || !matchMedia('(hover: hover)').matches) return;
  let raf = 0;
  const set = (x, y) => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      panel.style.setProperty('--rx', `${(-y * 16).toFixed(2)}deg`);
      panel.style.setProperty('--ry', `${(x * 20).toFixed(2)}deg`);
      panel.style.setProperty('--px', x.toFixed(3));
      panel.style.setProperty('--py', y.toFixed(3));
    });
  };
  panel.addEventListener('mousemove', e => {
    const r = panel.getBoundingClientRect();
    set((e.clientX - r.left) / r.width - .5, (e.clientY - r.top) / r.height - .5);
  });
  panel.addEventListener('mouseleave', () => set(0, 0));
}
/* Tampilkan pilihan Mode Offline di halaman login */
let loginServerMati = false;
function tampilkanPilihanOffline() {
  loginServerMati = true;
  const box = document.getElementById('lgOffline');
  if (!box) return;
  box.hidden = false;
  const cap = document.getElementById('lgCaptcha');
  if (cap) cap.hidden = true;
}
function eyeIcon(open) {
  return open
    ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:20px;height:20px"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`
    : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:20px;height:20px"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`;
}

/* ============================================================
   INIT
   ============================================================ */
(async function init() {
  try {
    if (window.ECCLIVION_DATA) {
      S.demo = true;
      S.data = window.ECCLIVION_DATA;
      S.members = (S.data.members || []).map(enrich);
      renderLogin();
      return;
    }

    const token = getAuthToken();
    if (token) {
      // Cek apakah sesi masih valid di server
      const meRes = await fetch('/api/auth/me', { headers: authHeaders() });
      if (meRes.ok) {
        const me = await meRes.json();
        S.auth = me.user;
        await prepareAppData();
        enterApp();
        mulaiPerlindunganOffline();
        return;
      } else {
        clearAuthToken();
      }
    }

    // Jika belum login, tampilkan form login tanpa mengambil data sensitif
    renderLogin();
  } catch (err) {
    console.error(err);
    renderLogin();
  }
})();

