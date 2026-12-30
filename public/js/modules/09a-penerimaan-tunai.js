/* Ecclivion — 09-penerimaan.js
   Penerimaan: tunai, penagihan, approval, jurnal, piutang
   Bagian dari app.js yang dipecah per modul. Urutan pemuatan
   ditentukan di index.html dan tidak boleh diubah. */
"use strict";
/* ============================================================
   PENERIMAAN TUNAI (cash receipts)
   ============================================================ */
const FUND_TYPES = ['Dana tanpa pembatasan','Dana dengan pembatasan'];
const RCPT_STATUSES = ['Draft','Pending','Disetujui','Ditolak','Sudah Dijurnal'];
const apiReceiptAdd    = r => apiCall('/api/cash-receipts','POST',r);
const apiReceiptSave   = r => apiCall(`/api/cash-receipts/${r.id}`,'PUT',r);
const apiReceiptDelete = id => apiCall(`/api/cash-receipts/${id}`,'DELETE');

const rcptStatusChip = st => uStatusChip(st);
/* Chip status terpadu (Approval Penerimaan) */
function uStatusChip(st){
  const s = st||'Draft';
  if(s==='Sudah Dijurnal') return `<span class="chip" style="background:#E3ECFB;color:#1257A6">Sudah Dijurnal</span>`;
  if(s==='Disetujui' || s==='Approved') return `<span class="chip up">${s==='Approved'?'Approved':'Disetujui'}</span>`;
  if(s==='Pending') return `<span class="chip" style="background:#FFF4DE;color:#B07800">Pending</span>`;
  if(s==='Ditolak') return `<span class="chip down">Ditolak</span>`;
  return `<span class="chip flat">Draft</span>`;
}
const actByCode = code => (S.data.activities||[]).find(a=>a.code===code);
const MONTH_ID = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];

/* Tautan lintas menu */
function actLink(code){
  return code ? `<a href="#/kegiatan" class="xref-link act-link" data-code="${esc(code)}" title="Buka di menu Kegiatan">${esc(code)}</a>` : '—';
}
function incBudLink(code){
  return code ? `<a href="#/anggaran-penerimaan" class="xref-link incbud-link" data-code="${esc(code)}" title="Buka di Anggaran Penerimaan">${esc(code)}</a>` : '—';
}
function wireReceiptLinks(root){
  root.querySelectorAll('.act-link').forEach(a=>a.addEventListener('click', e=>{
    e.preventDefault();
    S.keg = {q:a.dataset.code, dept:'', type:''};
    document.querySelector('.modal-overlay')?.remove();
    location.hash = '#/kegiatan';
  }));
  root.querySelectorAll('.incbud-link').forEach(a=>a.addEventListener('click', e=>{
    e.preventDefault();
    S.incBud = Object.assign(S.incBud||{year:defaultBudgetYear(), per:10, page:1}, {q:a.dataset.code, page:1});
    document.querySelector('.modal-overlay')?.remove();
    location.hash = '#/anggaran-penerimaan';
  }));
}

/* Realisasi Anggaran Penerimaan mengikuti penerimaan yang sudah dijurnal */
async function adjustIncomeRealization(code, year, delta){
  const b = (S.data.budgets||[]).find(x=>x.type==='Penerimaan' && x.code===code && x.year===year);
  if(!b || !delta) return false;
  // (dihapus) dahulu di sini realisasi ditambah manual ke penghitung tersimpan.
  // Realisasi kini selalu dihitung ulang dari jurnal terposting lewat bReal().
  try{ await apiBudgetSave(b); }catch(e){}
  return true;
}
const receiptFiscalYear = date => fiscalYearOf(date);   // tahun buku mengikuti Setting Pengguna

