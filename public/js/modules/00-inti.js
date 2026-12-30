/* Ecclivion — 00-inti.js
   Kerangka: konstanta, ikon, state, routing, shell
   Bagian dari app.js yang dipecah per modul. Urutan pemuatan
   ditentukan di index.html dan tidak boleh diubah. */
"use strict";
/* ============================================================
   ECCLIVION — Church Finance & Management
   Modul Database Anggota + Dashboard
   ============================================================ */
"use strict";

/* ---------- Ikon (Lucide, stroke) ---------- */
const IC = {
  scale:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18"/><path d="M8 21h8"/><path d="M12 5l6 2-2.5 6a3.5 3.5 0 0 1-7 0L12 5z" transform="translate(4,-1) scale(.55)"/><path d="M12 5L6 7l2.5 6a3.5 3.5 0 0 0 7 0" transform="translate(-4,-1) scale(.55)"/><path d="M5 7h14"/></svg>',
  settlement:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 12l2 2 4-4"/><path d="M21 12c0 4.97-4.03 9-9 9s-9-4.03-9-9 4.03-9 9-9c1.5 0 2.91.37 4.15 1.02"/></svg>',
  advance:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/></svg>',
  receivable:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10h18M7 15h2m4 0h4"/><rect x="3" y="5" width="18" height="14" rx="2"/></svg>',
  journal:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><path d="M9 7h7M9 11h5"/></svg>',
  invoice:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M9 13h6M9 17h4"/></svg>',
  approve:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="M22 4 12 14.01l-3-3"/></svg>',
  upload:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
  eye:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>',
  copy:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  budgetDash:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a10 10 0 1 0 10 10H12V2z"/><path d="M21.2 8A10 10 0 0 0 16 2.8V8h5.2z"/></svg>',
  budget:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M8 7h8M8 11h8M8 15h5"/></svg>',
  pastor:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="7" r="4"/><path d="M5.5 21a7.5 7.5 0 0 1 13 0M12 11v6M10 14h4"/></svg>',
  church:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 9h4M12 7v5M14 22v-4a2 2 0 0 0-4 0v4M18 22V5.618a1 1 0 0 0-.553-.894l-4.553-2.277a2 2 0 0 0-1.788 0L6.553 4.724A1 1 0 0 0 6 5.618V22M18 7l3.447 1.724a1 1 0 0 1 .553.894V20a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9.618a1 1 0 0 1 .553-.894L6 7"/></svg>',
  klasis:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6M9 10h.01M15 10h.01M12 10h.01"/></svg>',
  synod:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>',
  activity:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M9 16l2 2 4-4"/></svg>',
  customer:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M16 3.13a4 4 0 0 1 0 7.75M22 21v-2a4 4 0 0 0-3-3.85"/></svg>',
  vendor:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M2 22h20M10 6h.01M14 6h.01M10 10h.01M14 10h.01M10 14h.01M14 14h.01M9 22v-4h6v4"/></svg>',
  donor:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-4.35-9.33-8.11C.9 9.94 2.07 6.5 5.2 5.6 7.1 5.06 9 5.7 12 8.28c3-2.58 4.9-3.22 6.8-2.68 3.13.9 4.3 4.34 2.53 7.29C19 16.65 12 21 12 21Z"/></svg>',
  asset:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8 12 3 3 8v8l9 5 9-5V8Z"/><path d="M3 8l9 5 9-5M12 13v8"/></svg>',
  depr:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5v14h18"/><path d="M6 8l4.5 5 3-3L19 16"/><path d="M19 12v4h-4"/></svg>',
  journal:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 6h9a3 3 0 0 1 3 3v11a2 2 0 0 0-2-2H2V6Z"/><path d="M22 6h-9a2 2 0 0 0-2 2"/><path d="M22 6v12h-8a2 2 0 0 0-2 2"/></svg>',
  coa:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V2H6.5A2.5 2.5 0 0 0 4 4.5v15A2.5 2.5 0 0 0 6.5 22H20v-2.5"/><path d="M9 7h7M9 11h5"/></svg>',
  download:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>',
  dept:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="8" width="16" height="13" rx="1"/><path d="M9 21v-5h6v5M2 8h20M6 8V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v4M10 12h.01M14 12h.01"/></svg>',
  badge:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="5"/><path d="M9 12.5 7 21l5-3 5 3-2-8.5"/></svg>',
  dash:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>',
  users:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  family:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21v-8.5L12 4l9 8.5V21"/><path d="M9 21v-6h6v6"/></svg>',
  ministry:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v6"/><path d="M9 5h6"/><path d="M5 22V12l7-4 7 4v10"/><path d="M10 22v-5h4v5"/></svg>',
  cash:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 10v4M18 10v4"/></svg>',
  income:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>',
  expense:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"/><path d="m19 12-7 7-7-7"/></svg>',
  report:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M9 15h6M9 11h2"/></svg>',
  gear:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  filter:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M22 3H2l8 9.46V19l4 2v-8.54z"/></svg>',
  chev:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',
  reset:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>',
  search:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>',
  plus:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>',
  edit:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>',
  trash:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
  heart:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.5-1.5 3-3.3 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3.4 1-4.5 2.5C10.9 4 9.3 3 7.5 3A5.5 5.5 0 0 0 2 8.5c0 2.2 1.5 4 3 5.5l7 7Z"/></svg>',
  cake:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8"/><path d="M4 16c1.5 1 3 1 4.5 0s3-1 4.5 0 3 1 4.5 0 2-.7 2.5-1"/><path d="M12 4v3M8 5v2M16 5v2"/></svg>',
  drop:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.7 6.3 8.4a8 8 0 1 0 11.4 0Z"/></svg>',
  sparkle:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/></svg>',
  info:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8h.01M12 12v4"/></svg>',
  menu:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg>'
};

/* ---------- Konstanta brand & chart ---------- */
const C = {
  navy:'#0A3568', blue:'#1257A6', sky:'#2E7CD1', skyL:'#7FB2E8',
  gold:'#F0A202', goldL:'#FFC94D', ink:'#14273F', muted:'#5B6B80', line:'#E1E8F2'
};
/* ============================================================
   FILTER BAKU
   Nilai tersimpan tidak selalu sama persis dengan pilihan di
   master: hasil import bisa berbeda huruf besar/kecil, berspasi,
   atau memakai istilah lama. Perbandingan sama persis membuat
   data seperti itu tidak pernah terjaring. Semua filter karena
   itu membandingkan nilai yang sudah dinormalkan, dan daftar
   pilihannya digabung dengan nilai yang benar-benar ada di data
   sehingga tidak ada baris yang tak terjangkau filter.
   ============================================================ */
const fNorm = v => String(v == null ? '' : v).trim().replace(/\s+/g, ' ').toUpperCase();
/* Cocok bila filter kosong, atau nilainya sama setelah dinormalkan */
const fEq = (nilai, pilihan) => !pilihan || fNorm(nilai) === fNorm(pilihan);
/* Gabungkan pilihan master dengan nilai yang ada di data (tanpa duplikat) */
function fOptions(master, dataValues){
  const out = [], seen = new Set();
  for(const v of [...(master||[]), ...(dataValues||[])]){
    const t = String(v == null ? '' : v).trim();
    if(!t) continue;
    const k = fNorm(t);
    if(seen.has(k)) continue;
    seen.add(k); out.push(t);
  }
  return out;
}
/* Markup <option> untuk filter, dengan penanda terpilih tahan beda penulisan */
const fOptionTags = (master, dataValues, terpilih) =>
  fOptions(master, dataValues).map(v =>
    `<option value="${esc(v)}" ${fNorm(terpilih) === fNorm(v) ? 'selected' : ''}>${esc(v)}</option>`).join('');
