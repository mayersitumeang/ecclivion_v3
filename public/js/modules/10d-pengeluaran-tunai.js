/* ============================================================
   PENGELUARAN TUNAI (cash expenses)
   ============================================================ */
const EXP_STATUSES = ['Draft','Diajukan','Disetujui','Draft Jurnal','Diajukan Jurnal','Sudah Dijurnal','Ditolak'];
const apiExpenseAdd    = r => apiCall('/api/cash-expenses','POST',r);
const apiExpenseSave   = r => apiCall(`/api/cash-expenses/${r.id}`,'PUT',r);
const apiExpenseDelete = id => apiCall(`/api/cash-expenses/${id}`,'DELETE');

const expStatusChip = st => st==='Sudah Dijurnal'
  ? `<span class="chip" style="background:#EDE9FE;color:#6D28D9">Sudah Dijurnal</span>`
  : st==='Disetujui' ? `<span class="chip up">Disetujui</span>`
  : st==='Diajukan' ? `<span class="chip" style="background:#FFE9C7;color:#B07800">Diajukan</span>`
  : st==='Draft Jurnal' ? `<span class="chip" style="background:#E7EEFB;color:#1257A6">Draft Jurnal</span>`
  : st==='Diajukan Jurnal' ? `<span class="chip" style="background:#DDF6FB;color:#0E7490">Diajukan Jurnal</span>`
  : st==='Ditolak' ? `<span class="chip down">Ditolak</span>`
  : `<span class="chip flat">Draft</span>`;

/* Realisasi Anggaran Pengeluaran mengikuti pengeluaran yang sudah dijurnal */
async function adjustExpenseRealization(code, year, delta){
  const b = (S.data.budgets||[]).find(x=>x.type==='Pengeluaran' && x.code===code && x.year===year);
  if(!b || !delta) return false;
  // (dihapus) dahulu di sini realisasi ditambah manual ke penghitung tersimpan.
  // Realisasi kini selalu dihitung ulang dari jurnal terposting lewat bReal().
  try{ await apiBudgetSave(b); }catch(e){}
  return true;
}

function renderCashExpenses(){
  const years = fiscalYearList();
  S.exp = S.exp || {fYear:''+(years[0]||new Date().getFullYear()), fMonth:'', year:''+(years[0]||new Date().getFullYear()), month:'', from:'', to:'', q:'', per:10, page:1};
  const st = S.exp;
  $('#content').innerHTML = `
    <div class="bud-pills">
      <span class="bar-spacer"></span>
      <button class="btn btn-ghost btn-sm" id="exPdf" title="Unduh pengeluaran tunai sebagai PDF (sesuai filter aktif)">${IC.download} PDF</button>
      <button class="btn btn-ghost btn-sm" id="exXls" title="Unduh pengeluaran tunai sebagai Excel (sesuai filter aktif)">${IC.download} Excel</button>
      <button class="btn btn-gold btn-sm" id="exAdd" ${(hasPerm('manage_expense')||hasPerm('create_expense'))?'':'disabled'}>${IC.plus} Tambah Pengeluaran Tunai</button>
    </div>
    <div class="card" style="padding:14px 18px; margin-bottom:14px; display:flex; gap:14px; flex-wrap:wrap; align-items:flex-end">
      <div class="f-item" style="min-width:140px"><label for="exYear">Tahun</label>
        <select id="exYear">${years.map(y=>`<option ${st.fYear==''+y?'selected':''}>${y}</option>`).join('')}</select>
      </div>
      <div class="f-item" style="min-width:180px"><label for="exMonth">Bulan</label>
        <select id="exMonth"><option value="">Semua Bulan</option>
          ${MONTH_ID.map((m,i)=>`<option value="${i+1}" ${st.fMonth==''+(i+1)?'selected':''}>${m}</option>`).join('')}</select>
      </div>
      <div class="f-item" style="min-width:150px"><label for="exFrom">Dari Tanggal</label><input type="date" id="exFrom" value="${esc(st.from||'')}"></div>
      <div class="f-item" style="min-width:150px"><label for="exTo">Sampai Tanggal</label><input type="date" id="exTo" value="${esc(st.to||'')}"></div>
      <button class="btn btn-blue btn-sm" id="exApply" style="margin-bottom:2px">Terapkan</button>
      <button class="btn btn-ghost btn-sm" id="exReset" style="margin-bottom:2px">Reset</button>
    </div>
    <div class="card table-card">
      <div class="table-tools" style="padding:16px 18px 10px; display:flex; align-items:center; gap:12px; flex-wrap:wrap">
        <label style="font-size:12px; color:var(--muted)"><select class="mini" id="exPer">${[10,25,50,100].map(n=>`<option ${st.per===n?'selected':''}>${n}</option>`).join('')}</select></label>
        <span class="bar-spacer"></span>
        <div class="search-wrap" style="max-width:240px">${IC.search}
          <input class="search-input" id="exQ" type="search" placeholder="Search.." value="${esc(st.q)}" aria-label="Cari pengeluaran tunai">
        </div>
      </div>
      <div class="table-wrap">
        <table class="data bud-table">
          <thead><tr>
            <th style="white-space:nowrap">Tanggal</th><th>No. Bukti</th><th>Nama Kegiatan</th>
            <th>Kategori</th><th>Vendor</th><th>No. Rekening Bank</th>
            <th style="text-align:right">Nominal</th><th>Nomor Referensi</th><th>Keterangan</th>
            <th style="text-align:center">Status</th><th style="width:112px; text-align:center">Aksi</th>
          </tr></thead>
          <tbody id="exBody"></tbody>
          <tfoot id="exFoot"></tfoot>
        </table>
      </div>
      <div class="table-foot" style="display:flex; align-items:center; gap:10px; flex-wrap:wrap">
        <span id="exInfo"></span><span class="bar-spacer"></span>
        <button class="btn btn-ghost btn-sm" id="exPrev">Sebelumnya</button>
        <div class="page-btns" id="exPages"></div>
        <button class="btn btn-ghost btn-sm" id="exNext">Selanjutnya</button>
      </div>
    </div>`;
  $('#exApply').addEventListener('click', ()=>{ st.year=$('#exYear').value; st.month=$('#exMonth').value; st.from=$('#exFrom').value; st.to=$('#exTo').value; st.page=1; drawCashExpenses(); });
  $('#exReset').addEventListener('click', ()=>{ Object.assign(st, {year:''+(years[0]||''), month:'', fYear:''+(years[0]||''), fMonth:'', from:'', to:'', q:'', page:1}); renderCashExpenses(); });
  $('#exYear').addEventListener('change', e=>{ st.fYear=e.target.value; });
  $('#exMonth').addEventListener('change', e=>{ st.fMonth=e.target.value; });
  $('#exQ').addEventListener('input', e=>{ st.q=e.target.value; st.page=1; drawCashExpenses(); });
  $('#exPer').addEventListener('change', e=>{ st.per=+e.target.value; st.page=1; drawCashExpenses(); });
  $('#exPrev').addEventListener('click', ()=>{ if(st.page>1){ st.page--; drawCashExpenses(); } });
  $('#exNext').addEventListener('click', ()=>{ st.page++; drawCashExpenses(); });
  $('#exAdd').addEventListener('click', (e)=>{ if(e.currentTarget.disabled || (!hasPerm('manage_expense') && !hasPerm('create_expense'))) return; openCashExpenseForm(null); });
  $('#exPdf').addEventListener('click', exportCashExpensesPdf);
  $('#exXls').addEventListener('click', exportCashExpensesExcel);
  drawCashExpenses();
}

