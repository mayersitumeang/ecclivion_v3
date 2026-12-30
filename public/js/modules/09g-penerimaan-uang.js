/* ============================================================
   PENERIMAAN UANG (pelunasan invoice) — mengikuti alur Penerimaan Tunai
   Penerimaan Uang -> Approval Penerimaan -> (Disetujui) ->
   Buat Jurnal Penerimaan -> Jurnal Penerimaan (Draft) -> Ajukan Approval ->
   Approval Jurnal Penerimaan -> (Disetujui) -> Sudah Dijurnal + realisasi.
   ============================================================ */
const rjByInvoice = id => rjList().find(j=>j.invoice_id===+id && j.kind==='Penerimaan' && j.status!=='Ditolak');

/* Klik "Penerimaan Uang" -> ajukan persetujuan penerimaan uang */
async function submitInvoicePayment(r){
  if(!r || r.status!=='Approved') { toast('Invoice harus berstatus Approved dulu'); return; }
  if(!hasPerm('manage_receipt') && !hasPerm('create_receipt')){ Swal.fire('Anda tidak memiliki izin untuk mengajukan penerimaan uang.'); return; }
  if(r.pay_status==='Lunas'){ toast('Invoice sudah lunas'); return; }
  if(r.pay_status==='Diajukan' || r.pay_status==='Disetujui'){ toast('Penerimaan uang sudah diajukan'); return; }
  r.pay_status = 'Diajukan';
  try{ await apiInvoiceSave(r); }catch(e){}
  toast('Penerimaan uang diajukan — menunggu persetujuan di Approval Penerimaan');
  refreshInvoiceViews();
}

/* Buat Jurnal Penerimaan (Dr Kas/Bank, Cr Piutang) dari invoice yang penerimaan uangnya disetujui */
/* Konfirmasi "Apakah pembayaran sudah diterima?" sebelum membuat jurnal penerimaan */
function confirmInvoicePayment(inv){
  if(!inv || (inv.status!=='Approved' && !isObInvoice(inv))){ toast('Invoice harus berstatus Approved dulu'); return; }
  if(!hasPerm('manage_receipt') && !hasPerm('create_receipt')){ Swal.fire('Anda tidak memiliki izin untuk mengonfirmasi penerimaan uang.'); return; }
  if(inv.pay_status==='Lunas'){ openInvoiceReceiptJournalForm(inv); return; }
  const box = modal(`
    <div class="modal ak-modal" role="dialog" aria-modal="true" aria-label="Konfirmasi pembayaran" style="max-width:440px">
      <button class="modal-x" aria-label="Tutup">✕</button>
      <div class="ak-body">
        <div class="ak-icon" aria-hidden="true">?</div>
        <h2>Apakah pembayaran sudah diterima?</h2>
        <p>Jika ya, sistem akan menandai lunas lalu membuka draft jurnal penerimaan untuk memilih COA.</p>
        <div class="ak-actions">
          <button class="btn ak-yes" id="payYes" ${(!hasPerm('manage_receipt')&&!hasPerm('create_receipt'))?'disabled':''}>Ya, Pembayaran Diterima</button>
          <button class="btn ak-no" id="payNo">Batal</button>
        </div>
      </div>
    </div>`);
  box.el.querySelector('#payNo').addEventListener('click', box.close);
  box.el.querySelector('#payYes').addEventListener('click', async ()=>{
    box.close();
    inv.pay_status = 'Lunas';
    inv.recv_journal_posted = false;   // realisasi menunggu jurnal penerimaan disetujui
    // Tanggal penerimaan kas diambil dari Tanggal Voucher/Jurnal Penerimaan (bukan tanggal hari ini)
    try{ await apiInvoiceSave(inv); }catch(e){}
    if($('#invBody')) drawArInvoices();
    openInvoiceReceiptJournalForm(inv);
  });
}

