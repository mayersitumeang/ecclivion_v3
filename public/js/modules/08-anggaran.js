/* Ecclivion — 08-anggaran.js
   Anggaran: daftar, penerimaan, pengeluaran, approval
   Bagian dari app.js yang dipecah per modul. Urutan pemuatan
   ditentukan di index.html dan tidak boleh diubah. */
"use strict";
/* ============================================================
   ANGGARAN (BUDGET)
   ============================================================ */
const apiBudgetAdd    = b => apiCall('/api/budgets','POST',b);
const apiBudgetSave   = b => apiCall(`/api/budgets/${b.id}`,'PUT',b);
const apiBudgetDelete = id => apiCall(`/api/budgets/${id}`,'DELETE');

const bVar    = b => (+b.budget_cur||0) - (+b.budget_prev||0);
const bVarPct = b => (+b.budget_prev) ? bVar(b)/(+b.budget_prev)*100 : 0;
/* ============================================================
   REALISASI ANGGARAN — DIHITUNG DARI JURNAL, BUKAN DIKETIK
   Sebelumnya "Realisasi" adalah angka yang diketik manual di form Anggaran,
   sehingga bisa diisi berapa pun tanpa transaksi yang mendukungnya.
   Kini realisasi diturunkan dari JURNAL YANG SUDAH DIPOSTING, dicocokkan
   menurut KODE KEGIATAN yang melekat pada transaksi sumbernya:
     - Anggaran Penerimaan  → mutasi KREDIT akun Pendapatan
     - Anggaran Pengeluaran → mutasi DEBIT akun Beban
   Transaksi yang baru diajukan dan belum dijurnal TIDAK dihitung. */
function budgetRealisasi(code, type, period){
  if(!code) return 0;
  let total = 0;
  generalJournalEntries().forEach(e=>{
    if(e.keg !== code) return;
    if(period){
      if(period.from && (e.date||'') < period.from) return;
      if(period.to   && (e.date||'') > period.to)   return;
    }
    if(type==='Pengeluaran' && +e.realisasi){
      /* Jurnal pembayaran invoice: realisasi dibaca dari tautan Nomor Invoice
         (akun utang di debit), bukan dari akun beban pada baris jurnalnya. */
      total += +e.realisasi; return;
    }
    (e.lines||[]).forEach(l=>{
      const a = coaByCode(l.account); if(!a) return;
      if(type==='Penerimaan' && a.type==='Pendapatan')
        total += (+l.credit||0) - (+l.debit||0);
      if(type==='Pengeluaran' && (a.type==='Biaya' || a.type==='Beban'))
        total += (+l.debit||0) - (+l.credit||0);
    });
  });
  return total;
}
const bReal = b => budgetRealisasi(b.code, b.type, fiscalRange(b.year));
const bCapai  = b => (+b.budget_cur)  ? bReal(b)/(+b.budget_cur)*100 : 0;
const fmtPct1 = n => `${n>=0&&Math.abs(n)>0.049?'+':''}${n.toLocaleString('id-ID',{minimumFractionDigits:1, maximumFractionDigits:1})}%`;
function fmtRpShort(n){
  const a = Math.abs(n), sign = n<0?'-':'+';
  const f = (v,s)=>`${sign}Rp ${v.toLocaleString('id-ID',{minimumFractionDigits:1, maximumFractionDigits:1})} ${s}`;
  if(a>=1e9) return f(a/1e9,'M');
  if(a>=1e6) return f(a/1e6,'jt');
  if(a>=1e3) return f(a/1e3,'rb');
  return `${sign}Rp ${a.toLocaleString('id-ID')}`;
}
const rpAxis = v => Math.abs(v)>=1e9 ? (v/1e9).toLocaleString('id-ID')+' M'
  : Math.abs(v)>=1e6 ? (v/1e6).toLocaleString('id-ID')+' jt' : v.toLocaleString('id-ID');

/* ============================================================
   PENGATURAN TERPUSAT — periode pembukuan & tanggal neraca pembuka
   Semua modul mengambil periode fiskal dari Setting Pengguna.
   ============================================================ */
const SET_DEFAULTS = {user_code:'ECCLIVION-1-A001', org_name:'SINODE GEREJA KRISTEN INDONESIA',
  logo:'', email:'', phone:'', mobile:'', address:'', fiscal_start_month:1,
  ob_date:'2026-01-01', session_timeout:30, activation_date:''};
function SET(){
  if(!S.data.settings) S.data.settings = Object.assign({}, SET_DEFAULTS);
  return S.data.settings;
}
/* Bulan Awal Pembukuan (1-12) */
const fiscalStartMonth = () => Math.min(12, Math.max(1, +SET().fiscal_start_month || 1));
/* Bulan Akhir Pembukuan — dihitung otomatis (periode wajib 12 bulan) */
const fiscalEndMonth = () => ((fiscalStartMonth() + 10) % 12) + 1;
/* Urutan 12 bulan menurut periode pembukuan */
const fiscalMonthOrder = () => Array.from({length:12}, (_,i)=>((fiscalStartMonth()-1+i)%12)+1);
/* Tanggal Neraca Pembuka = tanggal transaksi pertama di sistem */
const obDateSet = () => SET().ob_date || '2026-01-01';
/* ============================================================
   LABEL TAHUN BUKU — SATU SUMBER UNTUK SELURUH MENU
   Mengikuti "Bulan Awal Pembukuan" pada Setting Pengguna:
     - mulai Januari (Jan–Des)  → label satu tahun: "2025", "2026", ...
     - mulai bulan lain (mis. April–Maret) → label rentang: "2025-2026", ...
   ============================================================ */
const fiscalIsCalendar = () => fiscalStartMonth() === 1;
/* Tahun awal dari sebuah label ("2026" atau "2025-2026" → 2025/2026) */
const fiscalStartYear = label => {
  const n = +String(label==null?'':label).slice(0,4);
  return Number.isFinite(n) && n > 1900 ? n : TODAY.getFullYear();
};
/* Bentuk label menurut setting yang berlaku sekarang */
const fiscalLabel = y => fiscalIsCalendar() ? String(y) : `${y}-${y+1}`;
/* Ubah label lama (format apa pun) menjadi label sesuai setting saat ini */
const fiscalNorm = label => fiscalLabel(fiscalStartYear(label));
/* Label tahun buku untuk sebuah tanggal */
function fiscalYearOf(date){
  const d = new Date(String(date).length>10 ? date : date+'T00:00:00');
  if(isNaN(d)) return fiscalLabel(TODAY.getFullYear());
  const y = d.getFullYear(), m = d.getMonth()+1, s = fiscalStartMonth();
  return fiscalLabel(fiscalIsCalendar() ? y : (m>=s ? y : y-1));
}
/* Daftar tahun buku yang tersedia — dari data yang ada + tahun berjalan,
   selalu dibentuk ulang menurut setting periode pembukuan yang berlaku. */
function fiscalYearList(){
  const set = new Set();
  (S.data.budgets||[]).forEach(b=>{ if(b.year) set.add(fiscalStartYear(b.year)); });
  (S.data.gjournals||[]).forEach(j=>{ if(j.date) set.add(fiscalStartYear(fiscalYearOf(j.date))); });
  const ob = S.data.opening_balance;
  if(ob && ob.date) set.add(fiscalStartYear(fiscalYearOf(ob.date)));
  set.add(fiscalStartYear(fiscalYearOf(obDateSet())));
  const now = fiscalStartYear(fiscalYearOf(
    `${TODAY.getFullYear()}-${String(TODAY.getMonth()+1).padStart(2,'0')}-01`));
  set.add(now); set.add(now-1); set.add(now+1);      // sediakan tahun lalu & berikutnya
  return [...set].sort((a,b)=>b-a).map(fiscalLabel);
}
/* Rentang tanggal (from,to) sebuah label tahun buku */
function fiscalRange(label){
  const y = +String(label||'').slice(0,4) || TODAY.getFullYear();
  const s = fiscalStartMonth();
  const from = new Date(y, s-1, 1);
  const to = new Date(y, s-1+12, 0);   // akhir bulan ke-12
  const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  return {from: iso(from), to: iso(to)};
}
/* Tahun kalender pemilik sebuah bulan dalam tahun buku berlabel `label` */
function fiscalMonthYear(label, month){
  const y = +String(label||'').slice(0,4) || TODAY.getFullYear();
  const s = fiscalStartMonth();
  return (+month >= s) ? y : y+1;
}
/* ============================================================
   PENGUNCIAN TANGGAL JURNAL (Opening Balance Lock)
   Tanggal Neraca Pembuka pada Setting Pengguna adalah tanggal
   transaksi pertama di sistem. Tidak ada jurnal yang boleh
   dibukukan sebelum tanggal tersebut, di menu jurnal mana pun.
   ============================================================ */
/* Validasi: transaksi tidak boleh mendahului Tanggal Neraca Pembuka */
function beforeObDate(date){ return !!date && String(date).slice(0,10) < obDateSet(); }

/* Atribut min untuk <input type="date"> pada seluruh form jurnal —
   kalender browser langsung menonaktifkan tanggal sebelum neraca pembuka. */
const obMin = () => `min="${obDateSet()}"`;

/* Naikkan tanggal ke Tanggal Neraca Pembuka bila mendahuluinya, sehingga
   form jurnal tidak pernah terisi awal dengan tanggal yang tertolak. */
const obClamp = date => (beforeObDate(date) ? obDateSet() : date);

/* Keterangan singkat di bawah field tanggal jurnal */
const obHint = () => `<div class="f-hint">Paling awal ${fmtD(obDateSet())} — mengikuti Tanggal Neraca Pembuka.</div>`;

/* ------------------------------------------------------------
   BATAS BAWAH TANGGAL JURNAL
   Selain tidak boleh mendahului Neraca Pembuka, tanggal jurnal
   juga tidak boleh mendahului tanggal persetujuan transaksinya —
   jurnal mencatat peristiwa yang sudah disetujui, sehingga tidak
   masuk akal bertanggal lebih awal dari persetujuan itu sendiri.
   Field tetap dapat diubah (tidak dikunci), hanya dibatasi.
   ------------------------------------------------------------ */
function jrFloor(approvedDate){
  const ob = obDateSet();
  const ap = approvedDate ? String(approvedDate).slice(0,10) : '';
  return (ap && ap > ob) ? ap : ob;
}
/* Atribut min untuk field tanggal jurnal yang punya tanggal persetujuan */
const jrMin = approvedDate => `min="${jrFloor(approvedDate)}"`;
/* Naikkan nilai awal ke batas bawah bila mendahuluinya */
const jrClamp = (date, approvedDate) => {
  const f = jrFloor(approvedDate);
  return (date && String(date).slice(0,10) < f) ? f : date;
};
/* Keterangan singkat di bawah field tanggal jurnal beserta asal batasnya */
function jrHint(approvedDate){
  const ap = approvedDate ? String(approvedDate).slice(0,10) : '';
  return ap && ap > obDateSet()
    ? `<div class="f-hint">Bawaan mengikuti Tanggal Disetujui (${fmtD(ap)}) dan dapat diubah, namun tidak boleh lebih awal dari tanggal tersebut.</div>`
    : `<div class="f-hint">Dapat diubah. Paling awal ${fmtD(obDateSet())} — mengikuti Tanggal Neraca Pembuka.</div>`;
}
/* Penjaga tanggal jurnal terhadap Neraca Pembuka DAN tanggal persetujuan */
function guardJournalAfterApproval(date, approvedDate, konteks){
  if(!guardJournalDate(date, konteks)) return false;
  const ap = approvedDate ? String(approvedDate).slice(0,10) : '';
  if(!ap || !date || String(date).slice(0,10) >= ap) return true;
  Swal.fire({icon:'warning', title:'Tanggal Jurnal Terlalu Awal',
    html:`Tanggal ${konteks ? konteks + ' ' : ''}<b>${fmtD(date)}</b> mendahului Tanggal Disetujui `
       + `<b>${fmtD(ap)}</b>.<br><br>`
       + `Jurnal mencatat transaksi yang sudah disetujui, sehingga tanggalnya tidak boleh `
       + `lebih awal dari tanggal persetujuan. Gunakan ${fmtD(ap)} atau sesudahnya.`});
  return false;
}

/* ------------------------------------------------------------
   BLOK PERSETUJUAN BAKU
   Setiap modal yang mengambil keputusan persetujuan menampilkan
   dua hal yang sama: Tanggal Disetujui (dapat diubah, dibatasi
   Neraca Pembuka dan tanggal persetujuan sebelumnya) dan user
   yang menyetujui. Dengan begitu setiap persetujuan meninggalkan
   jejak: kapan dan oleh siapa.
   ------------------------------------------------------------ */
/* Daftar user aktif yang dapat dipilih sebagai penyetuju */
function approverOptions(terpilih){
  return (S.data.app_users||[]).filter(u=>u.is_active!==false)
    .sort((x,y)=>String(x.full_name||x.username).localeCompare(String(y.full_name||y.username)))
    .map(u=>{
      const nama = u.full_name || u.username;
      const pilih = terpilih && String(terpilih)===String(u.id) ? 'selected'
        : (!terpilih && nama===CURRENT_USER ? 'selected' : '');
      return `<option value="${u.id}" ${pilih}>${esc(nama)}${u.role?` · ${esc(u.role)}`:''}</option>`;
    }).join('');
}
/* Markup blok persetujuan. ns = awalan id agar unik per modal. */
function approvalBlock(ns, opts){
  const o = opts || {};
  const tgl = obClamp(o.date || isoToday());
  const min = o.floor ? jrMin(o.floor) : obMin();
  const hint = o.hint || (o.floor && String(o.floor).slice(0,10) > obDateSet()
    ? `Tidak boleh mendahului ${fmtD(o.floor)}.`
    : `Paling awal ${fmtD(obDateSet())}.`);
  if(o.view){
    return `<div class="detail-sect">Persetujuan</div>
      <div class="detail-grid">
        ${dItem('Tanggal Disetujui', o.date ? fmtD(o.date) : '—')}
        ${dItem('Disetujui Oleh', esc(o.by || '—'))}
      </div>`;
  }
  return `<div class="detail-sect">Persetujuan</div>
    <div class="form-grid" style="grid-template-columns:1fr 1fr; gap:16px 18px">
      <div class="f-item"><label for="${ns}Tgl">Tanggal Disetujui <span class="req">*</span></label>
        <input type="date" id="${ns}Tgl" value="${esc(tgl)}" ${min}>
        <div class="f-hint">${hint}</div></div>
      <div class="f-item"><label for="${ns}User">Disetujui Oleh <span class="req">*</span></label>
        <select id="${ns}User">${approverOptions(o.userId)}</select>
        <div class="f-hint">Nama ini tercatat sebagai penyetuju.</div></div>
    </div>`;
}
/* Baca & validasi blok persetujuan. Kembalikan {date, user, name} atau null. */
function readApproval(box, ns, opts){
  const o = opts || {};
  const el = box.querySelector(`#${ns}Tgl`);
  const date = el ? el.value : null;
  if(!date){ Swal.fire('Tanggal Disetujui wajib diisi.'); return null; }
  if(o.floor ? !guardJournalAfterApproval(date, o.floor, o.konteks) : !guardJournalDate(date, o.konteks)) return null;
  const sel = box.querySelector(`#${ns}User`);
  const uid = sel ? sel.value : '';
  const u = (S.data.app_users||[]).find(x=>String(x.id)===String(uid));
  if(!u){ Swal.fire('Pilih user yang menyetujui.'); return null; }
  return { date, user:u, name:(u.full_name||u.username) };
}

/* Penjaga tunggal untuk semua aksi jurnal. Kembalikan true bila tanggal sah.
   Bila tidak sah, tampilkan penjelasan dan batalkan aksi pemanggil. */
function guardJournalDate(date, konteks){
  if(!beforeObDate(date)) return true;
  const label = konteks ? `${konteks} ` : '';
  Swal.fire({icon:'warning', title:'Tanggal Terkunci',
    html:`Tanggal ${label}<b>${fmtD(date)}</b> mendahului Tanggal Neraca Pembuka `
       + `<b>${fmtD(obDateSet())}</b>.<br><br>`
       + `Neraca pembuka adalah titik awal pembukuan, sehingga tidak ada jurnal yang `
       + `dapat dicatat sebelum tanggal tersebut. Ubah tanggal jurnal menjadi `
       + `${fmtD(obDateSet())} atau sesudahnya.<br><br>`
       + `<span style="color:#5B6B80;font-size:12px">Tanggal Neraca Pembuka diatur di `
       + `Pengaturan › Setting Pengguna, dan terkunci setelah neraca pembuka diposting.</span>`});
  return false;
}


