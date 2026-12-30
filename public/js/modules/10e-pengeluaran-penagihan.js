/* ============================================================
   PENGELUARAN DENGAN PENAGIHAN (accounts payable / vendor invoices)
   ============================================================ */
const AP_STATUSES = ['Draft','Diajukan','Approved','Draft Jurnal','Diajukan Jurnal','Sudah Dijurnal','Saldo Awal','Ditolak'];
/* Invoice utang saldo awal (Neraca Pembuka): pengakuan utangnya sudah tercatat
   di Neraca Pembuka, sehingga tidak melalui pengajuan, persetujuan, maupun
   Jurnal Utang. Yang tersisa hanyalah proses pembayarannya. */
const isObApInvoice = r => r && (r.status==='Saldo Awal' || r.source==='Opening Balance');
const apiApAdd    = r => apiCall('/api/ap-invoices','POST',r);
const apiApSave   = r => apiCall(`/api/ap-invoices/${r.id}`,'PUT',r);
const apiApDelete = id => apiCall(`/api/ap-invoices/${id}`,'DELETE');

const apStatusChip = st => st==='Approved'
  ? `<span class="chip" style="background:#DCFCE7;color:#15803D">Approved</span>`
  : st==='Diajukan' ? `<span class="chip" style="background:#FFE9C7;color:#B07800">Diajukan</span>`
  : st==='Ditolak' ? `<span class="chip down">Ditolak</span>`
  : `<span class="chip flat">Draft</span>`;
const apPayChip = st => st==='Lunas'
  ? `<span class="chip up">Lunas</span>`
  : `<span class="chip" style="background:#FEF3D7;color:#B07800">Belum Lunas</span>`;
const payStageChip = (stage, payStatus) =>
  (payStatus==='Lunas' || stage==='Disetujui') ? `<span class="chip up">Disetujui</span>`
  : stage==='Diajukan Bayar' ? `<span class="chip" style="background:#FFE9C7;color:#B07800">Diajukan Bayar</span>`
  : stage==='Draft Bayar' ? `<span class="chip" style="background:#E7EEFB;color:#1257A6">Draft Bayar</span>`
  : `<span class="chip flat">Belum Dibayar</span>`;
const apSrcChip = s => `<span class="chip" style="background:#DDF2FB;color:#0E7490">${esc(s||'Input Manual')}</span>`;
const apItemTotal = r => (r.items&&r.items.length) ? r.items.reduce((a,it)=>a+(+it.qty||0)*(+it.price||0),0) : (+r.amount||0);

function renderApInvoices(){
  S.ap = S.ap || {q:'', year:'', month:'', from:'', to:'', per:10, page:1};
  const st = S.ap;
  $('#content').innerHTML = `
    ${periodFilterCard('ap', st)}
    <div class="bud-pills">
      <span class="bar-spacer"></span>
      <button class="btn btn-ghost btn-sm" id="apPdf" title="Unduh daftar pengeluaran sebagai PDF (sesuai pencarian aktif)">${IC.download} PDF</button>
      <button class="btn btn-ghost btn-sm" id="apXls" title="Unduh daftar pengeluaran sebagai Excel (sesuai pencarian aktif)">${IC.download} Excel</button>
      <button class="btn btn-ghost btn-sm" id="apJournal" title="Lihat Jurnal Utang">${IC.journal} Jurnal Utang</button>
      <button class="btn btn-blue btn-sm" id="apAdd" ${(hasPerm('manage_expense')||hasPerm('create_expense'))?'':'disabled'}>${IC.plus} Tambah Invoice</button>
    </div>
    <div class="card table-card">
      <div style="padding:18px 18px 0"><h3 style="font-size:14px; color:var(--navy); font-weight:800">Daftar Pengeluaran</h3></div>
      <div class="table-tools" style="padding:12px 18px; display:flex; align-items:center; gap:12px; flex-wrap:wrap">
        <label style="font-size:12px; color:var(--muted)">Tampilkan
          <select class="mini" id="apPer">${[10,25,50,100].map(n=>`<option ${st.per===n?'selected':''}>${n}</option>`).join('')}</select> data
        </label>
        <span class="bar-spacer"></span>
        ${fResetBtn('apReset', ['q', 'year', 'month', 'from', 'to'].filter(k=>String(st[k]||'').trim()).length)}

        <div class="search-wrap" style="max-width:260px">${IC.search}
          <input class="search-input" id="apQ" type="search" placeholder="kata kunci pencarian" value="${esc(st.q)}" aria-label="Cari pengeluaran">
        </div>
      </div>
      <div class="table-wrap" style="overflow-x:auto">
        <table class="data bud-table" style="min-width:1180px">
          <thead><tr>
            <th style="white-space:nowrap">Tanggal</th><th>No Invoice</th><th>Vendor</th><th>Departemen</th>
            <th>Tipe Dana</th><th>Anggaran</th><th>No Rekening Bank</th><th style="white-space:nowrap">Jatuh Tempo</th>
            <th style="text-align:center">Status Pembayaran</th><th style="text-align:right">Nominal</th>
            <th>Disetujui Oleh</th><th style="text-align:center">Status</th><th style="text-align:center">Sumber</th>
            <th style="width:130px; text-align:center">Aksi</th>
          </tr></thead>
          <tbody id="apBody"></tbody>
          <tfoot id="apFoot"></tfoot>
        </table>
      </div>
      <div class="table-foot" style="display:flex; align-items:center; gap:10px; flex-wrap:wrap">
        <span id="apInfo"></span><span class="bar-spacer"></span>
        <button class="btn btn-ghost btn-sm" id="apPrev">Sebelumnya</button>
        <div class="page-btns" id="apPages"></div>
        <button class="btn btn-ghost btn-sm" id="apNext">Selanjutnya</button>
      </div>
    </div>`;
  $('#apReset')?.addEventListener('click', ()=>{
    Object.assign(st, { q:'', year:'', month:'', from:'', to:'', page:1 }); renderApInvoices(); });
  $('#apQ').addEventListener('input', e=>{ st.q=e.target.value; st.page=1; drawApInvoices(); });
  wirePeriodFilter('ap', st, drawApInvoices);
  $('#apPer').addEventListener('change', e=>{ st.per=+e.target.value; st.page=1; drawApInvoices(); });
  $('#apPrev').addEventListener('click', ()=>{ if(st.page>1){ st.page--; drawApInvoices(); } });
  $('#apNext').addEventListener('click', ()=>{ st.page++; drawApInvoices(); });
  $('#apAdd').addEventListener('click', (e)=>{ if(e.currentTarget.disabled || (!hasPerm('manage_expense') && !hasPerm('create_expense'))) return; openApInvoiceForm(null); });
  $('#apJournal').addEventListener('click', openApJournalModal);
  $('#apPdf').addEventListener('click', exportApInvoicesPdf);
  $('#apXls').addEventListener('click', exportApInvoicesExcel);
  drawApInvoices();
}

function apRows(){
  const q = S.ap.q.trim().toLowerCase();
  return (S.data.ap_invoices||[]).filter(r=>{
    if(!periodMatch(S.ap, r.date)) return false;
    if(!q) return true;
    return [r.number, r.form, r.ref, r.vendor, r.department, r.payable_acc, coaFull(r.payable_acc),
      r.pay_status, r.approved_by, r.status, r.source].some(v=>(v||'').toLowerCase().includes(q));
  }).sort((a,b)=>b.date.localeCompare(a.date) || (+b.id)-(+a.id));
}

function drawApInvoices(){
  const st = S.ap, rows = apRows();
  const totalPages = Math.max(1, Math.ceil(rows.length/st.per));
  st.page = Math.min(st.page, totalPages);
  const slice = rows.slice((st.page-1)*st.per, st.page*st.per);
  $('#apBody').innerHTML = slice.length ? slice.map(r=>{
    const bud = r.budget_acc ? actByCode ? null : null : null;
    return `
    <tr>
      <td style="white-space:nowrap">${fmtD(r.date)}</td>
      <td><span class="chip flat" style="font-weight:700">${esc(r.number)}</span>
        ${r.form?`<div class="no" style="margin-top:3px">Form: ${esc(r.form)}</div>`:''}
        ${r.ref?`<div class="no">Ref: ${esc(r.ref)}</div>`:''}</td>
      <td>${r.vendor?`<a href="#/vendor" class="xref-link ap-vend" data-name="${esc(r.vendor)}" style="font-family:inherit">${esc(r.vendor)}</a>`:'—'}</td>
      <td class="muted">${esc(r.department||'—')}</td>
      <td class="muted">${esc(r.fund||'—')}</td>
      <td class="muted" style="font-size:12px">${r.budget_acc
        ? (coaByCode(r.budget_acc) ? coaLink(r.budget_acc)
           : `${esc(r.budget_acc)}${budgetActName(r.budget_acc)?` · ${esc(budgetActName(r.budget_acc))}`:''}`)
        : '—'}</td>
      <td style="font-size:12px">${coaLink(r.payable_acc)}</td>
      <td style="white-space:nowrap">${r.due?fmtD(r.due):'—'}</td>
      <td style="text-align:center">${payStageChip(r.pay_stage, r.pay_status)}</td>
      <td style="text-align:right; white-space:nowrap; font-weight:700">${fmtRp(apItemTotal(r))}</td>
      <td class="muted">${esc(r.approved_by||'—')}</td>
      <td style="text-align:center">${apStatusChip(r.status)}</td>
      <td style="text-align:center">${apSrcChip(r.source)}</td>
      <td class="row-act" style="text-align:center; white-space:nowrap">
        <button class="icon-btn ap-view" data-id="${r.id}" title="Lihat" aria-label="Lihat">${IC.eye}</button>
        <button class="icon-btn ap-print" data-id="${r.id}" title="Cetak PDF" aria-label="Cetak PDF">${IC.download}</button>
        ${!isObApInvoice(r) && (r.status==='Draft'||r.status==='Ditolak')
          ? `<button class="btn btn-sm ap-ajukan" data-id="${r.id}" style="background:#F0A202;color:#fff;padding:5px 10px" ${(hasPerm('manage_expense')||hasPerm('create_expense'))?'':'disabled'}>Ajukan untuk Approval</button>` : ''}
        ${!isObApInvoice(r) && r.status==='Approved'
          ? `<button class="btn btn-sm ap-mkjrnl" data-id="${r.id}" style="background:#0E8A60;color:#fff;padding:5px 10px" ${(hasPerm('manage_expense')||hasPerm('post_expense_journal'))?'':'disabled'}>Buat Draft Jurnal</button>` : ''}
        ${((r.status==='Sudah Dijurnal' || isObApInvoice(r)) && r.pay_status!=='Lunas' && !r.pay_stage)
          ? `<button class="btn btn-sm ap-pay" data-id="${r.id}" style="background:#1257A6;color:#fff;padding:5px 10px" ${(hasPerm('manage_expense')||hasPerm('create_expense'))?'':'disabled'}>Buat Draft Bayar Invoice</button>` : ''}
        ${(r.pay_stage==='Draft Bayar' && r.pay_status!=='Lunas')
          ? `<button class="btn btn-sm ap-pay-ajukan" data-id="${r.id}" style="background:#F0A202;color:#fff;padding:5px 10px" ${(hasPerm('manage_expense')||hasPerm('create_expense'))?'':'disabled'}>Ajukan Approval</button>
             <button class="icon-btn ap-pay-view" data-id="${r.id}" title="Lihat pembayaran" aria-label="Lihat pembayaran" style="color:var(--blue-600)">${IC.eye}</button>` : ''}
        ${(r.pay_stage==='Diajukan Bayar')
          ? `<button class="icon-btn ap-pay-view" data-id="${r.id}" title="Lihat pembayaran" aria-label="Lihat pembayaran" style="color:var(--blue-600)">${IC.eye}</button>` : ''}
        ${((r.pay_stage==='Disetujui' || r.pay_status==='Lunas') && !r.payj_stage)
          ? `<button class="btn btn-sm ap-payj" data-id="${r.id}" style="background:#0E8A60;color:#fff;padding:5px 10px" ${(hasPerm('manage_expense')||hasPerm('post_expense_journal'))?'':'disabled'}>Buat Draft Jurnal Pembayaran</button>` : ''}
        ${((r.pay_stage==='Disetujui' || r.pay_status==='Lunas') && r.payj_stage)
          ? `<button class="icon-btn ap-payj-view" data-id="${r.id}" title="Lihat jurnal pembayaran" aria-label="Lihat jurnal pembayaran" style="color:var(--blue-600)">${IC.eye}</button>` : ''}

      </td>
    </tr>`;}).join('') : `<tr><td colspan="14" style="text-align:center;padding:34px;color:var(--muted)">Belum ada pengeluaran dari penagihan.</td></tr>`;
  const tot = rows.reduce((s,r)=>s+apItemTotal(r),0);
  $('#apFoot').innerHTML = rows.length ? `
    <tr class="bud-total">
      <td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td>
      <td style="text-align:right; font-weight:800">TOTAL</td>
      <td style="text-align:right; font-weight:800">${fmtRp(tot)}</td><td></td><td></td><td></td><td></td>
    </tr>` : '';
  $('#apInfo').textContent = rows.length
    ? `Menampilkan ${(st.page-1)*st.per+1} sampai ${Math.min(st.page*st.per, rows.length)} dari ${rows.length} transaksi`
    : 'Menampilkan 0 sampai 0 dari 0 transaksi';
  const nums = [];
  for(let n=1; n<=totalPages; n++){
    if(n===1 || n===totalPages || Math.abs(n-st.page)<=2) nums.push(n);
    else if(nums[nums.length-1]!=='…') nums.push('…');
  }
  $('#apPages').innerHTML = nums.map(n=>n==='…'
    ? `<span class="page-ellipsis">…</span>`
    : `<button class="page-num ${n===st.page?'on':''}" data-p="${n}">${n}</button>`).join('');
  $$('#apPages .page-num').forEach(b=>b.addEventListener('click', ()=>{ st.page=+b.dataset.p; drawApInvoices(); }));
  $('#apPrev').disabled = st.page<=1;
  $('#apNext').disabled = st.page>=totalPages;
  wireCoaLinks(document);
  document.querySelectorAll('.ap-vend').forEach(a=>a.addEventListener('click', e=>{
    e.preventDefault(); S.kontak = S.kontak||{}; S.kontak.vendor = {q:a.dataset.name}; location.hash='#/vendor'; }));
  const find = id => S.data.ap_invoices.find(r=>r.id===+id);
  $$('.ap-view').forEach(b=>b.addEventListener('click', ()=>openApInvoiceDetail(find(b.dataset.id))));
  $$('.ap-print').forEach(b=>b.addEventListener('click', ()=>exportApInvoiceDetailPdf(find(b.dataset.id))));
  $$('.ap-approve').forEach(b=>b.addEventListener('click', ()=>approveApInvoice(find(b.dataset.id))));
  $$('.ap-ajukan').forEach(b=>b.addEventListener('click', ()=>openApInvoiceSubmit(find(b.dataset.id))));
  $$('.ap-mkjrnl').forEach(b=>b.addEventListener('click', ()=>openApDraftJournalModal(find(b.dataset.id))));
  $$('.ap-pay').forEach(b=>b.addEventListener('click', ()=>openApPaymentModal(find(b.dataset.id), 'draft')));
  $$('.ap-pay-ajukan').forEach(b=>b.addEventListener('click', ()=>openApPaymentModal(find(b.dataset.id), 'submit')));
  $$('.ap-pay-view').forEach(b=>b.addEventListener('click', ()=>openApPaymentModal(find(b.dataset.id), 'view')));
  $$('.ap-payj').forEach(b=>b.addEventListener('click', ()=>openApPayJournalModal(find(b.dataset.id), 'draft')));
  $$('.ap-payj-view').forEach(b=>b.addEventListener('click', ()=>openApPayJournalModal(find(b.dataset.id), 'view')));
}

