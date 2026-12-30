/* Ecclivion — 14-sentral-laporan.js
   Sentral Laporan
   Bagian dari app.js yang dipecah per modul. Urutan pemuatan
   ditentukan di index.html dan tidak boleh diubah. */
"use strict";
/* ============================================================
   SENTRAL LAPORAN — Unified Reports Console
   Empat laporan ISAK 35, memakai mesin perhitungan yang sama
   dengan menu Laporan Keuangan (lewat FR_OVERRIDE periode).
   ============================================================ */
const SR_KINDS = {
  'lap-posisi'      : {title:'Laporan Posisi Keuangan',          draw:srDrawPosisi},
  'lap-komprehensif': {title:'Laporan Penghasilan Komprehensif', draw:srDrawKomprehensif},
  'lap-asetneto'    : {title:'Laporan Perubahan Aset Neto',      draw:srDrawAsetNeto},
  'lap-aruskas'     : {title:'Laporan Arus Kas',                 draw:srDrawArusKas},
  'lap-jurnal'      : {title:'Transaksi (Jurnal)', draw:srDrawJurnal, head:()=>`<thead><tr>
      <th>Voucher</th><th>Tanggal</th><th>Kode Akun</th><th>Keterangan</th>
      <th class="num">Debet</th><th class="num">Kredit</th><th style="text-align:center">Tipe</th>
      <th>Terima Dari / Dibayar Kepada</th><th>Sumber Dana</th><th>ID Kegiatan</th></tr></thead>`},
  'lap-bukubesar'   : {title:'Buku Besar', draw:srDrawBukuBesar, custom:true, rows:srBukuBesarExport},
  'lap-kasbank'     : {title:'Buku Kas/Bank', draw:srDrawKasBank, custom:true, rows:srKasBankExport},
  'lap-anggaran'    : {title:'Laporan Anggaran dan Realisasi', draw:srDrawAnggaran, rows:srAnggaranExport,
    head:()=>`<thead><tr><th>Nama Kegiatan / Anggaran</th>${srState().detail?'<th>Bidang / Departemen</th>':''}
      <th class="num" style="width:150px">Pagu Anggaran</th>
      <th class="num" style="width:130px">Realisasi</th>
      <th style="width:150px">Persentase</th></tr></thead>`},
  'lap-aset'        : {title:'Daftar Aset Tetap', draw:srDrawAset, rows:srAsetExport,
    head:()=>`<thead><tr><th>Kode</th><th>Nama Aset</th><th>Lokasi</th><th>Tanggal Perolehan</th>
      <th class="num">Harga Perolehan</th><th class="num">Akumulasi Penyusutan</th>
      <th class="num">Nilai Buku</th><th style="text-align:center">Status</th>
      <th style="text-align:center; width:84px">Aksi</th></tr></thead>`},
  'lap-neraca-percobaan': {title:'Neraca Percobaan', draw:srDrawNeracaPercobaan, head:()=>`<thead>
      <tr><th rowspan="2">Kode</th><th rowspan="2">Nama Akun</th><th rowspan="2">Kategori</th>
        <th class="num" colspan="2">Saldo Awal</th><th class="num" colspan="2">Mutasi</th>
        <th class="num" colspan="2">Saldo Akhir</th></tr>
      <tr><th class="num">Debet</th><th class="num">Kredit</th><th class="num">Debet</th><th class="num">Kredit</th>
        <th class="num">Debet</th><th class="num">Kredit</th></tr></thead>`},
};
const SR_SCALE = {Normal:[1,''], Ribuan:[1000,' (dalam ribuan Rp)'], Jutaan:[1000000,' (dalam jutaan Rp)']};
const srState = () => (S.sr ||= {kind:'lap-posisi', mode:'Bulanan', month:String(TODAY.getMonth()+1),
  year:fiscalYearOf(today8()), from:'', to:'', scale:'Normal', glAcct:'',
  angFilter:'Semua', angDept:'', asetStatus:'Semua', asetCat:'', kbAcct:'',
  detail:false, komparasi:false, hideZero:false, shown:true});

