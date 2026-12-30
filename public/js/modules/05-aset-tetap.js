/* Ecclivion — 05-aset-tetap.js
   Aset Tetap, Depresiasi & Jurnalnya
   Bagian dari app.js yang dipecah per modul. Urutan pemuatan
   ditentukan di index.html dan tidak boleh diubah. */
"use strict";
/* ============================================================
   ASET TETAP, DEPRESIASI & JURNAL
   ============================================================ */
const ASSET_CAT_DEFAULT = ['Tanah','Gedung dan Bangunan','Kenderaan Bermotor','Peralatan Kantor','Furniture'];
Object.defineProperty(window, 'ASSET_CATS', { get(){
  const m = (S.data && S.data.asset_categories) ? S.data.asset_categories.filter(c=>c.active!==false).map(c=>c.name) : [];
  return m.length ? m : ASSET_CAT_DEFAULT;
}});
const SOURCE_TYPES = ['Pembelian','Hibah/Sumbangan','Pembangunan Sendiri','Bantuan Sinode','Lainnya'];
const CONDITIONS   = ['Baik','Rusak Ringan','Rusak Berat'];
const ASSET_STATUS_DEFAULT = ['Aktif','Afkir/Tidak Digunakan','Rusak','Dijual','Hilang'];
Object.defineProperty(window, 'ASSET_STATUS', { get(){
  const m = (S.data && S.data.asset_statuses) ? S.data.asset_statuses.filter(s=>s.active!==false).map(s=>s.name) : [];
  return m.length ? m : ASSET_STATUS_DEFAULT;
}});
/* Umur penyusutan mengikuti kelompok harta berwujud dalam peraturan
   perpajakan Indonesia (PMK tentang penyusutan harta berwujud):
     Kelompok 1  =  4 tahun   · Kelompok 2  =  8 tahun
     Kelompok 3  = 10 tahun   · Kelompok 4  = 20 tahun (bangunan permanen) */
const LIFE_OPTS = [
  {n:4,  label:'4 tahun — Kelompok 1 (peralatan & perabot)'},
  {n:8,  label:'8 tahun — Kelompok 2 (kendaraan, mesin ringan)'},
  {n:10, label:'10 tahun — Kelompok 3 (mesin berat)'},
  {n:20, label:'20 tahun — Kelompok 4 (bangunan permanen)'}
];
const DEP_METHODS  = ['Straight Line','Double Declining'];

const fmtRp  = n => 'Rp ' + Math.round(+n||0).toLocaleString('id-ID');
const curYM  = () => `${TODAY.getFullYear()}-${String(TODAY.getMonth()+1).padStart(2,'0')}`;
const ymIdx  = ym => { const [y,m]=ym.split('-').map(Number); return y*12+(m-1); };
const ymName = ym => { const [y,m]=ym.split('-').map(Number);
  return new Date(y, m-1, 1).toLocaleDateString('id-ID',{month:'long', year:'numeric'}); };