function cashExpenseRows(){
  const st = S.exp, q = st.q.trim().toLowerCase();
  return (S.data.cash_expenses||[]).filter(r=>{
    if(st.year && fiscalYearOf(r.date)!==fiscalNorm(st.year)) return false;
    if(st.month && (+r.date.slice(5,7))!==(+st.month)) return false;
    if(st.from && (r.date||'') < st.from) return false;
    if(st.to && (r.date||'') > st.to) return false;
    if(q){
      const act = actByCode(r.code);
      if(![r.doc, r.code, act&&act.name, r.category, r.vendor, r.bank, coaFull(r.bank),
        r.expense_account, coaFull(r.expense_account), r.ref, r.desc, r.status]
        .some(v=>(v||'').toLowerCase().includes(q))) return false;
    }
    return true;
  }).sort((a,b)=>b.date.localeCompare(a.date) || (+b.id)-(+a.id));
}

function drawCashExpenses(){
  const st = S.exp, rows = cashExpenseRows();
  const totalPages = Math.max(1, Math.ceil(rows.length/st.per));
  st.page = Math.min(st.page, totalPages);
  const slice = rows.slice((st.page-1)*st.per, st.page*st.per);
  $('#exBody').innerHTML = slice.length ? slice.map(r=>{
    const act = actByCode(r.code);
    return `
    <tr>
      <td style="white-space:nowrap">${fmtD(r.date)}</td>
      <td style="white-space:nowrap; font-weight:700">${esc(r.doc)}</td>
      <td><div>${actLink(r.code)}</div><div class="no">${esc(act?act.name:'—')} · <a href="#/anggaran-pengeluaran" class="xref-link expbud-link" data-code="${esc(r.code)}" title="Buka di Anggaran Pengeluaran">anggaran</a></div></td>
      <td class="muted" style="font-size:12px">${esc(r.category||'—')}</td>
      <td class="muted">${r.vendor?`<a href="#/vendor" class="xref-link vend-link" data-name="${esc(r.vendor)}" style="font-family:inherit">${esc(r.vendor)}</a>`:'—'}</td>
      <td style="font-size:12px">${coaLink(r.bank)}</td>
      <td style="text-align:right; white-space:nowrap; font-weight:700">${fmtRp(r.amount)}</td>
      <td class="muted">${esc(r.ref||'—')}</td>
      <td class="muted" style="max-width:220px">${esc(r.desc||'—')}</td>
      <td style="text-align:center">${expStatusChip(r.status)}</td>
      <td class="row-act" style="text-align:center">
        <button class="icon-btn ex-view" data-id="${r.id}" title="Lihat detail" aria-label="Lihat detail">${IC.eye}</button>
        ${(r.status==='Draft'||r.status==='Ditolak')?`<button class="btn btn-sm ex-ajukan" data-id="${r.id}" style="background:#F0A202;color:#fff;padding:5px 10px" ${(hasPerm('manage_expense')||hasPerm('create_expense'))?'':'disabled'}>Ajukan untuk Approval</button>`:''}
        ${r.status==='Disetujui'?`<button class="btn btn-sm ex-mkjrnl" data-id="${r.id}" style="background:#0E8A60;color:#fff;padding:5px 10px" ${(hasPerm('manage_expense')||hasPerm('post_expense_journal'))?'':'disabled'}>Buat Draft Jurnal</button>`:''}
      </td>
    </tr>`;}).join('') : `<tr><td colspan="11" style="text-align:center;padding:34px;color:var(--muted)">Belum ada pengeluaran tunai untuk periode ini.</td></tr>`;
  const tot = rows.reduce((s,r)=>s+(+r.amount||0),0);
  $('#exFoot').innerHTML = rows.length ? `
    <tr class="bud-total">
      <td></td><td></td><td></td><td></td><td></td><td style="text-align:right; font-weight:800">TOTAL</td>
      <td style="text-align:right; font-weight:800">${fmtRp(tot)}</td><td></td><td></td><td></td><td></td>
    </tr>` : '';
  $('#exInfo').textContent = rows.length
    ? `Menampilkan ${(st.page-1)*st.per+1} sampai ${Math.min(st.page*st.per, rows.length)} dari ${rows.length} entri`
    : 'Menampilkan 0 sampai 0 dari 0 entri';
  const nums = [];
  for(let n=1; n<=totalPages; n++){
    if(n===1 || n===totalPages || Math.abs(n-st.page)<=2) nums.push(n);
    else if(nums[nums.length-1]!=='…') nums.push('…');
  }
  $('#exPages').innerHTML = nums.map(n=>n==='…'
    ? `<span class="page-ellipsis">…</span>`
    : `<button class="page-num ${n===st.page?'on':''}" data-p="${n}">${n}</button>`).join('');
  $$('#exPages .page-num').forEach(b=>b.addEventListener('click', ()=>{ st.page=+b.dataset.p; drawCashExpenses(); }));
  $('#exPrev').disabled = st.page<=1;
  $('#exNext').disabled = st.page>=totalPages;
  wireCoaLinks(document); wireExpenseLinks(document);
  const find = id => S.data.cash_expenses.find(r=>r.id===+id);
  $$('.ex-view').forEach(b=>b.addEventListener('click', ()=>openCashExpenseDetail(find(b.dataset.id))));
  $$('.ex-ajukan').forEach(b=>b.addEventListener('click', ()=>openCashExpenseDetail(find(b.dataset.id), 'submit')));
  $$('.ex-mkjrnl').forEach(b=>b.addEventListener('click', ()=>openCashExpenseDetail(find(b.dataset.id), 'journal')));
}