function renderCashReceipts(){
  const years = fiscalYearList();
  S.rcpt = S.rcpt || {year:''+(years[0]||new Date().getFullYear()), month:'', fYear:''+(years[0]||new Date().getFullYear()), fMonth:'', status:'', fStatus:'', q:'', per:10, page:1};
  const st = S.rcpt;
  $('#content').innerHTML = `
    <div class="bud-pills">
      <span class="bar-spacer"></span>
      <button class="btn btn-ghost btn-sm" id="rcPdf" title="Unduh penerimaan tunai sebagai PDF (sesuai filter aktif)">${IC.download} PDF</button>
      <button class="btn btn-ghost btn-sm" id="rcXls" title="Unduh penerimaan tunai sebagai Excel (sesuai filter aktif)">${IC.download} Excel</button>
      <button class="btn btn-gold btn-sm" id="rcAdd" ${(hasPerm('manage_receipt')||hasPerm('create_receipt'))?'':'disabled'}>${IC.plus} Tambah Penerimaan Tunai</button>
    </div>
    <div class="card" style="padding:14px 18px; margin-bottom:14px; display:flex; gap:14px; flex-wrap:wrap; align-items:flex-end">
      <div class="f-item" style="min-width:140px"><label for="rcYear">Tahun</label>
        <select id="rcYear">${years.map(y=>`<option ${st.fYear==''+y?'selected':''}>${y}</option>`).join('')}</select>
      </div>
      <div class="f-item" style="min-width:180px"><label for="rcMonth">Bulan</label>
        <select id="rcMonth"><option value="">Semua Bulan</option>
          ${MONTH_ID.map((m,i)=>`<option value="${i+1}" ${st.fMonth==''+(i+1)?'selected':''}>${m}</option>`).join('')}</select>
      </div>
      <div class="f-item" style="min-width:170px"><label for="rcStatus">Status</label>
        <select id="rcStatus"><option value="">Semua Status</option>
          ${RCPT_STATUSES.map(s=>`<option value="${s}" ${st.fStatus===s?'selected':''}>${s}</option>`).join('')}</select>
      </div>
      <button class="btn btn-blue btn-sm" id="rcApply" style="margin-bottom:2px">Terapkan</button>
      <button class="btn btn-ghost btn-sm" id="rcReset" style="margin-bottom:2px">Reset</button>
    </div>
    <div class="card table-card">
      <div class="table-tools" style="padding:16px 18px 10px; display:flex; align-items:center; gap:12px; flex-wrap:wrap">
        <label style="font-size:12px; color:var(--muted)">Tampilkan
          <select class="mini" id="rcPer">${[10,25,50,100].map(n=>`<option ${st.per===n?'selected':''}>${n}</option>`).join('')}</select> entri
        </label>
        <span class="bar-spacer"></span>
        <div class="search-wrap" style="max-width:240px">${IC.search}
          <input class="search-input" id="rcQ" type="search" placeholder="Search…" value="${esc(st.q)}" aria-label="Cari penerimaan tunai">
        </div>
      </div>
      <div class="table-wrap">
        <table class="data bud-table">
          <thead><tr>
            <th style="white-space:nowrap">Tanggal</th><th>No. Bukti</th><th>Nama Kegiatan</th>
            <th>Tipe Dana</th><th>Pelanggan</th><th>No. Rekening Bank</th>
            <th style="text-align:right">Nominal</th><th>Nomor Referensi</th><th>Keterangan</th>
            <th style="text-align:center">Status</th><th style="width:120px; text-align:center">Aksi</th>
          </tr></thead>
          <tbody id="rcBody"></tbody>
          <tfoot id="rcFoot"></tfoot>
        </table>
      </div>
      <div class="table-foot" style="display:flex; align-items:center; gap:10px; flex-wrap:wrap">
        <span id="rcInfo"></span><span class="bar-spacer"></span>
        <button class="btn btn-ghost btn-sm" id="rcPrev">Sebelumnya</button>
        <div class="page-btns" id="rcPages"></div>
        <button class="btn btn-ghost btn-sm" id="rcNext">Selanjutnya</button>
      </div>
    </div>`;
  $('#rcApply').addEventListener('click', ()=>{ st.year=$('#rcYear').value; st.month=$('#rcMonth').value; st.status=$('#rcStatus').value; st.page=1; drawCashReceipts(); });
  $('#rcReset').addEventListener('click', ()=>{
    Object.assign(st, {year:''+(years[0]||''), month:'', fYear:''+(years[0]||''), fMonth:'', status:'', fStatus:'', q:'', page:1});
    renderCashReceipts();
  });
  $('#rcYear').addEventListener('change', e=>{ st.fYear=e.target.value; });
  $('#rcMonth').addEventListener('change', e=>{ st.fMonth=e.target.value; });
  $('#rcStatus').addEventListener('change', e=>{ st.fStatus=e.target.value; });
  $('#rcQ').addEventListener('input', e=>{ st.q=e.target.value; st.page=1; drawCashReceipts(); });
  $('#rcPer').addEventListener('change', e=>{ st.per=+e.target.value; st.page=1; drawCashReceipts(); });
  $('#rcPrev').addEventListener('click', ()=>{ if(st.page>1){ st.page--; drawCashReceipts(); } });
  $('#rcNext').addEventListener('click', ()=>{ st.page++; drawCashReceipts(); });
  $('#rcAdd').addEventListener('click', (e)=>{ if(e.currentTarget.disabled || (!hasPerm('manage_receipt') && !hasPerm('create_receipt'))) return; openCashReceiptForm(null); });
  $('#rcPdf').addEventListener('click', exportCashReceiptsPdf);
  $('#rcXls').addEventListener('click', exportCashReceiptsExcel);
  drawCashReceipts();
}

function cashReceiptRows(){
  const st = S.rcpt, q = st.q.trim().toLowerCase();
  return (S.data.cash_receipts||[]).filter(r=>{
    if(st.year && fiscalYearOf(r.date)!==fiscalNorm(st.year)) return false;
    if(st.month && (+r.date.slice(5,7))!==(+st.month)) return false;
    if(st.status && (r.status||'Draft')!==st.status) return false;
    if(q){
      const act = actByCode(r.code);
      if(![r.doc, r.code, act&&act.name, r.fund, r.customer, r.bank, coaFull(r.bank), r.ref, r.desc, r.status]
        .some(v=>(v||'').toLowerCase().includes(q))) return false;
    }
    return true;
  }).sort((a,b)=>b.date.localeCompare(a.date) || (+b.id)-(+a.id));
}