async function approveApInvoice(r){
  if(!r || r.status!=='Draft') return;
  if(!hasPerm('manage_expense') && !hasPerm('approve_expense')){ Swal.fire('Anda tidak memiliki izin untuk menyetujui invoice.'); return; }
  if(!confirm(`Setujui invoice ${r.number} (${fmtRp(apItemTotal(r))})?\n`
    + `Akun beban untuk jurnal dipilih pada tahap Buat Draft Jurnal Utang.\n`
    + `Kredit: ${r.payable_acc} — ${(coaByCode(r.payable_acc)||{}).name||''}.`)) return;
  const prev = {status:r.status, approved_by:r.approved_by};
  r.status='Approved'; r.approved_by=CURRENT_USER;
  try{ await apiApSave(mapAp(r)); toast('Invoice disetujui — utang diakui'); drawApInvoices(); }
  catch(err){ Object.assign(r, prev); Swal.fire(err.message); }
}

/* Pembayaran Invoice — pelunasan utang setelah jurnal utang disetujui
   (Dr Utang / Kr Kas-Bank) */
/* Modal Pembayaran Invoice — mode:
   'draft'   : buat/ubah draft bayar  -> [Simpan, Batal]
   'submit'  : ajukan approval        -> [Ajukan Approval, Ubah, Batal]
   'approve' : persetujuan            -> [Ya Disetujui, Ditolak, Batal]
   'view'    : lihat saja             -> [Tutup] */
/* Baris jurnal pembayaran invoice: Dr Utang / Kr Kas-Bank (akun dari Chart of Accounts) */
function apPayJournalLines(r){
  const total = apItemTotal(r);
  const dr = (r.journal_lines||[]).filter(l=>l.side==='K')[0]?.code || r.payable_acc || '';
  const cr = r.pay_bank || r.bank || '';
  return [{code:dr, side:'D', amount:total}, {code:cr, side:'K', amount:total}];
}