const ymLastDate = ym => { const [y,m]=ym.split('-').map(Number);
  return new Date(y, m, 0).toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric'}); };

const apiAssetAdd    = a => apiCall('/api/assets','POST',a);
const apiAssetSave   = a => apiCall(`/api/assets/${encodeURIComponent(a.code)}`,'PUT',a);
const apiAssetDelete = c => apiCall(`/api/assets/${encodeURIComponent(c)}`,'DELETE');

const isDepreciable = a => !!a.life && !a.no_dep && a.category!=='Tanah' && !!depStartOf(a);

/* ------------------------------------------------------------
   AWAL PENYUSUTAN
   Penyusutan berjalan sejak bulan perolehan aset — bukan sejak
   Tanggal Neraca Pembuka. Aset yang dibeli jauh sebelum sistem
   dipakai tetap membawa akumulasi penyusutan berjalan, sehingga
   nilai bukunya wajar sejak hari pertama input.
   ------------------------------------------------------------ */
function depStartOf(a){
  if(!a) return '';
  /* Bulan perolehan selalu menjadi acuan. Data aset lama menyimpan dep_start
     yang terlanjur dipaksa ke bulan Neraca Pembuka, sehingga akumulasi
     penyusutannya nol; nilai itu diabaikan bila tanggal pembelian tersedia. */
  if(a.purchase_date) return String(a.purchase_date).slice(0,7);
  return (a.dep_start && /^\d{4}-\d{2}$/.test(a.dep_start)) ? a.dep_start : '';
}
/* Bulan Neraca Pembuka — bulan pertama yang dijurnal oleh sistem */
const obMonth = () => (typeof obDateSet === 'function' ? obDateSet() : '2026-01-01').slice(0,7);
/* Bulan terakhir yang masuk akumulasi awal: bulan yang tanggal akhirnya jatuh
   SEBELUM Tanggal Neraca Pembuka. Beban penyusutan dicatat per akhir bulan,
   sehingga bulan yang berakhir pada atau sesudah tanggal neraca pembuka
   menjadi bagian jurnal penyusutan sistem — bukan akumulasi awal.
   Dengan begitu tidak ada bulan yang terhitung dua kali maupun terlewat. */
function obAccumThroughMonth(){
  const obd = (typeof obDateSet === 'function' ? obDateSet() : '2026-01-01');
  let [y, m] = obMonth().split('-').map(Number);
  const akhirBulan = (yy, mm) => isoDate(new Date(yy, mm, 0));
  /* mundur satu bulan bila akhir bulan neraca pembuka tidak lagi < tanggal OB */
  if(!(akhirBulan(y, m) < obd)){ m -= 1; if(m === 0){ m = 12; y -= 1; } }
  return `${y}-${String(m).padStart(2,'0')}`;
}
/* Akumulasi penyusutan yang sudah berjalan sampai Tanggal Neraca Pembuka.
   Inilah angka yang menjadi saldo awal akun Akumulasi Penyusutan. */
const accumAtOb = a => accumUpTo(a, obAccumThroughMonth());

/* ------------------------------------------------------------
   AKUMULASI YANG DIAKUI DI PEMBUKUAN
   Akumulasi penyusutan tidak boleh mendahului pembukuan. Setelah
   Neraca Pembuka, beban penyusutan baru menambah akumulasi ketika
   jurnal depresiasi bulan bersangkutan benar-benar diposting.
   Tanpa aturan ini, register aset menampilkan penyusutan bulan
   yang belum dijurnal sehingga tidak cocok dengan Neraca dan
   Buku Besar.
   ------------------------------------------------------------ */
/* Jurnal penyusutan tersimpan per aset per bulan. Data versi lama menyimpan
   satu jurnal gabungan per bulan ({ym, status:'Posted', lines:[…]}); bentuk itu
   dipecah menjadi jurnal per aset saat pertama dibaca, agar akumulasi yang
   sudah diakui tidak hilang. */
function depJournals(){
  const arr = (S.data.dep_journals ||= []);
  if(arr.some(j => j && j.lines && !j.asset_code)){
    const baru = [];
    let urut = 0;
    arr.slice().sort((a,b)=>String(a.ym).localeCompare(String(b.ym))).forEach(j=>{
      if(j.asset_code){ baru.push(j); return; }
      (j.lines||[]).forEach(l=>{
        const a = (S.data.assets||[]).find(x=>x.code===l.code) || {};
        baru.push({ no:`JRN-DEP-${String(++urut).padStart(4,'0')}`,
          asset_code:l.code, asset_name:a.name||l.code, ym:j.ym,
          date:j.date || ymLastDate(j.ym), amount:+l.amount||0,
          expense_account:l.debit_account, accum_account:l.credit_account,
          desc:`Biaya penyusutan ${ymName(j.ym)} – ${a.name||l.code}`,
          status:'Sudah Dijurnal', posted_at:j.posted_at||null, posted_by:j.posted_by||null });
      });
    });
    S.data.dep_journals = baru;
    try{ if(typeof syncCollections==='function') syncCollections(); }catch(e){}
    return S.data.dep_journals;
  }
  return arr;
}
/* accumRecognized / bookRecognized / depRecognizedThrough didefinisikan
   di blok JURNAL DEPRESIASI (per aset, per bulan) di bawah berkas ini. */

/* Posisi aset untuk laporan: tidak boleh melewati akhir periode laporan
   maupun bulan yang penyusutannya sudah diakui pembukuan. */
function assetAsOfYM(a, akhirPeriode){
  const diakui = depRecognizedThrough(a);
  return (akhirPeriode && akhirPeriode < diakui) ? akhirPeriode : diakui;
}
/* Kompatibilitas: bulan pengakuan terjauh di antara seluruh aset —
   dipakai judul posisi pada daftar aset dan laporan. */
function depRecognizedThroughMonth(){
  const aset = (S.data.assets||[]).filter(isDepreciable);
  return aset.reduce((m,a)=>{ const x = depRecognizedThrough(a); return x > m ? x : m; },
    obAccumThroughMonth());
}

/* ---------- Mesin penyusutan ---------- */
function depSchedule(a){
  const cost=+a.price||0, res=+a.residual||0, n=+a.life||0;
  const rows=[]; let bv=cost;
  for(let k=1; k<=n; k++){
    if(bv-res<=0.005){ break; }
    let dep = a.method==='Double Declining'
      ? Math.min(bv*(2/n), bv-res)
      : Math.min((cost-res)/n, bv-res);
    if(a.method==='Double Declining' && k===n) dep = bv-res;   // tahun terakhir: habiskan ke residu
    const start=bv; bv-=dep;
    rows.push({year:k, bvStart:start, dep, accum:cost-bv, bv});
  }
  return rows;
}
function monthlyDepAt(a, ym){                   // beban penyusutan pada bulan tertentu
  if(!isDepreciable(a)) return 0;
  const idx = ymIdx(ym) - ymIdx(depStartOf(a));
  if(idx<0) return 0;
  const sch = depSchedule(a), k = Math.floor(idx/12);
  return k < sch.length ? sch[k].dep/12 : 0;
}
function accumUpTo(a, ym){                      // akumulasi s/d & termasuk bulan ym
  if(!isDepreciable(a)) return 0;
  const idx = ymIdx(ym) - ymIdx(depStartOf(a));
  if(idx<0) return 0;
  const sch = depSchedule(a);
  let acc=0;
  for(let i=0;i<=idx;i++){
    const k=Math.floor(i/12);
    if(k>=sch.length) break;
    acc += sch[k].dep/12;
  }
  return Math.min(acc, (+a.price||0)-(+a.residual||0));
}
function bookValue(a, ym){
  if(ym === undefined) ym = depRecognizedThrough(a);   /* posisi pembukuan aset ini */
  if(a.no_dep && a.book_override!=null) return +a.book_override;
  return (+a.price||0) - accumUpTo(a, ym);
}

/* ---------- Tautan akun ke Chart of Accounts ---------- */
function coaByCode(code){ return (S.data.accounts||[]).find(x=>x.code===code); }
function coaLink(code){
  if(!code) return '<span class="muted">— belum diatur —</span>';
  const a = coaByCode(code);
  return `<a href="#" class="coa-link" data-code="${esc(code)}" title="Buka di Chart of Accounts">
    <b>${esc(code)}</b>${a?' — '+esc(a.name):''}</a>`;
}
function wireCoaLinks(root){
  (root.querySelectorAll ? root : document).querySelectorAll('.coa-link[data-code]').forEach(el=>{
    el.addEventListener('click', e=>{
      e.preventDefault();
      S.coa = {q: el.dataset.code, type:'', cls:''};
      document.querySelector('.modal-overlay')?.remove();
      location.hash = '#/coa';
    });
  });
}
function coaPickerField(name, label, value, filter){
  const opts = (S.data.accounts||[]).filter(a=>a.classification==='Detail' && (!filter || filter(a)));
  const cur = value ? coaByCode(value) : null;
  return `<div class="f-item"><label for="f_${name}">${label}</label>
    <input id="f_${name}" name="${name}" list="dl_${name}" placeholder="Cari akun…" autocomplete="off"
      value="${cur?esc(cur.code+' — '+cur.name):(value?esc(value):'')}">
    <datalist id="dl_${name}">${opts.map(a=>`<option value="${esc(a.code+' — '+a.name)}"></option>`).join('')}</datalist>
  </div>`;
}
const parseCoa = v => { const m=(v||'').trim().match(/^(\d{3,10})/); return m && coaByCode(m[1]) ? m[1] : null; };

/* ============================================================
   DAFTAR ASET TETAP
   ============================================================ */
function renderAssets(){
  S.aset = S.aset || {q:'', cat:'', status:''};
  const canManageAsset = hasPerm('manage_asset') || hasPerm('create_asset');
  $('#content').innerHTML = `
    <div class="toolbar">
      <div class="search-wrap">${IC.search}
        <input class="search-input" id="asQ" type="search" placeholder="Cari kode, nama, lokasi, atau nomor legalitas…" value="${esc(S.aset.q)}" aria-label="Cari aset">
      </div>
      <select class="mini" id="asCat" aria-label="Filter kategori">
        <option value="">Semua Kategori</option>
        ${fOptionTags(ASSET_CATS, (S.data.assets||[]).map(a=>a.category), S.aset.cat)}
      </select>
      <select class="mini" id="asStatus" aria-label="Filter status">
        <option value="">Semua Status</option>
        ${fOptionTags(ASSET_STATUS, (S.data.assets||[]).map(a=>a.status), S.aset.status)}
      </select>
      ${fResetBtn('asReset', ['q','cat','status'].filter(k=>String(S.aset[k]||'').trim()).length)}
      <button class="btn btn-ghost" id="asPdf" style="margin-left:auto" title="Unduh daftar aset tetap sebagai PDF (sesuai filter aktif)">${IC.download} PDF</button>
      <button class="btn btn-ghost" id="asXls" title="Unduh daftar aset tetap sebagai Excel (sesuai filter aktif)">${IC.download} Excel</button>
      <button class="btn btn-gold" id="asAdd" ${canManageAsset?'':'disabled'}>${IC.plus} Tambah Aset Tetap</button>
    </div>
    <div class="card table-card">
      <div class="table-wrap">
        <table class="data">
          <thead><tr>
            <th>Aset</th><th>Kategori</th><th>Lokasi</th>
            <th title="Dokumen PDF legalitas — klik untuk melihat">Dokumen Legalitas</th>
            <th>Tgl Pembelian</th>
            <th style="text-align:right">Harga Pembelian</th>
            <th style="text-align:right" title="Akumulasi penyusutan yang sudah diakui pembukuan: saldo awal Neraca Pembuka ditambah bulan yang jurnal depresiasinya sudah diposting">Akum. Penyusutan</th>
            <th style="text-align:right">Nilai Buku</th>
            <th>Kondisi</th><th>Status</th><th style="width:90px"></th>
          </tr></thead>
          <tbody id="asBody"></tbody>
        </table>
      </div>
      <div class="table-foot"><span id="asInfo"></span></div>
    </div>`;
  $('#asReset')?.addEventListener('click', ()=>{
    Object.assign(S.aset, { q:'', cat:'', status:'', page:1 }); renderAssets(); });
  $('#asQ').addEventListener('input', e=>{ S.aset.q=e.target.value; drawAssetTable(); });
  $('#asCat').addEventListener('change', e=>{ S.aset.cat=e.target.value; drawAssetTable(); });
  $('#asAdd').addEventListener('click', (e)=>{ if(!canManageAsset || e.currentTarget.disabled) return; openAssetForm(null); });
  $('#asPdf').addEventListener('click', exportAssetsPdf);
  $('#asXls').addEventListener('click', exportAssetsExcel);
  drawAssetTable();
}

function assetRows(){
  const q = S.aset.q.trim().toLowerCase();
  return (S.data.assets||[]).filter(a=>{
    if(!fEq(a.category, S.aset.cat)) return false;
    if(!fEq(a.status, S.aset.status)) return false;
    if(q && ![a.code,a.name,a.location,a.legal_number,a.description].some(v=>(v||'').toLowerCase().includes(q))) return false;
    return true;
  }).sort((x,y)=>x.code.localeCompare(y.code));
}

/* Nama berkas dipendekkan agar kolom tetap rapi, ekstensi dipertahankan */
function potongNama(nama, maks = 18){
  const t = String(nama || '').trim();
  if(!t) return '';
  if(t.length <= maks) return t;
  const titik = t.lastIndexOf('.');
  const ext = titik > 0 ? t.slice(titik) : '';
  return t.slice(0, Math.max(4, maks - ext.length - 1)) + '…' + ext;
}

function drawAssetTable(){
  const rows = assetRows();
  const canManageAsset = hasPerm('manage_asset') || hasPerm('create_asset');
  $('#asBody').innerHTML = rows.length ? rows.map(a=>`
    <tr data-code="${esc(a.code)}" tabindex="0">
      <td><div class="cell-name">
        ${a.photo?`<div class="avatar-s has-photo klik-gambar" data-gambar="${esc(a.photo)}" data-judul="${esc(a.name)}"
             role="button" tabindex="0" title="Klik untuk melihat foto"><img src="${esc(a.photo)}" alt="Foto ${esc(a.name)}"></div>`
          :`<div class="avatar-s" style="background:${avColor(a.name)}">${esc(initials(a.name))}</div>`}
        <div><div class="nm">${esc(a.name)}</div><div class="no">${esc(a.code)}</div></div>
      </div></td>
      <td>${esc(a.category)}</td>
      <td class="muted">${esc(a.location||'—')}</td>
      <td>${a.legal_doc
        ? `<button class="doc-link" data-pdf="${esc(a.legal_doc)}"
             data-judul="Dokumen Legalitas — ${esc(a.name)}"
             data-nama="${esc(a.legal_doc_name||('legalitas-'+a.code+'.pdf'))}"
             title="Klik untuk melihat ${esc(a.legal_doc_name||'dokumen PDF')}">${IC.report||IC.eye||''}
             ${esc(potongNama(a.legal_doc_name) || 'Lihat PDF')}</button>`
        : (a.legal_number
            ? `<span class="muted" style="font-size:12px" title="Nomor legalitas tercatat, dokumen PDF belum diunggah">${esc(a.legal_number)}</span>`
            : '<span class="muted">—</span>')}</td>
      <td style="white-space:nowrap">${fmtD(a.purchase_date)}</td>
      <td style="text-align:right; white-space:nowrap">${fmtRp(a.price)}</td>
      <td style="text-align:right; white-space:nowrap">${isDepreciable(a)?fmtRp(accumRecognized(a)):'<span class="muted">—</span>'}</td>
      <td style="text-align:right; white-space:nowrap"><b>${fmtRp(bookRecognized(a))}</b>${isDepreciable(a)?'':' <span class="muted" title="Tidak disusutkan">•</span>'}</td>
      <td><span class="badge ${a.condition==='Baik'?'aktif':(a.condition==='Rusak Ringan'?'pindah':'meninggal')}">${esc(a.condition)}</span></td>
      <td><span class="badge ${a.status==='Aktif'?'aktif':'meninggal'}">${esc(a.status)}</span></td>
      <td class="row-act" style="text-align:right">
        <button class="icon-btn as-edit" data-code="${esc(a.code)}" title="Ubah" aria-label="Ubah aset" ${canManageAsset?'':'disabled'}>${IC.edit}</button>
        <button class="icon-btn danger as-del" data-code="${esc(a.code)}" title="Hapus" aria-label="Hapus aset" ${canManageAsset?'':'disabled'}>✕</button>
      </td>
    </tr>`).join('') : `<tr><td colspan="11" style="text-align:center;padding:34px;color:var(--muted)">Belum ada aset. Klik "Tambah Aset Tetap" untuk memulai.</td></tr>`;
  const tot = rows.reduce((s,a)=>s+(+a.price||0),0), bv = rows.reduce((s,a)=>s+bookRecognized(a),0);
  const akum = rows.reduce((s,a)=>s+accumRecognized(a),0);
  $('#asInfo').innerHTML = `${fmtN(rows.length)} aset · Total perolehan <b>${fmtRp(tot)}</b>`
    + ` · Akum. penyusutan s/d ${ymName(depRecognizedThroughMonth())} <b>${fmtRp(akum)}</b>`
    + ` · Total nilai buku <b>${fmtRp(bv)}</b>`
    + ` <span class="muted">(posisi pembukuan — bertambah setelah jurnal depresiasi diposting)</span>`;
  $$('.as-edit').forEach(b=>b.addEventListener('click', e=>{ e.stopPropagation();
    openAssetForm(S.data.assets.find(a=>a.code===b.dataset.code)); }));
  $$('.as-del').forEach(b=>b.addEventListener('click', async e=>{ e.stopPropagation();
    const a = S.data.assets.find(x=>x.code===b.dataset.code);
    if(!confirm(`Hapus aset ${a.code} — ${a.name}?`)) return;
    try{
      await apiAssetDelete(a.code);
      S.data.assets = S.data.assets.filter(x=>x.code!==a.code);
      toast('Aset dihapus'); drawAssetTable();
    }catch(err){ Swal.fire(err.message); }
  }));
  $$('#asBody tr[data-code]').forEach(tr=>tr.addEventListener('click', ()=>{
    openAssetForm(S.data.assets.find(a=>a.code===tr.dataset.code));
  }));
}

/* ---------- Form Tambah/Ubah Aset Tetap (field sesuai desain) ---------- */
function openAssetForm(item){
  const isNew = !item;
  if (isNew && !hasPerm('manage_asset') && !hasPerm('create_asset')) {
    Swal.fire('Anda tidak memiliki izin untuk menambah aset tetap.');
    return;
  }
  const v = item || {code:'', name:'', category:'', source_type:'', location:'',
    purchase_date:'', price:'', residual:0, life:'', dep_start:'', method:'Straight Line',
    condition:'', status:'Aktif', photo:null, legal_number:'', legal_doc_name:null, legal_doc:null,
    description:'', asset_account:'', dep_expense_account:'', accum_dep_account:'',
    no_dep:false, book_override:null};
  const box = modal(`
    <div class="modal lg" role="dialog" aria-modal="true" aria-label="${isNew?'Tambah':'Ubah'} aset tetap">
      <div class="modal-head">
        <div class="avatar-l ${v.photo?'has-photo':''}" id="asPhPrev">${v.photo?`<img src="${esc(v.photo)}" alt="Foto aset">`:(isNew?'+':esc(initials(v.name)))}</div>
        <div><h2>${isNew?'Form Tambah Aset Tetap':'Ubah Aset Tetap'}</h2>
        <div class="mh-sub">${isNew?'Register aset tetap gereja':esc(v.code)+' · '+esc(v.category||'')}</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="form-grid">
          ${fInput('code','Kode Aset *', v.code)}
          ${fInput('name','Nama Aset *', v.name)}
          <div class="f-item"><label for="f_category">Kategori *</label>
            <select id="f_category" name="category">
              <option value="">— Pilih Kategori —</option>
              ${[...new Set([...ASSET_CATS, ...(v.category?[v.category]:[])])].map(c=>`<option ${v.category===c?'selected':''}>${esc(c)}</option>`).join('')}
            </select>
            <datalist id="asCatList">${ASSET_CATS.map(c=>`<option value="${esc(c)}"></option>`).join('')}</datalist>
          </div>
          ${fSelect('source_type','Jenis Sumber *', v.source_type||'', ['',...SOURCE_TYPES])}
          ${fInput('location','Lokasi', v.location||'')}
          ${fInput('purchase_date','Tanggal Pembelian *', v.purchase_date||'', 'date')}
          ${fInput('price','Harga Pembelian *', v.price??'', 'number')}
          <div class="f-item"><label for="f_book">Nilai Buku</label>
            <input id="f_book" name="book" type="number" ${v.no_dep?'':'disabled'} value="${v.no_dep&&v.book_override!=null?esc(v.book_override):''}" placeholder="dihitung otomatis">
            <div class="f-hint">Akan dihitung otomatis berdasarkan penyusutan (hanya dapat diubah jika penyusutan berhenti).</div>
          </div>
          ${fInput('residual','Nilai Residu', v.residual??0, 'number')}
          <div class="f-item"><label for="f_life">Umur Penyusutan (tahun)</label>
            <select id="f_life" name="life"><option value="">Pilih Umur Penyusutan</option>
              ${LIFE_OPTS.map(o=>`<option value="${o.n}" ${+v.life===o.n?'selected':''}>${esc(o.label)}</option>`).join('')}
              ${v.life && !LIFE_OPTS.some(o=>o.n===+v.life) ? `<option value="${+v.life}" selected>${+v.life} tahun — data lama</option>` : ''}
            </select>
            <div class="f-hint">Mengikuti kelompok harta berwujud peraturan perpajakan Indonesia.</div>
          </div>
          <div class="f-item"><label for="f_dep_start">Perhitungan Penyusutan Dimulai</label>
            <input id="f_dep_start" name="dep_start" type="month" value="${esc(depStartOf(v))}" disabled>
            <div class="f-hint">Mengikuti bulan pembelian aset. Untuk aset lama, penyusutan yang sudah berjalan
              sampai ${fmtD(obDateSet())} dihitung otomatis sebagai Akumulasi Penyusutan awal.</div>
          </div>
          ${fSelect('method','Metode Penyusutan', v.method||'Straight Line', DEP_METHODS)}
          ${fSelect('condition','Kondisi *', v.condition||'', ['',...CONDITIONS])}
          ${fSelect('status','Status Aset', v.status||'Aktif', ASSET_STATUS)}
          <div class="f-item"><label>Foto Aset</label>
            <input type="file" id="asPhFile" accept="image/*">
            <div class="f-hint">Foto akan dikompresi otomatis hingga maksimal 200KB.</div>
          </div>
          ${fInput('legal_number','Nomor Legalitas', v.legal_number||'')}
          <div class="f-item wide"><label>Dokumen PDF Legalitas</label>
            <input type="file" id="asDocFile" accept="application/pdf">
            <div class="f-hint" id="asDocInfo">${v.legal_doc_name?`Terunggah: <b>${esc(v.legal_doc_name)}</b>`:'Unggah dokumen legalitas dalam format PDF (maks. 5MB).'}</div>
          </div>
          ${fInput('description','Deskripsi', v.description||'', 'text', true)}
          ${coaPickerField('asset_account','Chart of Account (Akun Aset)', v.asset_account, a=>a.type==='Aset')}
          ${coaPickerField('dep_expense_account','Akun Biaya Penyusutan', v.dep_expense_account, a=>a.type==='Biaya'||a.type==='Beban')}
          ${coaPickerField('accum_dep_account','Akun Akumulasi Penyusutan', v.accum_dep_account, null)}
          <div class="f-item"><label>Depresiasi</label>
            <label class="chk"><input type="checkbox" id="asNoDep" ${v.no_dep?'checked':''}> Tidak / Berhenti Depresiasi</label>
          </div>
        </div>
        <div class="empty-note" id="f_dep_info" style="margin-top:12px"></div>
        <div class="empty-note" style="margin-top:12px">Pilihan akun terhubung ke menu <b>Chart of Accounts</b> —
          ketik kode atau nama akun lalu pilih dari saran. Akun Aset difilter tipe <b>Aset</b>, Akun Biaya Penyusutan tipe <b>Biaya</b>.</div>
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" id="cancelBtn">Batal</button>
        <button class="btn btn-gold" id="saveBtn" ${(isNew ? (!hasPerm('manage_asset')&&!hasPerm('create_asset')) : (!hasPerm('manage_asset')&&!hasPerm('edit_asset')))?'disabled':''}>${isNew?'Simpan':'Simpan Perubahan'}</button>
      </div>
    </div>`);
  if(!isNew) box.el.querySelector('[name="code"]').disabled = true;
  const f = n => box.el.querySelector(`[name="${n}"]`);

  /* nilai buku otomatis / manual */
  const bookInput = box.el.querySelector('#f_book'), noDep = box.el.querySelector('#asNoDep');
  const refreshBook = ()=>{
    const tmp = {price:+f('price').value||0, residual:+f('residual').value||0,
      life:+f('life').value||0, dep_start:f('dep_start').value, method:f('method').value,
      purchase_date:f('purchase_date').value,
      category:f('category').value, no_dep:noDep.checked, book_override:null};
    const info = box.el.querySelector('#f_dep_info');
    if(info){
      if(isDepreciable(tmp)){
        const akOb = accumAtOb(tmp), akKini = accumUpTo(tmp, curYM());
        info.innerHTML = `Akumulasi penyusutan s/d ${fmtD(obDateSet())} (Neraca Pembuka): <b>${fmtRp(akOb)}</b>`
          + ` · s/d ${ymName(curYM())}: <b>${fmtRp(akKini)}</b>`
          + ` · penyusutan per bulan <b>${fmtRp(monthlyDepAt(tmp, curYM()))}</b>`;
      } else {
        info.textContent = 'Aset ini tidak disusutkan — lengkapi tanggal pembelian, harga, dan umur penyusutan.';
      }
    }
    if(noDep.checked){ bookInput.disabled=false;
      if(!bookInput.value) bookInput.placeholder = Math.round(+f('price').value||0); }
    else { bookInput.disabled=true; bookInput.value='';
      bookInput.placeholder = isDepreciable(tmp) ? Math.round(bookValue(tmp)) : Math.round(tmp.price); }
  };
  const syncDepStart = ()=>{
    /* Penyusutan dimulai pada bulan perolehan aset — termasuk untuk aset
       yang dibeli sebelum Tanggal Neraca Pembuka. */
    const pd = f('purchase_date').value;                      // YYYY-MM-DD
    f('dep_start').value = pd ? pd.slice(0,7) : '';
  };
  ['price','residual','life','dep_start','method','category'].forEach(n=>f(n).addEventListener('input', refreshBook));
  f('purchase_date').addEventListener('input', ()=>{ syncDepStart(); refreshBook(); });
  syncDepStart();
  noDep.addEventListener('change', refreshBook);
  refreshBook();

  /* foto aset — kompres ≤200KB */
  let photoData = v.photo || null;
  box.el.querySelector('#asPhFile').addEventListener('change', ev=>{
    const file = ev.target.files[0]; if(!file) return;
    if(!file.type.startsWith('image/')){ Swal.fire('Berkas foto harus berupa gambar.'); return; }
    const img = new Image();
    img.onload = ()=>{
      let max=900, q=0.85, out;
      do{
        const sc=Math.min(1, max/Math.max(img.width,img.height));
        const c=document.createElement('canvas');
        c.width=Math.round(img.width*sc); c.height=Math.round(img.height*sc);
        c.getContext('2d').drawImage(img,0,0,c.width,c.height);
        out=c.toDataURL('image/jpeg', q);
        max*=0.8; q-=0.1;
      }while(out.length > 200*1024*1.37 && q>0.3);
      photoData = out;
      URL.revokeObjectURL(img.src);
      const prev = box.el.querySelector('#asPhPrev');
      prev.classList.add('has-photo'); prev.innerHTML = `<img src="${photoData}" alt="Foto aset">`;
    };
    img.src = URL.createObjectURL(file);
  });

  /* dokumen PDF legalitas ≤5MB */
  let docData = v.legal_doc || null, docName = v.legal_doc_name || null;
  box.el.querySelector('#asDocFile').addEventListener('change', ev=>{
    const file = ev.target.files[0]; if(!file) return;
    if(file.type!=='application/pdf'){ Swal.fire('Dokumen legalitas harus berformat PDF.'); ev.target.value=''; return; }
    if(file.size > 5*1024*1024){ Swal.fire('Ukuran PDF maksimal 5MB.'); ev.target.value=''; return; }
    const rd = new FileReader();
    rd.onload = ()=>{ docData = rd.result; docName = file.name;
      box.el.querySelector('#asDocInfo').innerHTML = `Terunggah: <b>${esc(docName)}</b>`; };
    rd.readAsDataURL(file);
  });

  box.el.querySelector('#cancelBtn').addEventListener('click', box.close);
  box.el.querySelector('#saveBtn').addEventListener('click', async e=>{
    if((isNew && !hasPerm('manage_asset') && !hasPerm('create_asset')) || (!isNew && !hasPerm('manage_asset') && !hasPerm('edit_asset'))){
      Swal.fire('Anda tidak memiliki izin untuk menyimpan aset tetap.'); return;
    }
    const code = f('code').value.trim(), name = f('name').value.trim();
    const category = f('category').value.trim();
    if(!code || !name || !category || !f('source_type').value || !f('purchase_date').value
       || !f('price').value || !f('condition').value){
      Swal.fire('Lengkapi field bertanda * : Kode, Nama, Kategori, Jenis Sumber, Tanggal & Harga Pembelian, dan Kondisi.'); return;
    }
    if(isNew && (S.data.assets||[]).some(a=>a.code===code)){ Swal.fire(`Kode aset ${code} sudah dipakai.`); return; }
    const needDep = category!=='Tanah' && !noDep.checked;
    if(needDep && !f('life').value){ Swal.fire('Umur Penyusutan wajib diisi untuk kategori aset yang disusutkan.'); return; }
    const rec = { code, name, category,
      source_type:f('source_type').value, location:f('location').value.trim()||null,
      purchase_date:f('purchase_date').value, price:+f('price').value,
      residual:+f('residual').value||0, life:+f('life').value||null,
      dep_start:f('dep_start').value||null, method:f('method').value,
      condition:f('condition').value, status:f('status').value,
      photo:photoData, legal_number:f('legal_number').value.trim()||null,
      legal_doc_name:docName, legal_doc:docData,
      description:f('description').value.trim()||null,
      asset_account:parseCoa(f('asset_account').value),
      dep_expense_account:parseCoa(f('dep_expense_account').value),
      accum_dep_account:parseCoa(f('accum_dep_account').value),
      no_dep:noDep.checked,
      book_override: noDep.checked && bookInput.value!=='' ? +bookInput.value : null };
    e.target.disabled = true;
    try{
      if(isNew){ await apiAssetAdd(rec); (S.data.assets ||= []).push(rec); }
      else { await apiAssetSave(rec); Object.assign(item, rec); }
      toast(isNew ? 'Aset tersimpan' : 'Perubahan tersimpan');
      box.close();
      if(location.hash.includes('aset')) drawAssetTable();
    }catch(err){ e.target.disabled=false; Swal.fire(err.message); }
  });
}

/* ============================================================
   DEPRESIASI ASET TETAP
   ============================================================ */
function openScheduleModal(a){
  const sch = depSchedule(a);
  const [sy,sm] = depStartOf(a).split('-').map(Number);
  const period = k => {
    const from = new Date(sy, sm-1+(k-1)*12, 1), to = new Date(sy, sm-1+k*12, 0);
    const f = d => d.toLocaleDateString('id-ID',{month:'short', year:'numeric'});
    return `${f(from)} — ${f(to)}`;
  };
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Jadwal penyusutan">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:12px">${esc(a.life)}th</div>
        <div><h2>Jadwal Penyusutan — ${esc(a.name)}</h2>
        <div class="mh-sub">${esc(a.code)} · Metode <b>${esc(a.method)}</b> · ${fmtRp(a.price)} − residu ${fmtRp(a.residual)}</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="table-wrap mini"><table class="data mini-table">
          <thead><tr><th>Thn</th><th>Periode</th><th style="text-align:right">Nilai Buku Awal</th>
            <th style="text-align:right">Beban Penyusutan</th><th style="text-align:right">Akumulasi</th>
            <th style="text-align:right">Nilai Buku Akhir</th></tr></thead>
          <tbody>${sch.map(r=>`
            <tr>
              <td>${r.year}</td><td style="white-space:nowrap">${period(r.year)}</td>
              <td style="text-align:right; white-space:nowrap">${fmtRp(r.bvStart)}</td>
              <td style="text-align:right; white-space:nowrap">${fmtRp(r.dep)} <span class="muted">(${fmtRp(r.dep/12)}/bln)</span></td>
              <td style="text-align:right; white-space:nowrap">${fmtRp(r.accum)}</td>
              <td style="text-align:right; white-space:nowrap"><b>${fmtRp(r.bv)}</b></td>
            </tr>`).join('')}
          </tbody>
        </table></div>
        <div class="empty-note" style="margin-top:10px">${a.method==='Double Declining'
          ? 'Double Declining: beban = nilai buku awal × (2 ÷ umur), dibatasi hingga nilai residu; tahun terakhir menghabiskan sisa ke residu.'
          : 'Straight Line: beban tetap = (harga pembelian − nilai residu) ÷ umur, dibagi 12 untuk beban bulanan.'}</div>
      </div>
      <div class="modal-foot"><button class="btn btn-blue" id="okBtn">Tutup</button></div>
    </div>`);
  box.el.querySelector('#okBtn').addEventListener('click', box.close);
}

/* ============================================================
   JURNAL DEPRESIASI — PER ASET, PER BULAN
   Alur: pilih aset → Perhitungan Penyusutan → jadwal bulanan
   sejak bulan Neraca Pembuka sampai umur aset habis. Tiap baris
   dijurnal sendiri; setelah disetujui, jurnalnya masuk Buku Besar
   (D Biaya Penyusutan / K Akumulasi Penyusutan).
   ============================================================ */

/* Nomor jurnal berikutnya: JRN-DEP-0001, 0002, … */
function nextDepJournalNo(){
  const n = depJournals().reduce((m, j) => {
    const x = +String(j.no || '').replace(/\D/g, '');
    return x > m ? x : m;
  }, 0);
  return `JRN-DEP-${String(n + 1).padStart(4, '0')}`;
}

/* Daftar bulan penyusutan sebuah aset: mulai bulan Neraca Pembuka
   (atau bulan perolehan bila aset dibeli setelah neraca pembuka)
   sampai bulan terakhir umur manfaatnya. */
function depMonthsOf(a){
  if(!isDepreciable(a)) return [];
  const mulai = depStartOf(a);
  const awal  = mulai > obMonth() ? mulai : obMonth();
  const sch   = depSchedule(a);
  if(!sch.length) return [];
  /* bulan terakhir = bulan mulai + (jumlah tahun berjadwal × 12) − 1 */
  const [my, mm] = mulai.split('-').map(Number);
  const akhirIdx = (my * 12 + (mm - 1)) + sch.length * 12 - 1;
  const out = [];
  let idx = ymIdx(awal);
  let aman = 0;
  while(idx <= akhirIdx && aman++ < 600){
    const y = Math.floor(idx / 12), m = (idx % 12) + 1;
    const ym = `${y}-${String(m).padStart(2,'0')}`;
    if(monthlyDepAt(a, ym) > 0.005) out.push(ym);
    idx++;
  }
  return out;
}

/* Jurnal penyusutan aset tertentu pada bulan tertentu */
const depJournalOf = (code, ym) =>
  depJournals().find(j => j.asset_code === code && j.ym === ym && j.status === 'Sudah Dijurnal');

/* Bulan terakhir yang penyusutannya sudah diakui untuk SATU aset:
   maju selama jurnal bulan berikutnya sudah disetujui. */
function depRecognizedThrough(a){
  let ym = obAccumThroughMonth();
  const bulan = depMonthsOf(a);
  for(const m of bulan){
    if(depJournalOf(a.code, m)) ym = m; else break;
  }
  return ym;
}

/* Akumulasi & nilai buku menurut pembukuan, per aset */
const accumRecognized = a => accumUpTo(a, depRecognizedThrough(a));
const bookRecognized  = a => bookValue(a, depRecognizedThrough(a));

/* Akumulasi berjalan di dalam jadwal (dihitung sejak bulan Neraca Pembuka) */
function depAccumInSchedule(a, ym){
  return depMonthsOf(a).filter(m => m <= ym).reduce((s, m) => s + monthlyDepAt(a, m), 0);
}

/* ---------- Halaman Depresiasi Aset Tetap ---------- */
function renderDepreciation(){
  S.jurnal = S.jurnal || { code:'', tampil:'', dihitung:false };
  const st = S.jurnal;
  const list = (S.data.assets||[]).filter(isDepreciable)
    .sort((a,b)=>a.code.localeCompare(b.code));
  const semua = (S.data.assets||[]).sort((a,b)=>a.code.localeCompare(b.code));
  const a = semua.find(x => x.code === st.code);

  $('#content').innerHTML = `
    <div class="card" style="padding:18px; margin-bottom:14px">
      <div class="detail-sect" style="margin-top:0">Pilih Aset &amp; Periode</div>
      <div style="display:flex; gap:16px; flex-wrap:wrap; align-items:flex-end">
        <div class="f-item" style="flex:1; min-width:280px"><label for="djAset">Aset</label>
          <select id="djAset">
            <option value="">— Pilih aset tetap —</option>
            ${list.map(x=>`<option value="${esc(x.code)}" ${st.code===x.code?'selected':''}>${esc(x.code)} · ${esc(x.name)}</option>`).join('')}
          </select>
          ${list.length ? '' : '<div class="f-hint">Belum ada aset yang disusutkan — lengkapi Umur Penyusutan pada menu Daftar Aset Tetap.</div>'}
        </div>
        <div class="f-item" style="min-width:220px"><label for="djTampil">Tampilkan</label>
          <select id="djTampil">
            <option value="">Semua Periode</option>
            ${fiscalYearList().map(y=>`<option value="${esc(y)}" ${st.tampil===y?'selected':''}>Tahun ${esc(y)}</option>`).join('')}
            <option value="BELUM" ${st.tampil==='BELUM'?'selected':''}>Belum Dijurnal</option>
            <option value="SUDAH" ${st.tampil==='SUDAH'?'selected':''}>Sudah Dijurnal</option>
          </select>
        </div>
        <div style="padding-bottom:2px; display:flex; gap:8px">
          <button class="btn btn-ghost btn-sm" id="depPdf" title="Unduh jadwal penyusutan aset terpilih sebagai PDF">${IC.download} PDF</button>
          <button class="btn btn-ghost btn-sm" id="depXls" title="Unduh jadwal penyusutan aset terpilih sebagai Excel">${IC.download} Excel</button>
          <button class="btn btn-blue" id="djHitung">Perhitungan Penyusutan</button>
        </div>
      </div>
    </div>
    <div id="djHasil"></div>`;

  $('#djAset').addEventListener('change', e=>{ st.code = e.target.value; st.dihitung = false; drawDepResult(); });
  $('#djTampil').addEventListener('change', e=>{ st.tampil = e.target.value; if(st.dihitung) drawDepResult(); });
  $('#djHitung').addEventListener('click', ()=>{
    if(!st.code){ Swal.fire('Pilih aset tetap terlebih dahulu.'); return; }
    st.dihitung = true; drawDepResult();
  });
  $('#depPdf').addEventListener('click', exportDepPdf);
  $('#depXls').addEventListener('click', exportDepExcel);
  if(st.dihitung && a) drawDepResult();
}

function drawDepResult(){
  const st = S.jurnal, box = $('#djHasil');
  if(!box) return;
  const a = (S.data.assets||[]).find(x => x.code === st.code);
  if(!st.dihitung || !a){ box.innerHTML = ''; return; }
  if(!isDepreciable(a)){
    box.innerHTML = `<div class="card" style="padding:22px"><div class="warn-note">
      Aset <b>${esc(a.name)}</b> tidak disusutkan — periksa Umur Penyusutan, kategori, dan tanda
      "Tidak / Berhenti Depresiasi" pada form aset.</div></div>`;
    return;
  }

  const bulan = depMonthsOf(a);
  const diakui = depRecognizedThrough(a);
  const akumOb = accumAtOb(a);
  const akumKini = accumRecognized(a);
  const bukuKini = bookRecognized(a);
  const depBulan = bulan.length ? monthlyDepAt(a, bulan[0]) : 0;
  const belumAkun = !a.dep_expense_account || !a.accum_dep_account;

  /* saring tampilan */
  const tampil = bulan.filter(ym=>{
    if(st.tampil === 'BELUM') return !depJournalOf(a.code, ym);
    if(st.tampil === 'SUDAH') return !!depJournalOf(a.code, ym);
    if(st.tampil) return fiscalYearOf(ymLastDate(ym)) === st.tampil;
    return true;
  });

  box.innerHTML = `
    <div style="display:flex; gap:12px; flex-wrap:wrap; margin-bottom:14px">
      ${statCard('Harga Perolehan', fmtRp(a.price), '#7C5CFF')}
      ${statCard('Dep. Bulan Ini', fmtRp(depBulan), '#F0A202')}
      ${statCard('Akm. Penyusutan s.d Sekarang', fmtRp(akumKini), '#0E8A60')}
      ${statCard('Nilai Buku Sekarang', fmtRp(bukuKini), '#1257A6')}
    </div>
    <div class="ob-banner" style="margin-bottom:12px">
      <b>COA Terdaftar:</b> Biaya: ${coaLink(a.dep_expense_account)} &nbsp;|&nbsp;
      Akumulasi: ${coaLink(a.accum_dep_account)}
      ${akumOb > 0.5 ? `<br>Akumulasi sebelum Neraca Pembuka (saldo awal): <b>${fmtRp(akumOb)}</b> — sudah tercatat di Neraca Pembuka, tidak dijurnal ulang.` : ''}
    </div>
    ${belumAkun ? `<div class="warn-note">⚠ Aset ini belum memiliki Akun Biaya Penyusutan dan/atau Akun Akumulasi Penyusutan — lengkapi pada form aset sebelum menjurnal.</div>` : ''}
    <div class="card table-card">
      <div style="padding:16px 18px 10px; display:flex; align-items:center; gap:14px; flex-wrap:wrap">
        <div style="flex:1; min-width:240px">
          <h3>Jadwal Penyusutan Bulanan</h3>
          <div class="card-sub">${esc(a.code)} · ${esc(a.name)} · metode <b>${esc(a.method)}</b> ·
            periode ${bulan.length ? `${ymName(bulan[0])} — ${ymName(bulan[bulan.length-1])}` : '—'}
            (${bulan.length} bulan)</div>
        </div>
        <button class="btn btn-ghost btn-sm" id="djSched" title="Lihat jadwal penyusutan per tahun">Jadwal Tahunan</button>
        <button class="btn btn-ghost btn-sm" id="djStop" style="color:#C23333; border-color:#F2C0C0" ${(hasPerm('manage_depreciation')||hasPerm('manage_asset'))?'':'disabled'}>
          ⃠ Hentikan Depresiasi</button>
      </div>
      <div class="table-wrap">
        <table class="data">
          <thead><tr>
            <th style="width:46px">#</th><th>Periode</th>
            <th>Akun Biaya Penyusutan</th><th>Akun Akumulasi</th>
            <th style="text-align:right">Dep Bulan Ini</th>
            <th style="text-align:right">Akm Penyusutan</th>
            <th style="text-align:right">Nilai Buku</th>
            <th>Status</th><th style="width:120px; text-align:center">Aksi</th>
          </tr></thead>
          <tbody>${tampil.length ? tampil.map(ym=>{
            const amt = monthlyDepAt(a, ym);
            const akum = depAccumInSchedule(a, ym);
            const buku = (+a.price||0) - akumOb - akum;
            const j = depJournalOf(a.code, ym);
            const urut = bulan.indexOf(ym);
            const sebelumnya = urut > 0 ? bulan[urut-1] : null;
            const canManageDep = hasPerm('manage_depreciation') || hasPerm('manage_asset');
            const bolehJurnal = canManageDep && !j && !belumAkun && (!sebelumnya || !!depJournalOf(a.code, sebelumnya));
            return `<tr>
              <td class="muted" style="font-variant-numeric:tabular-nums">${String(urut+1).padStart(2,'0')}</td>
              <td style="white-space:nowrap"><b>${esc(ymName(ym))}</b></td>
              <td>${coaLink(a.dep_expense_account)}</td>
              <td>${coaLink(a.accum_dep_account)}</td>
              <td style="text-align:right; white-space:nowrap">${fmtRp(amt)}</td>
              <td style="text-align:right; white-space:nowrap">${fmtRp(akum)}</td>
              <td style="text-align:right; white-space:nowrap"><b>${fmtRp(buku)}</b></td>
              <td>${j ? `<span class="chip up">Sudah Dijurnal</span>`
                      : `<span class="chip flat">Belum Jurnal</span>`}</td>
              <td style="text-align:center">
                ${j ? `<button class="btn btn-sm dj-view" data-ym="${esc(ym)}" style="background:#fff;border:1px solid #B7D3A8;color:#0E8A60;padding:5px 10px">Lihat Jurnal</button>`
                    : `<button class="btn btn-sm dj-jrnl" data-ym="${esc(ym)}" ${bolehJurnal?'':'disabled style="opacity:.45"'}
                         title="${bolehJurnal?'Buat jurnal penyusutan bulan ini':'Jurnal bulan sebelumnya harus dibuat lebih dahulu'}"
                         style="background:#1257A6;color:#fff;padding:5px 10px">Jurnal</button>`}
              </td>
            </tr>`;}).join('')
            : `<tr><td colspan="9" style="text-align:center;padding:34px;color:var(--muted)">Tidak ada periode pada tapisan ini.</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>`;

  wireCoaLinks(document);
  $$('.dj-jrnl').forEach(b=>b.addEventListener('click', ()=>openDepJournalModal(a, b.dataset.ym)));
  $$('.dj-view').forEach(b=>b.addEventListener('click', ()=>openDepJournalView(a, b.dataset.ym)));
  $('#djSched').addEventListener('click', ()=>openScheduleModal(a));
  $('#djStop')?.addEventListener('click', ()=>stopDepreciation(a, diakui));
}

/* Kartu ringkasan kecil untuk kepala menu Depresiasi */
function statCard(label, value, color){
  return `<div class="card" style="flex:1; min-width:190px; padding:14px 16px; border-top:3px solid ${color}">
    <div class="muted" style="font-size:11px; letter-spacing:.04em; text-transform:uppercase">${esc(label)}</div>
    <div style="font-size:19px; font-weight:800; color:${color}; margin-top:4px; white-space:nowrap">${value}</div></div>`;
}

/* ---------- Hentikan depresiasi ---------- */
async function stopDepreciation(a, diakui){
  if(!hasPerm('manage_depreciation') && !hasPerm('manage_asset')){
    Swal.fire('Anda tidak memiliki izin untuk menghentikan depresiasi.'); return;
  }
  const sisa = depMonthsOf(a).filter(ym => !depJournalOf(a.code, ym)).length;
  const ok = confirm(`Hentikan depresiasi untuk ${a.code} — ${a.name}?\n\n`
    + `${sisa} bulan yang belum dijurnal tidak akan disusutkan lagi.\n`
    + `Nilai buku dikunci pada ${fmtRp(bookRecognized(a))} (posisi ${ymName(diakui)}).\n\n`
    + `Jurnal yang sudah dibuat tetap tersimpan dan tidak berubah.`);
  if(!ok) return;
  const prev = { no_dep:a.no_dep, book_override:a.book_override };
  a.no_dep = true; a.book_override = Math.round(bookRecognized(a) * 100) / 100;
  try{
    await apiAssetSave(a);
    toast(`Depresiasi ${a.code} dihentikan — nilai buku dikunci ${fmtRp(a.book_override)}`);
    renderDepreciation();
  }catch(err){ Object.assign(a, prev); Swal.fire(err.message); }
}

/* ---------- Modal Buat Jurnal Penyusutan ---------- */
function openDepJournalModal(a, ym){
  if(!hasPerm('manage_depreciation') && !hasPerm('manage_asset')){
    Swal.fire('Anda tidak memiliki izin untuk membuat jurnal penyusutan.'); return;
  }
  const amt = monthlyDepAt(a, ym);
  if(!(amt > 0.005)) return Swal.fire('Tidak ada beban penyusutan pada bulan ini.');
  if(!a.dep_expense_account || !a.accum_dep_account)
    return Swal.fire('Akun Biaya Penyusutan dan Akun Akumulasi Penyusutan harus dilengkapi pada form aset.');
  const no = nextDepJournalNo();
  /* Bawaan tanggal jurnal: akhir bulan periode — dapat diubah (tidak dikunci) */
  const tglDefault = ymLastDate(ym);
  const nmOf = c => (coaByCode(c)||{}).name || '';

  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Buat jurnal penyusutan" style="max-width:820px">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">JD</div>
        <div><h2>Buat Jurnal Penyusutan</h2>
        <div class="mh-sub">${esc(a.code)} · ${esc(a.name)} · periode ${esc(ymName(ym))}</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="form-grid" style="grid-template-columns:repeat(2,1fr); gap:14px 18px">
          <div class="f-item"><label>No. Jurnal</label>
            <input value="${esc(no)}" readonly style="background:#F3F5F9; font-weight:700"></div>
          <div class="f-item"><label for="djDate">Tanggal Jurnal <span class="req">*</span></label>
            <input type="date" id="djDate" value="${esc(obClamp(tglDefault))}" ${obMin()}>
            <div class="f-hint">Bawaan akhir bulan periode dan dapat diubah. Paling awal ${fmtD(obDateSet())}.</div></div>
          <div class="f-item"><label>Aset</label>
            <input value="[${esc(a.code)}] ${esc(a.name)}" readonly style="background:#F3F5F9"></div>
          <div class="f-item"><label>Nilai Jurnal</label>
            <input value="${fmtRp(amt)}" readonly style="background:#F3F5F9; font-weight:700"></div>
        </div>
        <div class="detail-sect">Entri Jurnal</div>
        <div class="table-wrap"><table class="data mini-table">
          <thead><tr><th style="width:140px">Kode Akun</th><th>Nama Akun</th>
            <th style="text-align:right">Debet (Rp)</th><th style="text-align:right">Kredit (Rp)</th></tr></thead>
          <tbody>
            <tr><td>${coaLink(a.dep_expense_account)}</td>
              <td class="muted">${esc(a.dep_expense_account)} · ${esc(nmOf(a.dep_expense_account))}</td>
              <td style="text-align:right; font-weight:700; color:#1257A6">${fmtRp(amt)}</td><td></td></tr>
            <tr><td>${coaLink(a.accum_dep_account)}</td>
              <td class="muted">${esc(a.accum_dep_account)} · ${esc(nmOf(a.accum_dep_account))}</td>
              <td></td><td style="text-align:right; font-weight:700; color:#0E8A60">${fmtRp(amt)}</td></tr>
            <tr class="bud-total"><td colspan="2" style="text-align:right; font-weight:800">TOTAL</td>
              <td style="text-align:right; font-weight:800; color:#1257A6">${fmtRp(amt)}</td>
              <td style="text-align:right; font-weight:800; color:#0E8A60">${fmtRp(amt)}</td></tr>
          </tbody>
        </table></div>
        <div class="f-item" style="margin-top:14px"><label for="djDesc">Keterangan Jurnal</label>
          <textarea id="djDesc" rows="2">Biaya penyusutan ${esc(ymName(ym))} – ${esc(a.name)}</textarea></div>
      </div>
      <div class="modal-foot"><span style="flex:1"></span>
        <button class="btn btn-ghost" id="djBatal">Batal</button>
        <button class="btn btn-blue" id="djSetuju" style="background:#22C55E; border-color:#22C55E">Setujui Jurnal</button>
      </div>
    </div>`);

  box.el.querySelector('#djBatal').addEventListener('click', box.close);
  wireCoaLinks(box.el);
  box.el.querySelector('#djSetuju').addEventListener('click', async ev=>{
    const tgl = box.el.querySelector('#djDate').value;
    if(!tgl) return Swal.fire('Tanggal Jurnal wajib diisi.');
    if(!guardJournalDate(tgl, 'jurnal penyusutan')) return;
    ev.target.disabled = true;
    const rec = { no, asset_code:a.code, asset_name:a.name, ym, date:tgl,
      amount: Math.round(amt * 100) / 100,
      expense_account: a.dep_expense_account, accum_account: a.accum_dep_account,
      desc: box.el.querySelector('#djDesc').value.trim() || `Biaya penyusutan ${ymName(ym)} – ${a.name}`,
      status:'Sudah Dijurnal', posted_at: isoToday(),
      posted_by: (typeof CURRENT_USER!=='undefined' ? CURRENT_USER : null) };
    depJournals().push(rec);
    try{ if(typeof syncCollections==='function') syncCollections(); }catch(e){}
    box.close();
    toast(`${no} disetujui — masuk Buku Besar ${a.dep_expense_account} / ${a.accum_dep_account}`);
    drawDepResult();
  });
}

/* ---------- Lihat Jurnal (dokumen resmi) ---------- */
function openDepJournalView(a, ym, mode){
  const j = depJournalOf(a.code, ym);
  if(!j) return;
  const s = SET();
  const nmOf = c => (coaByCode(c)||{}).name || '';
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Jurnal penyusutan" style="max-width:820px">
      <div class="modal-body" id="djDoc" style="padding:22px 26px">
        <div style="display:flex; gap:18px; align-items:flex-start; border-bottom:2px solid #E4E9F2; padding-bottom:14px">
          <div style="flex:1; display:flex; gap:12px; align-items:flex-start">
            ${s.logo ? `<img src="${esc(s.logo)}" alt="" style="width:54px;height:54px;object-fit:contain">` : ''}
            <div>
              <div style="font-weight:800; font-size:15px; color:var(--navy-900)">${esc(orgName())}</div>
              <div class="muted" style="font-size:11.5px; line-height:1.45">${esc(s.address||'')}</div>
            </div>
          </div>
          <div style="text-align:right">
            <div style="font-weight:800; font-size:17px; color:#5B4BE0; line-height:1.15">JURNAL<br>PENYUSUTAN</div>
            <div class="muted" style="font-size:12px">${esc(j.no)}</div>
          </div>
        </div>
        <div class="detail-grid" style="margin-top:16px">
          ${dItem('No. Jurnal', `<b>${esc(j.no)}</b>`)}
          ${dItem('Tanggal Jurnal', fmtD(j.date))}
          ${dItem('Aset', `[${esc(a.code)}] ${esc(a.name)}`)}
          ${dItem('Periode', esc(ymName(j.ym)))}
        </div>
        <div class="detail-sect">Entri Jurnal</div>
        <div class="table-wrap"><table class="data mini-table">
          <thead><tr><th style="width:130px">Kode Akun</th><th>Nama Akun</th>
            <th style="text-align:right">Debet (Rp)</th><th style="text-align:right">Kredit (Rp)</th></tr></thead>
          <tbody>
            <tr><td><b>${esc(j.expense_account)}</b></td><td>${esc(nmOf(j.expense_account))}</td>
              <td style="text-align:right; font-weight:700; color:#1257A6">${fmtRp(j.amount)}</td><td></td></tr>
            <tr><td><b>${esc(j.accum_account)}</b></td><td>${esc(nmOf(j.accum_account))}</td>
              <td></td><td style="text-align:right; font-weight:700; color:#0E8A60">${fmtRp(j.amount)}</td></tr>
            <tr class="bud-total"><td colspan="2" style="text-align:right; font-weight:800">TOTAL</td>
              <td style="text-align:right; font-weight:800; color:#1257A6">${fmtRp(j.amount)}</td>
              <td style="text-align:right; font-weight:800; color:#0E8A60">${fmtRp(j.amount)}</td></tr>
          </tbody>
        </table></div>
        <div class="detail-sect">Keterangan Jurnal</div>
        <div class="empty-note">${esc(j.desc||'—')}</div>
        <div class="muted" style="text-align:center; font-size:11px; margin-top:18px; border-top:1px solid #E4E9F2; padding-top:10px">
          Dokumen ini dicetak oleh sistem pada ${fmtD(isoToday())}
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost btn-sm" id="djPdf">${IC.download} PDF</button>
        <button class="btn btn-ghost btn-sm" id="djXls">${IC.download} Excel</button>
        <span style="flex:1"></span>
        ${mode==='cetak' ? '' : `<button class="btn btn-ghost" id="djKoreksi" style="color:#5B21B6; border-color:#C9B6F0"
            title="Jurnal yang sudah disetujui tidak dapat dihapus — terbitkan jurnal balik & pembetulan" ${(hasPerm('manage_asset')||hasPerm('manage_depreciation')||hasPerm('manage_journal'))?'':'disabled'}>${IC.reset} Jurnal Koreksi</button>`}
        <button class="btn btn-blue" id="djTutup">Tutup</button>
      </div>
    </div>`);
  box.el.querySelector('#djTutup').addEventListener('click', box.close);
  box.el.querySelector('#djPdf').addEventListener('click', ()=>exportDepJournalPdf(a, j));
  box.el.querySelector('#djXls').addEventListener('click', ()=>exportDepJournalExcel(a, j));
  box.el.querySelector('#djKoreksi')?.addEventListener('click', ()=>{
    if(!hasPerm('manage_asset') && !hasPerm('manage_depreciation') && !hasPerm('manage_journal')){ Swal.fire('Anda tidak memiliki izin untuk membuat jurnal koreksi.'); return; }
    box.close();
    mulaiKoreksi({
      no: j.no, date: j.date, desc: j.desc,
      modul: 'Jurnal Penyusutan',
      lines: [
        { account:j.expense_account, debit:+j.amount||0, credit:0, memo:`Beban penyusutan ${ymName(j.ym)}` },
        { account:j.accum_account,   debit:0, credit:+j.amount||0, memo:`Akumulasi penyusutan ${ymName(j.ym)}` }
      ]
    });
  });
}

/* ============================================================
   MENU JURNAL DEPRESIASI — DAFTAR JURNAL YANG SUDAH DIBUAT
   Proses pembuatan jurnal berada di menu Depresiasi Aset Tetap.
   Menu ini murni daftar: menelusuri, mencari, mencetak, dan
   mengekspor seluruh jurnal penyusutan.
   ============================================================ */
function renderDepJournal(){
  S.jd = S.jd || { q:'', per:10, page:1 };
  const st = S.jd;
  /* Ringkasan mencakup jurnal penyusutan beserta jurnal balik & pembetulannya,
     supaya angka di kartu sama dengan isi tabel di bawahnya. */
  const koreksi = depKoreksiRows();
  const semua = [...depJournals().filter(j => j && j.no), ...koreksi.map(r => r.j)];
  const posted = semua.filter(j => j.status === 'Sudah Dijurnal');
  const totD = posted.reduce((s, j) => s + (+j.amount || 0), 0);

  $('#content').innerHTML = `
    <div style="display:flex; gap:12px; flex-wrap:wrap; margin-bottom:14px">
      ${statCard('Total Jurnal', fmtN(semua.length), '#1257A6')}
      ${statCard('Jurnal Koreksi', fmtN(koreksi.length), '#5B21B6')}
      ${statCard('Terposting', fmtN(posted.length), '#0E8A60')}
      ${statCard('Total Debit', fmtRp(totD), '#F0A202')}
      ${statCard('Total Kredit', fmtRp(totD), '#7C5CFF')}
    </div>
    <div class="card table-card">
      <div style="padding:16px 18px 10px; display:flex; align-items:center; gap:14px; flex-wrap:wrap">
        <div style="flex:1; min-width:220px">
          <h3>Daftar Jurnal Penyusutan</h3>
          <div class="card-sub">Jurnal dibuat dari menu <b>Depresiasi Aset Tetap</b> —
            debit Biaya Penyusutan, kredit Akumulasi Penyusutan.
            Jurnal balik &amp; pembetulan yang sudah disetujui ikut ditampilkan (baris berlatar ungu).</div>
        </div>
        <div style="display:flex; gap:8px">
          <button class="btn btn-ghost btn-sm" id="jdPdf" title="Unduh daftar jurnal penyusutan sebagai PDF">${IC.download} PDF</button>
          <button class="btn btn-ghost btn-sm" id="jdXls" title="Unduh daftar jurnal penyusutan sebagai Excel">${IC.download} Excel</button>
        </div>
      </div>
      <div style="padding:0 18px 12px; display:flex; gap:14px; flex-wrap:wrap; align-items:flex-end">
        <div class="f-item" style="min-width:150px"><label for="jdPer">Tampilkan</label>
          <select id="jdPer">${[10,25,50,100].map(n=>`<option ${st.per===n?'selected':''}>${n}</option>`).join('')}</select>
        </div>
        <span style="flex:1"></span>
        <div class="f-item" style="min-width:260px"><label for="jdQ">Cari</label>
          <input id="jdQ" value="${esc(st.q)}" placeholder="No jurnal, aset, akun, keterangan…"></div>
      </div>
      <div class="table-wrap">
        <table class="data">
          <thead><tr>
            <th>No Jurnal</th><th>Tanggal</th><th>Aset</th>
            <th>Akun Debit</th><th>Akun Kredit</th>
            <th style="text-align:right">Nominal</th><th>Keterangan</th>
            <th>Status</th><th style="width:96px; text-align:center">Aksi</th>
          </tr></thead>
          <tbody id="jdBody"></tbody>
        </table>
      </div>
      <div class="table-foot"><span id="jdInfo"></span><span id="jdPag" class="pager"></span></div>
    </div>`;

  $('#jdPer').addEventListener('change', e=>{ st.per = +e.target.value; st.page = 1; drawDepJournalList(); });
  $('#jdQ').addEventListener('input', e=>{ st.q = e.target.value; st.page = 1; drawDepJournalList(); });
  $('#jdPdf').addEventListener('click', exportJurnalPdf);
  $('#jdXls').addEventListener('click', exportJurnalExcel);
  drawDepJournalList();
}

/* Baris daftar sesuai tapisan & urutan (terbaru di atas) */
/* Jurnal balik & pembetulan atas jurnal penyusutan, disatukan ke dalam
   bentuk baris yang sama agar tampil berdampingan di listing ini. */
function depKoreksiRows(){
  const noPenyusutan = new Set(depJournals().map(j => j.no));
  return (S.data.general_journals || [])
    .filter(g => (g.status || '') === 'Posted' && g.correction_group
      && (g.origin_module === 'Jurnal Penyusutan' || noPenyusutan.has(g.origin_ref)))
    .map(g => {
      const lines = g.lines || [];
      const d = lines.find(l => (+l.debit || 0) > 0) || {};
      const k = lines.find(l => (+l.credit || 0) > 0) || {};
      const asal = depJournals().find(j => j.no === g.origin_ref) || {};
      return {
        koreksi: true, tipe: g.type,
        j: { no: g.no, date: g.date, ym: asal.ym || String(g.date || '').slice(0, 7),
             amount: lines.reduce((s, l) => s + (+l.debit || 0), 0),
             expense_account: d.account, accum_account: k.account,
             desc: g.desc, status: 'Sudah Dijurnal',
             asset_code: asal.asset_code || '', asset_name: asal.asset_name || '',
             origin_ref: g.origin_ref, correction_reason: g.correction_reason,
             approver_name: g.approver_name, posted_at: g.posted_date },
        a: (S.data.assets || []).find(x => x.code === asal.asset_code) || {}
      };
    });
}

function depJournalRows(){
  const st = S.jd || { q:'' };
  const q = (st.q || '').trim().toLowerCase();
  const aset = c => (S.data.assets||[]).find(x => x.code === c) || {};
  const utama = depJournals().filter(j => j && j.no).map(j => ({ j, a: aset(j.asset_code) }));
  return [...utama, ...depKoreksiRows()]
    .filter(({j, a}) => !q || [j.no, j.date, j.asset_code, a.name || j.asset_name,
        j.expense_account, j.accum_account, j.desc, j.origin_ref, ymName(j.ym)]
      .some(v => String(v || '').toLowerCase().includes(q)))
    .sort((x, y) => (y.j.date || '').localeCompare(x.j.date || '')
      || String(y.j.no).localeCompare(String(x.j.no)));
}

function drawDepJournalList(){
  const st = S.jd, rows = depJournalRows();
  const total = rows.length, per = st.per || 10;
  const maxPage = Math.max(1, Math.ceil(total / per));
  if(st.page > maxPage) st.page = maxPage;
  const hal = rows.slice((st.page - 1) * per, st.page * per);
  const potong = (t, n) => { const s = String(t || ''); return s.length > n ? s.slice(0, n) + '…' : s; };

  $('#jdBody').innerHTML = hal.length ? hal.map(({j, a, koreksi, tipe})=>`
    <tr${koreksi ? ' style="background:#FAF7FF"' : ''}>
      <td style="white-space:nowrap">
        <b style="color:${koreksi ? '#5B21B6' : '#1257A6'}">${esc(j.no)}</b>
        ${koreksi ? `<div class="no"><span class="chip" style="background:#EADCFB;color:#5B21B6;font-size:10px">${esc(KOR_TIPE[tipe] || 'Koreksi')}</span></div>` : ''}
      </td>
      <td style="white-space:nowrap">${esc(j.date || '—')}</td>
      <td><div class="nm">${j.asset_code ? `[${esc(j.asset_code)}] ` : ''}${esc(a.name || j.asset_name || '—')}</div>
        ${koreksi ? `<div class="no">atas ${esc(j.origin_ref || '—')}</div>` : ''}</td>
      <td>${coaLink(j.expense_account)}</td>
      <td>${coaLink(j.accum_account)}</td>
      <td style="text-align:right; white-space:nowrap; font-weight:700; color:#C56A00">${fmtRp(j.amount)}</td>
      <td class="muted" style="font-size:12px">${esc(potong(j.desc, 34))}</td>
      <td>${j.status === 'Sudah Dijurnal'
            ? `<span class="chip up">✓ Posted</span>`
            : `<span class="chip flat">${esc(j.status || 'Draft')}</span>`}
        ${!koreksi && chipKoreksi(j.no) ? `<div style="margin-top:3px">${chipKoreksi(j.no)}</div>` : ''}</td>
      <td style="text-align:center">
        ${koreksi
          ? `<button class="btn btn-sm jd-kor-view" data-no="${esc(j.no)}"
               style="background:#fff; border:1px solid #C9B6F0; color:#5B21B6; padding:5px 10px">Lihat</button>`
          : `<button class="btn btn-sm jd-print" data-no="${esc(j.no)}"
               style="background:#fff; border:1px solid #D6DEE8; color:var(--navy-900); padding:5px 10px">Cetak</button>`}
      </td>
    </tr>`).join('')
    : `<tr><td colspan="9" style="text-align:center;padding:34px;color:var(--muted)">
         ${st.q ? 'Tidak ada jurnal yang cocok dengan pencarian.'
                : 'Belum ada jurnal penyusutan. Buat lewat menu Depresiasi Aset Tetap.'}</td></tr>`;

  $('#jdInfo').textContent = total
    ? `${fmtN(total)} jurnal · menampilkan ${hal.length} pada halaman ${st.page} dari ${maxPage}`
    : 'Tidak ada jurnal';
  $('#jdPag').innerHTML = total ? `
    <button class="pg" ${st.page<=1?'disabled':''} data-p="${st.page-1}">Sebelumnya</button>
    ${Array.from({length:maxPage},(_,i)=>`<button class="pg ${st.page===i+1?'on':''}" data-p="${i+1}">${i+1}</button>`).join('')}
    <button class="pg" ${st.page>=maxPage?'disabled':''} data-p="${st.page+1}">Selanjutnya</button>` : '';
  $$('#jdPag .pg').forEach(b=>b.addEventListener('click', ()=>{
    if(b.disabled) return; st.page = +b.dataset.p; drawDepJournalList();
  }));
  $$('.jd-kor-view').forEach(b=>b.addEventListener('click', ()=>{
    const g = (S.data.general_journals||[]).find(x => x.no === b.dataset.no);
    if(!g) return;
    const nmOf = c => (coaByCode(c)||{}).name || '';
    modal(`
      <div class="modal" role="dialog" aria-modal="true" aria-label="Jurnal koreksi penyusutan" style="max-width:760px">
        <div class="modal-head"><div class="avatar-l" style="font-size:11px">KO</div>
          <div><h2>${esc(KOR_TIPE[g.type] || 'Jurnal Koreksi')}</h2>
          <div class="mh-sub">${esc(g.no)} · koreksi atas ${esc(g.origin_ref || '—')}</div></div>
          <button class="modal-x" aria-label="Tutup">✕</button></div>
        <div class="modal-body">
          <div class="detail-grid">
            ${dItem('No. Jurnal', `<b>${esc(g.no)}</b>`)}
            ${dItem('Tanggal', fmtD(g.date))}
            ${dItem('Jurnal Asal', esc(g.origin_ref || '—'))}
            ${dItem('Disetujui Oleh', esc(g.approver_name || '—'))}
          </div>
          <div class="detail-sect">Alasan Koreksi</div>
          <div class="empty-note">${esc(g.correction_reason || '—')}</div>
          <div class="detail-sect">Entri Jurnal</div>
          <div class="table-wrap"><table class="data mini-table">
            <thead><tr><th style="width:140px">Kode Akun</th><th>Nama Akun</th>
              <th style="text-align:right">Debet (Rp)</th><th style="text-align:right">Kredit (Rp)</th></tr></thead>
            <tbody>${(g.lines||[]).map(l=>`<tr>
              <td><b>${esc(l.account)}</b></td><td class="muted">${esc(nmOf(l.account))}</td>
              <td style="text-align:right">${l.debit?fmtRp(l.debit):''}</td>
              <td style="text-align:right">${l.credit?fmtRp(l.credit):''}</td></tr>`).join('')}
            </tbody></table></div>
        </div>
        <div class="modal-foot"><span style="flex:1"></span>
          <button class="btn btn-blue modal-x">Tutup</button></div>
      </div>`);
  }));
  $$('.jd-print').forEach(b=>b.addEventListener('click', ()=>{
    const j = depJournals().find(x => x.no === b.dataset.no);
    if(!j) return;
    const a = (S.data.assets||[]).find(x => x.code === j.asset_code)
      || { code:j.asset_code, name:j.asset_name || j.asset_code };
    openDepJournalView(a, j.ym, 'cetak');
  }));
  wireCoaLinks(document);
}


/* ---------- Export dokumen jurnal penyusutan ---------- */
function exportDepJournalPdf(a, j){
  if(!libsReady('pdf')) return;
  const nmOf = c => (coaByCode(c)||{}).name || '';
  const doc = new window.jspdf.jsPDF({unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Jurnal Penyusutan',
    `${j.no} · ${a.code} — ${a.name} · periode ${ymName(j.ym)}`);
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['Keterangan','Isi']],
    body: [['No. Jurnal', j.no], ['Tanggal Jurnal', fmtD(j.date)],
           ['Aset', `[${a.code}] ${a.name}`], ['Periode', ymName(j.ym)]],
    columnStyles:{0:{cellWidth:150, fontStyle:'bold'}}
  }));
  doc.autoTable(Object.assign({}, AT, {
    startY: doc.lastAutoTable.finalY + 14,
    head: [['Kode Akun','Nama Akun','Debet (Rp)','Kredit (Rp)']],
    body: [
      [j.expense_account, nmOf(j.expense_account), frRp(j.amount), ''],
      [j.accum_account, nmOf(j.accum_account), '', frRp(j.amount)]
    ],
    foot: [['', 'TOTAL', frRp(j.amount), frRp(j.amount)]],
    columnStyles:{2:{halign:'right'}, 3:{halign:'right'}}
  }));
  let y2 = doc.lastAutoTable.finalY + 18;
  doc.setFontSize(9); doc.setTextColor(90);
  doc.text('KETERANGAN JURNAL', 40, y2);
  doc.setTextColor(20);
  doc.text(doc.splitTextToSize(j.desc || '—', 515), 40, y2 + 14);
  pdfFooter(doc);
  doc.save(`ecclivion-${j.no.toLowerCase()}.pdf`);
  toast('PDF jurnal penyusutan berhasil diunduh');
}