/* Dipertahankan namanya agar seluruh menu tetap terhubung, tetapi kini
   selalu mengikuti setting periode pembukuan. */
function budgetYears(){ return fiscalYearList(); }
/* Tahun buku default: tahun terbaru yang benar-benar memiliki data anggaran;
   bila belum ada, pakai tahun buku berjalan. Ini mencegah menu terbuka pada
   tahun mendatang yang masih kosong. */
function defaultBudgetYear(){
  const ada = [...new Set((S.data.budgets||[]).map(b=>fiscalStartYear(b.year)))].sort((a,b)=>b-a);
  return ada.length ? fiscalLabel(ada[0]) : fiscalYearOf(today8());
}
/* Samakan seluruh state "tahun" antar menu dengan format label yang berlaku.
   Dipanggil setelah Bulan Awal Pembukuan diubah di Setting Pengguna. */
function normalizeFiscalState(){
  ['budget','budDash','incBud','expBud','appBud','xja','gl','tb','fr','sr'].forEach(k=>{
    const st = S[k];
    if(st && st.year) st.year = fiscalNorm(st.year);
  });
  /* Data anggaran tersimpan TIDAK diubah — pencocokan sudah memakai tahun awal
     (fiscalStartYear), sehingga aman terhadap perubahan format label. */
}
function prevYearLabel(y){
  const sy = fiscalStartYear(y);
  return fiscalLabel(sy - 1);
}

/* ============================================================
   DAFTAR ANGGARAN
   ============================================================ */
const actDept = code => ((S.data.activities||[]).find(a=>a.code===code)||{}).department || null;
const budgetDept = b => (b && (b.department || actDept(b.code))) || '';
/* Pilihan filter Departemen/Bidang (Daftar Anggaran & Dashboard Anggaran) */
const budgetDeptList = () => [...new Set([
  ...((S.data.departments||[]).map(d=>d.name||d)),
  ...((S.data.budgets||[]).map(b=>budgetDept(b))),
  ...((S.data.activities||[]).map(a=>a.department))
].filter(Boolean))].sort();

function renderBudgetList(){
  S.budget = S.budget || {type:'Penerimaan', year: defaultBudgetYear(), dept:'', q:'', per:25, page:1};
  if(S.budget.dept === undefined) S.budget.dept = '';
  const st = S.budget;
  const depts = budgetDeptList();

  $('#content').innerHTML = `
    <div class="bud-pills" role="tablist" aria-label="Tipe anggaran">
      <button class="bud-pill income ${st.type==='Penerimaan'?'on':''}" data-type="Penerimaan" role="tab">${IC.income} Penerimaan</button>
      <button class="bud-pill expense ${st.type==='Pengeluaran'?'on':''}" data-type="Pengeluaran" role="tab">${IC.expense} Pengeluaran</button>
      <span class="bar-spacer"></span>
      <button class="btn btn-ghost btn-sm" id="budPdf" title="Unduh daftar anggaran sebagai PDF (sesuai tipe & pencarian aktif)">${IC.download} PDF</button>
      <button class="btn btn-ghost btn-sm" id="budXls" title="Unduh daftar anggaran sebagai Excel (sesuai tipe & pencarian aktif)">${IC.download} Excel</button>
      <button class="btn btn-gold btn-sm" id="budAdd" ${(hasPerm('manage_budget')||hasPerm('create_budget'))?'':'disabled'}>${IC.plus} Tambah Anggaran</button>
    </div>
    <div class="card" style="padding:14px 18px; margin-bottom:14px; display:flex; gap:14px; flex-wrap:wrap; align-items:flex-end">
      <div class="f-item" style="min-width:180px; max-width:220px"><label for="budYear">Tahun</label>
        <select id="budYear">${budgetYears().map(y=>`<option ${st.year===y?'selected':''}>${y}</option>`).join('')}</select>
      </div>
      <div class="f-item" style="min-width:240px"><label for="budDept">Departemen/Bidang</label>
        <select id="budDept"><option value="">Semua Departemen/Bidang</option>
          ${depts.map(dp=>`<option value="${esc(dp)}" ${st.dept===dp?'selected':''}>${esc(dp)}</option>`).join('')}</select>
      </div>
      <button class="btn btn-ghost btn-sm" id="budReset" style="margin-bottom:2px">Reset Filter</button>
    </div>
    <div class="bud-stats" id="budStats"></div>
    <div class="card table-card">
      <div class="table-tools" style="padding:16px 18px 10px; display:flex; align-items:center; gap:12px; flex-wrap:wrap">
        <div style="font-size:11px; font-weight:800; letter-spacing:.08em; color:var(--muted); text-transform:uppercase" id="budTitle"></div>
        <span class="bar-spacer"></span>
        <label style="font-size:12px; color:var(--muted)">Tampilkan
          <select class="mini" id="budPer">${[10,25,50,100].map(n=>`<option ${st.per===n?'selected':''}>${n}</option>`).join('')}</select> entri
        </label>
        <div class="search-wrap" style="max-width:260px">${IC.search}
          <input class="search-input" id="budQ" type="search" placeholder="kata kunci pencarian" value="${esc(st.q)}" aria-label="Cari anggaran">
        </div>
      </div>
      <div class="table-wrap">
        <table class="data bud-table">
          <thead><tr>
            <th style="width:40px">#</th><th>Kegiatan</th><th>Kode Kegiatan</th>
            <th style="text-align:right">Anggaran<br>${esc(prevYearLabel(st.year))}</th>
            <th style="text-align:right; color:var(--blue-600)">Anggaran<br>${esc(st.year)}</th>
            <th style="text-align:center">Varian (Rp)</th><th style="text-align:right">Varian (%)</th>
            <th style="text-align:right; color:var(--blue-600)">Realisasi</th>
            <th style="text-align:center">% Capai</th><th style="width:90px"></th>
          </tr></thead>
          <tbody id="budBody"></tbody>
          <tfoot id="budFoot"></tfoot>
        </table>
      </div>
      <div class="table-foot" style="display:flex; align-items:center; gap:10px">
        <span id="budInfo"></span><span class="bar-spacer"></span>
        <button class="btn btn-ghost btn-sm" id="budPrev">Sebelumnya</button>
        <span id="budPage" class="badge aktif" style="background:var(--blue-600); color:#fff"></span>
        <button class="btn btn-ghost btn-sm" id="budNext">Selanjutnya</button>
      </div>
    </div>`;
  $$('.bud-pill').forEach(p=>p.addEventListener('click', ()=>{ st.type=p.dataset.type; st.page=1; renderBudgetList(); }));
  $('#budYear').addEventListener('change', e=>{ st.year=e.target.value; st.page=1; drawBudgetTable(); });
  $('#budDept').addEventListener('change', e=>{ st.dept=e.target.value; st.page=1; drawBudgetTable(); });
  $('#budReset').addEventListener('click', ()=>{ st.dept=''; st.q=''; st.page=1; $('#budDept').value=''; $('#budQ').value=''; drawBudgetTable(); });
  $('#budQ').addEventListener('input', e=>{ st.q=e.target.value; st.page=1; drawBudgetTable(); });
  $('#budPer').addEventListener('change', e=>{ st.per=+e.target.value; st.page=1; drawBudgetTable(); });
  $('#budPrev').addEventListener('click', ()=>{ if(st.page>1){ st.page--; drawBudgetTable(); } });
  $('#budNext').addEventListener('click', ()=>{ st.page++; drawBudgetTable(); });
  $('#budAdd').addEventListener('click', (e)=>{ if(e.currentTarget.disabled || (!hasPerm('manage_budget') && !hasPerm('create_budget'))) return; openBudgetForm(null); });
  $('#budPdf').addEventListener('click', exportBudgetListPdf);
  $('#budXls').addEventListener('click', exportBudgetListExcel);
  drawBudgetTable();
}

function budgetRows(){
  const st = S.budget, q = st.q.trim().toLowerCase();
  return (S.data.budgets||[]).filter(b=>{
    if(b.type!==st.type || fiscalStartYear(b.year)!==fiscalStartYear(st.year)) return false;
    const dept = budgetDept(b);
    if(st.dept && dept !== st.dept) return false;
    if(q && ![b.code, b.name, dept].some(v=>(v||'').toLowerCase().includes(q))) return false;
    return true;
  }).sort((a,b)=>(a.code||'').localeCompare(b.code||''));
}

const varChip = v => v===0
  ? `<span class="chip flat">0</span>`
  : `<span class="chip ${v>0?'up':'down'}">${v>0?'&#8593;':'&#8595;'} ${fmtRpShort(v)}</span>`;
const capaiChip = p => {
  const cls = p>=100 ? 'full' : p>0 ? 'part' : 'zero';
  return `<span class="chip capai ${cls}">${Math.round(Math.min(p,999))}%</span>`;
};

function drawBudgetTable(){
  const st = S.budget, rows = budgetRows();
  const totalPages = Math.max(1, Math.ceil(rows.length/st.per));
  st.page = Math.min(st.page, totalPages);
  const slice = rows.slice((st.page-1)*st.per, st.page*st.per);
  $('#budTitle').textContent = `Anggaran ${st.type}${st.dept ? ` (${st.dept})` : ''} — Perbandingan ${prevYearLabel(st.year)} vs ${st.year}`;
  $('#budBody').innerHTML = slice.length ? slice.map((b,i)=>`
    <tr>
      <td class="muted">${(st.page-1)*st.per + i + 1}</td>
      <td><div class="nm">${esc(b.name)}</div></td>
      <td class="coa-code">${esc(b.code||'—')}</td>
      <td style="text-align:right; white-space:nowrap">${fmtRp(b.budget_prev)}</td>
      <td style="text-align:right; white-space:nowrap; color:var(--blue-600); font-weight:700">${fmtRp(b.budget_cur)}</td>
      <td style="text-align:center">${varChip(bVar(b))}</td>
      <td style="text-align:right; white-space:nowrap; font-weight:700; color:${bVar(b)>=0?'var(--ok)':'var(--danger)'}">${fmtPct1(bVarPct(b))}</td>
      <td style="text-align:right; white-space:nowrap; color:var(--blue-600); font-weight:700">${fmtRp(bReal(b))}</td>
      <td style="text-align:center">${capaiChip(bCapai(b))}</td>
      <td class="row-act" style="text-align:right">
        <button class="icon-btn bud-edit" data-id="${b.id}" title="Ubah" aria-label="Ubah anggaran" ${(hasPerm('manage_budget')||hasPerm('edit_budget'))?'':'disabled'}>${IC.edit}</button>
        <button class="icon-btn danger bud-del" data-id="${b.id}" title="Hapus" aria-label="Hapus anggaran" ${(hasPerm('manage_budget')||hasPerm('delete_budget'))?'':'disabled'}>✕</button>
      </td>
    </tr>`).join('') : `<tr><td colspan="10" style="text-align:center;padding:34px;color:var(--muted)">Belum ada anggaran ${st.type.toLowerCase()}${st.dept ? ` untuk departemen/bidang "${esc(st.dept)}"` : ''} untuk tahun ini.</td></tr>`;
  const tp=rows.reduce((s,b)=>s+(+b.budget_prev||0),0), tc=rows.reduce((s,b)=>s+(+b.budget_cur||0),0),
        tr_=rows.reduce((s,b)=>s+bReal(b),0), tv=tc-tp, tvp = tp? tv/tp*100 : 0;
  $('#budFoot').innerHTML = rows.length ? `
    <tr class="bud-total">
      <td></td><td style="text-align:right; font-weight:800">TOTAL</td><td></td>
      <td style="text-align:right; font-weight:800">${fmtRp(tp)}</td>
      <td style="text-align:right; font-weight:800; color:var(--blue-600)">${fmtRp(tc)}</td>
      <td style="text-align:center; font-weight:800">${tv>=0?'+':''}${fmtRp(tv).replace('Rp','Rp')}</td>
      <td style="text-align:right; font-weight:800">${fmtPct1(tvp)}</td>
      <td style="text-align:right; font-weight:800; color:var(--blue-600)">${fmtRp(tr_)}</td>
      <td></td><td></td>
    </tr>` : '';
  // stat cards
  $('#budStats').innerHTML = [
    {cls:'green',  label:`Anggaran ${prevYearLabel(st.year)}`, val:fmtRp(tp)},
    {cls:'blue',   label:`Anggaran ${st.year}`, val:fmtRp(tc)},
    {cls:'orange', label:'Varian (Rp)', val:`${tv>=0?'+':'-'}${fmtRp(Math.abs(tv))}`},
    {cls:'purple', label:'Varian (%)', val:fmtPct1(tvp)}
  ].map(c=>`<div class="bud-stat ${c.cls}"><span>${esc(c.label)}</span><b>${c.val}</b></div>`).join('');
  $('#budInfo').textContent = rows.length
    ? `Menampilkan ${(st.page-1)*st.per+1} sampai ${Math.min(st.page*st.per, rows.length)} dari ${rows.length} entri`
    : 'Tidak ada entri';
  $('#budPage').textContent = st.page;
  $('#budPrev').disabled = st.page<=1;
  $('#budNext').disabled = st.page>=totalPages;
  const find = id => S.data.budgets.find(b=>b.id===+id);
  $$('.bud-edit').forEach(b=>b.addEventListener('click', ()=>openBudgetForm(find(b.dataset.id))));
  $$('.bud-del').forEach(b=>b.addEventListener('click', async ()=>{
    const x = find(b.dataset.id);
    if(!confirm(`Hapus anggaran "${x.name}"?`)) return;
    try{
      await apiBudgetDelete(x.id);
      S.data.budgets = S.data.budgets.filter(y=>y.id!==x.id);
      toast('Anggaran dihapus'); drawBudgetTable();
    }catch(err){ Swal.fire(err.message); }
  }));
}

