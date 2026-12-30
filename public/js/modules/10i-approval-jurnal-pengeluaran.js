/* ============================================================
   APPROVAL JURNAL PENGELUARAN (persetujuan jurnal pengeluaran, bertingkat)
   ============================================================ */
const XJA_TYPES = ['Pengeluaran','Utang'];

function renderExpenseJournalApproval(){
  const years = budgetYears();
  S.xja = S.xja || {year: '', dept:'', type:'', status:'', scope:'Semua Approval', q:'', per:10, page:1};
  const st = S.xja;
  const depts = [...new Set((S.data.journal_approvals||[]).filter(a=>XJA_TYPES.includes(a.type)).map(a=>a.department).filter(Boolean))].sort();
  $('#content').innerHTML = `
    <div class="bud-pills">
      <span class="bar-spacer"></span>
      <button class="btn btn-ghost btn-sm" id="xjaPdf" title="Unduh daftar approval jurnal pengeluaran sebagai PDF (sesuai filter aktif)">${IC.download} PDF</button>
      <button class="btn btn-ghost btn-sm" id="xjaXls" title="Unduh daftar approval jurnal pengeluaran sebagai Excel (sesuai filter aktif)">${IC.download} Excel</button>
    </div>
    <div class="card" style="padding:14px 18px; margin-bottom:14px; display:flex; gap:14px; flex-wrap:wrap; align-items:flex-end">
      <div class="f-item" style="min-width:150px"><label for="xjaYear">Tahun</label>
        <select id="xjaYear"><option value="">Semua</option>
          ${years.map(y=>`<option ${st.year===y?'selected':''}>${y}</option>`).join('')}</select>
      </div>
      <div class="f-item" style="min-width:200px"><label for="xjaDept">Departemen</label>
        <select id="xjaDept"><option value="">Semua Departemen</option>
          ${depts.map(dp=>`<option ${st.dept===dp?'selected':''}>${esc(dp)}</option>`).join('')}</select>
      </div>
      <div class="f-item" style="min-width:160px"><label for="xjaType">Tipe Approval</label>
        <select id="xjaType"><option value="">Semua</option>
          ${XJA_TYPES.map(t=>`<option ${st.type===t?'selected':''}>${t}</option>`).join('')}</select>
      </div>
      <div class="f-item" style="min-width:150px"><label for="xjaStatus">Status</label>
        <select id="xjaStatus"><option value="">Semua</option>
          ${JA_STATUSES.map(s=>`<option ${st.status===s?'selected':''}>${s}</option>`).join('')}</select>
      </div>
      <div class="f-item" style="min-width:190px"><label for="xjaScope">Tampilkan</label>
        <select id="xjaScope">
          <option ${st.scope==='Perlu Persetujuan Saya'?'selected':''}>Perlu Persetujuan Saya</option>
          <option ${st.scope==='Semua Approval'?'selected':''}>Semua Approval</option>
        </select>
      </div>
      <button class="btn btn-ghost btn-sm" id="xjaReset" style="margin-bottom:2px">Reset</button>
    </div>
    <div class="card table-card">
      <div class="table-tools" style="padding:16px 18px 10px; display:flex; align-items:center; gap:12px; flex-wrap:wrap">
        <label style="font-size:12px; color:var(--muted)">Show
          <select class="mini" id="xjaPer">${[10,25,50,100].map(n=>`<option ${st.per===n?'selected':''}>${n}</option>`).join('')}</select> entries
        </label>
        <span class="bar-spacer"></span>
        <div class="search-wrap" style="max-width:260px">${IC.search}
          <input class="search-input" id="xjaQ" type="search" placeholder="kata kunci pencarian" value="${esc(st.q)}" aria-label="Cari approval jurnal pengeluaran">
        </div>
      </div>
      <div class="table-wrap">
        <table class="data bud-table">
          <thead><tr>
            <th>No. Referensi</th><th>Deskripsi</th><th style="text-align:right">Jumlah (Rp)</th>
            <th>Departemen</th><th style="text-align:center">Menyetujui</th>
            <th style="text-align:center">Status</th><th style="white-space:nowrap">Tgl Submit</th>
            <th style="width:200px; text-align:center">Aksi</th>
          </tr></thead>
          <tbody id="xjaBody"></tbody>
          <tfoot id="xjaFoot"></tfoot>
        </table>
      </div>
      <div class="table-foot" style="display:flex; align-items:center; gap:10px; flex-wrap:wrap">
        <span id="xjaInfo"></span><span class="bar-spacer"></span>
        <button class="btn btn-ghost btn-sm" id="xjaPrev">Previous</button>
        <div class="page-btns" id="xjaPages"></div>
        <button class="btn btn-ghost btn-sm" id="xjaNext">Next</button>
      </div>
    </div>`;
  $('#xjaYear').addEventListener('change', e=>{ st.year=e.target.value; st.page=1; drawExpenseJournalApproval(); });
  $('#xjaDept').addEventListener('change', e=>{ st.dept=e.target.value; st.page=1; drawExpenseJournalApproval(); });
  $('#xjaType').addEventListener('change', e=>{ st.type=e.target.value; st.page=1; drawExpenseJournalApproval(); });
  $('#xjaStatus').addEventListener('change', e=>{ st.status=e.target.value; st.page=1; drawExpenseJournalApproval(); });
  $('#xjaScope').addEventListener('change', e=>{ st.scope=e.target.value; st.page=1; drawExpenseJournalApproval(); });
  $('#xjaReset').addEventListener('click', ()=>{ Object.assign(st, {dept:'', type:'Pengeluaran', status:'', scope:'Semua Approval', q:'', page:1}); renderExpenseJournalApproval(); });
  $('#xjaQ').addEventListener('input', e=>{ st.q=e.target.value; st.page=1; drawExpenseJournalApproval(); });
  $('#xjaPer').addEventListener('change', e=>{ st.per=+e.target.value; st.page=1; drawExpenseJournalApproval(); });
  $('#xjaPrev').addEventListener('click', ()=>{ if(st.page>1){ st.page--; drawExpenseJournalApproval(); } });
  $('#xjaNext').addEventListener('click', ()=>{ st.page++; drawExpenseJournalApproval(); });
  $('#xjaPdf').addEventListener('click', exportExpenseJournalApprovalPdf);
  $('#xjaXls').addEventListener('click', exportExpenseJournalApprovalExcel);
  drawExpenseJournalApproval();
}