async function exportDepJournalExcel(a, j){
  if(!excelJsSiap()) return;
  const nmOf = c => (coaByCode(c)||{}).name || '';
  await excelJsUnduh({
    filename: `ecclivion-${j.no.toLowerCase()}.xlsx`,
    sheetName: 'Jurnal Penyusutan',
    title: 'JURNAL PENYUSUTAN',
    subtitle: `${j.no} · ${a.code} — ${a.name} · periode ${ymName(j.ym)}`,
    headers: ['Kode Akun','Nama Akun','Debet (Rp)','Kredit (Rp)'],
    rows: [
      [j.expense_account, nmOf(j.expense_account), Math.round(j.amount), ''],
      [j.accum_account, nmOf(j.accum_account), '', Math.round(j.amount)],
      ['', 'TOTAL', Math.round(j.amount), Math.round(j.amount)]
    ],
    colWidths: [16, 46, 20, 20],
    info: [['No. Jurnal', j.no], ['Tanggal Jurnal', j.date],
           ['Aset', `[${a.code}] ${a.name}`], ['Periode', ymName(j.ym)],
           ['Keterangan', j.desc || '—']]
  });
  toast('Excel jurnal penyusutan berhasil diunduh');
}

/* ============================================================
   EXPORT ASET TETAP, DEPRESIASI & JURNAL
   ============================================================ */