function openBudgetForm(item){
  const isNew = !item;
  if (isNew && !hasPerm('manage_budget') && !hasPerm('create_budget')) {
    Swal.fire('Anda tidak memiliki izin untuk menambah anggaran.');
    return;
  }
  if (!isNew && !hasPerm('manage_budget') && !hasPerm('edit_budget')) {
    Swal.fire('Anda tidak memiliki izin untuk mengubah anggaran.');
    return;
  }
  const st = S.budget || {type:'Penerimaan', year:fiscalYearOf(today8())};
  const v = item || {type:st.type, year:st.year, code:'', name:'', budget_prev:0, budget_cur:0, realization:0};
  const acts = (S.data.activities||[]);
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="${isNew?'Tambah':'Ubah'} anggaran">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">Rp</div>
        <div><h2>${isNew?'Tambah Anggaran':'Ubah Anggaran'}</h2>
        <div class="mh-sub">Daftar Anggaran · ${esc(v.year)}</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="form-grid">
          ${fSelect('type','Tipe *', v.type, ['Penerimaan','Pengeluaran'])}
          ${fInput('year','Tahun Anggaran *', v.year)}
          <div class="f-item wide"><label for="f_name">Kegiatan *</label>
            <input id="f_name" name="name" value="${esc(v.name||'')}" list="budActList" placeholder="Cari kegiatan…" autocomplete="off">
            <datalist id="budActList">${acts.map(a=>`<option value="${esc(a.name)} (${esc(a.code)})"></option>`).join('')}</datalist>
            <div class="f-hint">Diambil dari menu Kegiatan (Pengaturan) — pilih dari saran agar Kode Kegiatan terisi otomatis.</div>
          </div>
          ${fInput('code','Kode Kegiatan *', v.code)}
          ${fInput('budget_prev','Anggaran '+prevYearLabel(v.year)+' (Rp)', Math.round(+v.budget_prev||0), 'number')}
          ${fInput('budget_cur','Anggaran '+v.year+' (Rp)', Math.round(+v.budget_cur||0), 'number')}
          <div class="f-item">
            <label class="set-lbl">Bidang / Departemen</label>
            <select id="fdepartment">
              <option value="">— Pilih Bidang/Departemen —</option>
              ${(S.data.departments||[]).map(d=>`<option ${((item&&item.department)===d.name)?'selected':''}>${esc(d.name)}</option>`).join('')}
            </select>
          </div>
          <div class="f-item">
            <label class="set-lbl">Realisasi (Rp)</label>
            <input value="${fmtRp(item?bReal(item):0)}" disabled>
            <span class="muted" style="font-size:11px">Dihitung otomatis dari jurnal terposting — tidak dapat diketik.</span>
          </div>
          <div class="f-item"><label>Varian</label><input name="varview" disabled>
            <div class="f-hint">Dihitung otomatis: Anggaran tahun berjalan − tahun sebelumnya.</div></div>
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" id="cancelBtn">Batal</button>
        <button class="btn btn-gold" id="saveBtn">${isNew?'Simpan Anggaran':'Simpan Perubahan'}</button>
      </div>
    </div>`);
  const f = n => box.el.querySelector(`[name="${n}"]`);
  const refreshVar = ()=>{
    const d = (+f('budget_cur').value||0) - (+f('budget_prev').value||0);
    const pct = (+f('budget_prev').value) ? d/(+f('budget_prev').value)*100 : 0;
    f('varview').value = `${d>=0?'+':'-'}Rp ${Math.abs(d).toLocaleString('id-ID')}  (${fmtPct1(pct)})`;
  };
  ['budget_prev','budget_cur'].forEach(n=>f(n).addEventListener('input', refreshVar));
  refreshVar();
  f('name').addEventListener('change', ()=>{
    const mt = f('name').value.match(/\(([\d.]+)\)\s*$/);
    if(mt){
      const a = acts.find(x=>x.code===mt[1]);
      if(a){ f('name').value = a.name; f('code').value = a.code; if(a.type) f('type').value = a.type; }
    }
  });
  box.el.querySelector('#cancelBtn').addEventListener('click', box.close);
  box.el.querySelector('#saveBtn').addEventListener('click', async e=>{
    const name = f('name').value.trim(), code = f('code').value.trim();
    if(!name || !code){ Swal.fire('Kegiatan dan Kode Kegiatan wajib diisi.'); return; }
    const rec = { type:f('type').value, year:f('year').value.trim()||fiscalYearOf(today8()), code, name,
      budget_prev:+f('budget_prev').value||0, budget_cur:+f('budget_cur').value||0,
      department: (document.getElementById('fdepartment')||{}).value || null,
      realization:0 };   // tidak dipakai — realisasi selalu dihitung dari jurnal
    e.target.disabled = true;
    try{
      if(isNew){
        const r = await apiBudgetAdd(rec);
        rec.id = r.id || (Math.max(0, ...(S.data.budgets||[]).map(x=>x.id||0)) + 1);
        (S.data.budgets ||= []).push(rec);
      } else { rec.id = item.id; await apiBudgetSave(rec); Object.assign(item, rec); }
      toast(isNew ? 'Anggaran tersimpan' : 'Perubahan tersimpan');
      box.close(); renderBudgetList();
    }catch(err){ e.target.disabled=false; Swal.fire(err.message); }
  });
}

/* ---------- Export Daftar Anggaran ---------- */
function budgetExportRows(){
  return budgetRows().map((b,i)=>({
    'No':i+1, 'Kode Kegiatan':b.code||'-', 'Kegiatan':b.name,
    ['Anggaran '+prevYearLabel(S.budget.year)]:Math.round(+b.budget_prev||0),
    ['Anggaran '+S.budget.year]:Math.round(+b.budget_cur||0),
    'Varian (Rp)':Math.round(bVar(b)),
    'Varian (%)':+(bVarPct(b).toFixed(1)),
    'Realisasi':Math.round(bReal(b)),
    '% Capai':+(bCapai(b).toFixed(1))
  }));
}

function exportBudgetListExcel(){
  if(!libsReady('xlsx')) return;
  const st = S.budget, rows = budgetRows(), data = budgetExportRows();
  const tp=rows.reduce((s,b)=>s+(+b.budget_prev||0),0), tc=rows.reduce((s,b)=>s+(+b.budget_cur||0),0),
        tr_=rows.reduce((s,b)=>s+bReal(b),0);
  data.push({'No':'', 'Kode Kegiatan':'', 'Kegiatan':'TOTAL',
    ['Anggaran '+prevYearLabel(st.year)]:Math.round(tp), ['Anggaran '+st.year]:Math.round(tc),
    'Varian (Rp)':Math.round(tc-tp), 'Varian (%)':+((tp? (tc-tp)/tp*100 : 0).toFixed(1)),
    'Realisasi':Math.round(tr_), '% Capai':+((tc? tr_/tc*100 : 0).toFixed(1))});
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), `Anggaran ${st.type}`);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Info':'Tahun Anggaran','Nilai':st.year},
    {'Info':'Tipe','Nilai':st.type},
    {'Info':'Departemen/Bidang','Nilai':st.dept || 'Semua'},
    {'Info':'Pencarian Aktif','Nilai':st.q.trim()?`"${st.q.trim()}"`:'Tidak ada'},
    {'Info':'Jumlah Kegiatan','Nilai':rows.length},
    {'Info':'Tanggal Export','Nilai':TODAY.toLocaleDateString('id-ID')}
  ]), 'Info Export');
  XLSX.writeFile(wb, `ecclivion-anggaran-${st.type.toLowerCase()}-${today8()}.xlsx`);
  toast(`Excel anggaran ${st.type.toLowerCase()} (${rows.length} kegiatan) berhasil diunduh`);
}

function exportBudgetListPdf(){
  if(!libsReady('pdf')) return;
  const st = S.budget, rows = budgetRows();
  const tp=rows.reduce((s,b)=>s+(+b.budget_prev||0),0), tc=rows.reduce((s,b)=>s+(+b.budget_cur||0),0),
        tr_=rows.reduce((s,b)=>s+bReal(b),0), tv=tc-tp;
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  const filtParts = [
    st.dept && `Departemen/Bidang: ${st.dept}`,
    st.q.trim() && 'sesuai pencarian'
  ].filter(Boolean);
  const sub = `${rows.length} kegiatan${filtParts.length ? ' (' + filtParts.join(', ') + ')' : ''} · ${TODAY.toLocaleDateString('id-ID')}`;
  let y = pdfHeader(doc, `Daftar Anggaran ${st.type} — ${st.year}`, sub);
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['#','Kegiatan','Kode Kegiatan',`Anggaran ${prevYearLabel(st.year)}`,`Anggaran ${st.year}`,'Varian (Rp)','Varian (%)','Realisasi','% Capai']],
    body: rows.map((b,i)=>[i+1, b.name, b.code||'—', fmtRp(b.budget_prev), fmtRp(b.budget_cur),
      `${bVar(b)>=0?'+':'-'}${fmtRp(Math.abs(bVar(b)))}`, fmtPct1(bVarPct(b)),
      fmtRp(bReal(b)), `${Math.round(bCapai(b))}%`]),
    columnStyles:{0:{cellWidth:24, halign:'center'}, 1:{cellWidth:180},
      3:{halign:'right'},4:{halign:'right'},5:{halign:'right'},6:{halign:'right'},7:{halign:'right'},8:{halign:'right', cellWidth:44}},
    foot: [['','TOTAL','',fmtRp(tp),fmtRp(tc),`${tv>=0?'+':'-'}${fmtRp(Math.abs(tv))}`,
      fmtPct1(tp?tv/tp*100:0), fmtRp(tr_), `${Math.round(tc?tr_/tc*100:0)}%`]],
    footStyles:{fillColor:[222,232,244], textColor:NAVY, fontStyle:'bold', fontSize:8, halign:'right'},
    didParseCell: d => {
      if(d.section==='body'){
        const b = rows[d.row.index];
        if(d.column.index===5 || d.column.index===6){
          d.cell.styles.textColor = bVar(b)>=0 ? [21,140,90] : [200,52,52];
          d.cell.styles.fontStyle = 'bold';
        }
      }
    }
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-anggaran-${st.type.toLowerCase()}-${today8()}.pdf`);
  toast(`PDF anggaran ${st.type.toLowerCase()} (${rows.length} kegiatan) berhasil diunduh`);
}

/* ============================================================
   DASHBOARD ANGGARAN
   ============================================================ */
function computeBudgetDash(year, dept=''){
  const bs = (S.data.budgets||[]).filter(b=>fiscalStartYear(b.year)===fiscalStartYear(year)
    && (!dept || budgetDept(b)===dept));
  const inc = bs.filter(b=>b.type==='Penerimaan'), exp = bs.filter(b=>b.type==='Pengeluaran');
  const sum = (a,k)=>a.reduce((s,b)=>s+(+b[k]||0),0);
  return { inc, exp,
    incPrev:sum(inc,'budget_prev'), incCur:sum(inc,'budget_cur'), incReal:inc.reduce((s,b)=>s+bReal(b),0),
    expPrev:sum(exp,'budget_prev'), expCur:sum(exp,'budget_cur'), expReal:exp.reduce((s,b)=>s+bReal(b),0) };
}

function renderBudgetDashboard(){
  S.budDash = S.budDash || {year: defaultBudgetYear(), dept:''};
  const year = S.budDash.year, dept = S.budDash.dept || '';
  const D = computeBudgetDash(year, dept);
  const surplus = D.incCur - D.expCur;
  const swoosh = `<svg class="swoosh" viewBox="0 0 100 100" fill="none" aria-hidden="true">
    <path d="M-6 74 C 26 96, 76 88, 108 40" stroke="url(#gld2)" stroke-width="7" stroke-linecap="round" opacity=".28"/>
    <path d="M-6 86 C 30 106, 84 94, 112 52" stroke="#1257A6" stroke-width="5" stroke-linecap="round" opacity=".12"/>
    <defs><linearGradient id="gld2" x1="0" y1="1" x2="1" y2="0">
      <stop stop-color="#F0A202"/><stop offset="1" stop-color="#FFC94D"/></linearGradient></defs>
  </svg>`;
  const kpis = [
    {ic:IC.income, label:`Anggaran Penerimaan`, val:fmtRpShort(D.incCur).replace('+',''),
      sub:`${fmtRpShort(D.incCur-D.incPrev)} (${fmtPct1(D.incPrev?(D.incCur-D.incPrev)/D.incPrev*100:0)}) vs ${prevYearLabel(year)}`},
    {ic:IC.expense, label:`Anggaran Pengeluaran`, val:fmtRpShort(D.expCur).replace('+',''),
      sub:`${fmtRpShort(D.expCur-D.expPrev)} (${fmtPct1(D.expPrev?(D.expCur-D.expPrev)/D.expPrev*100:0)}) vs ${prevYearLabel(year)}`},
    {ic:IC.cash, label: surplus>=0?'Surplus Anggaran':'Defisit Anggaran',
      val:fmtRpShort(surplus).replace('+',''),
      sub:`Anggaran penerimaan ${surplus>=0?'melebihi':'di bawah'} pengeluaran ${year}`},
    {ic:IC.report, label:'Realisasi Penerimaan', val:`${pct(D.incReal, D.incCur)}<small>%</small>`,
      sub:`${fmtRp(D.incReal)} dari anggaran`},
    {ic:IC.budget, label:'Penyerapan Pengeluaran', val:`${pct(D.expReal, D.expCur)}<small>%</small>`,
      sub:`${fmtRp(D.expReal)} terpakai · sisa ${fmtRp(D.expCur-D.expReal)}`}
  ];
  $('#content').innerHTML = `
    <div class="slicer-bar" role="group" aria-label="Filter dashboard anggaran">
      <span class="slicer-label">TAHUN</span>
      <select class="mini" id="bdYear" aria-label="Tahun">${budgetYears().map(y=>`<option ${year===y?'selected':''}>${y}</option>`).join('')}</select>
      <span class="slicer-label">DEPARTEMEN/BIDANG</span>
      <select class="mini" id="bdDept" aria-label="Departemen/Bidang" style="max-width:280px">
        <option value="">Semua Departemen/Bidang</option>
        ${budgetDeptList().map(dp=>`<option value="${esc(dp)}" ${dept===dp?'selected':''}>${esc(dp)}</option>`).join('')}</select>
      <span class="bar-spacer"></span>
      <button class="btn btn-ghost btn-sm" id="bdPdf" title="Unduh dashboard anggaran sebagai PDF (KPI + seluruh grafik)">${IC.download} PDF</button>
      <button class="btn btn-ghost btn-sm" id="bdXls" title="Unduh data dashboard anggaran sebagai Excel">${IC.download} Excel</button>
    </div>
    <div class="kpi-grid">${kpis.map(k=>`
      <div class="kpi">${swoosh}
        <div class="kpi-head"><div class="kpi-icon">${k.ic}</div><div class="kpi-label">${k.label}</div></div>
        <div class="kpi-value" style="font-size:1.32rem">${k.val}</div>
        <div class="kpi-sub">${k.sub}</div>
      </div>`).join('')}</div>
    <div class="chart-grid">
      <div class="card span-8">
        <h3>Anggaran vs Realisasi</h3>
        <div class="card-sub">Perbandingan anggaran ${prevYearLabel(year)}, anggaran ${year}, dan realisasi</div>
        <div class="chart-box tall"><canvas id="chBudComp" aria-label="Grafik anggaran vs realisasi"></canvas></div>
      </div>
      <div class="card span-4">
        <h3>Komposisi Penerimaan</h3>
        <div class="card-sub">Proporsi anggaran penerimaan ${year} per kegiatan</div>
        <div class="chart-box tall"><canvas id="chBudIncome" aria-label="Grafik komposisi penerimaan"></canvas></div>
      </div>
      <div class="card span-4">
        <h3>Pengeluaran Terbesar</h3>
        <div class="card-sub">8 anggaran pengeluaran terbesar ${year}</div>
        <div class="chart-box"><canvas id="chBudTopExp" aria-label="Grafik pengeluaran terbesar"></canvas></div>
      </div>
      <div class="card span-4">
        <h3>Varian Penerimaan</h3>
        <div class="card-sub">Kenaikan / penurunan anggaran per kegiatan (Rp)</div>
        <div class="chart-box"><canvas id="chBudVar" aria-label="Grafik varian penerimaan"></canvas></div>
      </div>
      <div class="card span-4">
        <h3>% Capai Realisasi Penerimaan</h3>
        <div class="card-sub">Realisasi terhadap anggaran ${year} per kegiatan</div>
        <div class="chart-box"><canvas id="chBudCapai" aria-label="Grafik capaian realisasi"></canvas></div>
      </div>
    </div>`;
  $('#bdYear').addEventListener('change', e=>{ S.budDash.year=e.target.value; renderBudgetDashboard(); });
  $('#bdDept').addEventListener('change', e=>{ S.budDash.dept=e.target.value; renderBudgetDashboard(); });
  $('#bdPdf').addEventListener('click', exportBudgetDashPdf);
  $('#bdXls').addEventListener('click', exportBudgetDashExcel);
  renderBudgetCharts(D, year);
  /* Bidang tertentu hanya punya penerimaan atau pengeluaran — beri keterangan pada grafik yang kosong */
  const kosong = (id, jenis) => document.getElementById(id)?.parentElement.insertAdjacentHTML('beforeend',
    `<div style="position:absolute;inset:0;background:#fff;display:flex;align-items:center;justify-content:center;text-align:center;padding:20px;color:var(--muted);font-size:.84rem">Belum ada anggaran ${jenis}${dept?` untuk ${esc(dept)}`:''} pada ${esc(year)}.</div>`);
  if(!D.inc.some(b=>+b.budget_cur>0)) kosong('chBudIncome','penerimaan');
  if(!D.inc.length) ['chBudVar','chBudCapai'].forEach(id=>kosong(id,'penerimaan'));
  if(!D.exp.length) kosong('chBudTopExp','pengeluaran');
}