/* Tombol Reset Filter baku — nonaktif bila tidak ada filter aktif */
const fResetBtn = (id, aktif) =>
  `<button class="btn btn-ghost btn-sm" id="${id}" ${aktif ? '' : 'disabled style="opacity:.45;cursor:default"'}
     title="${aktif ? 'Kosongkan seluruh filter yang aktif' : 'Tidak ada filter aktif'}">${IC.reset} Reset Filter${aktif ? ` (${aktif})` : ''}</button>`;

const AGE_GROUPS = ['Anak (0-12)','Remaja (13-17)','Pemuda (18-30)','Dewasa (31-59)','Senior (60+)'];
const EDU_ORDER = ['TDKSD','SD','SLTP','SMU','Kejuruan','Diploma','S-1','S-2','S-3','Lain-Lain'];
const TODAY = new Date();

/* ---------- State ---------- */
const S = {
  data:null, members:[], demo:false,
  filters:{ status:new Set(), gender:new Set(), age:new Set(), edu:new Set(), ethnic:new Set() },
  charts:{},
  tbl:{ q:'', status:'', gender:'', sort:'name', dir:1, page:1, per:15 },
  openSlicer:null
};

/* ---------- Util ---------- */
const $  = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = v => v==null ? '' : String(v).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtN = n => n.toLocaleString('id-ID');
/* ------------------------------------------------------------
   TANGGAL AMAN ZONA WAKTU
   toISOString() menerjemahkan waktu lokal ke UTC. Di Indonesia
   (WIB/WITA/WIT yang selalu di depan UTC) hal itu memundurkan
   tanggal satu hari — 2 Januari menjadi 1 Januari. Konversi
   "tanggal saja" karena itu selalu dibaca dari komponen lokal.
   ------------------------------------------------------------ */
