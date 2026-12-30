/* ============================================================
   ALUR JURNAL PENERIMAAN TUNAI
   Approved receipt -> Buat Draft Jurnal -> Ajukan Approval
   -> Approval Jurnal -> Posted (receipt Sudah Dijurnal + realisasi)
   ============================================================ */
const rjList        = () => S.data.receipt_journals || (S.data.receipt_journals = []);
const rjById        = id => rjList().find(j=>j.id===+id);
const rjByReceipt   = id => rjList().find(j=>j.receipt_id===+id && j.status!=='Ditolak');
const receiptById   = id => (S.data.cash_receipts||[]).find(r=>r.id===+id);
const deptOfReceipt = r => (r ? actDept(r.code) : null) || null;
const RJ_STATUSES   = ['Draft','Menunggu','Posted','Ditolak'];
/* isoToday() didefinisikan di 00-inti.js — aman terhadap zona waktu */
const rjChip = st => st==='Posted'
  ? `<span class="chip up">&#10003; Posted</span>`
  : st==='Menunggu' ? `<span class="chip" style="background:#FFE9C7;color:#B07800">Menunggu</span>`
  : st==='Ditolak'  ? `<span class="chip down">Ditolak</span>`
  : `<span class="chip" style="background:#EDEBF5;color:#5D3FC0">Draft</span>`;
const coaPickList = () => (S.data.accounts||[]).filter(a=>!a.is_header && !a.header);

