/* ============================================================
   JURNAL PENGELUARAN (derived ledger, semua modul pengeluaran)
   ============================================================ */
/* Menggabungkan jurnal dari Pengeluaran Tunai (EXP-*), Pengeluaran Uang Muka
   (ADV-REQ-*) dan Pertanggungjawaban Uang Muka (ADV-STL-*). Read-only. */
function expenseJournalEntries(){
  const out = [];
  // Pengeluaran Tunai — No Jurnal mengikuti pengajuan di journal_approvals (EXP-*) bila cocok nominal+deskripsi
  (S.data.cash_expenses||[]).forEach(r=>{
    if(!['Draft Jurnal','Diajukan Jurnal','Sudah Dijurnal'].includes(r.status)) return;   // muncul setelah "Buat Draft Jurnal"
    const ja = (S.data.journal_approvals||[]).find(a=>a.exp_id===r.id);
    const posted = r.status==='Sudah Dijurnal';
    out.push({
      no: r.doc, modul:'Pengeluaran Tunai', date:(r.journal_date||r.approved_date||r.date), amount:+r.amount,
      posting: posted ? 'Posted' : 'Draft', expStatus:r.status,
      approvalStatus: posted ? 'Approved' : (r.status==='Diajukan Jurnal' ? 'Pending' : 'Draft'),
      keterangan: r.desc || '', kind:'expense', srcId:r.id,
      approverName: r.journal_approver_name||r.approved_by||null, approvedDate: r.journal_approved_date||null,
      dept:r.department||null, keg:r.code||null, program:(actByCode(r.code)||{}).name||null,
      debit:{code:r.expense_account, name:(coaByCode(r.expense_account)||{}).name||''},
      credit:{code:r.bank, name:(coaByCode(r.bank)||{}).name||''},
      chain: ja ? approvalChainOf(ja) : [{step:1, name: r.journal_approver_name || r.approved_by || 'Sinode GKI', status: posted?'approved':'pending', at:r.journal_approved_date||null}]
    });
  });
  // Pengeluaran Uang Muka — muncul di jurnal hanya setelah "Buat Draft Jurnal"
  (S.data.cash_advances||[]).forEach(a=>{
    if(!['Draft Jurnal','Diajukan untuk Jurnal','Sudah Dijurnal'].includes(a.status)) return;
    const posted = a.status==='Sudah Dijurnal';
    out.push({
      no:a.form, modul:'Pengeluaran Uang Muka', date:(a.journal_date||a.approved_date||a.date), amount:+a.amount,
      posting: posted?'Posted':'Draft', advStatus:a.status,
      approvalStatus: posted?'Approved':(a.status==='Diajukan untuk Jurnal'?'Pending':'Draft'),
      keterangan: `Pengajuan uang muka ${a.program||''} — ${a.pic||''}`.trim(), kind:'advance', srcId:a.id,
      approverName: a.journal_approver_name||a.approved_by||null, approvedDate: a.journal_approved_date||null,
      dept:a.department||null, keg:a.code||null, program:a.program||null,
      debit:{code:a.adv_account||'11501', name:(coaByCode(a.adv_account||'11501')||{}).name||'Uang Muka'},
      credit:{code:a.bank, name:(coaByCode(a.bank)||{}).name||''},
      chain:[{step:1, name:a.journal_approver_name||a.approved_by||'Sinode GKI', status:posted?'approved':'pending', at:a.journal_approved_date||null}]
    });
  });
  // Pembayaran Invoice — Dr Utang / Cr Kas-Bank
  (S.data.ap_invoices||[]).forEach(r=>{
    if(!['Draft Jurnal','Diajukan Jurnal','Sudah Dijurnal'].includes(r.payj_stage)) return;
    const posted = r.payj_stage==='Sudah Dijurnal';
    const lines = (r.payj_lines && r.payj_lines.length) ? r.payj_lines : apPayJournalLines(r);
    const tot = lines.filter(l=>l.side==='D').reduce((a,l)=>a+(+l.amount||0),0);
    const firstD = lines.find(l=>l.side==='D')||{}, cr = lines.find(l=>l.side==='K')||{};
    out.push({
      no:'PAY-'+(r.form||r.number), modul:'Pembayaran Invoice',
      date:(r.payj_date||r.paid_date||r.date), amount:tot,
      posting: posted?'Posted':'Draft', payjStatus:r.payj_stage,
      approvalStatus: posted?'Approved':(r.payj_stage==='Diajukan Jurnal'?'Pending':'Draft'),
      keterangan:`Pembayaran invoice ${r.number} — ${r.vendor||''}`.trim(), kind:'invoice-payment', srcId:r.id,
      invoiceNo:r.number,
      approverName: r.payj_approver_name||null, approvedDate: r.payj_approved_date||null,
      dept:r.department||null, keg:r.budget_acc||null, program:budgetActName(r.budget_acc)||null,
      debit:{code:firstD.code, name:(coaByCode(firstD.code)||{}).name||''},
      credit:{code:cr.code, name:(coaByCode(cr.code)||{}).name||''},
      lines: lines.map(l=>({code:l.code, side:l.side, amount:+l.amount||0})),
      chain:[{step:1, name:r.payj_approver_name||'Sinode GKI', status:posted?'approved':'pending', at:r.payj_approved_date||null}]
    });
  });
  // Pertanggungjawaban Uang Muka — Dr rincian biaya / Cr Uang Muka
  (S.data.advance_settlements||[]).forEach(s=>{
    if(!['Draft Jurnal','Diajukan Jurnal','Sudah Dijurnal'].includes(s.status)) return;
    const posted = s.status==='Sudah Dijurnal';
    const lines = settlementJournalLines(s);
    const totD = lines.filter(l=>l.side==='D').reduce((a,l)=>a+l.amount,0);
    const firstD = lines.find(l=>l.side==='D')||{}, cr = lines.find(l=>l.side==='K')||{};
    out.push({
      no:s.form, modul:'Pertanggungjawaban Uang Muka', date:(s.journal_date||s.approved_date||s.date), amount:totD,
      posting: posted?'Posted':'Draft', settleStatus:s.status,
      approvalStatus: posted?'Approved':(s.status==='Diajukan Jurnal'?'Pending':'Draft'),
      keterangan:`Pertanggungjawaban uang muka ${s.program||''} — ${s.advance_form||''}`.trim(), kind:'settlement', srcId:s.id,
      approverName: s.journal_approver_name||s.approver_name||null, approvedDate: s.journal_approved_date||null,
      dept:s.department||null, keg:s.code||null, program:s.program||null,
      debit:{code:firstD.code, name:(coaByCode(firstD.code)||{}).name||''},
      credit:{code:cr.code, name:(coaByCode(cr.code)||{}).name||'Uang Muka'},
      lines: lines.map(l=>({code:l.code, side:l.side, amount:l.amount})),
      chain:[{step:1, name:s.journal_approver_name||s.approver_name||'Sinode GKI', status:posted?'approved':'pending', at:s.journal_approved_date||null}]
    });
  });
  return out.sort((a,b)=>{
    const rank = p => p==='Draft'?0:1;
    return rank(a.posting)-rank(b.posting) || (b.date||'').localeCompare(a.date||'') || a.no.localeCompare(b.no);
  });
}
function approvalChainOf(ja){
  const done = (ja.got||0);
  const need = (ja.needed||1);
  const arr = [];
  for(let i=1;i<=need;i++){
    arr.push({step:i, name: ja.approver || 'Sinode GKI',
      status: ja.status==='Sudah Dijurnal' ? 'approved' : ja.status==='Ditolak' ? 'rejected' : (i<=done?'approved':'pending')});
  }
  return arr;
}