function wireExpenseLinks(root){
  root.querySelectorAll('.act-link').forEach(a=>a.addEventListener('click', e=>{
    e.preventDefault(); S.keg = {q:a.dataset.code, dept:'', type:''};
    document.querySelector('.modal-overlay')?.remove(); location.hash = '#/kegiatan';
  }));
  root.querySelectorAll('.expbud-link').forEach(a=>a.addEventListener('click', e=>{
    e.preventDefault();
    S.expBud = Object.assign(S.expBud||{year:defaultBudgetYear(), per:10, page:1}, {q:a.dataset.code, page:1});
    document.querySelector('.modal-overlay')?.remove(); location.hash = '#/anggaran-pengeluaran';
  }));
  root.querySelectorAll('.vend-link').forEach(a=>a.addEventListener('click', e=>{
    e.preventDefault(); S.kontak = S.kontak||{}; S.kontak.vendor = {q:a.dataset.name};
    document.querySelector('.modal-overlay')?.remove(); location.hash = '#/vendor';
  }));
}

function expenseFiscalYear(date){ return receiptFiscalYear(date); }

function postCashExpense(r){
  if(!r || r.status==='Sudah Dijurnal') return;
  if(!confirm(`Jurnal pengeluaran ${r.doc} (${fmtRp(r.amount)})?\nDebit ${r.expense_account} — ${(coaByCode(r.expense_account)||{}).name||''}; Kredit ${r.bank} — Kas/Bank.\nRealisasi Anggaran Pengeluaran kegiatan ${r.code} akan bertambah.`)) return;
  const prev = {status:r.status, approved_by:r.approved_by};
  r.status = 'Sudah Dijurnal'; r.approved_by = CURRENT_USER;
  apiExpenseSave(r).then(async ()=>{
    const ok = await adjustExpenseRealization(r.code, expenseFiscalYear(r.date), +r.amount);
    toast(ok ? 'Dijurnal — realisasi anggaran pengeluaran diperbarui' : 'Dijurnal (anggaran kegiatan ini belum ada)');
    drawCashExpenses();
  }).catch(err=>{ Object.assign(r, prev); Swal.fire(err.message); });
}

function submitCashExpense(r){
  if(!r || (r.status!=='Draft' && r.status!=='Ditolak')) return;
  const prev = {status:r.status};
  r.status = 'Diajukan Jurnal';
  apiExpenseSave(r).then(()=>{ toast('Diajukan untuk jurnal'); drawCashExpenses(); })
    .catch(err=>{ Object.assign(r, prev); Swal.fire(err.message); });
}