/* Periode konsol → {from,to,label} */
function srPeriod(){
  const st = srState();
  if(st.mode==='Tahunan'){
    const r = fiscalRange(st.year);          // label mengikuti setting periode pembukuan
    return {from:r.from, to:r.to, label:`Periode ${fmtD(r.from)} s.d ${fmtD(r.to)}`};
  }
  if(st.mode==='Tanggal'){
    const r = fiscalRange(st.year);
    const from = st.from || r.from, to = st.to || r.to;
    return {from, to, label:`Periode ${fmtD(from)} s.d ${fmtD(to)}`};
  }
  /* Bulanan: tahun kalender pemilik bulan mengikuti periode pembukuan
     (mis. periode April–Maret, bulan Februari berada di tahun kalender berikutnya). */
  const m = +st.month, y = fiscalMonthYear(st.year, m), last = new Date(y, m, 0).getDate();
  const from = `${y}-${String(m).padStart(2,'0')}-01`, to = `${y}-${String(m).padStart(2,'0')}-${String(last).padStart(2,'0')}`;
  return {from, to, label:`Periode ${fmtD(from)} s.d ${fmtD(to)}`};
}
/* Periode pembanding (komparasi) — periode sebelumnya yang setara */
function srPrevPeriod(){
  const st = srState(), p = srPeriod();
  /* Pembanding = periode setara pada TAHUN BUKU SEBELUMNYA */
  const prevLabel = fiscalLabel(fiscalStartYear(st.year) - 1);
  if(st.mode==='Tahunan') return fiscalRange(prevLabel);
  if(st.mode==='Bulanan'){
    const m = +st.month, y = fiscalMonthYear(prevLabel, m), last = new Date(y, m, 0).getDate();
    return {from:`${y}-${String(m).padStart(2,'0')}-01`, to:`${y}-${String(m).padStart(2,'0')}-${String(last).padStart(2,'0')}`};
  }
  /* mode Tanggal: rentang yang sama, satu tahun sebelumnya */
  {
    const geser = s => { const d = new Date(s+'T00:00:00'); d.setFullYear(d.getFullYear()-1);
      return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
    return {from: geser(p.from), to: geser(p.to)};
  }
}
/* Jalankan sebuah fungsi laporan pada periode tertentu */
function srWith(period, fn){
  const prev = FR_OVERRIDE;
  FR_OVERRIDE = {from:period.from, to:period.to};
  try { return fn(); } finally { FR_OVERRIDE = prev; }
}
const srDiv = () => SR_SCALE[srState().scale][0];
const srSuffix = () => SR_SCALE[srState().scale][1];
const srRp = v => { const d = srDiv();
  const n = Math.round((v||0)/d * (d===1?100:1)) / (d===1?100:1);
  return n.toLocaleString('id-ID', {minimumFractionDigits: d===1?2:0, maximumFractionDigits: d===1?2:0}); };
const srZero = v => Math.abs(v||0) < 0.005;

function renderSentralLaporan(kind){
  const st = srState(); st.kind = kind;
  const K = SR_KINDS[kind];
  $('#content').innerHTML = `
    <div class="sr-head">
      <h2>LAPORAN</h2>
      <div class="muted" style="font-size:12px">Unified Reports Console: Lihat dan unduh laporan posisi keuangan, buku besar, neraca percobaan, jurnal transaksi, serta anggaran kegiatan secara konsolidasi.</div>
    </div>

    <div class="card sr-console">
      <div class="sr-cols">
        <div>
          <div class="sr-legend">Periode Laporan</div>
          <div class="sr-radios">
            ${['Bulanan','Tahunan','Tanggal'].map(m=>`
              <label class="sr-radio"><input type="radio" name="srMode" value="${m}" ${st.mode===m?'checked':''}> ${m}</label>`).join('')}
          </div>
          <div id="srPeriodFields" class="sr-fields"></div>
        </div>
        <div class="sr-div"></div>
        <div>
          <div class="sr-legend">Opsional &amp; Tampilan</div>
          <div class="f-item" style="max-width:340px">
            <label class="set-lbl" style="font-weight:500; color:var(--muted)">Dalam Nominal</label>
            <select id="srScale">${Object.keys(SR_SCALE).map(s=>`<option ${st.scale===s?'selected':''}>${s}</option>`).join('')}</select>
          </div>
          <label class="sr-check"><input type="checkbox" id="srDetail" ${st.detail?'checked':''}> Tampilkan Lebih Detail</label>
          <label class="sr-check"><input type="checkbox" id="srKomp" ${srCmpOn()?'checked':''} ${SR_ALWAYS_CMP.includes(kind)?'disabled title="Laporan keuangan pokok selalu disajikan komparatif"':''}> Komparasi${SR_ALWAYS_CMP.includes(kind)?' <span class="muted" style="font-size:11px">(selalu aktif)</span>':''}</label>
          <label class="sr-check"><input type="checkbox" id="srHide" ${st.hideZero?'checked':''}> Sembunyikan detail bernilai 0 (nol)</label>
        </div>
      </div>
      ${kind==='lap-anggaran' ? `
      <div class="sr-acct" style="display:grid; grid-template-columns:1fr 1fr; gap:18px; max-width:820px">
        <div>
          <label class="set-lbl" style="font-weight:500; color:var(--muted)">Filter Anggaran</label>
          <select id="srAngFilter">
            ${SR_ANG_FILTER.map(f=>`<option ${st.angFilter===f?'selected':''}>${f}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="set-lbl" style="font-weight:500; color:var(--muted)">Filter Bidang / Departemen</label>
          <select id="srAngDept">
            <option value="">Semua Bidang/Departemen</option>
            ${srAngDepts().map(d=>`<option ${st.angDept===d?'selected':''}>${esc(d)}</option>`).join('')}
          </select>
        </div>
      </div>` : ''}

      ${kind==='lap-aset' ? `
      <div class="sr-acct" style="display:grid; grid-template-columns:1fr 1fr; gap:18px; max-width:720px">
        <div>
          <label class="set-lbl" style="font-weight:500; color:var(--muted)">Filter Status</label>
          <select id="srAsetStatus">
            ${SR_ASET_STATUS.map(s=>`<option ${st.asetStatus===s?'selected':''}>${s}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="set-lbl" style="font-weight:500; color:var(--muted)">Filter Kategori</label>
          <select id="srAsetCat">
            <option value="">Semua Kategori</option>
            ${(S.data.asset_categories||[]).map(c=>`<option ${st.asetCat===c.name?'selected':''}>${esc(c.name)}</option>`).join('')}
          </select>
        </div>
      </div>` : ''}

      ${kind==='lap-kasbank' ? `
      <div class="sr-acct">
        <label class="set-lbl" style="font-weight:500; color:var(--muted)">Pilih Akun Kas/Bank</label>
        <select id="srKbAcct">
          <option value="">Semua Akun</option>
          ${cashBankAccounts().map(a=>`<option value="${esc(a.code)}" ${st.kbAcct===a.code?'selected':''}>${esc(a.code)} - ${esc(a.name)}</option>`).join('')}
        </select>
      </div>` : ''}

      ${kind==='lap-bukubesar' ? `
      <div class="sr-acct">
        <label class="set-lbl" style="font-weight:500; color:var(--muted)">Pilih Akun Buku Besar</label>
        <select id="srGlAcct">
          <option value="">Semua Akun</option>
          ${(S.data.accounts||[]).filter(a=>a.classification==='Detail')
            .sort((a,b)=>a.code.localeCompare(b.code))
            .map(a=>`<option value="${esc(a.code)}" ${st.glAcct===a.code?'selected':''}>${esc(a.code)} - ${esc(a.name)}</option>`).join('')}
        </select>
      </div>` : ''}

      <div class="sr-bar">
        <button class="btn btn-ghost btn-sm" id="srCari">${IC.eye} Cari Transaksi</button>
        <button class="btn btn-ghost btn-sm" id="srKurs">${IC.coa} Kurs Penutup</button>
        <button class="btn btn-ghost btn-sm" id="srGrafik">${IC.chart||IC.report} Grafik</button>
        <span style="flex:1"></span>
        <button class="btn btn-blue btn-sm" id="srPreview">${IC.eye} Preview</button>
        <button class="btn btn-sm" id="srXls" style="background:#22A565; color:#fff; margin-left:8px">${IC.download} Export Excel</button>
        <button class="btn btn-sm" id="srPdf" style="background:#22A565; color:#fff; margin-left:8px">${IC.download} Export PDF</button>
      </div>
    </div>

    <div class="card sr-report" id="srReport"></div>`;

  drawSrPeriodFields();
  $$('input[name="srMode"]').forEach(r=>r.addEventListener('change', e=>{
    st.mode = e.target.value; drawSrPeriodFields(); drawSrReport();
  }));
  $('#srScale').addEventListener('change', e=>{ st.scale=e.target.value; drawSrReport(); });
  if($('#srGlAcct')) $('#srGlAcct').addEventListener('change', e=>{ st.glAcct=e.target.value; drawSrReport(); });
  if($('#srKbAcct')) $('#srKbAcct').addEventListener('change', e=>{ st.kbAcct=e.target.value; drawSrReport(); });
  if($('#srAngFilter')) $('#srAngFilter').addEventListener('change', e=>{ st.angFilter=e.target.value; renderSentralLaporan(st.kind); });
  if($('#srAngDept')) $('#srAngDept').addEventListener('change', e=>{ st.angDept=e.target.value; drawSrReport(); });
  if($('#srAsetStatus')) $('#srAsetStatus').addEventListener('change', e=>{ st.asetStatus=e.target.value; drawSrReport(); });
  if($('#srAsetCat')) $('#srAsetCat').addEventListener('change', e=>{ st.asetCat=e.target.value; drawSrReport(); });
  $('#srDetail').addEventListener('change', e=>{ st.detail=e.target.checked; drawSrReport(); });
  $('#srKomp').addEventListener('change', e=>{ st.komparasi=e.target.checked; drawSrReport(); });
  $('#srHide').addEventListener('change', e=>{ st.hideZero=e.target.checked; drawSrReport(); });
  $('#srPreview').addEventListener('click', ()=>{ st.shown=true; drawSrReport(); toast('Preview diperbarui'); });
  $('#srXls').addEventListener('click', exportSrExcel);
  $('#srPdf').addEventListener('click', exportSrPdf);
  $('#srCari').addEventListener('click', ()=>{ location.hash='#/jurnal-umum'; });
  $('#srKurs').addEventListener('click', ()=>Swal.fire('Kurs penutup: Rupiah (IDR) sebagai mata uang penyajian. Belum ada transaksi mata uang asing.'));
  $('#srGrafik').addEventListener('click', ()=>{ location.hash='#/anggaran-dashboard'; });
  drawSrReport();
}
function drawSrPeriodFields(){
  const st = srState();
  const el = $('#srPeriodFields');
  if(st.mode==='Tahunan'){
    el.innerHTML = `<div class="f-item" style="max-width:230px"><label class="set-lbl" style="font-weight:500; color:var(--muted)">Tahun Buku</label>
      <select id="srYear">${fiscalYearList().map(y=>`<option ${fiscalStartYear(st.year)===fiscalStartYear(y)?'selected':''}>${esc(y)}</option>`).join('')}</select></div>`;
    $('#srYear').addEventListener('change', e=>{ st.year=e.target.value; drawSrReport(); });
  } else if(st.mode==='Tanggal'){
    const p = srPeriod();
    el.innerHTML = `<div style="display:flex; gap:12px; flex-wrap:wrap">
      <div class="f-item"><label class="set-lbl" style="font-weight:500; color:var(--muted)">Tanggal Mulai</label>
        <input type="date" id="srFrom" value="${esc(st.from||p.from)}"></div>
      <div class="f-item"><label class="set-lbl" style="font-weight:500; color:var(--muted)">Tanggal Akhir</label>
        <input type="date" id="srTo" value="${esc(st.to||p.to)}"></div></div>`;
    $('#srFrom').addEventListener('change', e=>{ st.from=e.target.value; drawSrReport(); });
    $('#srTo').addEventListener('change', e=>{ st.to=e.target.value; drawSrReport(); });
  } else {
    el.innerHTML = `<div style="display:flex; gap:12px; align-items:end; flex-wrap:wrap">
      <div class="f-item" style="min-width:220px">
        <select id="srMonth">${fiscalMonthOrder().map(m=>`<option value="${m}" ${+st.month===m?'selected':''}>${MONTH_ID[m-1]}</option>`).join('')}</select></div>
      <div class="f-item" style="max-width:200px"><label class="set-lbl" style="font-weight:500; color:var(--muted)">Tahun Buku:</label>
        <select id="srYear">${fiscalYearList().map(y=>`<option ${fiscalStartYear(st.year)===fiscalStartYear(y)?'selected':''}>${esc(y)}</option>`).join('')}</select></div></div>`;
    $('#srMonth').addEventListener('change', e=>{ st.month=e.target.value; drawSrReport(); });
    $('#srYear').addEventListener('change', e=>{ st.year=e.target.value; drawSrReport(); });
  }
}

/* Kop laporan — memakai identitas dari Setting Pengguna */
function srKop(){
  const s = SET(), p = srPeriod(), K = SR_KINDS[srState().kind];
  const logo = s.logo || window.ECCLIVION_LOGO || '';
  return `<div class="sr-kop">
    ${logo?`<img src="${esc(logo)}" alt="Logo organisasi">`:''}
    <div class="sr-kop-name">${esc(s.org_name||'—')}</div>
    <div class="sr-kop-title">${esc(K.title.toUpperCase())}</div>
    <div class="sr-kop-per">${esc(p.label)}${srSuffix()}</div>
  </div>`;
}
const srRow = (code, name, val, o={}) => `
  <tr class="${o.cls||''}">
    <td style="width:110px; ${o.sect?'font-weight:800':''}">${esc(code||'')}</td>
    <td style="${o.ind?`padding-left:${18*o.ind}px;`:''} ${o.bold||o.sect?'font-weight:800':''}">${esc(name)}</td>
    <td class="num" style="${o.bold||o.sect?'font-weight:800':''} ${o.color?`color:${o.color}`:''}">${val==null?'':val}</td>
    ${srCmpOn()?`<td class="num" style="color:var(--muted); ${o.bold?'font-weight:700':''}">${o.cmp==null?'':o.cmp}</td>`:''}
  </tr>`;
/* Laporan yang WAJIB disajikan komparatif dengan periode sebelumnya */
/* Empat laporan keuangan pokok SELALU disajikan komparatif dengan periode sebelumnya */
const SR_ALWAYS_CMP = ['lap-posisi','lap-komprehensif','lap-asetneto','lap-aruskas'];
const srCmpOn = () => srState().komparasi || SR_ALWAYS_CMP.includes(srState().kind);
/* Judul kolom angka — mengikuti persis pilihan pada filter periode:
     mode Tahunan → "Tahun 2026"        / "Tahun 2025"
                    "Tahun 2025-2026"   / "Tahun 2024-2025"
     mode Bulanan → "Januari 2025-2026" / "Januari 2024-2025"
     mode Tanggal → "Periode Ini"       / "Periode Lalu"          */
function srColLabel(prev){
  const st = srState();
  if(st.mode==='Tanggal') return prev ? 'Periode Lalu' : 'Periode Ini';
  const label = prev ? fiscalLabel(fiscalStartYear(st.year) - 1) : fiscalNorm(st.year);
  return st.mode==='Bulanan' ? `${MONTH_ID[+st.month-1]} ${label}` : `Tahun ${label}`;
}
const srCmpLabel = () => srColLabel(true);
const srHead = () => `<thead><tr>
    <th style="width:110px">Kode</th><th>Akun/Kategori</th>
    <th class="num">${srColLabel(false)}</th>
    ${srCmpOn()?`<th class="num">${srColLabel(true)}</th>`:''}
  </tr></thead>`;

function drawSrReport(){
  const K = SR_KINDS[srState().kind];
  $('#srReport').innerHTML = srKop() + (K.custom
    ? `<div id="srBody"></div>`
    : `<div class="table-wrap"><table class="data sr-table">${K.head?K.head():srHead()}<tbody id="srBody"></tbody></table></div>`);
  K.draw();
}

/* ---------- 1. LAPORAN POSISI KEUANGAN (ISAK 35) ---------- */
function srPosisiRows(){
  const st = srState(), p = srPeriod();
  const keep = !st.hideZero;                    // default: akun bersaldo nol tetap ditampilkan
  const D = srWith(p, ()=>frPosisiData(keep));
  const C = srCmpOn() ? srWith(srPrevPeriod(), ()=>frPosisiData(keep)) : null;
  const cmpOf = (arr, code) => { if(!C) return null;
    const r = (C[arr]||[]).find(x=>x.code===code); return r ? r.amt : 0; };
  return {D, C, cmpOf};
}
function srDrawPosisi(){
  const st = srState();
  const {D, C, cmpOf} = srPosisiRows();
  const hide = r => st.hideZero && srZero(r.amt);
  // Kelompok ISAK 35: Aset Lancar / Aset Tidak Lancar, Liabilitas Jangka Pendek / Panjang
  const lancar   = D.aset.filter(r=>r.code.startsWith('11') && !hide(r));
  const tdkLancar= D.aset.filter(r=>!r.code.startsWith('11') && !hide(r));
  const akum     = D.kontra.filter(r=>!hide(r));
  const jPendek  = D.liab.filter(r=>r.code.startsWith('21') && !hide(r));
  const jPanjang = D.liab.filter(r=>!r.code.startsWith('21') && !hide(r));
  const sum = a => a.reduce((s,r)=>s+r.amt,0);
  const cSum = (arr, pred) => C ? (C[arr]||[]).filter(pred).reduce((s,r)=>s+r.amt,0) : null;
  const nz = v => v==null ? null : srRp(v);

  const grp = (label, rows, arrName) => (st.detail || rows.length)
    ? `${srRow('', label, null, {sect:true, cls:'sr-sub'})}
       ${rows.map(r=>srRow(r.code, r.name, srRp(r.amt), {ind:1, cmp:nz(cmpOf(arrName, r.code))})).join('')}`
    : '';

  $('#srBody').innerHTML = `
    ${srRow('', 'ASET', null, {sect:true, cls:'sr-sect'})}
    ${grp('Aset Lancar', lancar, 'aset')}
    ${grp('Aset Tidak Lancar', tdkLancar, 'aset')}
    ${akum.length ? `${srRow('', 'Dikurangi: Akumulasi Penyusutan', null, {sect:true, cls:'sr-sub'})}
      ${akum.map(r=>srRow(r.code, r.name, `(${srRp(r.amt)})`, {ind:1, color:'#C23333', cmp: C?`(${srRp(cmpOf('kontra', r.code))})`:null})).join('')}
      ${srRow('', 'Nilai Buku Aset Tetap', srRp(sum(tdkLancar)-sum(akum)), {bold:true, ind:1,
        cmp: C ? srRp(cSum('aset', r=>!r.code.startsWith('11')) - cSum('kontra', ()=>true)) : null})}` : ''}
    ${srRow('', 'JUMLAH ASET', srRp(D.totA), {bold:true, color:'var(--blue-600)', cls:'sr-total',
      cmp: C ? srRp(C.totA) : null})}

    ${srRow('', 'LIABILITAS', null, {sect:true, cls:'sr-sect'})}
    ${grp('Liabilitas Jangka Pendek', jPendek, 'liab')}
    ${grp('Liabilitas Jangka Panjang', jPanjang, 'liab')}
    ${(!jPendek.length && !jPanjang.length) ? srRow('', 'Tidak ada liabilitas', srRp(0), {ind:1}) : ''}
    ${srRow('', 'JUMLAH LIABILITAS', srRp(D.totL), {bold:true, color:'#C23333', cls:'sr-total',
      cmp: C ? srRp(C.totL) : null})}

    ${srRow('', 'ASET NETO', null, {sect:true, cls:'sr-sect'})}
    ${srRow('', 'Tanpa Pembatasan dari Pemberi Sumber Daya', srRp(D.na.Tanpa), {ind:1,
      cmp: C ? srRp(C.na.Tanpa) : null})}
    ${srRow('', 'Dengan Pembatasan dari Pemberi Sumber Daya', srRp(D.na.Dengan), {ind:1,
      cmp: C ? srRp(C.na.Dengan) : null})}
    ${srRow('', 'JUMLAH ASET NETO', srRp(D.totNA), {bold:true, color:'#6D28D9', cls:'sr-total',
      cmp: C ? srRp(C.totNA) : null})}
    ${srRow('', 'JUMLAH LIABILITAS DAN ASET NETO', srRp(D.totL + D.totNA), {bold:true, color:'var(--navy)', cls:'sr-grand',
      cmp: C ? srRp(C.totL + C.totNA) : null})}`;

  const bal = D.balanced;
  $('#srReport').insertAdjacentHTML('beforeend',
    `<div class="sr-foot ${bal?'ok':'bad'}">${bal
      ? `✓ Seimbang — Jumlah Aset (${srRp(D.totA)}) = Jumlah Liabilitas dan Aset Neto (${srRp(D.totL+D.totNA)})`
      : `✗ Tidak seimbang — selisih ${srRp(D.totA-(D.totL+D.totNA))}`}</div>`);
}

/* ---------- 2. PENGHASILAN KOMPREHENSIF ---------- */
function srDrawKomprehensif(){
  const st = srState(), p = srPeriod();
  const sp = srWith(p, frSurplus);
  // Selalu disajikan komparatif dengan periode sebelumnya
  const C  = srWith(srPrevPeriod(), frSurplus);
  const hide = r => st.hideZero && srZero(r.amt);
  /* nilai periode pembanding untuk satu akun */
  const cmpOf = (fund, sisi, code) => {
    const r = (C[fund][sisi]||[]).find(x=>x.code===code);
    return srRp(r ? r.amt : 0);
  };
  const blok = (fund, label) => {
    const inc = sp[fund].inc.filter(r=>!hide(r)), exp = sp[fund].exp.filter(r=>!hide(r));
    const ti = inc.reduce((s,r)=>s+r.amt,0), te = exp.reduce((s,r)=>s+r.amt,0);
    const cti = (C[fund].inc||[]).reduce((s,r)=>s+r.amt,0);
    const cte = (C[fund].exp||[]).reduce((s,r)=>s+r.amt,0);
    return `
      ${srRow('', label, null, {sect:true, cls:'sr-sect'})}
      ${srRow('', 'Pendapatan', null, {sect:true, cls:'sr-sub'})}
      ${inc.length?inc.map(r=>srRow(r.code, r.name, srRp(r.amt), {ind:1, cmp:cmpOf(fund,'inc',r.code)})).join('')
        :srRow('', 'Tidak ada pendapatan', srRp(0), {ind:1, cmp:srRp(0)})}
      ${srRow('', 'Jumlah Pendapatan', srRp(ti), {bold:true, ind:1, color:'#0E8A60', cmp:srRp(cti)})}
      ${srRow('', 'Beban', null, {sect:true, cls:'sr-sub'})}
      ${exp.length?exp.map(r=>srRow(r.code, r.name, srRp(r.amt), {ind:1, cmp:cmpOf(fund,'exp',r.code)})).join('')
        :srRow('', 'Tidak ada beban', srRp(0), {ind:1, cmp:srRp(0)})}
      ${srRow('', 'Jumlah Beban', srRp(te), {bold:true, ind:1, color:'#C23333', cmp:srRp(cte)})}
      ${srRow('', `Surplus (Defisit) ${label}`, srRp(sp[fund].perOper), {bold:true, cls:'sr-total',
        color: sp[fund].perOper>=0?'#0E8A60':'#C23333',
        cmp: C ? srRp(C[fund].perOper) : null})}`;
  };
  const total = sp.Tanpa.perOper + sp.Dengan.perOper;
  $('#srBody').innerHTML = blok('Tanpa','Tanpa Pembatasan') + blok('Dengan','Dengan Pembatasan') +
    srRow('', 'SURPLUS (DEFISIT) PERIODE BERJALAN', srRp(total), {bold:true, cls:'sr-grand',
      color: total>=0?'#0E8A60':'#C23333', cmp: C ? srRp(C.Tanpa.perOper + C.Dengan.perOper) : null});
}

/* ---------- 3. PERUBAHAN ASET NETO ---------- */
function srDrawAsetNeto(){
  const st = srState(), p = srPeriod();
  const D = srWith(p, ()=>({sp:frSurplus(), obNA:frNetAssetOB(), nam:frNetAssetMov()}));
  const C = srWith(srPrevPeriod(), ()=>({sp:frSurplus(), obNA:frNetAssetOB(), nam:frNetAssetMov()}));
  const nilai = (X, fund) => {
    const awal = X.obNA[fund] + X.nam[fund].pre + X.sp[fund].pre;
    const mov = X.nam[fund].per;
    return {awal, surplus:X.sp[fund].perOper, mov, akhir: awal + X.sp[fund].per + mov};
  };
  const baris = (fund, label) => {
    const d = nilai(D, fund), c = nilai(C, fund);
    return `
      ${srRow('', label, null, {sect:true, cls:'sr-sect'})}
      ${srRow('', 'Saldo Awal Aset Neto', srRp(d.awal), {ind:1, cmp:srRp(c.awal)})}
      ${srRow('', 'Surplus (Defisit) Periode Berjalan', srRp(d.surplus), {ind:1,
        color: d.surplus>=0?'#0E8A60':'#C23333', cmp:srRp(c.surplus)})}
      ${(!st.hideZero || !srZero(d.mov)) ? srRow('', 'Mutasi Langsung Aset Neto (termasuk jurnal penutup)', srRp(d.mov), {ind:1, cmp:srRp(c.mov)}) : ''}
      ${srRow('', `Saldo Akhir ${label}`, srRp(d.akhir), {bold:true, cls:'sr-total', color:'#6D28D9', cmp:srRp(c.akhir)})}`;
  };
  const tot = X => nilai(X,'Tanpa').akhir + nilai(X,'Dengan').akhir;
  $('#srBody').innerHTML = baris('Tanpa','Aset Neto Tanpa Pembatasan') + baris('Dengan','Aset Neto Dengan Pembatasan') +
    srRow('', 'JUMLAH ASET NETO AKHIR PERIODE', srRp(tot(D)), {bold:true, cls:'sr-grand', color:'#6D28D9', cmp:srRp(tot(C))});
}

/* ---------- 4. ARUS KAS (metode langsung) ---------- */
function srDrawArusKas(){
  const st = srState(), p = srPeriod(), q = srPrevPeriod();
  const D = akPeriode(p.from, p.to), C = akPeriode(q.from, q.to);
  const cari = (bag, nama) => { const r = C[bag].items.find(x=>x.name===nama); return r ? r.amt : 0; };
  const num = v => v<0 ? `(${srRp(-v)})` : srRp(v);
  const bagian = key => {
    const L = AK_LABEL[key], d = D[key];
    let items = d.items;
    if(st.hideZero) items = items.filter(r=>!srZero(r.amt));
    return `
      ${srRow('', L.judul, null, {sect:true, cls:'sr-sect'})}
      ${items.length
        ? items.map(r=>srRow('', esc(r.name), num(r.amt), {ind:1,
            color: r.amt<0 ? '#C23333' : '#0E8A60', cmp: num(cari(key, r.name))})).join('')
        : srRow('', 'Tidak ada arus kas dari aktivitas ini', num(0), {ind:1, cmp:num(0)})}
      ${srRow('', L.neto, num(d.neto), {bold:true, cls:'sr-total',
        color: d.neto<0 ? '#C23333' : '#0E8A60', cmp: num(C[key].neto)})}`;
  };
  $('#srBody').innerHTML =
    bagian('operasi') + bagian('investasi') + bagian('pendanaan') +
    srRow('', 'KENAIKAN (PENURUNAN) NETO KAS DAN SETARA KAS', num(D.kenaikan),
      {bold:true, cls:'sr-total', color: D.kenaikan<0 ? '#C23333' : '#0E8A60', cmp:num(C.kenaikan)}) +
    srRow('', 'KAS DAN SETARA KAS PADA AWAL PERIODE', num(D.kasAwal),
      {bold:true, cls:'sr-sub', cmp:num(C.kasAwal)}) +
    srRow('', 'KAS DAN SETARA KAS PADA AKHIR PERIODE', num(D.kasAkhir),
      {bold:true, cls:'sr-grand', color:'var(--navy)', cmp:num(C.kasAkhir)});

  const kb = srKasBankData(p).reduce((s,a)=>s+a.akhir, 0);
  const cocok = Math.abs(D.kasAkhir - kb) < 1;
  $('#srReport').insertAdjacentHTML('beforeend',
    `<div class="sr-foot ${cocok?'ok':'bad'}">${cocok
      ? `✓ Kas dan setara kas akhir ${srRp(D.kasAkhir)} cocok dengan saldo akun kas &amp; bank pada Buku Kas/Bank.`
      : `⚠ Kas akhir menurut Arus Kas ${srRp(D.kasAkhir)} berbeda dari Buku Kas/Bank ${srRp(kb)} — selisih ${srRp(D.kasAkhir-kb)}.`}
      <div style="font-weight:500; margin-top:4px; opacity:.85">Metode langsung, diklasifikasikan menjadi aktivitas operasi, investasi, dan pendanaan sesuai ISAK 35.</div></div>`);
}
function srHeaders(){
  const rows = [...document.querySelectorAll('.sr-table thead tr')];
  if(!rows.length) return [];
  if(rows.length===1) return [...rows[0].children].map(th=>th.textContent.trim());
  // header dua baris (Neraca Percobaan): gabungkan induk + anak
  const out = [];
  [...rows[0].children].forEach(th=>{
    const span = +th.getAttribute('colspan')||1;
    if(span===1) out.push(th.textContent.trim());
    else for(let i=0;i<span;i++) out.push(th.textContent.trim()+' ');
  });
  const subs = [...rows[1].children].map(th=>th.textContent.trim());
  let si = 0;
  return out.map(h => h.endsWith(' ') ? h + (subs[si++]||'') : h);
}
function srExportRows(){
  const K = SR_KINDS[srState().kind];
  if(K.rows) return K.rows();
  const heads = srHeaders();
  const rows = [];
  $$('#srBody tr').forEach(tr=>{
    const cells = [];
    [...tr.children].forEach(td=>{
      const span = +td.getAttribute('colspan')||1;
      cells.push(td.textContent.trim());
      for(let i=1;i<span;i++) cells.push('');
    });
    const o = {};
    heads.forEach((h,i)=>{ o[h||('Kolom'+i)] = cells[i]||''; });
    rows.push(o);
  });
  return rows;
}
/* Empat laporan keuangan pokok memakai ExcelJS agar logo ikut tampil */
const SR_EXCELJS = ['lap-posisi','lap-komprehensif','lap-asetneto','lap-aruskas'];
function exportSrExcel(){
  const K0 = SR_KINDS[srState().kind];
  if(SR_EXCELJS.includes(srState().kind)) return exportSrExcelJS();
  if(!libsReady('xlsx')) return;
  const s = SET(), p = srPeriod(), K = SR_KINDS[srState().kind];
  const wb = XLSX.utils.book_new();
  const rows = srExportRows();
  const head = [[s.org_name||''], [K.title.toUpperCase()], [p.label + srSuffix()], []];
  const ws = XLSX.utils.aoa_to_sheet(head);
  XLSX.utils.sheet_add_json(ws, rows, {origin:'A5'});
  ws['!cols'] = [{wch:12},{wch:52},{wch:22},{wch:22}];
  XLSX.utils.book_append_sheet(wb, ws, K.title.replace(/[:\\/?*\[\]]/g,'-').slice(0,28));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Info':'Organisasi','Nilai':s.org_name||'-'},
    {'Info':'Laporan','Nilai':K.title},
    {'Info':'Periode','Nilai':p.label},
    {'Info':'Dalam Nominal','Nilai':srState().scale},
    {'Info':'Komparasi','Nilai':srState().komparasi?'Ya':'Tidak'},
    {'Info':'Standar','Nilai':'ISAK 35 — Laporan Keuangan Entitas Berorientasi Nonlaba'},
    {'Info':'Dicetak','Nilai':TODAY.toLocaleDateString('id-ID')},
    {'Info':'Oleh','Nilai':CURRENT_USER},
  ]), 'Info');
  XLSX.writeFile(wb, `ecclivion-${srState().kind}-${today8()}.xlsx`);
  logAudit({table:'reports', module:'Sentral Laporan', activity:'EXPORT', label:`${K.title} (Excel)`});
  toast('Excel laporan berhasil diunduh');
}
async function exportSrExcelJS(){
  if(!excelJsSiap()) return;
  const p = srPeriod(), K = SR_KINDS[srState().kind], st = srState();
  const heads = srHeaders();
  const rows = srExportRows().map(o=>heads.map(h=>o[h] ?? ''));
  try{
    await excelJsUnduh({
      filename: `ecclivion-${st.kind}-${today8()}.xlsx`,
      sheetName: K.title,
      title: K.title,
      subtitle: `${p.label}${srSuffix()}`,
      headers: heads,
      rows,
      colWidths: [12, 56, 26, 26],
      info: [
        ['Organisasi', orgName()],
        ['Laporan', K.title],
        ['Periode', p.label],
        ['Kolom', `${srColLabel(false)} vs ${srColLabel(true)}`],
        ['Dalam Nominal', st.scale],
        ['Standar', 'ISAK 35 — Laporan Keuangan Entitas Berorientasi Nonlaba'],
        ['Dicetak', TODAY.toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric'})],
        ['Oleh', CURRENT_USER],
      ],
    });
    logAudit({table:'reports', module:'Sentral Laporan', activity:'EXPORT', label:`${K.title} (Excel)`});
    toast('Excel laporan berhasil diunduh');
  }catch(e){ console.error(e); Swal.fire('Gagal membuat berkas Excel: '+e.message); }
}
function exportSrPdf(){
  if(!libsReady('pdf')) return;
  const s = SET(), p = srPeriod(), K = SR_KINDS[srState().kind];
  const wide = ['lap-jurnal','lap-bukubesar','lap-neraca-percobaan','lap-kasbank'].includes(srState().kind);
  const doc = new window.jspdf.jsPDF({orientation: wide?'landscape':'portrait', unit:'pt', format:'a4'});
  /* Lima laporan keuangan pokok memakai kop yang sama dengan berkas Excel */
  let y = SR_EXCELJS.includes(srState().kind)
    ? pdfKopLaporan(doc, K.title, `${p.label}${srSuffix()}`)
    : pdfHeader(doc, K.title, `${orgName()} · ${p.label}${srSuffix()}`);
  const rows = srExportRows();
  const heads = rows.length ? Object.keys(rows[0]) : srHeaders();
  const body = rows.map(r=>heads.map(h=>r[h]||''));
  /* Kolom angka dideteksi dari ISI, bukan dari nama kolom — judul kolom kini
     berupa "Tahun 2026"/"Januari 2026" sehingga pencocokan nama tidak lagi cukup. */
  const angka = v => /^\(?-?[\d.]+,\d{2}\)?$/.test(String(v).trim()) || /^\(?-?[\d.]{4,}\)?$/.test(String(v).trim());
  const numCols = new Set();
  heads.forEach((h,i)=>{
    if(/debet|debit|kredit|saldo|periode lalu|mutasi|pagu|realisasi|harga|nilai|akumulasi|jumlah/i.test(h)){ numCols.add(i); return; }
    const isi = body.map(r=>r[i]).filter(v=>String(v).trim()!=='');
    if(isi.length >= 2 && isi.filter(angka).length / isi.length >= 0.6) numCols.add(i);
  });
  const colStyles = {};
  numCols.forEach(i=>{ colStyles[i] = {halign:'right'}; });
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [heads],
    body,
    styles: Object.assign({}, AT.styles||{}, {fontSize: heads.length>7 ? 6 : 8}),
    columnStyles: colStyles,
    didParseCell: d => {
      if(numCols.has(d.column.index)) d.cell.styles.halign = 'right';   // termasuk baris header
      if(d.section!=='body') return;
      const t = String(d.row.raw[1]||'') + ' ' + String(d.row.raw[0]||'');
      if(/^(ASET|LIABILITAS|ASET NETO|JUMLAH|SURPLUS|ARUS KAS|KAS DAN|AKTIVITAS|KENAIKAN)/.test(t.trim().toUpperCase())
         || /Kas neto/.test(t)) d.cell.styles.fontStyle = 'bold';
    },
  }));
  doc.setFontSize(8); doc.setTextColor(120);
  doc.text('Disusun sesuai ISAK 35 — Laporan Keuangan Entitas Berorientasi Nonlaba', 28, doc.lastAutoTable.finalY + 16);
  pdfFooter(doc);
  doc.save(`ecclivion-${srState().kind}-${today8()}.pdf`);
  logAudit({table:'reports', module:'Sentral Laporan', activity:'EXPORT', label:`${K.title} (PDF)`});
  toast('PDF laporan berhasil diunduh');
}