function renderExpenseJournal(){
  S.xj = S.xj || {q:'', year:'', month:'', from:'', to:'', per:10, page:1};
  const st = S.xj;
  const all = expenseJournalEntries();
  const posted = all.filter(e=>e.posting==='Posted');
  const totDebit = all.reduce((s,e)=>s+e.amount,0);
  $('#content').innerHTML = `
    ${periodFilterCard('xj', st)}
    <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr); margin-bottom:16px">
      <div class="jr-kpi"><span>Total Jurnal</span><b style="color:var(--blue-600)">${fmtN(all.length)}</b></div>
      <div class="jr-kpi"><span>Total Posted</span><b style="color:#0E8A60">${fmtN(posted.length)}</b></div>
      <div class="jr-kpi"><span>Total Debit</span><b style="color:#C56A00">${fmtRp(totDebit)}</b></div>
      <div class="jr-kpi"><span>Total Kredit</span><b style="color:#5D3FC0">${fmtRp(totDebit)}</b></div>
    </div>
    <div class="card table-card">
      <div style="padding:18px 18px 0; display:flex; align-items:center; gap:12px">
        <h3 style="text-transform:uppercase; font-size:12px; letter-spacing:.06em; color:var(--muted); margin:0">Daftar Jurnal Semua Modul Pengeluaran</h3>
        <span class="bar-spacer"></span>
        <button class="btn btn-ghost btn-sm" id="xjPdf" title="Unduh jurnal pengeluaran sebagai PDF (sesuai pencarian aktif)">${IC.download} PDF</button>
        <button class="btn btn-ghost btn-sm" id="xjXls" title="Unduh jurnal pengeluaran sebagai Excel (sesuai pencarian aktif)">${IC.download} Excel</button>
      </div>
      <div class="table-tools" style="padding:12px 18px; display:flex; align-items:center; gap:12px; flex-wrap:wrap">
        <label style="font-size:12px; color:var(--muted)">Tampilkan
          <select class="mini" id="xjPer">${[10,25,50,100].map(n=>`<option ${st.per===n?'selected':''}>${n}</option>`).join('')}</select> entri
        </label>
        <span class="bar-spacer"></span>
        ${fResetBtn('xjReset', ['q'].filter(k=>String(st[k]||'').trim()).length)}

        <div class="search-wrap" style="max-width:240px">${IC.search}
          <input class="search-input" id="xjQ" type="search" placeholder="kata kunci pencarian" value="${esc(st.q)}" aria-label="Cari jurnal pengeluaran">
        </div>
      </div>
      <div class="table-wrap">
        <table class="data bud-table">
          <thead><tr>
            <th>No Jurnal</th><th>Modul</th><th style="white-space:nowrap">Tanggal</th>
            <th style="text-align:right">Nominal</th><th style="text-align:center">Status Posting</th>
            <th style="width:100px; text-align:center">Aksi</th>
          </tr></thead>
          <tbody id="xjBody"></tbody>
          <tfoot id="xjFoot"></tfoot>
        </table>
      </div>
      <div class="table-foot" style="display:flex; align-items:center; gap:10px; flex-wrap:wrap">
        <span id="xjInfo"></span><span class="bar-spacer"></span>
        <button class="btn btn-ghost btn-sm" id="xjPrev">Sebelumnya</button>
        <div class="page-btns" id="xjPages"></div>
        <button class="btn btn-ghost btn-sm" id="xjNext">Selanjutnya</button>
      </div>
    </div>`;
  $('#xjReset')?.addEventListener('click', ()=>{
    Object.assign(st, { q:'', page:1 }); renderExpenseJournal(); });
  $('#xjQ').addEventListener('input', e=>{ st.q=e.target.value; st.page=1; drawExpenseJournal(); });
  wirePeriodFilter('xj', st, drawExpenseJournal);
  $('#xjPer').addEventListener('change', e=>{ st.per=+e.target.value; st.page=1; drawExpenseJournal(); });
  $('#xjPrev').addEventListener('click', ()=>{ if(st.page>1){ st.page--; drawExpenseJournal(); } });
  $('#xjNext').addEventListener('click', ()=>{ st.page++; drawExpenseJournal(); });
  $('#xjPdf').addEventListener('click', exportExpenseJournalPdf);
  $('#xjXls').addEventListener('click', exportExpenseJournalExcel);
  drawExpenseJournal();
}