function renderBudgetCharts(D, year){
  if(typeof Chart==='undefined'){
    $$('.chart-box').forEach(b=>b.innerHTML='<div style="display:flex;height:100%;align-items:center;justify-content:center;color:var(--muted);font-size:.84rem">Pustaka grafik belum termuat.</div>');
    return;
  }
  Chart.defaults.font.family = "'Plus Jakarta Sans', sans-serif";
  Chart.defaults.color = C.muted;
  const short = s => s.length>26 ? s.slice(0,26)+'…' : s;
  const rpTip = c => ` ${c.dataset.label||c.label}: Rp ${(+c.raw).toLocaleString('id-ID')}`;

  /* 1 — Grouped bar Anggaran vs Realisasi */
  mk('chBudComp', { type:'bar',
    data:{ labels:['Penerimaan','Pengeluaran'], datasets:[
      {label:`Anggaran ${prevYearLabel(year)}`, data:[D.incPrev, D.expPrev], backgroundColor:C.skyL, borderRadius:6, maxBarThickness:56},
      {label:`Anggaran ${year}`, data:[D.incCur, D.expCur], backgroundColor:C.blue, borderRadius:6, maxBarThickness:56},
      {label:'Realisasi', data:[D.incReal, D.expReal], backgroundColor:C.gold, borderRadius:6, maxBarThickness:56}
    ]},
    options: baseOpts({ plugins:{ legend:{position:'top'}, tooltip:{callbacks:{label:rpTip}} },
      scales:{ y:{beginAtZero:true, grid:{color:C.line}, ticks:{callback:rpAxis}}, x:{grid:{display:false}, ticks:{font:{weight:'700', size:12}}} } })
  });

  /* 2 — Doughnut komposisi penerimaan */
  const incSorted = D.inc.filter(b=>+b.budget_cur>0).sort((a,b)=>b.budget_cur-a.budget_cur);
  mk('chBudIncome', { type:'doughnut',
    data:{ labels:incSorted.map(b=>short(b.name)), datasets:[{ data:incSorted.map(b=>+b.budget_cur),
      backgroundColor:[C.navy, C.blue, C.sky, C.gold, C.goldL, C.skyL, '#8FBCE8', '#C6DCF4'],
      borderWidth:2, borderColor:'#fff' }]},
    options: baseOpts({ cutout:'58%', plugins:{ legend:{position:'bottom', labels:{font:{size:10}, boxWidth:10, boxHeight:10}},
      tooltip:{callbacks:{label:c=>` ${c.label}: Rp ${(+c.raw).toLocaleString('id-ID')} (${pct(+c.raw, D.incCur)}%)`}} } })
  });

  /* 3 — Top pengeluaran */
  const topExp = D.exp.slice().sort((a,b)=>b.budget_cur-a.budget_cur).slice(0,8);
  mk('chBudTopExp', { type:'bar',
    data:{ labels:topExp.map(b=>short(b.name)), datasets:[{ data:topExp.map(b=>+b.budget_cur),
      backgroundColor:topExp.map((_,i)=>i%2?C.sky:C.blue), hoverBackgroundColor:C.gold, borderRadius:5, maxBarThickness:16 }]},
    options: baseOpts({ indexAxis:'y', plugins:{legend:{display:false}, tooltip:{callbacks:{label:rpTip}}},
      scales:{ x:{beginAtZero:true, grid:{color:C.line}, ticks:{callback:rpAxis}}, y:{grid:{display:false}, ticks:{font:{size:10}}} } })
  });

  /* 4 — Varian penerimaan (diverging) */
  const varRows = D.inc.slice().sort((a,b)=>bVar(b)-bVar(a));
  mk('chBudVar', { type:'bar',
    data:{ labels:varRows.map(b=>short(b.name)), datasets:[{ data:varRows.map(b=>bVar(b)),
      backgroundColor:varRows.map(b=>bVar(b)>=0?'#15C78A':'#E25555'), borderRadius:5, maxBarThickness:16 }]},
    options: baseOpts({ indexAxis:'y', plugins:{legend:{display:false}, tooltip:{callbacks:{label:c=>` Varian: ${fmtRpShort(+c.raw)}`}}},
      scales:{ x:{grid:{color:C.line}, ticks:{callback:rpAxis}}, y:{grid:{display:false}, ticks:{font:{size:10}}} } })
  });

  /* 5 — % capai penerimaan */
  const capRows = D.inc.slice().sort((a,b)=>bCapai(b)-bCapai(a));
  mk('chBudCapai', { type:'bar',
    data:{ labels:capRows.map(b=>short(b.name)), datasets:[{ data:capRows.map(b=>Math.min(bCapai(b),120)),
      backgroundColor:capRows.map(b=>bCapai(b)>=100?'#15C78A':bCapai(b)>0?C.gold:'#D7DEE9'),
      borderRadius:5, maxBarThickness:16 }]},
    options: baseOpts({ indexAxis:'y', plugins:{legend:{display:false},
      tooltip:{callbacks:{label:c=>` Capai: ${Math.round(bCapai(capRows[c.dataIndex]))}% (Rp ${(+capRows[c.dataIndex].realization).toLocaleString('id-ID')})`}}},
      scales:{ x:{beginAtZero:true, max:120, grid:{color:C.line}, ticks:{callback:v=>v+'%'}}, y:{grid:{display:false}, ticks:{font:{size:10}}} } })
  });
}

/* ---------- Export Dashboard Anggaran ---------- */
function exportBudgetDashExcel(){
  if(!libsReady('xlsx')) return;
  const year = S.budDash.year, dept = S.budDash.dept || '', D = computeBudgetDash(year, dept), surplus = D.incCur - D.expCur;
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Indikator':`Anggaran Penerimaan ${year}`,'Nilai':Math.round(D.incCur),'Keterangan':`vs ${prevYearLabel(year)}: ${fmtRpShort(D.incCur-D.incPrev)}`},
    {'Indikator':`Anggaran Pengeluaran ${year}`,'Nilai':Math.round(D.expCur),'Keterangan':`vs ${prevYearLabel(year)}: ${fmtRpShort(D.expCur-D.expPrev)}`},
    {'Indikator':surplus>=0?'Surplus Anggaran':'Defisit Anggaran','Nilai':Math.round(surplus)},
    {'Indikator':'Realisasi Penerimaan','Nilai':Math.round(D.incReal),'Keterangan':`${pct(D.incReal,D.incCur)}% dari anggaran`},
    {'Indikator':'Penyerapan Pengeluaran','Nilai':Math.round(D.expReal),'Keterangan':`${pct(D.expReal,D.expCur)}% terpakai`},
    {},
    {'Indikator':'Tahun Anggaran','Nilai':year},
    {'Indikator':'Departemen/Bidang','Nilai':dept || 'Semua'},
    {'Indikator':'Tanggal Export','Nilai':TODAY.toLocaleDateString('id-ID')}
  ]), 'Ringkasan KPI');
  const mapRows = list => list.map((b,i)=>({
    'No':i+1, 'Kode Kegiatan':b.code||'-', 'Kegiatan':b.name,
    ['Anggaran '+prevYearLabel(year)]:Math.round(+b.budget_prev||0),
    ['Anggaran '+year]:Math.round(+b.budget_cur||0),
    'Varian (Rp)':Math.round(bVar(b)), 'Varian (%)':+(bVarPct(b).toFixed(1)),
    'Realisasi':Math.round(bReal(b)), '% Capai':+(bCapai(b).toFixed(1))}));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(mapRows(D.inc)), 'Penerimaan');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(mapRows(D.exp)), 'Pengeluaran');
  XLSX.writeFile(wb, `ecclivion-dashboard-anggaran-${dept ? slug(dept) + '-' : ''}${today8()}.xlsx`);
  toast('Excel dashboard anggaran berhasil diunduh');
}

function exportBudgetDashPdf(){
  if(!libsReady('pdf')) return;
  if(typeof Chart==='undefined' || !S.charts.chBudComp){
    Swal.fire('Grafik belum termuat — buka halaman Dashboard Anggaran terlebih dahulu.'); return;
  }
  const year = S.budDash.year, dept = S.budDash.dept || '', D = computeBudgetDash(year, dept), surplus = D.incCur - D.expCur;
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  const M = 28, cw = doc.internal.pageSize.getWidth() - M*2;
  let y = pdfHeader(doc, `Dashboard Anggaran — ${year}`,
    `${dept ? dept + ' · ' : ''}${D.inc.length} kegiatan penerimaan · ${D.exp.length} pengeluaran · ${TODAY.toLocaleDateString('id-ID')}`);
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [[`Anggaran Penerimaan`, `Anggaran Pengeluaran`, surplus>=0?'Surplus Anggaran':'Defisit Anggaran',
      'Realisasi Penerimaan','Penyerapan Pengeluaran']],
    body: [[ fmtRp(D.incCur), fmtRp(D.expCur), `${surplus>=0?'+':'-'}${fmtRp(Math.abs(surplus))}`,
      `${pct(D.incReal,D.incCur)}%  (${fmtRp(D.incReal)})`, `${pct(D.expReal,D.expCur)}%  (${fmtRp(D.expReal)})` ]],
    styles:{fontSize:9.5, cellPadding:8, halign:'center', textColor:[20,39,63], fontStyle:'bold'},
    headStyles:{fillColor:NAVY, textColor:255, fontSize:8.5, halign:'center'}
  }));
  y = doc.lastAutoTable.finalY + 22;
  const growthMaxH = doc.internal.pageSize.getHeight() - y - 44;
  pdfChart(doc, 'chBudComp', M, y, cw, growthMaxH, `Anggaran vs Realisasi — ${prevYearLabel(year)} / ${year}`);

  doc.addPage('a4','landscape');
  y = pdfHeader(doc, `Dashboard Anggaran — Grafik`, `${year} · ${dept ? dept + ' · ' : ''}${TODAY.toLocaleDateString('id-ID')}`);
  const H = doc.internal.pageSize.getHeight();
  const colW = (cw - 24) / 2;
  const rowH = (H - y - 40 - 26) / 2 - 8;
  const y2 = y + 8 + rowH + 26;
  pdfChart(doc, 'chBudIncome', M, y, colW, rowH, `Komposisi Anggaran Penerimaan ${year}`);
  pdfChart(doc, 'chBudTopExp', M + colW + 24, y, colW, rowH, 'Pengeluaran Terbesar (8 besar)');
  pdfChart(doc, 'chBudVar', M, y2, colW, rowH, 'Varian Anggaran Penerimaan (Rp)');
  pdfChart(doc, 'chBudCapai', M + colW + 24, y2, colW, rowH, '% Capai Realisasi Penerimaan');
  pdfFooter(doc);
  doc.save(`ecclivion-dashboard-anggaran-${dept ? slug(dept) + '-' : ''}${today8()}.pdf`);
  toast('PDF dashboard anggaran berhasil diunduh');
}

/* ============================================================
   ANGGARAN PENERIMAAN (entry per kegiatan)
   ============================================================ */
const BUD_STATUSES = ['Approved','Draft','Ditolak'];
const budStatusChip = st => {
  const s = st||'Approved';
  const cls = s==='Approved' ? 'up' : (s==='Draft'||s==='Saldo Awal') ? 'flat' : s==='Pending' ? 'pend' : 'down';
  const style = s==='Pending' ? ' style="background:#FFF4DE;color:#B07800"'
              : s==='Saldo Awal' ? ' style="background:#DDF6FB;color:#0E7490"' : '';
  const ic = s==='Approved' ? '&#10003; ' : '';
  return `<span class="chip ${cls}"${style}>${ic}${esc(s)}</span>`;
};

function renderIncomeBudget(){
  S.incBud = S.incBud || {year: defaultBudgetYear(), q:'', per:10, page:1};
  const st = S.incBud;
  $('#content').innerHTML = `
    <div class="bud-pills">
      <span class="bar-spacer"></span>
      <button class="btn btn-ghost btn-sm" id="ibPdf" title="Unduh anggaran penerimaan sebagai PDF (sesuai tahun & pencarian aktif)">${IC.download} PDF</button>
      <button class="btn btn-ghost btn-sm" id="ibXls" title="Unduh anggaran penerimaan sebagai Excel (sesuai tahun & pencarian aktif)">${IC.download} Excel</button>
      <button class="btn btn-ghost btn-sm" id="ibCopy" title="Salin nilai anggaran tahun sebelumnya ke anggaran tahun berjalan untuk entri yang masih Rp 0" ${(hasPerm('manage_budget')||hasPerm('edit_budget'))?'':'disabled'}>${IC.copy||''} Copy dari ${esc(prevYearLabel(st.year))}</button>
      <button class="btn btn-gold btn-sm" id="ibAdd" ${(hasPerm('manage_budget')||hasPerm('create_budget'))?'':'disabled'}>${IC.plus} Tambah</button>
    </div>
    <div class="card" style="padding:14px 18px; margin-bottom:14px">
      <div class="f-item" style="max-width:220px"><label for="ibYear">Tahun</label>
        <select id="ibYear">${budgetYears().map(y=>`<option ${st.year===y?'selected':''}>${y}</option>`).join('')}</select>
      </div>
    </div>
    <div class="bud-stats" id="ibStats" style="grid-template-columns:repeat(3,1fr)"></div>
    <div class="card table-card">
      <div class="table-tools" style="padding:16px 18px 10px; display:flex; align-items:center; gap:12px; flex-wrap:wrap">
        <label style="font-size:12px; color:var(--muted)">Tampilkan
          <select class="mini" id="ibPer">${[10,25,50,100].map(n=>`<option ${st.per===n?'selected':''}>${n}</option>`).join('')}</select> entri
        </label>
        <span class="bar-spacer"></span>
        <div class="search-wrap" style="max-width:260px">${IC.search}
          <input class="search-input" id="ibQ" type="search" placeholder="kata kunci pencarian" value="${esc(st.q)}" aria-label="Cari anggaran penerimaan">
        </div>
      </div>
      <div class="table-wrap">
        <table class="data bud-table">
          <thead><tr>
            <th style="width:40px">#</th><th>Tahun</th><th>Kegiatan</th><th>Akun COA</th>
            <th style="text-align:right">Anggaran<br>${esc(prevYearLabel(st.year))}</th>
            <th style="text-align:right; color:var(--blue-600)">Anggaran<br>${esc(st.year)}</th>
            <th>Catatan</th><th style="text-align:center">Status</th><th style="width:110px; text-align:center">Aksi</th>
          </tr></thead>
          <tbody id="ibBody"></tbody>
          <tfoot id="ibFoot"></tfoot>
        </table>
      </div>
      <div class="table-foot" style="display:flex; align-items:center; gap:10px">
        <span id="ibInfo"></span><span class="bar-spacer"></span>
        <button class="btn btn-ghost btn-sm" id="ibPrev">Sebelumnya</button>
        <span id="ibPage" class="badge aktif" style="background:var(--blue-600); color:#fff"></span>
        <button class="btn btn-ghost btn-sm" id="ibNext">Selanjutnya</button>
      </div>
    </div>`;
  $('#ibYear').addEventListener('change', e=>{ st.year=e.target.value; st.page=1; renderIncomeBudget(); });
  $('#ibQ').addEventListener('input', e=>{ st.q=e.target.value; st.page=1; drawIncomeBudget(); });
  $('#ibPer').addEventListener('change', e=>{ st.per=+e.target.value; st.page=1; drawIncomeBudget(); });
  $('#ibPrev').addEventListener('click', ()=>{ if(st.page>1){ st.page--; drawIncomeBudget(); } });
  $('#ibNext').addEventListener('click', ()=>{ st.page++; drawIncomeBudget(); });
  $('#ibAdd').addEventListener('click', (e)=>{ if(e.currentTarget.disabled || (!hasPerm('manage_budget') && !hasPerm('create_budget'))) return; openIncomeBudgetForm(null); });
  $('#ibPdf').addEventListener('click', exportIncomeBudgetPdf);
  $('#ibXls').addEventListener('click', exportIncomeBudgetExcel);
  $('#ibCopy').addEventListener('click', (e)=>{ if(e.currentTarget.disabled || (!hasPerm('manage_budget') && !hasPerm('edit_budget'))) return; copyIncomeBudgetFromPrev(); });
  drawIncomeBudget();
}

function incomeBudgetRows(){
  const st = S.incBud, q = st.q.trim().toLowerCase();
  return (S.data.budgets||[]).filter(b=>{
    if(b.type!=='Penerimaan' || fiscalStartYear(b.year)!==fiscalStartYear(st.year)) return false;
    if(q){
      const coaTxt = b.coa ? coaFull(b.coa) : '';
      if(![b.code, b.name, b.notes, coaTxt, b.status].some(v=>(v||'').toLowerCase().includes(q))) return false;
    }
    return true;
  }).sort((a,b)=>(+b.id)-(+a.id));
}