const coaFull = code => { const a = coaByCode(code); return code ? (a ? `${code} — ${a.name}` : code) : '—'; };
const schedPeriod = (a, k) => {
  const [sy,sm] = depStartOf(a).split('-').map(Number);
  const from = new Date(sy, sm-1+(k-1)*12, 1), to = new Date(sy, sm-1+k*12, 0);
  const f = d => d.toLocaleDateString('id-ID',{month:'short', year:'numeric'});
  return `${f(from)} — ${f(to)}`;
};
function asetFilterText(){
  const parts = [];
  if(S.aset.q.trim()) parts.push(`Kata kunci: "${S.aset.q.trim()}"`);
  if(S.aset.cat) parts.push(`Kategori: ${S.aset.cat}`);
  if(S.aset.status) parts.push(`Status: ${S.aset.status}`);
  return parts.join('  ·  ');
}

/* ---------- Daftar Aset Tetap ---------- */
function exportAssetsExcel(){
  if(!libsReady('xlsx')) return;
  const rows = assetRows(), ym = depRecognizedThroughMonth(), filt = asetFilterText();
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.map(a=>({
    'Kode Aset':a.code, 'Nama Aset':a.name, 'Kategori':a.category, 'Jenis Sumber':a.source_type,
    'Lokasi':a.location||'-', 'Tanggal Pembelian':a.purchase_date,
    'Harga Pembelian':Math.round(+a.price||0), 'Nilai Residu':Math.round(+a.residual||0),
    'Umur (thn)':a.life??'-', 'Mulai Penyusutan':depStartOf(a)||'-', 'Metode':isDepreciable(a)?a.method:'-',
    'Penyusutan / Bulan':Math.round(monthlyDepAt(a,ym)),
    'Akum. Penyusutan s/d Neraca Pembuka':Math.round(accumAtOb(a)),
    'Akumulasi Penyusutan':Math.round(accumRecognized(a)),
    'Nilai Buku':Math.round(bookRecognized(a)),
    'Kondisi':a.condition, 'Status':a.status, 'Depresiasi':isDepreciable(a)?'Ya':'Tidak / Berhenti',
    'Nomor Legalitas':a.legal_number||'-', 'Dokumen Legalitas':a.legal_doc_name||'-',
    'Akun Aset':coaFull(a.asset_account), 'Akun Biaya Penyusutan':coaFull(a.dep_expense_account),
    'Akun Akumulasi Penyusutan':coaFull(a.accum_dep_account), 'Deskripsi':a.description||'-'
  }))), 'Daftar Aset Tetap');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Info':'Tanggal Export','Nilai':TODAY.toLocaleDateString('id-ID')},
    {'Info':'Posisi Nilai Buku (pembukuan)','Nilai':ymName(ym)},
    {'Info':'Tanggal Neraca Pembuka','Nilai':obDateSet()},
    {'Info':'Filter Aktif','Nilai':filt || 'Tidak ada (seluruh aset)'},
    {'Info':'Jumlah Aset','Nilai':`${rows.length} dari ${(S.data.assets||[]).length}`},
    {'Info':'Total Harga Perolehan','Nilai':Math.round(rows.reduce((s,a)=>s+(+a.price||0),0))},
    {'Info':'Total Nilai Buku','Nilai':Math.round(rows.reduce((s,a)=>s+bookRecognized(a),0))}
  ]), 'Info Export');
  XLSX.writeFile(wb, `ecclivion-aset-tetap-${today8()}.xlsx`);
  toast(`Excel berisi ${rows.length} aset berhasil diunduh`);
}