function expenseJournalRows(){
  const q = S.xj.q.trim().toLowerCase();
  return expenseJournalEntries().filter(e=>{
    if(!periodMatch(S.xj, e.date)) return false;
    if(!q) return true;
    return [e.no, e.modul, e.keterangan, e.posting, e.approvalStatus].some(v=>(v||'').toLowerCase().includes(q));
  });
}

const postingChip = p => p==='Posted'
  ? `<span class="chip up">Sudah Dijurnal</span>` : `<span class="chip flat">Draft</span>`;

function drawExpenseJournal(){
  const st = S.xj, rows = expenseJournalRows();
  const totalPages = Math.max(1, Math.ceil(rows.length/st.per));
  st.page = Math.min(st.page, totalPages);
  const slice = rows.slice((st.page-1)*st.per, st.page*st.per);
  $('#xjBody').innerHTML = slice.length ? slice.map((e,idx)=>`
    <tr>
      <td style="white-space:nowrap; font-weight:700">${esc(e.no)}</td>
      <td class="muted">${esc(e.modul)}</td>
      <td style="white-space:nowrap">${fmtD(e.date)}</td>
      <td style="text-align:right; white-space:nowrap; font-weight:700">${fmtRp(e.amount)}</td>
      <td style="text-align:center">${e.posting==='Posted' ? postingChip('Posted') : (e.approvalStatus==='Pending' ? xpStatusChip('Pending') : postingChip('Draft'))}</td>
      <td class="row-act" style="text-align:center">
        <button class="icon-btn xj-view" data-i="${(st.page-1)*st.per+idx}" title="Detail Jurnal" aria-label="Detail" style="color:var(--blue-600)">${IC.eye}</button>
        ${e.posting==='Posted'
          ? `${(hasPerm('manage_journal')||hasPerm('manage_expense'))?`<button class="icon-btn xj-koreksi" data-i="${(st.page-1)*st.per+idx}" style="color:#5B21B6"
               title="Jurnal sudah diposting dan tidak dapat dihapus — terbitkan Jurnal Koreksi">${IC.reset}</button>`:''}
             ${chipKoreksi(e.no)}`
          : ''}
        ${(e.kind==='invoice-payment' && e.payjStatus==='Draft Jurnal') ? `
          <button class="btn btn-sm xj-pay-ajukan" data-i="${(st.page-1)*st.per+idx}" style="background:#F0A202;color:#fff;padding:5px 10px" ${(hasPerm('manage_journal')||hasPerm('manage_expense'))?'':'disabled'}>Ajukan Approval</button>
          <button class="icon-btn xj-pay-edit" data-i="${(st.page-1)*st.per+idx}" title="Ubah" aria-label="Ubah" style="color:#C56A00;border-color:#F0C98A;background:#FFF6E6" ${(hasPerm('manage_journal')||hasPerm('manage_expense'))?'':'disabled'}>${IC.edit}</button>` : ''}
        ${((e.kind==='advance' && e.advStatus==='Draft Jurnal') || (e.kind==='settlement' && e.settleStatus==='Draft Jurnal') || (e.kind==='expense' && e.expStatus==='Draft Jurnal')) ? `<button class="btn btn-sm xj-ajukan" data-i="${(st.page-1)*st.per+idx}" style="background:#F0A202;color:#fff;padding:5px 10px" ${(hasPerm('manage_journal')||hasPerm('manage_expense'))?'':'disabled'}>Ajukan untuk Approval</button>` : ''}
      </td>
    </tr>`).join('') : `<tr><td colspan="6" style="text-align:center;padding:34px;color:var(--muted)">Belum ada jurnal pengeluaran.</td></tr>`;
  const tot = rows.reduce((s,e)=>s+e.amount,0);
  $('#xjFoot').innerHTML = rows.length ? `
    <tr class="bud-total">
      <td></td><td></td><td style="text-align:right; font-weight:800">TOTAL</td>
      <td style="text-align:right; font-weight:800; color:#C56A00">${fmtRp(tot)}</td><td></td><td></td>
    </tr>` : '';
  $('#xjInfo').textContent = rows.length
    ? `Menampilkan ${(st.page-1)*st.per+1} sampai ${Math.min(st.page*st.per, rows.length)} dari ${rows.length} entri`
    : 'Menampilkan 0 sampai 0 dari 0 entri';
  const nums = [];
  for(let n=1; n<=totalPages; n++){
    if(n===1 || n===totalPages || Math.abs(n-st.page)<=2) nums.push(n);
    else if(nums[nums.length-1]!=='…') nums.push('…');
  }
  $('#xjPages').innerHTML = nums.map(n=>n==='…'
    ? `<span class="page-ellipsis">…</span>`
    : `<button class="page-num ${n===st.page?'on':''}" data-p="${n}">${n}</button>`).join('');
  $$('#xjPages .page-num').forEach(b=>b.addEventListener('click', ()=>{ st.page=+b.dataset.p; drawExpenseJournal(); }));
  $('#xjPrev').disabled = st.page<=1;
  $('#xjNext').disabled = st.page>=totalPages;
  const rowsAll = expenseJournalRows();
  $$('.xj-view').forEach(b=>b.addEventListener('click', ()=>openExpenseJournalDetail(rowsAll[+b.dataset.i])));
  $$('.xj-koreksi').forEach(b=>b.addEventListener('click', ()=>{
    const e = rowsAll[+b.dataset.i];
    if(!e) return;
    const lines = (e.lines && e.lines.length)
      ? e.lines.map(l=>({ account:l.code||l.account,
          debit: l.side ? (l.side==='D' ? (+l.amount||0) : 0) : (+l.debit||0),
          credit: l.side ? (l.side==='K' ? (+l.amount||0) : 0) : (+l.credit||0) }))
      : [{ account:(e.debit&&e.debit.code)||e.debit, debit:+e.amount||0, credit:0 },
         { account:(e.credit&&e.credit.code)||e.credit, debit:0, credit:+e.amount||0 }];
    mulaiKoreksi({ no:e.no, date:e.date, desc:e.keterangan||e.desc, modul:'Jurnal Pengeluaran', lines });
  }));
  $$('.xj-ajukan').forEach(b=>b.addEventListener('click', ()=>openExpenseJournalSubmit(rowsAll[+b.dataset.i])));
  $$('.xj-pay-ajukan').forEach(b=>b.addEventListener('click', ()=>{
    const e=rowsAll[+b.dataset.i]; const inv=(S.data.ap_invoices||[]).find(x=>x.id===e.srcId);
    if(inv) openApPayJournalModal(inv,'submit');
  }));
  $$('.xj-pay-edit').forEach(b=>b.addEventListener('click', ()=>{
    const e=rowsAll[+b.dataset.i]; const inv=(S.data.ap_invoices||[]).find(x=>x.id===e.srcId);
    if(inv) openApPayJournalModal(inv,'draft');
  }));
}