function drawIncomeBudget(){
  const st = S.incBud, rows = incomeBudgetRows();
  const totalPages = Math.max(1, Math.ceil(rows.length/st.per));
  st.page = Math.min(st.page, totalPages);
  const slice = rows.slice((st.page-1)*st.per, st.page*st.per);
  $('#ibBody').innerHTML = slice.length ? slice.map((b,i)=>`
    <tr>
      <td class="muted">${(st.page-1)*st.per + i + 1}</td>
      <td style="white-space:nowrap" class="muted">${esc(fiscalNorm(b.year))}</td>
      <td><div class="nm">${esc(b.name)}</div><div class="no">${esc(b.code||'')}</div></td>
      <td>${b.coa ? coaLink(b.coa) : '—'}</td>
      <td style="text-align:right; white-space:nowrap">${fmtRp(b.budget_prev)}</td>
      <td style="text-align:right; white-space:nowrap; color:var(--blue-600); font-weight:700">${fmtRp(b.budget_cur)}</td>
      <td class="muted">${esc(b.notes||'—')}</td>
      <td style="text-align:center">${budStatusChip(b.status)}</td>
      <td class="row-act" style="text-align:center">
        <button class="icon-btn ib-view" data-id="${b.id}" title="Lihat" aria-label="Lihat detail">${IC.eye||'👁'}</button>
        <button class="icon-btn ib-edit" data-id="${b.id}" title="Ubah" aria-label="Ubah" ${(hasPerm('manage_budget')||hasPerm('edit_budget'))?'':'disabled'}>${IC.edit}</button>
        <button class="icon-btn danger ib-del" data-id="${b.id}" title="Hapus" aria-label="Hapus" ${(hasPerm('manage_budget')||hasPerm('delete_budget'))?'':'disabled'}>✕</button>
      </td>
    </tr>`).join('') : `<tr><td colspan="9" style="text-align:center;padding:34px;color:var(--muted)">Belum ada entry anggaran penerimaan untuk tahun ini.</td></tr>`;
  const tp = rows.reduce((s,b)=>s+(+b.budget_prev||0),0), tc = rows.reduce((s,b)=>s+(+b.budget_cur||0),0),
        tr_ = rows.reduce((s,b)=>s+bReal(b),0);
  $('#ibFoot').innerHTML = rows.length ? `
    <tr class="bud-total">
      <td></td><td></td><td style="text-align:right; font-weight:800">TOTAL</td><td></td>
      <td style="text-align:right; font-weight:800">${fmtRp(tp)}</td>
      <td style="text-align:right; font-weight:800; color:var(--blue-600)">${fmtRp(tc)}</td>
      <td></td><td></td><td></td>
    </tr>` : '';
  $('#ibStats').innerHTML = [
    {cls:'green',  label:'Total Anggaran Penerimaan', val:fmtRp(tc)},
    {cls:'blue',   label:'Realisasi Penerimaan', val:fmtRp(tr_)},
    {cls:'orange', label:'Sisa Target', val:fmtRp(tc - tr_)}
  ].map(c=>`<div class="bud-stat ${c.cls}"><span>${esc(c.label)}</span><b>${c.val}</b></div>`).join('');
  $('#ibInfo').textContent = rows.length
    ? `Menampilkan ${(st.page-1)*st.per+1} sampai ${Math.min(st.page*st.per, rows.length)} dari ${rows.length} entri`
    : 'Tidak ada entri';
  $('#ibPage').textContent = st.page;
  $('#ibPrev').disabled = st.page<=1;
  $('#ibNext').disabled = st.page>=totalPages;
  wireCoaLinks(document);
  const find = id => S.data.budgets.find(b=>b.id===+id);
  $$('.ib-view').forEach(b=>b.addEventListener('click', ()=>openIncomeBudgetDetail(find(b.dataset.id))));
  $$('.ib-edit').forEach(b=>b.addEventListener('click', ()=>openIncomeBudgetForm(find(b.dataset.id))));
  $$('.ib-del').forEach(b=>b.addEventListener('click', async ()=>{
    const x = find(b.dataset.id);
    if(!confirm(`Hapus entry anggaran "${x.name}"?`)) return;
    try{
      await apiBudgetDelete(x.id);
      S.data.budgets = S.data.budgets.filter(y=>y.id!==x.id);
      toast('Entry anggaran dihapus'); drawIncomeBudget();
    }catch(err){ Swal.fire(err.message); }
  }));
}

function openIncomeBudgetDetail(b){
  if(!b) return;
  const box = modal(`
    <div class="modal sm" role="dialog" aria-modal="true" aria-label="Detail anggaran penerimaan">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">Rp</div>
        <div><h2>${esc(b.name)}</h2>
        <div class="mh-sub">Anggaran Penerimaan · ${esc(fiscalNorm(b.year))} · ${budStatusChip(b.status)}</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="detail-grid">
          ${dItem('Tahun', esc(fiscalNorm(b.year)))}
          ${dItem('Kode Kegiatan', esc(b.code||'—'))}
          ${dItem('Akun COA', b.coa ? coaLink(b.coa) : '—', true)}
          ${dItem('Anggaran '+esc(prevYearLabel(b.year)), fmtRp(b.budget_prev))}
          ${dItem('Anggaran '+esc(b.year), `<b style="color:var(--blue-600)">${fmtRp(b.budget_cur)}</b>`)}
          ${dItem('Realisasi', fmtRp(bReal(b)))}
          ${dItem('% Capai', `${Math.round(bCapai(b))}%`)}
          ${dItem('Catatan', esc(b.notes||'—'), true)}
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn btn-danger" id="delBtn" ${(hasPerm('manage_budget')||hasPerm('delete_budget'))?'':'disabled'}>${IC.trash} Hapus</button>
        <span style="flex:1"></span>
        <button class="btn btn-ghost" id="closeBtn">Tutup</button>
        <button class="btn btn-blue" id="editBtn" ${(hasPerm('manage_budget')||hasPerm('edit_budget'))?'':'disabled'}>${IC.edit} Ubah</button>
      </div>
    </div>`);
  wireCoaLinks(box.el);
  box.el.querySelector('#closeBtn').addEventListener('click', box.close);
  box.el.querySelector('#editBtn')?.addEventListener('click', ()=>{
    if (!hasPerm('manage_budget') && !hasPerm('edit_budget')) return;
    box.close(); openIncomeBudgetForm(b);
  });
  box.el.querySelector('#delBtn')?.addEventListener('click', async ()=>{
    if (!hasPerm('manage_budget') && !hasPerm('delete_budget')) return;
    if(!confirm(`Hapus entry anggaran "${b.name}"?`)) return;
    try{
      await apiBudgetDelete(b.id);
      S.data.budgets = S.data.budgets.filter(y=>y.id!==b.id);
      box.close(); toast('Entry anggaran dihapus'); drawIncomeBudget();
    }catch(err){ Swal.fire(err.message); }
  });
}

function openIncomeBudgetForm(item){
  const isNew = !item;
  if (isNew && !hasPerm('manage_budget') && !hasPerm('create_budget')) {
    Swal.fire('Anda tidak memiliki izin untuk menambah anggaran penerimaan.');
    return;
  }
  if (!isNew && !hasPerm('manage_budget') && !hasPerm('edit_budget')) {
    Swal.fire('Anda tidak memiliki izin untuk mengubah anggaran penerimaan.');
    return;
  }
  const st = S.incBud || {year:fiscalYearOf(today8())};
  const v = item || {type:'Penerimaan', year:st.year, code:'', name:'', budget_prev:0, budget_cur:0,
    realization:0, coa:'', notes:'', status:'Draft'};
  const acts = (S.data.activities||[]).filter(a=>a.type==='Penerimaan');
  const coas = (S.data.accounts||[]).filter(a=>a.type==='Pendapatan' && a.classification==='Detail');
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="${isNew?'Tambah':'Ubah'} anggaran penerimaan">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">Rp</div>
        <div><h2>${isNew?'Tambah Anggaran Penerimaan':'Ubah Anggaran Penerimaan'}</h2>
        <div class="mh-sub">Entry anggaran penerimaan per kegiatan</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="form-grid">
          ${fInput('year','Tahun *', v.year)}
          ${fSelect('status','Status *', v.status||'Approved', BUD_STATUSES)}
          <div class="f-item wide"><label for="f_name">Kegiatan *</label>
            <input id="f_name" name="name" value="${esc(v.name||'')}" list="ibActList" placeholder="Cari kegiatan penerimaan…" autocomplete="off">
            <datalist id="ibActList">${acts.map(a=>`<option value="${esc(a.name)} (${esc(a.code)})"></option>`).join('')}</datalist>
            <div class="f-hint">Diambil dari menu Kegiatan bertipe Penerimaan — pilih dari saran agar Kode Kegiatan terisi otomatis.</div>
          </div>
          ${fInput('code','Kode Kegiatan *', v.code)}
          <div class="f-item"><label for="f_coa">Akun COA</label>
            <input id="f_coa" name="coa" value="${esc(v.coa ? coaFull(v.coa) : '')}" list="ibCoaList" placeholder="Cari akun pendapatan…" autocomplete="off">
            <datalist id="ibCoaList">${coas.map(a=>`<option value="${esc(a.code)} — ${esc(a.name)}"></option>`).join('')}</datalist>
            <div class="f-hint">Akun tipe Pendapatan dari Chart of Accounts.</div>
          </div>
          ${fInput('budget_prev','Anggaran '+prevYearLabel(v.year)+' (Rp)', Math.round(+v.budget_prev||0), 'number')}
          ${fInput('budget_cur','Anggaran '+v.year+' (Rp)', Math.round(+v.budget_cur||0), 'number')}
          <div class="f-item">
            <label class="set-lbl">Bidang / Departemen</label>
            <select id="fdepartment">
              <option value="">— Pilih Bidang/Departemen —</option>
              ${(S.data.departments||[]).map(d=>`<option ${((item&&item.department)===d.name)?'selected':''}>${esc(d.name)}</option>`).join('')}
            </select>
          </div>
          <div class="f-item">
            <label class="set-lbl">Realisasi (Rp)</label>
            <input value="${fmtRp(item?bReal(item):0)}" disabled>
            <span class="muted" style="font-size:11px">Dihitung otomatis dari jurnal terposting — tidak dapat diketik.</span>
          </div>
          ${fInput('notes','Catatan', v.notes||'', 'text', true)}
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" id="cancelBtn">Batal</button>
        <button class="btn btn-gold" id="saveBtn">${isNew?'Simpan':'Simpan Perubahan'}</button>
      </div>
    </div>`);
  const f = n => box.el.querySelector(`[name="${n}"]`);
  f('name').addEventListener('change', ()=>{
    const mt = f('name').value.match(/\(([\d.]+)\)\s*$/);
    if(mt){
      const a = acts.find(x=>x.code===mt[1]);
      if(a){ f('name').value = a.name; f('code').value = a.code; }
    }
  });
  box.el.querySelector('#cancelBtn').addEventListener('click', box.close);
  box.el.querySelector('#saveBtn').addEventListener('click', async e=>{
    const name = f('name').value.trim(), code = f('code').value.trim();
    if(!name || !code){ Swal.fire('Kegiatan dan Kode Kegiatan wajib diisi.'); return; }
    const coaRaw = f('coa').value.trim();
    const coaCode = coaRaw ? (coaRaw.match(/^(\d{5})/)||[])[1] : null;
    if(coaRaw && !coaCode){ Swal.fire('Akun COA tidak dikenali — pilih dari saran (format "kode — nama").'); return; }
    if(coaCode && !coaByCode(coaCode)){ Swal.fire(`Akun ${coaCode} tidak ada di Chart of Accounts.`); return; }
    const rec = { type:'Penerimaan', year:f('year').value.trim()||fiscalYearOf(today8()), code, name,
      budget_prev:+f('budget_prev').value||0, budget_cur:+f('budget_cur').value||0,
      realization:0, department:(document.getElementById('fdepartment')||{}).value||null,
      coa:coaCode, notes:f('notes').value.trim()||null,
      status:f('status').value };
    applyApprovalTrail(rec, item, isNew);
    e.target.disabled = true;
    try{
      if(isNew){
        const r = await apiBudgetAdd(rec);
        rec.id = r.id || (Math.max(0, ...(S.data.budgets||[]).map(x=>x.id||0)) + 1);
        (S.data.budgets ||= []).push(rec);
      } else { rec.id = item.id; await apiBudgetSave(rec); Object.assign(item, rec); }
      toast(isNew ? 'Anggaran penerimaan tersimpan' : 'Perubahan tersimpan');
      box.close(); drawIncomeBudget();
    }catch(err){ e.target.disabled=false; Swal.fire(err.message); }
  });
}

async function copyIncomeBudgetFromPrev(){
  if (!hasPerm('manage_budget') && !hasPerm('edit_budget')) {
    Swal.fire('Anda tidak memiliki izin untuk menyalin anggaran.'); return;
  }
  const rows = incomeBudgetRows().filter(b=>(+b.budget_cur||0)===0 && (+b.budget_prev||0)>0);
  if(!rows.length){ Swal.fire(`Tidak ada entry dengan Anggaran ${S.incBud.year} masih Rp 0 yang bisa disalin.`); return; }
  if(!confirm(`Salin nilai anggaran ${prevYearLabel(S.incBud.year)} ke anggaran ${S.incBud.year} untuk ${rows.length} entry yang masih Rp 0?`)) return;
  try{
    for(const b of rows){
      b.budget_cur = +b.budget_prev;
      await apiBudgetSave(b);
    }
    toast(`${rows.length} entry disalin dari ${prevYearLabel(S.incBud.year)}`);
    drawIncomeBudget();
  }catch(err){ Swal.fire(err.message); }
}

/* ---------- Export Anggaran Penerimaan ---------- */
function incomeBudgetExportRows(){
  return incomeBudgetRows().map((b,i)=>({
    'No':i+1, 'Tahun':fiscalNorm(b.year), 'Nama Kegiatan':b.name, 'Kode Kegiatan':b.code||'-',
    'Akun COA':b.coa ? coaFull(b.coa) : '-',
    ['Anggaran '+prevYearLabel(S.incBud.year)]:Math.round(+b.budget_prev||0),
    ['Anggaran '+S.incBud.year]:Math.round(+b.budget_cur||0),
    'Realisasi':Math.round(bReal(b)),
    'Catatan':b.notes||'-', 'Status':b.status||'Approved'
  }));
}

function exportIncomeBudgetExcel(){
  if(!libsReady('xlsx')) return;
  const st = S.incBud, rows = incomeBudgetRows(), data = incomeBudgetExportRows();
  const tp=rows.reduce((s,b)=>s+(+b.budget_prev||0),0), tc=rows.reduce((s,b)=>s+(+b.budget_cur||0),0),
        tr_=rows.reduce((s,b)=>s+bReal(b),0);
  data.push({'No':'', 'Tahun':'', 'Nama Kegiatan':'TOTAL', 'Kode Kegiatan':'', 'Akun COA':'',
    ['Anggaran '+prevYearLabel(st.year)]:Math.round(tp), ['Anggaran '+st.year]:Math.round(tc),
    'Realisasi':Math.round(tr_), 'Catatan':'', 'Status':''});
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), 'Anggaran Penerimaan');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Info':'Tahun','Nilai':st.year},
    {'Info':'Pencarian Aktif','Nilai':st.q.trim()?`"${st.q.trim()}"`:'Tidak ada'},
    {'Info':'Jumlah Entry','Nilai':rows.length},
    {'Info':'Total Anggaran Penerimaan','Nilai':Math.round(tc)},
    {'Info':'Realisasi Penerimaan','Nilai':Math.round(tr_)},
    {'Info':'Sisa Target','Nilai':Math.round(tc-tr_)},
    {'Info':'Tanggal Export','Nilai':TODAY.toLocaleDateString('id-ID')}
  ]), 'Info Export');
  XLSX.writeFile(wb, `ecclivion-anggaran-penerimaan-${today8()}.xlsx`);
  toast(`Excel anggaran penerimaan (${rows.length} entry) berhasil diunduh`);
}

function exportIncomeBudgetPdf(){
  if(!libsReady('pdf')) return;
  const st = S.incBud, rows = incomeBudgetRows();
  const tp=rows.reduce((s,b)=>s+(+b.budget_prev||0),0), tc=rows.reduce((s,b)=>s+(+b.budget_cur||0),0),
        tr_=rows.reduce((s,b)=>s+bReal(b),0);
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  let y = pdfHeader(doc, `Anggaran Penerimaan — ${st.year}`,
    `${rows.length} entry${st.q.trim()?' (sesuai pencarian)':''} · Sisa target ${fmtRp(tc-tr_)} · ${TODAY.toLocaleDateString('id-ID')}`);
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['#','Tahun','Kegiatan','Akun COA',`Anggaran ${prevYearLabel(st.year)}`,`Anggaran ${st.year}`,'Realisasi','Catatan','Status']],
    body: rows.map((b,i)=>[i+1, b.year, b.name, b.coa ? coaFull(b.coa) : '—',
      fmtRp(b.budget_prev), fmtRp(b.budget_cur), fmtRp(bReal(b)), b.notes||'—', b.status||'Approved']),
    columnStyles:{0:{cellWidth:22, halign:'center'}, 1:{cellWidth:56}, 2:{cellWidth:120}, 3:{cellWidth:170},
      4:{halign:'right'},5:{halign:'right'},6:{halign:'right'}, 8:{cellWidth:52}},
    foot: [['','','TOTAL','',fmtRp(tp),fmtRp(tc),fmtRp(tr_),'','']],
    footStyles:{fillColor:[222,232,244], textColor:NAVY, fontStyle:'bold', fontSize:8, halign:'right'},
    didParseCell: d => {
      if(d.section==='body' && d.column.index===8){
        const s = rows[d.row.index].status||'Approved';
        d.cell.styles.textColor = s==='Approved' ? [21,140,90] : s==='Draft' ? [104,117,138] : [200,52,52];
        d.cell.styles.fontStyle = 'bold';
      }
    }
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-anggaran-penerimaan-${today8()}.pdf`);
  toast(`PDF anggaran penerimaan (${rows.length} entry) berhasil diunduh`);
}