function drawCashReceipts(){
  const st = S.rcpt, rows = cashReceiptRows();
  const totalPages = Math.max(1, Math.ceil(rows.length/st.per));
  st.page = Math.min(st.page, totalPages);
  const slice = rows.slice((st.page-1)*st.per, st.page*st.per);
  $('#rcBody').innerHTML = slice.length ? slice.map(r=>{
    const act = actByCode(r.code), pending = r.status!=='Sudah Dijurnal';
    return `
    <tr>
      <td style="white-space:nowrap">${fmtD(r.date)}</td>
      <td style="white-space:nowrap; font-weight:700">${esc(r.doc)}</td>
      <td><div>${actLink(r.code)}</div><div class="no">${esc(act?act.name:'—')} · ${incBudLink(r.code)} <span class="muted" style="font-size:10px">anggaran</span></div></td>
      <td class="muted" style="font-size:12px">${esc(r.fund)}</td>
      <td class="muted">${esc(r.customer||'—')}</td>
      <td style="font-size:12px">${coaLink(r.bank)}</td>
      <td style="text-align:right; white-space:nowrap; font-weight:700">${fmtRp(r.amount)}</td>
      <td class="muted">${esc(r.ref||'—')}</td>
      <td class="muted" style="max-width:220px">${esc(r.desc||'—')}</td>
      <td style="text-align:center">${rcptStatusChip(r.status)}</td>
      <td class="row-act" style="text-align:center">
        <button class="icon-btn rc-view" data-id="${r.id}" title="Lihat Detail" aria-label="Lihat detail">${IC.eye}</button>
        ${r.status==='Draft'||r.status==='Ditolak'?`<button class="icon-btn rc-submit" data-id="${r.id}" title="Submit Approval" aria-label="Ajukan untuk persetujuan" style="color:#1257A6" ${(hasPerm('manage_receipt')||hasPerm('create_receipt'))?'':'disabled'}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:18px;height:18px"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg></button>`:''}
        ${r.status==='Disetujui' && !rjByReceipt(r.id)?`<button class="icon-btn rc-mkjrnl" data-id="${r.id}" title="Buat Draft Jurnal" aria-label="Buat Draft Jurnal" style="color:#1257A6" ${(hasPerm('manage_receipt')||hasPerm('post_receipt_journal'))?'':'disabled'}>${IC.journal}</button>`:''}
        ${r.status==='Disetujui' && rjByReceipt(r.id)?`<span class="muted" style="font-size:10px;padding:0 4px">jurnal dibuat</span>`:''}
        ${r.status==='Draft'||r.status==='Ditolak'?`<button class="icon-btn danger rc-del" data-id="${r.id}" title="Hapus" aria-label="Hapus" ${(hasPerm('manage_receipt')||hasPerm('delete_receipt'))?'':'disabled'}>${IC.trash}</button>`:''}
        ${r.status==='Draft'||r.status==='Ditolak'?`<button class="icon-btn rc-edit" data-id="${r.id}" title="Edit" aria-label="Ubah" ${(hasPerm('manage_receipt')||hasPerm('edit_receipt'))?'':'disabled'}>${IC.edit}</button>`:''}
      </td>
    </tr>`;}).join('') : `<tr><td colspan="11" style="text-align:center;padding:34px;color:var(--muted)">Belum ada penerimaan tunai untuk periode ini.</td></tr>`;
  const tot = rows.reduce((s,r)=>s+(+r.amount||0),0);
  $('#rcFoot').innerHTML = rows.length ? `
    <tr class="bud-total">
      <td></td><td></td><td></td><td></td><td></td><td style="text-align:right; font-weight:800">TOTAL</td>
      <td style="text-align:right; font-weight:800">${fmtRp(tot)}</td>
      <td></td><td></td><td></td><td></td>
    </tr>` : '';
  $('#rcInfo').textContent = rows.length
    ? `Menampilkan ${(st.page-1)*st.per+1} sampai ${Math.min(st.page*st.per, rows.length)} dari ${rows.length} entri`
    : 'Tidak ada entri';
  const nums = [];
  for(let n=1; n<=totalPages; n++){
    if(n===1 || n===totalPages || Math.abs(n-st.page)<=2) nums.push(n);
    else if(nums[nums.length-1]!=='…') nums.push('…');
  }
  $('#rcPages').innerHTML = nums.map(n=>n==='…'
    ? `<span class="page-ellipsis">…</span>`
    : `<button class="page-num ${n===st.page?'on':''}" data-p="${n}">${n}</button>`).join('');
  $$('#rcPages .page-num').forEach(b=>b.addEventListener('click', ()=>{ st.page=+b.dataset.p; drawCashReceipts(); }));
  $('#rcPrev').disabled = st.page<=1;
  $('#rcNext').disabled = st.page>=totalPages;
  wireCoaLinks(document); wireReceiptLinks(document);
  const find = id => S.data.cash_receipts.find(r=>r.id===+id);
  $$('.rc-view').forEach(b=>b.addEventListener('click', ()=>openCashReceiptDetail(find(b.dataset.id))));
  $$('.rc-edit').forEach(b=>b.addEventListener('click', ()=>openCashReceiptForm(find(b.dataset.id))));
  $$('.rc-post').forEach(b=>b.addEventListener('click', ()=>postCashReceipt(find(b.dataset.id))));
  $$('.rc-mkjrnl').forEach(b=>b.addEventListener('click', ()=>openReceiptJournalForm(find(b.dataset.id))));
  $$('.rc-submit').forEach(b=>b.addEventListener('click', ()=>openCashReceiptDetail(find(b.dataset.id), 'submit')));
  $$('.rc-del').forEach(b=>b.addEventListener('click', ()=>deleteCashReceipt(find(b.dataset.id))));
}

/* Prosedur pengajuan: Draft/Ditolak -> Pending (menunggu Approval Penerimaan) */
async function submitCashReceipt(r){
  if(!r || (r.status!=='Draft' && r.status!=='Ditolak')) return;
  if(!confirm(`Ajukan penerimaan ${r.doc} (${fmtRp(r.amount)}) untuk persetujuan?`)) return;
  const prev = {status:r.status, approved_by:r.approved_by};
  r.status = 'Pending'; r.approved_by = null;
  try{ await apiReceiptSave(r); toast('Penerimaan diajukan — menunggu persetujuan'); if($('#rcBody')) drawCashReceipts(); }
  catch(err){ Object.assign(r, prev); Swal.fire(err.message); }
}

/* Prosedur jurnal: hanya penerimaan Disetujui; posting menambah realisasi Anggaran Penerimaan */
async function postCashReceipt(r){
  if(!r || r.status==='Sudah Dijurnal') return;
  if(r.status!=='Disetujui'){
    Swal.fire('Penerimaan harus disetujui terlebih dahulu melalui menu Approval Penerimaan sebelum dijurnal.');
    return;
  }
  if(!confirm(`Jurnal penerimaan ${r.doc} (${fmtRp(r.amount)})?\nNominal akan menambah realisasi Anggaran Penerimaan kegiatan ${r.code}.`)) return;
  r.status = 'Sudah Dijurnal';
  try{
    await apiReceiptSave(r);
    const ok = await adjustIncomeRealization(r.code, receiptFiscalYear(r.date), +r.amount);
    toast(ok ? 'Dijurnal — realisasi anggaran penerimaan diperbarui' : 'Dijurnal (anggaran kegiatan ini belum ada)');
    drawCashReceipts();
  }catch(err){ r.status='Disetujui'; Swal.fire(err.message); }
}

async function deleteCashReceipt(r){
  if(!r) return;
  const posted = r.status==='Sudah Dijurnal';
  if(!confirm(`Hapus penerimaan ${r.doc} (${fmtRp(r.amount)})?${posted?'\nRealisasi Anggaran Penerimaan kegiatan terkait akan dikurangi kembali.':''}`)) return;
  try{
    await apiReceiptDelete(r.id);
    S.data.cash_receipts = S.data.cash_receipts.filter(x=>x.id!==r.id);
    if(posted) await adjustIncomeRealization(r.code, receiptFiscalYear(r.date), -(+r.amount));
    toast('Penerimaan tunai dihapus'); drawCashReceipts();
  }catch(err){ Swal.fire(err.message); }
}

function openCashReceiptDetail(r, mode){
  if(!r) return;
  const act = actByCode(r.code);
  const m = mode || 'view';
  const submit = (m==='submit'), approve = (m==='approve'), view = (m==='view');
  const users = (S.data.app_users||[]);
  const defApv = r.approved_date || r.date || isoToday();
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Detail penerimaan tunai" style="max-width:980px">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">Rp</div>
        <div><h2>${esc(r.doc)}</h2>
        <div class="mh-sub">Penerimaan Tunai · ${fmtD(r.date)} · ${rcptStatusChip(r.status)}</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="stl-cards" style="grid-template-columns:repeat(3,1fr)">
          <div class="stl-card"><span>No. Bukti</span><b>${esc(r.doc)}</b></div>
          <div class="stl-card"><span>Tanggal Bukti</span><b>${fmtD(r.date)}</b></div>
          <div class="stl-card"><span>Status</span><b>${rcptStatusChip(r.status)}</b></div>
        </div>

        <div class="detail-sect">Informasi Penerimaan</div>
        <div class="detail-grid">
          ${dItem('Nomor Referensi', esc(r.ref||'—'))}
          ${dItem('Tipe Dana', esc(r.fund))}
          ${dItem('Pelanggan / Penyetor', esc(r.customer||'—'))}
          ${dItem('Nama Kegiatan', `${actLink(r.code)} — ${esc(act?act.name:'—')}`, true)}
          ${dItem('No. Rekening Bank', coaLink(r.bank), true)}
          ${dItem('Nominal Diterima', `<b style="color:#0E8A60">${fmtRp(r.amount)}</b>`)}
          ${dItem('Terbilang', `<i>${esc(terbilang(Math.round(+r.amount||0)))}</i>`, true)}
          ${dItem('Keterangan', esc(r.desc||'—'), true)}
        </div>

        ${(submit||approve||(view && r.approved_by))?`
        <div class="detail-sect">${approve?'Persetujuan':'Pengajuan Approval'}</div>
        <div class="form-grid" style="grid-template-columns:repeat(2,1fr); gap:14px 18px">
          <div class="f-item"><label for="rcApvUser">${submit?'User yang akan melakukan Approval':'User yang Menyetujui'} ${submit?'<span class="req">*</span>':''}</label>
            ${submit
              ? `<select id="rcApvUser">${users.map(u=>`<option value="${u.id}" ${((r.approver_name)===(u.full_name||u.username))?'selected':''}>${esc((u.full_name||u.username)+(u.email?' ('+u.email+')':''))}</option>`).join('')}</select>`
              : `<input value="${esc(r.approved_by||r.approver_name||CURRENT_USER)}" readonly style="background:#F3F5F9;font-weight:600">`}</div>
          ${approve
            ? `<div class="f-item"><label for="rcApvDate">Tanggal Disetujui <span class="req">*</span></label>
                 <input type="date" id="rcApvDate" value="${esc(defApv)}"><div class="f-hint">Dapat diubah.</div></div>`
            : (view && r.approved_date)
              ? `<div class="f-item"><label>Tanggal Disetujui</label><input value="${fmtD(r.approved_date)}" readonly style="background:#F3F5F9"></div>` : ''}
        </div>`:''}
      </div>
      <div class="modal-foot">
        ${view?`<button class="btn btn-danger" id="delBtn" ${(hasPerm('manage_receipt')||hasPerm('delete_receipt'))?'':'disabled'}>${IC.trash} Hapus</button>
          <button class="btn btn-ghost" id="rdXls" title="Export detail ke Excel">${IC.download} Excel</button>
          <button class="btn btn-ghost" id="rdPdf" title="Export detail ke PDF">${IC.download} PDF</button>`:''}
        <span style="flex:1"></span>
        ${submit ? `<button class="btn btn-ghost" id="closeBtn">Batal</button>
                    <button class="btn btn-ghost" id="editBtn" style="color:#C56A00;border-color:#F0C98A" ${(hasPerm('manage_receipt')||hasPerm('edit_receipt'))?'':'disabled'}>${IC.edit} Ubah</button>
                    <button class="btn btn-blue" id="rcSubmitBtn" ${(hasPerm('manage_receipt')||hasPerm('create_receipt'))?'':'disabled'}>Ajukan Approval</button>` : ''}
        ${approve ? `<button class="btn btn-ghost" id="closeBtn">Batal</button>
                     <button class="btn btn-danger" id="rcApvNo" ${(hasPerm('manage_receipt')||hasPerm('approve_receipt'))?'':'disabled'}>Ditolak</button>
                     <button class="btn btn-blue" id="rcApvYes" style="background:#22C55E;border-color:#22C55E" ${(hasPerm('manage_receipt')||hasPerm('approve_receipt'))?'':'disabled'}>Ya, Disetujui</button>` : ''}
        ${view ? `<button class="btn btn-ghost" id="closeBtn">Tutup</button>
          ${(r.status==='Draft'||r.status==='Ditolak')?`<button class="btn btn-gold" id="submitBtn" ${(hasPerm('manage_receipt')||hasPerm('create_receipt'))?'':'disabled'}>&#8679; Ajukan Approval</button>`:''}
          ${r.status==='Disetujui' && !rjByReceipt(r.id)?`<button class="btn btn-gold" id="mkjrnlBtn" ${(hasPerm('manage_receipt')||hasPerm('post_receipt_journal'))?'':'disabled'}>${IC.journal} Buat Draft Jurnal</button>`:''}
          ${r.status==='Disetujui' && rjByReceipt(r.id)?`<span class="muted" style="align-self:center;font-size:11px">jurnal sudah dibuat</span>`:''}
          ${(r.status==='Draft'||r.status==='Ditolak')?`<button class="btn btn-blue" id="editBtn" ${(hasPerm('manage_receipt')||hasPerm('edit_receipt'))?'':'disabled'}>${IC.edit} Ubah</button>`:''}` : ''}
      </div>
    </div>`);
  wireCoaLinks(box.el); wireReceiptLinks(box.el);
  box.el.querySelectorAll('.coa-link, .act-link, .incbud-link').forEach(a=>a.addEventListener('click', box.close));
  box.el.querySelector('#closeBtn').addEventListener('click', box.close);
  box.el.querySelector('#editBtn')?.addEventListener('click', ()=>{ box.close(); openCashReceiptForm(r); });
  box.el.querySelector('#rdPdf')?.addEventListener('click', ()=>exportCashReceiptDetailPdf(r));
  box.el.querySelector('#rdXls')?.addEventListener('click', ()=>exportCashReceiptDetailXls(r));
  box.el.querySelector('#submitBtn')?.addEventListener('click', ()=>{ box.close(); openCashReceiptDetail(r, 'submit'); });
  box.el.querySelector('#mkjrnlBtn')?.addEventListener('click', ()=>{ box.close(); openReceiptJournalForm(r); });
  box.el.querySelector('#delBtn')?.addEventListener('click', ()=>{ box.close(); deleteCashReceipt(r); });

  /* Ajukan approval — pilih user penyetuju */
  box.el.querySelector('#rcSubmitBtn')?.addEventListener('click', async e=>{
    const u = users.find(x=>x.id===+box.el.querySelector('#rcApvUser').value);
    if(!u){ Swal.fire('Pilih user yang akan melakukan approval.'); return; }
    e.target.disabled = true;
    const prev = {status:r.status, approver_name:r.approver_name, approved_by:r.approved_by};
    r.status = 'Pending'; r.approver_name = (u.full_name||u.username); r.approved_by = null;
    try{ await apiReceiptSave(r);
      toast(`Penerimaan diajukan ke ${r.approver_name} — masuk ke menu Approval Penerimaan`);
      box.close(); if($('#rcBody')) drawCashReceipts(); location.hash = '#/approval-penerimaan'; }
    catch(err){ Object.assign(r, prev); e.target.disabled=false; Swal.fire(err.message); }
  });

  /* Persetujuan */
  box.el.querySelector('#rcApvYes')?.addEventListener('click', async e=>{
    const tgl = box.el.querySelector('#rcApvDate').value;
    if(!tgl){ Swal.fire('Tanggal Disetujui wajib diisi.'); return; }
    e.target.disabled = true;
    const prev = {status:r.status, approved_by:r.approved_by, approved_date:r.approved_date};
    r.status = 'Disetujui'; r.approved_date = tgl;
    r.approved_by = r.approver_name || (typeof authName==='function' ? authName() : CURRENT_USER);
    try{ await apiReceiptSave(r); toast(`Penerimaan ${r.doc} disetujui`);
      box.close(); if($('#raBody')) drawReceiptApproval(); if($('#rcBody')) drawCashReceipts(); }
    catch(err){ Object.assign(r, prev); e.target.disabled=false; Swal.fire(err.message); }
  });
  box.el.querySelector('#rcApvNo')?.addEventListener('click', async ()=>{
    const alasan = prompt(`Alasan penolakan ${r.doc} (opsional):`, ''); if(alasan===null) return;
    const prev = {status:r.status};
    r.status = 'Ditolak'; r.reject_reason = alasan||null; r.approver_name = null;
    try{ await apiReceiptSave(r); toast('Penerimaan ditolak — kembali ke Draft');
      box.close(); if($('#raBody')) drawReceiptApproval(); if($('#rcBody')) drawCashReceipts(); }
    catch(err){ Object.assign(r, prev); Swal.fire(err.message); }
  });
}

/* ---------- Export detail Penerimaan Tunai (satu transaksi) ---------- */
function receiptDetailFields(r){
  const act = actByCode(r.code);
  return [
    ['Tanggal', fmtD(r.date)],
    ['No. Bukti', r.doc||'-'],
    ['Nama Kegiatan', `${r.code||''} — ${act?act.name:'-'}`],
    ['Tipe Dana', r.fund||'-'],
    ['Pelanggan', r.customer||'-'],
    ['No. Rekening Bank', coaFull(r.bank)],
    ['Nominal', fmtRp(r.amount)],
    ['Nomor Referensi', r.ref||'-'],
    ['Status', r.status||'Draft'],
    ['Keterangan', r.desc||'-']
  ];
}
async function exportCashReceiptDetailXls(r){
  const cap = captureModal(openCashReceiptDetail, r);
  await exportModalXls(cap, 'penerimaan-tunai', 'Detail Penerimaan');
}
function exportCashReceiptDetailPdf(r){
  const cap = captureModal(openCashReceiptDetail, r);
  exportModalPdf(cap, 'penerimaan-tunai');
}

function nextReceiptDoc(prefix){
  const nums = (S.data.cash_receipts||[])
    .map(r=>{ const m = (r.doc||'').match(new RegExp('^'+prefix+'-(\\d+)$')); return m? +m[1] : 0; });
  return `${prefix}-${String(Math.max(0,...nums)+1).padStart(3,'0')}`;
}

function openCashReceiptForm(item){
  const isNew = !item;
  if (isNew && !hasPerm('manage_receipt') && !hasPerm('create_receipt')) {
    Swal.fire('Anda tidak memiliki izin untuk menambah penerimaan tunai.');
    return;
  }
  if (!isNew && !hasPerm('manage_receipt') && !hasPerm('edit_receipt')) {
    Swal.fire('Anda tidak memiliki izin untuk mengubah penerimaan tunai.');
    return;
  }
  const v = item || {date:isoToday(), doc:nextReceiptDoc('CASH'),
    code:'', fund:'Dana tanpa pembatasan', customer:'', bank:'', amount:0, ref:'', desc:'', status:'Draft'};
  const acts = (S.data.activities||[]).filter(a=>a.type==='Penerimaan');
  const banks = (S.data.accounts||[]).filter(a=>a.type==='Aset' && a.classification==='Detail' && a.code.startsWith('111'));
  const customers = (S.data.contacts||[]).filter(c=>c.type==='customer');
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="${isNew?'Tambah':'Ubah'} penerimaan tunai">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">Rp</div>
        <div><h2>${isNew?'Tambah Penerimaan Tunai':'Ubah Penerimaan Tunai'}</h2>
        <div class="mh-sub">Pencatatan penerimaan kas &amp; bank</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="form-grid">
          ${fInput('date','Tanggal *', v.date, 'date')}
          ${fInput('doc','No. Bukti *', v.doc)}
          <div class="f-item wide"><label for="f_act">Nama Kegiatan *</label>
            <input id="f_act" name="act" value="${esc(v.code ? v.code+' - '+((actByCode(v.code)||{}).name||'') : '')}" list="rcActList" placeholder="Cari kegiatan penerimaan…" autocomplete="off">
            <datalist id="rcActList">${acts.map(a=>`<option value="${esc(a.code)} - ${esc(a.name)}"></option>`).join('')}</datalist>
            <div class="f-hint">Kegiatan bertipe Penerimaan dari menu Kegiatan — tertaut ke entry Anggaran Penerimaan.</div>
          </div>
          ${fSelect('fund','Tipe Dana *', v.fund, FUND_TYPES)}
          <div class="f-item"><label for="f_customer">Pelanggan</label>
            <input id="f_customer" name="customer" value="${esc(v.customer||'')}" list="rcCustList" placeholder="Opsional…" autocomplete="off">
            <datalist id="rcCustList">${customers.map(c=>`<option value="${esc(c.name)}"></option>`).join('')}</datalist>
            <div class="f-hint">Diambil dari menu Customer (Pengaturan).</div>
          </div>
          <div class="f-item wide"><label for="f_bank">No. Rekening Bank *</label>
            <input id="f_bank" name="bank" value="${esc(v.bank ? v.bank+' - '+((coaByCode(v.bank)||{}).name||'') : '')}" list="rcBankList" placeholder="Cari akun kas/bank…" autocomplete="off">
            <datalist id="rcBankList">${banks.map(a=>`<option value="${esc(a.code)} - ${esc(a.name)}"></option>`).join('')}</datalist>
            <div class="f-hint">Akun Kas &amp; Bank (111xx) dari Chart of Accounts.</div>
          </div>
          ${fInput('amount','Nominal (Rp) *', Math.round(+v.amount||0), 'number')}
          <div class="f-item"><label for="rcTerbilang">Terbilang</label>
            <input id="rcTerbilang" name="terbilang" value="${esc(terbilang(Math.round(+v.amount||0)))}" readonly style="background:#F3F5F9;font-style:italic">
            <div class="f-hint">Terisi otomatis mengikuti Nominal.</div></div>
          ${fInput('ref','Nomor Referensi', v.ref||'')}
          ${fInput('desc','Keterangan', v.desc||'', 'text', true)}
          <div class="f-item"><label>Status</label><input name="statusview" value="${esc(v.status)}" disabled>
            <div class="f-hint">Status berubah menjadi "Sudah Dijurnal" melalui tombol Jurnal — bukan diedit manual.</div></div>
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" id="cancelBtn">Batal</button>
        <button class="btn btn-gold" id="saveBtn">${isNew?'Simpan':'Simpan Perubahan'}</button>
      </div>
    </div>`);
  const f = n => box.el.querySelector(`[name="${n}"]`);
  f('amount').addEventListener('input', ()=>{ f('terbilang').value = terbilang(Math.round(+f('amount').value||0)); });
  box.el.querySelector('#cancelBtn').addEventListener('click', box.close);
  box.el.querySelector('#saveBtn').addEventListener('click', async e=>{
    const date = f('date').value, doc = f('doc').value.trim();
    const actRaw = f('act').value.trim(), bankRaw = f('bank').value.trim();
    const code = (actRaw.match(/^([\d.]+)/)||[])[1];
    const bank = (bankRaw.match(/^(\d{5})/)||[])[1];
    const amount = +f('amount').value||0;
    if(!date || !doc){ Swal.fire('Tanggal dan No. Bukti wajib diisi.'); return; }
    if(!code || !actByCode(code)){ Swal.fire('Nama Kegiatan tidak dikenali — pilih dari saran (format "kode - nama").'); return; }
    if(!bank || !coaByCode(bank)){ Swal.fire('No. Rekening Bank tidak dikenali — pilih akun 111xx dari saran.'); return; }
    if(amount<=0){ Swal.fire('Nominal harus lebih dari 0.'); return; }
    const wasPosted = !isNew && item.status==='Sudah Dijurnal';
    const rec = { date, doc, code, fund:f('fund').value, customer:f('customer').value.trim()||null,
      bank, amount, ref:f('ref').value.trim()||null, desc:f('desc').value.trim()||null,
      status: isNew ? 'Draft' : item.status, approved_by: isNew ? null : item.approved_by };
    e.target.disabled = true;
    try{
      if(isNew){
        const r = await apiReceiptAdd(rec);
        rec.id = r.id || (Math.max(0, ...(S.data.cash_receipts||[]).map(x=>x.id||0)) + 1);
        (S.data.cash_receipts ||= []).push(rec);
      } else {
        rec.id = item.id;
        await apiReceiptSave(rec);
        if(wasPosted && (item.code!==rec.code || +item.amount!==+rec.amount || item.date!==rec.date)){
          await adjustIncomeRealization(item.code, receiptFiscalYear(item.date), -(+item.amount));
          await adjustIncomeRealization(rec.code, receiptFiscalYear(rec.date), +rec.amount);
          toast('Realisasi anggaran penerimaan disesuaikan');
        }
        Object.assign(item, rec);
      }
      toast(isNew ? 'Penerimaan tunai tersimpan (Draft — ajukan untuk persetujuan)' : 'Perubahan tersimpan');
      box.close(); drawCashReceipts();
    }catch(err){ e.target.disabled=false; Swal.fire(err.message); }
  });
}

/* ---------- Export Penerimaan Tunai ---------- */
function cashReceiptFilterText(){
  const st = S.rcpt;
  return [st.year&&`Tahun: ${st.year}`, st.month&&`Bulan: ${MONTH_ID[+st.month-1]}`,
    st.q.trim()&&`Kata kunci: "${st.q.trim()}"`].filter(Boolean).join('  ·  ');
}

function exportCashReceiptsExcel(){
  if(!libsReady('xlsx')) return;
  const st = S.rcpt, rows = cashReceiptRows();
  const data = rows.map((r,i)=>({
    'No':i+1, 'Tanggal':r.date, 'No. Bukti':r.doc,
    'Nama Kegiatan':`${r.code} - ${(actByCode(r.code)||{}).name||''}`,
    'Tipe Dana':r.fund, 'Pelanggan':r.customer||'-',
    'No. Rekening Bank':coaFull(r.bank),
    'Nominal':Math.round(+r.amount||0), 'Nomor Referensi':r.ref||'-',
    'Keterangan':r.desc||'-', 'Status':r.status
  }));
  const tot = rows.reduce((s,r)=>s+(+r.amount||0),0);
  data.push({'No':'TOTAL','Tanggal':'','No. Bukti':'','Nama Kegiatan':'','Tipe Dana':'','Pelanggan':'',
    'No. Rekening Bank':'','Nominal':Math.round(tot),'Nomor Referensi':'','Keterangan':'','Status':''});
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), 'Penerimaan Tunai');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Info':'Filter Aktif','Nilai':cashReceiptFilterText()||'Tidak ada'},
    {'Info':'Jumlah Entry','Nilai':rows.length},
    {'Info':'Total Nominal','Nilai':Math.round(tot)},
    {'Info':'Sudah Dijurnal','Nilai':rows.filter(r=>r.status==='Sudah Dijurnal').length},
    {'Info':'Draft','Nilai':rows.filter(r=>r.status!=='Sudah Dijurnal').length},
    {'Info':'Tanggal Export','Nilai':TODAY.toLocaleDateString('id-ID')}
  ]), 'Info Export');
  XLSX.writeFile(wb, `ecclivion-penerimaan-tunai-${today8()}.xlsx`);
  toast(`Excel penerimaan tunai (${rows.length} entry) berhasil diunduh`);
}

function exportCashReceiptsPdf(){
  if(!libsReady('pdf')) return;
  const st = S.rcpt, rows = cashReceiptRows(), filt = cashReceiptFilterText();
  const tot = rows.reduce((s,r)=>s+(+r.amount||0),0);
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Penerimaan Tunai',
    `${rows.length} entry · Total ${fmtRp(tot)} · ${TODAY.toLocaleDateString('id-ID')}`);
  if(filt){
    doc.setFont('helvetica','italic'); doc.setFontSize(8.5); doc.setTextColor(122,82,0);
    doc.text(`Filter aktif — ${filt}`, 28, y); y += 14;
  }
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['Tanggal','No. Bukti','Nama Kegiatan','Tipe Dana','Pelanggan','No. Rekening Bank','Nominal','No. Referensi','Keterangan','Status']],
    body: rows.map(r=>[fmtD(r.date), r.doc, `${r.code} - ${(actByCode(r.code)||{}).name||''}`,
      r.fund, r.customer||'—', coaFull(r.bank), fmtRp(r.amount), r.ref||'—', r.desc||'—', r.status]),
    columnStyles:{0:{cellWidth:52}, 1:{cellWidth:52, fontStyle:'bold'}, 2:{cellWidth:120},
      3:{cellWidth:66}, 5:{cellWidth:110}, 6:{halign:'right', cellWidth:74}, 8:{cellWidth:140}, 9:{cellWidth:56}},
    foot: [['','','','','','TOTAL', fmtRp(tot), '','','']],
    footStyles:{fillColor:[222,232,244], textColor:NAVY, fontStyle:'bold', fontSize:8, halign:'right'},
    didParseCell: d => {
      if(d.section==='body' && d.column.index===9){
        d.cell.styles.textColor = rows[d.row.index].status==='Sudah Dijurnal' ? [18,87,166] : [104,117,138];
        d.cell.styles.fontStyle = 'bold';
      }
    }
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-penerimaan-tunai-${today8()}.pdf`);
  toast(`PDF penerimaan tunai (${rows.length} entry) berhasil diunduh`);
}