/* ============================================================
   SENTRAL LAPORAN — PEMBUKUAN
   Transaksi (Jurnal) · Buku Besar · Neraca Percobaan
   Sumber angka sama dengan modul Akuntansi, sehingga tidak
   mungkin berbeda dengan Laporan Posisi Keuangan.
   ============================================================ */

/* Tipe akun menurut sifatnya (dipakai kolom TIPE pada Transaksi/Jurnal):
   R = akun Riil (neraca: aset, liabilitas, aset neto)
   N = akun Nominal (pendapatan dan beban — ditutup saat tutup buku) */
const srTipeAkun = code => {
  const a = coaByCode(code);
  if(!a) return '';
  return (a.type==='Pendapatan' || a.type==='Biaya' || a.type==='Beban') ? 'N' : 'R';
};
const srFundOf = (code, entryFund) => {
  if(entryFund) return entryFund;
  const a = coaByCode(code);
  return a ? (frFund(a)==='Dengan' ? 'Dengan Pembatasan' : 'Tanpa Pembatasan') : '';
};
/* Jalankan fungsi neraca percobaan pada periode tertentu */
function srTbWith(period, fn){
  const prev = TB_OVERRIDE;
  TB_OVERRIDE = {from:period.from, to:period.to};
  try { return fn(); } finally { TB_OVERRIDE = prev; }
}