const apprStateChip = s => s==='approved'
  ? `<span class="chip up">Disetujui</span>` : s==='rejected' ? `<span class="chip down">Ditolak</span>`
  : `<span class="chip" style="background:#FFE9C7;color:#B07800">Menunggu</span>`;

function chainHtml(chain){
  return `<div class="appr-chain">${(chain||[]).map(c=>`
    <div class="appr-row">
      <div><div class="appr-name">Step ${c.step} - ${esc(c.name)}</div>${c.role?`<div class="appr-role">${esc(c.role)}</div>`:''}</div>
      ${apprStateChip(c.status)}
    </div>`).join('')}</div>`;
}

function openApprovalStatus(e){
  if(!e) return;
  const box = modal(`
    <div class="modal sm" role="dialog" aria-modal="true" aria-label="Status approval jurnal">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">👁</div>
        <div><h2>Status Approval Jurnal</h2></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">${chainHtml(e.chain)}</div>
      <div class="modal-foot"><span style="flex:1"></span><button class="btn btn-ghost" id="asClose">Tutup</button></div>
    </div>`);
  box.el.querySelector('#asClose').addEventListener('click', box.close);
}

/* Ajukan draft jurnal pengeluaran untuk approval (uang muka / pertanggungjawaban) */
function openExpenseJournalSubmit(e){
  if(!e) return;
  if(!hasPerm('manage_journal') && !hasPerm('manage_expense')){
    Swal.fire('Anda tidak memiliki izin untuk mengajukan approval jurnal pengeluaran.');
    return;
  }
  const users = (S.data.app_users||[]);
  if(!users.length){ Swal.fire('Belum ada pengguna di User Management untuk dipilih sebagai approver.'); return; }
  const lines = (e.lines && e.lines.length) ? e.lines
    : [{code:e.debit.code, side:'D', amount:e.amount}, {code:e.credit.code, side:'K', amount:e.amount}];
  const totD = lines.filter(l=>l.side==='D').reduce((a,l)=>a+l.amount,0);
  const totK = lines.filter(l=>l.side==='K').reduce((a,l)=>a+l.amount,0);
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Ajukan jurnal untuk approval" style="max-width:880px">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">📄</div>
        <div><h2>Detail Jurnal Pengeluaran</h2><div class="mh-sub">Pengajuan approval draft jurnal</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="detail-grid">
          ${dItem('No Jurnal', `<b>${esc(e.no)}</b>`)}
          ${dItem('Modul', esc(e.modul))}
          ${dItem('Tanggal', fmtD(e.date))}
          ${dItem('Status Posting', postingChip('Draft'))}
          ${dItem('Status Approval', xpStatusChip('Pending'))}
          ${dItem('Total', `<b>${fmtRp(e.amount)}</b>`)}
          ${dItem('Keterangan', esc(e.keterangan||'—'), true)}
        </div>
        <div class="detail-sect">Baris Jurnal</div>
        <div class="table-wrap"><table class="data mini-table">
          <thead><tr><th style="width:150px">Akun</th><th>Nama Akun</th><th style="text-align:right">Debit</th><th style="text-align:right">Kredit</th></tr></thead>
          <tbody>${lines.map(l=>`<tr>
            <td><b>${esc(l.code)}</b></td><td class="muted">${esc((coaByCode(l.code)||{}).name||'')}</td>
            <td style="text-align:right;${l.side==='D'?'font-weight:700;color:#0E8A60':''}">${l.side==='D'?fmtRp(l.amount):fmtRp(0)}</td>
            <td style="text-align:right;${l.side==='K'?'font-weight:700;color:#C23333':''}">${l.side==='K'?fmtRp(l.amount):fmtRp(0)}</td></tr>`).join('')}</tbody>
          <tfoot><tr class="bud-total"><td colspan="2" style="text-align:right;font-weight:800">Total</td>
            <td style="text-align:right;font-weight:800">${fmtRp(totD)}</td><td style="text-align:right;font-weight:800">${fmtRp(totK)}</td></tr></tfoot>
        </table></div>
        <div class="detail-sect">Pengajuan Approval</div>
        <div class="form-grid" style="grid-template-columns:1fr; gap:14px 18px">
          <div class="f-item"><label for="xjsUser">User yang akan melakukan Approve <span class="req">*</span></label>
            <select id="xjsUser">${users.map(u=>`<option value="${u.id}">${esc((u.full_name||u.username)+(u.email?' ('+u.email+')':''))}</option>`).join('')}</select>
            <div class="f-hint">Jurnal akan dikirim ke user ini di menu Approval Jurnal Pengeluaran.</div></div>
        </div>
      </div>
      <div class="modal-foot"><span style="flex:1"></span>
        <button class="btn btn-ghost" id="xjsCancel">Batal</button>
        <button class="btn btn-blue" id="xjsOk">Ajukan untuk Approval</button></div>
    </div>`);
  box.el.querySelector('#xjsCancel').addEventListener('click', box.close);
  box.el.querySelector('#xjsOk').addEventListener('click', async ev=>{
    const u = users.find(x=>x.id===+box.el.querySelector('#xjsUser').value);
    if(!u){ Swal.fire('Pilih user yang akan melakukan approve.'); return; }
    ev.target.disabled = true;
    const src = e.kind==='advance' ? (S.data.cash_advances||[]).find(x=>x.id===e.srcId)
      : e.kind==='expense' ? (S.data.cash_expenses||[]).find(x=>x.id===e.srcId)
      : (S.data.advance_settlements||[]).find(x=>x.id===e.srcId);
    if(!src){ Swal.fire('Data sumber jurnal tidak ditemukan.'); return; }
    const prev = {status:src.status};
    const jaId = Math.max(0, ...((S.data.journal_approvals||[]).map(x=>x.id||0))) + 1;
    const rec = { id:jaId, ref:e.no, type:'Pengeluaran', desc:e.keterangan||e.modul, amount:e.amount,
      department: src.department||null, needed:1, got:0, approver:null, status:'Menunggu',
      submit_date:isoToday(), jdate:e.date,
      approvers:[{ id:u.id, name:(u.full_name||u.username), email:u.email||'', status:'Menunggu', at:null, note:'' }] };
    if(e.kind==='advance'){ rec.adv_id = src.id; src.status = 'Diajukan untuk Jurnal'; src.journal_approver_name = (u.full_name||u.username); }
    else if(e.kind==='expense'){ rec.exp_id = src.id; src.status = 'Diajukan Jurnal'; src.journal_approver_name = (u.full_name||u.username); }
    else { rec.stl_id = src.id; src.status = 'Diajukan Jurnal'; src.journal_approver_name = (u.full_name||u.username); }
    try{
      const jres = await apiJApprovalAdd(rec); if(jres && jres.id) rec.id = jres.id;
      (S.data.journal_approvals ||= []).push(rec);
      if(e.kind==='advance') await apiAdvanceSave(mapAdvance(src));
      else if(e.kind==='expense') await apiExpenseSave(src);
      else await apiSettlementSave(src);
      toast(`Jurnal diajukan ke ${u.full_name||u.username} — masuk ke Approval Jurnal Pengeluaran`);
      box.close(); if($('#xjBody')) drawExpenseJournal(); location.hash = '#/approval-jurnal-pengeluaran';
    }catch(err){ Object.assign(src, prev); ev.target.disabled=false; Swal.fire(err.message); }
  });
}

/* Modal Detail Jurnal Pengeluaran (Tunai) untuk approval jurnal */
function openExpenseJournalApprove(r, ja, mode){
  if(!r) return;
  const view = (mode==='view');
  const posted = r.status==='Sudah Dijurnal';
  const defDate = r.journal_approved_date || r.journal_date || r.approved_date || isoToday();
  const approverName = r.journal_approver_name || (ja && ja.approvers && ja.approvers[0] && ja.approvers[0].name) || CURRENT_USER;
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Approval jurnal pengeluaran tunai" style="max-width:880px">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">📄</div>
        <div><h2>Detail Jurnal Pengeluaran</h2><div class="mh-sub">Pengeluaran Tunai · ${esc(r.doc)}</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="detail-grid">
          ${dItem('No Jurnal', `<b>${esc(r.doc)}</b>`)}
          ${dItem('Modul', 'Pengeluaran Tunai')}
          ${dItem('Tanggal Jurnal', fmtD(r.journal_date||r.approved_date||r.date))}
          ${dItem('Status Posting', postingChip(posted?'Posted':'Draft'))}
          ${dItem('Status Approval', xpStatusChip(posted?'Approved':'Pending'))}
          ${dItem('Total', `<b>${fmtRp(r.amount)}</b>`)}
          ${dItem('Departemen', esc(r.department||'—'))}
          ${dItem('Kegiatan', esc((r.code?r.code+' — ':'')+((actByCode(r.code)||{}).name||'—')))}
          ${dItem('Keterangan', esc(r.desc||'—'), true)}
        </div>
        <div class="detail-sect">Baris Jurnal</div>
        <div class="table-wrap"><table class="data mini-table">
          <thead><tr><th style="width:150px">Akun</th><th>Nama Akun</th><th style="text-align:right">Debit</th><th style="text-align:right">Kredit</th></tr></thead>
          <tbody>
            <tr><td><b>${esc(r.expense_account)}</b></td><td class="muted">${esc((coaByCode(r.expense_account)||{}).name||'')}</td>
              <td style="text-align:right;font-weight:700;color:#0E8A60">${fmtRp(r.amount)}</td><td style="text-align:right">${fmtRp(0)}</td></tr>
            <tr><td><b>${esc(r.bank)}</b></td><td class="muted">${esc((coaByCode(r.bank)||{}).name||'')}</td>
              <td style="text-align:right">${fmtRp(0)}</td><td style="text-align:right;font-weight:700;color:#C23333">${fmtRp(r.amount)}</td></tr>
          </tbody>
          <tfoot><tr class="bud-total"><td colspan="2" style="text-align:right;font-weight:800">Total</td>
            <td style="text-align:right;font-weight:800">${fmtRp(r.amount)}</td>
            <td style="text-align:right;font-weight:800">${fmtRp(r.amount)}</td></tr></tfoot>
        </table></div>
        <div class="detail-sect">Persetujuan Jurnal</div>
        <div class="form-grid" style="grid-template-columns:1fr 1fr; gap:14px 18px">
          <div class="f-item"><label for="exjApvDate">Tanggal Disetujui ${view?'':'<span class="req">*</span>'}</label>
            ${view ? `<input value="${r.journal_approved_date?fmtD(r.journal_approved_date):'—'}" readonly style="background:#F3F5F9">`
                   : `<input type="date" id="exjApvDate" value="${esc(jrClamp(defDate, r.approved_date))}" ${jrMin(r.approved_date)}>
                       <div class="f-hint">Menentukan periode tahun anggaran realisasi. ${r.approved_date && String(r.approved_date).slice(0,10) > obDateSet()
                         ? `Tidak boleh mendahului Tanggal Disetujui pengeluaran (${fmtD(r.approved_date)}).`
                         : `Paling awal ${fmtD(obDateSet())}.`}</div>`}</div>
          <div class="f-item"><label${view?'':' for="exjApvUser"'}>Disetujui Oleh ${view?'':'<span class="req">*</span>'}</label>
            ${view ? `<input value="${esc(approverName)}" readonly style="background:#F3F5F9;font-weight:600">`
                   : `<select id="exjApvUser">${approverOptions(r.journal_approver_id)}</select>
                      <div class="f-hint">Nama ini tercatat sebagai penyetuju jurnal.</div>`}</div>
        </div>
      </div>
      <div class="modal-foot"><span style="flex:1"></span>
        ${view ? `<button class="btn btn-ghost" id="exjCancel">Tutup</button>`
        : `<button class="btn btn-ghost" id="exjCancel">Batal</button>
           <button class="btn btn-danger" id="exjNo">Ditolak</button>
           <button class="btn btn-blue" id="exjYes" style="background:#22C55E;border-color:#22C55E">Ya, Disetujui</button>`}
      </div>
    </div>`);
  box.el.querySelector('#exjCancel').addEventListener('click', box.close);
  box.el.querySelector('#exjYes')?.addEventListener('click', async ev=>{
    const tgl = box.el.querySelector('#exjApvDate').value;
    if(!tgl){ Swal.fire('Tanggal Disetujui wajib diisi.'); return; }
    if(!guardJournalAfterApproval(tgl, (r && r.approved_date) || null, 'jurnal pengeluaran')) return;
    const selU = box.el.querySelector('#exjApvUser');
    const uApv = (S.data.app_users||[]).find(x=>String(x.id)===String(selU && selU.value));
    if(selU && !uApv){ Swal.fire('Pilih user yang menyetujui.'); return; }
    if(uApv){ r.journal_approver_name = (uApv.full_name||uApv.username); r.journal_approver_id = uApv.id; }
    ev.target.disabled = true;
    const prev = {status:r.status, journal_approved_date:r.journal_approved_date};
    r.status = 'Sudah Dijurnal'; r.journal_approved_date = tgl;
    if(!r.journal_approver_name) r.journal_approver_name = approverName;
    if(ja){ ja.got = ja.needed||1; ja.status='Sudah Dijurnal'; ja.approver=CURRENT_USER;
      if((ja.approvers||[])[0]){ ja.approvers[0].status='approved'; ja.approvers[0].at=tgl; }
      try{ await apiJApprovalSave(mapJA(ja)); }catch(_){} }
    try{ await apiExpenseSave(r);
      toast('Jurnal pengeluaran tunai disetujui — realisasi anggaran diperbarui');
      box.close(); if($('#xjaBody')) drawExpenseJournalApproval(); if($('#exBody')) drawCashExpenses(); }
    catch(err){ Object.assign(r, prev); ev.target.disabled=false; Swal.fire(err.message); }
  });
  box.el.querySelector('#exjNo')?.addEventListener('click', async ()=>{
    const reason = prompt('Alasan penolakan (opsional):',''); if(reason===null) return;
    r.status = 'Draft Jurnal';
    if(ja){ ja.status='Ditolak'; ja.reject_reason=reason||null; ja.approver=CURRENT_USER; try{ await apiJApprovalSave(mapJA(ja)); }catch(_){} }
    try{ await apiExpenseSave(r); toast('Jurnal pengeluaran tunai ditolak'); box.close();
      if($('#xjaBody')) drawExpenseJournalApproval(); }
    catch(err){ Swal.fire(err.message); }
  });
}