/* ---------- Buat Draft Jurnal Penerimaan (modal) ---------- */
function openReceiptJournalForm(r){
  if(!r) return;
  if(!hasPerm('manage_receipt') && !hasPerm('post_receipt_journal') && !hasPerm('manage_journal')){ Swal.fire('Anda tidak memiliki izin untuk membuat draft jurnal.'); return; }
  const existing = rjByReceipt(r.id);
  if(existing){ toast('Draft jurnal untuk penerimaan ini sudah ada'); location.hash='#/jurnal-penerimaan'; return; }
  const no = 'INC-'+r.doc, amt = +r.amount;
  const bankName = (coaByCode(r.bank)||{}).name||'';
  const acctOpts = coaPickList().map(a=>`<option value="${esc(a.code+' - '+a.name)}"></option>`).join('');
  let creditRows = [{code: r.income_account||'', amount: amt}];
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Buat draft jurnal penerimaan" style="max-width:880px">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">JU</div>
        <div><h2>Buat Draft Jurnal Penerimaan</h2></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="form-grid" style="grid-template-columns:1fr 1fr; gap:14px 18px">
          <div class="f-item"><label>No. Jurnal</label><input value="${esc(no)}" readonly style="background:#F3F5F9"></div>
          <div class="f-item"><label>Tanggal Jurnal</label>
            <input type="date" id="rjDate" value="${esc(jrClamp(r.approved_date || r.date, r.approved_date))}" ${jrMin(r.approved_date)}>
            ${jrHint(r.approved_date)}</div>
          <div class="f-item"><label>Akun Debit</label><input value="${esc(r.bank+' - '+bankName)}" readonly style="background:#F3F5F9"></div>
          <div class="f-item"><label>Nominal Penerimaan</label><input value="${esc(fmtRp(amt))}" readonly style="background:#F3F5F9"></div>
        </div>
        <div style="font-size:11px;letter-spacing:.06em;color:var(--muted);text-transform:uppercase;margin:18px 0 6px">Entri Jurnal</div>
        <div class="table-wrap"><table class="data"><thead><tr>
          <th>Kode Akun</th><th>Nama Akun</th><th style="text-align:center">Posisi</th>
          <th style="text-align:right">Debet (Rp)</th><th style="text-align:right">Kredit (Rp)</th><th style="width:44px;text-align:center">Aksi</th>
        </tr></thead><tbody id="rjLines"></tbody>
        <tfoot><tr class="bud-total"><td colspan="2"></td><td style="text-align:right;font-weight:800">TOTAL</td>
          <td style="text-align:right;font-weight:800;color:var(--blue-600)" id="rjTotD"></td>
          <td style="text-align:right;font-weight:800" id="rjTotK"></td><td></td></tr></tfoot>
        </table></div>
        <datalist id="rjCoaList">${acctOpts}</datalist>
        <button class="btn btn-ghost btn-sm" id="rjAddK" style="margin-top:12px">+ Tambah Baris Kredit</button>
        <div class="f-item" style="margin-top:16px"><label>Keterangan Jurnal</label>
          <textarea id="rjDesc" rows="2">${esc(r.desc||'')}</textarea></div>
      </div>
      <div class="modal-foot">
        <span style="flex:1"></span>
        <button class="btn btn-ghost" id="rjCancel">Batal</button>
        <button class="btn btn-blue" id="rjSave" ${(!hasPerm('manage_receipt')&&!hasPerm('post_receipt_journal')&&!hasPerm('manage_journal'))?'disabled':''}>Buat Draft Jurnal</button>
      </div>
    </div>`);
  function refreshTot(){
    const totK = creditRows.reduce((s,c)=>s+(+c.amount||0),0);
    box.el.querySelector('#rjTotD').textContent = fmtRp(amt);
    const k = box.el.querySelector('#rjTotK');
    k.textContent = fmtRp(totK); k.style.color = totK===amt ? '#0E8A60' : '#C82C2C';
  }
  function draw(){
    const body = box.el.querySelector('#rjLines');
    body.innerHTML = `
      <tr>
        <td style="font-weight:700;color:var(--blue-600)">${esc(r.bank)}</td>
        <td>${esc(bankName)}</td>
        <td style="text-align:center"><span class="chip" style="background:#E7E9FB;color:#3F51C0">Debit</span></td>
        <td style="text-align:right;font-weight:700;color:var(--blue-600)">${fmtRp(amt)}</td>
        <td style="text-align:right;color:var(--muted)">-</td><td></td>
      </tr>` + creditRows.map((cr,i)=>`
      <tr>
        <td style="font-weight:700;color:#0E8A60">${cr.code?esc(cr.code):'-'}</td>
        <td><input class="rjK-acc" data-i="${i}" list="rjCoaList" placeholder="Cari akun kredit…" value="${esc(cr.code?cr.code+' - '+((coaByCode(cr.code)||{}).name||''):'')}" autocomplete="off" style="width:100%"></td>
        <td style="text-align:center"><span class="chip up">Kredit</span></td>
        <td style="text-align:right;color:var(--muted)">-</td>
        <td style="text-align:right"><input class="rjK-amt" data-i="${i}" type="text" inputmode="numeric" value="${fmtN(cr.amount||0)}" style="width:130px;text-align:right"></td>
        <td style="text-align:center">${creditRows.length>1?`<button class="icon-btn danger rjK-del" data-i="${i}" title="Hapus baris">${IC.trash}</button>`:''}</td>
      </tr>`).join('');
    box.el.querySelectorAll('.rjK-acc').forEach(inp=>inp.addEventListener('change', e=>{
      const i=+e.target.dataset.i, code=parseCoa(e.target.value);
      creditRows[i].code = code || ''; draw();
    }));
    box.el.querySelectorAll('.rjK-amt').forEach(inp=>inp.addEventListener('input', e=>{
      const i=+e.target.dataset.i; creditRows[i].amount = +String(e.target.value).replace(/[^0-9]/g,'')||0; refreshTot();
    }));
    box.el.querySelectorAll('.rjK-del').forEach(b=>b.addEventListener('click', ()=>{ creditRows.splice(+b.dataset.i,1); draw(); }));
    refreshTot();
  }
  draw();
  box.el.querySelector('#rjAddK').addEventListener('click', ()=>{ creditRows.push({code:'',amount:0}); draw(); });
  box.el.querySelector('#rjCancel').addEventListener('click', box.close);
  box.el.querySelector('#rjSave').addEventListener('click', ()=>{
    const date = box.el.querySelector('#rjDate').value || r.date;
    if(!guardJournalAfterApproval(date, r.approved_date, 'jurnal')) return;
    const desc = box.el.querySelector('#rjDesc').value.trim();
    const credits = creditRows.filter(c=>c.code && coaByCode(c.code));
    if(!credits.length){ Swal.fire('Pilih minimal satu akun kredit dari Chart of Accounts.'); return; }
    const totK = credits.reduce((s,c)=>s+(+c.amount||0),0);
    if(totK!==amt){ Swal.fire(`Total Kredit (${fmtRp(totK)}) harus sama dengan Nominal Penerimaan (${fmtRp(amt)}).`); return; }
    rjList().push({ id: Math.max(0,...rjList().map(j=>j.id||0))+1, no, receipt_id:r.id, kind:'Tunai',
      date, debit:r.bank, credit:credits[0].code, amount:amt, desc,
      lines:[{code:r.bank, side:'D', amount:amt}, ...credits.map(c=>({code:c.code, side:'K', amount:+c.amount}))],
      status:'Draft', approvers:[], created:isoToday() });
    box.close(); toast('Draft jurnal dibuat — masuk ke menu Jurnal Penerimaan');
    if($('#rcBody')) drawCashReceipts();
    location.hash='#/jurnal-penerimaan';
  });
}

/* ---------- Ajukan Approval Jurnal (modal, approver dari User Management) ---------- */
function openReceiptJournalSubmit(j){
  if(!j || j.status!=='Draft') return;
  if(!hasPerm('manage_receipt') && !hasPerm('create_receipt') && !hasPerm('manage_journal')){ Swal.fire('Anda tidak memiliki izin untuk mengajukan approval jurnal.'); return; }
  const users = umList();
  if(!users.length){ Swal.fire('Belum ada pengguna di User Management untuk dipilih sebagai approver.'); return; }
  let chain = [''];   // array of user ids (string)
  const box = modal(`
    <div class="modal sm" role="dialog" aria-modal="true" aria-label="Ajukan approval jurnal" style="max-width:560px">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">${IC.approve||'AP'}</div>
        <div><h2>Ajukan Approval Jurnal</h2></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <p class="muted" style="margin:0 0 14px">Pilih approver secara berurutan. Approval akan diproses dari Approver 1 &rarr; 2 &rarr; dst.</p>
        <div id="apRows"></div>
        <button class="btn btn-ghost btn-sm" id="apAdd" style="margin-top:6px">+ Tambah Approver</button>
      </div>
      <div class="modal-foot">
        <span style="flex:1"></span>
        <button class="btn btn-ghost" id="apCancel">Batal</button>
        <button class="btn btn-blue" id="apSubmit" ${(!hasPerm('manage_receipt')&&!hasPerm('create_receipt')&&!hasPerm('manage_journal'))?'disabled':''}>${IC.approve||''} Ajukan</button>
      </div>
    </div>`);
  const optionsFor = sel => `<option value="">-- Pilih User --</option>` +
    users.map(u=>`<option value="${u.id}" ${''+sel===''+u.id?'selected':''}>${esc((u.full_name||u.username)+' ('+(u.email||'')+')')}</option>`).join('');
  function draw(){
    box.el.querySelector('#apRows').innerHTML = chain.map((sel,i)=>`
      <div class="f-item" style="display:flex; align-items:center; gap:10px; margin-bottom:10px">
        <span class="chip" style="background:#EEF1F6;color:#5B6B80;white-space:nowrap">Approver ${i+1}</span>
        <select class="ap-sel" data-i="${i}" style="flex:1">${optionsFor(sel)}</select>
        ${chain.length>1?`<button class="icon-btn danger ap-del" data-i="${i}" title="Hapus">${IC.trash||'✕'}</button>`:''}
      </div>`).join('');
    box.el.querySelectorAll('.ap-sel').forEach(s=>s.addEventListener('change', e=>{ chain[+e.target.dataset.i]=e.target.value; }));
    box.el.querySelectorAll('.ap-del').forEach(b=>b.addEventListener('click', ()=>{ chain.splice(+b.dataset.i,1); draw(); }));
  }
  draw();
  box.el.querySelector('#apAdd').addEventListener('click', ()=>{ chain.push(''); draw(); });
  box.el.querySelector('#apCancel').addEventListener('click', box.close);
  box.el.querySelector('#apSubmit').addEventListener('click', async ()=>{
    const chosen = chain.map(id=>users.find(u=>''+u.id===''+id)).filter(Boolean);
    if(!chosen.length){ Swal.fire('Pilih minimal satu user sebagai approver.'); return; }
    const r = receiptById(j.receipt_id);
    const approvers = chosen.map(u=>({ id:u.id, name:(u.full_name||u.username), email:u.email||'', status:'Menunggu', at:null, note:'' }));
    j.status = 'Menunggu'; j.approvers = approvers; j.submitted = isoToday();
    const jaId = Math.max(0, ...((S.data.journal_approvals||[]).map(a=>a.id||0))) + 1;
    const rec = {
      id: jaId, ref: j.no, type:'Penerimaan', desc: j.desc, amount: j.amount,
      department: deptOfReceipt(r), needed: approvers.length, got: 0, approver: null,
      status:'Menunggu', submit_date: isoToday(), jdate: j.date, rj_id: j.id, lines: j.lines, approvers
    };
    try{ const res = await apiJApprovalAdd(rec); if(res && res.id) rec.id = res.id; }
    catch(e){ Swal.fire('Gagal menyimpan pengajuan ke server: ' + e.message); return; }
    (S.data.journal_approvals ||= []).push(rec);
    syncCollections();
    box.close(); toast('Jurnal diajukan — menunggu approval');
    location.hash = '#/approval-jurnal';
  });
}

/* ---------- baris jurnal (dipakai di detail) ---------- */
function journalLinesTable(lines){
  const totD = lines.reduce((s,l)=>s+(l.side==='D'?+l.amount:0),0);
  const totK = lines.reduce((s,l)=>s+(l.side==='K'?+l.amount:0),0);
  return `<div class="table-wrap"><table class="data"><thead><tr>
      <th>Kode Akun</th><th>Nama Akun</th><th style="text-align:right">Debit</th><th style="text-align:right">Kredit</th>
    </tr></thead><tbody>${lines.map(l=>`<tr>
      <td>${coaLink(l.code)}</td><td>${esc((coaByCode(l.code)||{}).name||'')}</td>
      <td style="text-align:right">${l.side==='D'?fmtRp(l.amount):'Rp 0'}</td>
      <td style="text-align:right">${l.side==='K'?fmtRp(l.amount):'Rp 0'}</td></tr>`).join('')}
    </tbody><tfoot><tr class="bud-total"><td colspan="2" style="text-align:right;font-weight:800">TOTAL</td>
      <td style="text-align:right;font-weight:800">${fmtRp(totD)}</td>
      <td style="text-align:right;font-weight:800">${fmtRp(totK)}</td></tr></tfoot></table></div>`;
}
function approverChainHtml(approvers){
  if(!approvers || !approvers.length) return '<div class="muted">Belum diajukan</div>';
  return approvers.map((a,i)=>`<div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid #EEF1F6">
      <span class="chip" style="background:#EEF1F6;color:#5B6B80">${i+1}</span>
      <b style="flex:1">${esc(a.name)}</b>
      ${a.status==='Disetujui'?`<span class="chip up">Disetujui</span>`:a.status==='Ditolak'?`<span class="chip down">Ditolak</span>`:`<span class="chip" style="background:#FFE9C7;color:#B07800">Menunggu</span>`}
      ${a.at?`<span class="muted" style="font-size:11px">${esc(a.at)}</span>`:''}
    </div>`).join('');
}

/* ---------- Detail Jurnal Penerimaan (Posted/Draft) + export ---------- */
function openReceiptJournalDetail(j, mode, appr0){
  if(!j) return;
  const approve = (mode==='approve');
  const a0 = appr0 || null;                       // record approval terkait (bila mode persetujuan)
  const pendingStep = ((a0 && a0.approvers) || j.approvers || []).find(x=>x.status==='Menunggu');
  const namaApprover = (pendingStep && pendingStep.name) || j.approved_by
    || ((j.approvers||[])[0]||{}).name || (typeof authName==='function'?authName():CURRENT_USER);
  const defTgl = j.approved_date || isoToday();
  const r = receiptById(j.receipt_id);
  const srcTrx = j.receipt_id ? (S.data.cash_receipts||[]).find(x=>x.id===j.receipt_id)
    : j.invoice_id ? (S.data.ar_invoices||[]).find(x=>x.id===j.invoice_id) : null;
  const posting = j.status==='Posted' ? `<span class="chip up">Posted</span>` : rjChip(j.status);
  const appr = (j.approvers&&j.approvers.length) ? (j.status==='Posted'?`<span class="chip up">Approved</span>`:`<span class="chip" style="background:#FFE9C7;color:#B07800">Pending</span>`) : '—';
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Detail jurnal penerimaan" style="max-width:820px">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">${IC.journal||'JU'}</div>
        <div><h2>Detail Jurnal Penerimaan</h2></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="detail-grid" style="grid-template-columns:1fr 1fr 1fr">
          ${dItem('No Jurnal', `<b>${esc(j.no)}</b>`)}
          ${dItem('Modul', j.invoice_id ? 'Penerimaan Dengan Penagihan' : 'Penerimaan Tunai')}
          ${dItem('Tanggal Jurnal', fmtD(j.date))}
          ${dItem('Status Posting', posting)}
          ${dItem('Status Approval', appr)}
          ${dItem('Total', `<b>${fmtRp(j.amount)}</b>`)}
          ${dItem('User yang Menyetujui', esc(j.approved_by || (j.approvers||[]).map(x=>x.name).join(', ') || '—'))}
          ${dItem('Tanggal Disetujui', j.approved_date ? fmtD(j.approved_date) : '—')}
          ${dItem('Keterangan', esc(j.desc||'—'), true)}
        </div>
        <div style="font-size:11px;letter-spacing:.06em;color:var(--muted);text-transform:uppercase;margin:16px 0 6px">Baris Jurnal</div>
        ${journalLinesTable(j.lines||[])}
        <div style="font-size:11px;letter-spacing:.06em;color:var(--muted);text-transform:uppercase;margin:16px 0 6px">Rantai Approval</div>
        ${approverChainHtml(j.approvers)}
        ${approve?`
        <div class="detail-sect">Persetujuan Jurnal</div>
        <div class="form-grid" style="grid-template-columns:repeat(2,1fr); gap:14px 18px">
          <div class="f-item"><label for="djApvDate">Tanggal Disetujui <span class="req">*</span></label>
            <input type="date" id="djApvDate" value="${esc(jrClamp(defTgl, r && r.approved_date))}" ${jrMin(r && r.approved_date)}>
            <div class="f-hint">Menentukan tanggal pencatatan realisasi anggaran. ${r && r.approved_date && String(r.approved_date).slice(0,10) > obDateSet()
              ? `Tidak boleh mendahului Tanggal Disetujui penerimaan (${fmtD(r.approved_date)}).`
              : `Paling awal ${fmtD(obDateSet())}.`}</div></div>
          <div class="f-item"><label>Nama User yang melakukan Approval</label>
            <input value="${esc(namaApprover)}" readonly style="background:#F3F5F9;font-weight:600">
            <div class="f-hint">Dipilih saat jurnal diajukan untuk approval.</div></div>
        </div>
        <div class="f-item" style="margin-top:12px"><label for="djNote">Catatan (opsional)</label>
          <textarea id="djNote" rows="2" placeholder="Tambahkan catatan persetujuan…"></textarea></div>`:''}
      </div>
      <div class="modal-foot">
        ${approve?`<span style="flex:1"></span>
          <button class="btn btn-ghost" id="djClose">Batal</button>
          <button class="btn btn-danger" id="djNo" ${(!hasPerm('manage_receipt')&&!hasPerm('approve_receipt')&&!hasPerm('manage_journal'))?'disabled':''}>Ditolak</button>
          <button class="btn" id="djYes" style="background:#22C55E;color:#fff" ${(!hasPerm('manage_receipt')&&!hasPerm('approve_receipt')&&!hasPerm('manage_journal'))?'disabled':''}>Ya, Disetujui</button>`:`
        <button class="btn btn-ghost" id="djXls">${IC.download} Excel</button>
        <button class="btn btn-ghost" id="djPdf">${IC.download} PDF</button>
        <span style="flex:1"></span>
        <button class="btn btn-ghost" id="djClose">Tutup</button>`}
      </div>
    </div>`);
  box.el.querySelector('#djClose').addEventListener('click', box.close);
  box.el.querySelector('#djPdf')?.addEventListener('click', ()=>exportReceiptJournalDetailPdf(j));
  box.el.querySelector('#djXls')?.addEventListener('click', ()=>exportReceiptJournalDetailXls(j));
  box.el.querySelector('#djYes')?.addEventListener('click', ()=>{
    const tgl = box.el.querySelector('#djApvDate').value;
    if(!tgl){ Swal.fire('Tanggal Disetujui wajib diisi.'); return; }
    if(!guardJournalAfterApproval(tgl, srcTrx && srcTrx.approved_date, 'persetujuan jurnal')) return;
    const note = box.el.querySelector('#djNote').value.trim();
    if(a0) a0.approved_date = tgl;
    box.close();
    if(a0 && a0.pj_id) finalizeReceivableApprovalStep(a0, note);
    else if(a0) finalizeReceiptApprovalStep(a0, note);
  });
  box.el.querySelector('#djNo')?.addEventListener('click', ()=>{
    box.close();
    if(a0 && a0.pj_id) rejectReceivableApproval(a0);
    else if(a0) rejectReceiptApproval(a0);
  });
}
async function exportReceiptJournalDetailXls(j){
  const cap = captureModal(openReceiptJournalDetail, j);
  await exportModalXls(cap, 'jurnal-penerimaan', 'Detail Jurnal');
}
function exportReceiptJournalDetailPdf(j){
  const cap = captureModal(openReceiptJournalDetail, j);
  exportModalPdf(cap, 'jurnal-penerimaan');
}