/* ---------- Baris transaksi: Neraca Pembuka + seluruh jurnal ---------- */
function srJurnalRows(period){
  const rows = [];
  const ob = S.data.opening_balance;
  const obDate = obDateSet ? obDateSet() : (ob && ob.date);
  // Neraca Pembuka diperlakukan sebagai voucher OB — pengakuan awal, bukan transaksi periode
  if(ob && ob.status==='Posted' && (!period.from || obDate >= period.from) && (!period.to || obDate <= period.to)){
    (ob.lines||[]).forEach(l=>{
      const d = obLineDebit(l), k = obLineCredit(l);
      if(Math.abs(d)<0.005 && Math.abs(k)<0.005) return;
      rows.push({voucher:'OB', date:obDate, account:l.account,
        desc:'Saldo awal neraca pembuka organisasi', debit:d, credit:k,
        tipe:srTipeAkun(l.account), party:'', fund:srFundOf(l.account), keg:''});
    });
  }
  generalJournalEntries()
    .filter(e=>(!period.from || (e.date||'')>=period.from) && (!period.to || (e.date||'')<=period.to))
    .sort((a,b)=>(a.date||'').localeCompare(b.date||'') || String(a.no).localeCompare(String(b.no)))
    .forEach(e=>{
      (e.lines||[]).forEach(l=>{
        const d=+l.debit||0, k=+l.credit||0;
        if(!d && !k) return;
        rows.push({voucher:e.no||'—', date:e.date, account:l.account,
          desc:e.desc||'', debit:d, credit:k, tipe:srTipeAkun(l.account),
          party:e.party||'', fund:srFundOf(l.account, e.fund), keg:e.keg||'', entryNo:e.no});
      });
    });
  return rows;
}