/* ============================================================
   ANGGARAN PENGELUARAN (entry per kegiatan & departemen)
   ============================================================ */
function renderExpenseBudget(){
  S.expBud = S.expBud || {year: defaultBudgetYear(), dept:'', status:'', q:'', per:10, page:1};
  const st = S.expBud;
  const depts = [...new Set((S.data.budgets||[])
    .filter(b=>b.type==='Pengeluaran' && fiscalStartYear(b.year)===fiscalStartYear(st.year))
    .map(b=>actDept(b.code)).filter(Boolean))].sort();
  $('#content').innerHTML = `
    <div class="bud-pills">
      <span class="bar-spacer"></span>
      <button class="btn btn-ghost btn-sm" id="ebPdf" title="Unduh anggaran pengeluaran sebagai PDF (sesuai filter aktif)">${IC.download} PDF</button>
      <button class="btn btn-ghost btn-sm" id="ebXls" title="Unduh anggaran pengeluaran sebagai Excel (sesuai filter aktif)">${IC.download} Excel</button>
      <button class="btn btn-gold btn-sm" id="ebAdd" ${(hasPerm('manage_budget')||hasPerm('create_budget'))?'':'disabled'}>${IC.plus} Tambah</button>
    </div>
    <div class="card" style="padding:14px 18px; margin-bottom:14px; display:flex; gap:14px; flex-wrap:wrap; align-items:flex-end">
      <div class="f-item" style="min-width:180px"><label for="ebYear">Tahun</label>
        <select id="ebYear">${budgetYears().map(y=>`<option ${st.year===y?'selected':''}>${y}</option>`).join('')}</select>
      </div>
      <div class="f-item" style="min-width:260px"><label for="ebDept">Departemen</label>
        <select id="ebDept"><option value="">Semua Departemen</option>
          ${depts.map(dp=>`<option ${st.dept===dp?'selected':''}>${esc(dp)}</option>`).join('')}</select>
      </div>
      <div class="f-item" style="min-width:160px"><label for="ebStatus">Status</label>
        <select id="ebStatus"><option value="">Semua</option>
          ${BUD_STATUSES.map(s=>`<option ${st.status===s?'selected':''}>${s}</option>`).join('')}</select>
      </div>
      <button class="btn btn-ghost btn-sm" id="ebReset" style="margin-bottom:2px">Reset Filter</button>
    </div>
    <div class="bud-stats" id="ebStats" style="grid-template-columns:repeat(3,1fr)"></div>
    <div class="card table-card">
      <div class="table-tools" style="padding:16px 18px 10px; display:flex; align-items:center; gap:12px; flex-wrap:wrap">
        <label style="font-size:12px; color:var(--muted)">Tampilkan
          <select class="mini" id="ebPer">${[10,25,50,100].map(n=>`<option ${st.per===n?'selected':''}>${n}</option>`).join('')}</select> entri
        </label>
        <span class="bar-spacer"></span>
        <div class="search-wrap" style="max-width:260px">${IC.search}
          <input class="search-input" id="ebQ" type="search" placeholder="kata kunci pencarian" value="${esc(st.q)}" aria-label="Cari anggaran pengeluaran">
        </div>
      </div>
      <div class="table-wrap">
        <table class="data bud-table">
          <thead><tr>
            <th style="width:40px">#</th><th>Departemen</th><th>Kegiatan</th>
            <th style="text-align:right">Anggaran<br>${esc(prevYearLabel(st.year))}</th>
            <th style="text-align:right; color:#C56A00">Anggaran<br>${esc(st.year)}</th>
            <th style="text-align:center">Varian (Rp)</th><th style="text-align:right">Varian %</th>
            <th style="text-align:right">Realisasi</th><th style="text-align:center">% Serap</th>
            <th style="text-align:center">Status</th><th style="width:110px; text-align:center">Aksi</th>
          </tr></thead>
          <tbody id="ebBody"></tbody>
          <tfoot id="ebFoot"></tfoot>
        </table>
      </div>
      <div class="table-foot" style="display:flex; align-items:center; gap:10px; flex-wrap:wrap">
        <span id="ebInfo"></span><span class="bar-spacer"></span>
        <button class="btn btn-ghost btn-sm" id="ebPrev">Sebelumnya</button>
        <div class="page-btns" id="ebPages"></div>
        <button class="btn btn-ghost btn-sm" id="ebNext">Selanjutnya</button>
      </div>
    </div>`;
  $('#ebYear').addEventListener('change', e=>{ st.year=e.target.value; st.page=1; renderExpenseBudget(); });
  $('#ebDept').addEventListener('change', e=>{ st.dept=e.target.value; st.page=1; drawExpenseBudget(); });
  $('#ebStatus').addEventListener('change', e=>{ st.status=e.target.value; st.page=1; drawExpenseBudget(); });
  $('#ebReset').addEventListener('click', ()=>{ Object.assign(st, {dept:'', status:'', q:'', page:1}); renderExpenseBudget(); });
  $('#ebQ').addEventListener('input', e=>{ st.q=e.target.value; st.page=1; drawExpenseBudget(); });
  $('#ebPer').addEventListener('change', e=>{ st.per=+e.target.value; st.page=1; drawExpenseBudget(); });
  $('#ebPrev').addEventListener('click', ()=>{ if(st.page>1){ st.page--; drawExpenseBudget(); } });
  $('#ebNext').addEventListener('click', ()=>{ st.page++; drawExpenseBudget(); });
  $('#ebAdd').addEventListener('click', (e)=>{ if(e.currentTarget.disabled || (!hasPerm('manage_budget') && !hasPerm('create_budget'))) return; openExpenseBudgetForm(null); });
  $('#ebPdf').addEventListener('click', exportExpenseBudgetPdf);
  $('#ebXls').addEventListener('click', exportExpenseBudgetExcel);
  drawExpenseBudget();
}

function expenseBudgetRows(){
  const st = S.expBud, q = st.q.trim().toLowerCase();
  return (S.data.budgets||[]).filter(b=>{
    if(b.type!=='Pengeluaran' || fiscalStartYear(b.year)!==fiscalStartYear(st.year)) return false;
    const dept = actDept(b.code);
    if(st.dept && dept!==st.dept) return false;
    if(st.status && (b.status||'Approved')!==st.status) return false;
    if(q && ![b.code, b.name, dept, b.notes].some(v=>(v||'').toLowerCase().includes(q))) return false;
    return true;
  }).sort((a,b)=>(+b.id)-(+a.id));
}

const serapChip = p => `<span class="chip capai ${p>=100?'full':p>0?'part':'zero'}">${Math.round(Math.min(p,999))}%</span>`;

function drawExpenseBudget(){
  const st = S.expBud, rows = expenseBudgetRows();
  const totalPages = Math.max(1, Math.ceil(rows.length/st.per));
  st.page = Math.min(st.page, totalPages);
  const slice = rows.slice((st.page-1)*st.per, st.page*st.per);
  $('#ebBody').innerHTML = slice.length ? slice.map((b,i)=>{
    const dept = actDept(b.code), serap = bCapai(b);
    return `
    <tr>
      <td class="muted">${(st.page-1)*st.per + i + 1}</td>
      <td class="muted" style="font-size:12px">${esc(dept||'—')}</td>
      <td><div class="nm">${esc(b.name)}</div><div class="no">${esc(b.code||'')}</div></td>
      <td style="text-align:right; white-space:nowrap">${fmtRp(b.budget_prev)}</td>
      <td style="text-align:right; white-space:nowrap; color:#C56A00; font-weight:700">${fmtRp(b.budget_cur)}</td>
      <td style="text-align:center">${varChip(bVar(b))}</td>
      <td style="text-align:right; white-space:nowrap; font-weight:700; color:${bVar(b)>=0?'var(--ok)':'var(--danger)'}">${fmtPct1(bVarPct(b))}</td>
      <td style="text-align:right; white-space:nowrap">${fmtRp(bReal(b))}</td>
      <td style="text-align:center">${serapChip(serap)}</td>
      <td style="text-align:center">${budStatusChip(b.status)}</td>
      <td class="row-act" style="text-align:center">
        <button class="icon-btn eb-view" data-id="${b.id}" title="Lihat" aria-label="Lihat detail">${IC.eye}</button>
        <button class="icon-btn eb-edit" data-id="${b.id}" title="Ubah" aria-label="Ubah" ${(hasPerm('manage_budget')||hasPerm('edit_budget'))?'':'disabled'}>${IC.edit}</button>
        <button class="icon-btn danger eb-del" data-id="${b.id}" title="Hapus" aria-label="Hapus" ${(hasPerm('manage_budget')||hasPerm('delete_budget'))?'':'disabled'}>✕</button>
      </td>
    </tr>`;}).join('') : `<tr><td colspan="11" style="text-align:center;padding:34px;color:var(--muted)">Tidak ada entry anggaran pengeluaran yang cocok.</td></tr>`;
  const tp = rows.reduce((s,b)=>s+(+b.budget_prev||0),0), tc = rows.reduce((s,b)=>s+(+b.budget_cur||0),0),
        tr_ = rows.reduce((s,b)=>s+bReal(b),0), tv = tc-tp;
  $('#ebFoot').innerHTML = rows.length ? `
    <tr class="bud-total">
      <td></td><td style="text-align:right; font-weight:800">TOTAL</td><td></td>
      <td style="text-align:right; font-weight:800">${fmtRp(tp)}</td>
      <td style="text-align:right; font-weight:800; color:#C56A00">${fmtRp(tc)}</td>
      <td style="text-align:center; font-weight:800">${tv>=0?'+':'-'}${fmtRp(Math.abs(tv))}</td>
      <td style="text-align:right; font-weight:800">${fmtPct1(tp?tv/tp*100:0)}</td>
      <td style="text-align:right; font-weight:800">${fmtRp(tr_)}</td>
      <td style="text-align:center; font-weight:800">${(tc?tr_/tc*100:0).toLocaleString('id-ID',{maximumFractionDigits:1})}%</td>
      <td></td><td></td>
    </tr>` : '';
  $('#ebStats').innerHTML = [
    {cls:'red',    label:'Total Anggaran Pengeluaran', val:fmtRp(tc)},
    {cls:'blue',   label:'Realisasi Pengeluaran', val:fmtRp(tr_)},
    {cls:'orange', label:'Sisa Anggaran', val:fmtRp(tc - tr_)}
  ].map(c=>`<div class="bud-stat ${c.cls}"><span>${esc(c.label)}</span><b>${c.val}</b></div>`).join('');
  $('#ebInfo').textContent = rows.length
    ? `Menampilkan ${(st.page-1)*st.per+1} sampai ${Math.min(st.page*st.per, rows.length)} dari ${rows.length} entri`
    : 'Tidak ada entri';
  // paginasi bernomor dgn elipsis
  const nums = [];
  for(let n=1; n<=totalPages; n++){
    if(n===1 || n===totalPages || Math.abs(n-st.page)<=2) nums.push(n);
    else if(nums[nums.length-1]!=='…') nums.push('…');
  }
  $('#ebPages').innerHTML = nums.map(n=>n==='…'
    ? `<span class="page-ellipsis">…</span>`
    : `<button class="page-num ${n===st.page?'on':''}" data-p="${n}">${n}</button>`).join('');
  $$('#ebPages .page-num').forEach(b=>b.addEventListener('click', ()=>{ st.page=+b.dataset.p; drawExpenseBudget(); }));
  $('#ebPrev').disabled = st.page<=1;
  $('#ebNext').disabled = st.page>=totalPages;
  const find = id => S.data.budgets.find(b=>b.id===+id);
  $$('.eb-view').forEach(b=>b.addEventListener('click', ()=>openExpenseBudgetDetail(find(b.dataset.id))));
  $$('.eb-edit').forEach(b=>b.addEventListener('click', ()=>openExpenseBudgetForm(find(b.dataset.id))));
  $$('.eb-del').forEach(b=>b.addEventListener('click', async ()=>{
    const x = find(b.dataset.id);
    if(!confirm(`Hapus entry anggaran "${x.name}"?`)) return;
    try{
      await apiBudgetDelete(x.id);
      S.data.budgets = S.data.budgets.filter(y=>y.id!==x.id);
      toast('Entry anggaran dihapus'); drawExpenseBudget();
    }catch(err){ Swal.fire(err.message); }
  }));
}

function openExpenseBudgetDetail(b){
  if(!b) return;
  const dept = actDept(b.code);
  const box = modal(`
    <div class="modal sm" role="dialog" aria-modal="true" aria-label="Detail anggaran pengeluaran">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">Rp</div>
        <div><h2>${esc(b.name)}</h2>
        <div class="mh-sub">Anggaran Pengeluaran · ${esc(fiscalNorm(b.year))} · ${budStatusChip(b.status)}</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="detail-grid">
          ${dItem('Tahun', esc(fiscalNorm(b.year)))}
          ${dItem('Departemen', esc(dept||'—'))}
          ${dItem('Kode Kegiatan', esc(b.code||'—'))}
          ${dItem('Anggaran '+esc(prevYearLabel(b.year)), fmtRp(b.budget_prev))}
          ${dItem('Anggaran '+esc(b.year), `<b style="color:#C56A00">${fmtRp(b.budget_cur)}</b>`)}
          ${dItem('Varian', `${varChip(bVar(b))} &nbsp;${fmtPct1(bVarPct(b))}`)}
          ${dItem('Realisasi', fmtRp(bReal(b)))}
          ${dItem('% Serap', serapChip(bCapai(b)))}
          ${dItem('Catatan', esc(b.notes||'—'), true)}
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn btn-danger" id="delBtn" ${(hasPerm('manage_budget')||hasPerm('delete_budget'))?'':'disabled'}>${IC.trash} Hapus</button>
        <span style="flex:1"></span>
        <button class="btn btn-ghost" id="closeBtn">Tutup</button>
        <button class="btn btn-blue" id="editBtn" ${(hasPerm('manage_budget')||hasPerm('edit_budget'))?'':'disabled'}>${IC.edit} Ubah</button>
      </div>
    </div>`);
  box.el.querySelector('#closeBtn').addEventListener('click', box.close);
  box.el.querySelector('#editBtn')?.addEventListener('click', ()=>{
    if (!hasPerm('manage_budget') && !hasPerm('edit_budget')) return;
    box.close(); openExpenseBudgetForm(b);
  });
  box.el.querySelector('#delBtn')?.addEventListener('click', async ()=>{
    if (!hasPerm('manage_budget') && !hasPerm('delete_budget')) return;
    if(!confirm(`Hapus entry anggaran "${b.name}"?`)) return;
    try{
      await apiBudgetDelete(b.id);
      S.data.budgets = S.data.budgets.filter(y=>y.id!==b.id);
      box.close(); toast('Entry anggaran dihapus'); drawExpenseBudget();
    }catch(err){ Swal.fire(err.message); }
  });
}