function exportAssetsPdf(){
  if(!libsReady('pdf')) return;
  const rows = assetRows(), ym = depRecognizedThroughMonth(), filt = asetFilterText();
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Daftar Aset Tetap',
    `${rows.length} aset${filt?' (sesuai filter aktif)':''} · posisi ${ymName(ym)}`);
  if(filt){
    doc.setFont('helvetica','italic'); doc.setFontSize(8.5); doc.setTextColor(122,82,0);
    doc.text(`Filter aktif — ${filt}`, 28, y); y += 14;
  }
  const tot = rows.reduce((s,a)=>s+(+a.price||0),0), bv = rows.reduce((s,a)=>s+bookRecognized(a),0);
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['Kode','Nama Aset','Kategori','Sumber','Tgl Pembelian','Harga Pembelian','Nilai Buku','Kondisi','Status','Akun Aset']],
    body: rows.map(a=>[a.code, a.name + (a.location?`\n${a.location}`:''), a.category, a.source_type,
      fmtD(a.purchase_date), fmtRp(a.price), fmtRp(bookRecognized(a)) + (isDepreciable(a)?'':' *'),
      a.condition, a.status, coaFull(a.asset_account)]),
    columnStyles:{ 0:{fontStyle:'bold', cellWidth:70}, 1:{cellWidth:150},
      5:{halign:'right'}, 6:{halign:'right'} },
    foot: [['','','','','Total', fmtRp(tot), fmtRp(bv), '', '', '']],
    footStyles:{fillColor:[222,232,244], textColor:NAVY, fontStyle:'bold', fontSize:8, halign:'right'}
  }));
  let fy = doc.lastAutoTable.finalY + 12;
  doc.setFont('helvetica','italic'); doc.setFontSize(8); doc.setTextColor(120,132,150);
  doc.text('* Aset tidak disusutkan (mis. tanah) atau penyusutan dihentikan.', 28, fy);
  pdfFooter(doc);
  doc.save(`ecclivion-aset-tetap-${today8()}.pdf`);
  toast(`PDF berisi ${rows.length} aset berhasil diunduh`);
}