/* ---------- Setujui Langkah Approval (konfirmasi + catatan) ---------- */
function openApprovalStepConfirm(a){
  if(!a || a.status!=='Menunggu') return;
  /* Sumber transaksi jurnal ini — dipakai sebagai batas bawah tanggal
     persetujuan (tidak boleh mendahului persetujuan transaksinya). */
  const jr = a.rj_id ? rjById(a.rj_id) : (a.pj_id ? (typeof pjById==='function' ? pjById(a.pj_id) : null) : null);
  const srcTrx = jr && jr.receipt_id ? (S.data.cash_receipts||[]).find(x=>x.id===jr.receipt_id)
    : jr && jr.invoice_id ? (S.data.ar_invoices||[]).find(x=>x.id===jr.invoice_id) : null;
  const box = modal(`
    <div class="modal sm" role="dialog" aria-modal="true" aria-label="Setujui langkah approval" style="max-width:560px">
      <div class="modal-head"><div class="avatar-l" style="font-size:11px">${IC.approve||'OK'}</div>
        <div><h2>Setujui Langkah Approval</h2></div>
        <button class="modal-x" aria-label="Tutup">✕</button></div>
      <div class="modal-body">
        <p class="muted" style="margin:0 0 12px">Anda akan menyetujui langkah approval ini. Jika ini adalah langkah terakhir, status jurnal akan menjadi <b>Sudah Dijurnal</b>.</p>
        <div class="detail-grid">
          ${dItem('No Jurnal', `<b>${esc(a.ref||'—')}</b>`)}
          ${dItem('Nominal', `<b>${fmtRp(a.amount)}</b>`)}
          ${dItem('Keterangan', esc(a.desc||'—'), true)}
        </div>
        <div class="detail-sect">Persetujuan</div>
        <div class="form-grid" style="grid-template-columns:repeat(2,1fr); gap:14px 18px">
          <div class="f-item"><label for="stDate">Tanggal Disetujui <span class="req">*</span></label>
            <input type="date" id="stDate" value="${esc(obClamp(isoToday()))}" ${obMin()}><div class="f-hint">Dapat diubah. Paling awal ${fmtD(obDateSet())}.</div></div>
          <div class="f-item"><label>Nama User yang melakukan Approval</label>
            <input value="${esc((a.approvers||[]).find(x=>x.status==='Menunggu')?.name || (typeof authName==='function'?authName():CURRENT_USER))}" readonly style="background:#F3F5F9;font-weight:600"></div>
        </div>
        <div class="f-item" style="margin-top:12px"><label>Catatan (opsional)</label>
          <textarea id="stNote" rows="3" placeholder="Tambahkan catatan persetujuan…"></textarea></div>
      </div>
      <div class="modal-foot">
        <span style="flex:1"></span>
        <button class="btn btn-ghost" id="stCancel">Batal</button>
        <button class="btn btn-danger" id="stNo">Ditolak</button>
        <button class="btn" id="stOk" style="background:#22C55E;color:#fff">Ya, Disetujui</button>
      </div>
    </div>`);
  box.el.querySelector('#stCancel').addEventListener('click', box.close);
  box.el.querySelector('#stOk').addEventListener('click', ()=>{
    const note=box.el.querySelector('#stNote').value.trim();
    const tgl=box.el.querySelector('#stDate').value;
    if(!tgl){ Swal.fire('Tanggal Disetujui wajib diisi.'); return; }
    if(!guardJournalAfterApproval(tgl, srcTrx && srcTrx.approved_date, 'persetujuan jurnal')) return;
    a.approved_date = tgl; box.close();
    if(a.pj_id) finalizeReceivableApprovalStep(a, note); else finalizeReceiptApprovalStep(a, note);
  });
  box.el.querySelector('#stNo').addEventListener('click', ()=>{
    box.close();
    if(a.pj_id) rejectReceivableApproval(a); else rejectReceiptApproval(a);
  });
}