/* Jurnal pembayaran invoice yang menunggu approval — ikut tampil di Approval Jurnal Pengeluaran */
function payJournalApprovalRows(){
  return (S.data.ap_invoices||[]).filter(r=>r.payj_stage==='Diajukan Jurnal').map(r=>({
    id:'PJ'+r.id, payj_id:r.id, ref:'PAY-'+(r.form||r.number), type:'Pengeluaran',
    desc:`Pembayaran invoice ${r.number} — ${r.vendor||''}`.trim(),
    amount:apItemTotal(r), dept:r.department||null, needed:1, got:0,
    approver:r.payj_approver_name||null, status:'Menunggu', submit:r.payj_date||r.paid_date||r.date }));
}

function filteredExpenseJournalApprovals(){
  const st = S.xja, q = st.q.trim().toLowerCase();
  return [...payJournalApprovalRows(), ...(S.data.journal_approvals||[])
    .filter(a=>XJA_TYPES.includes(a.type))
    .map(a=>({ id:'JA'+a.id, jaId:a.id, ref:a.ref, type:a.type, desc:a.desc,
      amount:+a.amount, dept:a.department, needed:a.needed||1, got:a.got||0,
      approver:a.approver, status:a.status, submit:a.submit_date, adv_id:a.adv_id, stl_id:a.stl_id, exp_id:a.exp_id, ap_id:a.ap_id }))]
    .filter(r=>{
      if((r.adv_id||r.stl_id||r.exp_id||r.ap_id) && r.status!=='Menunggu') return false;   // jurnal yang sudah diputus keluar dari antrean
      if(st.dept && (r.dept||'')!==st.dept) return false;
      if(st.type && r.type!==st.type) return false;
      if(st.status && r.status!==st.status) return false;
      if(st.scope==='Perlu Persetujuan Saya' && r.status!=='Menunggu') return false;
      if(q && ![r.ref, r.desc, r.dept, r.type, r.status, r.approver].some(v=>(v||'').toLowerCase().includes(q))) return false;
      return true;
    }).sort((a,b)=>{
      const rank = s => s==='Menunggu'?0 : s==='Ditolak'?1 : 2;
      return rank(a.status)-rank(b.status) || (b.submit||'').localeCompare(a.submit||'');
    });
}