/* Buat Draft Jurnal Penerimaan Dari Penagihan (Dr Kas/Bank invoice, Cr COA pilihan) */
function openInvoiceReceiptJournalForm(inv){
  if(!inv) return;
  if(!hasPerm('manage_receipt') && !hasPerm('post_receipt_journal') && !hasPerm('manage_journal')){ Swal.fire('Anda tidak memiliki izin untuk membuat draft jurnal penerimaan.'); return; }
  if(inv.pay_status!=='Lunas' && inv.pay_status!=='Disetujui'){ toast('Tandai pembayaran diterima dulu (klik Rp lalu "Ya, Pembayaran Diterima")'); return; }
  const lama = rjByInvoice(inv.id);                       // draft yang sudah ada (bila ada)
  if(lama && lama.status!=='Draft'){
    toast('Jurnal penerimaan untuk invoice ini sudah diajukan/diposting'); location.hash='#/jurnal-penerimaan'; return; }
  const ubah = !!lama;                                    // mode ubah draft
  const no = lama ? lama.no : 'JRN-'+(inv.form || ('RCV-'+inv.number)), amt = +inv.amount;
  const invOb = isObInvoice(inv);
  let debitCode = lama ? lama.debit
    : (invOb ? (isCashBankCode(inv.bank) ? inv.bank : '') : (inv.bank || inv.receivable_acc || ''));
  const nm = c => (coaByCode(c)||{}).name||'';
  const acctOpts = coaPickList().map(a=>`<option value="${esc(a.code+' - '+a.name)}"></option>`).join('');
  /* Tanggal jurnal mengikuti Tanggal Disetujui invoice, tetap dapat diubah */
  /* Bawaan mengikuti Tanggal Disetujui; dapat diubah, tetapi tidak boleh mendahuluinya */
  const tglBatas = inv.paid_approved_date || inv.approved_date;
  const tglAwal = jrClamp(lama ? lama.date : (inv.approved_date || inv.date || isoToday()), tglBatas);
  let creditRows = lama && lama.lines
    ? lama.lines.filter(l=>l.side==='K').map(l=>({code:l.code, amount:+l.amount}))
    : [{code: invOb ? (inv.receivable_acc||'') : '', amount:amt}];
  if(!creditRows.length) creditRows = [{code:'', amount:amt}];
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Buat draft jurnal penerimaan dari penagihan" style="max-width:960px">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">JP</div>
        <div><h2>${ubah?'Ubah Draft Jurnal Penerimaan':'Buat Draft Jurnal Penerimaan Dari Penagihan'}</h2></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="form-grid" style="grid-template-columns:1fr 1fr; gap:14px 18px">
          <div class="f-item"><label>No. Jurnal</label><input value="${esc(no)}" readonly style="background:#F3F5F9"></div>
          <div class="f-item"><label>Tanggal Jurnal</label>
            <input type="date" id="ijDate" value="${esc(tglAwal)}" ${jrMin(tglBatas)}>
            ${jrHint(tglBatas)}</div>
          <div class="f-item"><label>Akun Debit</label>
            <input id="ijDebit" list="ijCoaList" value="${esc(debitCode?debitCode+' - '+nm(debitCode):'')}" placeholder="Cari akun debit…" autocomplete="off">
            <div class="f-hint">Default akun dari invoice — terbuka, dapat diganti/di-search dari Chart of Accounts.</div></div>
          <div class="f-item"><label>Total Penerimaan</label><input value="${esc(fmtRp(amt))}" readonly style="background:#F3F5F9"></div>
        </div>
        <div style="font-size:11px;letter-spacing:.06em;color:var(--muted);text-transform:uppercase;margin:18px 0 6px">Entri Jurnal</div>
        <div class="table-wrap"><table class="data"><thead><tr>
          <th>Kode Akun</th><th>Nama Akun</th><th style="text-align:center">Posisi</th>
          <th style="text-align:right">Debet (Rp)</th><th style="text-align:right">Kredit (Rp)</th><th style="width:44px;text-align:center">Aksi</th>
        </tr></thead><tbody id="ijLines"></tbody>
        <tfoot><tr class="bud-total"><td colspan="2"></td><td style="text-align:right;font-weight:800">TOTAL</td>
          <td style="text-align:right;font-weight:800;color:var(--blue-600)" id="ijTotD"></td>
          <td style="text-align:right;font-weight:800" id="ijTotK"></td><td></td></tr></tfoot>
        </table></div>
        <datalist id="ijCoaList">${acctOpts}</datalist>
        <button class="btn btn-ghost btn-sm" id="ijAddK" style="margin-top:12px">+ Tambah COA</button>
        <div class="f-item" style="margin-top:16px"><label>Keterangan Jurnal</label>
          <textarea id="ijDesc" rows="2">${(lama&&lama.desc) ? esc(lama.desc) : `${esc('Penerimaan pelunasan invoice '+inv.number+' — '+(inv.customer||''))}`}</textarea></div>
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" id="ijXls" title="Export ke Excel (ExcelJS, dengan logo)">${IC.download} Excel</button>
        <button class="btn btn-ghost" id="ijPdf" title="Export ke PDF">${IC.download} PDF</button>
        <span style="flex:1"></span>
        <span class="muted" id="ijSelisih" style="align-self:center;margin-right:10px;font-size:12px"></span>
        <button class="btn btn-ghost" id="ijCancel">Batal</button>
        <button class="btn btn-blue" id="ijSave" ${(!hasPerm('manage_receipt')&&!hasPerm('post_receipt_journal')&&!hasPerm('manage_journal'))?'disabled':''}>${ubah?'Simpan Perubahan':'Buat Draft Jurnal'}</button>
      </div>
    </div>`);
  function refreshTot(){
    const totK = creditRows.reduce((s,c)=>s+(+c.amount||0),0);
    box.el.querySelector('#ijTotD').textContent = fmtRp(amt);
    const k = box.el.querySelector('#ijTotK'); k.textContent = fmtRp(totK); k.style.color = totK===amt ? '#0E8A60' : '#C82C2C';
    const sel = box.el.querySelector('#ijSelisih'); const d = amt-totK;
    sel.textContent = 'Selisih: '+fmtRp(d); sel.style.color = d===0 ? '#0E8A60' : '#C82C2C';
  }
  function draw(){
    box.el.querySelector('#ijLines').innerHTML = `
      <tr>
        <td style="font-weight:700;color:var(--blue-600)">${debitCode?esc(debitCode):'-'}</td>
        <td><input class="ij-dr" list="ijCoaList" value="${esc(debitCode?debitCode+' - '+nm(debitCode):'')}" placeholder="Cari akun debit…" autocomplete="off" style="width:100%"></td>
        <td style="text-align:center"><span class="chip" style="background:#E7E9FB;color:#3F51C0">Debit</span></td>
        <td style="text-align:right;font-weight:700;color:var(--blue-600)">${fmtRp(amt)}</td>
        <td style="text-align:right;color:var(--muted)">-</td><td></td>
      </tr>` + creditRows.map((cr,i)=>`
      <tr>
        <td style="font-weight:700;color:#0E8A60">${cr.code?esc(cr.code):'-'}</td>
        <td><input class="ij-cr" data-i="${i}" list="ijCoaList" placeholder="Cari akun kredit…" value="${esc(cr.code?cr.code+' - '+nm(cr.code):'')}" autocomplete="off" style="width:100%"></td>
        <td style="text-align:center"><span class="chip up">Kredit</span></td>
        <td style="text-align:right;color:var(--muted)">-</td>
        <td style="text-align:right"><input class="ij-camt" data-i="${i}" type="text" inputmode="numeric" value="${fmtN(cr.amount||0)}" style="width:130px;text-align:right"></td>
        <td style="text-align:center">${creditRows.length>1?`<button class="icon-btn danger ij-cdel" data-i="${i}" title="Hapus baris">${IC.trash}</button>`:''}</td>
      </tr>`).join('');
    box.el.querySelector('.ij-dr').addEventListener('change', e=>{ const c=parseCoa(e.target.value); if(c&&coaByCode(c)) debitCode=c; draw(); });
    box.el.querySelectorAll('.ij-cr').forEach(inp=>inp.addEventListener('change', e=>{ const i=+e.target.dataset.i, c=parseCoa(e.target.value); creditRows[i].code = c||''; draw(); }));
    box.el.querySelectorAll('.ij-camt').forEach(inp=>inp.addEventListener('input', e=>{ const i=+e.target.dataset.i; creditRows[i].amount = +String(e.target.value).replace(/[^0-9]/g,'')||0; refreshTot(); }));
    box.el.querySelectorAll('.ij-cdel').forEach(b=>b.addEventListener('click', ()=>{ creditRows.splice(+b.dataset.i,1); draw(); }));
    refreshTot();
  }
  draw();
  box.el.querySelector('#ijDebit').addEventListener('change', e=>{ const c=parseCoa(e.target.value); if(c&&coaByCode(c)){ debitCode=c; e.target.value=debitCode+' - '+nm(debitCode); } draw(); });
  box.el.querySelector('#ijAddK').addEventListener('click', ()=>{ creditRows.push({code:'',amount:0}); draw(); });
  const draftObj = () => { const credits=creditRows.filter(c=>c.code&&coaByCode(c.code)); return { no, date: box.el.querySelector('#ijDate').value||isoToday(), amount:amt,
    desc: box.el.querySelector('#ijDesc').value.trim(), kind:'Penerimaan', invoice_id:inv.id, status:'Draft',
    debit:debitCode, credit:credits[0]&&credits[0].code,
    lines:[{code:debitCode,side:'D',amount:amt}, ...credits.map(c=>({code:c.code,side:'K',amount:+c.amount}))] }; };
  box.el.querySelector('#ijPdf').addEventListener('click', ()=>exportReceivableJournalDetailPdf(draftObj()));
  box.el.querySelector('#ijXls').addEventListener('click', ()=>exportReceivableJournalXlsEJ(draftObj()));
  box.el.querySelector('#ijCancel').addEventListener('click', box.close);
  box.el.querySelector('#ijSave').addEventListener('click', ()=>{
    if(!debitCode || !coaByCode(debitCode)){ Swal.fire('Pilih Akun Debit dari Chart of Accounts.'); return; }
    const credits = creditRows.filter(c=>c.code && coaByCode(c.code));
    if(!credits.length){ Swal.fire('Pilih minimal satu akun kredit dari Chart of Accounts.'); return; }
    const totK = credits.reduce((s,c)=>s+(+c.amount||0),0);
    if(totK!==amt){ Swal.fire(`Total Kredit (${fmtRp(totK)}) harus sama dengan Total Penerimaan (${fmtRp(amt)}). Selisih ${fmtRp(amt-totK)}.`); return; }
    const date = box.el.querySelector('#ijDate').value || inv.date || isoToday();
    if(!guardJournalAfterApproval(date, tglBatas, 'jurnal penerimaan')) return;
    const desc = box.el.querySelector('#ijDesc').value.trim();
    const baris = [{code:debitCode,side:'D',amount:amt}, ...credits.map(c=>({code:c.code,side:'K',amount:+c.amount}))];
    if(ubah){
      Object.assign(lama, {date, debit:debitCode, credit:credits[0].code, amount:amt, desc,
        lines:baris, status:'Draft', approvers:[]});
    } else {
    rjList().push({ id: Math.max(0,...rjList().map(j=>j.id||0))+1, no, invoice_id:inv.id, kind:'Penerimaan',
      date, debit:debitCode, credit:credits[0].code, amount:amt, desc,
      lines:baris,
      status:'Draft', approvers:[], created:isoToday() });
    }
    // Tanggal penerimaan kas = tanggal voucher/jurnal (bukan tanggal server)
    inv.paid_date = date; try{ apiInvoiceSave(inv); }catch(e){}
    box.close(); toast(ubah?'Draft jurnal penerimaan diperbarui':'Draft jurnal penerimaan dibuat — masuk ke menu Jurnal Penerimaan');
    if($('#invBody')) drawArInvoices();
    location.hash='#/jurnal-penerimaan';
  });
}

/* ---------- Ajukan Approval Jurnal Piutang ---------- */
function openReceivableJournalSubmit(j){
  if(!j || j.status!=='Draft') return;
  if(!hasPerm('manage_receipt') && !hasPerm('create_receipt') && !hasPerm('manage_journal')){ Swal.fire('Anda tidak memiliki izin untuk mengajukan approval jurnal.'); return; }
  const users = umList();
  if(!users.length){ Swal.fire('Belum ada pengguna di User Management untuk dipilih sebagai approver.'); return; }
  let chain = [''];
  const box = modal(`
    <div class="modal sm" role="dialog" aria-modal="true" aria-label="Ajukan approval jurnal piutang" style="max-width:560px">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">${IC.approve||'AP'}</div>
        <div><h2>Ajukan Approval Jurnal</h2></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <p class="muted" style="margin:0 0 14px">Pilih approver secara berurutan. Approval akan diproses dari Approver 1 &rarr; 2 &rarr; dst.</p>
        <div id="pjapRows"></div>
        <button class="btn btn-ghost btn-sm" id="pjapAdd" style="margin-top:6px">+ Tambah Approver</button>
      </div>
      <div class="modal-foot">
        <span style="flex:1"></span>
        <button class="btn btn-ghost" id="pjapCancel">Batal</button>
        <button class="btn btn-blue" id="pjapSubmit" ${(!hasPerm('manage_receipt')&&!hasPerm('create_receipt')&&!hasPerm('manage_journal'))?'disabled':''}>${IC.approve||''} Ajukan</button>
      </div>
    </div>`);
  const optionsFor = sel => `<option value="">-- Pilih User --</option>` +
    users.map(u=>`<option value="${u.id}" ${''+sel===''+u.id?'selected':''}>${esc((u.full_name||u.username)+' ('+(u.email||'')+')')}</option>`).join('');
  function draw(){
    box.el.querySelector('#pjapRows').innerHTML = chain.map((sel,i)=>`
      <div class="f-item" style="display:flex; align-items:center; gap:10px; margin-bottom:10px">
        <span class="chip" style="background:#EEF1F6;color:#5B6B80;white-space:nowrap">Approver ${i+1}</span>
        <select class="pjap-sel" data-i="${i}" style="flex:1">${optionsFor(sel)}</select>
        ${chain.length>1?`<button class="icon-btn danger pjap-del" data-i="${i}" title="Hapus">${IC.trash||'✕'}</button>`:''}
      </div>`).join('');
    box.el.querySelectorAll('.pjap-sel').forEach(s=>s.addEventListener('change', e=>{ chain[+e.target.dataset.i]=e.target.value; }));
    box.el.querySelectorAll('.pjap-del').forEach(b=>b.addEventListener('click', ()=>{ chain.splice(+b.dataset.i,1); draw(); }));
  }
  draw();
  box.el.querySelector('#pjapAdd').addEventListener('click', ()=>{ chain.push(''); draw(); });
  box.el.querySelector('#pjapCancel').addEventListener('click', box.close);
  box.el.querySelector('#pjapSubmit').addEventListener('click', async ()=>{
    const chosen = chain.map(id=>users.find(u=>''+u.id===''+id)).filter(Boolean);
    if(!chosen.length){ Swal.fire('Pilih minimal satu user sebagai approver.'); return; }
    const inv = invoiceById(j.invoice_id);
    const approvers = chosen.map(u=>({ id:u.id, name:(u.full_name||u.username), email:u.email||'', status:'Menunggu', at:null, note:'' }));
    j.status = 'Menunggu'; j.approvers = approvers; j.submitted = isoToday();
    const jaId = Math.max(0, ...((S.data.journal_approvals||[]).map(a=>a.id||0))) + 1;
    const rec = {
      id: jaId, ref: j.no, type:'Piutang', desc: j.desc, amount: j.amount,
      department: deptOfInvoice(inv), needed: approvers.length, got: 0, approver: null,
      status:'Menunggu', submit_date: isoToday(), jdate: j.date, pj_id: j.id, lines: j.lines, approvers
    };
    try{ const res = await apiJApprovalAdd(rec); if(res && res.id) rec.id = res.id; }
    catch(e){ Swal.fire('Gagal menyimpan pengajuan ke server: ' + e.message); return; }
    (S.data.journal_approvals ||= []).push(rec);
    syncCollections();
    box.close(); toast('Jurnal piutang diajukan — menunggu approval');
    location.hash = '#/approval-jurnal';
  });
}

/* ---------- Detail Jurnal Piutang + export ---------- */
function openReceivableJournalDetail(j){
  if(!j) return;
  const posting = j.status==='Posted' ? `<span class="chip up">Posted</span>` : rjChip(j.status);
  const appr = (j.approvers&&j.approvers.length) ? (j.status==='Posted'?`<span class="chip up">Approved</span>`:`<span class="chip" style="background:#FFE9C7;color:#B07800">Pending</span>`) : '—';
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Detail jurnal piutang" style="max-width:820px">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">JP</div>
        <div><h2>Detail Jurnal Piutang</h2></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="detail-grid" style="grid-template-columns:1fr 1fr 1fr">
          ${dItem('No Jurnal', `<b>${esc(j.no)}</b>`)}
          ${dItem('Modul', 'Piutang')}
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
        <p class="muted" style="font-size:11px;margin-top:12px">Catatan: posting jurnal piutang belum menambah realisasi anggaran — realisasi bertambah saat invoice dilunasi.</p>
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" id="pjdXls">${IC.download} Excel</button>
        <button class="btn btn-ghost" id="pjdPdf">${IC.download} PDF</button>
        <span style="flex:1"></span>
        <button class="btn btn-ghost" id="pjdClose">Tutup</button>
      </div>
    </div>`);
  box.el.querySelector('#pjdClose').addEventListener('click', box.close);
  box.el.querySelector('#pjdPdf').addEventListener('click', ()=>exportReceivableJournalDetailPdf(j));
  box.el.querySelector('#pjdXls').addEventListener('click', ()=>exportReceivableJournalDetailXls(j));
}
async function exportReceivableJournalXlsEJ(j){
  if(typeof ExcelJS==='undefined'){ Swal.fire('Library ExcelJS tidak tersedia.'); return; }
  try{
    await excelJsUnduh({
      filename:`ecclivion-jurnal-piutang-${j.no}.xlsx`, sheetName:'Jurnal Piutang',
      title:`Jurnal Piutang · ${j.no}`, subtitle:`${fmtD(j.date)} · Total ${fmtRp(j.amount)}`,
      info:[['No Jurnal',j.no],['Tanggal',fmtD(j.date)],['Modul','Piutang'],
        ['Status',j.status||'Draft'],['Total',fmtRp(j.amount)],['Keterangan',j.desc||'-']],
      headers:['Kode Akun','Nama Akun','Debit','Kredit'],
      rows:(j.lines||[]).map(l=>[l.code, (coaByCode(l.code)||{}).name||'',
        l.side==='D'?Math.round(l.amount):0, l.side==='K'?Math.round(l.amount):0]),
      colWidths:[14,42,18,18]
    });
    toast('Excel jurnal piutang berhasil diunduh (dengan logo)');
  }catch(e){ Swal.fire('Gagal membuat Excel: '+(e&&e.message||e)); }
}
/* versi lama (SheetJS) tetap tersedia sebagai fallback */
async function exportReceivableJournalDetailXls(j){
  const cap = captureModal(openReceivableJournalDetail, j);
  await exportModalXls(cap, 'jurnal-piutang', 'Detail Jurnal Piutang');
}
function exportReceivableJournalDetailPdf(j){
  const cap = captureModal(openReceivableJournalDetail, j);
  exportModalPdf(cap, 'jurnal-piutang');
}