function openCashExpenseDetail(r, mode){
  if(!r) return;
  const act = actByCode(r.code);
  const submitMode = (mode==='submit'), approveMode = (mode==='approve'), journalMode = (mode==='journal');
  const users = (S.data.app_users||[]);
  const defApvDate = r.approved_date || r.date || isoToday();
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Detail pengeluaran tunai">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">Rp</div>
        <div><h2>${esc(r.doc)}</h2>
        <div class="mh-sub">Pengeluaran Tunai · ${fmtD(r.date)} · ${expStatusChip(r.status)}</div></div>
        <button class="btn btn-sm btn-head" id="exDetPdf" style="margin-left:auto">${IC.download} Cetak PDF</button>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        ${journalMode?`<div class="fsect" style="border-color:#CFE0F5;background:#F5F9FF;margin-bottom:14px">
          <div class="form-grid" style="grid-template-columns:1fr; gap:8px">
            <div class="f-item"><label for="exJrDate">Tanggal Jurnal <span class="req">*</span></label>
              <input type="date" id="exJrDate" value="${esc(jrClamp(r.journal_date||r.approved_date||r.date, r.approved_date))}" ${jrMin(r.approved_date)}>
              ${jrHint(r.approved_date)}
              <div class="f-hint">Default mengikuti Tanggal Disetujui, dapat diubah. Menentukan periode tahun anggaran realisasi.</div></div>
          </div></div>`:''}
        <div class="detail-grid">
          ${dItem('Tanggal Bukti', fmtD(r.date))}
          ${dItem('No. Bukti', esc(r.doc))}
          ${dItem('Nomor Referensi', esc(r.ref||'—'))}
          ${dItem('Departemen', esc(r.department||'—'))}
          ${dItem('Nama Kegiatan', `${actLink(r.code)} — ${esc(act?act.name:'—')}`, true)}
          ${dItem('Anggaran Pengeluaran', `<a href="#/anggaran-pengeluaran" class="xref-link expbud-link" data-code="${esc(r.code)}">${esc(r.code)}</a> <span class="muted" style="font-size:11px">(klik untuk membuka entry anggarannya)</span>`, true)}
          ${dItem('Kategori', esc(r.category||'—'))}
          ${dItem('Tipe Dana', esc(r.fund||'—'))}
          ${dItem('Vendor', r.vendor?`<a href="#/vendor" class="xref-link vend-link" data-name="${esc(r.vendor)}">${esc(r.vendor)}</a>`:'—')}
          ${dItem('Nominal', `<b>${fmtRp(r.amount)}</b>`)}
          ${dItem('Terbilang', `<i>${esc(terbilang(Math.round(+r.amount||0)))}</i>`, true)}
        </div>
        ${(submitMode||approveMode)?`
        <div class="detail-sect">${submitMode?'Pengajuan Approval':'Persetujuan'}</div>
        <div class="form-grid" style="grid-template-columns:1fr 1fr; gap:14px 18px">
          ${approveMode?`<div class="f-item"><label for="exApvDate">Tanggal Disetujui <span class="req">*</span></label>
            <input type="date" id="exApvDate" value="${esc(defApvDate)}"><div class="f-hint">Dapat diubah.</div></div>`:''}
          <div class="f-item"><label for="exApvUser">User yang akan melakukan Approval <span class="req">*</span></label>
            ${approveMode
              ? `<input id="exApvUser" value="${esc(r.approver_name||CURRENT_USER)}" readonly style="background:#F3F5F9;font-weight:600">`
              : `<select id="exApvUser">${users.map(u=>`<option value="${u.id}">${esc((u.full_name||u.username)+(u.email?' ('+u.email+')':''))}</option>`).join('')}</select>
                 <div class="f-hint">Pengeluaran akan dikirim ke user ini di menu Approval Pengeluaran.</div>`}</div>
        </div>`:''}
        <div class="detail-sect">Jurnal Pengeluaran</div>
        <div class="table-wrap"><table class="data mini-table">
          <thead><tr><th>Kode Akun</th><th>Nama Akun</th><th style="text-align:right">Debit</th><th style="text-align:right">Kredit</th></tr></thead>
          <tbody>
            <tr><td>${coaLink(r.expense_account)}</td><td class="muted">${esc((coaByCode(r.expense_account)||{}).name||'')}</td>
              <td style="text-align:right; font-weight:700; color:#0E8A60">${fmtRp(r.amount)}</td><td style="text-align:right">-</td></tr>
            <tr><td>${coaLink(r.bank)}</td><td class="muted">${esc((coaByCode(r.bank)||{}).name||'')}</td>
              <td style="text-align:right">-</td><td style="text-align:right; font-weight:700; color:#C23333">${fmtRp(r.amount)}</td></tr>
          </tbody>
        </table></div>
        <div class="detail-sect">Keterangan</div>
        <p style="margin:0; color:var(--muted); font-size:13px">${esc(r.desc||'—')}</p>
      </div>
      <div class="modal-foot">
        ${journalMode ? `<span style="flex:1"></span>
            <button class="btn btn-ghost" id="exCloseBtn">Batal</button>
            <button class="btn btn-blue" id="exMkJrnlBtn">Buat Draft Jurnal</button>`
        : submitMode ? `<span style="flex:1"></span>
            <button class="btn btn-ghost" id="exCloseBtn">Batal</button>
            <button class="btn btn-blue" id="exAjukanBtn">${IC.approve} Ajukan untuk Approval</button>`
        : approveMode ? `<span style="flex:1"></span>
            <button class="btn btn-ghost" id="exCloseBtn">Batal</button>
            <button class="btn btn-danger" id="exApvNo">Ditolak</button>
            <button class="btn btn-blue" id="exApvYes" style="background:#22C55E;border-color:#22C55E">Ya, Disetujui</button>`
        : `<button class="btn btn-danger" id="exDelBtn" ${(hasPerm('manage_expense')||hasPerm('delete_expense'))?'':'disabled'}>${IC.trash} Hapus</button>
           <span style="flex:1"></span>
           <button class="btn btn-ghost" id="exCloseBtn">Tutup</button>
           ${(r.status==='Draft'||r.status==='Ditolak')?`<button class="btn btn-blue" id="exEditBtn" ${(hasPerm('manage_expense')||hasPerm('edit_expense'))?'':'disabled'}>${IC.edit} Ubah</button>`:''}`}
      </div>
    </div>`);
  wireCoaLinks(box.el); wireExpenseLinks(box.el);
  box.el.querySelectorAll('.coa-link, .xref-link').forEach(a=>a.addEventListener('click', box.close));
  box.el.querySelector('#exCloseBtn').addEventListener('click', box.close);
  box.el.querySelector('#exDetPdf').addEventListener('click', ()=>exportCashExpenseDetailPdf(r));
  box.el.querySelector('#exEditBtn')?.addEventListener('click', ()=>{ box.close(); openCashExpenseForm(r); });
  const post = box.el.querySelector('#exPostBtn'); if(post) post.addEventListener('click', ()=>{ box.close(); postCashExpense(r); });
  box.el.querySelector('#exMkJrnlBtn')?.addEventListener('click', async e=>{
    const jdate = box.el.querySelector('#exJrDate').value;
    if(!jdate){ Swal.fire('Tanggal Jurnal wajib diisi.'); return; }
    if(!guardJournalAfterApproval(jdate, r.approved_date, 'jurnal pengeluaran tunai')) return;
    e.target.disabled = true;
    const prev = {status:r.status, journal_date:r.journal_date};
    r.journal_date = jdate; r.status = 'Draft Jurnal';
    try{ await apiExpenseSave(r); toast('Draft jurnal pengeluaran tunai dibuat — muncul di menu Jurnal Pengeluaran');
      box.close(); if($('#exBody')) drawCashExpenses(); location.hash = '#/jurnal-pengeluaran'; }
    catch(err){ Object.assign(r, prev); e.target.disabled=false; Swal.fire(err.message); }
  });
  box.el.querySelector('#exAjukanBtn')?.addEventListener('click', async e=>{
    const u = users.find(x=>x.id===+box.el.querySelector('#exApvUser').value);
    if(!u){ Swal.fire('Pilih user yang akan melakukan approval.'); return; }
    e.target.disabled = true;
    const prev = {status:r.status, approver_name:r.approver_name};
    r.status = 'Diajukan'; r.approver_name = (u.full_name||u.username); r.submit_date = isoToday();
    try{ await apiExpenseSave(r); toast(`Pengeluaran diajukan ke ${r.approver_name} — masuk ke menu Approval Pengeluaran`);
      box.close(); if($('#exBody')) drawCashExpenses(); location.hash = '#/approval-pengeluaran'; }
    catch(err){ Object.assign(r, prev); e.target.disabled=false; Swal.fire(err.message); }
  });
  box.el.querySelector('#exApvYes')?.addEventListener('click', async e=>{
    const tgl = box.el.querySelector('#exApvDate').value;
    if(!tgl){ Swal.fire('Tanggal Disetujui wajib diisi.'); return; }
    e.target.disabled = true;
    const prev = {status:r.status, approved_date:r.approved_date, approved_by:r.approved_by};
    r.status = 'Disetujui'; r.approved_date = tgl; r.approved_by = r.approver_name || CURRENT_USER;
    try{ await apiExpenseSave(r); toast('Pengeluaran tunai disetujui'); box.close();
      if($('#xaBody')) drawExpenseApproval(); if($('#exBody')) drawCashExpenses(); }
    catch(err){ Object.assign(r, prev); e.target.disabled=false; Swal.fire(err.message); }
  });
  box.el.querySelector('#exApvNo')?.addEventListener('click', async ()=>{
    const reason = prompt(`Alasan penolakan ${r.doc} (opsional):`, ''); if(reason===null) return;
    const prev = {status:r.status};
    r.status = 'Ditolak'; r.reject_reason = reason||null; r.approved_by = r.approver_name||CURRENT_USER;
    try{ await apiExpenseSave(r); toast('Pengeluaran tunai ditolak'); box.close();
      if($('#xaBody')) drawExpenseApproval(); if($('#exBody')) drawCashExpenses(); }
    catch(err){ Object.assign(r, prev); Swal.fire(err.message); }
  });
  box.el.querySelector('#exDelBtn')?.addEventListener('click', async ()=>{
    if(!confirm(`Hapus pengeluaran ${r.doc}?${r.status==='Sudah Dijurnal'?'\nRealisasi anggaran akan dikurangi kembali.':''}`)) return;
    try{
      await apiExpenseDelete(r.id);
      if(r.status==='Sudah Dijurnal') await adjustExpenseRealization(r.code, expenseFiscalYear(r.date), -(+r.amount));
      S.data.cash_expenses = S.data.cash_expenses.filter(x=>x.id!==r.id);
      box.close(); toast('Pengeluaran tunai dihapus'); drawCashExpenses();
    }catch(err){ Swal.fire(err.message); }
  });
}

function nextExpenseDoc(){
  const nums = (S.data.cash_expenses||[]).map(r=>{ const m=(r.doc||'').match(/^TUNAI-(\d+)$/); return m?+m[1]:0; });
  return `TUNAI-${String(Math.max(0,...nums)+1).padStart(3,'0')}`;
}

function openCashExpenseForm(item){
  const isNew = !item;
  if (isNew && !hasPerm('manage_expense') && !hasPerm('create_expense')) {
    Swal.fire('Anda tidak memiliki izin untuk menambah pengeluaran tunai.');
    return;
  }
  if (!isNew && !hasPerm('manage_expense') && !hasPerm('edit_expense')) {
    Swal.fire('Anda tidak memiliki izin untuk mengubah pengeluaran tunai.');
    return;
  }
  const v = item || {date:isoToday(), doc:nextExpenseDoc(), ref:'', department:'',
    code:'', category:'', fund:'', vendor:'', expense_account:'', bank:'', amount:0, desc:'', status:'Draft', items:[]};
  const acts = (S.data.activities||[]).filter(a=>a.type==='Pengeluaran');
  const expAccs = (S.data.accounts||[]).filter(a=>['Biaya','Beban'].includes(a.type) && a.classification==='Detail');
  const banks = (S.data.accounts||[]).filter(a=>a.type==='Aset' && a.classification==='Detail' && a.code.startsWith('111'));
  const vendors = (S.data.contacts||[]).filter(c=>c.type==='vendor');
  const depts = [...new Set((S.data.departments||[]).map(d=>d.name||d))];
  const nm = c => (coaByCode(c)||{}).name||'';
  let items = (v.items||[]).map(it=>({desc:it.desc||'', unit:+it.unit||1, price:+it.price||0}));
  if(!items.length) items = [{desc:(v.desc||''), unit:1, price:Math.round(+v.amount||0)}];
  const grand = () => items.reduce((s,it)=>s+(+it.unit||0)*(+it.price||0), 0);
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="${isNew?'Tambah':'Ubah'} pengeluaran tunai" style="max-width:1080px">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">Rp</div>
        <div><h2>${isNew?'Tambah Pengeluaran Tunai':'Ubah Pengeluaran Tunai'}</h2>
        <div class="mh-sub">Formulir Pengeluaran Kas &amp; Bank</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">

        <div class="fsect"><div class="fsect-title">Informasi Kegiatan</div>
          <div class="form-grid" style="grid-template-columns:repeat(3,1fr); gap:16px 18px">
            <div class="f-item"><label for="f_department">Bidang / Departemen <span class="req">*</span></label>
              <select id="f_department" name="department"><option value="">-- Pilih Bidang / Departemen --</option>
                ${depts.map(d=>`<option ${v.department===d?'selected':''}>${esc(d)}</option>`).join('')}</select></div>
            <div class="f-item"><label for="f_act">Nama Kegiatan <span class="req">*</span></label>
              <input id="f_act" name="act" value="${esc(v.code ? v.code+' - '+((actByCode(v.code)||{}).name||'') : '')}" list="actByDeptList" placeholder="Cari kode atau nama kegiatan…" autocomplete="off">
              <datalist id="actByDeptList"></datalist>
              <div class="f-hint" id="actByDeptHint"></div></div>
            <div class="f-item"><label for="f_code">Kode Kegiatan</label>
              <input id="f_code" value="${esc(v.code||'')}" placeholder="Otomatis dari kegiatan" readonly style="background:#F3F5F9"></div>
            <div class="f-item"><label for="f_fund">Sumber Dana <span class="req">*</span></label>
              <select id="f_fund" name="fund"><option value="">-- Pilih Sumber Dana --</option>
                ${FUND_TYPES.map(ft=>`<option ${v.fund===ft?'selected':''}>${esc(ft)}</option>`).join('')}</select>
              <div class="f-hint">Dana Tanpa Pembatasan / Dana Dengan Pembatasan (ISAK 35).</div></div>
            <div class="f-item"><label for="f_date">Tanggal Bukti <span class="req">*</span></label>
              <input type="date" id="f_date" name="date" value="${esc(v.date)}"></div>
            <div class="f-item"><label for="f_doc">No. Bukti <span class="req">*</span></label>
              <input id="f_doc" name="doc" value="${esc(v.doc||'')}"></div>
            <div class="f-item"><label for="f_ref">No. Referensi</label>
              <input id="f_ref" name="ref" value="${esc(v.ref||'')}" placeholder="Nomor referensi"></div>
            <div class="f-item"><label for="f_vendor">Vendor / Penerima</label>
              <input id="f_vendor" name="vendor" value="${esc(v.vendor||'')}" list="exVendList" placeholder="Pilih vendor (opsional)" autocomplete="off">
              <datalist id="exVendList">${vendors.map(c=>`<option value="${esc(c.name)}"></option>`).join('')}</datalist></div>
            <div class="f-item" style="grid-column:1/-1"><label for="f_desc">Keterangan <span class="req">*</span></label>
              <textarea id="f_desc" name="desc" rows="2" placeholder="Keterangan pengeluaran">${esc(v.desc||'')}</textarea></div>
          </div>
        </div>

        <div class="fsect">
          <div class="fsect-head"><div class="fsect-title" style="margin:0">Rincian Pengeluaran</div>
            <button class="btn btn-blue btn-sm" id="exAddItem">+ Tambah Baris</button></div>
          <div class="table-wrap"><table class="data adv-items"><thead><tr>
            <th style="width:48px">NO</th><th>KETERANGAN</th><th style="width:90px;text-align:center">UNIT</th>
            <th style="width:170px;text-align:right">HARGA SATUAN (RP)</th><th style="width:170px;text-align:right">NILAI (RP)</th><th style="width:52px;text-align:center"></th>
          </tr></thead><tbody id="exItemsBody"></tbody>
          <tfoot><tr class="bud-total"><td colspan="4" style="text-align:right;font-weight:800">Total Pengeluaran</td>
            <td style="text-align:right;font-weight:800" id="exItemsTotal">Rp 0</td><td></td></tr></tfoot>
          </table></div>
        </div>

        <div class="fsect"><div class="fsect-title">Ringkasan Anggaran Kegiatan</div>
          <div class="form-grid" style="grid-template-columns:repeat(4,1fr); gap:16px 18px">
            <div class="f-item"><label>Anggaran Yang Tersedia</label><input id="exSumTersedia" value="Rp 0" readonly style="background:#F3F5F9"></div>
            <div class="f-item"><label>Anggaran Yang Sudah Digunakan</label><input id="exSumDigunakan" value="Rp 0" readonly style="background:#F3F5F9"></div>
            <div class="f-item"><label>Nilai Diajukan</label><input id="exSumDiajukan" value="Rp 0" readonly style="background:#F3F5F9"></div>
            <div class="f-item"><label>Sisa Anggaran</label><input id="exSumSisa" value="Rp 0" readonly style="background:#F3F5F9"></div>
            <div class="f-item" style="grid-column:1/-1"><label>Terbilang</label>
              <input id="exSumTerbilang" name="terbilang" value="" placeholder="Otomatis dari Total Pengeluaran" readonly style="background:#F3F5F9;font-style:italic"></div>
          </div>
        </div>

        <div class="fsect"><div class="fsect-title">Informasi Pembayaran</div>
          <div class="form-grid" style="grid-template-columns:repeat(2,1fr); gap:16px 18px">
            <div class="f-item"><label for="f_expacc">Akun Pengeluaran (Debit) <span class="req">*</span></label>
              <input id="f_expacc" name="expense_account" value="${esc(v.expense_account ? v.expense_account+' - '+nm(v.expense_account) : '')}" list="exAccList" placeholder="Cari kode atau nama akun…" autocomplete="off">
              <datalist id="exAccList">${expAccs.map(a=>`<option value="${esc(a.code)} - ${esc(a.name)}"></option>`).join('')}</datalist>
              <div class="f-hint">Akun beban/biaya (5xxxx) — sisi debit jurnal.</div></div>
            <div class="f-item"><label for="f_bank">Akun Kas / Bank (Kredit) <span class="req">*</span></label>
              <input id="f_bank" name="bank" value="${esc(v.bank ? v.bank+' - '+nm(v.bank) : '')}" list="exBankList" placeholder="Cari kode atau nama akun…" autocomplete="off">
              <datalist id="exBankList">${banks.map(a=>`<option value="${esc(a.code)} - ${esc(a.name)}"></option>`).join('')}</datalist></div>
            <div class="f-item"><label for="f_amount">Nominal (Rp) <span class="req">*</span></label>
              <input id="f_amount" name="amount" type="text" inputmode="numeric" value="${fmtN(Math.round(+v.amount||0))}" style="text-align:right;font-weight:700">
              <div class="f-hint">Terisi otomatis dari Total Pengeluaran, dapat disesuaikan.</div></div>
          </div>
        </div>

      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" id="exCancelBtn">✕ Batal</button>
        <span style="flex:1"></span>
        <button class="btn btn-blue" id="exSaveBtn">${isNew?'Simpan':'Simpan Perubahan'}</button>
      </div>
    </div>`);
  const f = n => box.el.querySelector(`[name="${n}"]`);
  const numVal = el => +String(el.value||'').replace(/[^0-9]/g,'') || 0;
  const curCode = () => (box.el.querySelector('#f_code').value||'').trim() || null;
  let amountTouched = false;

  function updateSummary(){
    const s = advBudgetSummary({ code: curCode(), amount: numVal(f('amount')), items:[], date: f('date').value });
    box.el.querySelector('#exSumTersedia').value = fmtRp(s.tersedia);
    box.el.querySelector('#exSumDigunakan').value = fmtRp(s.digunakan);
    box.el.querySelector('#exSumDiajukan').value = fmtRp(s.diajukan);
    const sisa = box.el.querySelector('#exSumSisa');
    sisa.value = fmtRp(s.sisa); sisa.style.color = s.sisa>=0 ? '#0E8A60' : '#C23333';
    box.el.querySelector('#exSumTerbilang').value = terbilang(numVal(f('amount')));
  }
  function syncAmountFromItems(){
    if(!amountTouched){ f('amount').value = fmtN(grand()); }
    updateSummary();
  }
  function drawItems(){
    box.el.querySelector('#exItemsBody').innerHTML = items.map((it,i)=>`
      <tr>
        <td style="text-align:center">${i+1}</td>
        <td><input class="excell" data-i="${i}" data-k="desc" value="${esc(it.desc)}" placeholder="Keterangan pengeluaran…" style="width:100%"></td>
        <td><input class="excell" data-i="${i}" data-k="unit" type="text" inputmode="numeric" value="${it.unit}" style="width:70px;text-align:center"></td>
        <td><input class="excell" data-i="${i}" data-k="price" type="text" inputmode="numeric" value="${fmtN(it.price)}" style="width:150px;text-align:right"></td>
        <td style="text-align:right;font-weight:600">${fmtRp((+it.unit||0)*(+it.price||0))}</td>
        <td style="text-align:center">${items.length>1?`<button class="icon-btn danger ex-item-del" data-i="${i}" title="Hapus baris">${IC.trash}</button>`:''}</td>
      </tr>`).join('');
    box.el.querySelector('#exItemsTotal').textContent = fmtRp(grand());
    box.el.querySelectorAll('.excell').forEach(inp=>inp.addEventListener('input', ()=>{
      const i=+inp.dataset.i, k=inp.dataset.k;
      items[i][k] = k==='desc' ? inp.value : (+String(inp.value).replace(/[^0-9]/g,'')||0);
      if(k!=='desc'){
        box.el.querySelector('#exItemsTotal').textContent = fmtRp(grand());
        inp.closest('tr').children[4].textContent = fmtRp((+items[i].unit||0)*(+items[i].price||0));
        syncAmountFromItems();
      }
    }));
    box.el.querySelectorAll('.ex-item-del').forEach(b=>b.addEventListener('click', ()=>{
      items.splice(+b.dataset.i,1); if(!items.length) items=[{desc:'',unit:1,price:0}]; drawItems(); syncAmountFromItems(); }));
  }
  drawItems(); updateSummary();
  box.el.querySelector('#exAddItem').addEventListener('click', ()=>{ items.push({desc:'',unit:1,price:0}); drawItems(); });
  f('amount').addEventListener('input', ()=>{ amountTouched = true; updateSummary(); });
  f('date').addEventListener('change', updateSummary);
  const deptOfAct = wireActByDept(box, acts, depts, updateSummary);

  box.el.querySelector('#exCancelBtn').addEventListener('click', box.close);
  box.el.querySelector('#exSaveBtn').addEventListener('click', async e=>{
    const date=f('date').value, doc=f('doc').value.trim();
    const code=curCode();
    const expacc=(f('expense_account').value.trim().match(/^(\d{5})/)||[])[1];
    const bank=(f('bank').value.trim().match(/^(\d{5})/)||[])[1];
    const amount=numVal(f('amount')), desc=f('desc').value.trim(), dept=f('department').value.trim();
    if(!date||!doc){ Swal.fire('Tanggal Bukti dan No Bukti wajib diisi.'); return; }
    if(!dept){ Swal.fire('Bidang / Departemen wajib dipilih.'); return; }
    if(!code||!actByCode(code)){ Swal.fire('Nama Kegiatan tidak dikenali — pilih dari saran.'); return; }
    if(deptOfAct(actByCode(code))!==dept){ Swal.fire('Nama Kegiatan tidak sesuai dengan Bidang / Departemen yang dipilih.'); return; }
    if(!f('fund').value){ Swal.fire('Sumber Dana wajib dipilih.'); return; }
    if(!expacc||!coaByCode(expacc)){ Swal.fire('Akun Pengeluaran (Debit) tidak dikenali — pilih dari saran.'); return; }
    if(!bank||!coaByCode(bank)){ Swal.fire('Akun Kas / Bank (Kredit) tidak dikenali — pilih dari saran.'); return; }
    if(amount<=0){ Swal.fire('Nominal harus lebih dari 0.'); return; }
    if(!desc){ Swal.fire('Keterangan wajib diisi.'); return; }
    const act = actByCode(code);
    const cleanItems = items.filter(it=>it.desc && (+it.unit||0)*(+it.price||0)>0)
      .map(it=>({desc:it.desc, unit:+it.unit||1, price:+it.price||0}));
    const rec = { date, doc, ref:f('ref').value.trim()||null, department:dept, code,
      category:act?act.name:null, fund:f('fund').value, vendor:f('vendor').value.trim()||null,
      expense_account:expacc, bank, amount, desc, items:cleanItems,
      status:isNew?'Draft':item.status, approved_by:isNew?null:item.approved_by };
    e.target.disabled=true;
    try{
      if(isNew){
        const r = await apiExpenseAdd(rec);
        rec.id = r.id || (Math.max(0, ...(S.data.cash_expenses||[]).map(x=>x.id||0)) + 1);
        (S.data.cash_expenses ||= []).push(rec);
      } else { rec.id=item.id; await apiExpenseSave(rec); Object.assign(item, rec); }
      toast(isNew?'Pengeluaran tunai tersimpan (Draft)':'Perubahan tersimpan');
      box.close(); drawCashExpenses();
    }catch(err){ e.target.disabled=false; Swal.fire(err.message); }
  });
}