function drawExpenseJournalApproval(){
  const st = S.xja, rows = filteredExpenseJournalApprovals();
  const totalPages = Math.max(1, Math.ceil(rows.length/st.per));
  st.page = Math.min(st.page, totalPages);
  const slice = rows.slice((st.page-1)*st.per, st.page*st.per);
  $('#xjaBody').innerHTML = slice.length ? slice.map(r=>{
    const waiting = r.status==='Menunggu';
    return `
    <tr>
      <td style="white-space:nowrap; font-weight:700">${esc(r.ref)}</td>
      <td><div style="max-width:280px">${esc(r.desc||'—')}</div><div class="no">${esc(r.type)}</div></td>
      <td style="text-align:right; white-space:nowrap; font-weight:700">${fmtN(r.amount)}</td>
      <td class="muted">${esc(r.dept||'—')}</td>
      <td style="text-align:center; white-space:nowrap">${r.got}/${r.needed}</td>
      <td style="text-align:center">${jaStatusChip(r.status)}</td>
      <td style="white-space:nowrap">${r.submit?fmtD(r.submit):'—'}</td>
      <td class="row-act" style="text-align:center">
        <button class="icon-btn xja-view" data-id="${r.id}" title="Lihat" aria-label="Lihat detail">${IC.eye}</button>
        ${waiting?`
        <button class="btn btn-sm xja-ok" data-id="${r.id}" style="background:#22C55E;color:#fff;padding:5px 10px" ${(hasPerm('manage_expense')||hasPerm('approve_expense_journal'))?'':'disabled'}>Disetujui</button>
        <button class="btn btn-sm xja-no" data-id="${r.id}" style="background:#EF4444;color:#fff;padding:5px 10px" ${(hasPerm('manage_expense')||hasPerm('approve_expense_journal'))?'':'disabled'}>Ditolak</button>`:''}
        ${r.payj_id ? '' : `<button class="icon-btn danger xja-del" data-id="${r.id}" title="Hapus" aria-label="Hapus" ${(hasPerm('manage_expense')||hasPerm('delete_expense'))?'':'disabled'}>${IC.trash}</button>`}
      </td>
    </tr>`;}).join('') : `<tr><td colspan="8" style="text-align:center;padding:34px;color:var(--muted)">No data available in table</td></tr>`;
  const tot = rows.reduce((s,r)=>s+r.amount,0);
  $('#xjaFoot').innerHTML = rows.length ? `
    <tr class="bud-total">
      <td></td><td style="text-align:right; font-weight:800">TOTAL</td>
      <td style="text-align:right; font-weight:800">${fmtN(tot)}</td>
      <td></td><td></td><td></td><td></td><td></td>
    </tr>` : '';
  $('#xjaInfo').textContent = rows.length
    ? `Showing ${(st.page-1)*st.per+1} to ${Math.min(st.page*st.per, rows.length)} of ${rows.length} entries`
    : 'Showing 0 to 0 of 0 entries';
  const nums = [];
  for(let n=1; n<=totalPages; n++){
    if(n===1 || n===totalPages || Math.abs(n-st.page)<=2) nums.push(n);
    else if(nums[nums.length-1]!=='…') nums.push('…');
  }
  $('#xjaPages').innerHTML = nums.map(n=>n==='…'
    ? `<span class="page-ellipsis">…</span>`
    : `<button class="page-num ${n===st.page?'on':''}" data-p="${n}">${n}</button>`).join('');
  $$('#xjaPages .page-num').forEach(b=>b.addEventListener('click', ()=>{ st.page=+b.dataset.p; drawExpenseJournalApproval(); }));
  $('#xjaPrev').disabled = st.page<=1;
  $('#xjaNext').disabled = st.page>=totalPages;
  const find = id => String(id).startsWith('PJ')
    ? filteredExpenseJournalApprovals().find(r=>r.id===id)          // jurnal pembayaran invoice
    : (S.data.journal_approvals||[]).find(a=>('JA'+a.id)===id);
  $$('.xja-view').forEach(b=>b.addEventListener('click', ()=>openJournalApprovalDetail(find(b.dataset.id))));
  $$('.xja-ok').forEach(b=>b.addEventListener('click', async ()=>{ await decideJournalApproval(find(b.dataset.id), true); drawExpenseJournalApproval(); }));
  $$('.xja-no').forEach(b=>b.addEventListener('click', async ()=>{ await decideJournalApproval(find(b.dataset.id), false); drawExpenseJournalApproval(); }));
  $$('.xja-del').forEach(b=>b.addEventListener('click', async ()=>{ await deleteJournalApproval(find(b.dataset.id)); drawExpenseJournalApproval(); }));
}