/* Modal Jurnal Pembayaran — mode: draft | submit | approve | view */
function openApPayJournalModal(r, mode){
  if(!r) return;
  const m = mode || 'draft';
  const draft = (m==='draft'), submit = (m==='submit'), approve = (m==='approve'), view = (m==='view');
  if(draft && !(r.pay_stage==='Disetujui' || r.pay_status==='Lunas')){
    toast('Pembayaran invoice harus disetujui dulu'); return; }
  const users = (S.data.app_users||[]);
  const nmOf = c => (coaByCode(c)||{}).name || '';
  const acctOpts = coaPickList().map(x=>`<option value="${esc(x.code+' - '+x.name)}"></option>`).join('');
  let lines = (r.payj_lines && r.payj_lines.length)
    ? r.payj_lines.map(l=>({code:l.code, side:l.side, amount:+l.amount||0}))
    : apPayJournalLines(r);
  const jdate = r.payj_date || r.paid_date || r.pay_date_plan || isoToday();
  const posted = r.payj_stage==='Sudah Dijurnal';
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Jurnal pembayaran invoice" style="max-width:900px">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">📄</div>
        <div><h2>${draft?'Jurnal Pembayaran':'Detail Jurnal Pengeluaran'}</h2>
        <div class="mh-sub">Pembayaran Invoice · ${esc(r.number)} · ${esc(r.vendor||'')}</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="detail-grid">
          ${dItem('No Jurnal', `<b>${esc('PAY-'+(r.form||r.number))}</b>`)}
          ${dItem('Nomor Invoice', `<b>${esc(r.number)}</b>`)}
          ${dItem('Modul', 'Pembayaran Invoice')}
          ${dItem('Tanggal Jurnal', draft
            ? `<input type="date" id="pjDate" value="${esc(jrClamp(jdate, r.pay_approved_date))}" ${jrMin(r.pay_approved_date)} style="padding:5px 9px;border:1px solid #D6DEE8;border-radius:7px">${jrHint(r.pay_approved_date)}`
            : fmtD(jdate))}
          ${dItem('Status Posting', postingChip(posted?'Posted':'Draft'))}
          ${dItem('Status Approval', xpStatusChip(posted?'Approved':(r.payj_stage==='Diajukan Jurnal'||approve)?'Pending':'Draft'))}
          ${dItem('Total', `<b>${fmtRp(apItemTotal(r))}</b>`)}
          ${dItem('Vendor', esc(r.vendor||'—'))}
          ${dItem('Departemen', esc(r.department||'—'))}
          ${dItem('Kode Anggaran', esc(r.budget_acc||'—'))}
          ${dItem('Nama Anggaran Pengeluaran', esc(budgetActName(r.budget_acc)||'—'))}
          ${dItem('Realisasi Anggaran', `<b>${fmtRp(apItemTotal(r))}</b> <span class="muted" style="font-size:11px">— dicatat saat jurnal ini disetujui</span>`, true)}
          ${dItem('Keterangan', esc(`Pembayaran invoice ${r.number} — ${r.vendor||''}`.trim()), true)}
        </div>
        <div class="detail-sect">Baris Jurnal</div>
        <div class="table-wrap"><table class="data mini-table">
          <thead><tr><th style="width:300px">KODE / NAMA AKUN</th><th style="width:70px">POSISI</th>
            <th style="text-align:right">DEBIT</th><th style="text-align:right">KREDIT</th></tr></thead>
          <tbody id="pjBody"></tbody>
          <tfoot><tr class="bud-total"><td colspan="2" style="text-align:right;font-weight:800">Total</td>
            <td style="text-align:right;font-weight:800" id="pjTotD">Rp 0</td>
            <td style="text-align:right;font-weight:800" id="pjTotK">Rp 0</td></tr></tfoot>
        </table></div>
        ${draft?`<datalist id="pjCoaList">${acctOpts}</datalist>
        <div class="f-hint" style="margin-top:6px">Akun jurnal wajib dari <b>Chart of Accounts</b>. Pembayaran mendebit akun utang dan mengkredit kas/bank.</div>
        <div class="f-hint" id="pjBal" style="margin-top:4px"></div>`:''}

        ${(submit||approve||view)?`
        <div class="detail-sect">${approve?'Persetujuan Jurnal':'Pengajuan Approval'}</div>
        <div class="form-grid" style="grid-template-columns:repeat(2,1fr); gap:14px 18px">
          <div class="f-item"><label for="pjUser">${submit?'User yang akan melakukan Approval':'User yang melakukan Approval'} ${submit?'<span class="req">*</span>':''}</label>
            ${submit
              ? `<select id="pjUser">${users.map(u=>`<option value="${u.id}" ${((r.payj_approver_name)===(u.full_name||u.username))?'selected':''}>${esc((u.full_name||u.username)+(u.email?' ('+u.email+')':''))}</option>`).join('')}</select>`
              : approve
                ? `<select id="pjUser">${approverOptions(r.payj_approver_id)}</select>
                   <div class="f-hint">Nama ini tercatat sebagai penyetuju jurnal pembayaran.</div>`
                : `<input value="${esc(r.payj_approver_name||CURRENT_USER)}" readonly style="background:#F3F5F9;font-weight:600">`}</div>
          ${approve
            ? `<div class="f-item"><label for="pjApvDate">Tanggal Disetujui <span class="req">*</span></label>
                 <input type="date" id="pjApvDate" value="${esc(jrClamp(r.payj_approved_date||isoToday(), r.pay_approved_date))}" ${jrMin(r.pay_approved_date)}>
                 ${jrHint(r.pay_approved_date)}</div>`
            : (view && r.payj_approved_date)
              ? `<div class="f-item"><label>Tanggal Persetujuan</label><input value="${fmtD(r.payj_approved_date)}" readonly style="background:#F3F5F9"></div>` : ''}
        </div>`:''}
      </div>
      <div class="modal-foot"><span style="flex:1"></span>
        ${draft   ? `<button class="btn btn-ghost" id="pjCancel">Batal</button>
                     <button class="btn btn-blue" id="pjSave">Simpan</button>`:''}
        ${submit  ? `<button class="btn btn-ghost" id="pjCancel">Batal</button>
                     <button class="btn btn-ghost" id="pjEdit" style="color:#C56A00;border-color:#F0C98A">Ubah</button>
                     <button class="btn btn-blue" id="pjSubmit">Ajukan Approval</button>`:''}
        ${approve ? `<button class="btn btn-ghost" id="pjCancel">Batal</button>
                     <button class="btn btn-danger" id="pjNo">Ditolak</button>
                     <button class="btn btn-blue" id="pjYes" style="background:#22C55E;border-color:#22C55E">Ya, Disetujui</button>`:''}
        ${view    ? `<button class="btn btn-ghost" id="pjCancel">Tutup</button>`:''}
      </div>
    </div>`);

  const totD = () => lines.filter(l=>l.side==='D').reduce((a,l)=>a+(+l.amount||0),0);
  const totK = () => lines.filter(l=>l.side==='K').reduce((a,l)=>a+(+l.amount||0),0);
  const refresh = ()=>{
    box.el.querySelector('#pjTotD').textContent = fmtRp(totD());
    box.el.querySelector('#pjTotK').textContent = fmtRp(totK());
    const bal = box.el.querySelector('#pjBal');
    if(bal){
      const d=totD(), k=totK();
      if(d===k && d>0){ bal.textContent='Jurnal seimbang — debit dan kredit sama.'; bal.style.color='#0E8A60'; }
      else { bal.textContent=`Belum seimbang — selisih ${fmtRp(Math.abs(d-k))}.`; bal.style.color='#C23333'; }
    }
  };
  const draw = ()=>{
    box.el.querySelector('#pjBody').innerHTML = lines.map((l,i)=>`
      <tr>
        <td>${draft
          ? `<input class="pjc" data-i="${i}" data-k="code" list="pjCoaList" value="${esc(l.code?l.code+' - '+nmOf(l.code):'')}" placeholder="${l.side==='D'?'Pilih akun utang…':'Pilih akun kas/bank…'}" style="width:100%">`
          : `<b>${esc(l.code||'—')}</b> <span class="muted">${esc(nmOf(l.code))}</span>`}</td>
        <td style="text-align:center"><span class="chip ${l.side==='D'?'up':'down'}">${l.side==='D'?'Debit':'Kredit'}</span></td>
        <td style="text-align:right">${l.side==='D'
          ? (draft?`<input class="pjc" data-i="${i}" data-k="amount" type="text" inputmode="numeric" value="${fmtN(Math.round(+l.amount||0))}" style="width:100%;text-align:right;font-weight:700;color:#0E8A60">`:`<span style="font-weight:700;color:#0E8A60">${fmtRp(l.amount)}</span>`)
          : '-'}</td>
        <td style="text-align:right">${l.side==='K'
          ? (draft?`<input class="pjc" data-i="${i}" data-k="amount" type="text" inputmode="numeric" value="${fmtN(Math.round(+l.amount||0))}" style="width:100%;text-align:right;font-weight:700;color:#C23333">`:`<span style="font-weight:700;color:#C23333">${fmtRp(l.amount)}</span>`)
          : '-'}</td>
      </tr>`).join('');
    box.el.querySelectorAll('.pjc').forEach(inp=>inp.addEventListener('input', ()=>{
      const i=+inp.dataset.i, k=inp.dataset.k;
      if(k==='code'){ const mm=inp.value.trim().match(/^(\d{4,6})/); lines[i].code = mm?mm[1]:inp.value.trim(); }
      else { lines[i].amount = +String(inp.value).replace(/[^0-9]/g,'')||0; refresh(); }
    }));
    refresh();
  };
  draw();
  box.el.querySelector('#pjCancel').addEventListener('click', box.close);
  box.el.querySelector('#pjEdit')?.addEventListener('click', ()=>{ box.close(); openApPayJournalModal(r,'draft'); });

  box.el.querySelector('#pjSave')?.addEventListener('click', async e=>{
    const d = box.el.querySelector('#pjDate').value;
    if(!d){ Swal.fire('Tanggal Jurnal wajib diisi.'); return; }
    if(!guardJournalAfterApproval(d, r.pay_approved_date, 'jurnal pembayaran')) return;
    const clean = lines.filter(l=>l.code && +l.amount>0);
    const bad = clean.find(l=>!coaByCode(l.code));
    if(bad){ Swal.fire(`Akun ${bad.code} bukan akun Chart of Accounts.`); return; }
    if(clean.filter(l=>l.side==='D').length===0 || clean.filter(l=>l.side==='K').length===0){
      Swal.fire('Jurnal harus memiliki sisi debit dan sisi kredit.'); return; }
    if(totD()!==totK()){ Swal.fire(`Jurnal belum seimbang — selisih ${fmtRp(Math.abs(totD()-totK()))}.`); return; }
    e.target.disabled = true;
    const prev = {payj_stage:r.payj_stage, payj_date:r.payj_date, payj_lines:r.payj_lines};
    r.payj_date = d; r.payj_lines = clean.map(l=>({code:l.code, side:l.side, amount:+l.amount}));
    r.payj_stage = 'Draft Jurnal';
    try{ await apiApSave(mapAp(r)); toast('Draft jurnal pembayaran tersimpan — muncul di menu Jurnal Pengeluaran');
      box.close(); if($('#apBody')) drawApInvoices(); location.hash = '#/jurnal-pengeluaran'; }
    catch(err){ Object.assign(r, prev); e.target.disabled=false; Swal.fire(err.message); }
  });

  box.el.querySelector('#pjSubmit')?.addEventListener('click', async e=>{
    const u = users.find(x=>x.id===+box.el.querySelector('#pjUser').value);
    if(!u){ Swal.fire('Pilih user yang akan melakukan approval.'); return; }
    e.target.disabled = true;
    const prev = {payj_stage:r.payj_stage, payj_approver_name:r.payj_approver_name};
    r.payj_stage = 'Diajukan Jurnal'; r.payj_approver_name = (u.full_name||u.username);
    try{ await apiApSave(mapAp(r));
      toast(`Jurnal pembayaran diajukan ke ${r.payj_approver_name} — masuk ke Approval Jurnal Pengeluaran`);
      box.close(); if($('#xjBody')) drawExpenseJournal(); location.hash = '#/approval-jurnal-pengeluaran'; }
    catch(err){ Object.assign(r, prev); e.target.disabled=false; Swal.fire(err.message); }
  });

  box.el.querySelector('#pjYes')?.addEventListener('click', async e=>{
    const tgl = box.el.querySelector('#pjApvDate').value;
    if(!tgl){ Swal.fire('Tanggal Disetujui wajib diisi.'); return; }
    if(!guardJournalAfterApproval(tgl, r.pay_approved_date, 'jurnal pembayaran')) return;
    const selU = box.el.querySelector('#pjUser');
    const u = (S.data.app_users||[]).find(x=>String(x.id)===String(selU && selU.value));
    if(selU && !u){ Swal.fire('Pilih user yang menyetujui.'); return; }
    e.target.disabled = true;
    const prev = {payj_stage:r.payj_stage, payj_approved_date:r.payj_approved_date,
      payj_approver_name:r.payj_approver_name, payj_approver_id:r.payj_approver_id};
    r.payj_stage = 'Sudah Dijurnal'; r.payj_approved_date = tgl;
    if(u){ r.payj_approver_name = (u.full_name||u.username); r.payj_approver_id = u.id; }
    else if(!r.payj_approver_name) r.payj_approver_name = CURRENT_USER;
    try{ await apiApSave(mapAp(r));
      toast(`Jurnal pembayaran disetujui oleh ${r.payj_approver_name} per ${fmtD(tgl)}`);
      box.close(); if($('#xjaBody')) drawExpenseJournalApproval(); if($('#xjBody')) drawExpenseJournal(); }
    catch(err){ Object.assign(r, prev); e.target.disabled=false; Swal.fire(err.message); }
  });

  box.el.querySelector('#pjNo')?.addEventListener('click', async ()=>{
    const reason = prompt('Alasan penolakan (opsional):',''); if(reason===null) return;
    const prev = {payj_stage:r.payj_stage};
    r.payj_stage = 'Draft Jurnal'; r.payj_approver_name = null;
    try{ await apiApSave(mapAp(r)); toast('Jurnal pembayaran ditolak — kembali ke Draft');
      box.close(); if($('#xjaBody')) drawExpenseJournalApproval(); if($('#xjBody')) drawExpenseJournal(); }
    catch(err){ Object.assign(r, prev); Swal.fire(err.message); }
  });
}

function openApPaymentModal(r, mode){
  if(!r) return;
  const m = mode || 'draft';
  const draft = (m==='draft'), submit = (m==='submit'), approve = (m==='approve'), view = (m==='view');
  /* Invoice utang saldo awal: pengakuan utangnya sudah tercatat lewat Neraca
     Pembuka yang diposting, sehingga jurnal utangnya dianggap sudah disetujui.
     Draft pembayaran karena itu dapat langsung dibuat tanpa alur Jurnal Utang. */
  if(draft && r.status!=='Sudah Dijurnal' && !isObApInvoice(r)){
    toast('Jurnal utang harus sudah disetujui dulu'); return; }
  const total = apItemTotal(r);
  const nmOf = c => (coaByCode(c)||{}).name || '';
  const users = (S.data.app_users||[]);
  const bankAccs = (S.data.accounts||[]).filter(a=>a.type==='Aset' && a.classification==='Detail' && a.code.startsWith('111'));
  const drCode = (r.journal_lines||[]).filter(l=>l.side==='K')[0]?.code || r.payable_acc || '';
  const crCode = r.pay_bank || r.bank || '';
  const payDate = r.pay_date_plan || r.paid_date || isoToday();
  const editableDate = draft || approve;          // saat approve, Tanggal Pembayaran boleh diubah
  const editableRest = draft;
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Pembayaran invoice" style="max-width:860px">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">Rp</div>
        <div><h2>Pembayaran Invoice</h2><div class="mh-sub">${esc(r.number)} · ${esc(r.vendor||'—')}</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="detail-grid">
          ${dItem('No Invoice', `<b>${esc(r.number)}</b>`)}
          ${dItem('Vendor', esc(r.vendor||'—'))}
          ${dItem('Jatuh Tempo', r.due?fmtD(r.due):'—')}
          ${dItem('Nilai Tagihan', `<b>${fmtRp(total)}</b>`)}
          ${dItem('Status Bayar', payStageChip(r.pay_stage, r.pay_status))}
          ${dItem('Terbilang', `<i>${esc(terbilang(Math.round(total)))}</i>`, true)}
        </div>
        <div class="detail-sect">Informasi Pembayaran</div>
        <div class="form-grid" style="grid-template-columns:repeat(2,1fr); gap:14px 18px">
          <div class="f-item"><label for="apPayDate">Tanggal Pembayaran ${editableDate?'<span class="req">*</span>':''}</label>
            ${editableDate
              ? `<input type="date" id="apPayDate" value="${esc(payDate)}">${approve?`<div class="f-hint">Dapat diubah saat persetujuan.</div>`:''}`
              : `<input value="${payDate?fmtD(payDate):'—'}" readonly style="background:#F3F5F9">`}</div>
          <div class="f-item"><label for="apPayMethod">Metode Pembayaran</label>
            ${editableRest
              ? `<select id="apPayMethod">${ADV_METHODS.map(x=>`<option ${r.method===x?'selected':''}>${esc(x)}</option>`).join('')}</select>`
              : `<input value="${esc(r.method||'—')}" readonly style="background:#F3F5F9">`}</div>
          <div class="f-item" style="grid-column:1/-1"><label for="apPayBank">Akun Kas / Bank Pembayar ${editableRest?'<span class="req">*</span>':''}</label>
            ${editableRest
              ? `<input id="apPayBank" list="apPayBankList" value="${esc(crCode?crCode+' - '+nmOf(crCode):'')}" placeholder="Cari akun kas/bank dari Chart of Accounts…" autocomplete="off">
                 <datalist id="apPayBankList">${bankAccs.map(a=>`<option value="${esc(a.code)} - ${esc(a.name)}"></option>`).join('')}</datalist>`
              : `<input value="${esc(crCode?crCode+' - '+nmOf(crCode):'—')}" readonly style="background:#F3F5F9">`}</div>
        </div>
        <div class="detail-sect">Jurnal Pembayaran</div>
        <div class="table-wrap"><table class="data mini-table">
          <thead><tr><th style="width:150px">Akun</th><th>Nama Akun</th><th style="text-align:right">Debit</th><th style="text-align:right">Kredit</th></tr></thead>
          <tbody>
            <tr><td><b>${esc(drCode||'—')}</b></td><td class="muted">${esc(nmOf(drCode))}</td>
              <td style="text-align:right;font-weight:700;color:#0E8A60">${fmtRp(total)}</td><td style="text-align:right">-</td></tr>
            <tr><td><b id="apPayCrCode">${esc(crCode||'—')}</b></td><td class="muted" id="apPayCrName">${esc(nmOf(crCode))}</td>
              <td style="text-align:right">-</td><td style="text-align:right;font-weight:700;color:#C23333">${fmtRp(total)}</td></tr>
          </tbody>
        </table></div>
        <div class="f-hint" style="margin-top:6px">Pembayaran mendebit akun utang dan mengkredit kas/bank yang dipilih (akun dari Chart of Accounts).</div>

        ${(submit||approve||view) ? `
        <div class="detail-sect">${approve?'Persetujuan Pembayaran':'Pengajuan Approval'}</div>
        <div class="form-grid" style="grid-template-columns:repeat(2,1fr); gap:14px 18px">
          <div class="f-item"><label for="apPayUser">${submit?'Nama User yang akan melakukan Approval':'User yang melakukan Approval'} ${submit?'<span class="req">*</span>':''}</label>
            ${submit
              ? `<select id="apPayUser">${users.map(u=>`<option value="${u.id}" ${((r.pay_approver_name)===(u.full_name||u.username))?'selected':''}>${esc((u.full_name||u.username)+(u.email?' ('+u.email+')':''))}</option>`).join('')}</select>`
              : `<input value="${esc(r.pay_approver_name||CURRENT_USER)}" readonly style="background:#F3F5F9;font-weight:600">`}</div>
          ${approve
            ? `<div class="f-item"><label for="apPayApvDate">Tanggal Disetujui <span class="req">*</span></label>
                 <input type="date" id="apPayApvDate" value="${esc(r.pay_approved_date||isoToday())}"></div>`
            : (view && r.pay_approved_date)
              ? `<div class="f-item"><label>Tanggal Disetujui</label><input value="${fmtD(r.pay_approved_date)}" readonly style="background:#F3F5F9"></div>` : ''}
        </div>` : ''}
      </div>
      <div class="modal-foot"><span style="flex:1"></span>
        ${draft   ? `<button class="btn btn-ghost" id="apPayCancel">Batal</button>
                     <button class="btn btn-blue" id="apPaySave" ${(!hasPerm('manage_expense')&&!hasPerm('create_expense'))?'disabled':''}>Simpan</button>` : ''}
        ${submit  ? `<button class="btn btn-ghost" id="apPayCancel">Batal</button>
                     <button class="btn btn-ghost" id="apPayEdit" style="color:#C56A00;border-color:#F0C98A" ${(!hasPerm('manage_expense')&&!hasPerm('create_expense'))?'disabled':''}>Ubah</button>
                     <button class="btn btn-blue" id="apPaySubmit" ${(!hasPerm('manage_expense')&&!hasPerm('create_expense'))?'disabled':''}>Ajukan Approval</button>` : ''}
        ${approve ? `<button class="btn btn-ghost" id="apPayCancel">Batal</button>
                     <button class="btn btn-danger" id="apPayNo" ${(!hasPerm('manage_expense')&&!hasPerm('approve_expense'))?'disabled':''}>Ditolak</button>
                     <button class="btn btn-blue" id="apPayYes" style="background:#22C55E;border-color:#22C55E" ${(!hasPerm('manage_expense')&&!hasPerm('approve_expense'))?'disabled':''}>Ya, Disetujui</button>` : ''}
        ${view    ? `<button class="btn btn-ghost" id="apPayCancel">Tutup</button>` : ''}
      </div>
    </div>`);
  box.el.querySelector('#apPayCancel').addEventListener('click', box.close);
  const bankEl = box.el.querySelector('#apPayBank');
  bankEl?.addEventListener('input', ()=>{
    const c = (bankEl.value.trim().match(/^(\d{4,6})/)||[])[1];
    box.el.querySelector('#apPayCrCode').textContent = c || '—';
    box.el.querySelector('#apPayCrName').textContent = c ? nmOf(c) : '';
  });

  box.el.querySelector('#apPaySave')?.addEventListener('click', async e=>{
    const tgl = box.el.querySelector('#apPayDate').value;
    const bank = (bankEl.value.trim().match(/^(\d{4,6})/)||[])[1];
    if(!tgl){ Swal.fire('Tanggal Pembayaran wajib diisi.'); return; }
    if(!bank || !coaByCode(bank)){ Swal.fire('Akun Kas / Bank wajib dipilih dari Chart of Accounts.'); return; }
    e.target.disabled = true;
    const prev = {pay_stage:r.pay_stage, pay_date_plan:r.pay_date_plan, pay_bank:r.pay_bank, method:r.method};
    r.pay_date_plan = tgl; r.pay_bank = bank; r.bank = bank;
    r.method = box.el.querySelector('#apPayMethod').value; r.pay_stage = 'Draft Bayar';
    try{ await apiApSave(mapAp(r)); toast('Draft pembayaran invoice tersimpan');
      box.close(); if($('#apBody')) drawApInvoices();
      /* Lanjut langsung ke layar pengajuan: pilih user approval, lalu Ajukan Approval */
      openApPaymentModal(r, 'submit'); }
    catch(err){ Object.assign(r, prev); e.target.disabled=false; Swal.fire(err.message); }
  });

  box.el.querySelector('#apPayEdit')?.addEventListener('click', ()=>{ box.close(); openApPaymentModal(r, 'draft'); });

  box.el.querySelector('#apPaySubmit')?.addEventListener('click', async e=>{
    const u = users.find(x=>x.id===+box.el.querySelector('#apPayUser').value);
    if(!u){ Swal.fire('Pilih user yang akan melakukan approval.'); return; }
    e.target.disabled = true;
    const prev = {pay_stage:r.pay_stage, pay_approver_name:r.pay_approver_name};
    r.pay_stage = 'Diajukan Bayar'; r.pay_approver_name = (u.full_name||u.username);
    try{ await apiApSave(mapAp(r));
      toast(`Pembayaran diajukan ke ${r.pay_approver_name} — masuk ke menu Approval Pengeluaran`);
      box.close(); if($('#apBody')) drawApInvoices(); location.hash = '#/approval-pengeluaran'; }
    catch(err){ Object.assign(r, prev); e.target.disabled=false; Swal.fire(err.message); }
  });

  box.el.querySelector('#apPayYes')?.addEventListener('click', async e=>{
    const tglBayar = box.el.querySelector('#apPayDate').value;
    const tglApv = box.el.querySelector('#apPayApvDate').value;
    if(!tglBayar){ Swal.fire('Tanggal Pembayaran wajib diisi.'); return; }
    if(!tglApv){ Swal.fire('Tanggal Disetujui wajib diisi.'); return; }
    e.target.disabled = true;
    const prev = {pay_stage:r.pay_stage, pay_status:r.pay_status, paid_date:r.paid_date,
      pay_date_plan:r.pay_date_plan, pay_approved_date:r.pay_approved_date};
    r.pay_date_plan = tglBayar; r.paid_date = tglBayar; r.pay_approved_date = tglApv;
    r.pay_stage = 'Disetujui'; r.pay_status = 'Lunas';
    if(!r.pay_approver_name) r.pay_approver_name = CURRENT_USER;
    try{ await apiApSave(mapAp(r)); toast(`Pembayaran invoice ${r.number} disetujui`);
      box.close(); if($('#xaBody')) drawExpenseApproval(); if($('#apBody')) drawApInvoices(); }
    catch(err){ Object.assign(r, prev); e.target.disabled=false; Swal.fire(err.message); }
  });

  box.el.querySelector('#apPayNo')?.addEventListener('click', async ()=>{
    const reason = prompt(`Alasan penolakan pembayaran ${r.number} (opsional):`, ''); if(reason===null) return;
    const prev = {pay_stage:r.pay_stage};
    r.pay_stage = 'Draft Bayar'; r.pay_reject_reason = reason||null; r.pay_approver_name = null;
    try{ await apiApSave(mapAp(r)); toast('Pembayaran ditolak — kembali ke Draft Bayar');
      box.close(); if($('#xaBody')) drawExpenseApproval(); if($('#apBody')) drawApInvoices(); }
    catch(err){ Object.assign(r, prev); Swal.fire(err.message); }
  });
}