/* ---------- 5. TRANSAKSI (JURNAL) ---------- */
function srDrawJurnal(){
  const st = srState(), p = srPeriod();
  const rows = srJurnalRows(p).filter(r=>!(st.hideZero && srZero(r.debit) && srZero(r.credit)));
  const tD = rows.reduce((s,r)=>s+r.debit,0), tK = rows.reduce((s,r)=>s+r.credit,0);
  const obD = rows.filter(r=>r.voucher==='OB').reduce((s,r)=>s+r.debit,0);
  const num = (v, color) => v>0.005
    ? `<span style="color:${color}">${srRp(v)}</span>` : '';
  $('#srBody').innerHTML = rows.length ? rows.map(r=>`
    <tr>
      <td style="font-weight:700">${esc(r.voucher)}</td>
      <td style="white-space:nowrap">${fmtD(r.date)}</td>
      <td><code style="font-size:11.5px">${esc(r.account)}</code></td>
      <td>${esc(r.desc)}</td>
      <td class="num">${num(r.debit,'#0E8A60')}</td>
      <td class="num">${num(r.credit,'#C23333')}</td>
      <td style="text-align:center; font-weight:700; color:${r.tipe==='N'?'#B07800':'#5E7189'}">${esc(r.tipe)}</td>
      <td class="muted" style="font-size:11.5px">${esc(r.party||'')}</td>
      <td class="muted" style="font-size:11.5px">${esc(r.fund||'')}</td>
      <td class="muted" style="font-size:11.5px">${esc(r.keg||'')}</td>
    </tr>`).join('')
    : `<tr><td colspan="10" style="text-align:center; padding:30px; color:var(--muted)">Tidak ada transaksi pada periode ini.</td></tr>`;
  $('#srBody').insertAdjacentHTML('beforeend', `
    <tr class="sr-grand">
      <td colspan="4" style="font-weight:800">JUMLAH</td>
      <td class="num" style="font-weight:800; color:#0E8A60">${srRp(tD)}</td>
      <td class="num" style="font-weight:800; color:#C23333">${srRp(tK)}</td>
      <td colspan="4"></td>
    </tr>`);
  // Kaidah dasar pembukuan berpasangan: debit wajib sama dengan kredit
  const bal = Math.abs(tD-tK) < 0.01;
  const timpang = srJurnalEntriesTimpang(p);
  $('#srReport').insertAdjacentHTML('beforeend',
    `<div class="sr-foot ${bal && !timpang.length ?'ok':'bad'}">${
      bal && !timpang.length
        ? `✓ Seimbang — Total Debet (${srRp(tD)}) = Total Kredit (${srRp(tK)}) · ${rows.length} baris jurnal`
        : !bal
          ? `✗ Tidak seimbang — selisih ${srRp(tD-tK)}`
          : `✗ Ada ${timpang.length} jurnal yang debit ≠ kredit: ${timpang.map(x=>x.no).join(', ')}`}
      ${obD > 0.005 ? `<div style="font-weight:500; margin-top:6px; opacity:.9">
        Termasuk voucher <b>OB</b> (jurnal pembuka) ${srRp(obD)} yang menetapkan posisi awal.
        Mutasi transaksi periode di luar jurnal pembuka: <b>${srRp(tD-obD)}</b> — inilah angka yang
        sama dengan kolom Mutasi pada Neraca Percobaan, karena Neraca Pembuka disajikan
        sebagai Saldo Awal, bukan mutasi.</div>` : ''}</div>`);
}
/* Cari jurnal yang debit ≠ kredit (pelanggaran double-entry) */
function srJurnalEntriesTimpang(period){
  return generalJournalEntries()
    .filter(e=>(!period.from || (e.date||'')>=period.from) && (!period.to || (e.date||'')<=period.to))
    .map(e=>{
      const d=(e.lines||[]).reduce((s,l)=>s+(+l.debit||0),0);
      const k=(e.lines||[]).reduce((s,l)=>s+(+l.credit||0),0);
      return {no:e.no, d, k, selisih:d-k};
    })
    .filter(x=>Math.abs(x.selisih)>0.005);
}

/* ---------- 6. BUKU BESAR ---------- */
function srBukuBesarData(period){
  const accs = (S.data.accounts||[]).filter(a=>a.classification==='Detail')
    .sort((a,b)=>a.code.localeCompare(b.code));
  /* PERLAKUAN NERACA PEMBUKA — disamakan dengan Buku Besar pada modul Akuntansi
     dan dengan Neraca Percobaan: Neraca Pembuka menetapkan POSISI AWAL, sehingga
     menjadi SALDO AWAL akun, bukan baris mutasi periode. Hanya bila tanggalnya
     jatuh SETELAH awal periode (tak lazim) ia tampil sebagai baris mutasi. */
  const ob = S.data.opening_balance;
  const obDate = obDateSet();
  const obPosted = !!(ob && ob.status==='Posted');
  const obSebelum = obPosted && (!period.from || obDate <= period.from);
  const obDidalam = obPosted && period.from && obDate > period.from && (!period.to || obDate <= period.to);
  const obm = {}, obRow = {};
  if(obPosted) (ob.lines||[]).forEach(l=>{
    const d = obLineDebit(l), k = obLineCredit(l);
    obm[l.account] = (obm[l.account]||0) + d - k;
    if(Math.abs(d)>0.005 || Math.abs(k)>0.005)
      (obRow[l.account] ||= []).push({date:obDate, no:'OB',
        desc:'Saldo awal neraca pembuka organisasi', debit:d, credit:k});
  });
  const pre = {}, per = {};
  generalJournalEntries().forEach(e=>(e.lines||[]).forEach(l=>{
    const d=+l.debit||0, k=+l.credit||0; if(!d && !k) return;
    if(period.from && (e.date||'') < period.from) pre[l.account] = (pre[l.account]||0) + d - k;
    else if(!period.to || (e.date||'') <= period.to)
      (per[l.account] ||= []).push({date:e.date, no:e.no, desc:e.desc||'', debit:d, credit:k});
  }));
  const out = [];
  accs.forEach(a=>{
    const awal = (obSebelum ? (obm[a.code]||0) : 0) + (pre[a.code]||0);
    const lines = [...(obDidalam ? (obRow[a.code]||[]) : []), ...(per[a.code]||[])]
      .sort((x,y)=>(x.date||'').localeCompare(y.date||'') || (x.no==='OB'?-1:y.no==='OB'?1:0));
    if(Math.abs(awal)<0.005 && !lines.length) return;
    let saldo = awal;
    const rows = lines.map(l=>{ saldo += l.debit - l.credit; return {...l, saldo}; });
    out.push({code:a.code, name:a.name, kategori:tbKategori(a), awal, rows, akhir:saldo,
      totD: lines.reduce((s,l)=>s+l.debit,0), totK: lines.reduce((s,l)=>s+l.credit,0)});
  });
  return out;
}
function srDrawBukuBesar(){
  const st = srState(), p = srPeriod();
  let data = srBukuBesarData(p);
  if(st.glAcct) data = data.filter(a=>a.code===st.glAcct);
  data = data.filter(a=>!(st.hideZero && srZero(a.awal) && !a.rows.length));
  const sgn = v => v<0 ? `(${srRp(-v)})` : srRp(v);
  $('#srBody').innerHTML = data.length ? data.map(a=>`
    <div class="bb-acc">
      <div class="bb-head">
        <span>Akun: ${esc(a.code)} - ${esc(a.name)}</span>
        <span class="bb-awal">Saldo Awal: ${sgn(a.awal)}</span>
      </div>
      <div class="table-wrap"><table class="data sr-table">
        <thead><tr>
          <th style="width:110px">Tanggal</th><th style="width:150px">Ref</th><th>Keterangan</th>
          <th class="num" style="width:130px">Debit</th>
          <th class="num" style="width:130px">Kredit</th>
          <th class="num" style="width:140px">Saldo</th>
        </tr></thead>
        <tbody>
          ${a.rows.length ? a.rows.map(l=>`<tr>
            <td style="white-space:nowrap">${fmtD(l.date)}</td>
            <td style="font-weight:700">${esc(l.no||'—')}</td>
            <td>${esc(l.desc)}</td>
            <td class="num">${l.debit>0.005?`<span style="color:#0E8A60">${srRp(l.debit)}</span>`:''}</td>
            <td class="num">${l.credit>0.005?`<span style="color:#C23333">${srRp(l.credit)}</span>`:''}</td>
            <td class="num" style="font-weight:700">${sgn(l.saldo)}</td>
          </tr>`).join('')
          : `<tr><td colspan="6" style="text-align:center; padding:18px; color:var(--muted)">Tidak ada mutasi pada periode ini.</td></tr>`}
          <tr class="sr-total">
            <td colspan="3" style="font-weight:800">JUMLAH MUTASI &amp; SALDO AKHIR</td>
            <td class="num" style="font-weight:800; color:#0E8A60">${srRp(a.totD)}</td>
            <td class="num" style="font-weight:800; color:#C23333">${srRp(a.totK)}</td>
            <td class="num" style="font-weight:800">${sgn(a.akhir)}</td>
          </tr>
        </tbody>
      </table></div>
    </div>`).join('')
    : `<div style="text-align:center; padding:36px; color:var(--muted)">Tidak ada akun dengan saldo atau mutasi pada periode ini.</div>`;

  // Rekonsiliasi: saldo akhir buku besar wajib sama dengan neraca percobaan
  const tb = srTbWith(p, trialBalanceRows);
  const beda = data.filter(a=>{
    const t = tb.find(r=>r.code===a.code);
    return Math.abs((t ? t.akD - t.akK : 0) - a.akhir) > 0.01;
  });
  $('#srReport').insertAdjacentHTML('beforeend',
    `<div class="sr-foot ${beda.length?'bad':'ok'}">${beda.length
      ? `✗ ${beda.length} akun tidak cocok dengan Neraca Percobaan: ${beda.map(a=>a.code).join(', ')}`
      : `✓ Terekonsiliasi — saldo akhir ${data.length} akun cocok dengan Neraca Percobaan`}</div>`);
}
/* Baris export Buku Besar dibentuk dari data, bukan dari DOM (tabelnya banyak) */
function srBukuBesarExport(){
  const st = srState(), p = srPeriod();
  let data = srBukuBesarData(p);
  if(st.glAcct) data = data.filter(a=>a.code===st.glAcct);
  const out = [];
  data.forEach(a=>{
    out.push({'Akun':`${a.code} - ${a.name}`, 'Tanggal':'', 'Ref':'', 'Keterangan':'Saldo Awal',
      'Debit':'', 'Kredit':'', 'Saldo':srRp(a.awal)});
    a.rows.forEach(l=>out.push({'Akun':a.code, 'Tanggal':fmtD(l.date), 'Ref':l.no||'',
      'Keterangan':l.desc, 'Debit':l.debit>0.005?srRp(l.debit):'',
      'Kredit':l.credit>0.005?srRp(l.credit):'', 'Saldo':srRp(l.saldo)}));
    out.push({'Akun':a.code, 'Tanggal':'', 'Ref':'', 'Keterangan':'Saldo Akhir',
      'Debit':srRp(a.totD), 'Kredit':srRp(a.totK), 'Saldo':srRp(a.akhir)});
  });
  return out;
}