/* ---------- Export Approval Jurnal Pengeluaran ---------- */
function expenseJApprovalFilterText(){
  const st = S.xja;
  return [st.year&&`Tahun: ${st.year}`, st.dept&&`Departemen: ${st.dept}`,
    st.type&&`Tipe: ${st.type}`, st.status&&`Status: ${st.status}`,
    st.scope&&`Tampilkan: ${st.scope}`, st.q.trim()&&`Kata kunci: "${st.q.trim()}"`].filter(Boolean).join('  ·  ');
}

function exportExpenseJournalApprovalExcel(){
  if(!libsReady('xlsx')) return;
  const rows = filteredExpenseJournalApprovals();
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.map((r,i)=>({
    'No':i+1, 'No. Referensi':r.ref, 'Tipe Approval':r.type, 'Deskripsi':r.desc||'-',
    'Jumlah (Rp)':Math.round(r.amount), 'Departemen':r.dept||'-',
    'Menyetujui':`${r.got}/${r.needed}`, 'Status':r.status,
    'Penyetuju':r.approver||'-', 'Tgl Submit':r.submit||'-'
  }))), 'Approval Jurnal Pengeluaran');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Info':'Filter Aktif','Nilai':expenseJApprovalFilterText()||'Tidak ada'},
    {'Info':'Jumlah Entry','Nilai':rows.length},
    {'Info':'Menunggu','Nilai':rows.filter(r=>r.status==='Menunggu').length},
    {'Info':'Sudah Dijurnal','Nilai':rows.filter(r=>r.status==='Sudah Dijurnal').length},
    {'Info':'Ditolak','Nilai':rows.filter(r=>r.status==='Ditolak').length},
    {'Info':'Total Jumlah','Nilai':Math.round(rows.reduce((s,r)=>s+r.amount,0))},
    {'Info':'Tanggal Export','Nilai':TODAY.toLocaleDateString('id-ID')}
  ]), 'Info Export');
  XLSX.writeFile(wb, `ecclivion-approval-jurnal-pengeluaran-${today8()}.xlsx`);
  toast(`Excel approval jurnal pengeluaran (${rows.length} entry) berhasil diunduh`);
}