async function settleApInvoice(r){
  if(!r || r.pay_status==='Lunas') return;
  if(!hasPerm('manage_expense') && !hasPerm('create_expense')){ Swal.fire('Anda tidak memiliki izin untuk mencatat pelunasan.'); return; }
  if(!confirm(`Catat pelunasan utang ${r.number} (${fmtRp(apItemTotal(r))})?\nDebit ${r.payable_acc} — Utang; Kredit ${r.bank||'Kas/Bank'}.`)) return;
  const prev = {pay_status:r.pay_status, paid_date:r.paid_date};
  r.pay_status='Lunas'; r.paid_date=isoToday();
  try{ await apiApSave(mapAp(r)); toast('Utang ditandai Lunas'); drawApInvoices(); }
  catch(err){ Object.assign(r, prev); Swal.fire(err.message); }
}

/* Kirim record utuh (server memilah kolom inti vs workflow JSONB);
   amount tetap dihitung dari rincian item. */
const mapAp = r => ({ ...r, amount: apItemTotal(r) });

function openApInvoiceDetail(r, mode){
  const approveMode = (mode==='approve');
  const defApvDate = r && (r.approved_date || r.date || isoToday());
  if(!r) return;
  const total = apItemTotal(r);
  /* Bagian jurnal hanya tampil setelah draft jurnal dibuat — bukan saat pengajuan penerbitan invoice */
  const hasJournal = ['Draft Jurnal','Diajukan Jurnal','Sudah Dijurnal'].includes(r.status);
  const jrLines = (r.journal_lines && r.journal_lines.length)
    ? r.journal_lines.map(l=>({code:l.code, side:l.side, amount:+l.amount||0}))
    : [{code:apDebitCoa(r), side:'D', amount:total},
       {code:(coaByCode(r.payable_acc)?r.payable_acc:''), side:'K', amount:total}];
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Detail pengeluaran dari penagihan">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">AP</div>
        <div><h2>${esc(r.number)}</h2>
        <div class="mh-sub">Pengeluaran Dari Penagihan · ${esc(r.vendor||'')} · ${apStatusChip(r.status)} ${apPayChip(r.pay_status)}</div></div>
        <button class="btn btn-sm btn-head" id="apDetPdf" style="margin-left:auto">${IC.download} Cetak PDF</button>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="detail-grid">
          ${dItem('Tanggal', fmtD(r.date))}
          ${dItem('No Invoice', esc(r.number))}
          ${dItem('Form', esc(r.form||'—'))}
          ${dItem('No Referensi', esc(r.ref||'—'))}
          ${dItem('Vendor', esc(r.vendor||'—'))}
          ${dItem('Departemen', esc(r.department||'—'))}
          ${dItem('Tipe Dana', esc(r.fund||'—'))}
          ${dItem('Nama Anggaran Pengeluaran', r.budget_acc
            ? `${coaByCode(r.budget_acc)?coaLink(r.budget_acc):`<b>${esc(r.budget_acc)}</b>`} — ${esc(budgetActName(r.budget_acc)||'—')}`
            : '—', true)}
          ${dItem('No Rekening Bank / Utang', `${coaLink(r.payable_acc)} — ${esc((coaByCode(r.payable_acc)||{}).name||'')}`, true)}
          ${dItem('Jatuh Tempo', r.due?fmtD(r.due):'—')}
          ${dItem('Status Pembayaran', apPayChip(r.pay_status))}
          ${dItem('Disetujui Oleh', esc(r.approved_by||'—'))}
          ${dItem('Sumber', apSrcChip(r.source))}
        </div>
        <div class="detail-sect">Item yang Ditagih</div>
        <div class="table-wrap"><table class="data mini-table">
          <thead><tr><th style="width:36px">No.</th><th>Nama Tagihan</th><th>Satuan</th><th style="text-align:right">Qty</th><th style="text-align:right">Harga</th><th style="text-align:right">Total</th></tr></thead>
          <tbody>${(r.items||[]).map((it,i)=>`<tr>
            <td>${i+1}</td><td>${esc(it.desc||'—')}</td><td class="muted">${esc(it.unit||'—')}</td>
            <td style="text-align:right">${fmtN(it.qty)}</td><td style="text-align:right">${fmtRp(it.price)}</td>
            <td style="text-align:right; font-weight:700">${fmtRp((+it.qty||0)*(+it.price||0))}</td></tr>`).join('')
            || `<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:14px">Tidak ada item.</td></tr>`}</tbody>
          <tfoot><tr class="bud-total"><td colspan="5" style="text-align:right; font-weight:800">Total</td>
            <td style="text-align:right; font-weight:800; color:var(--blue-600)">${fmtRp(total)}</td></tr></tfoot>
        </table></div>
        ${hasJournal?`
        <div class="detail-sect">Jurnal Utang</div>
        <div class="table-wrap"><table class="data mini-table">
          <thead><tr><th>Kode Akun</th><th>Nama Akun</th><th style="text-align:right">Debit</th><th style="text-align:right">Kredit</th></tr></thead>
          <tbody>${jrLines.map(l=>`<tr>
            <td>${l.code?coaLink(l.code):'<span class="muted">—</span>'}</td>
            <td class="muted">${esc((coaByCode(l.code)||{}).name||'')}</td>
            <td style="text-align:right;${l.side==='D'?'font-weight:700;color:#0E8A60':''}">${l.side==='D'?fmtRp(l.amount):'-'}</td>
            <td style="text-align:right;${l.side==='K'?'font-weight:700;color:#C23333':''}">${l.side==='K'?fmtRp(l.amount):'-'}</td>
          </tr>`).join('')}</tbody>
          <tfoot><tr class="bud-total"><td colspan="2" style="text-align:right;font-weight:800">Total</td>
            <td style="text-align:right;font-weight:800">${fmtRp(jrLines.filter(l=>l.side==='D').reduce((a,l)=>a+l.amount,0))}</td>
            <td style="text-align:right;font-weight:800">${fmtRp(jrLines.filter(l=>l.side==='K').reduce((a,l)=>a+l.amount,0))}</td></tr></tfoot>
        </table></div>`:''}
        ${approveMode?`
        <div class="detail-sect">Persetujuan</div>
        <div class="form-grid" style="grid-template-columns:1fr 1fr; gap:14px 18px">
          <div class="f-item"><label for="apApvDate">Tanggal Disetujui <span class="req">*</span></label>
            <input type="date" id="apApvDate" value="${esc(defApvDate)}">
            <div class="f-hint">Dapat diubah — tanggal persetujuan penagihan.</div></div>
          <div class="f-item"><label for="apApvUser">Disetujui Oleh <span class="req">*</span></label>
            <select id="apApvUser">${approverOptions(r.approver_id)}</select>
            <div class="f-hint">Nama ini tercatat sebagai penyetuju penagihan.</div></div>
        </div>`:''}
      </div>
      <div class="modal-foot">
        ${approveMode
          ? `<span style="flex:1"></span>
             <button class="btn btn-ghost" id="apCloseBtn">Batal</button>
             <button class="btn btn-danger" id="apApvNo" ${(!hasPerm('manage_expense')&&!hasPerm('approve_expense'))?'disabled':''}>Ditolak</button>
             <button class="btn btn-blue" id="apApvYes" style="background:#22C55E;border-color:#22C55E" ${(!hasPerm('manage_expense')&&!hasPerm('approve_expense'))?'disabled':''}>Ya, Disetujui</button>`
          : `<button class="btn btn-danger" id="apDelBtn" ${(hasPerm('manage_expense')||hasPerm('delete_expense'))?'':'disabled'}>${IC.trash} Hapus</button>
             <span style="flex:1"></span>
             <button class="btn btn-ghost" id="apCloseBtn">Tutup</button>
             ${r.pay_status!=='Lunas' && (r.status==='Approved'||isObApInvoice(r))?`<button class="btn btn-gold" id="apSettleBtn" ${(hasPerm('manage_expense')||hasPerm('create_expense'))?'':'disabled'}>Catat Pelunasan</button>`:''}
             ${(r.status==='Draft'||r.status==='Ditolak'||r.status==='Draft Jurnal')?`<button class="btn btn-blue" id="apEditBtn" ${(hasPerm('manage_expense')||hasPerm('edit_expense'))?'':'disabled'}>${IC.edit} Ubah</button>`:''}`}
      </div>
    </div>`);
  wireCoaLinks(box.el);
  box.el.querySelectorAll('.coa-link').forEach(a=>a.addEventListener('click', box.close));
  box.el.querySelector('#apCloseBtn').addEventListener('click', box.close);
  box.el.querySelector('#apDetPdf').addEventListener('click', ()=>exportApInvoiceDetailPdf(r));
  box.el.querySelector('#apEditBtn')?.addEventListener('click', ()=>{ if(!hasPerm('manage_expense') && !hasPerm('edit_expense')){ Swal.fire('Anda tidak memiliki izin untuk mengubah invoice.'); return; } box.close(); openApInvoiceForm(r); });
  const se = box.el.querySelector('#apSettleBtn'); if(se) se.addEventListener('click', ()=>{ if(!hasPerm('manage_expense') && !hasPerm('create_expense')){ Swal.fire('Anda tidak memiliki izin untuk mencatat pelunasan.'); return; } box.close(); settleApInvoice(r); });
  box.el.querySelector('#apApvYes')?.addEventListener('click', async e=>{
    const tgl = box.el.querySelector('#apApvDate').value;
    if(!tgl){ Swal.fire('Tanggal Disetujui wajib diisi.'); return; }
    if(!guardJournalDate(tgl, 'persetujuan penagihan')) return;
    const selU = box.el.querySelector('#apApvUser');
    const u = (S.data.app_users||[]).find(x=>String(x.id)===String(selU && selU.value));
    if(selU && !u){ Swal.fire('Pilih user yang menyetujui.'); return; }
    e.target.disabled = true;
    const prev = {status:r.status, approved_date:r.approved_date, approved_by:r.approved_by,
      approver_name:r.approver_name, approver_id:r.approver_id};
    r.status = 'Approved'; r.approved_date = tgl;
    r.approved_by = u ? (u.full_name||u.username) : (r.approver_name || CURRENT_USER);
    if(u){ r.approver_name = r.approved_by; r.approver_id = u.id; }
    try{ await apiApSave(mapAp(r)); toast('Penagihan disetujui'); box.close();
      if($('#xaBody')) drawExpenseApproval(); if($('#apBody')) drawApInvoices(); }
    catch(err){ Object.assign(r, prev); e.target.disabled=false; Swal.fire(err.message); }
  });
  box.el.querySelector('#apApvNo')?.addEventListener('click', async ()=>{
    const reason = prompt(`Alasan penolakan ${r.number} (opsional):`, ''); if(reason===null) return;
    const prev = {status:r.status};
    r.status = 'Ditolak'; r.reject_reason = reason||null; r.approved_by = r.approver_name||CURRENT_USER;
    try{ await apiApSave(mapAp(r)); toast('Penagihan ditolak'); box.close();
      if($('#xaBody')) drawExpenseApproval(); if($('#apBody')) drawApInvoices(); }
    catch(err){ Object.assign(r, prev); Swal.fire(err.message); }
  });
  box.el.querySelector('#apDelBtn')?.addEventListener('click', async ()=>{
    if(!hasPerm('manage_expense') && !hasPerm('delete_expense')){ Swal.fire('Anda tidak memiliki izin untuk menghapus invoice.'); return; }
    if(!confirm(`Hapus invoice ${r.number}?`)) return;
    try{ await apiApDelete(r.id); S.data.ap_invoices = S.data.ap_invoices.filter(x=>x.id!==r.id);
      box.close(); toast('Invoice dihapus'); drawApInvoices(); }catch(err){ Swal.fire(err.message); }
  });
}

/* Ajukan invoice penagihan untuk approval — pilih user approver */
/* Buat Draft Jurnal Utang dari invoice penagihan yang sudah disetujui
   (Dr Beban/Anggaran — Kr Utang/Kas-Bank) */
/* Akun beban (debit) untuk jurnal utang — SELALU dari Chart of Accounts.
   Anggaran hanya dipakai bila baris anggaran itu punya tautan akun CoA. */
/* Usulan akun debit untuk Jurnal Utang.
   Anggaran menunjuk kode kegiatan, bukan akun, sehingga akun beban tidak
   selalu dapat disimpulkan. Bila belum ada, dikembalikan kosong agar
   pengguna memilih sendiri akun COA-nya di modal jurnal — itulah satu-satunya
   tempat akun beban ditentukan. */
function apDebitCoa(r){
  if(!r) return '';
  if(coaByCode(r.expense_account)) return r.expense_account;       // sudah pernah dipilih
  const jl = (r.journal_lines||[]).find(l=>l.side==='D' && coaByCode(l.code));
  if(jl) return jl.code;                                           // ikuti draft jurnal sebelumnya
  if(coaByCode(r.budget_acc)) return r.budget_acc;                 // bila kebetulan kode akun COA
  return '';
}

function openApDraftJournalModal(r){
  if(!r || !['Approved','Draft Jurnal'].includes(r.status)){
    toast('Invoice harus berstatus Approved atau draft jurnalnya masih Draft'); return; }
  if(!hasPerm('manage_expense') && !hasPerm('post_expense_journal')){ Swal.fire('Anda tidak memiliki izin untuk membuat draft jurnal.'); return; }
  const isEdit = (r.status==='Draft Jurnal');
  const total = apItemTotal(r);
  const nmOf = c => (coaByCode(c)||{}).name || budgetActName(c) || '';
  const acctOpts = coaPickList().map(x=>`<option value="${esc(x.code+' - '+x.name)}"></option>`).join('');
  const sum = advBudgetSummary({ code:r.budget_acc, amount:total, items:[], date:(r.journal_date||r.approved_date||r.date) });
  // baris awal: Dr akun beban/anggaran, Kr akun utang/kas-bank
  let lines = (r.journal_lines && r.journal_lines.length)
    ? r.journal_lines.map(l=>({code:l.code, side:l.side, amount:+l.amount||0}))
    : [{code:apDebitCoa(r), side:'D', amount:total},          // debit = akun beban dari Chart of Accounts
       {code:(coaByCode(r.payable_acc)?r.payable_acc:''), side:'K', amount:total}];   // kredit = akun utang
  const totD = () => lines.filter(l=>l.side==='D').reduce((a,l)=>a+(+l.amount||0),0);
  const totK = () => lines.filter(l=>l.side==='K').reduce((a,l)=>a+(+l.amount||0),0);
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Buat draft jurnal utang" style="max-width:1040px">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">📄</div>
        <div><h2>${isEdit?'Ubah Draft Jurnal Utang':'Buat Draft Jurnal Utang'}</h2>
        <div class="mh-sub">Detail Pengeluaran Dari Penagihan · ${esc(r.number)}</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="detail-grid">
          ${dItem('Tanggal Jurnal', `<input type="date" id="apJrDate" value="${esc(jrClamp(r.journal_date||r.approved_date||r.date, r.approved_date))}" ${jrMin(r.approved_date)} style="padding:5px 9px;border:1px solid #D6DEE8;border-radius:7px">${jrHint(r.approved_date)}`)}
          ${dItem('No Invoice', `<b>${esc(r.number)}</b>`)}
          ${dItem('No. Formulir', esc(r.form||'—'))}
          ${dItem('Vendor', esc(r.vendor||'—'))}
          ${dItem('Tipe Dana', esc(r.fund||'—'))}
          ${dItem('Anggaran Pengeluaran', esc(r.budget_acc ? r.budget_acc+' - '+(budgetActName(r.budget_acc)||nmOf(r.budget_acc)||'') : '—'))}
          ${dItem('No. Rekening Bank / Utang', esc(r.payable_acc ? r.payable_acc+' - '+nmOf(r.payable_acc) : '—'))}
          ${dItem('No. Referensi', esc(r.ref||'—'))}
          ${dItem('Departemen', esc(r.department||'—'))}
          ${dItem('Disetujui Oleh', esc(r.approved_by||r.approver_name||'—'))}
          ${dItem('Disetujui Pada', r.approved_date?fmtDLong(r.approved_date):'—')}
          ${dItem('Keterangan', esc(r.desc||'—'), true)}
        </div>

        <div class="detail-sect">Ringkasan Anggaran &amp; Nominal</div>
        <div class="stl-cards" style="grid-template-columns:repeat(4,1fr)">
          <div class="stl-card"><span>Anggaran Tersedia</span><b>${fmtRp(sum.tersedia)}</b></div>
          <div class="stl-card"><span>Anggaran Sudah Digunakan</span><b>${fmtRp(sum.digunakan)}</b></div>
          <div class="stl-card"><span>Nilai Diajukan</span><b style="color:#0E8A60">${fmtRp(total)}</b></div>
          <div class="stl-card"><span>Sisa Anggaran</span><b style="color:${sum.sisa>=0?'#C56A00':'#C23333'}">${fmtRp(sum.sisa)}</b></div>
        </div>

        <div class="fsect-head" style="margin-top:16px">
          <div class="detail-sect" style="margin:0">Baris Jurnal</div>
          <div style="display:flex; gap:8px">
            <button class="btn btn-sm btn-ghost" id="apAddDr" style="color:#0E8A60;border-color:#B7E3CC">+ Baris Debit</button>
            <button class="btn btn-sm btn-ghost" id="apAddCr" style="color:#C23333;border-color:#F3C2C2">+ Baris Kredit</button>
          </div>
        </div>
        <div class="table-wrap"><table class="data mini-table">
          <thead><tr>
            <th style="width:300px">KODE / NAMA AKUN</th><th style="width:70px">POSISI</th>
            <th style="text-align:right">DEBIT</th><th style="text-align:right">KREDIT</th><th style="width:48px"></th>
          </tr></thead>
          <tbody id="apJrBody"></tbody>
          <tfoot><tr class="bud-total"><td colspan="2" style="text-align:right;font-weight:800">Total</td>
            <td style="text-align:right;font-weight:800" id="apJrTotD">Rp 0</td>
            <td style="text-align:right;font-weight:800" id="apJrTotK">Rp 0</td><td></td></tr></tfoot>
        </table></div>
        <div class="f-hint" style="margin-top:6px">Seluruh baris jurnal wajib memakai akun dari <b>Chart of Accounts</b> — bukan kode anggaran/kegiatan.</div>
        <div class="f-hint" id="apJrBal" style="margin-top:4px"></div>

        <div class="detail-sect">Item Tagihan</div>
        <div class="table-wrap"><table class="data mini-table">
          <thead><tr><th style="width:36px">NO</th><th>NAMA TAGIHAN</th><th>SATUAN</th><th style="text-align:right">QTY</th><th style="text-align:right">HARGA</th><th style="text-align:right">TOTAL</th></tr></thead>
          <tbody>${(r.items||[]).map((it,i)=>`<tr>
            <td>${i+1}</td><td>${esc(it.desc||'—')}</td><td class="muted">${esc(it.unit||'—')}</td>
            <td style="text-align:right">${fmtN(it.qty)}</td><td style="text-align:right">${fmtRp(it.price)}</td>
            <td style="text-align:right;font-weight:700;color:var(--blue-600)">${fmtRp((+it.qty||0)*(+it.price||0))}</td></tr>`).join('')
            || `<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:14px">Tidak ada item.</td></tr>`}</tbody>
          <tfoot><tr class="bud-total"><td colspan="5" style="text-align:right;font-weight:800">Total Tagihan</td>
            <td style="text-align:right;font-weight:800">${fmtRp(total)}</td></tr></tfoot>
        </table></div>
        <datalist id="apJrCoaList">${acctOpts}</datalist>
      </div>
      <div class="modal-foot"><span style="flex:1"></span>
        <button class="btn btn-ghost" id="apJrCancel">Batal</button>
        <button class="btn btn-blue" id="apJrCreate" ${(!hasPerm('manage_expense')&&!hasPerm('post_expense_journal'))?'disabled':''}>${isEdit?'Simpan Perubahan':'Buat Draft Jurnal'}</button></div>
    </div>`);

  const draw = ()=>{
    box.el.querySelector('#apJrBody').innerHTML = lines.map((l,i)=>`
      <tr>
        <td><input class="apjr" data-i="${i}" data-k="code" list="apJrCoaList" value="${esc(l.code?l.code+' - '+nmOf(l.code):'')}" placeholder="${l.side==='D'?'Pilih akun beban dari Chart of Accounts…':'Pilih akun utang dari Chart of Accounts…'}" style="width:100%"></td>
        <td style="text-align:center"><span class="chip ${l.side==='D'?'up':'down'}">${l.side==='D'?'Debit':'Kredit'}</span></td>
        <td>${l.side==='D'
          ? `<input class="apjr" data-i="${i}" data-k="amount" type="text" inputmode="numeric" value="${fmtN(Math.round(+l.amount||0))}" style="width:100%;text-align:right;font-weight:700;color:#0E8A60">`
          : `<div style="text-align:right;color:var(--muted)">-</div>`}</td>
        <td>${l.side==='K'
          ? `<input class="apjr" data-i="${i}" data-k="amount" type="text" inputmode="numeric" value="${fmtN(Math.round(+l.amount||0))}" style="width:100%;text-align:right;font-weight:700;color:#C23333">`
          : `<div style="text-align:right;color:var(--muted)">-</div>`}</td>
        <td style="text-align:center">${lines.length>2?`<button class="icon-btn danger apjr-del" data-i="${i}" title="Hapus baris">✕</button>`:''}</td>
      </tr>`).join('');
    box.el.querySelectorAll('.apjr').forEach(inp=>inp.addEventListener('input', ()=>{
      const i=+inp.dataset.i, k=inp.dataset.k;
      if(k==='code'){ const m=inp.value.trim().match(/^(\d{4,6})/); lines[i].code = m?m[1]:inp.value.trim(); }
      else { lines[i].amount = +String(inp.value).replace(/[^0-9]/g,'')||0; refreshTotals(); }
    }));
    box.el.querySelectorAll('.apjr-del').forEach(b=>b.addEventListener('click', ()=>{
      lines.splice(+b.dataset.i,1); draw(); }));
    refreshTotals();
  };
  const refreshTotals = ()=>{
    const d=totD(), k=totK();
    box.el.querySelector('#apJrTotD').textContent = fmtRp(d);
    box.el.querySelector('#apJrTotK').textContent = fmtRp(k);
    const bal = box.el.querySelector('#apJrBal');
    if(d===k && d>0){ bal.textContent = 'Jurnal seimbang — debit dan kredit sama.'; bal.style.color = '#0E8A60'; }
    else { bal.textContent = `Belum seimbang — selisih ${fmtRp(Math.abs(d-k))}. Debit harus sama dengan kredit.`; bal.style.color = '#C23333'; }
  };
  draw();
  box.el.querySelector('#apAddDr').addEventListener('click', ()=>{ lines.push({code:'', side:'D', amount:0}); draw(); });
  box.el.querySelector('#apAddCr').addEventListener('click', ()=>{ lines.push({code:'', side:'K', amount:0}); draw(); });
  box.el.querySelector('#apJrCancel').addEventListener('click', box.close);
  box.el.querySelector('#apJrCreate').addEventListener('click', async e=>{
    const jdate = box.el.querySelector('#apJrDate').value;
    if(!jdate){ Swal.fire('Tanggal jurnal wajib diisi.'); return; }
    if(!guardJournalAfterApproval(jdate, r.approved_date, 'jurnal utang')) return;
    const clean = lines.filter(l=>l.code && +l.amount>0);
    if(clean.length<2){ Swal.fire('Isi minimal satu baris debit dan satu baris kredit.'); return; }
    const bad = clean.find(l=>!coaByCode(l.code));
    if(bad){ Swal.fire(`Akun ${bad.code} bukan akun Chart of Accounts.\nBaris jurnal harus memakai akun dari Chart of Accounts, bukan kode anggaran.`); return; }
    const d = clean.filter(l=>l.side==='D').reduce((a,l)=>a+ +l.amount,0);
    const k = clean.filter(l=>l.side==='K').reduce((a,l)=>a+ +l.amount,0);
    if(!d || !k){ Swal.fire('Jurnal harus memiliki sisi debit dan sisi kredit.'); return; }
    if(d!==k){ Swal.fire(`Jurnal belum seimbang — selisih ${fmtRp(Math.abs(d-k))}.`); return; }
    e.target.disabled = true;
    const prev = {status:r.status, journal_date:r.journal_date, journal_lines:r.journal_lines};
    r.journal_date = jdate; r.journal_lines = clean.map(l=>({code:l.code, side:l.side, amount:+l.amount}));
    r.status = 'Draft Jurnal';
    try{ await apiApSave(mapAp(r));
      toast(isEdit?'Draft jurnal utang diperbarui':'Draft jurnal utang dibuat — muncul di menu Jurnal Utang');
      box.close(); if($('#apBody')) drawApInvoices();
      if(isEdit){ if($('#ujBody')) drawPayableJournal(); } else { location.hash = '#/jurnal-utang'; } }
    catch(err){ Object.assign(r, prev); e.target.disabled=false; Swal.fire(err.message); }
  });
}

function openApInvoiceSubmit(r){
  if(!r || !['Draft','Ditolak'].includes(r.status)) return;
  const users = (S.data.app_users||[]);
  if(!users.length){ Swal.fire('Belum ada pengguna di User Management untuk dipilih sebagai approver.'); return; }
  const total = apItemTotal(r);
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Ajukan invoice untuk approval" style="max-width:760px">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">AP</div>
        <div><h2>Pengajuan Approval Penagihan</h2><div class="mh-sub">${esc(r.number)} · ${esc(r.vendor||'—')}</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="detail-grid">
          ${dItem('Nomor Invoice', `<b>${esc(r.number)}</b>`)}
          ${dItem('Tanggal Invoice', fmtD(r.date))}
          ${dItem('Jatuh Tempo', r.due?fmtD(r.due):'—')}
          ${dItem('Vendor', esc(r.vendor||'—'))}
          ${dItem('Departemen', esc(r.department||'—'))}
          ${dItem('Tipe Dana', esc(r.fund||'—'))}
          ${dItem('Anggaran Pengeluaran', esc(r.budget_acc||'—'))}
          ${dItem('Total Tagihan', `<b>${fmtRp(total)}</b>`)}
          ${dItem('Terbilang', `<i>${esc(terbilang(Math.round(total)))}</i>`, true)}
        </div>
        <div class="detail-sect">Pengajuan Approval</div>
        <div class="form-grid" style="grid-template-columns:1fr; gap:14px 18px">
          <div class="f-item"><label for="apApvUser">User yang akan melakukan Approval <span class="req">*</span></label>
            <select id="apApvUser">${users.map(u=>`<option value="${u.id}">${esc((u.full_name||u.username)+(u.email?' ('+u.email+')':''))}</option>`).join('')}</select>
            <div class="f-hint">Invoice akan dikirim ke user ini di menu Approval Pengeluaran.</div></div>
        </div>
      </div>
      <div class="modal-foot"><span style="flex:1"></span>
        <button class="btn btn-ghost" id="apSubCancel">Batal</button>
        <button class="btn btn-blue" id="apSubOk" ${(!hasPerm('manage_expense')&&!hasPerm('create_expense'))?'disabled':''}>Ajukan untuk Approval</button></div>
    </div>`);
  box.el.querySelector('#apSubCancel').addEventListener('click', box.close);
  box.el.querySelector('#apSubOk').addEventListener('click', async e=>{
    const u = users.find(x=>x.id===+box.el.querySelector('#apApvUser').value);
    if(!u){ Swal.fire('Pilih user approver.'); return; }
    e.target.disabled = true;
    const prev = {status:r.status, approver_name:r.approver_name};
    r.status = 'Diajukan'; r.approver_name = (u.full_name||u.username);
    try{ await apiApSave(mapAp(r));
      toast(`Invoice diajukan ke ${r.approver_name} — masuk ke menu Approval Pengeluaran`);
      box.close(); if($('#apBody')) drawApInvoices(); location.hash = '#/approval-pengeluaran'; }
    catch(err){ Object.assign(r, prev); e.target.disabled=false; Swal.fire(err.message); }
  });
}