/* ---------- 8. LAPORAN ANGGARAN DAN REALISASI ---------- */
const SR_ANG_FILTER = ['Semua','Anggaran Penerimaan dan Realisasi','Anggaran Pengeluaran dan Realisasi'];

/* Departemen sebuah baris anggaran.
   Sumber utama: field department pada anggaran. Bila kosong, disimpulkan dari
   departemen pada transaksi terposting yang memakai kode kegiatan yang sama. */
function bDept(b){
  if(b.department) return b.department;
  const e = generalJournalEntries().find(x=>x.keg===b.code && x.dept);
  return e ? e.dept : '';
}
function srAngDepts(){
  const s = new Set();
  (S.data.budgets||[]).forEach(b=>{ const d = bDept(b); if(d) s.add(d); });
  (S.data.departments||[]).forEach(d=>s.add(d.name));
  return [...s].sort();
}
function srAnggaranData(period){
  const st = srState();
  let rows = (S.data.budgets||[]).filter(b=>b.status==='Approved' || !b.status);
  if(st.angFilter==='Anggaran Penerimaan dan Realisasi')  rows = rows.filter(b=>b.type==='Penerimaan');
  if(st.angFilter==='Anggaran Pengeluaran dan Realisasi') rows = rows.filter(b=>b.type==='Pengeluaran');
  if(st.angDept) rows = rows.filter(b=>bDept(b)===st.angDept);
  return rows.map(b=>{
    const pagu = +b.budget_cur||0;
    const real = budgetRealisasi(b.code, b.type, period);   // HANYA dari jurnal terposting
    return {code:b.code, name:b.name, type:b.type, dept:bDept(b), pagu, real,
      pct: pagu ? real/pagu*100 : 0, sisa: pagu - real};
  }).sort((a,b)=>a.code.localeCompare(b.code));
}
/* Realisasi anggaran bersifat AKUMULATIF sejak awal tahun buku sampai akhir
   periode yang dipilih (year-to-date), karena pagu adalah pagu SETAHUN.
   Membandingkan realisasi satu bulan dengan pagu setahun akan menyesatkan. */
function srAngPeriod(){
  const p = srPeriod();
  const fy = fiscalRange(`${new Date(p.to).getFullYear()}-${new Date(p.to).getFullYear()+1}`);
  const from = fy.from <= p.to ? fy.from : p.from;
  return {from, to:p.to};
}
function srDrawAnggaran(){
  const st = srState(), p = srAngPeriod();
  let rows = srAnggaranData(p);
  if(st.hideZero) rows = rows.filter(r=>!(srZero(r.pagu) && srZero(r.real)));
  const bar = pct => {
    const w = Math.max(0, Math.min(100, pct));
    const col = pct>100 ? '#C23333' : pct>=75 ? '#22A565' : pct>=40 ? '#F0A202' : '#94A3B8';
    return `<div class="ang-bar"><div class="ang-fill" style="width:${w}%; background:${col}"></div>
      <span class="ang-pct" style="color:${pct>=40?'#fff':'#41505F'}">${pct.toFixed(2)}%</span></div>`;
  };
  const grup = (label, tipe) => {
    const g = rows.filter(r=>r.type===tipe);
    if(!g.length) return '';
    const tp = g.reduce((s,r)=>s+r.pagu,0), tr = g.reduce((s,r)=>s+r.real,0);
    return `
      ${st.angFilter==='Semua' ? `<tr class="sr-sect"><td colspan="${st.detail?5:4}">${label}</td></tr>` : ''}
      ${g.map(r=>`<tr>
        <td>${esc(r.code)} - ${esc(r.name)}</td>
        ${st.detail?`<td class="muted" style="font-size:11.5px">${esc(r.dept||'—')}</td>`:''}
        <td class="num">${srRp(r.pagu)}</td>
        <td class="num" style="color:${r.real>0?'#C23333':'#94A3B8'}">${r.real>0?srRp(r.real):'0'}</td>
        <td style="width:150px">${bar(r.pct)}</td>
      </tr>`).join('')}
      <tr class="sr-total">
        <td colspan="${st.detail?2:1}" style="font-weight:800">JUMLAH ${esc(label.toUpperCase())}</td>
        <td class="num" style="font-weight:800">${srRp(tp)}</td>
        <td class="num" style="font-weight:800">${srRp(tr)}</td>
        <td>${bar(tp?tr/tp*100:0)}</td>
      </tr>`;
  };
  const body = grup('Anggaran Penerimaan','Penerimaan') + grup('Anggaran Pengeluaran','Pengeluaran');
  $('#srBody').innerHTML = body || `<tr><td colspan="5" style="text-align:center; padding:30px; color:var(--muted)">Tidak ada anggaran yang cocok dengan filter.</td></tr>`;

  // Kaitan ke jurnal: realisasi wajib sama dengan mutasi akun pendapatan/beban ber-kode-kegiatan
  const tot = rows.reduce((s,r)=>s+r.real,0);
  const led = srRealisasiDariJurnal(p);
  const cocok = Math.abs(tot - led.total) < 0.01;
  $('#srReport').insertAdjacentHTML('beforeend',
    `<div class="sr-foot ${cocok?'ok':'bad'}">${cocok
      ? `✓ Realisasi bersumber dari jurnal terposting — ${srRp(tot)} dari ${led.n} jurnal ber-kode kegiatan. Transaksi yang belum dijurnal tidak dihitung.`
      : `✗ Realisasi (${srRp(tot)}) tidak sama dengan mutasi jurnal (${srRp(led.total)})`}
      <div style="font-weight:500; margin-top:4px; opacity:.85">Realisasi dihitung akumulatif sejak awal tahun buku (${fmtD(p.from)}) sampai ${fmtD(p.to)}, karena pagu adalah pagu setahun.</div></div>`);
  const y = srYatimAnggaran(p);
  if(y.inc > 0.005 || y.exp > 0.005)
    $('#srReport').insertAdjacentHTML('beforeend',
      `<div class="sr-foot" style="background:#FEF6E7; color:#8A6100">
        ⚠ Ada jurnal terposting <b>tanpa kode kegiatan</b>, sehingga tidak masuk ke anggaran mana pun:
        pendapatan ${srRp(y.inc)} dan beban ${srRp(y.exp)} (${esc(y.list.join(', '))}).
        <div style="font-weight:500; margin-top:4px; opacity:.85">Lengkapi kode kegiatan pada transaksi sumbernya agar realisasi anggaran menjadi utuh.</div>
      </div>`);
}
/* Pendapatan/beban terposting yang TIDAK punya kode kegiatan.
   Angka ini tidak masuk anggaran mana pun, jadi harus terlihat — bukan disembunyikan. */
function srYatimAnggaran(period){
  let inc=0, exp=0; const list=[];
  generalJournalEntries().forEach(e=>{
    if(period.from && (e.date||'')<period.from) return;
    if(period.to && (e.date||'')>period.to) return;
    if(e.keg) return;
    let i=0, x=0;
    (e.lines||[]).forEach(l=>{ const a=coaByCode(l.account); if(!a) return;
      if(a.type==='Pendapatan') i += (+l.credit||0)-(+l.debit||0);
      if(a.type==='Biaya'||a.type==='Beban') x += (+l.debit||0)-(+l.credit||0); });
    if(i>0.005){ inc+=i; list.push(e.no); }
    if(x>0.005){ exp+=x; list.push(e.no); }
  });
  return {inc, exp, list:[...new Set(list)]};
}
/* Total realisasi menurut buku besar, sebagai pembanding silang */
function srRealisasiDariJurnal(period){
  const st = srState();
  let total = 0, n = 0;
  const kodeAda = new Set((S.data.budgets||[]).map(b=>b.code));
  generalJournalEntries().forEach(e=>{
    if(!e.keg || !kodeAda.has(e.keg)) return;
    if(period.from && (e.date||'') < period.from) return;
    if(period.to && (e.date||'') > period.to) return;
    const b = (S.data.budgets||[]).find(x=>x.code===e.keg);
    if(!b) return;
    if(st.angFilter==='Anggaran Penerimaan dan Realisasi' && b.type!=='Penerimaan') return;
    if(st.angFilter==='Anggaran Pengeluaran dan Realisasi' && b.type!=='Pengeluaran') return;
    if(st.angDept && bDept(b)!==st.angDept) return;
    let hit = 0;
    (e.lines||[]).forEach(l=>{
      const a = coaByCode(l.account); if(!a) return;
      if(b.type==='Penerimaan' && a.type==='Pendapatan') hit += (+l.credit||0)-(+l.debit||0);
      if(b.type==='Pengeluaran' && (a.type==='Biaya'||a.type==='Beban')) hit += (+l.debit||0)-(+l.credit||0);
    });
    if(Math.abs(hit)>0.005){ total += hit; n++; }
  });
  return {total, n};
}
function srAnggaranExport(){
  const p = srAngPeriod();
  return srAnggaranData(p).map(r=>({
    'Kode Kegiatan':r.code, 'Nama Kegiatan / Anggaran':r.name, 'Jenis':r.type,
    'Bidang / Departemen':r.dept||'—',
    'Pagu Anggaran':srRp(r.pagu), 'Realisasi':srRp(r.real),
    'Persentase':`${r.pct.toFixed(2)}%`, 'Sisa':srRp(r.sisa),
  }));
}

