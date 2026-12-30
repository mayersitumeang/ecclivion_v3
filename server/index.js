/* ============================================================
   ECCLIVION — API Server (Express + PostgreSQL)
   ============================================================ */
"use strict";
require("dotenv").config();
const path = require("path");
const express = require("express");
const fs = require("fs");
const { scryptSync, randomBytes, timingSafeEqual } = require("node:crypto");

/* Kata sandi tidak pernah disimpan polos — scrypt + salt acak */
function hashPassword(plain) {
  const salt = randomBytes(16).toString("hex");
  return `scrypt:${salt}:${scryptSync(plain, salt, 64).toString("hex")}`;
}
function verifyPassword(plain, stored) {
  const [scheme, salt, key] = String(stored || "").split(":");
  if (scheme !== "scrypt" || !salt || !key) return false;
  const a = Buffer.from(key, "hex");
  const b = scryptSync(plain, salt, 64);
  return a.length === b.length && timingSafeEqual(a, b);
}
const { Pool } = require("pg");

/* Ekstrak IP klien untuk jejak audit dan pembatasan frekuensi */
function clientIp(req) {
  const fwd = (req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return fwd || req.socket?.remoteAddress || null;
}

const app = express();
const pool = new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    "postgres://postgres:postgres@localhost:5432/ecclivion",
});

// Middleware Keamanan Header HTTP
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("X-XSS-Protection", "1; mode=block");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

app.use(express.json({ limit: "12mb" }));

/* ============================================================
   AUTENTIKASI & MANAJEMEN SESI SERVER
   ============================================================ */
const SESSIONS = new Map(); // token -> { userId, username, email, fullName, role, userLevel, expiresAt }
const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 jam

function createSession(user) {
  const token = randomBytes(32).toString("hex");
  const session = {
    userId: user.user_id,
    username: user.username,
    email: user.email,
    fullName: user.full_name,
    role: user.role,
    userLevel: user.user_level,
    expiresAt: Date.now() + SESSION_TTL_MS,
  };
  SESSIONS.set(token, session);
  return token;
}

function getSession(token) {
  if (!token) return null;
  const s = SESSIONS.get(token);
  if (!s) return null;
  if (Date.now() > s.expiresAt) {
    SESSIONS.delete(token);
    return null;
  }
  return s;
}

function destroySession(token) {
  if (token) SESSIONS.delete(token);
}

// Rate limiter sederhana untuk endpoint login (mencegah brute force)
const LOGIN_ATTEMPTS = new Map(); // ip:email -> { count, resetAt }
function checkLoginRateLimit(key) {
  const now = Date.now();
  const rec = LOGIN_ATTEMPTS.get(key);
  if (rec && now < rec.resetAt) {
    if (rec.count >= 5) return false;
    rec.count++;
  } else {
    LOGIN_ATTEMPTS.set(key, { count: 1, resetAt: now + 60 * 1000 });
  }
  return true;
}
function clearLoginRateLimit(key) {
  LOGIN_ATTEMPTS.delete(key);
}

/* ---------- Google reCAPTCHA v2 ("Saya bukan robot") ----------
   Aktif hanya bila kedua kunci diisi di .env. Secret key tidak pernah dikirim ke klien. */
const RECAPTCHA_SITE_KEY = (process.env.RECAPTCHA_SITE_KEY || "").trim();
const RECAPTCHA_SECRET_KEY = (process.env.RECAPTCHA_SECRET_KEY || "").trim();
const RECAPTCHA_ENABLED = Boolean(RECAPTCHA_SITE_KEY && RECAPTCHA_SECRET_KEY);
if (!RECAPTCHA_ENABLED) {
  console.warn("[reCAPTCHA] NONAKTIF: isi RECAPTCHA_SITE_KEY dan RECAPTCHA_SECRET_KEY di .env");
} else if (RECAPTCHA_SITE_KEY.startsWith("6LeIxAcTAAAAA")) {
  console.warn("[reCAPTCHA] Memakai kunci UJI Google (selalu lolos). Ganti sebelum dipakai di produksi.");
}

/* true = lolos, false = ditolak Google; melempar error bila Google tidak dapat dihubungi */
async function verifyRecaptcha(token) {
  const r = await fetch("https://www.google.com/recaptcha/api/siteverify", {
    method: "POST",
    body: new URLSearchParams({ secret: RECAPTCHA_SECRET_KEY, response: token }),
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error(`siteverify HTTP ${r.status}`);
  const data = await r.json();
  const codes = data["error-codes"] || [];
  if (codes.some((c) => c.endsWith("input-secret"))) {
    throw new Error("RECAPTCHA_SECRET_KEY tidak valid");
  }
  return data.success === true;
}

/* Endpoint Autentikasi Publik */
/* Dipakai halaman login untuk mendeteksi server/database mati → tawarkan Mode Offline */
app.get("/api/health", async (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    await pool.query("SELECT 1");
    res.json({ ok: true });
  } catch (_) {
    res.status(503).json({ ok: false, error: "Database tidak dapat dihubungi" });
  }
});

app.get("/api/auth/captcha-config", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json({ enabled: RECAPTCHA_ENABLED, siteKey: RECAPTCHA_ENABLED ? RECAPTCHA_SITE_KEY : null });
});