function exportExpenseJournalApprovalPdf(){
  if(!libsReady('pdf')) return;
  const rows = filteredExpenseJournalApprovals(), filt = expenseJApprovalFilterText();
  const nWait = rows.filter(r=>r.status==='Menunggu').length;
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Approval Jurnal Pengeluaran',
    `${rows.length} entry · ${nWait} menunggu persetujuan · ${TODAY.toLocaleDateString('id-ID')}`);
  if(filt){ doc.setFont('helvetica','italic'); doc.setFontSize(8.5); doc.setTextColor(122,82,0);
    doc.text(`Filter aktif — ${filt}`, 28, y); y += 14; }
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['No. Referensi','Tipe','Deskripsi','Jumlah (Rp)','Departemen','Menyetujui','Status','Tgl Submit']],
    body: rows.map(r=>[r.ref, r.type, r.desc||'—', fmtN(r.amount), r.dept||'—',
      `${r.got}/${r.needed}`, r.status, r.submit?fmtD(r.submit):'—']),
    columnStyles:{0:{cellWidth:90, fontStyle:'bold'}, 1:{cellWidth:64}, 3:{halign:'right', cellWidth:74},
      5:{halign:'center', cellWidth:56}, 6:{cellWidth:78}, 7:{cellWidth:62}},
    didParseCell: d => {
      if(d.section==='body' && d.column.index===6){
        const s = rows[d.row.index].status;
        d.cell.styles.textColor = s==='Sudah Dijurnal' ? [21,140,90] : s==='Ditolak' ? [200,52,52] : [176,120,0];
        d.cell.styles.fontStyle = 'bold';
      }
    }
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-approval-jurnal-pengeluaran-${today8()}.pdf`);
  toast(`PDF approval jurnal pengeluaran (${rows.length} entry) berhasil diunduh`);
}

/* ---------- Proses Approval dari Jurnal Utang ---------- */
/* Modal approval jurnal utang (dari penagihan) */
function openApJournalApprove(inv, ja, mode){
  if(!inv) return;
  const view = (mode==='view');
  const posted = inv.status==='Sudah Dijurnal';
  const total = apItemTotal(inv);
  const defDate = inv.journal_approved_date || inv.journal_date || inv.approved_date || isoToday();
  const approverName = inv.journal_approver_name || (ja && ja.approvers && ja.approvers[0] && ja.approvers[0].name) || CURRENT_USER;
  const nmOf = c => (coaByCode(c)||{}).name || budgetActName(c) || '';
  /* Baris jurnal mengikuti yang dipilih saat draft jurnal dibuat/diajukan,
     bukan disusun ulang dari field lain (mis. akun bank). */
  const jrLines = (inv.journal_lines && inv.journal_lines.length)
    ? inv.journal_lines.map(l=>({code:l.code, side:l.side, amount:+l.amount||0}))
    : [{code:apDebitCoa(inv), side:'D', amount:total},
       {code:(coaByCode(inv.payable_acc)?inv.payable_acc:''), side:'K', amount:total}];
  const jrTotD = jrLines.filter(l=>l.side==='D').reduce((a,l)=>a+l.amount,0);
  const jrTotK = jrLines.filter(l=>l.side==='K').reduce((a,l)=>a+l.amount,0);
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Approval jurnal utang" style="max-width:880px">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">📄</div>
        <div><h2>Detail Jurnal Utang</h2><div class="mh-sub">${esc(inv.number)} · ${esc(inv.vendor||'')}</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="detail-grid">
          ${dItem('No Jurnal', `<b>${esc(inv.number)}</b>`)}
          ${dItem('Modul', 'Pengeluaran Dari Penagihan')}
          ${dItem('Tanggal Jurnal', fmtD(inv.journal_date||inv.approved_date||inv.date))}
          ${dItem('Status Posting', postingChip(posted?'Posted':'Draft'))}
          ${dItem('Status Approval', xpStatusChip(posted?'Approved':'Pending'))}
          ${dItem('Total', `<b>${fmtRp(jrTotD||total)}</b>`)}
          ${dItem('Vendor', esc(inv.vendor||'—'))}
          ${dItem('Departemen', esc(inv.department||'—'))}
          ${dItem('Keterangan', esc(inv.desc||`Tagihan ${inv.vendor||''}`.trim()||'—'), true)}
        </div>
        <div class="detail-sect">Baris Jurnal</div>
        <div class="table-wrap"><table class="data mini-table">
          <thead><tr><th style="width:150px">Akun</th><th>Nama Akun</th><th style="text-align:right">Debit</th><th style="text-align:right">Kredit</th></tr></thead>
          <tbody>${jrLines.map(l=>`
            <tr><td><b>${esc(l.code||'—')}</b></td><td class="muted">${esc(nmOf(l.code))}</td>
              <td style="text-align:right;${l.side==='D'?'font-weight:700;color:#0E8A60':''}">${l.side==='D'?fmtRp(l.amount):fmtRp(0)}</td>
              <td style="text-align:right;${l.side==='K'?'font-weight:700;color:#C23333':''}">${l.side==='K'?fmtRp(l.amount):fmtRp(0)}</td></tr>`).join('')}
          </tbody>
          <tfoot><tr class="bud-total"><td colspan="2" style="text-align:right;font-weight:800">Total</td>
            <td style="text-align:right;font-weight:800">${fmtRp(jrTotD)}</td>
            <td style="text-align:right;font-weight:800">${fmtRp(jrTotK)}</td></tr></tfoot>
        </table></div>
        <div class="detail-sect">Persetujuan Jurnal</div>
        <div class="form-grid" style="grid-template-columns:1fr 1fr; gap:14px 18px">
          <div class="f-item"><label for="ujAprDate">Tanggal Disetujui ${view?'':'<span class="req">*</span>'}</label>
            ${view ? `<input value="${inv.journal_approved_date?fmtD(inv.journal_approved_date):'—'}" readonly style="background:#F3F5F9">`
                   : `<input type="date" id="ujAprDate" value="${esc(jrClamp(defDate, inv.approved_date))}" ${jrMin(inv.approved_date)}>${jrHint(inv.approved_date)}`}</div>
          <div class="f-item"><label${view?'':' for="ujApvUser"'}>Disetujui Oleh ${view?'':'<span class="req">*</span>'}</label>
            ${view ? `<input value="${esc(approverName)}" readonly style="background:#F3F5F9;font-weight:600">`
                   : `<select id="ujApvUser">${approverOptions(inv.journal_approver_id)}</select>
                      <div class="f-hint">Nama ini tercatat sebagai penyetuju jurnal utang.</div>`}</div>
        </div>
      </div>
      <div class="modal-foot"><span style="flex:1"></span>
        ${view ? `<button class="btn btn-ghost" id="ujAprCancel">Tutup</button>`
        : `<button class="btn btn-ghost" id="ujAprCancel">Batal</button>
           <button class="btn btn-danger" id="ujAprNo">Ditolak</button>
           <button class="btn btn-blue" id="ujAprYes" style="background:#22C55E;border-color:#22C55E">Ya, Disetujui</button>`}
      </div>
    </div>`);
  box.el.querySelector('#ujAprCancel').addEventListener('click', box.close);
  box.el.querySelector('#ujAprYes')?.addEventListener('click', async ev=>{
    const tgl = box.el.querySelector('#ujAprDate').value;
    if(!tgl){ Swal.fire('Tanggal Disetujui wajib diisi.'); return; }
    if(!guardJournalAfterApproval(tgl, inv.approved_date, 'jurnal utang')) return;
    const selU = box.el.querySelector('#ujApvUser');
    const uApv = (S.data.app_users||[]).find(x=>String(x.id)===String(selU && selU.value));
    if(selU && !uApv){ Swal.fire('Pilih user yang menyetujui.'); return; }
    if(uApv){ inv.journal_approver_name = (uApv.full_name||uApv.username); inv.journal_approver_id = uApv.id; }
    ev.target.disabled = true;
    const prev = {status:inv.status, journal_approved_date:inv.journal_approved_date};
    inv.status = 'Sudah Dijurnal'; inv.journal_approved_date = tgl;
    if(!inv.journal_approver_name) inv.journal_approver_name = approverName;
    if(ja){ ja.got = ja.needed||1; ja.status='Sudah Dijurnal'; ja.approver=CURRENT_USER;
      if((ja.approvers||[])[0]){ ja.approvers[0].status='approved'; ja.approvers[0].at=tgl; }
      try{ await apiJApprovalSave(mapJA(ja)); }catch(_){} }
    try{ await apiApSave(mapAp(inv)); toast('Jurnal utang disetujui & diposting');
      box.close(); if($('#xjaBody')) drawExpenseJournalApproval(); if($('#ujBody')) drawPayableJournal(); }
    catch(err){ Object.assign(inv, prev); ev.target.disabled=false; Swal.fire(err.message); }
  });
  box.el.querySelector('#ujAprNo')?.addEventListener('click', async ()=>{
    const reason = prompt('Alasan penolakan (opsional):',''); if(reason===null) return;
    inv.status = 'Draft Jurnal'; inv.journal_reject_reason = reason||null; inv.journal_approver_name = null;
    if(ja){ ja.status='Ditolak'; ja.reject_reason=reason||null; ja.approver=CURRENT_USER; try{ await apiJApprovalSave(mapJA(ja)); }catch(_){} }
    try{ await apiApSave(mapAp(inv)); toast('Jurnal utang ditolak — status kembali Draft dan akun dapat diubah'); box.close();
      if($('#xjaBody')) drawExpenseJournalApproval(); if($('#ujBody')) drawPayableJournal(); }
    catch(err){ Swal.fire(err.message); }
  });
}