function openExpenseBudgetForm(item){
  const isNew = !item;
  if (isNew && !hasPerm('manage_budget') && !hasPerm('create_budget')) {
    Swal.fire('Anda tidak memiliki izin untuk menambah anggaran pengeluaran.');
    return;
  }
  if (!isNew && !hasPerm('manage_budget') && !hasPerm('edit_budget')) {
    Swal.fire('Anda tidak memiliki izin untuk mengubah anggaran pengeluaran.');
    return;
  }
  const st = S.expBud || {year:fiscalYearOf(today8())};
  const v = item || {type:'Pengeluaran', year:st.year, code:'', name:'', budget_prev:0, budget_cur:0,
    realization:0, notes:'', status:'Draft'};
  const allActs = (S.data.activities||[]).filter(a=>a.type==='Pengeluaran');
  const depts = (S.data.departments||[]);
  const initDept = (item && item.department) || actDept(v.code) || '';

  // Helper: rebuild datalist options filtered by department
  const buildActOptions = (dept) => {
    const filtered = dept ? allActs.filter(a => a.department === dept) : allActs;
    return filtered.map(a=>`<option value="${esc(a.name)} (${esc(a.code)})"></option>`).join('');
  };

  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="${isNew?'Tambah':'Ubah'} anggaran pengeluaran">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">Rp</div>
        <div><h2>${isNew?'Tambah Anggaran Pengeluaran':'Ubah Anggaran Pengeluaran'}</h2>
        <div class="mh-sub">Entry anggaran pengeluaran per kegiatan &amp; departemen</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="form-grid">
          ${fInput('year','Tahun *', v.year)}
          ${fSelect('status','Status *', v.status||'Approved', BUD_STATUSES)}
          <div class="f-item">
            <label class="set-lbl">Bidang / Departemen</label>
            <select id="fdepartment">
              <option value="">— Pilih Bidang/Departemen —</option>
              ${depts.map(d=>`<option ${initDept===d.name?'selected':''}>${esc(d.name)}</option>`).join('')}
            </select>
            <div class="f-hint">Pilih bidang terlebih dahulu untuk memfilter daftar kegiatan.</div>
          </div>
          <div class="f-item wide"><label for="f_name">Kegiatan *</label>
            <input id="f_name" name="name" value="${esc(v.name||'')}" list="ebActList" placeholder="Cari kegiatan pengeluaran…" autocomplete="off">
            <datalist id="ebActList">${buildActOptions(initDept)}</datalist>
            <div class="f-hint">Diambil dari menu Kegiatan bertipe Pengeluaran — pilih dari saran agar Kode Kegiatan &amp; Departemen terisi otomatis.</div>
          </div>
          ${fInput('code','Kode Kegiatan *', v.code)}
          ${fInput('budget_prev','Anggaran '+prevYearLabel(v.year)+' (Rp)', Math.round(+v.budget_prev||0), 'number')}
          ${fInput('budget_cur','Anggaran '+v.year+' (Rp)', Math.round(+v.budget_cur||0), 'number')}
          <div class="f-item">
            <label class="set-lbl">Realisasi (Rp)</label>
            <input value="${fmtRp(item?bReal(item):0)}" disabled>
            <span class="muted" style="font-size:11px">Dihitung otomatis dari jurnal terposting — tidak dapat diketik.</span>
          </div>
          ${fInput('notes','Catatan', v.notes||'', 'text', true)}
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" id="cancelBtn">Batal</button>
        <button class="btn btn-gold" id="saveBtn">${isNew?'Simpan':'Simpan Perubahan'}</button>
      </div>
    </div>`);
  const f = n => box.el.querySelector(`[name="${n}"]`);
  const deptSel = document.getElementById('fdepartment');
  const actList = document.getElementById('ebActList');


  // When Bidang changes, filter the Kegiatan datalist and clear kegiatan if it doesn't match
  deptSel.addEventListener('change', ()=>{
    const dept = deptSel.value;
    actList.innerHTML = buildActOptions(dept);
    // Clear kegiatan & code if current selection doesn't match new department
    const currentCode = f('code').value.trim();
    if(currentCode){
      const currentAct = allActs.find(a=>a.code===currentCode);
      if(currentAct && dept && currentAct.department !== dept){
        f('name').value = ''; f('code').value = '';
      }
    }
  });

  f('name').addEventListener('change', ()=>{
    const mt = f('name').value.match(/\(([\d.]+)\)\s*$/);
    if(mt){
      const a = allActs.find(x=>x.code===mt[1]);
      if(a){ f('name').value = a.name; f('code').value = a.code;
        // Also sync the Bidang dropdown to match the activity's department
        if(a.department && deptSel.value !== a.department){ deptSel.value = a.department; actList.innerHTML = buildActOptions(a.department); }
      }
    }
  });

  box.el.querySelector('#cancelBtn').addEventListener('click', box.close);
  box.el.querySelector('#saveBtn').addEventListener('click', async e=>{
    const name = f('name').value.trim(), code = f('code').value.trim();
    if(!name || !code){ Swal.fire('Kegiatan dan Kode Kegiatan wajib diisi.'); return; }
    const rec = { type:'Pengeluaran', year:f('year').value.trim()||fiscalYearOf(today8()), code, name,
      budget_prev:+f('budget_prev').value||0, budget_cur:+f('budget_cur').value||0,
      realization:0, department:deptSel.value||null,
      coa:item?item.coa:null,
      notes:f('notes').value.trim()||null, status:f('status').value };
    applyApprovalTrail(rec, item, isNew);
    e.target.disabled = true;
    try{
      if(isNew){
        const r = await apiBudgetAdd(rec);
        rec.id = r.id || (Math.max(0, ...(S.data.budgets||[]).map(x=>x.id||0)) + 1);
        (S.data.budgets ||= []).push(rec);
      } else { rec.id = item.id; await apiBudgetSave(rec); Object.assign(item, rec); }
      toast(isNew ? 'Anggaran pengeluaran tersimpan' : 'Perubahan tersimpan');
      box.close(); drawExpenseBudget();
    }catch(err){ e.target.disabled=false; Swal.fire(err.message); }
  });
}

/* ---------- Export Anggaran Pengeluaran ---------- */
function exportExpenseBudgetExcel(){
  if(!libsReady('xlsx')) return;
  const st = S.expBud, rows = expenseBudgetRows();
  const data = rows.map((b,i)=>({
    'No':i+1, 'Departemen':actDept(b.code)||'-', 'Kode Kegiatan':b.code||'-', 'Kegiatan':b.name,
    ['Anggaran '+prevYearLabel(st.year)]:Math.round(+b.budget_prev||0),
    ['Anggaran '+st.year]:Math.round(+b.budget_cur||0),
    'Varian (Rp)':Math.round(bVar(b)), 'Varian %':+(bVarPct(b).toFixed(1)),
    'Realisasi':Math.round(bReal(b)), '% Serap':+(bCapai(b).toFixed(1)),
    'Catatan':b.notes||'-', 'Status':b.status||'Approved'
  }));
  const tp=rows.reduce((s,b)=>s+(+b.budget_prev||0),0), tc=rows.reduce((s,b)=>s+(+b.budget_cur||0),0),
        tr_=rows.reduce((s,b)=>s+bReal(b),0);
  data.push({'No':'', 'Departemen':'', 'Kode Kegiatan':'', 'Kegiatan':'TOTAL',
    ['Anggaran '+prevYearLabel(st.year)]:Math.round(tp), ['Anggaran '+st.year]:Math.round(tc),
    'Varian (Rp)':Math.round(tc-tp), 'Varian %':+((tp?(tc-tp)/tp*100:0).toFixed(1)),
    'Realisasi':Math.round(tr_), '% Serap':+((tc?tr_/tc*100:0).toFixed(1)), 'Catatan':'', 'Status':''});
  const filt = [st.dept&&`Departemen: ${st.dept}`, st.status&&`Status: ${st.status}`,
    st.q.trim()&&`Kata kunci: "${st.q.trim()}"`].filter(Boolean).join('  ·  ');
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), 'Anggaran Pengeluaran');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Info':'Tahun','Nilai':st.year},
    {'Info':'Filter Aktif','Nilai':filt||'Tidak ada'},
    {'Info':'Jumlah Entry','Nilai':rows.length},
    {'Info':'Total Anggaran Pengeluaran','Nilai':Math.round(tc)},
    {'Info':'Realisasi Pengeluaran','Nilai':Math.round(tr_)},
    {'Info':'Sisa Anggaran','Nilai':Math.round(tc-tr_)},
    {'Info':'Tanggal Export','Nilai':TODAY.toLocaleDateString('id-ID')}
  ]), 'Info Export');
  XLSX.writeFile(wb, `ecclivion-anggaran-pengeluaran-${today8()}.xlsx`);
  toast(`Excel anggaran pengeluaran (${rows.length} entry) berhasil diunduh`);
}

function exportExpenseBudgetPdf(){
  if(!libsReady('pdf')) return;
  const st = S.expBud, rows = expenseBudgetRows();
  const tp=rows.reduce((s,b)=>s+(+b.budget_prev||0),0), tc=rows.reduce((s,b)=>s+(+b.budget_cur||0),0),
        tr_=rows.reduce((s,b)=>s+bReal(b),0), tv=tc-tp;
  const filt = [st.dept&&`Departemen: ${st.dept}`, st.status&&`Status: ${st.status}`,
    st.q.trim()&&`Kata kunci: "${st.q.trim()}"`].filter(Boolean).join('  ·  ');
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  let y = pdfHeader(doc, `Anggaran Pengeluaran — ${st.year}`,
    `${rows.length} entry · Sisa anggaran ${fmtRp(tc-tr_)} · ${TODAY.toLocaleDateString('id-ID')}`);
  if(filt){
    doc.setFont('helvetica','italic'); doc.setFontSize(8.5); doc.setTextColor(122,82,0);
    doc.text(`Filter aktif — ${filt}`, 28, y); y += 14;
  }
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['#','Departemen','Kegiatan',`Anggaran ${prevYearLabel(st.year)}`,`Anggaran ${st.year}`,'Varian (Rp)','Varian %','Realisasi','% Serap','Status']],
    body: rows.map((b,i)=>[i+1, actDept(b.code)||'—', `${b.name}${b.code?'\n'+b.code:''}`,
      fmtRp(b.budget_prev), fmtRp(b.budget_cur),
      `${bVar(b)>=0?'+':'-'}${fmtRp(Math.abs(bVar(b)))}`, fmtPct1(bVarPct(b)),
      fmtRp(bReal(b)), `${Math.round(bCapai(b))}%`, b.status||'Approved']),
    columnStyles:{0:{cellWidth:22, halign:'center'}, 1:{cellWidth:104}, 2:{cellWidth:150},
      3:{halign:'right'},4:{halign:'right'},5:{halign:'right'},6:{halign:'right'},7:{halign:'right'},
      8:{halign:'right', cellWidth:38}, 9:{cellWidth:48}},
    foot: [['','TOTAL','',fmtRp(tp),fmtRp(tc),`${tv>=0?'+':'-'}${fmtRp(Math.abs(tv))}`,
      fmtPct1(tp?tv/tp*100:0), fmtRp(tr_), `${(tc?tr_/tc*100:0).toLocaleString('id-ID',{maximumFractionDigits:1})}%`,'']],
    footStyles:{fillColor:[222,232,244], textColor:NAVY, fontStyle:'bold', fontSize:8, halign:'right'},
    didParseCell: d => {
      if(d.section!=='body') return;
      const b = rows[d.row.index];
      if(d.column.index===5 || d.column.index===6){
        d.cell.styles.textColor = bVar(b)>=0 ? [21,140,90] : [200,52,52];
        d.cell.styles.fontStyle = 'bold';
      }
      if(d.column.index===9){
        const s = b.status||'Approved';
        d.cell.styles.textColor = s==='Approved' ? [21,140,90] : s==='Draft' ? [104,117,138] : [200,52,52];
        d.cell.styles.fontStyle = 'bold';
      }
    }
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-anggaran-pengeluaran-${today8()}.pdf`);
  toast(`PDF anggaran pengeluaran (${rows.length} entry) berhasil diunduh`);
}

/* Jejak approval: entry baru tercatat pengajunya; perubahan status tercatat penyetujunya */
function applyApprovalTrail(rec, item, isNew){
  if(isNew){
    rec.submitted_by = CURRENT_USER;
    rec.approved_by = null; rec.approval_date = null;
    if(rec.status==='Approved' || rec.status==='Ditolak'){   // disetujui langsung saat entry
      rec.approved_by = CURRENT_USER;
      rec.approval_date = isoToday();
    }
    return;
  }
  rec.submitted_by = item.submitted_by || null;
  const was = item.status||'Approved';
  if(rec.status===was){ rec.approved_by = item.approved_by||null; rec.approval_date = item.approval_date||null; }
  else if(rec.status==='Draft'){ rec.approved_by = null; rec.approval_date = null; }   // diajukan ulang
  else { rec.approved_by = CURRENT_USER; rec.approval_date = isoToday(); }
}

/* ============================================================
   APPROVAL ANGGARAN (workflow persetujuan)
   ============================================================ */
const CURRENT_USER = 'Admin Gereja (Sekretariat)';
const budTypeChip = t => t==='Penerimaan'
  ? `<span class="chip up">Penerimaan</span>`
  : `<span class="chip down">Pengeluaran</span>`;

function renderBudgetApproval(){
  S.appBud = S.appBud || {year: defaultBudgetYear(), type:'', dept:'', status:'', q:'', per:10, page:1};
  const st = S.appBud;
  const depts = [...new Set((S.data.budgets||[])
    .filter(b=>b.year===st.year)
    .map(b=>actDept(b.code)).filter(Boolean))].sort();
  $('#content').innerHTML = `
    <div class="bud-pills">
      <span class="bar-spacer"></span>
      <button class="btn btn-ghost btn-sm" id="abPdf" title="Unduh daftar approval anggaran sebagai PDF (sesuai filter aktif)">${IC.download} PDF</button>
      <button class="btn btn-ghost btn-sm" id="abXls" title="Unduh daftar approval anggaran sebagai Excel (sesuai filter aktif)">${IC.download} Excel</button>
    </div>
    <div class="card" style="padding:14px 18px; margin-bottom:14px; display:flex; gap:14px; flex-wrap:wrap; align-items:flex-end">
      <div class="f-item" style="min-width:150px"><label for="abYear">Tahun</label>
        <select id="abYear">${budgetYears().map(y=>`<option ${st.year===y?'selected':''}>${y}</option>`).join('')}</select>
      </div>
      <div class="f-item" style="min-width:150px"><label for="abType">Tipe</label>
        <select id="abType"><option value="">Semua</option>
          ${['Penerimaan','Pengeluaran'].map(t=>`<option ${st.type===t?'selected':''}>${t}</option>`).join('')}</select>
      </div>
      <div class="f-item" style="min-width:240px"><label for="abDept">Departemen</label>
        <select id="abDept"><option value="">Semua</option>
          ${depts.map(dp=>`<option ${st.dept===dp?'selected':''}>${esc(dp)}</option>`).join('')}</select>
      </div>
      <div class="f-item" style="min-width:150px"><label for="abStatus">Status</label>
        <select id="abStatus"><option value="">Semua</option>
          ${BUD_STATUSES.map(s=>`<option ${st.status===s?'selected':''}>${s}</option>`).join('')}</select>
      </div>
      <button class="btn btn-ghost btn-sm" id="abReset" style="margin-bottom:2px">Reset Filter</button>
    </div>
    <div class="card table-card">
      <div class="table-tools" style="padding:16px 18px 10px; display:flex; align-items:center; gap:12px; flex-wrap:wrap">
        <label style="font-size:12px; color:var(--muted)">Tampilkan
          <select class="mini" id="abPer">${[10,25,50,100].map(n=>`<option ${st.per===n?'selected':''}>${n}</option>`).join('')}</select> entri
        </label>
        <span class="bar-spacer"></span>
        <div class="search-wrap" style="max-width:260px">${IC.search}
          <input class="search-input" id="abQ" type="search" placeholder="kata kunci pencarian" value="${esc(st.q)}" aria-label="Cari approval anggaran">
        </div>
      </div>
      <div class="table-wrap">
        <table class="data bud-table">
          <thead><tr>
            <th style="width:40px">#</th><th>Tipe</th><th>Departemen</th><th>Nama Kegiatan</th>
            <th style="text-align:right">Total Anggaran</th><th>Diajukan Oleh</th><th>Disetujui Oleh</th>
            <th style="white-space:nowrap">Tgl Approval</th><th style="text-align:center">Status</th>
            <th style="width:120px; text-align:center">Aksi</th>
          </tr></thead>
          <tbody id="abBody"></tbody>
        </table>
      </div>
      <div class="table-foot" style="display:flex; align-items:center; gap:10px; flex-wrap:wrap">
        <span id="abInfo"></span><span class="bar-spacer"></span>
        <button class="btn btn-ghost btn-sm" id="abPrev">Sebelumnya</button>
        <div class="page-btns" id="abPages"></div>
        <button class="btn btn-ghost btn-sm" id="abNext">Selanjutnya</button>
      </div>
    </div>`;
  $('#abYear').addEventListener('change', e=>{ st.year=e.target.value; st.page=1; renderBudgetApproval(); });
  $('#abType').addEventListener('change', e=>{ st.type=e.target.value; st.page=1; drawBudgetApproval(); });
  $('#abDept').addEventListener('change', e=>{ st.dept=e.target.value; st.page=1; drawBudgetApproval(); });
  $('#abStatus').addEventListener('change', e=>{ st.status=e.target.value; st.page=1; drawBudgetApproval(); });
  $('#abReset').addEventListener('click', ()=>{ Object.assign(st, {type:'', dept:'', status:'', q:'', page:1}); renderBudgetApproval(); });
  $('#abQ').addEventListener('input', e=>{ st.q=e.target.value; st.page=1; drawBudgetApproval(); });
  $('#abPer').addEventListener('change', e=>{ st.per=+e.target.value; st.page=1; drawBudgetApproval(); });
  $('#abPrev').addEventListener('click', ()=>{ if(st.page>1){ st.page--; drawBudgetApproval(); } });
  $('#abNext').addEventListener('click', ()=>{ st.page++; drawBudgetApproval(); });
  $('#abPdf').addEventListener('click', exportBudgetApprovalPdf);
  $('#abXls').addEventListener('click', exportBudgetApprovalExcel);
  drawBudgetApproval();
}