function openExpenseJournalDetail(e){
  if(e && e.kind==='invoice-payment'){
    const inv=(S.data.ap_invoices||[]).find(x=>x.id===e.srcId);
    if(inv){ openApPayJournalModal(inv,'view'); return; }
  }
  /* Jurnal utang memakai label "Detail Jurnal Utang" */
  const isUtang = !!e && (e.modul==='Pengeluaran Dari Penagihan' || e.kind==='payable' || !!e.apStatus);
  if(!e) return;
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Detail jurnal pengeluaran">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">📄</div>
        <div><h2>${isUtang?'Detail Jurnal Utang':'Detail Jurnal Pengeluaran'}</h2></div>
        <button class="btn btn-sm btn-head" id="xjDetPdf" style="margin-left:auto">${IC.download} Cetak PDF</button>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="detail-grid">
          ${dItem('No Jurnal', `<b>${esc(e.no)}</b>`)}
          ${dItem('Modul', esc(e.modul))}
          ${dItem('Tanggal', fmtD(e.date))}
          ${dItem('Status Posting', postingChip(e.posting))}
          ${dItem('Status Approval', xpStatusChip(e.approvalStatus))}
          ${dItem('Total', `<b>${fmtRp(e.amount)}</b>`)}
          ${dItem('Disetujui Oleh', esc(e.approverName||'—'))}
          ${dItem('Tanggal Approval', e.approvedDate?fmtD(e.approvedDate):'—')}
          ${dItem('Keterangan', esc(e.keterangan||'—'), true)}
        </div>
        <div class="detail-sect">Baris Jurnal</div>
        <div class="table-wrap"><table class="data mini-table">
          <thead><tr><th>Akun</th><th>Nama Akun</th><th style="text-align:right">Debit</th><th style="text-align:right">Kredit</th></tr></thead>
          <tbody>
            ${(e.lines && e.lines.length) ? e.lines.map(l=>`
            <tr><td>${coaLink(l.code)}</td><td class="muted">${esc((coaByCode(l.code)||{}).name||'')}</td>
              <td style="text-align:right; ${l.side==='D'?'font-weight:700;color:#0E8A60':''}">${l.side==='D'?fmtRp(l.amount):fmtRp(0)}</td>
              <td style="text-align:right; ${l.side==='K'?'font-weight:700;color:#C23333':''}">${l.side==='K'?fmtRp(l.amount):fmtRp(0)}</td></tr>`).join('') : `
            <tr><td>${coaLink(e.debit.code)}</td><td class="muted">${esc(e.debit.name||(coaByCode(e.debit.code)||{}).name||'')}</td>
              <td style="text-align:right; font-weight:700; color:#0E8A60">${fmtRp(e.amount)}</td><td style="text-align:right">${fmtRp(0)}</td></tr>
            <tr><td>${coaLink(e.credit.code)}</td><td class="muted">${esc(e.credit.name||(coaByCode(e.credit.code)||{}).name||'')}</td>
              <td style="text-align:right">${fmtRp(0)}</td><td style="text-align:right; font-weight:700; color:#C23333">${fmtRp(e.amount)}</td></tr>`}
          </tbody>
          <tfoot><tr class="bud-total"><td colspan="2" style="text-align:right; font-weight:800">Total</td>
            <td style="text-align:right; font-weight:800">${fmtRp(e.amount)}</td>
            <td style="text-align:right; font-weight:800">${fmtRp(e.amount)}</td></tr></tfoot>
        </table></div>
        <div class="detail-sect">Rantai Approval</div>
        ${chainHtml(e.chain)}
      </div>
      <div class="modal-foot"><span style="flex:1"></span><button class="btn btn-ghost" id="xjClose">Tutup</button></div>
    </div>`);
  wireCoaLinks(box.el);
  box.el.querySelectorAll('.coa-link').forEach(a=>a.addEventListener('click', box.close));
  box.el.querySelector('#xjClose').addEventListener('click', box.close);
  box.el.querySelector('#xjDetPdf').addEventListener('click', ()=>exportExpenseJournalDetailPdf(e));
}

/* ---------- Export Jurnal Pengeluaran ---------- */
function exportExpenseJournalExcel(){
  if(!libsReady('xlsx')) return;
  const rows = expenseJournalRows();
  const data = rows.map((e,i)=>({
    'No':i+1, 'No Jurnal':e.no, 'Modul':e.modul, 'Tanggal':e.date, 'Nominal':Math.round(e.amount),
    'Status Posting':e.posting, 'Status Approval':e.approvalStatus,
    'Akun Debit':coaFull(e.debit.code), 'Akun Kredit':coaFull(e.credit.code), 'Keterangan':e.keterangan||'-'
  }));
  const tot = rows.reduce((s,e)=>s+e.amount,0);
  data.push({'No':'TOTAL','Nominal':Math.round(tot)});
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), 'Jurnal Pengeluaran');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Info':'Pencarian Aktif','Nilai':S.xj.q.trim()?`"${S.xj.q.trim()}"`:'Tidak ada'},
    {'Info':'Total Jurnal','Nilai':rows.length},
    {'Info':'Total Posted','Nilai':rows.filter(e=>e.posting==='Posted').length},
    {'Info':'Total Debit','Nilai':Math.round(tot)},
    {'Info':'Total Kredit','Nilai':Math.round(tot)},
    {'Info':'Tanggal Export','Nilai':TODAY.toLocaleDateString('id-ID')}
  ]), 'Info Export');
  XLSX.writeFile(wb, `ecclivion-jurnal-pengeluaran-${today8()}.xlsx`);
  toast(`Excel jurnal pengeluaran (${rows.length} entri) berhasil diunduh`);
}

function exportExpenseJournalPdf(){
  if(!libsReady('pdf')) return;
  const rows = expenseJournalRows();
  const tot = rows.reduce((s,e)=>s+e.amount,0);
  const nPost = rows.filter(e=>e.posting==='Posted').length;
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Jurnal Pengeluaran',
    `${rows.length} jurnal · ${nPost} posted · Total debit/kredit ${fmtRp(tot)} · ${TODAY.toLocaleDateString('id-ID')}`);
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['No Jurnal','Modul','Tanggal','Nominal','Status Posting','Akun Debit','Akun Kredit']],
    body: rows.map(e=>[e.no, e.modul, fmtD(e.date), fmtRp(e.amount), e.posting,
      coaFull(e.debit.code), coaFull(e.credit.code)]),
    columnStyles:{0:{cellWidth:80, fontStyle:'bold'}, 1:{cellWidth:120}, 2:{cellWidth:56},
      3:{halign:'right', cellWidth:80}, 4:{cellWidth:64, halign:'center'}},
    foot: [['','','TOTAL', fmtRp(tot), '','','']],
    footStyles:{fillColor:[222,232,244], textColor:NAVY, fontStyle:'bold', fontSize:8, halign:'right'},
    didParseCell: d => {
      if(d.section==='body' && d.column.index===4){
        d.cell.styles.textColor = rows[d.row.index].posting==='Posted' ? [21,140,90] : [104,117,138];
        d.cell.styles.fontStyle = 'bold';
      }
    }
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-jurnal-pengeluaran-${today8()}.pdf`);
  toast(`PDF jurnal pengeluaran (${rows.length} entri) berhasil diunduh`);
}

function exportExpenseJournalDetailPdf(e){
  const cap = captureModal(openExpenseJournalDetail, e);
  exportModalPdf(cap, 'jurnal-pengeluaran');
}