function nextApNumber(){
  const nums = (S.data.ap_invoices||[]).map(r=>{ const m=(r.number||'').match(/INV-AP-(\d+)/); return m?+m[1]:0; });
  return `INV-AP-${String(Math.max(0,...nums)+1).padStart(3,'0')}`;
}

function openApInvoiceForm(item){
  const isNew = !item;
  if (isNew && !hasPerm('manage_expense') && !hasPerm('create_expense')) {
    Swal.fire('Anda tidak memiliki izin untuk menambah pengeluaran penagihan.');
    return;
  }
  if (!isNew && !hasPerm('manage_expense') && !hasPerm('edit_expense')) {
    Swal.fire('Anda tidak memiliki izin untuk mengubah pengeluaran penagihan.');
    return;
  }
  const v = item || {date:isoToday(), number:nextApNumber(), form:'', ref:'', vendor:'',
    department:'', fund:'', budget_acc:'', payable_acc:'', bank:'', due:'', pay_status:'Belum Lunas',
    amount:0, status:'Draft', source:'Input Manual', items:[]};
  const vendors = (S.data.contacts||[]).filter(c=>c.type==='vendor');
  const depts = [...new Set((S.data.departments||[]).map(d=>d.name||d))];
  const expBudgets = (S.data.budgets||[]).filter(b=>b.type==='Pengeluaran');
  const payAccs = (S.data.accounts||[]).filter(a=>a.classification==='Detail' && (a.type==='Liabilitas'||a.code.startsWith('21')));
  const bankAccs = (S.data.accounts||[]).filter(a=>a.type==='Aset' && a.classification==='Detail' && a.code.startsWith('111'));
  let items = JSON.parse(JSON.stringify(v.items||[]));
  if(!items.length) items.push({desc:'', unit:'', qty:1, price:0});
  const box = modal(`
    <div class="modal lg" role="dialog" aria-modal="true" aria-label="${isNew?'Tambah':'Ubah'} pengeluaran dari penagihan">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">AP</div>
        <div><h2>${isNew?'Tambah Pengeluaran Dari Penagihan':'Ubah Pengeluaran Dari Penagihan'}</h2>
        <div class="mh-sub">Invoice/utang usaha ke vendor</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="form-grid">
          <div class="f-item"><label for="f_vendor">Vendor</label>
            <input id="f_vendor" name="vendor" value="${esc(v.vendor||'')}" list="apVendList" placeholder="Cari vendor…" autocomplete="off">
            <datalist id="apVendList">${vendors.map(c=>`<option value="${esc(c.name)}"></option>`).join('')}</datalist>
          </div>
          ${fInput('number','Nomor Invoice *', v.number)}
          ${fInput('date','Tanggal', v.date, 'date')}
          ${fInput('due','Tanggal Jatuh Tempo', v.due||'', 'date')}
          ${fInput('ref','No Referensi', v.ref||'')}
          ${fSelect('fund','Tipe Dana', v.fund||'', ['', ...FUND_TYPES])}
          <div class="f-item"><label for="f_department">Departemen *</label>
            <input id="f_department" name="department" value="${esc(v.department||'')}" list="apDeptList" placeholder="Pilih Departemen" autocomplete="off">
            <datalist id="apDeptList">${depts.map(dp=>`<option value="${esc(dp)}"></option>`).join('')}</datalist>
          </div>
          <div class="f-item"><label for="f_budget">Nama Anggaran Pengeluaran *</label>
            <input id="f_budget" name="budget_acc" value="${esc(v.budget_acc ? v.budget_acc+' - '+((expBudgets.find(b=>b.code===v.budget_acc)||{}).name||(coaByCode(v.budget_acc)||{}).name||'') : '')}" list="apBudgetList" placeholder="Cari kode atau nama anggaran pengeluaran…" autocomplete="off">
            <datalist id="apBudgetList"></datalist>
            <div class="f-hint" id="apBudgetHint">Pilih Departemen terlebih dahulu untuk menyaring daftar anggaran.</div>
          </div>
          ${fInput('desc','Keterangan', v.desc||'', 'text', true)}
        </div>

        <div class="stl-sect" style="margin-top:6px">
          <h4>${IC.list||''} Item yang Ditagih</h4>
          <div class="table-wrap"><table class="data mini-table" id="apItemTable">
            <thead><tr><th style="width:34px">No</th><th>Nama Tagihan</th><th style="width:120px">Satuan</th><th style="width:70px; text-align:right">Qty</th><th style="width:130px; text-align:right">Harga</th><th style="width:130px; text-align:right">Total</th><th style="width:40px"></th></tr></thead>
            <tbody id="apItemBody"></tbody>
          </table></div>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-top:8px">
            <button class="btn btn-blue btn-sm" id="apAddItem">${IC.plus} Tambah Item</button>
            <div style="background:#F1F5F9; padding:8px 16px; border-radius:8px; font-weight:700">Total: <span id="apGrandTotal" style="color:var(--blue-600)">Rp 0</span></div>
          </div>
        </div>

        <div class="fsect"><div class="fsect-title">Ringkasan Anggaran Kegiatan</div>
          <div class="form-grid" style="grid-template-columns:repeat(4,1fr); gap:16px 18px">
            <div class="f-item"><label>Anggaran Yang Tersedia</label><input id="apSumTersedia" value="Rp 0" readonly style="background:#F3F5F9"></div>
            <div class="f-item"><label>Anggaran Yang Sudah Digunakan</label><input id="apSumDigunakan" value="Rp 0" readonly style="background:#F3F5F9"></div>
            <div class="f-item"><label>Nilai Diajukan</label><input id="apSumDiajukan" value="Rp 0" readonly style="background:#F3F5F9"></div>
            <div class="f-item"><label>Sisa Anggaran</label><input id="apSumSisa" value="Rp 0" readonly style="background:#F3F5F9"></div>
            <div class="f-item" style="grid-column:1/-1"><label>Terbilang</label>
              <input id="apSumTerbilang" value="" placeholder="Otomatis dari Total tagihan" readonly style="background:#F3F5F9;font-style:italic"></div>
          </div>
        </div>

        <div class="fsect"><div class="fsect-title">Informasi Pembayaran</div>
          <div class="form-grid" style="grid-template-columns:repeat(2,1fr); gap:16px 18px">
            <div class="f-item"><label for="f_payable">Akun Utang / Kas-Bank (Kredit) <span class="req">*</span></label>
              <input id="f_payable" name="payable_acc" value="${esc(v.payable_acc ? v.payable_acc+' - '+((coaByCode(v.payable_acc)||{}).name||'') : '')}" list="apPayList" placeholder="Cari kode atau nama akun…" autocomplete="off">
              <datalist id="apPayList">${[...payAccs, ...bankAccs].map(a=>`<option value="${esc(a.code)} - ${esc(a.name)}"></option>`).join('')}</datalist>
              <div class="f-hint">Akun utang (21xxx) atau kas/bank yang menjadi kredit pengakuan.</div></div>
            <div class="f-item"><label for="f_bankinfo">Rekening / Info Kas</label>
              <input id="f_bankinfo" name="bank_info" value="${esc(v.bank_info||'')}" placeholder="No. rekening atau info kas"></div>
          </div>
          <div class="form-grid" style="grid-template-columns:repeat(3,1fr); gap:16px 18px; margin-top:16px">
            <div class="f-item"><label for="f_method">Metode Pembayaran</label>
              <select id="f_method" name="method"><option value="">-- Pilih --</option>
                ${ADV_METHODS.map(m=>`<option ${v.method===m?'selected':''}>${esc(m)}</option>`).join('')}</select></div>
            <div class="f-item"><label for="f_paydate">Tanggal Pembayaran</label>
              <input type="date" id="f_paydate" name="pay_date_plan" value="${esc(v.pay_date_plan||'')}"></div>
            <div class="f-item"><label>Total Tagihan</label>
              <input id="apPayTotal" value="Rp 0" readonly style="background:#F3F5F9;text-align:right;font-weight:700"></div>
          </div>
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" id="apCancelBtn">✕ Batal</button>
        <button class="btn btn-blue" id="apSaveBtn">${IC.save||''} Simpan</button>
      </div>
    </div>`);
  const f = n => box.el.querySelector(`[name="${n}"]`);
  const UNITS = ['paket','buah','unit','lembar','rim','box','set','jam','hari','bulan','kegiatan','orang'];
  const grand = () => items.reduce((a,it)=>a+(+it.qty||0)*(+it.price||0),0);
  const curBudgetCode = () => (f('budget_acc').value.trim().match(/^([\d.]*\d)/)||[])[1] || null;
  const updateSummary = ()=>{
    const g = grand();
    const sum = advBudgetSummary({ code: curBudgetCode(), amount: g, items:[], date: f('date').value });
    box.el.querySelector('#apSumTersedia').value = fmtRp(sum.tersedia);
    box.el.querySelector('#apSumDigunakan').value = fmtRp(sum.digunakan);
    box.el.querySelector('#apSumDiajukan').value = fmtRp(sum.diajukan);
    const sisa = box.el.querySelector('#apSumSisa');
    sisa.value = fmtRp(sum.sisa); sisa.style.color = sum.sisa>=0 ? '#0E8A60' : '#C23333';
    box.el.querySelector('#apSumTerbilang').value = terbilang(g);
    box.el.querySelector('#apPayTotal').value = fmtRp(g);
  };
  const refreshBudgetList = ()=>{
    const dept = f('department').value.trim();
    const list = expBudgetsForDept(dept);
    const seen = new Set();
    box.el.querySelector('#apBudgetList').innerHTML = list.filter(b=>{
      if(seen.has(b.code)) return false; seen.add(b.code); return true;
    }).map(b=>`<option value="${esc(b.code)} - ${esc(b.name||'')}"></option>`).join('');
    box.el.querySelector('#apBudgetHint').textContent = dept
      ? `Menampilkan ${seen.size} anggaran pengeluaran untuk ${dept}.`
      : 'Pilih Departemen terlebih dahulu untuk menyaring daftar anggaran.';
  };
  const recalcTotal = ()=>{
    box.el.querySelector('#apGrandTotal').textContent = fmtRp(grand());
    updateSummary();
  };
  const drawItems = ()=>{
    box.el.querySelector('#apItemBody').innerHTML = items.map((it,i)=>`
      <tr>
        <td style="text-align:center">${i+1}</td>
        <td><input name="ap_desc_${i}" value="${esc(it.desc||'')}" placeholder="Nama tagihan" style="width:100%"></td>
        <td><input name="ap_unit_${i}" value="${esc(it.unit||'')}" list="apUnitList" placeholder="Cari satuan…" style="width:100%"></td>
        <td><input name="ap_qty_${i}" type="number" value="${+it.qty||1}" style="width:100%; text-align:right"></td>
        <td><input name="ap_price_${i}" type="number" value="${Math.round(+it.price||0)}" style="width:100%; text-align:right"></td>
        <td style="text-align:right; font-weight:700" id="ap_total_${i}">${fmtRp((+it.qty||0)*(+it.price||0))}</td>
        <td style="text-align:center"><button class="icon-btn danger ap-it-del" data-i="${i}" title="Hapus">✕</button></td>
      </tr>`).join('') + `<datalist id="apUnitList">${UNITS.map(u=>`<option value="${u}"></option>`).join('')}</datalist>`;
    items.forEach((it,i)=>{
      f(`ap_desc_${i}`).addEventListener('input', e=>{ it.desc=e.target.value; });
      f(`ap_unit_${i}`).addEventListener('input', e=>{ it.unit=e.target.value; });
      const upd = ()=>{ box.el.querySelector(`#ap_total_${i}`).textContent = fmtRp((+it.qty||0)*(+it.price||0)); recalcTotal(); };
      f(`ap_qty_${i}`).addEventListener('input', e=>{ it.qty=+e.target.value||0; upd(); });
      f(`ap_price_${i}`).addEventListener('input', e=>{ it.price=+e.target.value||0; upd(); });
    });
    box.el.querySelectorAll('.ap-it-del').forEach(b=>b.addEventListener('click', ()=>{ items.splice(+b.dataset.i,1); if(!items.length) items.push({desc:'',unit:'',qty:1,price:0}); drawItems(); recalcTotal(); }));
  };
  drawItems(); refreshBudgetList(); recalcTotal();
  box.el.querySelector('#apAddItem').addEventListener('click', ()=>{ items.push({desc:'',unit:'',qty:1,price:0}); drawItems(); });
  f('department').addEventListener('change', ()=>{
    const dept = f('department').value.trim();
    const cur = curBudgetCode();
    refreshBudgetList();
    if(cur && !expBudgetsForDept(dept).some(b=>b.code===cur)){ f('budget_acc').value=''; }
    updateSummary();
  });
  f('department').addEventListener('input', refreshBudgetList);
  f('budget_acc').addEventListener('change', updateSummary);
  f('budget_acc').addEventListener('input', updateSummary);
  f('date').addEventListener('change', updateSummary);
  box.el.querySelector('#apCancelBtn').addEventListener('click', box.close);
  box.el.querySelector('#apSaveBtn').addEventListener('click', async e=>{
    const number=f('number').value.trim(), dept=f('department').value.trim();
    const budget=(f('budget_acc').value.trim().match(/^([\d.]*\d)/)||[])[1];
    const payable=(f('payable_acc').value.trim().match(/^(\d{4,6})/)||[])[1];
    if(!f('date').value){ Swal.fire('Tanggal invoice wajib diisi.'); return; }
    if(!guardJournalDate(f('date').value, 'invoice pengeluaran')) return;
    if(!number){ Swal.fire('Nomor Invoice wajib diisi.'); return; }
    if(!dept){ Swal.fire('Departemen wajib dipilih.'); return; }
    if(!f('budget_acc').value.trim()){ Swal.fire('Nama Anggaran Pengeluaran wajib dipilih.'); return; }
    if(!payable||!coaByCode(payable)){ Swal.fire('No. Rekening Bank / akun utang tidak dikenali — pilih dari saran.'); return; }
    /* Anggaran menunjuk KODE KEGIATAN, bukan akun Chart of Accounts.
       Akun COA dipilih terpisah: akun utang pada form ini, dan akun beban
       pada saat pembuatan Jurnal Utang / Jurnal Pengeluaran. */
    const budRec = expBudgets.find(b=>b.code===budget);
    if(!budRec){
      Swal.fire('Nama Anggaran Pengeluaran tidak dikenali — pilih dari daftar saran.'); return;
    }
    if(f('due').value && f('due').value < f('date').value){
      Swal.fire('Tanggal Jatuh Tempo tidak boleh mendahului tanggal invoice.'); return; }
    const cleanItems = items.filter(it=>it.desc && +it.qty && +it.price).map(it=>({desc:it.desc, unit:it.unit||null, qty:+it.qty||1, price:+it.price||0}));
    if(!cleanItems.length){ Swal.fire('Tambahkan minimal satu item yang ditagih.'); return; }
    const total = cleanItems.reduce((s,it)=>s+it.qty*it.price,0);
    const rec = { date:f('date').value, number, form:isNew?null:v.form, ref:f('ref').value.trim()||null,
      vendor:f('vendor').value.trim()||null, department:dept, fund:f('fund').value||null,
      budget_acc:budRec.code, code:budRec.code, budget_name:budRec.name,
      payable_acc:payable, bank:(payAccs.find(a=>a.code===payable)?null:payable),
      due:f('due').value||null, pay_status:isNew?'Belum Lunas':v.pay_status, paid_date:isNew?null:v.paid_date,
      method:f('method').value||null, pay_date_plan:f('pay_date_plan').value||null, bank_info:f('bank_info').value.trim()||null,
      amount:total, approved_by:isNew?null:v.approved_by, status:isNew?'Draft':v.status,
      source:isNew?'Input Manual':v.source, desc:f('desc').value.trim()||null, items:cleanItems };
    e.target.disabled=true;
    try{
      if(isNew){
        const r = await apiApAdd(rec);
        rec.id = r.id || (Math.max(0, ...(S.data.ap_invoices||[]).map(x=>x.id||0)) + 1);
        rec.items = cleanItems.map((it,i)=>({id:i+1, ...it, line:i+1}));
        (S.data.ap_invoices ||= []).push(rec);
      } else { rec.id=item.id; await apiApSave(rec); rec.items=cleanItems.map((it,i)=>({id:i+1,...it,line:i+1})); Object.assign(item, rec); }
      toast(isNew?'Invoice pengeluaran tersimpan (Draft)':'Perubahan tersimpan');
      box.close(); drawApInvoices();
    }catch(err){ e.target.disabled=false; Swal.fire(err.message); }
  });
}