function budgetApprovalRows(){
  const st = S.appBud, q = st.q.trim().toLowerCase();
  return (S.data.budgets||[]).filter(b=>{
    if(b.year!==st.year) return false;
    if(st.type && b.type!==st.type) return false;
    const dept = actDept(b.code);
    if(st.dept && dept!==st.dept) return false;
    if(st.status && (b.status||'Approved')!==st.status) return false;
    if(q && ![b.code, b.name, dept, b.submitted_by, b.approved_by, b.status].some(v=>(v||'').toLowerCase().includes(q))) return false;
    return true;
  }).sort((a,b)=>{
    const rank = s => s==='Draft'?0 : s==='Ditolak'?1 : 2;   // pengajuan menunggu tampil dulu
    return rank(a.status||'Approved') - rank(b.status||'Approved') || (+b.id)-(+a.id);
  });
}

function drawBudgetApproval(){
  const st = S.appBud, rows = budgetApprovalRows();
  const totalPages = Math.max(1, Math.ceil(rows.length/st.per));
  st.page = Math.min(st.page, totalPages);
  const slice = rows.slice((st.page-1)*st.per, st.page*st.per);
  $('#abBody').innerHTML = slice.length ? slice.map((b,i)=>{
    const dept = actDept(b.code), pending = (b.status||'Approved')==='Draft';
    return `
    <tr>
      <td class="muted">${(st.page-1)*st.per + i + 1}</td>
      <td>${budTypeChip(b.type)}</td>
      <td class="muted" style="font-size:12px">${esc(dept||'—')}</td>
      <td><div class="nm">${esc(b.code?b.code+' - ':'')}${esc(b.name)}</div></td>
      <td style="text-align:right; white-space:nowrap; font-weight:700">${fmtRp(b.budget_cur)}</td>
      <td class="muted">${esc(b.submitted_by||'—')}</td>
      <td class="muted">${esc(b.approved_by||'—')}</td>
      <td style="white-space:nowrap">${b.approval_date?fmtD(b.approval_date):'—'}</td>
      <td style="text-align:center">${budStatusChip(b.status)}</td>
      <td class="row-act" style="text-align:center">
        ${pending?`
        <button class="icon-btn ab-ok" data-id="${b.id}" title="Setujui" aria-label="Setujui" style="color:#0E8A60" ${(hasPerm('manage_budget')||hasPerm('approve_budget'))?'':'disabled'}>✓</button>
        <button class="icon-btn danger ab-no" data-id="${b.id}" title="Tolak" aria-label="Tolak" ${(hasPerm('manage_budget')||hasPerm('approve_budget'))?'':'disabled'}>✕</button>`:''}
        <button class="icon-btn ab-view" data-id="${b.id}" title="Lihat" aria-label="Lihat detail">${IC.eye}</button>
      </td>
    </tr>`;}).join('') : `<tr><td colspan="10" style="text-align:center;padding:34px;color:var(--muted)">Tidak ada pengajuan anggaran yang cocok.</td></tr>`;
  $('#abInfo').textContent = rows.length
    ? `Menampilkan ${(st.page-1)*st.per+1} sampai ${Math.min(st.page*st.per, rows.length)} dari ${rows.length} entri`
    : 'Tidak ada entri';
  const nums = [];
  for(let n=1; n<=totalPages; n++){
    if(n===1 || n===totalPages || Math.abs(n-st.page)<=2) nums.push(n);
    else if(nums[nums.length-1]!=='…') nums.push('…');
  }
  $('#abPages').innerHTML = nums.map(n=>n==='…'
    ? `<span class="page-ellipsis">…</span>`
    : `<button class="page-num ${n===st.page?'on':''}" data-p="${n}">${n}</button>`).join('');
  $$('#abPages .page-num').forEach(b=>b.addEventListener('click', ()=>{ st.page=+b.dataset.p; drawBudgetApproval(); }));
  $('#abPrev').disabled = st.page<=1;
  $('#abNext').disabled = st.page>=totalPages;
  const find = id => S.data.budgets.find(b=>b.id===+id);
  $$('.ab-view').forEach(b=>b.addEventListener('click', ()=>openBudgetApprovalDetail(find(b.dataset.id))));
  $$('.ab-ok').forEach(b=>b.addEventListener('click', (e)=>{ if(e.currentTarget.disabled || (!hasPerm('manage_budget') && !hasPerm('approve_budget'))) return; approveBudget(find(b.dataset.id), true); }));
  $$('.ab-no').forEach(b=>b.addEventListener('click', (e)=>{ if(e.currentTarget.disabled || (!hasPerm('manage_budget') && !hasPerm('approve_budget'))) return; approveBudget(find(b.dataset.id), false); }));
}

async function approveBudget(b, ok){
  if(!b) return;
  if (!hasPerm('manage_budget') && !hasPerm('approve_budget')) {
    Swal.fire('Anda tidak memiliki izin untuk menyetujui atau menolak anggaran.');
    return;
  }
  /* Penolakan cukup dikonfirmasi; persetujuan wajib mencatat tanggal & penyetuju */
  if(!ok){
    const alasan = prompt(`Alasan penolakan anggaran "${b.name}" (opsional):`, '');
    if(alasan===null) return;
    const prevT = {status:b.status, approved_by:b.approved_by, approval_date:b.approval_date};
    b.status = 'Ditolak'; b.approved_by = CURRENT_USER; b.approval_date = isoToday();
    b.reject_reason = alasan || null;
    try{ await apiBudgetSave(b); toast('Anggaran ditolak');
      if($('#abBody')) drawBudgetApproval();
      document.querySelector('.modal-overlay')?.remove();
    }catch(err){ Object.assign(b, prevT); Swal.fire(err.message); }
    return;
  }
  const box = modal(`
    <div class="modal sm" role="dialog" aria-modal="true" aria-label="Setujui anggaran" style="max-width:560px">
      <div class="modal-head"><div class="avatar-l" style="font-size:11px">Rp</div>
        <div><h2>Setujui Pengajuan Anggaran</h2>
        <div class="mh-sub">${esc(b.name)} · ${fmtRp(b.budget_cur)}</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button></div>
      <div class="modal-body">
        <div class="detail-grid">
          ${dItem('Kode Kegiatan', esc(b.code||'—'))}
          ${dItem('Tahun Buku', esc(fiscalNorm(b.year)))}
          ${dItem('Diajukan Oleh', esc(b.submitted_by||'—'))}
          ${dItem('Nominal', `<b>${fmtRp(b.budget_cur)}</b>`)}
        </div>
        ${approvalBlock('bgApv', { date:b.approval_date, by:b.approved_by,
          userId:b.approved_by_id, konteks:'persetujuan anggaran' })}
      </div>
      <div class="modal-foot"><span style="flex:1"></span>
        <button class="btn btn-ghost" id="bgCancel">Batal</button>
        <button class="btn btn-blue" id="bgOk" style="background:#22C55E;border-color:#22C55E">Ya, Disetujui</button>
      </div>
    </div>`);
  box.el.querySelector('#bgCancel').addEventListener('click', box.close);
  box.el.querySelector('#bgOk').addEventListener('click', async ev=>{
    const apv = readApproval(box.el, 'bgApv', { konteks:'persetujuan anggaran' });
    if(!apv) return;
    ev.target.disabled = true;
    const prev = {status:b.status, approved_by:b.approved_by, approval_date:b.approval_date,
      approved_by_id:b.approved_by_id};
    b.status = 'Approved'; b.approved_by = apv.name; b.approval_date = apv.date;
    b.approved_by_id = apv.user.id;
    try{
      await apiBudgetSave(b);
      toast(`Anggaran disetujui oleh ${apv.name} per ${fmtD(apv.date)}`);
      box.close();
      if($('#abBody')) drawBudgetApproval();
      document.querySelector('.modal-overlay')?.remove();
    }catch(err){ Object.assign(b, prev); ev.target.disabled=false; Swal.fire(err.message); }
  });
}

function openBudgetApprovalDetail(b){
  if(!b) return;
  const dept = actDept(b.code), pending = (b.status||'Approved')==='Draft';
  const box = modal(`
    <div class="modal sm" role="dialog" aria-modal="true" aria-label="Detail approval anggaran">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">Rp</div>
        <div><h2>${esc(b.name)}</h2>
        <div class="mh-sub">${budTypeChip(b.type)} · ${esc(fiscalNorm(b.year))} · ${budStatusChip(b.status)}</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="detail-sect" style="margin-top:0">Pengajuan Anggaran</div>
        <div class="detail-grid">
          ${dItem('Tahun', esc(fiscalNorm(b.year)))}
          ${dItem('Departemen', esc(dept||'—'))}
          ${dItem('Kode Kegiatan', esc(b.code||'—'))}
          ${dItem('Total Anggaran', `<b>${fmtRp(b.budget_cur)}</b>`)}
          ${dItem('Anggaran '+esc(prevYearLabel(b.year)), fmtRp(b.budget_prev))}
          ${dItem('Realisasi', fmtRp(bReal(b)))}
          ${dItem('Catatan', esc(b.notes||'—'), true)}
        </div>
        <div class="detail-sect">Jejak Persetujuan</div>
        <div class="detail-grid">
          ${dItem('Diajukan Oleh', esc(b.submitted_by||'—'))}
          ${dItem('Status', budStatusChip(b.status))}
          ${dItem('Disetujui / Ditolak Oleh', esc(b.approved_by||'—'))}
          ${dItem('Tgl Approval', b.approval_date?fmtD(b.approval_date):'—')}
        </div>
      </div>
      <div class="modal-foot">
        ${pending?`
        <button class="btn btn-danger" id="rejBtn">✕ Tolak</button>
        <span style="flex:1"></span>
        <button class="btn btn-ghost" id="closeBtn">Tutup</button>
        <button class="btn btn-gold" id="okBtn">✓ Setujui</button>`
        :`<span style="flex:1"></span>
        <button class="btn btn-ghost" id="closeBtn">Tutup</button>`}
      </div>
    </div>`);
  box.el.querySelector('#closeBtn').addEventListener('click', box.close);
  if(pending){
    box.el.querySelector('#okBtn').addEventListener('click', ()=>{ box.close(); approveBudget(b, true); });
    box.el.querySelector('#rejBtn').addEventListener('click', ()=>{ box.close(); approveBudget(b, false); });
  }
}

/* ---------- Export Approval Anggaran ---------- */
function budgetApprovalFilterText(){
  const st = S.appBud;
  return [st.type&&`Tipe: ${st.type}`, st.dept&&`Departemen: ${st.dept}`,
    st.status&&`Status: ${st.status}`, st.q.trim()&&`Kata kunci: "${st.q.trim()}"`].filter(Boolean).join('  ·  ');
}

function exportBudgetApprovalExcel(){
  if(!libsReady('xlsx')) return;
  const st = S.appBud, rows = budgetApprovalRows();
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.map((b,i)=>({
    '#':i+1, 'Tipe':b.type, 'Departemen':actDept(b.code)||'-',
    'Nama Kegiatan':`${b.code?b.code+' - ':''}${b.name}`,
    'Total Anggaran':Math.round(+b.budget_cur||0),
    'Diajukan oleh':b.submitted_by||'-', 'Disetujui oleh':b.approved_by||'-',
    'Tgl Approval':b.approval_date||'-', 'Status':b.status||'Approved'
  }))), 'Approval Anggaran');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Info':'Tahun','Nilai':st.year},
    {'Info':'Filter Aktif','Nilai':budgetApprovalFilterText()||'Tidak ada'},
    {'Info':'Jumlah Entry','Nilai':rows.length},
    {'Info':'Menunggu Persetujuan (Draft)','Nilai':rows.filter(b=>(b.status||'Approved')==='Draft').length},
    {'Info':'Approved','Nilai':rows.filter(b=>(b.status||'Approved')==='Approved').length},
    {'Info':'Ditolak','Nilai':rows.filter(b=>b.status==='Ditolak').length},
    {'Info':'Tanggal Export','Nilai':TODAY.toLocaleDateString('id-ID')}
  ]), 'Info Export');
  XLSX.writeFile(wb, `ecclivion-approval-anggaran-${today8()}.xlsx`);
  toast(`Excel approval anggaran (${rows.length} entry) berhasil diunduh`);
}

function exportBudgetApprovalPdf(){
  if(!libsReady('pdf')) return;
  const st = S.appBud, rows = budgetApprovalRows(), filt = budgetApprovalFilterText();
  const nDraft = rows.filter(b=>(b.status||'Approved')==='Draft').length;
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  let y = pdfHeader(doc, `Approval Anggaran — ${st.year}`,
    `${rows.length} entry · ${nDraft} menunggu persetujuan · ${TODAY.toLocaleDateString('id-ID')}`);
  if(filt){
    doc.setFont('helvetica','italic'); doc.setFontSize(8.5); doc.setTextColor(122,82,0);
    doc.text(`Filter aktif — ${filt}`, 28, y); y += 14;
  }
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['#','Tipe','Departemen','Nama Kegiatan','Total Anggaran','Diajukan Oleh','Disetujui Oleh','Tgl Approval','Status']],
    body: rows.map((b,i)=>[i+1, b.type, actDept(b.code)||'—',
      `${b.code?b.code+' - ':''}${b.name}`, fmtRp(b.budget_cur),
      b.submitted_by||'—', b.approved_by||'—',
      b.approval_date?fmtD(b.approval_date):'—', b.status||'Approved']),
    columnStyles:{0:{cellWidth:22, halign:'center'}, 1:{cellWidth:58}, 2:{cellWidth:100},
      3:{cellWidth:200}, 4:{halign:'right', cellWidth:78}, 7:{cellWidth:56}, 8:{cellWidth:48}},
    didParseCell: d => {
      if(d.section!=='body') return;
      const b = rows[d.row.index];
      if(d.column.index===1){
        d.cell.styles.textColor = b.type==='Penerimaan' ? [21,140,90] : [200,52,52];
        d.cell.styles.fontStyle = 'bold';
      }
      if(d.column.index===8){
        const s = b.status||'Approved';
        d.cell.styles.textColor = s==='Approved' ? [21,140,90] : s==='Draft' ? [104,117,138] : [200,52,52];
        d.cell.styles.fontStyle = 'bold';
      }
    }
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-approval-anggaran-${today8()}.pdf`);
  toast(`PDF approval anggaran (${rows.length} entry) berhasil diunduh`);
}