/* ---------- Export Pengeluaran Tunai ---------- */
function cashExpenseFilterText(){
  const st = S.exp;
  return [st.year&&`Tahun: ${st.year}`, st.month&&`Bulan: ${MONTH_ID[+st.month-1]}`,
    st.q.trim()&&`Kata kunci: "${st.q.trim()}"`].filter(Boolean).join('  ·  ');
}

function exportCashExpensesExcel(){
  if(!libsReady('xlsx')) return;
  const rows = cashExpenseRows();
  const data = rows.map((r,i)=>({
    'No':i+1, 'Tanggal':r.date, 'No. Bukti':r.doc,
    'Nama Kegiatan':`${r.code} - ${(actByCode(r.code)||{}).name||''}`, 'Kategori':r.category||'-',
    'Vendor':r.vendor||'-', 'Akun Pengeluaran (Debit)':coaFull(r.expense_account),
    'No. Rekening Bank (Kredit)':coaFull(r.bank), 'Nominal':Math.round(+r.amount||0),
    'Nomor Referensi':r.ref||'-', 'Keterangan':r.desc||'-', 'Status':r.status
  }));
  const tot = rows.reduce((s,r)=>s+(+r.amount||0),0);
  data.push({'No':'TOTAL','Nominal':Math.round(tot)});
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), 'Pengeluaran Tunai');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Info':'Filter Aktif','Nilai':cashExpenseFilterText()||'Tidak ada'},
    {'Info':'Jumlah Entry','Nilai':rows.length},
    {'Info':'Total Nominal','Nilai':Math.round(tot)},
    {'Info':'Sudah Dijurnal','Nilai':rows.filter(r=>r.status==='Sudah Dijurnal').length},
    {'Info':'Diajukan Jurnal','Nilai':rows.filter(r=>r.status==='Diajukan Jurnal').length},
    {'Info':'Draft','Nilai':rows.filter(r=>r.status==='Draft').length},
    {'Info':'Tanggal Export','Nilai':TODAY.toLocaleDateString('id-ID')}
  ]), 'Info Export');
  XLSX.writeFile(wb, `ecclivion-pengeluaran-tunai-${today8()}.xlsx`);
  toast(`Excel pengeluaran tunai (${rows.length} entri) berhasil diunduh`);
}