/* ---------- Depresiasi ---------- */
function exportDepExcel(){
  if(!libsReady('xlsx')) return;
  const list = (S.data.assets||[]).filter(isDepreciable).sort((a,b)=>a.code.localeCompare(b.code));
  const ym = depRecognizedThroughMonth();      // posisi pembukuan, bukan kalender
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(list.map(a=>({
    'Kode Aset':a.code, 'Nama Aset':a.name, 'Metode':a.method, 'Mulai Penyusutan':depStartOf(a),
    'Umur (thn)':a.life, 'Harga Pembelian':Math.round(+a.price||0), 'Nilai Residu':Math.round(+a.residual||0),
    'Penyusutan / Tahun':Math.round(monthlyDepAt(a,ym)*12), 'Penyusutan / Bulan':Math.round(monthlyDepAt(a,ym)),
    'Akumulasi s.d. Bulan Ini':Math.round(accumRecognized(a)), 'Nilai Buku':Math.round(bookRecognized(a)),
    'Akun Biaya Penyusutan':coaFull(a.dep_expense_account), 'Akun Akumulasi':coaFull(a.accum_dep_account)
  }))), 'Ringkasan Depresiasi');
  const sched = [];
  list.forEach(a=>depSchedule(a).forEach(r=>sched.push({
    'Kode Aset':a.code, 'Nama Aset':a.name, 'Metode':a.method, 'Tahun Ke':r.year,
    'Periode':schedPeriod(a,r.year), 'Nilai Buku Awal':Math.round(r.bvStart),
    'Beban Penyusutan / Tahun':Math.round(r.dep), 'Beban / Bulan':Math.round(r.dep/12),
    'Akumulasi':Math.round(r.accum), 'Nilai Buku Akhir':Math.round(r.bv)
  })));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sched), 'Jadwal Penyusutan');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Info':'Tanggal Export','Nilai':TODAY.toLocaleDateString('id-ID')},
    {'Info':'Posisi','Nilai':ymName(ym)},
    {'Info':'Metode Tersedia','Nilai':'Straight Line (garis lurus) & Double Declining (penurunan saldo berganda)'},
    {'Info':'Jumlah Aset Disusutkan','Nilai':list.length}
  ]), 'Info Export');
  XLSX.writeFile(wb, `ecclivion-depresiasi-${today8()}.xlsx`);
  toast(`Excel depresiasi ${list.length} aset berhasil diunduh`);
}