/* Jurnal Utang Pengeluaran — turunan dari invoice AP yang sudah Approved */
function openApJournalModal(){
  const rows = (S.data.ap_invoices||[]).filter(r=>r.status==='Approved');
  const tot = rows.reduce((s,r)=>s+apItemTotal(r),0);
  const box = modal(`
    <div class="modal lg" role="dialog" aria-modal="true" aria-label="Jurnal utang pengeluaran">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">JU</div>
        <div><h2>Jurnal Utang</h2>
        <div class="mh-sub">Pengakuan utang dari invoice pengeluaran yang disetujui</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="table-wrap"><table class="data mini-table">
          <thead><tr><th>No Jurnal</th><th>Tanggal</th><th>Vendor</th><th>Akun Debit</th><th>Akun Kredit</th><th style="text-align:right">Nominal</th><th style="text-align:center">Status</th></tr></thead>
          <tbody>${rows.map(r=>`<tr>
            <td style="font-weight:700">AP-${esc(r.ref||r.form||r.number)}</td>
            <td style="white-space:nowrap">${fmtD(r.date)}</td>
            <td>${esc(r.vendor||'—')}</td>
            <td style="font-size:12px">${r.budget_acc?coaLink(r.budget_acc):'<span class="muted">Beban</span>'}</td>
            <td style="font-size:12px">${coaLink(r.payable_acc)}</td>
            <td style="text-align:right; font-weight:700">${fmtRp(apItemTotal(r))}</td>
            <td style="text-align:center">${apPayChip(r.pay_status)}</td></tr>`).join('')
            || `<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:20px">Belum ada jurnal utang. Setujui invoice untuk mengakui utang.</td></tr>`}</tbody>
          <tfoot>${rows.length?`<tr class="bud-total"><td colspan="5" style="text-align:right; font-weight:800">TOTAL</td><td style="text-align:right; font-weight:800">${fmtRp(tot)}</td><td></td></tr>`:''}</tfoot>
        </table></div>
      </div>
      <div class="modal-foot"><span style="flex:1"></span><button class="btn btn-ghost" id="apjClose">Tutup</button></div>
    </div>`);
  wireCoaLinks(box.el);
  box.el.querySelectorAll('.coa-link').forEach(a=>a.addEventListener('click', box.close));
  box.el.querySelector('#apjClose').addEventListener('click', box.close);
}

/* ---------- Export Pengeluaran Dengan Penagihan (list) ---------- */
function exportApInvoicesExcel(){
  if(!libsReady('xlsx')) return;
  const rows = apRows();
  const data = rows.map((r,i)=>({
    'No':i+1, 'Tanggal':r.date, 'No Invoice':r.number, 'Form':r.form||'-', 'Ref':r.ref||'-',
    'Vendor':r.vendor||'-', 'Departemen':r.department||'-', 'Tipe Dana':r.fund||'-',
    'Anggaran':r.budget_acc?coaFull(r.budget_acc):'-', 'No Rekening Bank / Utang':coaFull(r.payable_acc),
    'Jatuh Tempo':r.due||'-', 'Status Pembayaran':r.pay_status, 'Nominal':Math.round(apItemTotal(r)),
    'Disetujui Oleh':r.approved_by||'-', 'Status':r.status, 'Sumber':r.source
  }));
  const tot = rows.reduce((s,r)=>s+apItemTotal(r),0);
  data.push({'No':'TOTAL','Nominal':Math.round(tot)});
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), 'Pengeluaran Penagihan');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Info':'Pencarian Aktif','Nilai':S.ap.q.trim()?`"${S.ap.q.trim()}"`:'Tidak ada'},
    {'Info':'Jumlah Transaksi','Nilai':rows.length},
    {'Info':'Total Nominal','Nilai':Math.round(tot)},
    {'Info':'Belum Lunas','Nilai':rows.filter(r=>r.pay_status!=='Lunas').length},
    {'Info':'Lunas','Nilai':rows.filter(r=>r.pay_status==='Lunas').length},
    {'Info':'Tanggal Export','Nilai':TODAY.toLocaleDateString('id-ID')}
  ]), 'Info Export');
  XLSX.writeFile(wb, `ecclivion-pengeluaran-penagihan-${today8()}.xlsx`);
  toast(`Excel pengeluaran (${rows.length} transaksi) berhasil diunduh`);
}

function exportApInvoicesPdf(){
  if(!libsReady('pdf')) return;
  const rows = apRows();
  const tot = rows.reduce((s,r)=>s+apItemTotal(r),0);
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Pengeluaran Dari Penagihan',
    `${rows.length} transaksi · Total ${fmtRp(tot)} · ${TODAY.toLocaleDateString('id-ID')}`);
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['Tanggal','No Invoice','Vendor','No Rek/Utang','Jatuh Tempo','Bayar','Nominal','Disetujui','Status','Sumber']],
    body: rows.map(r=>[fmtD(r.date), r.number, r.vendor||'—', coaFull(r.payable_acc),
      r.due?fmtD(r.due):'—', r.pay_status, fmtRp(apItemTotal(r)), r.approved_by||'—', r.status, r.source]),
    columnStyles:{0:{cellWidth:56}, 1:{cellWidth:66, fontStyle:'bold'}, 3:{cellWidth:110},
      6:{halign:'right', cellWidth:76}, 9:{cellWidth:78}},
    foot: [['','','','','','TOTAL', fmtRp(tot), '','','']],
    footStyles:{fillColor:[222,232,244], textColor:NAVY, fontStyle:'bold', fontSize:8, halign:'right'},
    didParseCell: d => {
      if(d.section==='body' && d.column.index===8){
        const s = rows[d.row.index].status;
        d.cell.styles.textColor = s==='Approved' ? [21,128,61] : s==='Ditolak' ? [200,52,52] : [104,117,138];
        d.cell.styles.fontStyle = 'bold';
      }
    }
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-pengeluaran-penagihan-${today8()}.pdf`);
  toast(`PDF pengeluaran (${rows.length} transaksi) berhasil diunduh`);
}

function exportApInvoiceDetailPdf(r){
  const cap = captureModal(openApInvoiceDetail, r);
  exportModalPdf(cap, 'pengeluaran-penagihan');
}