/* ---------- Proses persetujuan bertingkat untuk jurnal penerimaan ---------- */
async function finalizeReceiptApprovalStep(a, note){
  if(!a || a.status!=='Menunggu') return;
  const j = rjById(a.rj_id);
  const step = (a.approvers||[]).find(x=>x.status==='Menunggu');
  const tglApv = a.approved_date || isoToday();
  if(step){ step.status='Disetujui'; step.at = fmtD(tglApv); step.note = note||''; step.by = step.name || authName(); }
  if(j){ j.approved_date = tglApv; j.approved_by = (step && (step.name||step.by)) || authName(); }
  a.got = Math.min((a.got||0)+1, a.needed||1);
  a.approver = authName();   // aksi persetujuan dilakukan oleh user yang login
  if(j) j.approvers = a.approvers;
  const finished = a.got >= (a.needed||1);
  if(finished){
    // posting: jurnal -> Posted, penerimaan -> Sudah Dijurnal, realisasi anggaran diperbarui
    if(j){
      j.status = 'Posted'; j.posted_at = isoToday();
      if(j.receipt_id){
        const r = receiptById(j.receipt_id);
        if(r && r.status!=='Sudah Dijurnal'){
          r.status = 'Sudah Dijurnal'; r.income_account = j.credit;
          try{ await apiReceiptSave(r); }catch(e){}
          try{ await adjustIncomeRealization(r.code, fiscalYearOf(r.date), +r.amount); }catch(e){}
        }
      } else if(j.invoice_id){
        // Jurnal penerimaan dari penagihan diposting: invoice Lunas & realisasi anggaran diperbarui
        const inv = invoiceById(j.invoice_id);
        if(inv){
          if(inv.pay_status!=='Lunas') inv.pay_status='Lunas';
          inv.paid_date = j.date || inv.paid_date || inv.date;   // tanggal voucher/jurnal penerimaan
          /* Akun kas/bank penerima diambil dari sisi debit jurnal. Penting untuk
             invoice saldo awal, yang saat dibuat belum menentukan bank penerima. */
          if(j.debit && isCashBankCode(j.debit)) inv.bank = j.debit;
          inv.recv_journal_posted = true;
          try{ await apiInvoiceSave(inv); }catch(e){}
          try{ if(inv.budget_acc){ const bud=findIncomeBudgetByCoa(inv.budget_acc,[inv.paid_date||inv.date]); if(bud) await adjustIncomeRealization(bud.code, fiscalYearOf(inv.paid_date||inv.date), +inv.amount); } }catch(e){}
        }
      }
    }
    // hapus dari listing Approval Jurnal (server + client)
    try{ await apiJApprovalDel(a.id); }catch(e){}
    S.data.journal_approvals = (S.data.journal_approvals||[]).filter(x=>x.id!==a.id);
    toast('Jurnal disetujui & diposting — realisasi anggaran diperbarui');
  } else {
    a.status = 'Menunggu';
    try{ await apiJApprovalSave(a); }catch(e){}
    toast(`Persetujuan tercatat (${a.got}/${a.needed})`);
  }
  syncCollections();
  if(document.querySelector('#jaBody')) drawJournalApproval();
}
function rejectReceiptApproval(a){
  if(!a) return;
  const reason = prompt(`Alasan penolakan jurnal ${a.ref} (opsional):`, '');
  if(reason===null) return;
  const j = rjById(a.rj_id);
  if(j){ j.status='Draft'; if(j.approvers) j.approvers.forEach(x=>{ if(x.status==='Menunggu') x.status='Ditolak'; }); }
  try{ apiJApprovalDel(a.id); }catch(e){}
  S.data.journal_approvals = (S.data.journal_approvals||[]).filter(x=>x.id!==a.id);
  syncCollections();
  toast('Jurnal ditolak — kembali ke Draft di Jurnal Penerimaan');
  if(document.querySelector('#jaBody')) drawJournalApproval();
}