function exportDepPdf(){
  if(!libsReady('pdf')) return;
  const list = (S.data.assets||[]).filter(isDepreciable).sort((a,b)=>a.code.localeCompare(b.code));
  const ym = depRecognizedThroughMonth();      // posisi pembukuan, bukan kalender
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Depresiasi Aset Tetap',
    `${list.length} aset disusutkan · posisi ${ymName(ym)} · ${TODAY.toLocaleDateString('id-ID')}`);
  const totD = list.reduce((s,a)=>s+monthlyDepAt(a,ym),0),
        totA = list.reduce((s,a)=>s+accumRecognized(a),0),
        totB = list.reduce((s,a)=>s+bookRecognized(a),0);
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['Kode','Nama Aset','Metode','Mulai','Umur','Harga Pembelian','Nilai Residu','Penyusutan/Bln','Akumulasi','Nilai Buku']],
    body: list.map(a=>[a.code, a.name, a.method, ymName(depStartOf(a)), `${a.life} thn`,
      fmtRp(a.price), fmtRp(a.residual), fmtRp(monthlyDepAt(a,ym)), fmtRp(accumRecognized(a)), fmtRp(bookRecognized(a))]),
    columnStyles:{0:{fontStyle:'bold', cellWidth:66}, 1:{cellWidth:140},
      5:{halign:'right'},6:{halign:'right'},7:{halign:'right'},8:{halign:'right'},9:{halign:'right'}},
    foot: [['','','','','Total','','', fmtRp(totD), fmtRp(totA), fmtRp(totB)]],
    footStyles:{fillColor:[222,232,244], textColor:NAVY, fontStyle:'bold', fontSize:8, halign:'right'}
  }));
  // jadwal per aset
  list.forEach(a=>{
    let sy = doc.lastAutoTable.finalY + 26;
    if(sy > doc.internal.pageSize.getHeight() - 140){ doc.addPage('a4','landscape');
      sy = pdfHeader(doc, 'Depresiasi Aset Tetap — Jadwal', `posisi ${ymName(ym)}`); }
    doc.setFillColor(...GOLD); doc.rect(28, sy-10, 3, 12, 'F');
    doc.setFont('helvetica','bold'); doc.setFontSize(10); doc.setTextColor(...NAVY);
    doc.text(`Jadwal Penyusutan — ${a.code} · ${a.name} (${a.method})`, 38, sy);
    doc.autoTable(Object.assign({}, AT, {
      startY: sy + 8,
      head: [['Thn','Periode','Nilai Buku Awal','Beban / Tahun','Beban / Bulan','Akumulasi','Nilai Buku Akhir']],
      body: depSchedule(a).map(r=>[r.year, schedPeriod(a,r.year), fmtRp(r.bvStart), fmtRp(r.dep),
        fmtRp(r.dep/12), fmtRp(r.accum), fmtRp(r.bv)]),
      columnStyles:{2:{halign:'right'},3:{halign:'right'},4:{halign:'right'},5:{halign:'right'},6:{halign:'right'}}
    }));
  });
  pdfFooter(doc);
  doc.save(`ecclivion-depresiasi-${today8()}.pdf`);
  toast(`PDF depresiasi ${list.length} aset berhasil diunduh`);
}