/* Ajukan draft jurnal utang untuk approval — pilih user approver */
function submitPayableForApproval(e){
  if(!e) return;
  if(!hasPerm('manage_journal') && !hasPerm('manage_expense')){
    Swal.fire('Anda tidak memiliki izin untuk mengajukan approval jurnal utang.');
    return;
  }
  const inv = (S.data.ap_invoices||[]).find(x=>x.id===e.srcId);
  if((S.data.journal_approvals||[]).some(a=>a.ref===e.no && a.status==='Menunggu')){
    toast('Jurnal ini sudah diajukan untuk approval'); return; }
  const users = (S.data.app_users||[]);
  if(!users.length){ Swal.fire('Belum ada pengguna di User Management untuk dipilih sebagai approver.'); return; }
  const lines = (e.lines && e.lines.length) ? e.lines
    : [{code:e.debit.code, side:'D', amount:e.amount}, {code:e.credit.code, side:'K', amount:e.amount}];
  const totD = lines.filter(l=>l.side==='D').reduce((a,l)=>a+l.amount,0);
  const totK = lines.filter(l=>l.side==='K').reduce((a,l)=>a+l.amount,0);
  const nmOf = c => (coaByCode(c)||{}).name || budgetActName(c) || '';
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Ajukan jurnal utang untuk approval" style="max-width:880px">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">📄</div>
        <div><h2>Detail Jurnal Utang</h2><div class="mh-sub">Pengajuan approval jurnal utang · ${esc(e.no)}</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="detail-grid">
          ${dItem('No Jurnal', `<b>${esc(e.no)}</b>`)}
          ${dItem('Modul', esc(e.modul||'Pengeluaran Dari Penagihan'))}
          ${dItem('Tanggal', fmtD(e.date))}
          ${dItem('Status Posting', postingChip('Draft'))}
          ${dItem('Status Approval', xpStatusChip('Pending'))}
          ${dItem('Total', `<b>${fmtRp(e.amount)}</b>`)}
          ${dItem('Vendor', esc((inv&&inv.vendor)||'—'))}
          ${dItem('Departemen', esc((inv&&inv.department)||'—'))}
          ${dItem('Keterangan', esc(e.keterangan||'—'), true)}
        </div>
        <div class="detail-sect">Baris Jurnal</div>
        <div class="table-wrap"><table class="data mini-table">
          <thead><tr><th style="width:150px">Akun</th><th>Nama Akun</th><th style="text-align:right">Debit</th><th style="text-align:right">Kredit</th></tr></thead>
          <tbody>${lines.map(l=>`<tr>
            <td><b>${esc(l.code||'—')}</b></td><td class="muted">${esc(nmOf(l.code))}</td>
            <td style="text-align:right;${l.side==='D'?'font-weight:700;color:#0E8A60':''}">${l.side==='D'?fmtRp(l.amount):fmtRp(0)}</td>
            <td style="text-align:right;${l.side==='K'?'font-weight:700;color:#C23333':''}">${l.side==='K'?fmtRp(l.amount):fmtRp(0)}</td></tr>`).join('')}</tbody>
          <tfoot><tr class="bud-total"><td colspan="2" style="text-align:right;font-weight:800">Total</td>
            <td style="text-align:right;font-weight:800">${fmtRp(totD)}</td>
            <td style="text-align:right;font-weight:800">${fmtRp(totK)}</td></tr></tfoot>
        </table></div>
        <div class="detail-sect">Pengajuan Approval</div>
        <div class="form-grid" style="grid-template-columns:1fr; gap:14px 18px">
          <div class="f-item"><label for="ujApvUser">Nama User yang melakukan Approval <span class="req">*</span></label>
            <select id="ujApvUser">${users.map(u=>`<option value="${u.id}" ${((inv&&inv.approver_name)===(u.full_name||u.username))?'selected':''}>${esc((u.full_name||u.username)+(u.email?' ('+u.email+')':''))}</option>`).join('')}</select>
            <div class="f-hint">Jurnal akan dikirim ke user ini di menu Approval Jurnal Pengeluaran.</div></div>
        </div>
      </div>
      <div class="modal-foot"><span style="flex:1"></span>
        <button class="btn btn-ghost" id="ujApvCancel">Batal</button>
        <button class="btn btn-blue" id="ujApvOk">Ajukan Approval</button></div>
    </div>`);
  box.el.querySelector('#ujApvCancel').addEventListener('click', box.close);
  box.el.querySelector('#ujApvOk').addEventListener('click', async ev=>{
    const u = users.find(x=>x.id===+box.el.querySelector('#ujApvUser').value);
    if(!u){ Swal.fire('Pilih user approver.'); return; }
    ev.target.disabled = true;
    const jaId = Math.max(0, ...((S.data.journal_approvals||[]).map(x=>x.id||0))) + 1;
    const rec = { id:jaId, ref:e.no, type:'Utang', desc:e.keterangan||`Jurnal utang ${e.no}`,
      amount:e.amount, department:(inv&&inv.department)||null, needed:1, got:0, approver:null,
      status:'Menunggu', submit_date:isoToday(), jdate:e.date, reject_reason:null, ap_id:e.srcId,
      approvers:[{ id:u.id, name:(u.full_name||u.username), email:u.email||'', status:'Menunggu', at:null, note:'' }] };
    const prev = inv ? {status:inv.status, journal_approver_name:inv.journal_approver_name} : null;
    if(inv){ inv.status = 'Diajukan Jurnal'; inv.journal_approver_name = (u.full_name||u.username); }
    try{
      const jres = await apiJApprovalAdd(rec); if(jres && jres.id) rec.id = jres.id;
      (S.data.journal_approvals ||= []).push(rec);
      if(inv) await apiApSave(mapAp(inv));
      toast(`Jurnal utang diajukan ke ${u.full_name||u.username} — masuk ke Approval Jurnal Pengeluaran`);
      box.close(); if($('#ujBody')) drawPayableJournal(); location.hash = '#/approval-jurnal-pengeluaran';
    }catch(err){ if(inv&&prev) Object.assign(inv, prev); ev.target.disabled=false; Swal.fire(err.message); }
  });
}