/* ---------- Persetujuan bertingkat jurnal piutang (TANPA realisasi) ---------- */
async function finalizeReceivableApprovalStep(a, note){
  if(!a || a.status!=='Menunggu') return;
  const j = pjById(a.pj_id);
  const step = (a.approvers||[]).find(x=>x.status==='Menunggu');
  const tglApv = a.approved_date || isoToday();
  if(step){ step.status='Disetujui'; step.at = fmtD(tglApv); step.note = note||''; step.by = step.name || authName(); }
  if(j){ j.approved_date = tglApv; j.approved_by = (step && (step.name||step.by)) || authName(); }
  a.got = Math.min((a.got||0)+1, a.needed||1);
  a.approver = authName();
  if(j) j.approvers = a.approvers;
  const finished = a.got >= (a.needed||1);
  if(finished){
    if(j){
      j.status = 'Posted'; j.posted_at = isoToday();
      const inv = invoiceById(j.invoice_id);
      if(inv){ inv.ar_journal_posted = true; try{ await apiInvoiceSave(inv); }catch(e){} }
      /* Tidak menambah realisasi anggaran — dana belum diterima (baru penagihan) */
    }
    try{ await apiJApprovalDel(a.id); }catch(e){}
    S.data.journal_approvals = (S.data.journal_approvals||[]).filter(x=>x.id!==a.id);
    toast('Jurnal piutang disetujui & diposting — realisasi menunggu pelunasan');
  } else {
    a.status = 'Menunggu';
    try{ await apiJApprovalSave(a); }catch(e){}
    toast(`Persetujuan tercatat (${a.got}/${a.needed})`);
  }
  syncCollections();
  if(document.querySelector('#jaBody')) drawJournalApproval();
}
function rejectReceivableApproval(a){
  if(!a) return;
  const reason = prompt(`Alasan penolakan jurnal piutang ${a.ref} (opsional):`, '');
  if(reason===null) return;
  const j = pjById(a.pj_id);
  if(j){ j.status='Draft'; if(j.approvers) j.approvers.forEach(x=>{ if(x.status==='Menunggu') x.status='Ditolak'; }); }
  try{ apiJApprovalDel(a.id); }catch(e){}
  S.data.journal_approvals = (S.data.journal_approvals||[]).filter(x=>x.id!==a.id);
  syncCollections();
  toast('Jurnal piutang ditolak — kembali ke Draft di Jurnal Piutang');
  if(document.querySelector('#jaBody')) drawJournalApproval();
}