/* ---------- Jurnal Depresiasi ---------- */
/* Baris untuk export jurnal depresiasi: seluruh jurnal yang sudah disetujui.
   Menu Depresiasi kini per aset per bulan, sehingga export mengikuti daftar
   jurnal yang benar-benar ada — bukan hitungan satu bulan untuk semua aset. */
function jurnalRows(){
  const aset = c => (S.data.assets||[]).find(x=>x.code===c) || {};
  return depJournals().filter(j=>j.status==='Sudah Dijurnal')
    .slice().sort((x,y)=>(x.ym||'').localeCompare(y.ym||'') || String(x.no).localeCompare(String(y.no)))
    .map(j=>({ j, a: aset(j.asset_code), amt: +j.amount||0 }));
}

function exportJurnalExcel(){
  if(!libsReady('xlsx')) return;
  const rows = jurnalRows();
  if(!rows.length) return Swal.fire('Belum ada jurnal penyusutan yang disetujui.');
  const total = rows.reduce((s,r)=>s+r.amt,0);
  const wb = XLSX.utils.book_new();
  const data = rows.map(({j,a,amt},i)=>({
    'No':i+1, 'No. Jurnal':j.no, 'Tanggal Jurnal':j.date, 'Periode':ymName(j.ym),
    'Kode Aset':j.asset_code, 'Nama Aset':a.name||j.asset_name||'', 'Metode':a.method||'-',
    'Kode Akun Debit':j.expense_account||'-', 'Akun Debit (Biaya Penyusutan)':coaFull(j.expense_account),
    'Kode Akun Kredit':j.accum_account||'-', 'Akun Kredit (Akumulasi Penyusutan)':coaFull(j.accum_account),
    'Debit':Math.round(amt), 'Kredit':Math.round(amt), 'Keterangan':j.desc||''
  }));
  data.push({'No':'', 'No. Jurnal':'', 'Tanggal Jurnal':'', 'Periode':'', 'Kode Aset':'',
    'Nama Aset':'TOTAL', 'Metode':'', 'Kode Akun Debit':'', 'Akun Debit (Biaya Penyusutan)':'',
    'Kode Akun Kredit':'', 'Akun Kredit (Akumulasi Penyusutan)':'',
    'Debit':Math.round(total), 'Kredit':Math.round(total), 'Keterangan':''});
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), 'Jurnal Depresiasi');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Info':'Jumlah Jurnal','Nilai':rows.length},
    {'Info':'Periode Terawal','Nilai':ymName(rows[0].j.ym)},
    {'Info':'Periode Terakhir','Nilai':ymName(rows[rows.length-1].j.ym)},
    {'Info':'Total Debit = Kredit','Nilai':Math.round(total)}
  ]), 'Info Export');
  XLSX.writeFile(wb, `ecclivion-jurnal-depresiasi-${today8()}.xlsx`);
  toast('Excel jurnal depresiasi berhasil diunduh');
}

function exportJurnalPdf(){
  if(!libsReady('pdf')) return;
  const rows = jurnalRows();
  if(!rows.length) return Swal.fire('Belum ada jurnal penyusutan yang disetujui.');
  const total = rows.reduce((s,r)=>s+r.amt,0);
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Jurnal Depresiasi Aset Tetap',
    `${rows.length} jurnal disetujui · ${ymName(rows[0].j.ym)} — ${ymName(rows[rows.length-1].j.ym)}`);
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['No','No. Jurnal','Tanggal','Periode','Aset','Akun Debit (Biaya Penyusutan)','Akun Kredit (Akumulasi)','Debit','Kredit']],
    body: rows.map(({j,a,amt},i)=>[i+1, j.no, fmtD(j.date), ymName(j.ym),
      `${j.asset_code}\n${a.name||j.asset_name||''}`, coaFull(j.expense_account), coaFull(j.accum_account),
      fmtRp(amt), fmtRp(amt)]),
    columnStyles:{0:{cellWidth:24, halign:'center'}, 4:{cellWidth:130},
      7:{halign:'right', cellWidth:78}, 8:{halign:'right', cellWidth:78}},
    foot: [['','','','','','','Total', fmtRp(total), fmtRp(total)]],
    footStyles:{fillColor:[222,232,244], textColor:NAVY, fontStyle:'bold', fontSize:8.5, halign:'right'}
  }));
  let fy = doc.lastAutoTable.finalY + 14;
  if(fy < doc.internal.pageSize.getHeight() - 60){
    doc.setFont('helvetica','italic'); doc.setFontSize(8.5); doc.setTextColor(120,132,150);
    doc.text('Jurnal: Debit Biaya Penyusutan (laporan aktivitas), Kredit Akumulasi Penyusutan (kontra aset di neraca).', 28, fy);
  }
  pdfFooter(doc);
  doc.save(`ecclivion-jurnal-depresiasi-${today8()}.pdf`);
  toast('PDF jurnal depresiasi berhasil diunduh');
}