app.post("/api/auth/login", async (req, res) => {
  const { email, password, captchaToken } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: "Email dan kata sandi wajib diisi" });
  }
  const ip = clientIp(req);
  const rateLimitKey = `${ip}:${String(email).toLowerCase().trim()}`;
  if (!checkLoginRateLimit(rateLimitKey)) {
    return res.status(429).json({ error: "Terlalu banyak percobaan login yang gagal. Silakan tunggu 1 menit." });
  }

  if (RECAPTCHA_ENABLED) {
    if (!captchaToken || typeof captchaToken !== "string") {
      return res.status(400).json({ error: "Centang \"Saya bukan robot\" terlebih dahulu." });
    }
    try {
      if (!(await verifyRecaptcha(captchaToken))) {
        return res.status(400).json({ error: "Verifikasi captcha gagal atau kedaluwarsa. Silakan centang ulang." });
      }
    } catch (err) {
      console.error("[reCAPTCHA]", err.message);
      return res.status(503).json({ error: "Layanan verifikasi captcha sedang tidak tersedia. Coba beberapa saat lagi." });
    }
  }

  try {
    const q = await pool.query(
      `SELECT user_id, username, email, full_name, role, user_level, password_hash, is_active
         FROM app_users
        WHERE LOWER(email) = LOWER($1) OR LOWER(username) = LOWER($1)`,
      [String(email).trim()]);
    if (!q.rowCount) {
      return res.status(401).json({ error: "Email atau kata sandi tidak sesuai" });
    }
    const u = q.rows[0];
    if (!u.is_active) {
      return res.status(403).json({ error: "Akun ini telah dinonaktifkan. Hubungi Administrator." });
    }

    const valid = verifyPassword(password, u.password_hash);
    if (!valid) {
      return res.status(401).json({ error: "Email atau kata sandi tidak sesuai" });
    }

    clearLoginRateLimit(rateLimitKey);
    await pool.query("UPDATE app_users SET last_login=NOW() WHERE user_id=$1", [u.user_id]);

    const token = createSession(u);
    res.json({
      ok: true,
      token,
      user: {
        id: u.user_id,
        username: u.username,
        email: u.email,
        full_name: u.full_name,
        role: u.role,
        user_level: u.user_level,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Gagal memproses login" });
  }
});

app.post("/api/auth/logout", (req, res) => {
  const authHeader = req.headers["authorization"] || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
  destroySession(token);
  res.json({ ok: true });
});

app.get("/api/auth/me", (req, res) => {
  const authHeader = req.headers["authorization"] || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
  const session = getSession(token);
  if (!session) {
    return res.status(401).json({ error: "Sesi tidak valid atau telah berakhir" });
  }
  res.json({
    user: {
      id: session.userId,
      username: session.username,
      email: session.email,
      full_name: session.fullName,
      role: session.role,
      user_level: session.userLevel,
    },
  });
});

/* Middleware Verifikasi Autentikasi untuk Seluruh Endpoint /api Lainnya */
function requireAuth(req, res, next) {
  const authHeader = req.headers["authorization"] || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
  const session = getSession(token);
  if (!session) {
    return res.status(401).json({ error: "Autentikasi diperlukan. Silakan login terlebih dahulu." });
  }
  req.user = session;
  next();
}

// Cache hak akses peran untuk pemeriksaan izin mutasi di backend
let ROLE_PERMS_CACHE = new Map(); // role_name (lowercase) -> Set of perm names
let LAST_CACHE_TIME = 0;

async function getRolePermissions(roleName) {
  const now = Date.now();
  if (now - LAST_CACHE_TIME > 10000 || !ROLE_PERMS_CACHE.has(roleName.toLowerCase())) {
    try {
      const q = await pool.query(`
        SELECT LOWER(r.name) as role_name, p.name as perm_name
        FROM role_permissions rp
        JOIN roles r ON rp.role_id = r.role_id
        JOIN permissions p ON rp.perm_id = p.perm_id
        WHERE r.is_active = TRUE
      `);
      const newMap = new Map();
      for (const row of q.rows) {
        if (!newMap.has(row.role_name)) newMap.set(row.role_name, new Set());
        newMap.get(row.role_name).add(row.perm_name);
      }
      ROLE_PERMS_CACHE = newMap;
      LAST_CACHE_TIME = now;
    } catch (e) {
      console.error("Gagal memuat cache hak akses peran:", e);
    }
  }
  return ROLE_PERMS_CACHE.get(roleName.toLowerCase()) || new Set();
}

/* Middleware Enforce Mutative Permissions (mencegah bypass aksi mutasi bagi role read-only) */
async function enforceMutativePermissions(req, res, next) {
  if (req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS") {
    if (req.path === "/auth/logout" || req.path === "/auth/login") {
      return next();
    }
    const role = (req.user?.role || "").toLowerCase();
    if (role === "super_admin") {
      return next();
    }
    if (role === "viewer" || role === "auditor") {
      return res.status(403).json({
        error: `Peran ${req.user?.role} bersifat read-only. Anda tidak memiliki izin untuk menambah, mengubah, atau menghapus data.`
      });
    }

    // Periksa apakah peran memiliki setidaknya satu izin mutatif
    const perms = await getRolePermissions(role);
    const hasAnyMutative = [...perms].some((p) =>
      p.startsWith("manage_") || p.startsWith("create_") || p.startsWith("edit_") ||
      p.startsWith("delete_") || p.startsWith("approve_") || p.startsWith("post_") ||
      p === "unlock_opening_balance" || p === "cancel_closing_journal"
    );
    if (!hasAnyMutative) {
      return res.status(403).json({
        error: "Peran Anda tidak memiliki izin untuk mengubah data (read-only)."
      });
    }
  }
  next();
}

app.use("/api", requireAuth);
app.use("/api", enforceMutativePermissions);
app.use(express.static(path.join(__dirname, "..", "public")));

/* Map baris DB -> bentuk yang dipakai frontend */
const toClient = (r) => ({
  id: r.id,
  church: r.name_of_church,
  member_number: r.member_number,
  name: r.member_name,
  photo: r.photo,
  gender: r.gender,
  ethnic: r.ethnic,
  blood: r.blood_type,
  edu: r.last_education,
  occ: r.occupation,
  idcard: r.identity_card,
  address: r.address,
  joined: r.date_become_member,
  birthday: r.birthday,
  birth_city: r.city_of_birth,
  email: r.email,
  mobile: r.mobile,
  baptism: r.baptism_date,
  sidi: r.confession_date,
  spouse: r.spouse,
  spouse_bday: r.spouse_birthday,
  leaving: r.date_of_leaving_membership,
  dest_church: r.destination_church,
  death: r.date_of_death,
  notes: r.notes,
  region: r.region,
  status_id: r.member_status_id,
  status: r.effective_status,
});

const dateCols = new Set([
  "joined","birthday","baptism","sidi","spouse_bday","leaving","death",
]);
const colMap = {
  church: "name_of_church", member_number: "member_number", name: "member_name",
  photo: "photo",
  gender: "gender", ethnic: "ethnic", blood: "blood_type", edu: "last_education",
  occ: "occupation", idcard: "identity_card", address: "address",
  joined: "date_become_member", birthday: "birthday", birth_city: "city_of_birth",
  email: "email", mobile: "mobile", baptism: "baptism_date", sidi: "confession_date",
  spouse: "spouse", spouse_bday: "spouse_birthday",
  leaving: "date_of_leaving_membership", dest_church: "destination_church",
  death: "date_of_death", notes: "notes", region: "region", status_id: "member_status_id",
};

/* ------------------------------------------------------------
   NORMALISASI NILAI MASUK
   Berkas Excel dan form web mengirim sel kosong sebagai string
   kosong (""). PostgreSQL menolaknya untuk kolom DATE dan INTEGER
   dengan galat "invalid input syntax", sehingga satu sel tanggal
   yang kosong membuat seluruh baris gagal disimpan. Nilai kosong
   karena itu diubah menjadi NULL lebih dahulu.
   ------------------------------------------------------------ */
const kosongJadiNull = (v) => {
  if (v === undefined || v === null) return null;
  if (typeof v === "string" && v.trim() === "") return null;
  return v;
};

/* Kolom yang isinya tanggal — dibersihkan lebih ketat */
const KOLOM_TANGGAL = new Set([
  "birthday", "date_become_member", "baptism_date", "confession_date",
  "spouse_birthday", "date_of_leaving_membership", "date_of_death",
]);
const nilaiKolom = (col, v) => {
  const x = kosongJadiNull(v);
  if (x === null) return null;
  if (KOLOM_TANGGAL.has(col)) {
    const s = String(x).trim();
    /* terima YYYY-MM-DD; selain itu biarkan PostgreSQL yang menilai */
    return s === "" ? null : s;
  }
  return x;
};

/* Status anggota lama (tabel member_status) sering kosong karena tidak
   ada menu yang mengisinya. Id yang tidak terdaftar diubah menjadi NULL
   agar penyimpanan tidak gagal — status yang tampil di aplikasi memang
   dihitung dari tanggal meninggal/pindah, bukan dari kolom ini. */
async function statusAnggotaSah(id) {
  const x = kosongJadiNull(id);
  if (x === null) return null;
  try {
    const r = await pool.query("SELECT 1 FROM member_status WHERE id=$1", [x]);
    return r.rowCount ? x : null;
  } catch (e) { return null; }
}

/* ------------------------------------------------------------
   Kolom DATE PostgreSQL dikembalikan driver pg sebagai objek Date
   pada tengah malam WAKTU LOKAL server. Memakai toISOString() akan
   mengubahnya ke UTC, sehingga di server zona WIB (UTC+7) tanggal
   mundur satu hari — 2 Januari tersimpan, 1 Januari yang terbaca.
   Komponen tanggal karena itu dibaca apa adanya dari waktu lokal.
   ------------------------------------------------------------ */
const dOnly = (v) => {
  if (v == null) return null;
  if (typeof v === "string") return v.slice(0, 10);
  if (!(v instanceof Date) || isNaN(v)) return null;
  const y = v.getFullYear();
  const m = String(v.getMonth() + 1).padStart(2, "0");
  const d = String(v.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

/* ---------- Bootstrap: seluruh data untuk aplikasi ---------- */
app.get("/api/bootstrap", async (_req, res) => {
  try {
    const [members, departments, titles, statuses, ministry, families, accounts, fixedAssets, contacts, activities, synods, klasis, churches, pastors, pastorFams, pastorAsgs, budgets, cashReceipts, arInvoices, journalApprovals, cashAdvances, advanceItems, settlements, settlementItems, cashExpenses, apInvoices, apItems, obHead, obLines, gJournals, gjLines, settings, sigs, appUsers, perms, roles, rolePerms, auditLogs, backups, restores, pastorStatuses, regions, assetCategories, assetStatuses, memberStatuses, ethnicities, bloodTypes, occupations, appCollections] =
      await Promise.all([
        pool.query("SELECT * FROM v_members ORDER BY id"),
        pool.query(`SELECT department_id AS id, department_name AS name, remarks,
                           kode_unit, level, bpj_type, parent_id, keterangan, status
                      FROM departments ORDER BY kode_unit NULLS LAST, department_id`),
        pool.query("SELECT title_id AS id, title_name AS name FROM titles ORDER BY title_id"),
        pool.query("SELECT id, member_status AS name FROM member_status ORDER BY id"),
        pool.query("SELECT * FROM ministry ORDER BY ministry_id"),
        pool.query("SELECT * FROM member_families ORDER BY family_id"),
        pool.query("SELECT * FROM chart_of_accounts ORDER BY code"),
        pool.query("SELECT * FROM fixed_assets ORDER BY code"),
        pool.query("SELECT * FROM contacts ORDER BY contact_type, code"),
        pool.query("SELECT * FROM activities ORDER BY code"),
        pool.query("SELECT * FROM synods ORDER BY synod_id"),
        pool.query("SELECT * FROM klasis ORDER BY klasis_id"),
        pool.query("SELECT * FROM churches ORDER BY church_id"),
        pool.query("SELECT * FROM pastors ORDER BY pastor_id"),
        pool.query("SELECT * FROM pastor_families ORDER BY pf_id"),
        pool.query("SELECT * FROM pastor_assignments ORDER BY pa_id"),
        pool.query("SELECT * FROM budgets ORDER BY budget_id"),
        pool.query("SELECT * FROM cash_receipts ORDER BY receipt_id"),
        pool.query("SELECT * FROM ar_invoices ORDER BY invoice_id"),
        pool.query("SELECT * FROM journal_approvals ORDER BY approval_id"),
        pool.query("SELECT * FROM cash_advances ORDER BY advance_id"),
        pool.query("SELECT * FROM cash_advance_items ORDER BY advance_id, line_no"),
        pool.query("SELECT * FROM advance_settlements ORDER BY settlement_id"),
        pool.query("SELECT * FROM settlement_items ORDER BY settlement_id, line_no"),
        pool.query("SELECT * FROM cash_expenses ORDER BY expense_id"),
        pool.query("SELECT * FROM ap_invoices ORDER BY ap_id"),
        pool.query("SELECT * FROM ap_invoice_items ORDER BY ap_id, line_no"),
        pool.query("SELECT * FROM opening_balance ORDER BY ob_id LIMIT 1"),
        pool.query("SELECT * FROM opening_balance_lines ORDER BY line_no"),
        pool.query("SELECT * FROM general_journals ORDER BY gj_id"),
        pool.query("SELECT * FROM general_journal_lines ORDER BY gj_id, line_no"),
        pool.query("SELECT * FROM org_settings ORDER BY setting_id LIMIT 1"),
        pool.query("SELECT * FROM signatures ORDER BY sig_id"),
        pool.query("SELECT * FROM app_users ORDER BY user_id"),
        pool.query("SELECT * FROM permissions ORDER BY name"),
        pool.query("SELECT * FROM roles ORDER BY role_id"),
        pool.query("SELECT * FROM role_permissions"),
        pool.query("SELECT * FROM audit_logs ORDER BY occurred_at DESC LIMIT 2000"),
        pool.query("SELECT * FROM backups WHERE status <> 'Dihapus' ORDER BY created_at DESC"),
        pool.query("SELECT * FROM restore_history ORDER BY restored_at DESC LIMIT 100"),
        pool.query("SELECT * FROM pastor_statuses ORDER BY status_id"),
        pool.query("SELECT * FROM regions ORDER BY region_id"),
        pool.query("SELECT * FROM asset_categories ORDER BY category_id"),
        pool.query("SELECT * FROM asset_statuses ORDER BY status_id"),
        pool.query("SELECT * FROM member_statuses ORDER BY status_id"),
        pool.query("SELECT * FROM ethnicities ORDER BY ethnic_id"),
        pool.query("SELECT * FROM blood_types ORDER BY blood_id"),
        pool.query("SELECT * FROM occupations ORDER BY occ_id"),
        pool.query("SELECT name, data FROM app_collections"),
      ]);
    const collOf = (name) => {
      const row = appCollections.rows.find((c) => c.name === name);
      return Array.isArray(row?.data) ? row.data : [];
    };
    res.json({
      members: members.rows.map((r) => {
        const m = toClient(r);
        for (const k of dateCols) m[k] = dOnly(m[k]);
        return m;
      }),
      departments: departments.rows,
      titles: titles.rows,
      statuses: statuses.rows,
      ministry: ministry.rows.map((r) => ({
        id: r.ministry_id,
        member_id: r.member_id, department_id: r.department_id, title_id: r.title_id,
        period_start: dOnly(r.period_start), period_end: dOnly(r.period_end),
        doc_number: r.doc_number, doc_date: dOnly(r.doc_date), remarks: r.remarks,
      })),
      families: families.rows.map((r) => ({
        family_id: r.family_id, head_id: r.member_id, member_id: r.child_member_id,
        child_name: r.child_name,
        gender: r.gender, birthday: dOnly(r.child_birthday),
        edu: r.last_education, occ: r.occupation, mobile: r.mobile_phone,
        status_id: r.member_status_id,
      })),
      accounts: accounts.rows.map((r) => ({
        code: r.code, name: r.account_name, type: r.account_type, category: r.category,
        classification: r.classification, normal_balance: r.normal_balance,
        fund_type: r.fund_type, status: r.status, description: r.description,
      })),
      assets: fixedAssets.rows.map((r) => ({
        code: r.code, name: r.asset_name, category: r.category, source_type: r.source_type,
        location: r.location, purchase_date: dOnly(r.purchase_date),
        price: r.purchase_price == null ? null : +r.purchase_price,
        residual: r.residual_value == null ? 0 : +r.residual_value,
        life: r.useful_life, dep_start: r.dep_start, method: r.dep_method,
        condition: r.condition, status: r.asset_status, photo: r.photo,
        legal_number: r.legal_number, legal_doc_name: r.legal_doc_name, legal_doc: r.legal_doc,
        description: r.description, asset_account: r.asset_account,
        dep_expense_account: r.dep_expense_account, accum_dep_account: r.accum_dep_account,
        no_dep: r.no_depreciation, book_override: r.book_value_override == null ? null : +r.book_value_override,
      })),
      contacts: contacts.rows.map((r) => ({
        type: r.contact_type, code: r.code, name: r.contact_name, address: r.address,
        village: r.village, district: r.district, city: r.city, province: r.province,
        country: r.country, postal_code: r.postal_code, phone: r.phone, email: r.email,
        website: r.website, npwp: r.npwp, pic_name: r.pic_name, mobile_phone: r.mobile_phone,
        remarks: r.remarks,
      })),
      activities: activities.rows.map((r) => ({
        code: r.code, name: r.activity_name, department: r.department,
        type: r.activity_type, description: r.description, status: r.status,
      })),
      synods: synods.rows.map((r) => ({
        id: r.synod_id, name: r.synod_name, address: r.address,
        phone: r.phone, fax: r.fax, email: r.email,
      })),
      klasis: klasis.rows.map((r) => ({
        id: r.klasis_id, synod: r.parent_synod, name: r.klasis_name, address: r.address,
        phone: r.phone, fax: r.fax, email: r.email,
      })),
      churches: churches.rows.map((r) => ({
        id: r.church_id, klasis: r.klasis, photo: r.photo, name: r.church_name, address: r.address,
        phone: r.phone, fax: r.fax, email: r.email, latitude: r.latitude, longitude: r.longitude,
        inst_date: dOnly(r.institution_date),
        sidi_m: r.sidi_male, sidi_f: r.sidi_female, bapt_m: r.baptism_male, bapt_f: r.baptism_female,
        stats_yearly: r.stats_yearly || [],
      })),
      pastors: pastors.rows.map((r) => ({
        id: r.pastor_id, photo: r.photo, name: r.pastor_name, gender: r.gender,
        blood: r.blood_type, university: r.university, edu: r.last_education, ktp: r.ktp,
        address: r.address, church: r.church, birthday: dOnly(r.birthday),
        birth_city: r.birth_city, ethnic: r.ethnic, email: r.email, phone: r.phone,
        elder_date: dOnly(r.elder_date), elder_church: r.elder_church,
        pastor_date: dOnly(r.pastor_date), pastor_church: r.pastor_church,
        emeritus_date: dOnly(r.emeritus_date), termination_date: dOnly(r.termination_date),
        death_date: dOnly(r.death_date), status: r.status, notes: r.notes,
      })),
      pastor_families: pastorFams.rows.map((r) => ({
        id: r.pf_id, pastor_id: r.pastor_id, name: r.fam_name, relation: r.relation,
        birthday: dOnly(r.birthday), occupation: r.occupation,
      })),
      pastor_assignments: pastorAsgs.rows.map((r) => ({
        id: r.pa_id, pastor_id: r.pastor_id, church: r.church, title: r.title, notes: r.notes,
        doc_number: r.doc_number, doc_date: dOnly(r.doc_date),
        period_start: dOnly(r.period_start), period_end: dOnly(r.period_end),
      })),
      budgets: budgets.rows.map((r) => ({
        id: r.budget_id, type: r.budget_type, code: r.activity_code, name: r.activity_name,
        year: r.fiscal_year, budget_prev: +r.budget_prev, budget_cur: +r.budget_cur,
        realization: +r.realization, coa: r.coa_account, department: r.department, notes: r.notes, status: r.status,
        submitted_by: r.submitted_by, approved_by: r.approved_by, approval_date: dOnly(r.approval_date),
      })),
      cash_receipts: cashReceipts.rows.map((r) => withWf(r, {
        id: r.receipt_id, date: dOnly(r.receipt_date), doc: r.doc_number, code: r.activity_code,
        fund: r.fund_type, customer: r.customer, bank: r.bank_account, amount: +r.amount,
        ref: r.reference, desc: r.description, income_account: r.income_account,
        status: r.status, approved_by: r.approved_by,
      })),
      ar_invoices: arInvoices.rows.map((r) => withWf(r, {
        id: r.invoice_id, date: dOnly(r.invoice_date), number: r.invoice_number,
        form: r.form_number, ref: r.reference, customer: r.customer, department: r.department,
        fund: r.fund_type, budget_acc: r.budget_account, receivable_acc: r.receivable_account, bank: r.bank_account,
        due: dOnly(r.due_date), pay_status: r.payment_status, paid_date: dOnly(r.paid_date),
        amount: +r.amount, approved_by: r.approved_by, status: r.status, source: r.source,
        code: r.activity_code, desc: r.description,
      })),
      journal_approvals: journalApprovals.rows.map((r) => withWf(r, {
        id: r.approval_id, ref: r.ref_no, type: r.approval_type, desc: r.description,
        amount: +r.amount, department: r.department, needed: r.approvals_needed,
        got: r.approvals_got, approver: r.approver, status: r.status,
        submit_date: dOnly(r.submit_date), reject_reason: r.reject_reason,
      })),
      cash_advances: cashAdvances.rows.map((r) => withWf(r, {
        id: r.advance_id, date: dOnly(r.advance_date), form: r.form_number, department: r.department,
        code: r.activity_code, program: r.program, pic: r.pic, tor: r.tor_reference,
        method: r.payment_method, pay_date: dOnly(r.payment_date), bank_info: r.bank_info,
        adv_account: r.advance_account, bank: r.bank_account, amount: +r.amount, notes: r.notes,
        settlement: r.settlement_no, approved_by: r.approved_by, status: r.status,
        items: advanceItems.rows.filter((it) => it.advance_id === r.advance_id).map((it) => ({
          id: it.item_id, desc: it.description, unit: +it.unit, price: +it.unit_price, line: it.line_no,
        })),
      })),
      advance_settlements: settlements.rows.map((r) => withWf(r, {
        id: r.settlement_id, date: dOnly(r.settle_date), form: r.form_number, advance_form: r.advance_form,
        department: r.department, code: r.activity_code, program: r.program, pic: r.pic,
        ref_tor: r.reference_tor, advance_amount: +r.advance_amount, actual_amount: +r.actual_amount,
        advance_sub_date: dOnly(r.advance_sub_date), settle_sub_date: dOnly(r.settle_sub_date),
        return_amount: +r.return_amount, return_date: dOnly(r.return_date), return_method: r.return_method,
        return_account: r.return_account,
        requester_name: r.requester_name, requester_status: r.requester_status,
        checker_name: r.checker_name, checker_status: r.checker_status,
        approver_name: r.approver_name, approver_status: r.approver_status,
        finance_name: r.finance_name, finance_status: r.finance_status, status: r.status,
        items: settlementItems.rows.filter((it) => it.settlement_id === r.settlement_id).map((it) => ({
          id: it.item_id, account: it.account_code, desc: it.description, amount: +it.amount, line: it.line_no,
        })),
      })),
      permissions: perms.rows.map((p) => ({
        id: p.perm_id, name: p.name, guard: p.guard_name, desc: p.description, created_at: p.created_at,
      })),
      regions: regions.rows.map((r) => ({
        id: r.region_id, code: r.code, name: r.name, notes: r.notes,
        created_at: r.created_at, updated_at: r.updated_at,
      })),
      occupations: occupations.rows.map((o) => ({
        id: o.occ_id, code: o.code, name: o.name, notes: o.notes,
        active: o.active, is_system: o.is_system,
        created_at: o.created_at, updated_at: o.updated_at,
      })),
      blood_types: bloodTypes.rows.map((b) => ({
        id: b.blood_id, code: b.code, name: b.name, notes: b.notes,
        active: b.active, is_system: b.is_system,
        created_at: b.created_at, updated_at: b.updated_at,
      })),
      ethnicities: ethnicities.rows.map((e) => ({
        id: e.ethnic_id, code: e.code, name: e.name, notes: e.notes,
        active: e.active, is_system: e.is_system,
        created_at: e.created_at, updated_at: e.updated_at,
      })),
      member_statuses: memberStatuses.rows.map((s) => ({
        id: s.status_id, name: s.name, description: s.description,
        active: s.active, is_system: s.is_system,
        created_at: s.created_at, updated_at: s.updated_at,
      })),
      asset_statuses: assetStatuses.rows.map((s) => ({
        id: s.status_id, name: s.name, description: s.description,
        active: s.active, is_system: s.is_system,
        created_at: s.created_at, updated_at: s.updated_at,
      })),
      asset_categories: assetCategories.rows.map((c) => ({
        id: c.category_id, name: c.name, description: c.description,
        active: c.active, is_system: c.is_system,
        created_at: c.created_at, updated_at: c.updated_at,
      })),
      pastor_statuses: pastorStatuses.rows.map((s) => ({
        id: s.status_id, name: s.name, is_system: s.is_system,
        created_at: s.created_at, updated_at: s.updated_at,
      })),
      backups: backups.rows.map((b) => ({
        id: b.backup_id, file_name: b.file_name, created_at: b.created_at, created_by: b.created_by,
        size_bytes: Number(b.size_bytes), table_count: b.table_count, row_count: b.row_count,
        schema_version: b.schema_version, app_version: b.app_version, checksum: b.checksum,
        cipher: b.cipher, kdf: b.kdf, kind: b.kind, status: b.status, note: b.note,
      })),
      restore_history: restores.rows.map((r) => ({
        id: r.restore_id, restored_at: r.restored_at, restored_by: r.restored_by,
        source_file: r.source_file, backup_taken: r.backup_taken, table_count: r.table_count,
        row_count: r.row_count, status: r.status, failure_reason: r.failure_reason,
      })),
      audit_logs: auditLogs.rows.map((a) => ({
        id: Number(a.log_id), occurred_at: a.occurred_at, user_id: a.user_id,
        user_name: a.user_name, table_name: a.table_name, module: a.module,
        activity: a.activity, record_id: a.record_id, record_label: a.record_label,
        changes: a.changes || [], ip_address: a.ip_address, user_agent: a.user_agent,
        status: a.status,
      })),
      roles: roles.rows.map((r) => {
        const rps = rolePerms.rows.filter((rp) => rp.role_id === r.role_id);
        const ids = rps.map((rp) => rp.perm_id);
        const namaIzin = ids
          .map((id) => (perms.rows.find((p) => p.perm_id === id) || {}).name)
          .filter(Boolean);
        // Izin yang dikunci oleh superadmin (set_by_superadmin = true)
        const lockedIds = rps.filter((rp) => rp.set_by_superadmin).map((rp) => rp.perm_id);
        const lockedPerms = lockedIds
          .map((id) => (perms.rows.find((p) => p.perm_id === id) || {}).name)
          .filter(Boolean);
        return {
          id: r.role_id, name: r.name, label: r.name, desc: r.description,
          description: r.description,                 // dibaca frontend
          is_system: r.is_system, is_active: r.is_active,
          perms: ids, permissions: namaIzin,          // frontend memakai nama izin
          locked_permissions: lockedPerms,             // izin terkunci oleh superadmin
          created_at: r.created_at, updated_at: r.updated_at,
        };
      }),
      app_users: appUsers.rows.map((u) => ({
        id: u.user_id, username: u.username, email: u.email, full_name: u.full_name,
        phone: u.phone, church_id: u.church_id, department_id: u.department_id,
        role: u.role, user_level: u.user_level, is_active: u.is_active,
        last_login: u.last_login, created_at: u.created_at, updated_at: u.updated_at,
        // password_hash sengaja TIDAK dikirim ke klien
      })),
      settings: settings.rows.length ? (() => { const s = settings.rows[0]; return {
        id: s.setting_id, user_code: s.user_code, org_name: s.org_name, logo: s.logo,
        email: s.email, phone: s.phone, mobile: s.mobile, address: s.address,
        fiscal_start_month: s.fiscal_start_month, ob_date: dOnly(s.ob_date),
        session_timeout: s.session_timeout, activation_date: dOnly(s.activation_date),
      }; })() : null,
      signatures: sigs.rows.map((r) => ({
        id: r.sig_id, image: r.image, signer_name: r.signer_name, position: r.position,
        created_at: r.created_at, updated_at: r.updated_at,
      })),
      general_journals: gJournals.rows.map((g) => ({
        id: g.gj_id, no: g.journal_no, type: g.journal_type, date: dOnly(g.journal_date),
        ref: g.reference, desc: g.description,
        status: g.status || "Draft", posted_date: dOnly(g.posted_date), posted_by: g.posted_by,
        origin_ref: g.origin_ref, origin_module: g.origin_module,
        correction_group: g.correction_group, correction_reason: g.correction_reason,
        submitted_by: g.submitted_by, submit_date: dOnly(g.submit_date),
        approver_name: g.approver_name, approver_id: g.approver_id,
        approved_date: dOnly(g.approved_date), reject_reason: g.reject_reason,
        lines: gjLines.rows.filter((l) => l.gj_id === g.gj_id).map((l) => ({
          id: l.line_id, account: l.account_code, debit: +l.debit, credit: +l.credit, memo: l.memo, line: l.line_no,
        })),
      })),
      opening_balance: obHead.rows.length ? {
        id: obHead.rows[0].ob_id, date: dOnly(obHead.rows[0].ob_date), reference: obHead.rows[0].reference,
        desc: obHead.rows[0].description, status: obHead.rows[0].status,
        lines: obLines.rows.map((l) => ({ id: l.line_id, account: l.account_code, category: l.category,
          debit: +l.debit, credit: +l.credit, note: l.note, line: l.line_no })),
      } : null,
      receipt_journals: collOf("receipt_journals"),
      receivable_journals: collOf("receivable_journals"),
      dep_journals: collOf("dep_journals"),
      cash_expenses: cashExpenses.rows.map((r) => withWf(r, {
        id: r.expense_id, date: dOnly(r.expense_date), doc: r.doc_number, ref: r.reference,
        department: r.department, code: r.activity_code, category: r.category, fund: r.fund_type,
        vendor: r.vendor, expense_account: r.expense_account, bank: r.bank_account, amount: +r.amount,
        desc: r.description, status: r.status, approved_by: r.approved_by,
      })),
      ap_invoices: apInvoices.rows.map((r) => withWf(r, {
        id: r.ap_id, date: dOnly(r.invoice_date), number: r.invoice_number, form: r.form_number,
        ref: r.reference, vendor: r.vendor, department: r.department, fund: r.fund_type,
        budget_acc: r.budget_account, payable_acc: r.payable_account, bank: r.bank_account,
        due: dOnly(r.due_date), pay_status: r.payment_status, paid_date: dOnly(r.paid_date),
        amount: +r.amount, approved_by: r.approved_by, status: r.status, source: r.source,
        desc: r.description, method: r.payment_method, pay_date_plan: dOnly(r.pay_date_plan), bank_info: r.bank_info,
        items: apItems.rows.filter((it) => it.ap_id === r.ap_id).map((it) => ({
          id: it.item_id, desc: it.description, unit: it.unit, qty: +it.qty, price: +it.unit_price, line: it.line_no,
        })),
      })),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal membaca database") });
  }
});

/* ------------------------------------------------------------
   PESAN GALAT YANG DAPAT DITINDAKLANJUTI
   PostgreSQL menolak simpan dengan kode galat yang jelas, tetapi
   sebelumnya seluruhnya diseragamkan menjadi "Gagal menyimpan …"
   sehingga penyebabnya tidak terlihat oleh pengguna maupun saat
   penelusuran. Fungsi ini menerjemahkannya ke bahasa yang bisa
   langsung ditindaklanjuti.
   ------------------------------------------------------------ */
const LABEL_KOLOM = {
  payable_account: "Akun Utang / Kas-Bank", budget_account: "Akun Anggaran Pengeluaran",
  bank_account: "Akun Kas/Bank", receivable_account: "Akun Piutang",
  income_account: "Akun Pendapatan", expense_account: "Akun Beban",
  advance_account: "Akun Uang Muka", activity_code: "Kode Kegiatan",
  account_code: "Kode Akun", invoice_number: "Nomor Invoice", doc_number: "Nomor Dokumen",
  form_number: "Nomor Formulir", invoice_date: "Tanggal Invoice", amount: "Nominal",
  customer: "Customer", vendor: "Vendor", department: "Departemen", status: "Status",
};
const namaKolom = (k) => LABEL_KOLOM[k] || k;

/* Tabel induk -> nama menu tempat data itu dikelola, agar pesan galat
   mengarahkan pengguna ke tempat yang tepat. */
/* Tabel pemakai -> nama menu, untuk pesan "masih dipakai" saat penghapusan */
const MENU_PEMAKAI = {
  general_journal_lines: "Jurnal Umum", opening_balance_lines: "Neraca Pembuka",
  settlement_items: "Pertanggungjawaban Uang Muka", budgets: "Anggaran",
  cash_receipts: "Penerimaan Tunai", ar_invoices: "Penerimaan Dengan Penagihan",
  cash_expenses: "Pengeluaran Tunai", ap_invoices: "Pengeluaran Dari Penagihan",
  cash_advances: "Pengeluaran Uang Muka", advance_settlements: "Pertanggungjawaban Uang Muka",
  fixed_assets: "Daftar Aset Tetap", members: "Database Anggota", pastors: "Database Pendeta",
};

const MENU_INDUK = {
  chart_of_accounts: "Chart of Accounts", pastors: "Database Pendeta",
  members: "Database Anggota", churches: "Database Gereja", klasis: "Klasis",
  synods: "Sinode Wilayah", contacts: "Customer / Vendor", activities: "Kegiatan",
  budgets: "Anggaran", titles: "Jabatan", departments: "Departemen",
  member_status: "Status Anggota", fixed_assets: "Daftar Aset Tetap",
  app_users: "User Management", roles: "Role Management",
};

function pesanGalatDb(err, bawaan) {
  if (!err || !err.code) return bawaan;
  const kol = (err.column) || (err.detail && (err.detail.match(/Key \(([^)]+)\)/) || [])[1]) || "";
  switch (err.code) {
    case "23502":  // not null
      return `${namaKolom(err.column || kol)} wajib diisi — lengkapi dahulu sebelum menyimpan.`;
    case "23503": { // pelanggaran foreign key — dua arah, pesannya berbeda
      const nilai = (err.detail && (err.detail.match(/=\(([^)]+)\)/) || [])[1]) || "";
      const tabel = (err.detail && (err.detail.match(/table "([^"]+)"/) || [])[1]) || "";
      const menu = MENU_INDUK[tabel] || MENU_PEMAKAI[tabel] || (tabel ? `data ${tabel}` : "");
      /* Arah 1 — saat menghapus: baris masih dirujuk data lain */
      if (/still referenced from/i.test(err.detail || "")) {
        return `Data "${nilai}" tidak dapat dihapus karena masih dipakai `
             + `${menu ? `pada ${menu}` : "oleh data lain"}. `
             + `Hapus atau ubah data yang memakainya lebih dahulu.`;
      }
      /* Arah 2 — saat menyimpan: nilai rujukan belum ada di tabel induk */
      return `${namaKolom(kol)} "${nilai}" tidak terdaftar di ${menu || "data induk"}. `
           + `Pilih dari daftar saran, atau lengkapi data tersebut di menu ${menu || "induk"} lebih dahulu.`;
    }
    case "23505":  // unique
      return `Data dengan nomor/kode yang sama sudah ada — gunakan nomor lain.`;
    case "22001":  // string too long
      return `Salah satu isian melampaui panjang maksimum kolom. Persingkat isian tersebut.`;
    case "22P02":  // invalid text representation
      return `Format salah satu isian tidak sesuai (mis. angka atau tanggal). Periksa kembali isian Anda.`;
    case "23514":  // check constraint
      return `Isian tidak memenuhi aturan validasi basis data.`;
    default:
      return bawaan;
  }
}

/* Peta field yang dikirim aplikasi -> kolom database, per tabel.
   Dipakai cekPanjang() untuk menyebut field mana yang kepanjangan. */
const PETA_FIELD = {
  ap_invoices: { number:"invoice_number", form:"form_number", ref:"reference", vendor:"vendor",
    department:"department", fund:"fund_type", budget_acc:"budget_account",
    payable_acc:"payable_account", bank:"bank_account", pay_status:"payment_status",
    approved_by:"approved_by", status:"status", source:"source", method:"payment_method",
    bank_info:"bank_info" },
  ar_invoices: { number:"invoice_number", form:"form_number", ref:"reference", customer:"customer",
    department:"department", fund:"fund_type", budget_acc:"budget_account",
    receivable_acc:"receivable_account", bank:"bank_account", pay_status:"payment_status",
    approved_by:"approved_by", status:"status", source:"source", code:"activity_code" },
  cash_expenses: { doc:"doc_number", ref:"reference", department:"department", code:"activity_code",
    category:"category", fund:"fund_type", vendor:"vendor", expense_account:"expense_account",
    bank:"bank_account", status:"status", approved_by:"approved_by" },
  cash_receipts: { doc:"doc_number", code:"activity_code", fund:"fund_type", customer:"customer",
    bank:"bank_account", ref:"reference", income_account:"income_account",
    status:"status", approved_by:"approved_by" },
  cash_advances: { form:"form_number", department:"department", code:"activity_code",
    program:"program", pic:"pic", tor:"tor_reference", method:"payment_method",
    bank_info:"bank_info", adv_account:"advance_account", bank:"bank_account",
    settlement:"settlement_no", approved_by:"approved_by", status:"status" },
  advance_settlements: { form:"form_number", advance_form:"advance_form", department:"department",
    code:"activity_code", program:"program", pic:"pic", ref_tor:"ref_tor",
    return_method:"return_method", return_account:"return_account",
    requester_name:"requester_name", checker_name:"checker_name",
    approver_name:"approver_name", finance_name:"finance_name", status:"status" },
};

/* ------------------------------------------------------------
   PENGUNCIAN TANGGAL JURNAL (server-side)
   Tanggal Neraca Pembuka pada Setting Pengguna adalah titik awal
   pembukuan. Jurnal tidak boleh dicatat sebelum tanggal itu,
   termasuk bila permintaan dikirim langsung ke API.
   ------------------------------------------------------------ */
async function obDateServer() {
  const r = await pool.query("SELECT ob_date FROM org_settings ORDER BY setting_id LIMIT 1");
  const d = r.rows[0] && r.rows[0].ob_date;
  return d ? dOnly(d) : null;   /* dOnly: aman terhadap zona waktu server */
}
/* Kembalikan pesan kesalahan bila tanggal mendahului neraca pembuka, atau null bila sah */
async function journalDateError(date) {
  if (!date) return null;
  const ob = await obDateServer();
  if (!ob) return null;
  const d = String(date).slice(0, 10);
  if (d >= ob) return null;
  return `Tanggal jurnal ${d} mendahului Tanggal Neraca Pembuka ${ob}. `
       + `Jurnal hanya dapat dicatat mulai ${ob} dan sesudahnya.`;
}

/* ---------- Koleksi client-side (draft jurnal alur) ---------- */
const ALLOWED_COLLECTIONS = new Set(["receipt_journals", "receivable_journals", "dep_journals"]);
async function saveCollection(req, res) {
  try {
    const name = req.params.name;
    if (!ALLOWED_COLLECTIONS.has(name))
      return res.status(400).json({ error: "Nama koleksi tidak dikenal" });
    const data = Array.isArray(req.body?.data) ? req.body.data : [];
    await pool.query(
      `INSERT INTO app_collections (name, data, updated_at) VALUES ($1, $2, NOW())
       ON CONFLICT (name) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
      [name, JSON.stringify(data)]);
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal menyimpan koleksi") });
  }
}
app.put("/api/collections/:name", saveCollection);
app.post("/api/collections/:name", saveCollection);

/* ---------- CRUD anggota ---------- */
app.post("/api/members", async (req, res) => {
  try {
    const b = req.body;
    if (!b.id || !b.name)
      return res.status(400).json({ error: "id dan nama wajib diisi" });
    const statusSah = await statusAnggotaSah(b.status_id);
    const cols = ["id"], vals = [b.id], ph = ["$1"];
    let i = 2;
    for (const [k, col] of Object.entries(colMap)) {
      if (!(k in b)) continue;
      cols.push(col);
      vals.push(col === "member_status_id" ? statusSah : nilaiKolom(col, b[k]));
      ph.push(`$${i++}`);
    }
    await pool.query(
      `INSERT INTO members (${cols.join(",")}) VALUES (${ph.join(",")})`, vals);
    const { rows } = await pool.query("SELECT * FROM v_members WHERE id=$1", [b.id]);
    res.status(201).json(toClient(rows[0]));
  } catch (err) {
    console.error(err);
    res.status(err.code === "23505" ? 409 : 500)
       .json({ error: err.code === "23505" ? "ID anggota sudah terpakai" : "Gagal menyimpan anggota" });
  }
});

app.put("/api/members/:id", async (req, res) => {
  try {
    const b = req.body, sets = [], vals = [];
    const statusSah = await statusAnggotaSah(b.status_id);
    let i = 1;
    for (const [k, col] of Object.entries(colMap)) {
      if (!(k in b)) continue;
      sets.push(`${col}=$${i++}`);
      vals.push(col === "member_status_id" ? statusSah : nilaiKolom(col, b[k]));
    }
    if (!sets.length) return res.status(400).json({ error: "Tidak ada perubahan" });
    vals.push(req.params.id);
    const r = await pool.query(
      `UPDATE members SET ${sets.join(",")} WHERE id=$${i}`, vals);
    if (!r.rowCount) return res.status(404).json({ error: "Anggota tidak ditemukan" });
    const { rows } = await pool.query("SELECT * FROM v_members WHERE id=$1", [req.params.id]);
    res.json(toClient(rows[0]));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal memperbarui anggota") });
  }
});

app.delete("/api/members/:id", async (req, res) => {
  try {
    const r = await pool.query("DELETE FROM members WHERE id=$1", [req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Anggota tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal menghapus anggota") });
  }
});

/* ---------- Keluarga ---------- */
app.post("/api/families", async (req, res) => {
  const b = req.body;
  try {
    await pool.query(
      `INSERT INTO member_families
         (family_id, member_id, child_member_id, child_name, gender, child_birthday,
          last_education, occupation, mobile_phone, member_status_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [b.family_id, b.head_id, kosongJadiNull(b.member_id), b.child_name,
       kosongJadiNull(b.gender), kosongJadiNull(b.birthday), kosongJadiNull(b.edu),
       kosongJadiNull(b.occ), kosongJadiNull(b.mobile), await statusAnggotaSah(b.status_id)]);
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal menyimpan data keluarga") });
  }
});

app.delete("/api/families/:id", async (req, res) => {
  try {
    const r = await pool.query("DELETE FROM member_families WHERE family_id=$1", [req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Data keluarga tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal menghapus data keluarga") });
  }
});

/* Helper resolve department id (support id atau free text nama departemen) */
async function resolveDepartmentId(deptIdOrName, deptNameField) {
  let name = (deptNameField || "").trim();
  let id = Number.isInteger(+deptIdOrName) && +deptIdOrName > 0 ? +deptIdOrName : null;
  if (!id && typeof deptIdOrName === "string" && deptIdOrName.trim()) {
    name = deptIdOrName.trim();
  }
  if (id) {
    const chk = await pool.query("SELECT department_id FROM departments WHERE department_id = $1", [id]);
    if (chk.rows.length) return id;
  }
  if (name) {
    const existing = await pool.query(
      "SELECT department_id FROM departments WHERE LOWER(department_name) = LOWER($1) LIMIT 1",
      [name]
    );
    if (existing.rows.length) return existing.rows[0].department_id;
    const nextIdRes = await pool.query("SELECT COALESCE(MAX(department_id), 0) + 1 AS next_id FROM departments");
    const nextId = nextIdRes.rows[0].next_id;
    await pool.query(
      "INSERT INTO departments (department_id, department_name, level, status) VALUES ($1, $2, 'bidang', 'Aktif')",
      [nextId, name]
    );
    return nextId;
  }
  return id;
}

/* ---------- Pelayanan ---------- */
app.post("/api/ministry", async (req, res) => {
  const b = req.body;
  try {
    const deptId = await resolveDepartmentId(b.department_id, b.department_name);
    if (!deptId) {
      return res.status(400).json({ error: "Bidang / Departemen wajib diisi" });
    }
    const r = await pool.query(
      `INSERT INTO ministry
         (member_id, department_id, title_id, period_start, period_end, doc_number, doc_date, remarks)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING ministry_id`,
      [b.member_id, deptId, b.title_id || null, b.period_start || null,
       b.period_end || null, b.doc_number || null, b.doc_date || null, b.remarks || null]);
    res.json({ id: r.rows[0].ministry_id, department_id: deptId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal menyimpan data pelayanan") });
  }
});

app.put("/api/ministry/:id", async (req, res) => {
  const b = req.body;
  try {
    const deptId = await resolveDepartmentId(b.department_id, b.department_name);
    if (!deptId) {
      return res.status(400).json({ error: "Bidang / Departemen wajib diisi" });
    }
    const r = await pool.query(
      `UPDATE ministry SET member_id=$1, department_id=$2, title_id=$3, period_start=$4,
         period_end=$5, doc_number=$6, doc_date=$7, remarks=$8 WHERE ministry_id=$9`,
      [b.member_id, deptId, b.title_id || null, b.period_start || null,
       b.period_end || null, b.doc_number || null, b.doc_date || null, b.remarks || null,
       req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Data pelayanan tidak ditemukan" });
    res.json({ ok: true, department_id: deptId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal memperbarui data pelayanan") });
  }
});

app.delete("/api/ministry/:id", async (req, res) => {
  try {
    const r = await pool.query("DELETE FROM ministry WHERE ministry_id=$1", [req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Data pelayanan tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal menghapus data pelayanan") });
  }
});

/* ---------- Bidang / Departemen ---------- */
app.post("/api/departments", async (req, res) => {
  try {
    const b = req.body;
    await pool.query(
      `INSERT INTO departments
         (department_id, department_name, kode_unit, level, bpj_type, parent_id, keterangan, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [b.id, b.name, kosongJadiNull(b.kode_unit), b.level || "bidang",
       kosongJadiNull(b.bpj_type), kosongJadiNull(b.parent_id),
       kosongJadiNull(b.keterangan), b.status || "Aktif"]);
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal menyimpan departemen (ID mungkin sudah dipakai)") });
  }
});

app.put("/api/departments/:id", async (req, res) => {
  try {
    const b = req.body;
    const r = await pool.query(
      `UPDATE departments SET department_name=$1, kode_unit=$2, level=$3, bpj_type=$4,
         parent_id=$5, keterangan=$6, status=$7
       WHERE department_id=$8`,
      [b.name, kosongJadiNull(b.kode_unit), b.level || "bidang",
       kosongJadiNull(b.bpj_type), kosongJadiNull(b.parent_id),
       kosongJadiNull(b.keterangan), b.status || "Aktif", req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Departemen tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal memperbarui departemen") });
  }
});

app.delete("/api/departments/:id", async (req, res) => {
  try {
    /* Bidang yang masih menaungi Badan Pelayanan Jemaat tidak boleh dihapus
       begitu saja — anaknya akan menggantung tanpa induk. */
    const anak = await pool.query(
      "SELECT department_name FROM departments WHERE parent_id=$1 ORDER BY kode_unit", [req.params.id]);
    if (anak.rowCount)
      return res.status(409).json({
        error: `Unit ini masih menaungi ${anak.rowCount} Badan Pelayanan Jemaat `
             + `(${anak.rows.slice(0, 4).map((x) => x.department_name).join(", ")}`
             + `${anak.rowCount > 4 ? ", …" : ""}). Hapus atau pindahkan unit di bawahnya lebih dahulu.` });
    const r = await pool.query("DELETE FROM departments WHERE department_id=$1", [req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Departemen tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Departemen tidak dapat dihapus karena masih dipakai pada data pelayanan") });
  }
});

/* ---------- Jabatan ---------- */
app.post("/api/titles", async (req, res) => {
  try {
    await pool.query("INSERT INTO titles (title_id, title_name) VALUES ($1,$2)",
      [req.body.id, req.body.name]);
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal menyimpan jabatan (ID mungkin sudah dipakai)") });
  }
});

app.put("/api/titles/:id", async (req, res) => {
  try {
    const r = await pool.query("UPDATE titles SET title_name=$1 WHERE title_id=$2",
      [req.body.name, req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Jabatan tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal memperbarui jabatan") });
  }
});

app.delete("/api/titles/:id", async (req, res) => {
  try {
    const r = await pool.query("DELETE FROM titles WHERE title_id=$1", [req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Jabatan tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Jabatan tidak dapat dihapus karena masih dipakai pada data pelayanan") });
  }
});

/* ---------- Chart of Accounts ---------- */
const coaCols = (b) => [b.name, b.type, b.category || null, b.classification || "Detail",
  b.normal_balance || null, b.fund_type || null, b.status || "Aktif", b.description || null];

app.post("/api/accounts", async (req, res) => {
  try {
    await pool.query(
      `INSERT INTO chart_of_accounts
         (code, account_name, account_type, category, classification, normal_balance, fund_type, status, description)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [req.body.code, ...coaCols(req.body)]);
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal menyimpan akun (kode mungkin sudah dipakai)") });
  }
});

app.put("/api/accounts/:code", async (req, res) => {
  try {
    const r = await pool.query(
      `UPDATE chart_of_accounts SET account_name=$1, account_type=$2, category=$3,
         classification=$4, normal_balance=$5, fund_type=$6, status=$7, description=$8
       WHERE code=$9`,
      [...coaCols(req.body), req.params.code]);
    if (!r.rowCount) return res.status(404).json({ error: "Akun tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal memperbarui akun") });
  }
});

/* ------------------------------------------------------------
   PENGHAPUSAN AKUN CHART OF ACCOUNTS
   Akun hanya ditolak dihapus pada dua keadaan:
     1. berklasifikasi Header dan masih memiliki akun detail di bawahnya
     2. sudah dipakai oleh jurnal atau transaksi
   Selebihnya, akun Header maupun Detail boleh dihapus. Bila ditolak,
   pesannya menyebut persis di menu mana akun itu dipakai.
   ------------------------------------------------------------ */
const PEMAKAI_AKUN = [
  ["general_journal_lines", "account_code",     "Jurnal Umum"],
  ["opening_balance_lines", "account_code",     "Neraca Pembuka"],
  ["settlement_items",      "account_code",     "Pertanggungjawaban Uang Muka"],
  ["budgets",               "coa_account",      "Anggaran"],
  ["cash_receipts",         "bank_account",     "Penerimaan Tunai (akun kas/bank)"],
  ["cash_receipts",         "income_account",   "Penerimaan Tunai (akun pendapatan)"],
  ["ar_invoices",           "bank_account",     "Penerimaan Dengan Penagihan (akun kas/bank)"],
  ["ar_invoices",           "receivable_account","Penerimaan Dengan Penagihan (akun piutang)"],
  ["cash_expenses",         "bank_account",     "Pengeluaran Tunai (akun kas/bank)"],
  ["cash_expenses",         "expense_account",  "Pengeluaran Tunai (akun beban)"],
  ["ap_invoices",           "bank_account",     "Pengeluaran Dari Penagihan (akun kas/bank)"],
  ["ap_invoices",           "payable_account",  "Pengeluaran Dari Penagihan (akun utang)"],
  ["cash_advances",         "advance_account",  "Pengeluaran Uang Muka (akun uang muka)"],
  ["cash_advances",         "bank_account",     "Pengeluaran Uang Muka (akun kas/bank)"],
  ["advance_settlements",   "return_account",   "Pertanggungjawaban Uang Muka (akun pengembalian)"],
  ["fixed_assets",          "asset_account",    "Daftar Aset Tetap (akun aset)"],
  ["fixed_assets",          "dep_expense_account", "Daftar Aset Tetap (akun biaya penyusutan)"],
  ["fixed_assets",          "accum_dep_account",   "Daftar Aset Tetap (akun akumulasi penyusutan)"],
];

/* Akun anak dari sebuah header: kode yang berawalan sama setelah
   angka nol di belakang dibuang. Contoh 42000 -> 42100, 42200. */
async function anakAkun(kode) {
  const awalan = String(kode).replace(/0+$/, "");
  if (!awalan) return [];
  const r = await pool.query(
    "SELECT code, account_name FROM chart_of_accounts WHERE code <> $1 AND code LIKE $2 ORDER BY code",
    [kode, awalan + "%"]);
  return r.rows;
}

/* Daftar menu yang memakai akun ini, beserta jumlah barisnya */
async function pemakaiAkun(kode) {
  const hasil = [];
  for (const [tabel, kolom, menu] of PEMAKAI_AKUN) {
    try {
      const r = await pool.query(
        `SELECT COUNT(*)::int n FROM ${tabel} WHERE ${kolom} = $1`, [kode]);
      if (r.rows[0].n > 0) hasil.push({ menu, jumlah: r.rows[0].n });
    } catch (e) { /* tabel/kolom belum ada pada basis data lama — lewati */ }
  }
  return hasil;
}

app.get("/api/accounts/:code/usage", async (req, res) => {
  try {
    const anak = await anakAkun(req.params.code);
    const pakai = await pemakaiAkun(req.params.code);
    res.json({ children: anak, usage: pakai });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal memeriksa pemakaian akun") });
  }
});

app.delete("/api/accounts/:code", async (req, res) => {
  try {
    const kode = req.params.code;
    const akun = await pool.query(
      "SELECT code, account_name, classification FROM chart_of_accounts WHERE code=$1", [kode]);
    if (!akun.rowCount) return res.status(404).json({ error: "Akun tidak ditemukan" });
    const a = akun.rows[0];

    /* Syarat 1 — Header yang masih punya akun detail di bawahnya */
    if (String(a.classification) === "Header") {
      const anak = await anakAkun(kode);
      if (anak.length) {
        const contoh = anak.slice(0, 5).map((x) => x.code).join(", ");
        return res.status(409).json({
          error: `Akun ${a.code} — ${a.account_name} berklasifikasi Header dan masih memiliki `
               + `${anak.length} akun detail di bawahnya (${contoh}${anak.length > 5 ? ", …" : ""}). `
               + `Hapus atau pindahkan akun detail tersebut lebih dahulu.` });
      }
    }

    /* Syarat 2 — akun sudah dipakai jurnal atau transaksi */
    const pakai = await pemakaiAkun(kode);
    if (pakai.length) {
      const rinci = pakai.map((p) => `${p.menu} (${p.jumlah} data)`).join("; ");
      return res.status(409).json({
        error: `Akun ${a.code} — ${a.account_name} sudah dipakai sehingga tidak dapat dihapus. `
             + `Dipakai pada: ${rinci}. Hapus atau ubah data tersebut lebih dahulu, `
             + `atau nonaktifkan akun ini bila hanya ingin menyembunyikannya dari daftar pilihan.` });
    }

    const r = await pool.query("DELETE FROM chart_of_accounts WHERE code=$1", [kode]);
    if (!r.rowCount) return res.status(404).json({ error: "Akun tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Akun tidak dapat dihapus") });
  }
});


/* ---------- Aset Tetap ---------- */
const assetCols = (b) => [b.name, b.category, b.source_type, b.location || null,
  b.purchase_date, b.price, b.residual || 0, b.life || null, b.dep_start || null,
  b.method || null, b.condition, b.status || "Aktif", b.photo || null,
  b.legal_number || null, b.legal_doc_name || null, b.legal_doc || null,
  b.description || null, b.asset_account || null, b.dep_expense_account || null,
  b.accum_dep_account || null, !!b.no_dep, b.book_override == null ? null : b.book_override];

app.post("/api/assets", async (req, res) => {
  try {
    await pool.query(
      `INSERT INTO fixed_assets
         (code, asset_name, category, source_type, location, purchase_date, purchase_price,
          residual_value, useful_life, dep_start, dep_method, condition, asset_status, photo,
          legal_number, legal_doc_name, legal_doc, description, asset_account,
          dep_expense_account, accum_dep_account, no_depreciation, book_value_override)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)`,
      [req.body.code, ...assetCols(req.body)]);
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal menyimpan aset (kode mungkin sudah dipakai)") });
  }
});

app.put("/api/assets/:code", async (req, res) => {
  try {
    const r = await pool.query(
      `UPDATE fixed_assets SET asset_name=$1, category=$2, source_type=$3, location=$4,
         purchase_date=$5, purchase_price=$6, residual_value=$7, useful_life=$8, dep_start=$9,
         dep_method=$10, condition=$11, asset_status=$12, photo=$13, legal_number=$14,
         legal_doc_name=$15, legal_doc=$16, description=$17, asset_account=$18,
         dep_expense_account=$19, accum_dep_account=$20, no_depreciation=$21, book_value_override=$22
       WHERE code=$23`,
      [...assetCols(req.body), req.params.code]);
    if (!r.rowCount) return res.status(404).json({ error: "Aset tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal memperbarui aset") });
  }
});

app.delete("/api/assets/:code", async (req, res) => {
  try {
    const r = await pool.query("DELETE FROM fixed_assets WHERE code=$1", [req.params.code]);
    if (!r.rowCount) return res.status(404).json({ error: "Aset tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal menghapus aset") });
  }
});

/* ---------- Customer / Vendor / Donor ---------- */
const contactCols = (b) => [b.name, b.address || null, b.village || null, b.district || null,
  b.city || null, b.province || null, b.country || null, b.postal_code || null, b.phone || null,
  b.email || null, b.website || null, b.npwp || null, b.pic_name || null,
  b.mobile_phone || null, b.remarks || null];

app.post("/api/contacts", async (req, res) => {
  try {
    await pool.query(
      `INSERT INTO contacts
         (contact_type, code, contact_name, address, village, district, city, province, country,
          postal_code, phone, email, website, npwp, pic_name, mobile_phone, remarks)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
      [req.body.type, req.body.code, ...contactCols(req.body)]);
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal menyimpan data (kode mungkin sudah dipakai)") });
  }
});

app.put("/api/contacts/:type/:code", async (req, res) => {
  try {
    const r = await pool.query(
      `UPDATE contacts SET contact_name=$1, address=$2, village=$3, district=$4, city=$5,
         province=$6, country=$7, postal_code=$8, phone=$9, email=$10, website=$11, npwp=$12,
         pic_name=$13, mobile_phone=$14, remarks=$15
       WHERE contact_type=$16 AND code=$17`,
      [...contactCols(req.body), req.params.type, req.params.code]);
    if (!r.rowCount) return res.status(404).json({ error: "Data tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal memperbarui data") });
  }
});

app.delete("/api/contacts/:type/:code", async (req, res) => {
  try {
    const r = await pool.query("DELETE FROM contacts WHERE contact_type=$1 AND code=$2",
      [req.params.type, req.params.code]);
    if (!r.rowCount) return res.status(404).json({ error: "Data tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Data tidak dapat dihapus karena masih dipakai") });
  }
});

/* ---------- Kegiatan ---------- */
app.post("/api/activities", async (req, res) => {
  try {
    await pool.query(
      `INSERT INTO activities (code, activity_name, department, activity_type, description, status)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [req.body.code, req.body.name, req.body.department || null, req.body.type,
       req.body.description || null, req.body.status || "Aktif"]);
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal menyimpan kegiatan (kode mungkin sudah dipakai)") });
  }
});

app.put("/api/activities/:code", async (req, res) => {
  try {
    const r = await pool.query(
      `UPDATE activities SET activity_name=$1, department=$2, activity_type=$3, description=$4, status=$5
       WHERE code=$6`,
      [req.body.name, req.body.department || null, req.body.type,
       req.body.description || null, req.body.status || "Aktif", req.params.code]);
    if (!r.rowCount) return res.status(404).json({ error: "Kegiatan tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal memperbarui kegiatan") });
  }
});

app.delete("/api/activities/:code", async (req, res) => {
  try {
    const r = await pool.query("DELETE FROM activities WHERE code=$1", [req.params.code]);
    if (!r.rowCount) return res.status(404).json({ error: "Kegiatan tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Kegiatan tidak dapat dihapus karena masih dipakai") });
  }
});

/* ---------- Sinode Wilayah ---------- */
app.post("/api/synods", async (req, res) => {
  try {
    const r = await pool.query(
      `INSERT INTO synods (synod_name, address, phone, fax, email)
       VALUES ($1,$2,$3,$4,$5) RETURNING synod_id`,
      [req.body.name, req.body.address || null, req.body.phone || null,
       req.body.fax || null, req.body.email || null]);
    res.json({ id: r.rows[0].synod_id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal menyimpan sinode wilayah") });
  }
});

app.put("/api/synods/:id", async (req, res) => {
  try {
    const r = await pool.query(
      `UPDATE synods SET synod_name=$1, address=$2, phone=$3, fax=$4, email=$5 WHERE synod_id=$6`,
      [req.body.name, req.body.address || null, req.body.phone || null,
       req.body.fax || null, req.body.email || null, req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Sinode wilayah tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal memperbarui sinode wilayah") });
  }
});

app.delete("/api/synods/:id", async (req, res) => {
  try {
    const r = await pool.query("DELETE FROM synods WHERE synod_id=$1", [req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Sinode wilayah tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Sinode wilayah tidak dapat dihapus") });
  }
});

/* ---------- Klasis ---------- */
app.post("/api/klasis", async (req, res) => {
  try {
    const r = await pool.query(
      `INSERT INTO klasis (parent_synod, klasis_name, address, phone, fax, email)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING klasis_id`,
      [req.body.synod || null, req.body.name, req.body.address || null,
       req.body.phone || null, req.body.fax || null, req.body.email || null]);
    res.json({ id: r.rows[0].klasis_id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal menyimpan klasis") });
  }
});

app.put("/api/klasis/:id", async (req, res) => {
  try {
    const r = await pool.query(
      `UPDATE klasis SET parent_synod=$1, klasis_name=$2, address=$3, phone=$4, fax=$5, email=$6
       WHERE klasis_id=$7`,
      [req.body.synod || null, req.body.name, req.body.address || null,
       req.body.phone || null, req.body.fax || null, req.body.email || null, req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Klasis tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal memperbarui klasis") });
  }
});

app.delete("/api/klasis/:id", async (req, res) => {
  try {
    const r = await pool.query("DELETE FROM klasis WHERE klasis_id=$1", [req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Klasis tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Klasis tidak dapat dihapus") });
  }
});

/* ---------- Database Gereja ---------- */
const churchCols = (b) => {
  // Flat fields diisi dari tahun terbaru untuk backward compat
  const sy = Array.isArray(b.stats_yearly) ? b.stats_yearly : [];
  const latest = sy.length ? sy.reduce((a, c) => (+c.year > +a.year ? c : a), sy[0]) : null;
  const sm = latest ? (+latest.sidi_m || 0) : (+b.sidi_m || 0);
  const sf = latest ? (+latest.sidi_f || 0) : (+b.sidi_f || 0);
  const bm = latest ? (+latest.bapt_m || 0) : (+b.bapt_m || 0);
  const bf = latest ? (+latest.bapt_f || 0) : (+b.bapt_f || 0);
  return [b.klasis || null, b.photo || null, b.name, b.address || null, b.phone || null,
    b.fax || null, b.email || null, b.latitude || null, b.longitude || null, b.inst_date || null,
    sm, sf, bm, bf, JSON.stringify(sy)];
};

app.post("/api/churches", async (req, res) => {
  try {
    const r = await pool.query(
      `INSERT INTO churches (klasis, photo, church_name, address, phone, fax, email, latitude, longitude, institution_date,
         sidi_male, sidi_female, baptism_male, baptism_female, stats_yearly)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING church_id`,
      churchCols(req.body));
    res.json({ id: r.rows[0].church_id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal menyimpan gereja") });
  }
});

app.put("/api/churches/:id", async (req, res) => {
  try {
    const r = await pool.query(
      `UPDATE churches SET klasis=$1, photo=$2, church_name=$3, address=$4, phone=$5, fax=$6, email=$7,
         latitude=$8, longitude=$9, institution_date=$10, sidi_male=$11, sidi_female=$12, baptism_male=$13, baptism_female=$14,
         stats_yearly=$15
       WHERE church_id=$16`,
      [...churchCols(req.body), req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Gereja tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal memperbarui gereja") });
  }
});

app.delete("/api/churches/:id", async (req, res) => {
  try {
    const r = await pool.query("DELETE FROM churches WHERE church_id=$1", [req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Gereja tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gereja tidak dapat dihapus") });
  }
});

/* ---------- Database Pendeta ---------- */
const pastorCols = (b) => [b.photo || null, b.name, b.gender || null, b.blood || null,
  b.university || null, b.edu || null, b.ktp || null, b.address || null, b.church || null,
  b.birthday || null, b.birth_city || null, b.ethnic || null, b.email || null, b.phone || null,
  b.elder_date || null, b.elder_church || null, b.pastor_date || null, b.pastor_church || null,
  b.emeritus_date || null, b.termination_date || null, b.death_date || null,
  b.status || "Aktif", b.notes || null];

app.post("/api/pastors", async (req, res) => {
  try {
    const next = await pool.query("SELECT COALESCE(MAX(pastor_id),0)+1 AS id FROM pastors");
    const id = req.body.id || next.rows[0].id;
    await pool.query(
      `INSERT INTO pastors (pastor_id, photo, pastor_name, gender, blood_type, university,
         last_education, ktp, address, church, birthday, birth_city, ethnic, email, phone,
         elder_date, elder_church, pastor_date, pastor_church, emeritus_date, termination_date,
         death_date, status, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24)`,
      [id, ...pastorCols(req.body)]);
    res.json({ id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal menyimpan pendeta") });
  }
});

app.put("/api/pastors/:id", async (req, res) => {
  try {
    const r = await pool.query(
      `UPDATE pastors SET photo=$1, pastor_name=$2, gender=$3, blood_type=$4, university=$5,
         last_education=$6, ktp=$7, address=$8, church=$9, birthday=$10, birth_city=$11,
         ethnic=$12, email=$13, phone=$14, elder_date=$15, elder_church=$16, pastor_date=$17,
         pastor_church=$18, emeritus_date=$19, termination_date=$20, death_date=$21,
         status=$22, notes=$23
       WHERE pastor_id=$24`,
      [...pastorCols(req.body), req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Pendeta tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal memperbarui pendeta") });
  }
});

app.delete("/api/pastors/:id", async (req, res) => {
  try {
    const r = await pool.query("DELETE FROM pastors WHERE pastor_id=$1", [req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Pendeta tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Pendeta tidak dapat dihapus") });
  }
});

/* Hubungan keluarga pendeta */
app.post("/api/pastor-families", async (req, res) => {
  try {
    const r = await pool.query(
      `INSERT INTO pastor_families (pastor_id, fam_name, relation, birthday, occupation)
       VALUES ($1,$2,$3,$4,$5) RETURNING pf_id`,
      [req.body.pastor_id, req.body.name, req.body.relation || null,
       req.body.birthday || null, req.body.occupation || null]);
    res.json({ id: r.rows[0].pf_id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal menyimpan hubungan keluarga") });
  }
});

app.delete("/api/pastor-families/:id", async (req, res) => {
  try {
    const r = await pool.query("DELETE FROM pastor_families WHERE pf_id=$1", [req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Data tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal menghapus hubungan keluarga") });
  }
});

/* Penugasan pelayanan pendeta */
app.post("/api/pastor-assignments", async (req, res) => {
  try {
    const r = await pool.query(
      `INSERT INTO pastor_assignments (pastor_id, church, title, notes, doc_number, doc_date, period_start, period_end)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING pa_id`,
      [req.body.pastor_id, req.body.church || null, req.body.title || null, req.body.notes || null,
       req.body.doc_number || null, req.body.doc_date || null,
       req.body.period_start || null, req.body.period_end || null]);
    res.json({ id: r.rows[0].pa_id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal menyimpan penugasan") });
  }
});

app.delete("/api/pastor-assignments/:id", async (req, res) => {
  try {
    const r = await pool.query("DELETE FROM pastor_assignments WHERE pa_id=$1", [req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Data tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal menghapus penugasan") });
  }
});

/* ---------- Anggaran ---------- */
app.post("/api/budgets", async (req, res) => {
  try {
    const r = await pool.query(
      `INSERT INTO budgets (budget_type, activity_code, activity_name, fiscal_year, budget_prev, budget_cur, realization, coa_account, department, notes, status, submitted_by, approved_by, approval_date)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING budget_id`,
      [req.body.type, req.body.code, req.body.name, req.body.year || "2025-2026",
       req.body.budget_prev || 0, req.body.budget_cur || 0, req.body.realization || 0,
       req.body.coa || null, req.body.department || null, req.body.notes || null, req.body.status || "Draft",
       req.body.submitted_by || null, req.body.approved_by || null, req.body.approval_date || null]);
    res.json({ id: r.rows[0].budget_id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal menyimpan anggaran") });
  }
});

app.put("/api/budgets/:id", async (req, res) => {
  try {
    const r = await pool.query(
      `UPDATE budgets SET budget_type=$1, activity_code=$2, activity_name=$3, fiscal_year=$4,
         budget_prev=$5, budget_cur=$6, realization=$7, coa_account=$8, department=$9, notes=$10, status=$11,
         submitted_by=$12, approved_by=$13, approval_date=$14
       WHERE budget_id=$15`,
      [req.body.type, req.body.code, req.body.name, req.body.year || "2025-2026",
       req.body.budget_prev || 0, req.body.budget_cur || 0, req.body.realization || 0,
       req.body.coa || null, req.body.department || null, req.body.notes || null, req.body.status || "Draft",
       req.body.submitted_by || null, req.body.approved_by || null, req.body.approval_date || null, req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Anggaran tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal memperbarui anggaran") });
  }
});

app.delete("/api/budgets/:id", async (req, res) => {
  try {
    const r = await pool.query("DELETE FROM budgets WHERE budget_id=$1", [req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Anggaran tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Anggaran tidak dapat dihapus") });
  }
});

/* ------------------------------------------------------------
   Workflow JSONB: semua field yang dikirim frontend di luar kolom
   inti (rantai approver, tahap pembayaran, draft baris jurnal,
   alasan penolakan, tanggal persetujuan, dsb.) disimpan utuh ke
   kolom workflow agar tidak ada data input yang hilang.
   ------------------------------------------------------------ */
function wfOf(b, coreKeys) {
  const skip = new Set([...coreKeys, "id", "items", "workflow"]);
  const wf = {};
  for (const k of Object.keys(b || {})) if (!skip.has(k)) wf[k] = b[k];
  return JSON.stringify(wf);
}
/* Gabungkan workflow JSONB kembali ke bentuk klien (kolom inti menang) */
const withWf = (r, core) => ({ ...(r.workflow || {}), ...core });

/* ---------- Penerimaan Tunai ---------- */
const RECEIPT_CORE = ["date","doc","code","fund","customer","bank","amount","ref","desc","income_account","status","approved_by"];
const receiptCols = (b) => [b.date, b.doc, b.code, b.fund || "Dana tanpa pembatasan",
  b.customer || null, b.bank, b.amount || 0, b.ref || null, b.desc || null,
  b.income_account || null, b.status || "Draft", b.approved_by || null, wfOf(b, RECEIPT_CORE)];

app.post("/api/cash-receipts", async (req, res) => {
  { const eL = cekPanjang("cash_receipts", PETA_FIELD.cash_receipts, req.body);
    if (eL) return res.status(400).json({ error: eL }); }
  try {
    const r = await pool.query(
      `INSERT INTO cash_receipts (receipt_date, doc_number, activity_code, fund_type, customer,
         bank_account, amount, reference, description, income_account, status, approved_by, workflow)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING receipt_id`,
      receiptCols(req.body));
    res.json({ id: r.rows[0].receipt_id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal menyimpan penerimaan tunai") });
  }
});

app.put("/api/cash-receipts/:id", async (req, res) => {
  { const eL = cekPanjang("cash_receipts", PETA_FIELD.cash_receipts, req.body);
    if (eL) return res.status(400).json({ error: eL }); }
  try {
    const r = await pool.query(
      `UPDATE cash_receipts SET receipt_date=$1, doc_number=$2, activity_code=$3, fund_type=$4,
         customer=$5, bank_account=$6, amount=$7, reference=$8, description=$9, income_account=$10,
         status=$11, approved_by=$12, workflow=$13
       WHERE receipt_id=$14`,
      [...receiptCols(req.body), req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Penerimaan tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal memperbarui penerimaan tunai") });
  }
});

app.delete("/api/cash-receipts/:id", async (req, res) => {
  try {
    const r = await pool.query("DELETE FROM cash_receipts WHERE receipt_id=$1", [req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Penerimaan tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Penerimaan tidak dapat dihapus") });
  }
});

/* ---------- Penerimaan Dengan Penagihan ---------- */
const INVOICE_CORE = ["date","number","form","ref","customer","department","fund","budget_acc",
  "receivable_acc","bank","due","pay_status","paid_date","amount","approved_by","status","source","code","desc"];
const invoiceCols = (b) => [b.date, b.number, b.form || null, b.ref || null, b.customer,
  b.department || null, b.fund || null, b.budget_acc || null, b.receivable_acc || null, b.bank,
  b.due || null, b.pay_status || "Belum Lunas", b.paid_date || null, b.amount || 0,
  b.approved_by || null, b.status || "Draft", b.source || "Input Manual",
  b.code || null, b.desc || null, wfOf(b, INVOICE_CORE)];

app.post("/api/ar-invoices", async (req, res) => {
  { const eL = cekPanjang("ar_invoices", PETA_FIELD.ar_invoices, req.body);
    if (eL) return res.status(400).json({ error: eL }); }
  try {
    const r = await pool.query(
      `INSERT INTO ar_invoices (invoice_date, invoice_number, form_number, reference, customer,
         department, fund_type, budget_account, receivable_account, bank_account, due_date,
         payment_status, paid_date, amount, approved_by, status, source, activity_code, description, workflow)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20) RETURNING invoice_id`,
      invoiceCols(req.body));
    res.json({ id: r.rows[0].invoice_id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal menyimpan invoice") });
  }
});

app.put("/api/ar-invoices/:id", async (req, res) => {
  { const eL = cekPanjang("ar_invoices", PETA_FIELD.ar_invoices, req.body);
    if (eL) return res.status(400).json({ error: eL }); }
  try {
    const r = await pool.query(
      `UPDATE ar_invoices SET invoice_date=$1, invoice_number=$2, form_number=$3, reference=$4,
         customer=$5, department=$6, fund_type=$7, budget_account=$8, receivable_account=$9,
         bank_account=$10, due_date=$11, payment_status=$12, paid_date=$13, amount=$14,
         approved_by=$15, status=$16, source=$17, activity_code=$18, description=$19, workflow=$20
       WHERE invoice_id=$21`,
      [...invoiceCols(req.body), req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Invoice tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal memperbarui invoice") });
  }
});

app.delete("/api/ar-invoices/:id", async (req, res) => {
  try {
    const r = await pool.query("DELETE FROM ar_invoices WHERE invoice_id=$1", [req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Invoice tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Invoice tidak dapat dihapus") });
  }
});

/* ---------- Approval Jurnal ---------- */
const JAPPR_CORE = ["ref","type","desc","amount","department","needed","got","approver","status","submit_date","reject_reason"];
const jApprovalCols = (b) => [b.ref, b.type || "Penerimaan", b.desc || null, b.amount || 0,
  b.department || null, b.needed || 1, b.got || 0, b.approver || null,
  b.status || "Menunggu", b.submit_date || dOnly(new Date()), b.reject_reason || null,
  wfOf(b, JAPPR_CORE)];

app.post("/api/journal-approvals", async (req, res) => {
  try {
    const r = await pool.query(
      `INSERT INTO journal_approvals (ref_no, approval_type, description, amount, department,
         approvals_needed, approvals_got, approver, status, submit_date, reject_reason, workflow)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING approval_id`,
      jApprovalCols(req.body));
    res.json({ id: r.rows[0].approval_id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal menyimpan pengajuan jurnal") });
  }
});

app.put("/api/journal-approvals/:id", async (req, res) => {
  try {
    const r = await pool.query(
      `UPDATE journal_approvals SET ref_no=$1, approval_type=$2, description=$3, amount=$4,
         department=$5, approvals_needed=$6, approvals_got=$7, approver=$8, status=$9,
         submit_date=$10, reject_reason=$11, workflow=$12 WHERE approval_id=$13`,
      [...jApprovalCols(req.body), req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Pengajuan tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal memperbarui pengajuan jurnal") });
  }
});

app.delete("/api/journal-approvals/:id", async (req, res) => {
  try {
    const r = await pool.query("DELETE FROM journal_approvals WHERE approval_id=$1", [req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Pengajuan tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Pengajuan tidak dapat dihapus") });
  }
});

/* ---------- Pengeluaran Uang Muka ---------- */
const ADVANCE_CORE = ["date","form","department","code","program","pic","tor","method","pay_date",
  "bank_info","adv_account","bank","amount","settlement","approved_by","status","notes"];
const advanceCols = (b) => [b.date, b.form, b.department || null, b.code || null, b.program || null,
  b.pic || null, b.tor || null, b.method || "transfer", b.pay_date || null, b.bank_info || null,
  b.adv_account || null, b.bank || null, b.amount || 0, b.settlement || null,
  b.approved_by || null, b.status || "Draft", b.notes || null, wfOf(b, ADVANCE_CORE)];

async function saveAdvanceItems(advanceId, items) {
  await pool.query("DELETE FROM cash_advance_items WHERE advance_id=$1", [advanceId]);
  const list = items || [];
  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    await pool.query(
      `INSERT INTO cash_advance_items (advance_id, description, unit, unit_price, line_no)
       VALUES ($1,$2,$3,$4,$5)`,
      [advanceId, it.desc, it.unit || 1, it.price || 0, i + 1]);
  }
}

app.post("/api/cash-advances", async (req, res) => {
  { const eL = cekPanjang("cash_advances", PETA_FIELD.cash_advances, req.body);
    if (eL) return res.status(400).json({ error: eL }); }
  try {
    const obErr = await journalDateError(req.body.journal_date);
    if (obErr) return res.status(400).json({ error: obErr });
    const r = await pool.query(
      `INSERT INTO cash_advances (advance_date, form_number, department, activity_code, program, pic,
         tor_reference, payment_method, payment_date, bank_info, advance_account, bank_account, amount,
         settlement_no, approved_by, status, notes, workflow)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) RETURNING advance_id`,
      advanceCols(req.body));
    await saveAdvanceItems(r.rows[0].advance_id, req.body.items);
    res.json({ id: r.rows[0].advance_id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal menyimpan uang muka") });
  }
});

app.put("/api/cash-advances/:id", async (req, res) => {
  { const eL = cekPanjang("cash_advances", PETA_FIELD.cash_advances, req.body);
    if (eL) return res.status(400).json({ error: eL }); }
  try {
    const obErr = await journalDateError(req.body.journal_date);
    if (obErr) return res.status(400).json({ error: obErr });
    const r = await pool.query(
      `UPDATE cash_advances SET advance_date=$1, form_number=$2, department=$3, activity_code=$4,
         program=$5, pic=$6, tor_reference=$7, payment_method=$8, payment_date=$9, bank_info=$10,
         advance_account=$11, bank_account=$12, amount=$13, settlement_no=$14, approved_by=$15, status=$16,
         notes=$17, workflow=$18
       WHERE advance_id=$19`,
      [...advanceCols(req.body), req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Uang muka tidak ditemukan" });
    await saveAdvanceItems(req.params.id, req.body.items);
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal memperbarui uang muka") });
  }
});

app.delete("/api/cash-advances/:id", async (req, res) => {
  try {
    const r = await pool.query("DELETE FROM cash_advances WHERE advance_id=$1", [req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Uang muka tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Uang muka tidak dapat dihapus") });
  }
});

/* ---------- Pertanggungjawaban Uang Muka ---------- */
const SETTLE_CORE = ["date","form","advance_form","department","code","program","pic","ref_tor",
  "advance_amount","actual_amount","advance_sub_date","settle_sub_date","return_amount","return_date",
  "return_method","return_account","requester_name","requester_status","checker_name","checker_status",
  "approver_name","approver_status","finance_name","finance_status","status"];
const settlementCols = (b) => [b.date, b.form, b.advance_form, b.department || null, b.code || null,
  b.program || null, b.pic || null, b.ref_tor || null, b.advance_amount || 0, b.actual_amount || 0,
  b.advance_sub_date || null, b.settle_sub_date || null, b.return_amount || 0, b.return_date || null,
  b.return_method || null, b.return_account || null,
  b.requester_name || null, b.requester_status || "Diajukan", b.checker_name || null, b.checker_status || null,
  b.approver_name || null, b.approver_status || null, b.finance_name || null, b.finance_status || null,
  b.status || "Draft", wfOf(b, SETTLE_CORE)];

async function saveSettlementItems(client, sid, items) {
  await client.query("DELETE FROM settlement_items WHERE settlement_id=$1", [sid]);
  let ln = 1;
  for (const it of (items || [])) {
    await client.query(
      "INSERT INTO settlement_items (settlement_id, account_code, description, amount, line_no) VALUES ($1,$2,$3,$4,$5)",
      [sid, it.account || null, it.desc, it.amount || 0, ln++]);
  }
}

app.post("/api/settlements", async (req, res) => {
  { const eL = cekPanjang("advance_settlements", PETA_FIELD.advance_settlements, req.body);
    if (eL) return res.status(400).json({ error: eL }); }
  const obErr0 = await journalDateError(req.body.journal_date);
  if (obErr0) return res.status(400).json({ error: obErr0 });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const r = await client.query(
      `INSERT INTO advance_settlements (settle_date, form_number, advance_form, department, activity_code,
         program, pic, reference_tor, advance_amount, actual_amount, advance_sub_date, settle_sub_date,
         return_amount, return_date, return_method, return_account,
         requester_name, requester_status, checker_name, checker_status,
         approver_name, approver_status, finance_name, finance_status, status, workflow)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26)
       RETURNING settlement_id`,
      settlementCols(req.body));
    await saveSettlementItems(client, r.rows[0].settlement_id, req.body.items);
    await client.query("COMMIT");
    res.json({ id: r.rows[0].settlement_id });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal menyimpan pertanggungjawaban") });
  } finally { client.release(); }
});

app.put("/api/settlements/:id", async (req, res) => {
  { const eL = cekPanjang("advance_settlements", PETA_FIELD.advance_settlements, req.body);
    if (eL) return res.status(400).json({ error: eL }); }
  const obErr0 = await journalDateError(req.body.journal_date);
  if (obErr0) return res.status(400).json({ error: obErr0 });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const r = await client.query(
      `UPDATE advance_settlements SET settle_date=$1, form_number=$2, advance_form=$3, department=$4,
         activity_code=$5, program=$6, pic=$7, reference_tor=$8, advance_amount=$9, actual_amount=$10,
         advance_sub_date=$11, settle_sub_date=$12, return_amount=$13, return_date=$14, return_method=$15,
         return_account=$16, requester_name=$17, requester_status=$18, checker_name=$19, checker_status=$20,
         approver_name=$21, approver_status=$22, finance_name=$23, finance_status=$24, status=$25, workflow=$26
       WHERE settlement_id=$27`,
      [...settlementCols(req.body), req.params.id]);
    if (!r.rowCount) { await client.query("ROLLBACK"); return res.status(404).json({ error: "Pertanggungjawaban tidak ditemukan" }); }
    await saveSettlementItems(client, req.params.id, req.body.items);
    await client.query("COMMIT");
    res.json({ ok: true });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal memperbarui pertanggungjawaban") });
  } finally { client.release(); }
});

app.delete("/api/settlements/:id", async (req, res) => {
  try {
    const r = await pool.query("DELETE FROM advance_settlements WHERE settlement_id=$1", [req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Pertanggungjawaban tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Pertanggungjawaban tidak dapat dihapus") });
  }
});

/* ---------- Pengeluaran Tunai ---------- */
const EXPENSE_CORE = ["date","doc","ref","department","code","category","fund","vendor",
  "expense_account","bank","amount","desc","status","approved_by"];
const expenseCols = (b) => [b.date, b.doc, b.ref || null, b.department || null, b.code,
  b.category || null, b.fund || "Dana tanpa pembatasan", b.vendor || null, b.expense_account,
  b.bank, b.amount || 0, b.desc || null, b.status || "Draft", b.approved_by || null,
  wfOf(b, EXPENSE_CORE)];

app.post("/api/cash-expenses", async (req, res) => {
  { const eL = cekPanjang("cash_expenses", PETA_FIELD.cash_expenses, req.body);
    if (eL) return res.status(400).json({ error: eL }); }
  try {
    const obErr = await journalDateError(req.body.journal_date);
    if (obErr) return res.status(400).json({ error: obErr });
    const r = await pool.query(
      `INSERT INTO cash_expenses (expense_date, doc_number, reference, department, activity_code,
         category, fund_type, vendor, expense_account, bank_account, amount, description, status, approved_by, workflow)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING expense_id`,
      expenseCols(req.body));
    res.json({ id: r.rows[0].expense_id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal menyimpan pengeluaran tunai") });
  }
});

app.put("/api/cash-expenses/:id", async (req, res) => {
  { const eL = cekPanjang("cash_expenses", PETA_FIELD.cash_expenses, req.body);
    if (eL) return res.status(400).json({ error: eL }); }
  try {
    const obErr = await journalDateError(req.body.journal_date);
    if (obErr) return res.status(400).json({ error: obErr });
    const r = await pool.query(
      `UPDATE cash_expenses SET expense_date=$1, doc_number=$2, reference=$3, department=$4,
         activity_code=$5, category=$6, fund_type=$7, vendor=$8, expense_account=$9, bank_account=$10,
         amount=$11, description=$12, status=$13, approved_by=$14, workflow=$15 WHERE expense_id=$16`,
      [...expenseCols(req.body), req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Pengeluaran tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal memperbarui pengeluaran tunai") });
  }
});

app.delete("/api/cash-expenses/:id", async (req, res) => {
  try {
    const r = await pool.query("DELETE FROM cash_expenses WHERE expense_id=$1", [req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Pengeluaran tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Pengeluaran tidak dapat dihapus") });
  }
});

/* ---------- Pengeluaran Dengan Penagihan (AP) ---------- */
const AP_CORE = ["date","number","form","ref","vendor","department","fund","budget_acc","payable_acc",
  "bank","due","pay_status","paid_date","amount","approved_by","status","source",
  "desc","method","pay_date_plan","bank_info"];
const apCols = (b) => [b.date, b.number, b.form || null, b.ref || null, b.vendor || null,
  b.department || null, b.fund || null, b.budget_acc || null, b.payable_acc, b.bank || null,
  b.due || null, b.pay_status || "Belum Lunas", b.paid_date || null, b.amount || 0,
  b.approved_by || null, b.status || "Draft", b.source || "Input Manual",
  b.desc || null, b.method || null, b.pay_date_plan || null, b.bank_info || null, wfOf(b, AP_CORE)];

async function saveApItems(client, apId, items) {
  await client.query("DELETE FROM ap_invoice_items WHERE ap_id=$1", [apId]);
  let ln = 1;
  for (const it of (items || [])) {
    await client.query(
      "INSERT INTO ap_invoice_items (ap_id, description, unit, qty, unit_price, line_no) VALUES ($1,$2,$3,$4,$5,$6)",
      [apId, it.desc, it.unit || null, it.qty || 1, it.price || 0, ln++]);
  }
}

app.post("/api/ap-invoices", async (req, res) => {
  { const eL = cekPanjang("ap_invoices", PETA_FIELD.ap_invoices, req.body);
    if (eL) return res.status(400).json({ error: eL }); }
  for (const d of [req.body.journal_date, req.body.payj_date]) {
    const e = await journalDateError(d);
    if (e) return res.status(400).json({ error: e });
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const r = await client.query(
      `INSERT INTO ap_invoices (invoice_date, invoice_number, form_number, reference, vendor,
         department, fund_type, budget_account, payable_account, bank_account, due_date,
         payment_status, paid_date, amount, approved_by, status, source,
         description, payment_method, pay_date_plan, bank_info, workflow)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22) RETURNING ap_id`,
      apCols(req.body));
    await saveApItems(client, r.rows[0].ap_id, req.body.items);
    await client.query("COMMIT");
    res.json({ id: r.rows[0].ap_id });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal menyimpan invoice pengeluaran") });
  } finally { client.release(); }
});

app.put("/api/ap-invoices/:id", async (req, res) => {
  { const eL = cekPanjang("ap_invoices", PETA_FIELD.ap_invoices, req.body);
    if (eL) return res.status(400).json({ error: eL }); }
  for (const d of [req.body.journal_date, req.body.payj_date]) {
    const e = await journalDateError(d);
    if (e) return res.status(400).json({ error: e });
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const r = await client.query(
      `UPDATE ap_invoices SET invoice_date=$1, invoice_number=$2, form_number=$3, reference=$4, vendor=$5,
         department=$6, fund_type=$7, budget_account=$8, payable_account=$9, bank_account=$10, due_date=$11,
         payment_status=$12, paid_date=$13, amount=$14, approved_by=$15, status=$16, source=$17,
         description=$18, payment_method=$19, pay_date_plan=$20, bank_info=$21, workflow=$22
       WHERE ap_id=$23`,
      [...apCols(req.body), req.params.id]);
    if (!r.rowCount) { await client.query("ROLLBACK"); return res.status(404).json({ error: "Invoice tidak ditemukan" }); }
    await saveApItems(client, req.params.id, req.body.items);
    await client.query("COMMIT");
    res.json({ ok: true });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal memperbarui invoice pengeluaran") });
  } finally { client.release(); }
});

app.delete("/api/ap-invoices/:id", async (req, res) => {
  try {
    const r = await pool.query("DELETE FROM ap_invoices WHERE ap_id=$1", [req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Invoice tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Invoice tidak dapat dihapus") });
  }
});

/* ---------- Neraca Pembuka (Opening Balance) ---------- */
app.put("/api/opening-balance", async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const b = req.body;
    const h = await client.query("SELECT ob_id FROM opening_balance ORDER BY ob_id LIMIT 1");
    let obId;
    if (h.rows.length) {
      obId = h.rows[0].ob_id;
      await client.query(
        "UPDATE opening_balance SET ob_date=$1, reference=$2, description=$3, status=$4 WHERE ob_id=$5",
        [b.date, b.reference || "OB", b.desc || null, b.status || "Draft", obId]);
    } else {
      const r = await client.query(
        "INSERT INTO opening_balance (ob_date, reference, description, status) VALUES ($1,$2,$3,$4) RETURNING ob_id",
        [b.date, b.reference || "OB", b.desc || null, b.status || "Draft"]);
      obId = r.rows[0].ob_id;
    }
    await client.query("DELETE FROM opening_balance_lines WHERE ob_id=$1", [obId]);
    let ln = 1;
    for (const l of (b.lines || [])) {
      await client.query(
        "INSERT INTO opening_balance_lines (ob_id, account_code, category, debit, credit, note, line_no) VALUES ($1,$2,$3,$4,$5,$6,$7)",
        [obId, l.account, l.category || null, l.debit || 0, l.credit || 0, l.note || null, ln++]);
    }
    await client.query("COMMIT");
    res.json({ id: obId });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(err);
    res.status(500).json({ error: pesanGalatDb(err, "Gagal menyimpan neraca pembuka") });
  } finally { client.release(); }
});

/* ---------- Jurnal Umum (manual) ---------- */
async function saveGjLines(client, gjId, lines) {
  await client.query("DELETE FROM general_journal_lines WHERE gj_id=$1", [gjId]);
  let ln = 1;
  for (const l of (lines || [])) {
    await client.query(
      "INSERT INTO general_journal_lines (gj_id, account_code, debit, credit, memo, line_no) VALUES ($1,$2,$3,$4,$5,$6)",
      [gjId, l.account, l.debit || 0, l.credit || 0, l.memo || null, ln++]);
  }
}
app.post("/api/general-journals", async (req, res) => {
  const obErr = await journalDateError(req.body.date);
  if (obErr) return res.status(400).json({ error: obErr });
  const client = await pool.connect();
  try {
    const b = req.body;
    await client.query("BEGIN");
    const r = await client.query(
      `INSERT INTO general_journals (journal_no, journal_type, journal_date, reference, description,
         status, posted_date, posted_by, origin_ref, origin_module, correction_group, correction_reason, submitted_by, submit_date, approver_name, approver_id, approved_date, reject_reason)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) RETURNING gj_id`,
      [b.no, b.type || "JU", b.date, b.ref || null, b.desc || null,
       b.status || "Draft", b.posted_date || null, b.posted_by || null,
       b.origin_ref || null, b.origin_module || null, b.correction_group || null, b.correction_reason || null, b.submitted_by || null, b.submit_date || null, b.approver_name || null, b.approver_id || null, b.approved_date || null, b.reject_reason || null]);
    await saveGjLines(client, r.rows[0].gj_id, b.lines);
    await client.query("COMMIT");
    res.json({ id: r.rows[0].gj_id });
  } catch (err) { await client.query("ROLLBACK"); console.error(err); res.status(500).json({ error: pesanGalatDb(err, "Gagal menyimpan jurnal umum") }); }
  finally { client.release(); }
});
app.put("/api/general-journals/:id", async (req, res) => {
  const obErr = await journalDateError(req.body.date);
  if (obErr) return res.status(400).json({ error: obErr });
  /* Sekali diposting, status tidak dapat dikembalikan menjadi draft */
  try {
    const lama = await pool.query(
      "SELECT journal_no, status FROM general_journals WHERE gj_id=$1", [req.params.id]);
    if (lama.rowCount && (lama.rows[0].status || "Draft") === "Posted"
        && (req.body.status || "Draft") !== "Posted")
      return res.status(409).json({
        error: `Jurnal ${lama.rows[0].journal_no} sudah diposting sehingga postingnya tidak dapat dibatalkan. `
             + `Terbitkan Jurnal Koreksi untuk membetulkannya.` });
  } catch (e) { /* pemeriksaan gagal — lanjut, kendala tetap dijaga di frontend */ }
  const client = await pool.connect();
  try {
    const b = req.body;
    await client.query("BEGIN");
    const r = await client.query(
      `UPDATE general_journals SET journal_no=$1, journal_type=$2, journal_date=$3, reference=$4,
         description=$5, status=$6, posted_date=$7, posted_by=$8,
         origin_ref=$9, origin_module=$10, correction_group=$11, correction_reason=$12,
         submitted_by=$13, submit_date=$14, approver_name=$15, approver_id=$16,
         approved_date=$17, reject_reason=$18
       WHERE gj_id=$19`,
      [b.no, b.type || "JU", b.date, b.ref || null, b.desc || null,
       b.status || "Draft", b.posted_date || null, b.posted_by || null,
       b.origin_ref || null, b.origin_module || null, b.correction_group || null, b.correction_reason || null, b.submitted_by || null, b.submit_date || null, b.approver_name || null, b.approver_id || null, b.approved_date || null, b.reject_reason || null, req.params.id]);
    if (!r.rowCount) { await client.query("ROLLBACK"); return res.status(404).json({ error: "Jurnal tidak ditemukan" }); }
    await saveGjLines(client, req.params.id, b.lines);
    await client.query("COMMIT");
    res.json({ ok: true });
  } catch (err) { await client.query("ROLLBACK"); console.error(err); res.status(500).json({ error: pesanGalatDb(err, "Gagal memperbarui jurnal umum") }); }
  finally { client.release(); }
});
app.delete("/api/general-journals/:id", async (req, res) => {
  try {
    /* Jurnal yang sudah diposting tidak boleh dihapus — integritas buku dan
       jejak audit dijaga dengan menerbitkan jurnal koreksi, bukan menghapus. */
    const cek = await pool.query(
      "SELECT journal_no, status FROM general_journals WHERE gj_id=$1", [req.params.id]);
    if (!cek.rowCount) return res.status(404).json({ error: "Jurnal tidak ditemukan" });
    if ((cek.rows[0].status || "Draft") === "Posted")
      return res.status(409).json({
        error: `Jurnal ${cek.rows[0].no || cek.rows[0].journal_no} sudah diposting sehingga tidak dapat dihapus. `
             + `Terbitkan Jurnal Koreksi (jurnal balik + jurnal pembetulan) untuk membetulkannya.` });
    const r = await pool.query("DELETE FROM general_journals WHERE gj_id=$1", [req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Jurnal tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) { console.error(err); res.status(500).json({ error: pesanGalatDb(err, "Jurnal tidak dapat dihapus") }); }
});

/* ---------- Setting Pengguna ---------- */
app.put("/api/settings", async (req, res) => {
  try {
    const b = req.body;
    const h = await pool.query("SELECT setting_id FROM org_settings ORDER BY setting_id LIMIT 1");
    const vals = [b.user_code, b.org_name, b.logo || null, b.email, b.phone || null, b.mobile,
      b.address, b.fiscal_start_month || 7, b.ob_date, b.session_timeout || 30, b.activation_date || null];
    if (h.rows.length) {
      await pool.query(`UPDATE org_settings SET user_code=$1, org_name=$2, logo=$3, email=$4, phone=$5,
        mobile=$6, address=$7, fiscal_start_month=$8, ob_date=$9, session_timeout=$10, activation_date=$11
        WHERE setting_id=$12`, [...vals, h.rows[0].setting_id]);
      return res.json({ id: h.rows[0].setting_id });
    }
    const r = await pool.query(`INSERT INTO org_settings (user_code, org_name, logo, email, phone, mobile,
      address, fiscal_start_month, ob_date, session_timeout, activation_date)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING setting_id`, vals);
    res.json({ id: r.rows[0].setting_id });
  } catch (err) { console.error(err); res.status(500).json({ error: pesanGalatDb(err, "Gagal menyimpan pengaturan") }); }
});

/* ---------- Tanda Tangan ---------- */
app.post("/api/signatures", async (req, res) => {
  try {
    const b = req.body;
    const r = await pool.query(
      "INSERT INTO signatures (image, signer_name, position) VALUES ($1,$2,$3) RETURNING sig_id, created_at, updated_at",
      [b.image || "", b.signer_name, b.position]);
    res.json(r.rows[0]);
  } catch (err) { console.error(err); res.status(500).json({ error: pesanGalatDb(err, "Gagal menyimpan tanda tangan") }); }
});
app.put("/api/signatures/:id", async (req, res) => {
  try {
    const b = req.body;
    const r = await pool.query(
      "UPDATE signatures SET image=$1, signer_name=$2, position=$3, updated_at=NOW() WHERE sig_id=$4 RETURNING updated_at",
      [b.image || "", b.signer_name, b.position, req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Tanda tangan tidak ditemukan" });
    res.json(r.rows[0]);
  } catch (err) { console.error(err); res.status(500).json({ error: pesanGalatDb(err, "Gagal memperbarui tanda tangan") }); }
});
app.delete("/api/signatures/:id", async (req, res) => {
  try {
    const r = await pool.query("DELETE FROM signatures WHERE sig_id=$1", [req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Tanda tangan tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) { console.error(err); res.status(500).json({ error: pesanGalatDb(err, "Tanda tangan tidak dapat dihapus") }); }
});

/* ---------- User Management ---------- */

app.post("/api/users", async (req, res) => {
  try {
    const b = req.body;
    if (!b.username || !b.email || !b.full_name || !b.role || !b.password)
      return res.status(400).json({ error: "Username, Email, Nama Lengkap, Peran, dan Password wajib diisi" });
    const checkRole = await pool.query("SELECT 1 FROM roles WHERE name=$1 AND is_active=TRUE", [b.role]);
    if (!checkRole.rowCount) return res.status(400).json({ error: "Peran tidak dikenali" });
    if (String(b.password).length < 8) return res.status(400).json({ error: "Password minimal 8 karakter" });
    const dup = await pool.query("SELECT 1 FROM app_users WHERE LOWER(username)=LOWER($1) OR LOWER(email)=LOWER($2)",
      [b.username, b.email]);
    if (dup.rowCount) return res.status(409).json({ error: "Username atau Email sudah digunakan" });
    const r = await pool.query(`INSERT INTO app_users (username, email, full_name, phone, church_id,
      department_id, role, user_level, password_hash, is_active)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING user_id, created_at, updated_at`,
      [b.username, b.email, b.full_name, b.phone || null, b.church_id || null, b.department_id || null,
       b.role, b.user_level || null, hashPassword(b.password), b.is_active !== false]);
    res.json(r.rows[0]);
  } catch (err) { console.error(err); res.status(500).json({ error: pesanGalatDb(err, "Gagal menyimpan pengguna") }); }
});

app.put("/api/users/:id", async (req, res) => {
  try {
    const b = req.body;
    if (b.role) {
      const checkRole = await pool.query("SELECT 1 FROM roles WHERE name=$1 AND is_active=TRUE", [b.role]);
      if (!checkRole.rowCount) return res.status(400).json({ error: "Peran tidak dikenali" });
    }
    if (b.password && String(b.password).length < 8)
      return res.status(400).json({ error: "Password minimal 8 karakter" });
    const dup = await pool.query(
      "SELECT 1 FROM app_users WHERE (LOWER(username)=LOWER($1) OR LOWER(email)=LOWER($2)) AND user_id<>$3",
      [b.username, b.email, req.params.id]);
    if (dup.rowCount) return res.status(409).json({ error: "Username atau Email sudah digunakan" });
    // Jaga agar selalu ada minimal satu super_admin aktif
    const cur = await pool.query("SELECT role, is_active FROM app_users WHERE user_id=$1", [req.params.id]);
    if (!cur.rowCount) return res.status(404).json({ error: "Pengguna tidak ditemukan" });
    if (cur.rows[0].role === "super_admin" && (b.role !== "super_admin" || b.is_active === false)) {
      const others = await pool.query(
        "SELECT COUNT(*)::int AS n FROM app_users WHERE role='super_admin' AND is_active=TRUE AND user_id<>$1",
        [req.params.id]);
      if (!others.rows[0].n)
        return res.status(400).json({ error: "Minimal harus ada satu Super Admin yang aktif" });
    }
    // Password kosong = tidak diubah
    const sets = [b.username, b.email, b.full_name, b.phone || null, b.church_id || null,
      b.department_id || null, b.role, b.user_level || null, b.is_active !== false, req.params.id];
    if (b.password) {
      await pool.query(`UPDATE app_users SET username=$1, email=$2, full_name=$3, phone=$4, church_id=$5,
        department_id=$6, role=$7, user_level=$8, is_active=$9, password_hash=$11, updated_at=NOW()
        WHERE user_id=$10`, [...sets, hashPassword(b.password)]);
    } else {
      await pool.query(`UPDATE app_users SET username=$1, email=$2, full_name=$3, phone=$4, church_id=$5,
        department_id=$6, role=$7, user_level=$8, is_active=$9, updated_at=NOW() WHERE user_id=$10`, sets);
    }
    const out = await pool.query("SELECT updated_at FROM app_users WHERE user_id=$1", [req.params.id]);
    res.json(out.rows[0]);
  } catch (err) { console.error(err); res.status(500).json({ error: pesanGalatDb(err, "Gagal memperbarui pengguna") }); }
});

app.delete("/api/users/:id", async (req, res) => {
  try {
    const cur = await pool.query("SELECT role FROM app_users WHERE user_id=$1", [req.params.id]);
    if (!cur.rowCount) return res.status(404).json({ error: "Pengguna tidak ditemukan" });
    if (cur.rows[0].role === "super_admin") {
      const others = await pool.query(
        "SELECT COUNT(*)::int AS n FROM app_users WHERE role='super_admin' AND is_active=TRUE AND user_id<>$1",
        [req.params.id]);
      if (!others.rows[0].n)
        return res.status(400).json({ error: "Super Admin terakhir tidak dapat dihapus" });
    }
    await pool.query("DELETE FROM app_users WHERE user_id=$1", [req.params.id]);
    res.json({ ok: true });
  } catch (err) { console.error(err); res.status(500).json({ error: pesanGalatDb(err, "Pengguna tidak dapat dihapus") }); }
});

/* ---------- Role Management (izin bersifat read-only/global) ---------- */
/* Izin boleh dikirim sebagai nama (dipakai frontend) atau perm_id. */
async function idIzin(client, daftar) {
  const masuk = Array.isArray(daftar) ? daftar : [];
  if (!masuk.length) return [];
  const angka = masuk.filter((x) => Number.isInteger(x) || /^\d+$/.test(String(x))).map(Number);
  const nama = masuk.filter((x) => !(Number.isInteger(x) || /^\d+$/.test(String(x))));
  let hasil = [...angka];
  if (nama.length) {
    const q = await client.query("SELECT perm_id FROM permissions WHERE name = ANY($1)", [nama]);
    hasil = hasil.concat(q.rows.map((r) => r.perm_id));
  }
  return [...new Set(hasil)];
}

async function setRolePerms(client, roleId, permIds, callerRole) {
  const isSuperCaller = (callerRole || '').toLowerCase() === 'super_admin';
  if (isSuperCaller) {
    // Superadmin: hapus semua, masukkan ulang dengan set_by_superadmin = TRUE
    await client.query("DELETE FROM role_permissions WHERE role_id=$1", [roleId]);
    for (const pid of (permIds || []))
      await client.query(
        "INSERT INTO role_permissions (role_id, perm_id, set_by_superadmin) VALUES ($1,$2,TRUE) ON CONFLICT DO NOTHING",
        [roleId, pid]);
  } else {
    // Non-superadmin: hanya hapus izin yang TIDAK dikunci oleh superadmin
    await client.query(
      "DELETE FROM role_permissions WHERE role_id=$1 AND set_by_superadmin = FALSE", [roleId]);
    // Ambil izin yang dikunci (tidak boleh dihapus)
    const locked = await client.query(
      "SELECT perm_id FROM role_permissions WHERE role_id=$1 AND set_by_superadmin = TRUE", [roleId]);
    const lockedSet = new Set(locked.rows.map((r) => r.perm_id));
    // Masukkan izin baru yang belum ada (non-locked) dengan set_by_superadmin = FALSE
    for (const pid of (permIds || [])) {
      if (!lockedSet.has(pid)) {
        await client.query(
          "INSERT INTO role_permissions (role_id, perm_id, set_by_superadmin) VALUES ($1,$2,FALSE) ON CONFLICT DO NOTHING",
          [roleId, pid]);
      }
    }
  }
}
app.post("/api/roles", async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const b = req.body;
    if (!b.name) { await client.query("ROLLBACK"); return res.status(400).json({ error: "Nama peran wajib diisi" }); }
    const dup = await client.query("SELECT 1 FROM roles WHERE LOWER(name)=LOWER($1)", [b.name]);
    if (dup.rowCount) { await client.query("ROLLBACK"); return res.status(409).json({ error: "Nama peran sudah digunakan" }); }
    // Admin permission cap: peran baru hanya boleh memiliki izin yang dimiliki role "admin" (kecuali caller super_admin)
    const callerRole = req.user?.role || b.caller_role || '';
    const reqPerms = b.permissions ?? b.perms ?? [];
    if (callerRole.toLowerCase() !== 'super_admin' && reqPerms.length) {
      const adminPermsRes = await client.query(
        `SELECT p.name FROM permissions p JOIN role_permissions rp ON rp.perm_id=p.perm_id JOIN roles r ON r.role_id=rp.role_id WHERE LOWER(r.name)='admin'`);
      const adminPermNames = new Set(adminPermsRes.rows.map(r => r.name));
      const exceeded = reqPerms.filter(p => !adminPermNames.has(p));
      if (exceeded.length) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: `Izin berikut melebihi cakupan role admin: ${exceeded.join(', ')}` });
      }
    }
    const r = await client.query(
      "INSERT INTO roles (name, description, is_system, is_active) VALUES ($1,$2,FALSE,$3) RETURNING role_id, created_at, updated_at",
      [b.name, b.description ?? b.desc ?? null, b.is_active !== false]);
    await setRolePerms(client, r.rows[0].role_id, await idIzin(client, reqPerms), callerRole);
    await client.query("COMMIT");
    res.json(r.rows[0]);
  } catch (err) { await client.query("ROLLBACK"); console.error(err); res.status(500).json({ error: pesanGalatDb(err, "Gagal menyimpan peran") }); }
  finally { client.release(); }
});
app.put("/api/roles/:id", async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const b = req.body;
    const cur = await client.query("SELECT name, is_system FROM roles WHERE role_id=$1", [req.params.id]);
    if (!cur.rowCount) { await client.query("ROLLBACK"); return res.status(404).json({ error: "Peran tidak ditemukan" }); }
    // Peran sistem: nama tidak dapat diubah; super_admin selalu aktif & berizin penuh
    const isSystem = cur.rows[0].is_system;
    const name = isSystem ? cur.rows[0].name : b.name;
    if (cur.rows[0].name === "super_admin" && b.is_active === false) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Peran super_admin tidak dapat dinonaktifkan" });
    }
    // Admin permission cap: peran non-admin/super_admin hanya boleh memiliki izin milik role "admin" (kecuali caller super_admin)
    const callerRole = req.user?.role || b.caller_role || '';
    const reqPerms = b.permissions ?? b.perms ?? [];
    if (callerRole.toLowerCase() !== 'super_admin' && cur.rows[0].name !== 'admin' && cur.rows[0].name !== 'super_admin' && reqPerms.length) {
      const adminPermsRes = await client.query(
        `SELECT p.name FROM permissions p JOIN role_permissions rp ON rp.perm_id=p.perm_id JOIN roles r ON r.role_id=rp.role_id WHERE LOWER(r.name)='admin'`);
      const adminPermNames = new Set(adminPermsRes.rows.map(r => r.name));
      const exceeded = reqPerms.filter(p => !adminPermNames.has(p));
      if (exceeded.length) {
        await client.query("ROLLBACK");
        return res.status(400).json({ error: `Izin berikut melebihi cakupan role admin: ${exceeded.join(', ')}` });
      }
    }
    await client.query("UPDATE roles SET name=$1, description=$2, is_active=$3, updated_at=NOW() WHERE role_id=$4",
      [name, b.description ?? b.desc ?? null, b.is_active !== false, req.params.id]);
    if (cur.rows[0].name !== "super_admin")
      await setRolePerms(client, req.params.id, await idIzin(client, reqPerms), callerRole);
    await client.query("COMMIT");
    const out = await pool.query("SELECT updated_at FROM roles WHERE role_id=$1", [req.params.id]);
    res.json(out.rows[0]);
  } catch (err) { await client.query("ROLLBACK"); console.error(err); res.status(500).json({ error: pesanGalatDb(err, "Gagal memperbarui peran") }); }
  finally { client.release(); }
});
app.delete("/api/roles/:id", async (req, res) => {
  try {
    const cur = await pool.query("SELECT name, is_system FROM roles WHERE role_id=$1", [req.params.id]);
    if (!cur.rowCount) return res.status(404).json({ error: "Peran tidak ditemukan" });
    if (cur.rows[0].is_system) return res.status(400).json({ error: "Peran bawaan sistem tidak dapat dihapus" });
    const used = await pool.query("SELECT COUNT(*)::int AS n FROM app_users WHERE role=$1", [cur.rows[0].name]);
    if (used.rows[0].n)
      return res.status(400).json({ error: `Peran masih dipakai ${used.rows[0].n} pengguna — pindahkan pengguna tersebut terlebih dahulu` });
    await pool.query("DELETE FROM roles WHERE role_id=$1", [req.params.id]);
    res.json({ ok: true });
  } catch (err) { console.error(err); res.status(500).json({ error: pesanGalatDb(err, "Peran tidak dapat dihapus") }); }
});

/* ---------- Audit Logs (APPEND-ONLY) ----------
   Hanya ada endpoint tulis-tambah dan baca. Sengaja TIDAK disediakan
   endpoint PUT/PATCH/DELETE agar jejak audit tidak dapat disunting
   atau dihapus dari dalam aplikasi. */
const AUDIT_ACTIVITIES = ["CREATE","UPDATE","DELETE","LOGIN","LOGOUT","APPROVE","POST","EXPORT","BACKUP","RESTORE"];

app.post("/api/audit-logs", async (req, res) => {
  try {
    const b = req.body;
    const userName = req.user ? (req.user.fullName || req.user.username) : (b.user_name || "System");
    const userId = req.user ? req.user.userId : (b.user_id || null);
    if (!b.table_name || !b.activity)
      return res.status(400).json({ error: "table_name dan activity wajib diisi" });
    if (!AUDIT_ACTIVITIES.includes(b.activity))
      return res.status(400).json({ error: "Jenis aktivitas tidak dikenali" });
    const r = await pool.query(
      `INSERT INTO audit_logs (user_id, user_name, table_name, module, activity,
         record_id, record_label, changes, ip_address, user_agent, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING log_id, occurred_at`,
      [userId, userName, b.table_name, b.module || null, b.activity,
       b.record_id || null, b.record_label || null, JSON.stringify(b.changes || []),
       clientIp(req), req.headers["user-agent"] || null, b.status || "Berhasil"]);
    res.json({ id: Number(r.rows[0].log_id), occurred_at: r.rows[0].occurred_at });
  } catch (err) { console.error(err); res.status(500).json({ error: pesanGalatDb(err, "Gagal mencatat jejak audit") }); }
});

// Jejak audit tidak dapat diubah maupun dihapus — permintaan semacam itu ditolak tegas.
app.put("/api/audit-logs/:id", (_req, res) =>
  res.status(405).json({ error: "Jejak audit bersifat append-only dan tidak dapat diubah" }));
app.delete("/api/audit-logs/:id", (_req, res) =>
  res.status(405).json({ error: "Jejak audit bersifat append-only dan tidak dapat dihapus" }));

/* ---------- Backup & Restore ----------
   Catatan keamanan penting:
   - Berkas backup dienkripsi di SISI KLIEN dengan AES-256-GCM (mode terautentikasi),
     kunci diturunkan dari frasa sandi lewat PBKDF2-SHA256. Server tidak pernah
     menerima frasa sandi maupun data polos, sehingga bocornya server tidak
     membocorkan isi backup.
   - Yang disimpan di sini hanyalah METADATA (nama berkas, ukuran, checksum, dsb).
   - Backup tidak dapat "diubah": hanya dibuat, ditandai rusak, atau dihapus. */
app.post("/api/backups", async (req, res) => {
  try {
    const b = req.body;
    if (!b.file_name || !b.checksum || !b.size_bytes)
      return res.status(400).json({ error: "Metadata backup tidak lengkap" });
    const r = await pool.query(
      `INSERT INTO backups (file_name, created_by, size_bytes, table_count, row_count,
         schema_version, app_version, checksum, cipher, kdf, kind, note)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING backup_id, created_at`,
      [b.file_name, b.created_by, b.size_bytes, b.table_count || 0, b.row_count || 0,
       b.schema_version, b.app_version || null, b.checksum,
       b.cipher || "AES-256-GCM", b.kdf || "PBKDF2-SHA256-210000",
       b.kind || "Manual", b.note || null]);
    res.json({ id: r.rows[0].backup_id, created_at: r.rows[0].created_at });
  } catch (err) { console.error(err); res.status(500).json({ error: pesanGalatDb(err, "Gagal menyimpan metadata backup") }); }
});

app.delete("/api/backups/:id", async (req, res) => {
  try {
    // Soft delete — jejaknya tetap ada demi audit
    const r = await pool.query(
      "UPDATE backups SET status='Dihapus' WHERE backup_id=$1 AND status<>'Dihapus'", [req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Backup tidak ditemukan" });
    res.json({ ok: true });
  } catch (err) { console.error(err); res.status(500).json({ error: pesanGalatDb(err, "Backup tidak dapat dihapus") }); }
});

app.post("/api/restores", async (req, res) => {
  try {
    const b = req.body;
    if (!b.source_file || !b.status)
      return res.status(400).json({ error: "Data restore tidak lengkap" });
    const r = await pool.query(
      `INSERT INTO restore_history (restored_by, source_file, backup_taken, table_count,
         row_count, status, failure_reason)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING restore_id, restored_at`,
      [b.restored_by, b.source_file, b.backup_taken || null, b.table_count || null,
       b.row_count || null, b.status, b.failure_reason || null]);
    res.json({ id: r.rows[0].restore_id, restored_at: r.rows[0].restored_at });
  } catch (err) { console.error(err); res.status(500).json({ error: pesanGalatDb(err, "Gagal mencatat restore") }); }
});

/* ---------- Status Pendeta (master data) ---------- */
app.post("/api/pastor-statuses", async (req, res) => {
  try {
    const name = (req.body.name || "").trim();
    if (!name) return res.status(400).json({ error: "Nama status wajib diisi" });
    const dup = await pool.query("SELECT 1 FROM pastor_statuses WHERE LOWER(name)=LOWER($1)", [name]);
    if (dup.rowCount) return res.status(409).json({ error: "Status dengan nama itu sudah ada" });
    const r = await pool.query(
      "INSERT INTO pastor_statuses (name) VALUES ($1) RETURNING status_id, created_at, updated_at",
      [name]);
    res.json({ id: r.rows[0].status_id, created_at: r.rows[0].created_at, updated_at: r.rows[0].updated_at });
  } catch (e) { console.error(e); res.status(500).json({ error: pesanGalatDb(e, "Gagal menyimpan status") }); }
});
app.put("/api/pastor-statuses/:id", async (req, res) => {
  try {
    const name = (req.body.name || "").trim();
    if (!name) return res.status(400).json({ error: "Nama status wajib diisi" });
    const dup = await pool.query(
      "SELECT 1 FROM pastor_statuses WHERE LOWER(name)=LOWER($1) AND status_id<>$2", [name, req.params.id]);
    if (dup.rowCount) return res.status(409).json({ error: "Status dengan nama itu sudah ada" });
    const r = await pool.query(
      "UPDATE pastor_statuses SET name=$1, updated_at=NOW() WHERE status_id=$2 RETURNING updated_at",
      [name, req.params.id]);
    if (!r.rowCount) return res.status(404).json({ error: "Status tidak ditemukan" });
    res.json({ updated_at: r.rows[0].updated_at });
  } catch (e) { console.error(e); res.status(500).json({ error: pesanGalatDb(e, "Gagal memperbarui status") }); }
});
app.delete("/api/pastor-statuses/:id", async (req, res) => {
  try {
    const st = await pool.query("SELECT name, is_system FROM pastor_statuses WHERE status_id=$1", [req.params.id]);
    if (!st.rowCount) return res.status(404).json({ error: "Status tidak ditemukan" });
    if (st.rows[0].is_system) return res.status(409).json({ error: "Status bawaan tidak dapat dihapus" });
    const used = await pool.query("SELECT COUNT(*)::int n FROM pastors WHERE status=$1", [st.rows[0].name]);
    if (used.rows[0].n) return res.status(409).json({ error: `Status masih dipakai ${used.rows[0].n} pendeta` });
    await pool.query("DELETE FROM pastor_statuses WHERE status_id=$1", [req.params.id]);
    res.json({ ok: true });
  } catch (e) { console.error(e); res.status(500).json({ error: pesanGalatDb(e, "Gagal menghapus status") }); }
});

/* ---------- Wilayah (master data) ---------- */
app.post("/api/regions", async (req, res) => {
  try {
    const code = (req.body.code || "").trim(), name = (req.body.name || "").trim();
    if (!code || !name) return res.status(400).json({ error: "Kode dan Nama Wilayah wajib diisi" });
    const dup = await pool.query("SELECT 1 FROM regions WHERE LOWER(code)=LOWER($1)", [code]);
    if (dup.rowCount) return res.status(409).json({ error: "Kode wilayah sudah dipakai" });
    const r = await pool.query(
      "INSERT INTO regions (code, name, notes) VALUES ($1,$2,$3) RETURNING region_id, created_at, updated_at",
      [code, name, (req.body.notes || "").trim() || null]);
    res.json({ id: r.rows[0].region_id, created_at: r.rows[0].created_at, updated_at: r.rows[0].updated_at });
  } catch (e) { console.error(e); res.status(500).json({ error: pesanGalatDb(e, "Gagal menyimpan wilayah") }); }
});
app.put("/api/regions/:id", async (req, res) => {
  try {
    const code = (req.body.code || "").trim(), name = (req.body.name || "").trim();
    if (!code || !name) return res.status(400).json({ error: "Kode dan Nama Wilayah wajib diisi" });
    const dup = await pool.query(
      "SELECT 1 FROM regions WHERE LOWER(code)=LOWER($1) AND region_id<>$2", [code, req.params.id]);
    if (dup.rowCount) return res.status(409).json({ error: "Kode wilayah sudah dipakai" });
    const old = await pool.query("SELECT name FROM regions WHERE region_id=$1", [req.params.id]);
    if (!old.rowCount) return res.status(404).json({ error: "Wilayah tidak ditemukan" });
    const r = await pool.query(
      "UPDATE regions SET code=$1, name=$2, notes=$3, updated_at=NOW() WHERE region_id=$4 RETURNING updated_at",
      [code, name, (req.body.notes || "").trim() || null, req.params.id]);
    // Jaga konsistensi: bila nama wilayah berubah, ikutkan anggota yang memakainya
    if (old.rows[0].name !== name)
      await pool.query("UPDATE members SET region=$1 WHERE region=$2", [name, old.rows[0].name]);
    res.json({ updated_at: r.rows[0].updated_at });
  } catch (e) { console.error(e); res.status(500).json({ error: pesanGalatDb(e, "Gagal memperbarui wilayah") }); }
});
app.delete("/api/regions/:id", async (req, res) => {
  try {
    const rg = await pool.query("SELECT name FROM regions WHERE region_id=$1", [req.params.id]);
    if (!rg.rowCount) return res.status(404).json({ error: "Wilayah tidak ditemukan" });
    const used = await pool.query("SELECT COUNT(*)::int n FROM members WHERE region=$1", [rg.rows[0].name]);
    if (used.rows[0].n) return res.status(409).json({ error: `Wilayah masih dipakai ${used.rows[0].n} anggota` });
    await pool.query("DELETE FROM regions WHERE region_id=$1", [req.params.id]);
    res.json({ ok: true });
  } catch (e) { console.error(e); res.status(500).json({ error: pesanGalatDb(e, "Gagal menghapus wilayah") }); }
});

/* ---------- Kategori Aset Tetap (master data) ---------- */
app.post("/api/asset-categories", async (req, res) => {
  try {
    const name = (req.body.name || "").trim();
    if (!name) return res.status(400).json({ error: "Nama kategori wajib diisi" });
    const dup = await pool.query("SELECT 1 FROM asset_categories WHERE LOWER(name)=LOWER($1)", [name]);
    if (dup.rowCount) return res.status(409).json({ error: "Kategori dengan nama itu sudah ada" });
    const r = await pool.query(
      "INSERT INTO asset_categories (name, description, active) VALUES ($1,$2,$3) RETURNING category_id, created_at, updated_at",
      [name, req.body.description || null, req.body.active !== false]);
    res.json({ id: r.rows[0].category_id, created_at: r.rows[0].created_at, updated_at: r.rows[0].updated_at });
  } catch (e) { console.error(e); res.status(500).json({ error: pesanGalatDb(e, "Gagal menyimpan kategori") }); }
});
app.put("/api/asset-categories/:id", async (req, res) => {
  try {
    const name = (req.body.name || "").trim();
    if (!name) return res.status(400).json({ error: "Nama kategori wajib diisi" });
    const dup = await pool.query(
      "SELECT 1 FROM asset_categories WHERE LOWER(name)=LOWER($1) AND category_id<>$2", [name, req.params.id]);
    if (dup.rowCount) return res.status(409).json({ error: "Kategori dengan nama itu sudah ada" });
    const old = await pool.query("SELECT name FROM asset_categories WHERE category_id=$1", [req.params.id]);
    if (!old.rowCount) return res.status(404).json({ error: "Kategori tidak ditemukan" });
    const r = await pool.query(
      "UPDATE asset_categories SET name=$1, description=$2, active=$3, updated_at=NOW() WHERE category_id=$4 RETURNING updated_at",
      [name, req.body.description || null, req.body.active !== false, req.params.id]);
    if (old.rows[0].name !== name)
      await pool.query("UPDATE fixed_assets SET category=$1 WHERE category=$2", [name, old.rows[0].name]);
    res.json({ updated_at: r.rows[0].updated_at });
  } catch (e) { console.error(e); res.status(500).json({ error: pesanGalatDb(e, "Gagal memperbarui kategori") }); }
});
app.delete("/api/asset-categories/:id", async (req, res) => {
  try {
    const c = await pool.query("SELECT name, is_system FROM asset_categories WHERE category_id=$1", [req.params.id]);
    if (!c.rowCount) return res.status(404).json({ error: "Kategori tidak ditemukan" });
    if (c.rows[0].is_system) return res.status(409).json({ error: "Kategori bawaan tidak dapat dihapus" });
    const used = await pool.query("SELECT COUNT(*)::int n FROM fixed_assets WHERE category=$1", [c.rows[0].name]);
    if (used.rows[0].n) return res.status(409).json({ error: `Kategori masih dipakai ${used.rows[0].n} aset` });
    await pool.query("DELETE FROM asset_categories WHERE category_id=$1", [req.params.id]);
    res.json({ ok: true });
  } catch (e) { console.error(e); res.status(500).json({ error: pesanGalatDb(e, "Gagal menghapus kategori") }); }
});

/* ---------- Status Aset Tetap (master data) ---------- */
app.post("/api/asset-statuses", async (req, res) => {
  try {
    const name = (req.body.name || "").trim();
    if (!name) return res.status(400).json({ error: "Nama status wajib diisi" });
    const dup = await pool.query("SELECT 1 FROM asset_statuses WHERE LOWER(name)=LOWER($1)", [name]);
    if (dup.rowCount) return res.status(409).json({ error: "Status dengan nama itu sudah ada" });
    const r = await pool.query(
      "INSERT INTO asset_statuses (name, description, active) VALUES ($1,$2,$3) RETURNING status_id, created_at, updated_at",
      [name, req.body.description || null, req.body.active !== false]);
    res.json({ id: r.rows[0].status_id, created_at: r.rows[0].created_at, updated_at: r.rows[0].updated_at });
  } catch (e) { console.error(e); res.status(500).json({ error: pesanGalatDb(e, "Gagal menyimpan status") }); }
});
app.put("/api/asset-statuses/:id", async (req, res) => {
  try {
    const name = (req.body.name || "").trim();
    if (!name) return res.status(400).json({ error: "Nama status wajib diisi" });
    const dup = await pool.query(
      "SELECT 1 FROM asset_statuses WHERE LOWER(name)=LOWER($1) AND status_id<>$2", [name, req.params.id]);
    if (dup.rowCount) return res.status(409).json({ error: "Status dengan nama itu sudah ada" });
    const old = await pool.query("SELECT name FROM asset_statuses WHERE status_id=$1", [req.params.id]);
    if (!old.rowCount) return res.status(404).json({ error: "Status tidak ditemukan" });
    const r = await pool.query(
      "UPDATE asset_statuses SET name=$1, description=$2, active=$3, updated_at=NOW() WHERE status_id=$4 RETURNING updated_at",
      [name, req.body.description || null, req.body.active !== false, req.params.id]);
    if (old.rows[0].name !== name)
      await pool.query("UPDATE fixed_assets SET asset_status=$1 WHERE asset_status=$2", [name, old.rows[0].name]);
    res.json({ updated_at: r.rows[0].updated_at });
  } catch (e) { console.error(e); res.status(500).json({ error: pesanGalatDb(e, "Gagal memperbarui status") }); }
});
app.delete("/api/asset-statuses/:id", async (req, res) => {
  try {
    const st = await pool.query("SELECT name, is_system FROM asset_statuses WHERE status_id=$1", [req.params.id]);
    if (!st.rowCount) return res.status(404).json({ error: "Status tidak ditemukan" });
    if (st.rows[0].is_system) return res.status(409).json({ error: "Status bawaan tidak dapat dihapus" });
    const used = await pool.query("SELECT COUNT(*)::int n FROM fixed_assets WHERE asset_status=$1", [st.rows[0].name]);
    if (used.rows[0].n) return res.status(409).json({ error: `Status masih dipakai ${used.rows[0].n} aset` });
    await pool.query("DELETE FROM asset_statuses WHERE status_id=$1", [req.params.id]);
    res.json({ ok: true });
  } catch (e) { console.error(e); res.status(500).json({ error: pesanGalatDb(e, "Gagal menghapus status") }); }
});

/* ---------- Status Anggota (master data) ---------- */
app.post("/api/member-statuses", async (req, res) => {
  try {
    const name = (req.body.name || "").trim();
    if (!name) return res.status(400).json({ error: "Nama status wajib diisi" });
    const dup = await pool.query("SELECT 1 FROM member_statuses WHERE LOWER(name)=LOWER($1)", [name]);
    if (dup.rowCount) return res.status(409).json({ error: "Status dengan nama itu sudah ada" });
    const r = await pool.query(
      "INSERT INTO member_statuses (name, description, active) VALUES ($1,$2,$3) RETURNING status_id, created_at, updated_at",
      [name, req.body.description || null, req.body.active !== false]);
    res.json({ id: r.rows[0].status_id, created_at: r.rows[0].created_at, updated_at: r.rows[0].updated_at });
  } catch (e) { console.error(e); res.status(500).json({ error: pesanGalatDb(e, "Gagal menyimpan status") }); }
});
app.put("/api/member-statuses/:id", async (req, res) => {
  try {
    const name = (req.body.name || "").trim();
    if (!name) return res.status(400).json({ error: "Nama status wajib diisi" });
    const dup = await pool.query(
      "SELECT 1 FROM member_statuses WHERE LOWER(name)=LOWER($1) AND status_id<>$2", [name, req.params.id]);
    if (dup.rowCount) return res.status(409).json({ error: "Status dengan nama itu sudah ada" });
    const old = await pool.query("SELECT name FROM member_statuses WHERE status_id=$1", [req.params.id]);
    if (!old.rowCount) return res.status(404).json({ error: "Status tidak ditemukan" });
    const r = await pool.query(
      "UPDATE member_statuses SET name=$1, description=$2, active=$3, updated_at=NOW() WHERE status_id=$4 RETURNING updated_at",
      [name, req.body.description || null, req.body.active !== false, req.params.id]);
    if (old.rows[0].name !== name)
      await pool.query("UPDATE member_status SET member_status=$1 WHERE member_status=$2", [name, old.rows[0].name]);
    res.json({ updated_at: r.rows[0].updated_at });
  } catch (e) { console.error(e); res.status(500).json({ error: pesanGalatDb(e, "Gagal memperbarui status") }); }
});
app.delete("/api/member-statuses/:id", async (req, res) => {
  try {
    const st = await pool.query("SELECT name, is_system FROM member_statuses WHERE status_id=$1", [req.params.id]);
    if (!st.rowCount) return res.status(404).json({ error: "Status tidak ditemukan" });
    if (st.rows[0].is_system) return res.status(409).json({ error: "Status bawaan tidak dapat dihapus" });
    const used = await pool.query(
      `SELECT COUNT(*)::int n FROM members m
         JOIN member_status ms ON ms.id = m.member_status_id
        WHERE ms.member_status = $1`, [st.rows[0].name]);
    if (used.rows[0].n) return res.status(409).json({ error: `Status masih dipakai ${used.rows[0].n} anggota` });
    await pool.query("DELETE FROM member_statuses WHERE status_id=$1", [req.params.id]);
    res.json({ ok: true });
  } catch (e) { console.error(e); res.status(500).json({ error: pesanGalatDb(e, "Gagal menghapus status") }); }
});

/* ---------- Data Suku (master data) ---------- */
app.post("/api/ethnicities", async (req, res) => {
  try {
    const code = (req.body.code || "").trim(), name = (req.body.name || "").trim();
    if (!code) return res.status(400).json({ error: "Kode suku wajib diisi" });
    if (!name) return res.status(400).json({ error: "Nama suku wajib diisi" });
    const dup = await pool.query(
      "SELECT 1 FROM ethnicities WHERE LOWER(code)=LOWER($1) OR LOWER(name)=LOWER($2)", [code, name]);
    if (dup.rowCount) return res.status(409).json({ error: "Kode atau nama suku sudah ada" });
    const r = await pool.query(
      "INSERT INTO ethnicities (code, name, notes, active) VALUES ($1,$2,$3,$4) RETURNING ethnic_id, created_at, updated_at",
      [code, name, req.body.notes || null, req.body.active !== false]);
    res.json({ id: r.rows[0].ethnic_id, created_at: r.rows[0].created_at, updated_at: r.rows[0].updated_at });
  } catch (e) { console.error(e); res.status(500).json({ error: pesanGalatDb(e, "Gagal menyimpan suku") }); }
});
app.put("/api/ethnicities/:id", async (req, res) => {
  try {
    const code = (req.body.code || "").trim(), name = (req.body.name || "").trim();
    if (!code) return res.status(400).json({ error: "Kode suku wajib diisi" });
    if (!name) return res.status(400).json({ error: "Nama suku wajib diisi" });
    const dup = await pool.query(
      "SELECT 1 FROM ethnicities WHERE (LOWER(code)=LOWER($1) OR LOWER(name)=LOWER($2)) AND ethnic_id<>$3",
      [code, name, req.params.id]);
    if (dup.rowCount) return res.status(409).json({ error: "Kode atau nama suku sudah ada" });
    const old = await pool.query("SELECT name FROM ethnicities WHERE ethnic_id=$1", [req.params.id]);
    if (!old.rowCount) return res.status(404).json({ error: "Suku tidak ditemukan" });
    const r = await pool.query(
      "UPDATE ethnicities SET code=$1, name=$2, notes=$3, active=$4, updated_at=NOW() WHERE ethnic_id=$5 RETURNING updated_at",
      [code, name, req.body.notes || null, req.body.active !== false, req.params.id]);
    if (old.rows[0].name !== name)
      await pool.query("UPDATE members SET ethnic=$1 WHERE ethnic=$2", [name, old.rows[0].name]);
      await pool.query("UPDATE pastors SET ethnic=$1 WHERE ethnic=$2", [name, old.rows[0].name]);
    res.json({ updated_at: r.rows[0].updated_at });
  } catch (e) { console.error(e); res.status(500).json({ error: pesanGalatDb(e, "Gagal memperbarui suku") }); }
});
app.delete("/api/ethnicities/:id", async (req, res) => {
  try {
    const et = await pool.query("SELECT name, is_system FROM ethnicities WHERE ethnic_id=$1", [req.params.id]);
    if (!et.rowCount) return res.status(404).json({ error: "Suku tidak ditemukan" });
    if (et.rows[0].is_system) return res.status(409).json({ error: "Suku bawaan tidak dapat dihapus" });
    const used = await pool.query("SELECT COUNT(*)::int n FROM members WHERE ethnic=$1", [et.rows[0].name]);
    if (used.rows[0].n) return res.status(409).json({ error: `Suku masih dipakai ${used.rows[0].n} anggota` });
    await pool.query("DELETE FROM ethnicities WHERE ethnic_id=$1", [req.params.id]);
    res.json({ ok: true });
  } catch (e) { console.error(e); res.status(500).json({ error: pesanGalatDb(e, "Gagal menghapus suku") }); }
});

/* ---------- Data Golongan Darah (master data) ---------- */
app.post("/api/blood-types", async (req, res) => {
  try {
    const code = (req.body.code || "").trim(), name = (req.body.name || "").trim();
    if (!code) return res.status(400).json({ error: "Kode wajib diisi" });
    if (!name) return res.status(400).json({ error: "Golongan darah wajib diisi" });
    const dup = await pool.query(
      "SELECT 1 FROM blood_types WHERE LOWER(code)=LOWER($1) OR LOWER(name)=LOWER($2)", [code, name]);
    if (dup.rowCount) return res.status(409).json({ error: "Kode atau golongan darah sudah ada" });
    const r = await pool.query(
      "INSERT INTO blood_types (code, name, notes, active) VALUES ($1,$2,$3,$4) RETURNING blood_id, created_at, updated_at",
      [code, name, req.body.notes || null, req.body.active !== false]);
    res.json({ id: r.rows[0].blood_id, created_at: r.rows[0].created_at, updated_at: r.rows[0].updated_at });
  } catch (e) { console.error(e); res.status(500).json({ error: pesanGalatDb(e, "Gagal menyimpan golongan darah") }); }
});
app.put("/api/blood-types/:id", async (req, res) => {
  try {
    const code = (req.body.code || "").trim(), name = (req.body.name || "").trim();
    if (!code) return res.status(400).json({ error: "Kode wajib diisi" });
    if (!name) return res.status(400).json({ error: "Golongan darah wajib diisi" });
    const dup = await pool.query(
      "SELECT 1 FROM blood_types WHERE (LOWER(code)=LOWER($1) OR LOWER(name)=LOWER($2)) AND blood_id<>$3",
      [code, name, req.params.id]);
    if (dup.rowCount) return res.status(409).json({ error: "Kode atau golongan darah sudah ada" });
    const old = await pool.query("SELECT name FROM blood_types WHERE blood_id=$1", [req.params.id]);
    if (!old.rowCount) return res.status(404).json({ error: "Golongan darah tidak ditemukan" });
    const r = await pool.query(
      "UPDATE blood_types SET code=$1, name=$2, notes=$3, active=$4, updated_at=NOW() WHERE blood_id=$5 RETURNING updated_at",
      [code, name, req.body.notes || null, req.body.active !== false, req.params.id]);
    if (old.rows[0].name !== name) {
      await pool.query("UPDATE members SET blood_type=$1 WHERE blood_type=$2", [name, old.rows[0].name]);
      await pool.query("UPDATE pastors SET blood_type=$1 WHERE blood_type=$2", [name, old.rows[0].name]);
    }
    res.json({ updated_at: r.rows[0].updated_at });
  } catch (e) { console.error(e); res.status(500).json({ error: pesanGalatDb(e, "Gagal memperbarui golongan darah") }); }
});
app.delete("/api/blood-types/:id", async (req, res) => {
  try {
    const bt = await pool.query("SELECT name, is_system FROM blood_types WHERE blood_id=$1", [req.params.id]);
    if (!bt.rowCount) return res.status(404).json({ error: "Golongan darah tidak ditemukan" });
    if (bt.rows[0].is_system) return res.status(409).json({ error: "Golongan darah bawaan tidak dapat dihapus" });
    const used = await pool.query(
      "SELECT (SELECT COUNT(*) FROM members WHERE blood_type=$1) + (SELECT COUNT(*) FROM pastors WHERE blood_type=$1) AS n",
      [bt.rows[0].name]);
    if (+used.rows[0].n) return res.status(409).json({ error: `Golongan darah masih dipakai ${used.rows[0].n} data` });
    await pool.query("DELETE FROM blood_types WHERE blood_id=$1", [req.params.id]);
    res.json({ ok: true });
  } catch (e) { console.error(e); res.status(500).json({ error: pesanGalatDb(e, "Gagal menghapus golongan darah") }); }
});

/* ---------- Data Pekerjaan (master data) ---------- */
app.post("/api/occupations", async (req, res) => {
  try {
    const code = (req.body.code || "").trim(), name = (req.body.name || "").trim();
    if (!code) return res.status(400).json({ error: "Kode wajib diisi" });
    if (!name) return res.status(400).json({ error: "Nama pekerjaan wajib diisi" });
    const dup = await pool.query(
      "SELECT 1 FROM occupations WHERE LOWER(code)=LOWER($1) OR LOWER(name)=LOWER($2)", [code, name]);
    if (dup.rowCount) return res.status(409).json({ error: "Kode atau nama pekerjaan sudah ada" });
    const r = await pool.query(
      "INSERT INTO occupations (code, name, notes, active) VALUES ($1,$2,$3,$4) RETURNING occ_id, created_at, updated_at",
      [code, name, req.body.notes || null, req.body.active !== false]);
    res.json({ id: r.rows[0].occ_id, created_at: r.rows[0].created_at, updated_at: r.rows[0].updated_at });
  } catch (e) { console.error(e); res.status(500).json({ error: pesanGalatDb(e, "Gagal menyimpan pekerjaan") }); }
});
app.put("/api/occupations/:id", async (req, res) => {
  try {
    const code = (req.body.code || "").trim(), name = (req.body.name || "").trim();
    if (!code) return res.status(400).json({ error: "Kode wajib diisi" });
    if (!name) return res.status(400).json({ error: "Nama pekerjaan wajib diisi" });
    const dup = await pool.query(
      "SELECT 1 FROM occupations WHERE (LOWER(code)=LOWER($1) OR LOWER(name)=LOWER($2)) AND occ_id<>$3",
      [code, name, req.params.id]);
    if (dup.rowCount) return res.status(409).json({ error: "Kode atau nama pekerjaan sudah ada" });
    const old = await pool.query("SELECT name FROM occupations WHERE occ_id=$1", [req.params.id]);
    if (!old.rowCount) return res.status(404).json({ error: "Pekerjaan tidak ditemukan" });
    const r = await pool.query(
      "UPDATE occupations SET code=$1, name=$2, notes=$3, active=$4, updated_at=NOW() WHERE occ_id=$5 RETURNING updated_at",
      [code, name, req.body.notes || null, req.body.active !== false, req.params.id]);
    if (old.rows[0].name !== name)
      await pool.query("UPDATE members SET occupation=$1 WHERE occupation=$2", [name, old.rows[0].name]);
    res.json({ updated_at: r.rows[0].updated_at });
  } catch (e) { console.error(e); res.status(500).json({ error: pesanGalatDb(e, "Gagal memperbarui pekerjaan") }); }
});
app.delete("/api/occupations/:id", async (req, res) => {
  try {
    const oc = await pool.query("SELECT name, is_system FROM occupations WHERE occ_id=$1", [req.params.id]);
    if (!oc.rowCount) return res.status(404).json({ error: "Pekerjaan tidak ditemukan" });
    if (oc.rows[0].is_system) return res.status(409).json({ error: "Pekerjaan bawaan tidak dapat dihapus" });
    const used = await pool.query("SELECT COUNT(*)::int n FROM members WHERE occupation=$1", [oc.rows[0].name]);
    if (used.rows[0].n) return res.status(409).json({ error: `Pekerjaan masih dipakai ${used.rows[0].n} anggota` });
    await pool.query("DELETE FROM occupations WHERE occ_id=$1", [req.params.id]);
    res.json({ ok: true });
  } catch (e) { console.error(e); res.status(500).json({ error: pesanGalatDb(e, "Gagal menghapus pekerjaan") }); }
});

const PORT = process.env.PORT || 3000;
/* ============================================================
   SINKRONISASI SKEMA OTOMATIS SAAT SERVER MENYALA
   Berkas db/migrate_v3_fields.sql ditulis idempotent, tetapi
   sebelumnya harus dijalankan manual lewat psql. Langkah manual
   itu mudah terlewat, sehingga aplikasi berjalan di atas kolom
   lama dan penyimpanan gagal dengan pesan yang membingungkan —
   misalnya kode kegiatan 11 karakter pada kolom VARCHAR(10).
   Migrasi kini dijalankan sendiri setiap kali server menyala.
   ============================================================ */
async function sinkronkanSkema() {
  const berkas = path.join(__dirname, "..", "db", "migrate_v3_fields.sql");
  if (!fs.existsSync(berkas)) {
    console.warn("[skema] db/migrate_v3_fields.sql tidak ditemukan — sinkronisasi dilewati");
    return;
  }
  const sql = fs.readFileSync(berkas, "utf8");
  try {
    await pool.query(sql);
    console.log("[skema] Struktur database sinkron dengan versi aplikasi");
  } catch (err) {
    console.error("[skema] Sinkronisasi gagal:", err.message);
    console.error("[skema] Jalankan manual: psql \"$DATABASE_URL\" -f db/migrate_v3_fields.sql");
  }
}

/* Lebar kolom teks dibaca sekali saat menyala, dipakai untuk menyebut
   field mana yang kepanjangan ketika penyimpanan ditolak. */
const LEBAR_KOLOM = {};
async function bacaLebarKolom() {
  try {
    const r = await pool.query(
      `SELECT table_name, column_name, character_maximum_length
         FROM information_schema.columns
        WHERE table_schema='public' AND character_maximum_length IS NOT NULL`);
    for (const row of r.rows) {
      (LEBAR_KOLOM[row.table_name] ||= {})[row.column_name] = row.character_maximum_length;
    }
  } catch (err) { console.warn("[skema] Gagal membaca lebar kolom:", err.message); }
}

/* Periksa panjang isian sebelum menyimpan; kembalikan pesan spesifik atau null. */
function cekPanjang(tabel, peta, body) {
  const lebar = LEBAR_KOLOM[tabel];
  if (!lebar || !body) return null;
  for (const [field, kolom] of Object.entries(peta)) {
    const nilai = body[field];
    if (nilai == null || typeof nilai !== "string") continue;
    const maks = lebar[kolom];
    if (maks && nilai.length > maks) {
      return `${namaKolom(kolom)} terlalu panjang: ${nilai.length} karakter, `
           + `maksimum ${maks}. Persingkat isian tersebut.`;
    }
  }
  return null;
}

(async () => {
  await sinkronkanSkema();
  await bacaLebarKolom();
  app.listen(PORT, () =>
    console.log(`Ecclivion berjalan di http://localhost:${PORT}`));
})();