function isoDate(d){
  const x = (d instanceof Date) ? d : (d ? new Date(d) : new Date());
  if(isNaN(x)) return '';
  return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`;
}
/* Tanggal hari ini menurut waktu setempat pengguna */
const isoToday = () => isoDate(new Date());

const fmtD = iso => { if(!iso) return '—';
  /* Terima 'YYYY-MM-DD' maupun ISO lengkap ('...T00:00:00.000000Z').
     Sebelumnya 'T00:00:00' selalu ditempel sehingga ISO lengkap jadi Invalid Date. */
  const s = String(iso);
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s+'T00:00:00') : new Date(s);
  if(isNaN(d)) return '—';
  return d.toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric'}); };
const initials = name => (name||'?').split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase();
/* Foto dapat diklik untuk dilihat besar — penanda data-lihat dipakai
   penampil bersama (lihat viewerBerkas di bawah). */
const avatar = (m, cls='avatar-s') => m?.photo
  ? `<div class="${cls} has-photo klik-gambar" data-gambar="${esc(m.photo)}" data-judul="${esc(m.name||'Foto')}"
       role="button" tabindex="0" title="Klik untuk melihat foto"><img src="${esc(m.photo)}" alt="Foto ${esc(m.name||'')}"></div>`
  : `<div class="${cls}" style="${cls==='avatar-s'?`background:${avColor(m?.name)}`:''}">${esc(initials(m?.name))}</div>`;
/* ============================================================
   PENAMPIL BERKAS (gambar & PDF)
   Foto dan dokumen legalitas ditampilkan di tengah layar dengan
   tombol Tutup. Dipakai bersama oleh Daftar Aset Tetap, Database
   Anggota, Database Pendeta, dan Database Gereja.
   ============================================================ */
/* Ubah data URL menjadi Blob URL. Peramban memblokir PDF yang dimuat
   langsung dari data: URL di dalam bingkai, sehingga dokumen tampak
   kosong. Blob URL tidak terkena pembatasan itu. */
function dataUrlKeBlob(src){
  const m = /^data:([^;,]+)(;base64)?,(.*)$/is.exec(src || '');
  if(!m) return null;
  const tipe = m[1] || 'application/octet-stream';
  try{
    let bytes;
    if(m[2]){
      const bin = atob(m[3]);
      bytes = new Uint8Array(bin.length);
      for(let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    } else {
      bytes = new TextEncoder().encode(decodeURIComponent(m[3]));
    }
    return URL.createObjectURL(new Blob([bytes], { type: tipe }));
  }catch(e){ console.warn('Gagal menyiapkan pratinjau berkas:', e); return null; }
}

function viewerBerkas({ src, judul, jenis, namaBerkas }){
  if(!src) return;
  const isPdf = jenis === 'pdf' || /^data:application\/pdf/i.test(src) || /\.pdf($|\?)/i.test(src);
  const lama = document.querySelector('.viewer-overlay');
  if(lama) lama.remove();

  /* PDF berbentuk data URL disiapkan sebagai Blob agar benar-benar terbaca */
  let tampil = src, blobUrl = null;
  if(isPdf && /^data:/i.test(src)){
    blobUrl = dataUrlKeBlob(src);
    if(blobUrl) tampil = blobUrl;
  }

  const ov = document.createElement('div');
  ov.className = 'viewer-overlay';
  ov.setAttribute('role','dialog');
  ov.setAttribute('aria-modal','true');
  ov.setAttribute('aria-label', judul || 'Pratinjau berkas');
  ov.innerHTML = `
    <div class="viewer-box">
      <div class="viewer-head">
        <div class="viewer-title">${esc(judul || (isPdf ? 'Dokumen' : 'Foto'))}</div>
        <span style="flex:1"></span>
        ${isPdf ? `<a class="btn btn-ghost btn-sm" id="viewerTab" href="${esc(tampil)}" target="_blank" rel="noopener"
             title="Buka dokumen di tab baru">${IC.eye} Tab Baru</a>` : ''}
        <a class="btn btn-ghost btn-sm" href="${esc(src)}" download="${esc(namaBerkas || (judul||'berkas'))}"
           title="Unduh berkas">${IC.download} Unduh</a>
        <button class="btn btn-ghost btn-sm viewer-x" title="Tutup pratinjau">✕ Tutup</button>
      </div>
      <div class="viewer-body">
        ${isPdf
          ? `<object data="${esc(tampil)}" type="application/pdf" aria-label="${esc(judul||'Dokumen PDF')}">
               <iframe src="${esc(tampil)}" title="${esc(judul||'Dokumen PDF')}"></iframe>
               <div class="viewer-gagal">Dokumen tidak dapat ditampilkan di jendela ini.<br>
                 Gunakan tombol <b>Tab Baru</b> atau <b>Unduh</b> di atas untuk membacanya.</div>
             </object>`
          : `<img src="${esc(tampil)}" alt="${esc(judul||'Foto')}">`}
      </div>
      <div class="viewer-foot">
        <button class="btn btn-blue viewer-x">Tutup</button>
      </div>
    </div>`;
  document.body.appendChild(ov);
  const tutup = () => {
    ov.remove();
    document.removeEventListener('keydown', esc2);
    if(blobUrl) setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);  /* beri jeda bagi tab baru */
  };
  const esc2 = e => { if(e.key === 'Escape') tutup(); };
  ov.querySelectorAll('.viewer-x').forEach(b => b.addEventListener('click', tutup));
  ov.addEventListener('click', e => { if(e.target === ov) tutup(); });   // klik latar
  document.addEventListener('keydown', esc2);
  ov.querySelector('.viewer-x')?.focus();
}

/* Satu pendengar global: setiap elemen ber-atribut data-gambar / data-pdf
   otomatis dapat diklik, termasuk yang dirender belakangan. */
function pasangViewerGlobal(){
  if(window.__viewerTerpasang) return;
  window.__viewerTerpasang = true;
  const buka = t => {
    const g = t.closest('[data-gambar]');
    if(g && g.dataset.gambar){
      viewerBerkas({ src:g.dataset.gambar, judul:g.dataset.judul, jenis:'gambar' }); return true; }
    const p = t.closest('[data-pdf]');
    if(p && p.dataset.pdf){
      viewerBerkas({ src:p.dataset.pdf, judul:p.dataset.judul, jenis:'pdf',
        namaBerkas:p.dataset.nama }); return true; }
    return false;
  };
  /* Tahap penangkapan + hentikan perambatan: klik foto di dalam baris tabel
     tidak boleh sekaligus membuka modal detail barisnya. */
  document.addEventListener('click', e => {
    const t = e.target;
    if(!t.closest || !(t.closest('[data-gambar]') || t.closest('[data-pdf]'))) return;
    e.preventDefault(); e.stopPropagation();
    buka(t);
  }, true);
  document.addEventListener('keydown', e => {
    if(e.key !== 'Enter' && e.key !== ' ') return;
    const el = document.activeElement;
    if(el && (el.hasAttribute('data-gambar') || el.hasAttribute('data-pdf'))){
      if(buka(el)) e.preventDefault();
    }
  });
}

/* Lambang pengganti bila berkas logo tidak dapat dimuat — mencegah
   ikon gambar rusak muncul di halaman Login maupun sidebar. */
function logoCadangan(ukuran){
  const s = +ukuran || 40;
  return `<span aria-hidden="true" style="display:inline-flex; align-items:center; justify-content:center;
    width:${s}px; height:${s}px; border-radius:${Math.round(s*0.26)}px;
    background:linear-gradient(135deg,#1257A6,#2DD4BF); color:#fff;
    font-weight:800; font-size:${Math.round(s*0.5)}px; letter-spacing:-.02em;
    font-family:'Plus Jakarta Sans',system-ui,sans-serif">E</span>`;
}

const avColor = name => { let h=0; for(const ch of (name||'')) h=(h*31+ch.charCodeAt(0))%360;
  return `hsl(${(h%200)+180} 55% 40%)`; };
const pct = (a,b) => b ? Math.round(a/b*100) : 0;

function ageOf(m){ if(!m.birthday) return null;
  const b=new Date(m.birthday+'T00:00:00');
  let a=TODAY.getFullYear()-b.getFullYear();
  if(TODAY.getMonth()<b.getMonth()||(TODAY.getMonth()===b.getMonth()&&TODAY.getDate()<b.getDate())) a--;
  return a; }
function ageGroupOf(a){ if(a==null) return null;
  if(a<13) return AGE_GROUPS[0]; if(a<18) return AGE_GROUPS[1];
  if(a<31) return AGE_GROUPS[2]; if(a<60) return AGE_GROUPS[3]; return AGE_GROUPS[4]; }
function eduGroupOf(e){ if(!e) return null;
  if(['D-1','D-2','D-3'].includes(e)) return 'Diploma'; return e; }

function enrich(m){
  m.age = ageOf(m);
  m.ageGroup = m.status==='Meninggal' ? null : ageGroupOf(m.age);
  m.eduGroup = eduGroupOf(m.edu);
  m.joinYear = m.joined ? +m.joined.slice(0,4) : null;
  return m;
}

/* ---------- Manajemen Token Sesi Klien ---------- */
function getAuthToken() {
  return sessionStorage.getItem('ecclivion_auth_token') || localStorage.getItem('ecclivion_auth_token') || null;
}
function setAuthToken(token, persist = false) {
  if (!token) {
    sessionStorage.removeItem('ecclivion_auth_token');
    localStorage.removeItem('ecclivion_auth_token');
  } else if (persist) {
    localStorage.setItem('ecclivion_auth_token', token);
    sessionStorage.setItem('ecclivion_auth_token', token);
  } else {
    sessionStorage.setItem('ecclivion_auth_token', token);
    localStorage.removeItem('ecclivion_auth_token');
  }
}
function clearAuthToken() {
  sessionStorage.removeItem('ecclivion_auth_token');
  localStorage.removeItem('ecclivion_auth_token');
}
function authHeaders(extra = {}) {
  const token = getAuthToken();
  const h = { ...extra };
  if (token) h['Authorization'] = `Bearer ${token}`;
  return h;
}
function handleUnauthorized() {
  clearAuthToken();
  if (typeof logout === 'function' && S.auth) {
    logout();
  }
}

/* ---------- Data provider ---------- */
const OFFLINE_MSG = 'Mode Offline: data hanya dapat dilihat. Perubahan tidak dapat disimpan sampai server kembali terhubung.';
async function loadData(){
  if (window.ECCLIVION_DATA){ S.demo = true; return window.ECCLIVION_DATA; }
  const res = await fetch('/api/bootstrap', { headers: authHeaders() });
  if (res.status === 401) {
    handleUnauthorized();
    throw new Error('Sesi telah berakhir. Silakan login kembali.');
  }
  if(!res.ok) throw new Error('Gagal memuat data dari server');
  return res.json();
}
async function apiSave(member, isNew){
  if (S.offline) throw new Error(OFFLINE_MSG);
  if (S.demo) return member;
  const res = await fetch(isNew ? '/api/members' : `/api/members/${encodeURIComponent(member.id)}`,
    { method:isNew?'POST':'PUT', headers: authHeaders({'Content-Type':'application/json'}), body:JSON.stringify(member) });
  if (res.status === 401) { handleUnauthorized(); }
  if(!res.ok) throw new Error((await res.json()).error || 'Gagal menyimpan');
  return res.json();
}
async function apiDelete(id){
  if (S.offline) throw new Error(OFFLINE_MSG);
  if (S.demo) return;
  const res = await fetch(`/api/members/${encodeURIComponent(id)}`, {method:'DELETE', headers: authHeaders() });
  if (res.status === 401) { handleUnauthorized(); }
  if(!res.ok) throw new Error('Gagal menghapus');
}
async function apiCall(url, method, body){
  if (S.offline) throw new Error(OFFLINE_MSG);
  if (S.demo) return {};
  const headers = authHeaders(body ? {'Content-Type':'application/json'} : {});
  const res = await fetch(url, {
    method, headers,
    body: body ? JSON.stringify(body) : undefined });
  if (res.status === 401 && !url.includes('/api/auth/login')) {
    handleUnauthorized();
  }
  if(!res.ok) throw new Error((await res.json().catch(()=>({}))).error || 'Operasi gagal');
  return res.json().catch(()=>({}));
}
const apiFamilyAdd    = f      => apiCall('/api/families','POST',f);
const apiFamilyDelete = id     => apiCall(`/api/families/${encodeURIComponent(id)}`,'DELETE');
const apiMinistryAdd  = x      => apiCall('/api/ministry','POST',x);
const apiMinistrySave = (id,x) => apiCall(`/api/ministry/${id}`,'PUT',x);
const apiMinistryDelete = id   => apiCall(`/api/ministry/${id}`,'DELETE');
const apiLookupAdd    = (kind,x)    => apiCall(`/api/${kind}`,'POST',x);
const apiLookupSave   = (kind,x)    => apiCall(`/api/${kind}/${x.id}`,'PUT',x);
const apiLookupDelete = (kind,id)   => apiCall(`/api/${kind}/${id}`,'DELETE');

/* ---------- Sinkronisasi koleksi draft jurnal ke server ----------
   receipt_journals & receivable_journals dibuat/diubah langsung di S.data
   oleh alur "Buat Draft Jurnal". Fungsi ini menyimpannya ke tabel
   app_collections agar tidak hilang saat halaman dimuat ulang. */
const SYNC_COLLECTIONS = ['receipt_journals','receivable_journals','dep_journals'];
const _syncSnap = {};
function syncCollections(){
  if (S.demo || S.offline || !S.data) return;
  for (const name of SYNC_COLLECTIONS){
    const cur = JSON.stringify(S.data[name] || []);
    if (_syncSnap[name] === cur) continue;
    _syncSnap[name] = cur;
    apiCall(`/api/collections/${name}`, 'PUT', { data: S.data[name] || [] })
      .catch(()=>{ delete _syncSnap[name]; });   // gagal -> coba lagi di siklus berikut
  }
}
function initCollectionSync(){
  if (S.demo || S.offline) return;
  for (const name of SYNC_COLLECTIONS)
    _syncSnap[name] = JSON.stringify(S.data?.[name] || []);
  window.addEventListener('hashchange', ()=>syncCollections());
  setInterval(()=>syncCollections(), 15000);
  window.addEventListener('beforeunload', ()=>{
    if (S.demo || !S.data || !navigator.sendBeacon) return;
    for (const name of SYNC_COLLECTIONS){
      const cur = JSON.stringify(S.data[name] || []);
      if (_syncSnap[name] === cur) continue;
      navigator.sendBeacon(`/api/collections/${name}`,
        new Blob([JSON.stringify({data:S.data[name]||[]})], {type:'application/json'}));
    }
  });
}

/* ---------- Toast ---------- */
let toastT=null;
function toast(msg){
  $('.toast')?.remove();
  const el=document.createElement('div'); el.className='toast';
  el.innerHTML=`<span class="dot"></span>${esc(msg)}`;
  document.body.appendChild(el);
  clearTimeout(toastT); toastT=setTimeout(()=>el.remove(), 3200);
}

/* ---------- Helper Hak Akses (RBAC Permission Check) ---------- */
function hasPerm(permName){
  if (!S.auth) return false;
  /* Mode offline: hanya izin melihat — semua tombol tambah/ubah/hapus/setujui nonaktif */
  if (S.offline) {
    permName = [].concat(permName).filter(p => /^view_/.test(p));   /* tetap dibatasi hak lihat milik peran pengguna */
    if (!permName.length) return false;
  }
  const userRole = (S.auth.role || '').trim();
  if (userRole.toLowerCase() === 'super_admin') return true;
  if (!S.data || !S.data.roles) return false;
  const roleObj = S.data.roles.find(r => (r.name||'').toLowerCase() === userRole.toLowerCase());
  if (!roleObj) return false;
  if (roleObj.is_system && roleObj.name === 'super_admin') return true;
  if (roleObj.is_active === false) return false;
  const perms = roleObj.permissions || [];
  if (Array.isArray(permName)) return permName.some(p => perms.includes(p));
  return perms.includes(permName);
}

/* ============================================================
   ROUTING
   ============================================================ */
const PAGES = {
  'dashboard'      : {title:'Dashboard', crumb:'Ringkasan jemaat & statistik', perm:null, render:()=>renderDashboard()},
  'sinode'         : {title:'Sinode Wilayah', crumb:'Modul Manajemen · Daftar sinode wilayah GKI', perm:['view_synod','synod_stats'], render:()=>renderSynods()},
  'klasis'         : {title:'Klasis', crumb:'Modul Manajemen · Daftar klasis GKI per sinode wilayah', perm:['view_classis','classist_stats'], render:()=>renderKlasis()},
  'gereja'         : {title:'Database Gereja', crumb:'Modul Manajemen · Daftar gereja GKI per klasis', perm:'view_church', render:()=>renderChurches()},
  'pendeta'        : {title:'Database Pendeta', crumb:'Modul Manajemen · Data pendeta & riwayat pentahbisan', perm:'view_pastor', render:()=>renderPastors()},
  'anggota'        : {title:'Database Anggota', crumb:'Modul Manajemen · Data induk jemaat', perm:'view_member', render:()=>renderMembers()},
  'aset'           : {title:'Daftar Aset Tetap', crumb:'Modul Manajemen · Register aset tetap gereja', perm:'view_asset', render:()=>renderAssets()},
  'depresiasi'     : {title:'Depresiasi Aset Tetap', crumb:'Modul Manajemen · Perhitungan & pembuatan jurnal penyusutan', perm:'view_depreciation', render:()=>renderDepreciation()},
  'jurnal-depresiasi': {title:'Jurnal Penyusutan', crumb:'Modul Manajemen · Daftar jurnal penyusutan yang telah dibuat', perm:'view_depreciation', render:()=>renderDepJournal()},
  'coa'            : {title:'Chart of Accounts', crumb:'Pengaturan · Bagan akun keuangan gereja', perm:'view_coa', render:()=>renderAccounts()},
  'departemen'     : {title:'Bidang & Departemen', crumb:'Pengaturan · Badan pelayanan gereja', perm:'view_department', render:()=>renderDepartments()},
  'jabatan'        : {title:'Jabatan', crumb:'Pengaturan · Jabatan pelayanan', perm:'view_position', render:()=>renderTitles()},
  'status-pendeta' : {title:'Status Pendeta', crumb:'Pengaturan · Status Pendeta', perm:'view_position', render:()=>renderPastorStatus()},
  'wilayah'        : {title:'Wilayah', crumb:'Settings / Master Data / Wilayah', perm:'view_master_data', render:()=>renderRegions()},
  'kategori-aset'  : {title:'Kategori Aset', crumb:'Settings / Kategori Aset', perm:'view_asset', render:()=>renderAssetCategories()},
  'status-aset'    : {title:'Status Aset', crumb:'Settings / Status Aset', perm:'view_asset', render:()=>renderAssetStatuses()},
  'status-anggota' : {title:'Status Anggota', crumb:'Settings / Status Anggota', perm:'view_member', render:()=>renderMemberStatuses()},
  'suku'           : {title:'Data Suku', crumb:'Settings / Master Data / Suku', perm:'view_master_data', render:()=>renderEthnicities()},
  'golongan-darah' : {title:'Data Golongan Darah', crumb:'Settings / Master Data / Golongan Darah', perm:'view_master_data', render:()=>renderBloodTypes()},
  'pekerjaan'      : {title:'Data Pekerjaan', crumb:'Settings / Master Data / Pekerjaan', perm:'view_master_data', render:()=>renderOccupations()},
  'customer'       : {title:'Customer', crumb:'Pengaturan · Data pelanggan / penyewa', perm:'view_customer', render:()=>renderContacts('customer')},
  'vendor'         : {title:'Vendor', crumb:'Pengaturan · Data pemasok & rekanan', perm:'view_vendor', render:()=>renderContacts('vendor')},
  'donor'          : {title:'Donor', crumb:'Pengaturan · Data donatur', perm:'view_donor', render:()=>renderContacts('donor')},
  'kegiatan'       : {title:'Kegiatan', crumb:'Pengaturan · Aktivitas penerimaan & pengeluaran', perm:'view_department', render:()=>renderActivities()},
  'anggaran-dashboard' : {title:'Dashboard Anggaran', crumb:'Modul Keuangan · Ringkasan anggaran & realisasi', perm:'view_budget_dashboard', render:()=>renderBudgetDashboard()},
  'daftar-anggaran'    : {title:'Daftar Anggaran', crumb:'Modul Keuangan · Perbandingan anggaran tahun sebelumnya vs tahun berjalan beserta varian', perm:'view_budget', render:()=>renderBudgetList()},
  'anggaran-penerimaan': {title:'Anggaran Penerimaan', crumb:'Modul Keuangan · Entry anggaran penerimaan per kegiatan', perm:'view_budget', render:()=>renderIncomeBudget()},
  'anggaran-pengeluaran': {title:'Anggaran Pengeluaran', crumb:'Modul Keuangan · Entry anggaran pengeluaran per kegiatan dan departemen', perm:'view_budget', render:()=>renderExpenseBudget()},
  'approval-anggaran'  : {title:'Approval Anggaran', crumb:'Modul Keuangan · Review dan setujui atau tolak pengajuan anggaran dari departemen', perm:['approve_budget','manage_budget'], render:()=>renderBudgetApproval()},
  'penerimaan-tunai'   : {title:'Penerimaan Tunai', crumb:'Modul Keuangan · Pencatatan penerimaan kas & bank per kegiatan', perm:'view_receipt', render:()=>renderCashReceipts()},
  'penerimaan-penagihan': {title:'Penerimaan Dengan Penagihan', crumb:'Modul Keuangan · Invoice penagihan & pelunasan piutang', perm:'view_receipt', render:()=>renderArInvoices()},
  'approval-penerimaan': {title:'Approval Penerimaan', crumb:'Modul Keuangan · Review dan setujui pengajuan penerimaan tunai & penagihan', perm:['approve_receipt','manage_receipt'], render:()=>renderReceiptApproval()},
  'jurnal-penerimaan'  : {title:'Jurnal Penerimaan', crumb:'Keuangan · Penerimaan · Jurnal Penerimaan', perm:'view_receipt', render:()=>renderReceiptJournal()},
  'jurnal-piutang'     : {title:'Jurnal Piutang', crumb:'Keuangan · Penerimaan · Jurnal Piutang', perm:'view_receivable_journal', render:()=>renderReceivableJournal()},
  'approval-jurnal'    : {title:'Approval Jurnal', crumb:'Kelola persetujuan jurnal lintas modul secara bertingkat', perm:['approve_receipt_journal','manage_receipt'], render:()=>renderJournalApproval()},
  'uang-muka'          : {title:'Pengeluaran Uang Muka', crumb:'Modul Keuangan · Pengajuan & pertanggungjawaban uang muka kegiatan', perm:['view_advance','view_advance_request'], render:()=>renderCashAdvances()},
  'approval-uang-muka' : {title:'Approval Pengeluaran Uang Muka', crumb:'Kelola persetujuan dan jurnal pengajuan uang muka', perm:['approve_advance_request','manage_advance'], render:()=>renderAdvanceApproval()},
  'pertanggungjawaban-um': {title:'Pertanggungjawaban Uang Muka', crumb:'Modul Keuangan · Pertanggungjawaban realisasi uang muka kegiatan', perm:['view_advance','view_advance_request','create_advance_settlement'], render:()=>renderSettlements()},
  'pengeluaran-tunai'  : {title:'Pengeluaran Tunai', crumb:'Modul Keuangan · Pencatatan pengeluaran kas & bank per kegiatan', perm:'view_expense', render:()=>renderCashExpenses()},
  'pengeluaran-penagihan': {title:'Pengeluaran Dari Penagihan', crumb:'Modul Keuangan · Utang usaha & invoice vendor (accounts payable)', perm:'view_expense', render:()=>renderApInvoices()},
  'approval-pengeluaran': {title:'Approval Pengeluaran', crumb:'Modul Keuangan · Review dan setujui pengajuan pengeluaran tunai & penagihan', perm:['approve_expense','manage_expense'], render:()=>renderExpenseApproval()},
  'jurnal-pengeluaran' : {title:'Jurnal Pengeluaran', crumb:'Daftar jurnal pengeluaran dari seluruh modul dalam satu tabel jurnal', perm:'view_expense', render:()=>renderExpenseJournal()},
  'jurnal-utang'       : {title:'Jurnal Utang', crumb:'Keuangan · Pengeluaran · Jurnal Utang', perm:'view_payable_journal', render:()=>renderPayableJournal()},
  'approval-jurnal-pengeluaran': {title:'Approval Jurnal', crumb:'Kelola persetujuan jurnal pengeluaran secara bertingkat', perm:['approve_expense_journal','manage_expense'], render:()=>renderExpenseJournalApproval()},
  'neraca-pembuka'     : {title:'Neraca Pembuka', crumb:'Akuntansi (ISAK 35) · Laporan Keuangan Standar Entitas Keagamaan & ISAK 35', perm:'view_opening_balance', render:()=>renderOpeningBalance()},
  'jurnal-umum'        : {title:'Jurnal Umum', crumb:'Akuntansi (ISAK 35) · Laporan Keuangan Standar Entitas Keagamaan & ISAK 35', perm:'view_general_journal', render:()=>renderGeneralJournal()},
  'buku-besar'         : {title:'Buku Besar', crumb:'Telusuri mutasi dan saldo berjalan per akun. Saldo awal dihitung dari neraca pembuka yang sudah diposting ditambah mutasi sebelum periode filter.', perm:'view_general_ledger', render:()=>renderGeneralLedger()},
  'neraca-percobaan'   : {title:'Neraca Percobaan', crumb:'Akuntansi (ISAK 35) · Laporan Keuangan Standar Entitas Keagamaan & ISAK 35', perm:'view_trial_balance', render:()=>renderTrialBalance()},
  'laporan-keuangan'   : {title:'Laporan Keuangan', crumb:'Akuntansi (ISAK 35) · Laporan Keuangan Standar Entitas Keagamaan & ISAK 35 — Dana Tanpa & Dengan Pembatasan', perm:'view_financial_report', render:()=>renderFinancialReports()},
  'tutup-buku'         : {title:'Tutup Buku', crumb:'Akuntansi (ISAK 35) · Laporan Keuangan Standar Entitas Keagamaan & ISAK 35', perm:['post_closing_journal','manage_closing'], render:()=>renderClosing()},
  'setting-pengguna'   : {title:'Setting Pengguna', crumb:'Pengaturan · Identitas organisasi, periode pembukuan, dan tanda tangan', perm:'view_settings', render:()=>renderUserSettings()},
  'user-management'    : {title:'User Management', crumb:'System · User Management', perm:'view_user', render:()=>renderUserManagement()},
  'role-management'    : {title:'Role Management', crumb:'System · Role Management', perm:'view_role', render:()=>renderRoleManagement()},
  'permission-management': {title:'Permission Management', crumb:'System · Permission Management', perm:'view_permission', render:()=>renderPermissionManagement()},
  'audit-logs'         : {title:'Audit Logs', crumb:'System · Users Activity Log', perm:'view_audit_log', render:()=>renderAuditLogs()},
  'pemeriksaan'        : {title:'Pemeriksaan Sistem', crumb:'Pengaturan · Uji keutuhan data &amp; catatan galat runtime', perm:'view_diagnostics', render:()=>renderDiagnostics()},
  'backup-restore'     : {title:'Backup & Restore', crumb:'System · Kelola backup database terenkripsi untuk keamanan data organisasi', perm:'view_backup', render:()=>renderBackupRestore()},
  'lap-posisi'         : {title:'Laporan Posisi Keuangan', crumb:'Sentral Laporan · Unified Reports Console', perm:'view_financial_report', render:()=>renderSentralLaporan('lap-posisi')},
  'lap-komprehensif'   : {title:'Laporan Penghasilan Komprehensif', crumb:'Sentral Laporan · Unified Reports Console', perm:'view_financial_report', render:()=>renderSentralLaporan('lap-komprehensif')},
  'lap-asetneto'       : {title:'Laporan Perubahan Aset Neto', crumb:'Sentral Laporan · Unified Reports Console', perm:'view_financial_report', render:()=>renderSentralLaporan('lap-asetneto')},
  'lap-aruskas'        : {title:'Laporan Arus Kas', crumb:'Sentral Laporan · Unified Reports Console', perm:'view_financial_report', render:()=>renderSentralLaporan('lap-aruskas')},
  'lap-jurnal'         : {title:'Transaksi/Jurnal', crumb:'Sentral Laporan · Unified Reports Console', perm:'view_general_journal', render:()=>renderSentralLaporan('lap-jurnal')},
  'lap-bukubesar'      : {title:'Buku Besar', crumb:'Sentral Laporan · Unified Reports Console', perm:'view_general_ledger', render:()=>renderSentralLaporan('lap-bukubesar')},
  'lap-neraca-percobaan': {title:'Neraca Percobaan', crumb:'Sentral Laporan · Unified Reports Console', perm:'view_trial_balance', render:()=>renderSentralLaporan('lap-neraca-percobaan')},
  'lap-anggaran'       : {title:'Laporan Anggaran dan Realisasi', crumb:'Sentral Laporan · Unified Reports Console', perm:'view_budget', render:()=>renderSentralLaporan('lap-anggaran')},
  'lap-aset'           : {title:'Daftar Aset Tetap', crumb:'Sentral Laporan · Unified Reports Console', perm:'view_asset', render:()=>renderSentralLaporan('lap-aset')},
  'lap-kasbank'        : {title:'Buku Kas & Bank', crumb:'Sentral Laporan · Unified Reports Console', perm:'view_cash_bank', render:()=>renderSentralLaporan('lap-kasbank')},
  'keu-kas'            : {title:'Kas & Bank', crumb:'Modul Keuangan · Buku kas & bank — mutasi masuk/keluar dari seluruh modul', perm:'view_cash_bank', render:()=>renderCashBank()}
};

function route(){
  // Jangan jalankan routing bila shell aplikasi belum/tidak ada (mis. sedang di halaman login)
  if(!S.auth || !document.getElementById('content') || !document.getElementById('pageTitle')) return;
  const key = (location.hash.replace('#/','') || 'dashboard');
  const page = PAGES[key] ? key : 'dashboard';

  // Verification Hak Akses (RBAC Check)
  const reqPerm = PAGES[page]?.perm;
  if (reqPerm && !hasPerm(reqPerm)) {
    $('#pageTitle').textContent = 'Akses Ditolak';
    $('#pageCrumb').textContent = 'Keamanan · Hak Akses Dibatasi';
    Object.values(S.charts).forEach(c=>c.destroy()); S.charts={};
    S.openSlicer=null;
    $('#content').innerHTML = `
      <div class="card" style="padding:48px 24px; text-align:center; max-width:540px; margin:40px auto">
        <div style="font-size:48px; margin-bottom:12px; color:#C0392B">🔒</div>
        <h3 style="margin:0 0 8px; color:var(--navy); font-size:18px">Akses Halaman Dibatasi</h3>
        <p style="color:var(--muted); font-size:13.5px; margin:0 0 20px; line-height:1.6">
          Peran Anda (<b>${esc(authRole())}</b>) tidak memiliki izin <code>${esc(Array.isArray(reqPerm)?reqPerm.join(' / '):reqPerm)}</code> untuk mengakses halaman ini.
        </p>
        <button class="btn btn-blue" onclick="location.hash='#/dashboard'">Kembali ke Dashboard</button>
      </div>`;
    $('.sidebar')?.classList.remove('open');
    return;
  }

  $$('.nav-item').forEach(b=>b.classList.toggle('active', b.dataset.page===page));
  const activeBtn = document.querySelector(`.nav-item[data-page="${page}"]`);
  const activeGrp = activeBtn && activeBtn.closest('.nav-group');
  if(activeGrp && !activeGrp.classList.contains('open')){
    activeGrp.classList.add('open');
    const head = activeGrp.querySelector('.nav-group-head');
    if(head) head.setAttribute('aria-expanded','true');
  }
  $('#pageTitle').textContent = PAGES[page].title;
  $('#pageCrumb').textContent = PAGES[page].crumb;
  Object.values(S.charts).forEach(c=>c.destroy()); S.charts={};
  S.openSlicer=null;
  PAGES[page].render();
  $('.sidebar').classList.remove('open');
}

/* Update visibilitas menu sidebar sesuai hak akses peran pengguna */
function updateSidebarPermissions(){
  const nav = document.querySelector('#sidebar nav');
  if (!nav) return;

  $$('.nav-item', nav).forEach(b => {
    const page = b.dataset.page;
    const reqPerm = PAGES[page]?.perm;
    if (reqPerm && !hasPerm(reqPerm)) {
      b.style.display = 'none';
    } else {
      b.style.display = '';
    }
  });

  $$('.nav-group', nav).forEach(grp => {
    const visibleSubs = $$('.nav-item', grp).filter(b => b.style.display !== 'none');
    grp.style.display = visibleSubs.length ? '' : 'none';
  });

  const children = [...nav.children];
  children.forEach((child, idx) => {
    if (child.classList.contains('nav-label')) {
      let hasVisible = false;
      for (let i = idx + 1; i < children.length; i++) {
        const sibling = children[i];
        if (sibling.classList.contains('nav-label')) break;
        if (sibling.style.display !== 'none') {
          hasVisible = true;
          break;
        }
      }
      child.style.display = hasVisible ? '' : 'none';
    }
  });
}

/* ============================================================
   SHELL
   ============================================================ */
function buildShell(){
  const logoSrc = window.ECCLIVION_LOGO || 'assets/logo.png';
  document.body.innerHTML = `
  <div class="app">
    <aside class="sidebar" id="sidebar">
      <div class="brand">
        <div class="brand-logo"><img src="${logoSrc}" alt="Logo Ecclivion"
             onerror="this.style.display='none'; this.parentNode.insertAdjacentHTML('beforeend', logoCadangan(34));"></div>
        <div>
          <div class="brand-name">Ecclivion</div>
          <div class="brand-sub">Church Finance &amp; Management</div>
        </div>
      </div>
      <button class="side-toggle" id="sideToggle" type="button"
        aria-controls="sidebar" aria-expanded="true"
        title="Sembunyikan menu samping">
        <span class="side-toggle-track"><span class="side-toggle-knob"></span></span>
        <span class="side-toggle-label">Menu</span>
      </button>
      <nav class="nav" aria-label="Menu utama">
        <div class="nav-label">Manajemen</div>
        <button class="nav-item" data-page="dashboard">${IC.dash}<span>Dashboard</span></button>
        <button class="nav-item" data-page="sinode">${IC.synod}<span>Sinode Wilayah</span></button>
        <button class="nav-item" data-page="klasis">${IC.klasis}<span>Klasis</span></button>
        <button class="nav-item" data-page="gereja">${IC.church}<span>Database Gereja</span></button>
        <button class="nav-item" data-page="pendeta">${IC.pastor}<span>Database Pendeta</span></button>
        <button class="nav-item" data-page="anggota">${IC.users}<span>Database Anggota</span></button>
        <div class="nav-group" data-group="db-aset-tetap">
          <button class="nav-group-head" type="button" data-group-btn="db-aset-tetap" aria-expanded="false">${IC.asset}<span>Database Aset Tetap</span><span class="chev">${IC.chev}</span></button>
          <div class="nav-group-body">
            <button class="nav-item nav-sub" data-page="aset"><span class="nav-dot" aria-hidden="true"></span><span>Daftar Aset Tetap</span></button>
            <button class="nav-item nav-sub" data-page="depresiasi"><span class="nav-dot" aria-hidden="true"></span><span>Depresiasi Aset Tetap</span></button>
            <button class="nav-item nav-sub" data-page="jurnal-depresiasi"><span class="nav-dot" aria-hidden="true"></span><span>Jurnal Depresiasi</span></button>
          </div>
        </div>
        <div class="nav-label">Keuangan</div>
        <div class="nav-group" data-group="anggaran">
          <button class="nav-group-head" type="button" data-group-btn="anggaran" aria-expanded="false">${IC.budgetDash}<span>Anggaran</span><span class="chev">${IC.chev}</span></button>
          <div class="nav-group-body">
            <button class="nav-item nav-sub" data-page="anggaran-dashboard"><span class="nav-dot" aria-hidden="true"></span><span>Dashboard Anggaran</span></button>
            <button class="nav-item nav-sub" data-page="daftar-anggaran"><span class="nav-dot" aria-hidden="true"></span><span>Daftar Anggaran</span></button>
            <button class="nav-item nav-sub" data-page="anggaran-penerimaan"><span class="nav-dot" aria-hidden="true"></span><span>Anggaran Penerimaan</span></button>
            <button class="nav-item nav-sub" data-page="anggaran-pengeluaran"><span class="nav-dot" aria-hidden="true"></span><span>Anggaran Pengeluaran</span></button>
            <button class="nav-item nav-sub" data-page="approval-anggaran"><span class="nav-dot" aria-hidden="true"></span><span>Approval Anggaran</span></button>
          </div>
        </div>
        <div class="nav-group" data-group="penerimaan">
          <button class="nav-group-head" type="button" data-group-btn="penerimaan" aria-expanded="false">${IC.cash}<span>Penerimaan</span><span class="chev">${IC.chev}</span></button>
          <div class="nav-group-body">
            <button class="nav-item nav-sub" data-page="penerimaan-tunai"><span class="nav-dot" aria-hidden="true"></span><span>Penerimaan Tunai</span></button>
            <button class="nav-item nav-sub" data-page="penerimaan-penagihan"><span class="nav-dot" aria-hidden="true"></span><span>Penerimaan Dengan Penagihan</span></button>
            <button class="nav-item nav-sub" data-page="approval-penerimaan"><span class="nav-dot" aria-hidden="true"></span><span>Approval Penerimaan</span></button>
            <button class="nav-item nav-sub" data-page="jurnal-penerimaan"><span class="nav-dot" aria-hidden="true"></span><span>Jurnal Penerimaan</span></button>
            <button class="nav-item nav-sub" data-page="jurnal-piutang"><span class="nav-dot" aria-hidden="true"></span><span>Jurnal Piutang</span></button>
            <button class="nav-item nav-sub" data-page="approval-jurnal"><span class="nav-dot" aria-hidden="true"></span><span>Approval Jurnal Penerimaan</span></button>
          </div>
        </div>
        <div class="nav-group" data-group="pengeluaran">
          <button class="nav-group-head" type="button" data-group-btn="pengeluaran" aria-expanded="false">${IC.expense}<span>Pengeluaran</span><span class="chev">${IC.chev}</span></button>
          <div class="nav-group-body">
            <button class="nav-item nav-sub" data-page="uang-muka"><span class="nav-dot" aria-hidden="true"></span><span>Pengeluaran Uang Muka</span></button>
            <button class="nav-item nav-sub" data-page="approval-uang-muka"><span class="nav-dot" aria-hidden="true"></span><span>Approval Uang Muka</span></button>
            <button class="nav-item nav-sub" data-page="pertanggungjawaban-um"><span class="nav-dot" aria-hidden="true"></span><span>Pertanggungjawaban Uang Muka</span></button>
            <button class="nav-item nav-sub" data-page="pengeluaran-tunai"><span class="nav-dot" aria-hidden="true"></span><span>Pengeluaran Tunai</span></button>
            <button class="nav-item nav-sub" data-page="pengeluaran-penagihan"><span class="nav-dot" aria-hidden="true"></span><span>Pengeluaran Dari Penagihan</span></button>
            <button class="nav-item nav-sub" data-page="approval-pengeluaran"><span class="nav-dot" aria-hidden="true"></span><span>Approval Pengeluaran</span></button>
            <button class="nav-item nav-sub" data-page="jurnal-pengeluaran"><span class="nav-dot" aria-hidden="true"></span><span>Jurnal Pengeluaran</span></button>
            <button class="nav-item nav-sub" data-page="jurnal-utang"><span class="nav-dot" aria-hidden="true"></span><span>Jurnal Utang</span></button>
            <button class="nav-item nav-sub" data-page="approval-jurnal-pengeluaran"><span class="nav-dot" aria-hidden="true"></span><span>Approval Jurnal Pengeluaran</span></button>
          </div>
        </div>
        <button class="nav-item" data-page="keu-kas">${IC.cash}<span>Kas &amp; Bank</span></button>
        <div class="nav-label">Akuntansi (ISAK 35)</div>
        <button class="nav-item" data-page="neraca-pembuka">${IC.scale}<span>Neraca Pembuka</span></button>
        <button class="nav-item" data-page="jurnal-umum">${IC.journal}<span>Jurnal Umum</span></button>
        <button class="nav-item" data-page="buku-besar">${IC.report}<span>Buku Besar</span></button>
        <button class="nav-item" data-page="neraca-percobaan">${IC.scale}<span>Neraca Percobaan</span></button>
        <button class="nav-item" data-page="laporan-keuangan">${IC.report}<span>Laporan Keuangan</span></button>
        <button class="nav-item" data-page="tutup-buku">${IC.approve}<span>Tutup Buku</span></button>
        <div class="nav-label">Sentral Laporan</div>
        <div class="nav-group open" data-group="lap-keuangan">
          <button class="nav-group-head" type="button" data-group-btn="lap-keuangan" aria-expanded="true">${IC.report}<span>Laporan Keuangan</span><span class="chev">${IC.chev}</span></button>
          <div class="nav-group-body">
            <button class="nav-item nav-sub" data-page="lap-posisi"><span class="nav-dot" aria-hidden="true"></span><span>Laporan Posisi Keuangan</span></button>
            <button class="nav-item nav-sub" data-page="lap-komprehensif"><span class="nav-dot" aria-hidden="true"></span><span>Laporan Penghasilan Komprehensif</span></button>
            <button class="nav-item nav-sub" data-page="lap-asetneto"><span class="nav-dot" aria-hidden="true"></span><span>Laporan Perubahan Aset Neto</span></button>
            <button class="nav-item nav-sub" data-page="lap-aruskas"><span class="nav-dot" aria-hidden="true"></span><span>Laporan Arus Kas</span></button>
          </div>
        </div>
        <div class="nav-group" data-group="lap-pembukuan">
          <button class="nav-group-head" type="button" data-group-btn="lap-pembukuan" aria-expanded="false">${IC.book||IC.report}<span>Pembukuan</span><span class="chev">${IC.chev}</span></button>
          <div class="nav-group-body">
            <button class="nav-item nav-sub" data-page="lap-jurnal"><span class="nav-dot" aria-hidden="true"></span><span>Transaksi/Jurnal</span></button>
            <button class="nav-item nav-sub" data-page="lap-bukubesar"><span class="nav-dot" aria-hidden="true"></span><span>Buku Besar</span></button>
            <button class="nav-item nav-sub" data-page="lap-neraca-percobaan"><span class="nav-dot" aria-hidden="true"></span><span>Neraca Percobaan</span></button>
            <button class="nav-item nav-sub" data-page="lap-kasbank"><span class="nav-dot" aria-hidden="true"></span><span>Buku Kas &amp; Bank</span></button>
          </div>
        </div>
        <div class="nav-group" data-group="lap-tambahan">
          <button class="nav-group-head" type="button" data-group-btn="lap-tambahan" aria-expanded="false">${IC.report}<span>Laporan Tambahan</span><span class="chev">${IC.chev}</span></button>
          <div class="nav-group-body">
            <button class="nav-item nav-sub" data-page="lap-anggaran"><span class="nav-dot" aria-hidden="true"></span><span>Laporan Anggaran dan Realisasi</span></button>
            <button class="nav-item nav-sub" data-page="lap-aset"><span class="nav-dot" aria-hidden="true"></span><span>Daftar Aset Tetap</span></button>
          </div>
        </div>
        <div class="nav-label">Pengaturan</div>
        <div class="nav-group" data-group="akses-pengguna">
          <button class="nav-group-head" type="button" data-group-btn="akses-pengguna" aria-expanded="false">${IC.gear||IC.badge}<span>Akses &amp; Pengguna</span><span class="chev">${IC.chev}</span></button>
          <div class="nav-group-body">
            <button class="nav-item nav-sub" data-page="setting-pengguna"><span class="nav-dot" aria-hidden="true"></span><span>Setting Pengguna</span></button>
            <button class="nav-item nav-sub" data-page="user-management"><span class="nav-dot" aria-hidden="true"></span><span>User Management</span></button>
            <button class="nav-item nav-sub" data-page="role-management"><span class="nav-dot" aria-hidden="true"></span><span>Role Management</span></button>
            <button class="nav-item nav-sub" data-page="permission-management"><span class="nav-dot" aria-hidden="true"></span><span>Permission Management</span></button>
          </div>
        </div>
        <div class="nav-group" data-group="master-data">
          <button class="nav-group-head" type="button" data-group-btn="master-data" aria-expanded="false">${IC.coa}<span>Master Data</span><span class="chev">${IC.chev}</span></button>
          <div class="nav-group-body">
            <button class="nav-item nav-sub" data-page="coa"><span class="nav-dot" aria-hidden="true"></span><span>Chart of Accounts</span></button>
            <button class="nav-item nav-sub" data-page="departemen"><span class="nav-dot" aria-hidden="true"></span><span>Bidang &amp; Departemen</span></button>
            <button class="nav-item nav-sub" data-page="kegiatan"><span class="nav-dot" aria-hidden="true"></span><span>Kegiatan</span></button>
            <button class="nav-item nav-sub" data-page="jabatan"><span class="nav-dot" aria-hidden="true"></span><span>Jabatan</span></button>
            <button class="nav-item nav-sub" data-page="status-pendeta"><span class="nav-dot" aria-hidden="true"></span><span>Status Pendeta</span></button>
            <button class="nav-item nav-sub" data-page="status-anggota"><span class="nav-dot" aria-hidden="true"></span><span>Status Anggota</span></button>
            <button class="nav-item nav-sub" data-page="suku"><span class="nav-dot" aria-hidden="true"></span><span>Data Suku</span></button>
            <button class="nav-item nav-sub" data-page="golongan-darah"><span class="nav-dot" aria-hidden="true"></span><span>Data Golongan Darah</span></button>
            <button class="nav-item nav-sub" data-page="pekerjaan"><span class="nav-dot" aria-hidden="true"></span><span>Data Pekerjaan</span></button>
            <button class="nav-item nav-sub" data-page="wilayah"><span class="nav-dot" aria-hidden="true"></span><span>Data Wilayah</span></button>
            <button class="nav-item nav-sub" data-page="customer"><span class="nav-dot" aria-hidden="true"></span><span>Customer</span></button>
            <button class="nav-item nav-sub" data-page="vendor"><span class="nav-dot" aria-hidden="true"></span><span>Vendor</span></button>
            <button class="nav-item nav-sub" data-page="donor"><span class="nav-dot" aria-hidden="true"></span><span>Donor</span></button>
          </div>
        </div>
        <div class="nav-group" data-group="aset-tetap">
          <button class="nav-group-head" type="button" data-group-btn="aset-tetap" aria-expanded="false">${IC.asset||IC.badge}<span>Aset Tetap</span><span class="chev">${IC.chev}</span></button>
          <div class="nav-group-body">
            <button class="nav-item nav-sub" data-page="kategori-aset"><span class="nav-dot" aria-hidden="true"></span><span>Kategori Aset Tetap</span></button>
            <button class="nav-item nav-sub" data-page="status-aset"><span class="nav-dot" aria-hidden="true"></span><span>Status Aset Tetap</span></button>
          </div>
        </div>
        <button class="nav-item" data-page="audit-logs">${IC.shield||IC.eye}<span>Audit Logs</span></button>
        <button class="nav-item" data-page="pemeriksaan">${IC.shield||IC.check||IC.eye}<span>Pemeriksaan Sistem</span></button>
        <button class="nav-item" data-page="backup-restore">${IC.download}<span>Backup &amp; Restore</span></button>
      </nav>
      <div class="sidebar-foot">&copy; 2026 Natio Consulting<br>Ecclivion v1.0 · PostgreSQL</div>
    </aside>
    <div class="main">
      <header class="topbar">
        <button class="menu-btn" id="menuBtn" aria-label="Buka menu">${IC.menu}</button>
        <div>
          <div class="page-title" id="pageTitle">Dashboard</div>
          <div class="page-crumb" id="pageCrumb"></div>
        </div>
        <div class="topbar-right">
          ${S.demo ? `<span class="demo-note">${IC.info} Mode demo — perubahan tersimpan sementara</span>` : ''}
          <span class="date-chip">${TODAY.toLocaleDateString('id-ID',{weekday:'long', day:'numeric', month:'long', year:'numeric'})}</span>
          <div class="user-menu" id="userMenu">
            <button class="user-chip" id="userChipBtn" aria-haspopup="true" aria-expanded="false">
              <div class="avatar">${esc(authInitials())}</div>
              <div class="u-txt"><div class="u-name">${esc(authName())}</div><div class="u-role">${esc(authRole())}</div></div>
              <svg class="u-caret" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
            </button>
            <div class="user-dropdown" id="userDropdown" hidden role="menu">
              <div class="ud-head">
                <div class="avatar lg">${esc(authInitials())}</div>
                <div class="ud-info">
                  <div class="ud-name">${esc(authName())}</div>
                  ${authEmail()?`<div class="ud-email">${esc(authEmail())}</div>`:''}
                  <div class="ud-role">${esc(authRole())}</div>
                </div>
              </div>
              <button class="ud-logout" id="logoutBtn" role="menuitem">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:17px;height:17px"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
                Keluar dari Ecclivion
              </button>
            </div>
          </div>
        </div>
      </header>
      ${typeof offlineBanner === 'function' ? offlineBanner() : ''}
      <main class="content" id="content"></main>
    </div>
  </div>`;
  updateSidebarPermissions();
  $$('.nav-item').forEach(b=>b.addEventListener('click', ()=>{ location.hash = '#/'+b.dataset.page; }));
  $$('.nav-group-head').forEach(h=>h.addEventListener('click', ()=>{
    const grp = h.closest('.nav-group');
    const open = grp.classList.toggle('open');
    h.setAttribute('aria-expanded', open ? 'true' : 'false');
  }));
  $('#menuBtn').addEventListener('click', ()=>$('#sidebar').classList.toggle('open'));

  /* Tombol On/Off menu samping — pilihan pengguna diingat antar sesi */
  const setSidebar = (tampil) => {
    document.body.classList.toggle('sidebar-tertutup', !tampil);
    const b = $('#sideToggle');
    if(b){
      b.setAttribute('aria-expanded', tampil ? 'true' : 'false');
      b.title = tampil ? 'Sembunyikan menu samping' : 'Tampilkan menu samping';
    }
    try{ localStorage.setItem('ecclivion_sidebar', tampil ? '1' : '0'); }catch(e){}
    /* Grafik menyesuaikan lebar baru */
    setTimeout(()=>{ try{
      Object.values(S.charts||{}).forEach(c => c && typeof c.resize === 'function' && c.resize());
    }catch(e){} }, 260);
  };
  let sidebarTampil = true;
  try{ sidebarTampil = localStorage.getItem('ecclivion_sidebar') !== '0'; }catch(e){}
  setSidebar(sidebarTampil);
  $('#sideToggle')?.addEventListener('click', ()=>{
    sidebarTampil = !sidebarTampil; setSidebar(sidebarTampil);
  });
  const chip = $('#userChipBtn'), drop = $('#userDropdown');
  if(chip && drop){
    const closeMenu = ()=>{ drop.hidden = true; chip.setAttribute('aria-expanded','false'); };
    chip.addEventListener('click', e=>{
      e.stopPropagation();
      const open = drop.hidden;
      drop.hidden = !open; chip.setAttribute('aria-expanded', open?'true':'false');
    });
    document.addEventListener('click', e=>{ if(!e.target.closest('#userMenu')) closeMenu(); });
    document.addEventListener('keydown', e=>{ if(e.key==='Escape') closeMenu(); });
  }
  $('#logoutBtn')?.addEventListener('click', ()=>{ if($('#userDropdown')) $('#userDropdown').hidden=true; openLogoutConfirm(); });
  document.addEventListener('click', e=>{
    if(!e.target.closest('.slicer') && S.openSlicer){ S.openSlicer=null; $$('.slicer-menu').forEach(m=>m.remove()); }
  });
}