/* ---------- 9. DAFTAR ASET TETAP (AKTIVA TETAP) ---------- */
const SR_ASET_STATUS_DEFAULT = ['Semua','Aktif','Afkir/Tidak Digunakan','Rusak','Dijual','Hilang'];
Object.defineProperty(window, 'SR_ASET_STATUS', { get(){
  const m = (S.data && S.data.asset_statuses) ? S.data.asset_statuses.map(s=>s.name) : [];
  return m.length ? ['Semua', ...m] : SR_ASET_STATUS_DEFAULT;
}});
/* Akumulasi s/d akhir periode laporan, tetapi tidak boleh mendahului
   pembukuan: dibatasi pada bulan terakhir yang penyusutannya sudah diakui
   (Neraca Pembuka + jurnal depresiasi yang sudah diposting). Tanpa batas ini,
   laporan aset menampilkan penyusutan yang belum masuk Buku Besar. */
const srAsetYM = () => {
  const p = srPeriod(); const d = new Date(p.to);
  const akhir = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
  return akhir;   /* pembatasan per aset dilakukan lewat assetAsOfYM() */
};

function srAsetData(){
  const st = srState(), ym = srAsetYM();
  let rows = (S.data.assets||[]).slice();
  if(st.asetStatus && st.asetStatus!=='Semua') rows = rows.filter(a=>(a.status||'Aktif')===st.asetStatus);
  if(st.asetCat) rows = rows.filter(a=>a.category===st.asetCat);
  return rows.sort((a,b)=>(a.code||'').localeCompare(b.code||'')).map(a=>{
    const cost = +a.price||0;
    /* Posisi per aset: tidak melewati akhir periode maupun bulan yang
       penyusutannya sudah diakui pembukuan. */
    const ymA = assetAsOfYM(a, ym);
    const accum = accumUpTo(a, ymA);
    const book = bookValue(a, ymA);
    return {...a, cost, accum, book};
  });
}
const asetStatusChip = s => {
  const st = s||'Aktif';
  const c = st==='Aktif' ? 'background:#22C55E;color:#fff'
    : st==='Rusak' ? 'background:#F0A202;color:#fff'
    : /Afkir|Tidak Digunakan/i.test(st) ? 'background:#94A3B8;color:#fff'
    : st==='Dijual' ? 'background:#1257A6;color:#fff'
    : st==='Hilang' ? 'background:#C23333;color:#fff' : 'background:#E2E8F0;color:#475569';
  return `<span class="chip" style="${c}; font-weight:700">${esc(st)}</span>`;
};

function srDrawAset(){
  const st = srState();
  let rows = srAsetData();
  if(st.hideZero) rows = rows.filter(a=>!(srZero(a.cost) && srZero(a.book)));
  const showDep = st.detail;   // "Tampilkan Lebih Detail" memunculkan kolom penyusutan
  $('#srBody').innerHTML = rows.length ? rows.map(a=>`
    <tr>
      <td style="font-weight:700; white-space:nowrap">${esc(a.code)}</td>
      <td>${esc(a.name)}</td>
      <td class="muted" style="font-size:11.5px">${esc(a.location||'—')}</td>
      <td style="white-space:nowrap">${a.purchase_date?fmtD(a.purchase_date):'—'}</td>
      <td class="num">${srRp(a.cost)}</td>
      <td class="num" style="color:#C23333">${a.accum>0.005?`(${srRp(a.accum)})`:'—'}</td>
      <td class="num" style="font-weight:700">${srRp(a.book)}</td>
      <td style="text-align:center">${asetStatusChip(a.status)}</td>
      <td style="text-align:center"><button class="icon-btn sr-aset-view" data-code="${esc(a.code)}" title="Lihat detail">${IC.eye}</button></td>
    </tr>`).join('')
    : `<tr><td colspan="9" style="text-align:center; padding:30px; color:var(--muted)">Tidak ada aset dengan status ini.</td></tr>`;

  const tCost = rows.reduce((s,a)=>s+a.cost,0), tAcc = rows.reduce((s,a)=>s+a.accum,0), tBook = rows.reduce((s,a)=>s+a.book,0);
  $('#srBody').insertAdjacentHTML('beforeend', `
    <tr class="sr-grand">
      <td colspan="4" style="font-weight:800">JUMLAH (${rows.length} aset)</td>
      <td class="num" style="font-weight:800">${srRp(tCost)}</td>
      <td class="num" style="font-weight:800; color:#C23333">(${srRp(tAcc)})</td>
      <td class="num" style="font-weight:800">${srRp(tBook)}</td>
      <td colspan="2"></td>
    </tr>`);
  $$('.sr-aset-view').forEach(b=>b.addEventListener('click', ()=>openAsetDetail(b.dataset.code)));

  // Rekonsiliasi ISAK 35: register aset vs saldo akun aset tetap di buku besar
  const p = srPeriod();
  const D = srWith(p, ()=>frPosisiData(false));
  const tetapBruto = D.aset.filter(r=>!r.code.startsWith('11')).reduce((s,r)=>s+r.amt,0);
  const tetapNeto = tetapBruto - D.totKontra;
  const cocok = Math.abs(tBook - tetapNeto) < 1;
  if(cocok){
    $('#srReport').insertAdjacentHTML('beforeend',
      `<div class="sr-foot ok">✓ Nilai buku total ${srRp(tBook)} cocok dengan Aset Tetap neto pada Laporan Posisi Keuangan.
        <div style="font-weight:500; margin-top:4px; opacity:.85">Akumulasi penyusutan &amp; nilai buku dihitung s.d ${fmtD(p.to)} memakai metode dan masa manfaat tiap aset.</div></div>`);
  } else {
    // Jangan menutupi selisih — tampilkan terbuka. Ini menandakan register aset dan
    // saldo akun aset tetap di buku besar (dari Neraca Pembuka) belum sinkron.
    $('#srReport').insertAdjacentHTML('beforeend',
      `<div class="sr-foot bad">⚠ Register aset belum sinkron dengan buku besar.
        <div style="font-weight:500; margin-top:6px; opacity:.9">
          Harga perolehan menurut register aset: <b>${srRp(tCost)}</b><br>
          Saldo akun Aset Tetap (12xxx) menurut buku besar: <b>${srRp(tetapBruto)}</b> — selisih ${srRp(tCost-tetapBruto)}.<br>
          Nilai buku register: <b>${srRp(tBook)}</b> vs Aset Tetap neto di Neraca: <b>${srRp(tetapNeto)}</b>.
        </div>
        <div style="font-weight:500; margin-top:6px; opacity:.85">
          Sebagian aset tetap tercatat di buku besar (lewat Neraca Pembuka) tetapi belum dirinci di register aset ini,
          sehingga penyusutannya tidak dihitung. Lengkapi register aset agar setiap akun 12xxx punya rincian asetnya —
          register inilah yang menjadi dasar penyusutan dan nilai buku per aset.</div></div>`);
  }
}

/* Detail satu aset — dengan skedul penyusutan + export sendiri */
function openAsetDetail(code){
  const a = (S.data.assets||[]).find(x=>x.code===code); if(!a) return;
  const ym = srAsetYM();
  const ymA = assetAsOfYM(a, ym);
  const accum = accumUpTo(a, ymA), book = bookValue(a, ymA);
  const sch = isDepreciable(a) ? depSchedule(a) : [];
  const dl = (label, val) => `<div><span>${label}</span><b>${val}</b></div>`;
  const box = modal(`
    <div class="modal modal-lg" role="dialog" aria-modal="true" aria-label="Detail aset tetap">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:10px">AST</div>
        <div><h2>${esc(a.name)}</h2><div class="mh-sub">${esc(a.code)} · ${esc(a.category||'—')}</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="al-detail">
          ${dl('Kode', esc(a.code))}
          ${dl('Status', asetStatusChip(a.status))}
          ${dl('Kategori', esc(a.category||'—'))}
          ${dl('Kondisi', esc(a.condition||'—'))}
          ${dl('Sumber Perolehan', esc(a.source_type||'—'))}
          ${dl('Lokasi', esc(a.location||'—'))}
          ${dl('Tanggal Perolehan', a.purchase_date?fmtD(a.purchase_date):'—')}
          ${dl('Harga Perolehan', srRp(+a.price||0))}
          ${dl('Nilai Residu', srRp(+a.residual||0))}
          ${dl('Masa Manfaat', a.life?`${a.life} tahun`:'—')}
          ${dl('Metode Penyusutan', esc(a.method||(a.no_dep?'Tidak disusutkan':'—')))}
          ${dl('Mulai Penyusutan', depStartOf(a)?esc(depStartOf(a)):'—')}
          ${dl('Akumulasi Penyusutan', `<span style="color:#C23333">${srRp(accum)}</span>`)}
          ${dl('Nilai Buku', `<b style="color:var(--navy)">${srRp(book)}</b>`)}
          ${dl('Nomor Legal/SK', esc(a.legal_number||'—'))}
          ${a.description?`<div style="grid-column:1/-1"><span>Keterangan</span><b style="font-weight:500">${esc(a.description)}</b></div>`:''}
        </div>
        <div class="set-sect" style="margin-top:16px; font-size:13px">${IC.coa} Akun Terkait</div>
        <div class="al-detail">
          ${dl('Akun Aset', esc(a.asset_account||'—'))}
          ${dl('Akun Akum. Penyusutan', esc(a.accum_dep_account||'—'))}
          ${dl('Akun Beban Penyusutan', esc(a.dep_expense_account||'—'))}
        </div>
        ${sch.length ? `<div class="set-sect" style="margin-top:16px; font-size:13px">${IC.report} Skedul Penyusutan (per tahun)</div>
          <div class="table-wrap"><table class="data mini-table">
            <thead><tr><th>Tahun</th><th class="num">Nilai Awal</th><th class="num">Penyusutan</th><th class="num">Akumulasi</th><th class="num">Nilai Buku</th></tr></thead>
            <tbody>${sch.map(r=>`<tr>
              <td>Tahun ${r.year}</td>
              <td class="num">${srRp(r.bvStart)}</td>
              <td class="num" style="color:#C23333">${srRp(r.dep)}</td>
              <td class="num">${srRp(r.accum)}</td>
              <td class="num" style="font-weight:700">${srRp(r.bv)}</td>
            </tr>`).join('')}</tbody>
          </table></div>` : `<div class="muted" style="font-size:12.5px; margin-top:12px">Aset ini tidak disusutkan (mis. Tanah).</div>`}
      </div>
      <div class="modal-foot">
        <span style="flex:1"></span>
        <button class="btn btn-sm" id="asetXls" style="background:#22A565; color:#fff">${IC.download} Export Excel</button>
        <button class="btn btn-sm" id="asetPdf" style="background:#22A565; color:#fff; margin-left:8px">${IC.download} Export PDF</button>
        <button class="btn btn-ghost" id="asetClose" style="margin-left:8px">Tutup</button>
      </div>
    </div>`);
  box.el.querySelector('#asetClose').addEventListener('click', box.close);
  box.el.querySelector('#asetXls').addEventListener('click', ()=>exportAsetDetailExcel(a));
  box.el.querySelector('#asetPdf').addEventListener('click', ()=>exportAsetDetailPdf(a));
  logAudit({table:'assets', module:'Sentral Laporan', activity:'EXPORT', label:`Lihat detail aset ${a.code}`});
}