function exportCashExpensesPdf(){
  if(!libsReady('pdf')) return;
  const rows = cashExpenseRows(), filt = cashExpenseFilterText();
  const tot = rows.reduce((s,r)=>s+(+r.amount||0),0);
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Pengeluaran Tunai',
    `${rows.length} entri · Total ${fmtRp(tot)} · ${TODAY.toLocaleDateString('id-ID')}`);
  if(filt){ doc.setFont('helvetica','italic'); doc.setFontSize(8.5); doc.setTextColor(122,82,0);
    doc.text(`Filter aktif — ${filt}`, 28, y); y += 14; }
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['Tanggal','No. Bukti','Nama Kegiatan','Kategori','Akun Debit','No. Rekening Bank','Nominal','Keterangan','Status']],
    body: rows.map(r=>[fmtD(r.date), r.doc, `${r.code}`, r.category||'—',
      coaFull(r.expense_account), coaFull(r.bank), fmtRp(r.amount), r.desc||'—', r.status]),
    columnStyles:{0:{cellWidth:52}, 1:{cellWidth:56, fontStyle:'bold'}, 2:{cellWidth:64},
      4:{cellWidth:100}, 5:{cellWidth:104}, 6:{halign:'right', cellWidth:66}, 8:{cellWidth:70}},
    foot: [['','','','','','TOTAL', fmtRp(tot), '','']],
    footStyles:{fillColor:[222,232,244], textColor:NAVY, fontStyle:'bold', fontSize:8, halign:'right'},
    didParseCell: d => {
      if(d.section==='body' && d.column.index===8){
        const s = rows[d.row.index].status;
        d.cell.styles.textColor = s==='Sudah Dijurnal' ? [109,40,217] : s==='Diajukan Jurnal' ? [14,116,144] : s==='Ditolak' ? [200,52,52] : [104,117,138];
        d.cell.styles.fontStyle = 'bold';
      }
    }
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-pengeluaran-tunai-${today8()}.pdf`);
  toast(`PDF pengeluaran tunai (${rows.length} entri) berhasil diunduh`);
}

function exportCashExpenseDetailPdf(r){
  const cap = captureModal(openCashExpenseDetail, r);
  exportModalPdf(cap, 'pengeluaran-tunai');
}