function srAsetExport(){
  return srAsetData().map(a=>({
    'Kode':a.code, 'Nama Aset':a.name, 'Kategori':a.category||'', 'Lokasi':a.location||'',
    'Tanggal Perolehan': a.purchase_date?fmtD(a.purchase_date):'',
    'Harga Perolehan':srRp(a.cost), 'Akumulasi Penyusutan':srRp(a.accum),
    'Nilai Buku':srRp(a.book), 'Status':a.status||'Aktif',
  }));
}
async function exportAsetDetailExcel(a){
  const cap = captureModal(openAsetDetail, (a && a.code) ? a.code : a);
  await exportModalXls(cap, 'aset-tetap', 'Detail Aset');
}
function exportAsetDetailPdf(a){
  const cap = captureModal(openAsetDetail, (a && a.code) ? a.code : a);
  exportModalPdf(cap, 'aset-tetap');
}

/* ---------- 10. BUKU KAS/BANK ---------- */
/* Sama persis dengan Buku Besar, tetapi HANYA untuk akun Kas & Bank
   (11101-11104 via cashBankAccounts()). Angkanya diturunkan dari mesin
   yang sama (srBukuBesarData), sehingga Buku Kas/Bank tidak mungkin
   berbeda dari Buku Besar untuk akun yang sama. */
function srKasBankData(period){
  const kasKode = new Set(cashBankAccounts().map(a=>a.code));
  return srBukuBesarData(period).filter(a=>kasKode.has(a.code));
}
function srDrawKasBank(){
  const st = srState(), p = srPeriod();
  let data = srKasBankData(p);
  if(st.kbAcct) data = data.filter(a=>a.code===st.kbAcct);
  data = data.filter(a=>!(st.hideZero && srZero(a.awal) && !a.rows.length));
  const sgn = v => v<0 ? `(${srRp(-v)})` : srRp(v);
  $('#srBody').innerHTML = data.length ? data.map(a=>`
    <div class="bb-acc">
      <div class="bb-head">
        <span>Akun: ${esc(a.code)} - ${esc(a.name)}</span>
        <span class="bb-awal">Saldo Awal: ${sgn(a.awal)}</span>
      </div>
      <div class="table-wrap"><table class="data sr-table">
        <thead><tr>
          <th style="width:110px">Tanggal</th><th style="width:150px">Ref</th><th>Keterangan</th>
          <th class="num" style="width:130px">Debit</th>
          <th class="num" style="width:130px">Kredit</th>
          <th class="num" style="width:140px">Saldo</th>
        </tr></thead>
        <tbody>
          ${a.rows.length ? a.rows.map(l=>`<tr>
            <td style="white-space:nowrap">${fmtD(l.date)}</td>
            <td style="font-weight:700">${esc(l.no||'—')}</td>
            <td>${esc(l.desc)}</td>
            <td class="num">${l.debit>0.005?`<span style="color:#0E8A60">${srRp(l.debit)}</span>`:''}</td>
            <td class="num">${l.credit>0.005?`<span style="color:#C23333">${srRp(l.credit)}</span>`:''}</td>
            <td class="num" style="font-weight:700">${sgn(l.saldo)}</td>
          </tr>`).join('')
          : `<tr><td colspan="6" style="text-align:center; padding:18px; color:var(--muted)">Tidak ada mutasi pada periode ini.</td></tr>`}
          <tr class="sr-total">
            <td colspan="3" style="font-weight:800">JUMLAH MUTASI &amp; SALDO AKHIR</td>
            <td class="num" style="font-weight:800; color:#0E8A60">${srRp(a.totD)}</td>
            <td class="num" style="font-weight:800; color:#C23333">${srRp(a.totK)}</td>
            <td class="num" style="font-weight:800">${sgn(a.akhir)}</td>
          </tr>
        </tbody>
      </table></div>
    </div>`).join('')
    : `<div style="text-align:center; padding:36px; color:var(--muted)">Tidak ada akun kas/bank dengan saldo atau mutasi pada periode ini.</div>`;

  /* Rekonsiliasi ke Buku Besar (sumber paling langsung) dan ke Laporan Posisi Keuangan.
     Buku Kas/Bank memakai mesin yang sama dengan Buku Besar, jadi keduanya wajib identik.
     Total kas juga harus sama dengan saldo akun 111xx pada Laporan Posisi Keuangan. */
  const semua = srKasBankData(p);
  const totSemua = semua.reduce((s,a)=>s+a.akhir,0);
  const kasKode = new Set(cashBankAccounts().map(a=>a.code));
  const bb = srBukuBesarData(p).filter(a=>kasKode.has(a.code));
  const totBB = bb.reduce((s,a)=>s+a.akhir,0);
  const D = srWith(p, ()=>frPosisiData(false));
  const totPos = D.aset.filter(r=>kasKode.has(r.code)).reduce((s,r)=>s+r.amt,0);
  const cocokBB = Math.abs(totSemua - totBB) < 1;
  const cocokPos = Math.abs(totSemua - totPos) < 1;
  const cocok = cocokBB && cocokPos;
  $('#srReport').insertAdjacentHTML('beforeend',
    `<div class="sr-foot ${cocok?'ok':'bad'}">${cocok
      ? `✓ Total saldo akhir kas &amp; bank ${srRp(totSemua)} cocok dengan Buku Besar dan dengan saldo Kas &amp; Setara Kas pada Laporan Posisi Keuangan.`
      : `⚠ Total kas &amp; bank ${srRp(totSemua)} — Buku Besar ${srRp(totBB)}${cocokBB?'':' (BEDA)'}, Posisi Keuangan ${srRp(totPos)}${cocokPos?'':' (BEDA)'}.`}
      <div style="font-weight:500; margin-top:4px; opacity:.85">Menampilkan akun kas &amp; setara kas (${cashBankAccounts().map(a=>a.code).join(', ')}). Angka diturunkan dari mesin yang sama dengan Buku Besar, sehingga tidak mungkin berbeda dengan Buku Besar Kas dan Bank.</div></div>`);
}
function srKasBankExport(){
  const st = srState(), p = srPeriod();
  let data = srKasBankData(p);
  if(st.kbAcct) data = data.filter(a=>a.code===st.kbAcct);
  const out = [];
  data.forEach(a=>{
    out.push({'Akun':`${a.code} - ${a.name}`, 'Tanggal':'', 'Ref':'', 'Keterangan':'Saldo Awal',
      'Debit':'', 'Kredit':'', 'Saldo':srRp(a.awal)});
    a.rows.forEach(l=>out.push({'Akun':a.code, 'Tanggal':fmtD(l.date), 'Ref':l.no||'',
      'Keterangan':l.desc, 'Debit':l.debit>0.005?srRp(l.debit):'',
      'Kredit':l.credit>0.005?srRp(l.credit):'', 'Saldo':srRp(l.saldo)}));
    out.push({'Akun':a.code, 'Tanggal':'', 'Ref':'', 'Keterangan':'Saldo Akhir',
      'Debit':srRp(a.totD), 'Kredit':srRp(a.totK), 'Saldo':srRp(a.akhir)});
  });
  return out;
}

/* ---------- 7. NERACA PERCOBAAN ---------- */
function srDrawNeracaPercobaan(){
  const st = srState(), p = srPeriod();
  const rows = srTbWith(p, trialBalanceRows)
    .filter(r=>!(st.hideZero && srZero(r.saD+r.saK+r.mutD+r.mutK+r.akD+r.akK)));
  const t = tbTotals(rows);
  const n = v => v>0.005 ? srRp(v) : '';
  $('#srBody').innerHTML = rows.length ? rows.map(r=>`
    <tr>
      <td><code style="font-size:11.5px">${esc(r.code)}</code></td>
      <td>${esc(r.name)}</td>
      <td><span class="chip" style="${tbChipStyle(r.kategori)}; font-size:10px">${esc(r.kategori)}</span></td>
      <td class="num">${n(r.saD)}</td><td class="num">${n(r.saK)}</td>
      <td class="num" style="color:#0E8A60">${n(r.mutD)}</td><td class="num" style="color:#C23333">${n(r.mutK)}</td>
      <td class="num" style="font-weight:700">${n(r.akD)}</td><td class="num" style="font-weight:700">${n(r.akK)}</td>
    </tr>`).join('')
    : `<tr><td colspan="9" style="text-align:center; padding:30px; color:var(--muted)">Tidak ada akun dengan saldo atau mutasi pada periode ini.</td></tr>`;
  $('#srBody').insertAdjacentHTML('beforeend', `
    <tr class="sr-grand">
      <td colspan="3" style="font-weight:800">JUMLAH</td>
      <td class="num" style="font-weight:800">${srRp(t.saD)}</td><td class="num" style="font-weight:800">${srRp(t.saK)}</td>
      <td class="num" style="font-weight:800">${srRp(t.mutD)}</td><td class="num" style="font-weight:800">${srRp(t.mutK)}</td>
      <td class="num" style="font-weight:800">${srRp(t.akD)}</td><td class="num" style="font-weight:800">${srRp(t.akK)}</td>
    </tr>`);
  const ok = t.balanced;
  $('#srReport').insertAdjacentHTML('beforeend',
    `<div class="sr-foot ${ok?'ok':'bad'}">${ok
      ? `✓ Seimbang pada ketiga pasang kolom — Saldo Awal ${srRp(t.saD)} = ${srRp(t.saK)} · Mutasi ${srRp(t.mutD)} = ${srRp(t.mutK)} · Saldo Akhir ${srRp(t.akD)} = ${srRp(t.akK)}`
      : `✗ Tidak seimbang — selisih saldo akhir ${srRp(t.akD-t.akK)}`}</div>`);
}
