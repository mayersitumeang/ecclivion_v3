/* ============================================================
   APPROVAL JURNAL (persetujuan jurnal lintas modul, bertingkat)
   ============================================================ */
const JA_TYPES = ['Penerimaan','Piutang','Pengeluaran','Utang'];
const JA_STATUSES = ['Menunggu','Sudah Dijurnal','Ditolak'];
const apiJApprovalAdd  = r => apiCall('/api/journal-approvals','POST',r);
const apiJApprovalSave = r => apiCall(`/api/journal-approvals/${r.id}`,'PUT',r);
const apiJApprovalDel  = id => apiCall(`/api/journal-approvals/${id}`,'DELETE');

const jaStatusChip = st => st==='Sudah Dijurnal'
  ? `<span class="chip up">Sudah Dijurnal</span>`
  : st==='Ditolak' ? `<span class="chip down">Ditolak</span>`
  : `<span class="chip" style="background:#FFE9C7;color:#B07800">Menunggu</span>`;

/* Sumber jurnal turunan (Jurnal Penerimaan + Jurnal Piutang) sebagai baris approval,
   digabung dengan pengajuan eksplisit di journal_approvals. */
function journalApprovalRows(){
  const rows = [];
  (S.data.journal_approvals||[]).forEach(a=>{
    const cur = (a.approvers||[]).find(x=>x.status==='Menunggu') || null;
    rows.push({ id:'JA'+a.id, jaId:a.id, ref:a.ref, type:a.type, desc:a.desc,
      amount:+a.amount, dept:a.department, needed:a.needed||1, got:a.got||0,
      approver:a.approver, status:a.status, submit:a.submit_date,
      jdate:a.jdate||a.submit_date, curApprover:cur, src:'explicit' });
  });
  return rows;
}

function renderJournalApproval(){
  const years = fiscalYearList();
  S.jApp = S.jApp || {year: '', dept:'', type:'', status:'', scope:'Semua Approval', q:'', per:10, page:1};
  const st = S.jApp;
  const depts = [...new Set((S.data.journal_approvals||[]).map(a=>a.department).filter(Boolean))].sort();
  $('#content').innerHTML = `
    <div class="bud-pills">
      <span class="bar-spacer"></span>
      <button class="btn btn-ghost btn-sm" id="jaPdf" title="Unduh daftar approval jurnal sebagai PDF (sesuai filter aktif)">${IC.download} PDF</button>
      <button class="btn btn-ghost btn-sm" id="jaXls" title="Unduh daftar approval jurnal sebagai Excel (sesuai filter aktif)">${IC.download} Excel</button>
    </div>
    <div class="card" style="padding:14px 18px; margin-bottom:14px; display:flex; gap:14px; flex-wrap:wrap; align-items:flex-end">
      <div class="f-item" style="min-width:130px"><label for="jaYear">Tahun</label>
        <select id="jaYear"><option value="">Semua</option>
          ${years.map(y=>`<option ${st.year===y?'selected':''}>${y}</option>`).join('')}</select>
      </div>
      <div class="f-item" style="min-width:200px"><label for="jaDept">Departemen</label>
        <select id="jaDept"><option value="">Semua Departemen</option>
          ${depts.map(dp=>`<option ${st.dept===dp?'selected':''}>${esc(dp)}</option>`).join('')}</select>
      </div>
      <div class="f-item" style="min-width:160px"><label for="jaType">Tipe Approval</label>
        <select id="jaType"><option value="">Semua</option>
          ${JA_TYPES.map(t=>`<option ${st.type===t?'selected':''}>${t}</option>`).join('')}</select>
      </div>
      <div class="f-item" style="min-width:150px"><label for="jaStatus">Status</label>
        <select id="jaStatus"><option value="">Semua</option>
          ${JA_STATUSES.map(s=>`<option ${st.status===s?'selected':''}>${s}</option>`).join('')}</select>
      </div>
      <div class="f-item" style="min-width:190px"><label for="jaScope">Tampilkan</label>
        <select id="jaScope">
          <option ${st.scope==='Perlu Persetujuan Saya'?'selected':''}>Perlu Persetujuan Saya</option>
          <option ${st.scope==='Semua Approval'?'selected':''}>Semua Approval</option>
        </select>
      </div>
      <button class="btn btn-ghost btn-sm" id="jaReset" style="margin-bottom:2px">Reset</button>
    </div>
    <div class="card table-card">
      <div class="table-tools" style="padding:16px 18px 10px; display:flex; align-items:center; gap:12px; flex-wrap:wrap">
        <label style="font-size:12px; color:var(--muted)">Show
          <select class="mini" id="jaPer">${[10,25,50,100].map(n=>`<option ${st.per===n?'selected':''}>${n}</option>`).join('')}</select> entries
        </label>
        <span class="bar-spacer"></span>
        <div class="search-wrap" style="max-width:260px">${IC.search}
          <input class="search-input" id="jaQ" type="search" placeholder="kata kunci pencarian" value="${esc(st.q)}" aria-label="Cari approval jurnal">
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
          <tbody id="jaBody"></tbody>
          <tfoot id="jaFoot"></tfoot>
        </table>
      </div>
      <div class="table-foot" style="display:flex; align-items:center; gap:10px; flex-wrap:wrap">
        <span id="jaInfo"></span><span class="bar-spacer"></span>
        <button class="btn btn-ghost btn-sm" id="jaPrev">Previous</button>
        <div class="page-btns" id="jaPages"></div>
        <button class="btn btn-ghost btn-sm" id="jaNext">Next</button>
      </div>
    </div>`;
  $('#jaYear').addEventListener('change', e=>{ st.year=e.target.value; st.page=1; drawJournalApproval(); });
  $('#jaDept').addEventListener('change', e=>{ st.dept=e.target.value; st.page=1; drawJournalApproval(); });
  $('#jaType').addEventListener('change', e=>{ st.type=e.target.value; st.page=1; drawJournalApproval(); });
  $('#jaStatus').addEventListener('change', e=>{ st.status=e.target.value; st.page=1; drawJournalApproval(); });
  $('#jaScope').addEventListener('change', e=>{ st.scope=e.target.value; st.page=1; drawJournalApproval(); });
  $('#jaReset').addEventListener('click', ()=>{ Object.assign(st, {dept:'', type:'', status:'', scope:'Semua Approval', q:'', page:1}); renderJournalApproval(); });
  $('#jaQ').addEventListener('input', e=>{ st.q=e.target.value; st.page=1; drawJournalApproval(); });
  $('#jaPer').addEventListener('change', e=>{ st.per=+e.target.value; st.page=1; drawJournalApproval(); });
  $('#jaPrev').addEventListener('click', ()=>{ if(st.page>1){ st.page--; drawJournalApproval(); } });
  $('#jaNext').addEventListener('click', ()=>{ st.page++; drawJournalApproval(); });
  $('#jaPdf').addEventListener('click', exportJournalApprovalPdf);
  $('#jaXls').addEventListener('click', exportJournalApprovalExcel);
  drawJournalApproval();
}

function filteredJournalApprovals(){
  const st = S.jApp, q = st.q.trim().toLowerCase();
  const me = (S.auth && (S.auth.email||'').toLowerCase()) || '';
  const meName = (S.auth && (S.auth.full_name||S.auth.username||'')).toLowerCase();
  return journalApprovalRows().filter(r=>{
    const refDate = r.jdate || r.submit;   // ikuti tanggal transaksi jurnal, bukan tanggal submit
    if(st.year && (!refDate || fiscalYearOf(refDate)!==fiscalNorm(st.year))) return false;
    if(st.dept && (r.dept||'')!==st.dept) return false;
    if(st.type && r.type!==st.type) return false;
    if(st.status && r.status!==st.status) return false;
    if(st.scope==='Perlu Persetujuan Saya'){
      if(r.status!=='Menunggu') return false;
      // hanya tampilkan yang approver aktifnya adalah user yang login (bila ada rantai approver)
      if(r.curApprover){
        const ca = r.curApprover;
        const match = (ca.email||'').toLowerCase()===me || (ca.name||'').toLowerCase()===meName;
        if(!match) return false;
      }
    }
    if(q && ![r.ref, r.desc, r.dept, r.type, r.status, r.approver].some(v=>(v||'').toLowerCase().includes(q))) return false;
    return true;
  }).sort((a,b)=>{
    const rank = s => s==='Menunggu'?0 : s==='Ditolak'?1 : 2;
    return rank(a.status)-rank(b.status) || (b.submit||'').localeCompare(a.submit||'');
  });
}

function drawJournalApproval(){
  const st = S.jApp, rows = filteredJournalApprovals();
  const totalPages = Math.max(1, Math.ceil(rows.length/st.per));
  st.page = Math.min(st.page, totalPages);
  const slice = rows.slice((st.page-1)*st.per, st.page*st.per);
  $('#jaBody').innerHTML = slice.length ? slice.map(r=>{
    const waiting = r.status==='Menunggu';
    return `
    <tr>
      <td style="white-space:nowrap; font-weight:700">${esc(r.ref)}</td>
      <td><div style="max-width:280px">${esc(r.desc||'—')}</div>
        <div class="no">${esc(r.type)}</div></td>
      <td style="text-align:right; white-space:nowrap; font-weight:700">${fmtN(r.amount)}</td>
      <td class="muted">${esc(r.dept||'—')}</td>
      <td style="text-align:center; white-space:nowrap">${r.got}/${r.needed}</td>
      <td style="text-align:center">${jaStatusChip(r.status)}</td>
      <td style="white-space:nowrap">${r.submit?fmtD(r.submit):'—'}</td>
      <td class="row-act" style="text-align:center">
        <button class="icon-btn ja-view" data-id="${r.id}" title="Lihat" aria-label="Lihat detail">${IC.eye}</button>
        ${waiting?`
        <button class="btn btn-sm ja-ok" data-id="${r.id}" style="background:#22C55E;color:#fff;padding:5px 10px" ${(hasPerm('manage_receipt')||hasPerm('approve_receipt_journal'))?'':'disabled'}>✓ Setujui</button>
        <button class="btn btn-sm ja-no" data-id="${r.id}" style="background:#EF4444;color:#fff;padding:5px 10px" ${(hasPerm('manage_receipt')||hasPerm('approve_receipt_journal'))?'':'disabled'}>✕ Tolak</button>`:''}
        <button class="icon-btn danger ja-del" data-id="${r.id}" title="Hapus" aria-label="Hapus" ${(hasPerm('manage_receipt')||hasPerm('delete_receipt'))?'':'disabled'}>${IC.trash}</button>
      </td>
    </tr>`;}).join('') : `<tr><td colspan="8" style="text-align:center;padding:34px;color:var(--muted)">Tidak ada data yang tersedia pada tabel ini</td></tr>`;
  const tot = rows.reduce((s,r)=>s+r.amount,0);
  $('#jaFoot').innerHTML = rows.length ? `
    <tr class="bud-total">
      <td></td><td style="text-align:right; font-weight:800">TOTAL</td>
      <td style="text-align:right; font-weight:800">${fmtN(tot)}</td>
      <td></td><td></td><td></td><td></td><td></td>
    </tr>` : '';
  $('#jaInfo').textContent = rows.length
    ? `Showing ${(st.page-1)*st.per+1} to ${Math.min(st.page*st.per, rows.length)} of ${rows.length} entries`
    : 'Showing 0 to 0 of 0 entries';
  const nums = [];
  for(let n=1; n<=totalPages; n++){
    if(n===1 || n===totalPages || Math.abs(n-st.page)<=2) nums.push(n);
    else if(nums[nums.length-1]!=='…') nums.push('…');
  }
  $('#jaPages').innerHTML = nums.map(n=>n==='…'
    ? `<span class="page-ellipsis">…</span>`
    : `<button class="page-num ${n===st.page?'on':''}" data-p="${n}">${n}</button>`).join('');
  $$('#jaPages .page-num').forEach(b=>b.addEventListener('click', ()=>{ st.page=+b.dataset.p; drawJournalApproval(); }));
  $('#jaPrev').disabled = st.page<=1;
  $('#jaNext').disabled = st.page>=totalPages;
  const find = id => String(id).startsWith('PJ')
    ? filteredExpenseJournalApprovals().find(r=>r.id===id)          // baris jurnal pembayaran invoice
    : (S.data.journal_approvals||[]).find(a=>('JA'+a.id)===id);
  $$('.ja-view').forEach(b=>b.addEventListener('click', ()=>openJournalApprovalDetail(find(b.dataset.id))));
  $$('.ja-ok').forEach(b=>b.addEventListener('click', ()=>{
    if(!hasPerm('manage_receipt') && !hasPerm('approve_receipt_journal')){ Swal.fire('Anda tidak memiliki izin untuk menyetujui jurnal.'); return; }
    decideJournalApproval(find(b.dataset.id), true);
  }));
  $$('.ja-no').forEach(b=>b.addEventListener('click', ()=>{
    if(!hasPerm('manage_receipt') && !hasPerm('approve_receipt_journal')){ Swal.fire('Anda tidak memiliki izin untuk menolak jurnal.'); return; }
    decideJournalApproval(find(b.dataset.id), false);
  }));
  $$('.ja-del').forEach(b=>b.addEventListener('click', ()=>{
    if(!hasPerm('manage_receipt') && !hasPerm('delete_receipt')){ Swal.fire('Anda tidak memiliki izin untuk menghapus pengajuan jurnal.'); return; }
    deleteJournalApproval(find(b.dataset.id));
  }));
}

/* Prosedur bertingkat: satu persetujuan menambah got; bila got>=needed -> Sudah Dijurnal */
/* Redraw tabel approval jurnal yang sedang tampil (Penerimaan atau Pengeluaran) */
function redrawJournalApprovalTable(){
  if(document.querySelector('#jaBody')) drawJournalApproval();
  if(document.querySelector('#xjaBody')) drawExpenseJournalApproval();
}
async function decideJournalApproval(a, ok){
  if(a && a.payj_id){   // jurnal pembayaran invoice
    const inv=(S.data.ap_invoices||[]).find(x=>x.id===a.payj_id);
    if(!inv) return;
    if(ok){ openApPayJournalModal(inv,'approve'); return; }
    const reason = prompt(`Alasan penolakan ${a.ref} (opsional):`,''); if(reason===null) return;
    inv.payj_stage='Draft Jurnal'; inv.payj_approver_name=null;
    try{ await apiApSave(mapAp(inv)); toast('Jurnal pembayaran ditolak — kembali ke Draft'); redrawJournalApprovalTable(); }
    catch(err){ Swal.fire(err.message); }
    return;
  }
  if(!a || a.status!=='Menunggu') return;
  if(a.rj_id){   // jurnal penerimaan (tunai & penagihan): tampilkan Modal Jurnal Penerimaan
    const j = rjById(a.rj_id);
    if(ok){ if(j) openReceiptJournalDetail(j, 'approve', a); else openApprovalStepConfirm(a); }
    else rejectReceiptApproval(a);
    return;
  }
  if(a.pj_id){   // jurnal piutang
    const j = pjById(a.pj_id);
    if(ok){ if(j) openReceiptJournalDetail(j, 'approve', a); else openApprovalStepConfirm(a); }
    else rejectReceivableApproval(a);
    return;
  }
  if(a.ap_id){   // jurnal utang dari penagihan
    const inv = (S.data.ap_invoices||[]).find(x=>x.id===a.ap_id);
    if(ok){ if(inv) openApJournalApprove(inv, a); return; }
    const reason = prompt(`Alasan penolakan jurnal ${a.ref} (opsional):`, ''); if(reason===null) return;
    a.status='Ditolak'; a.reject_reason=reason||null; a.approver=CURRENT_USER;
    if(inv){ inv.status='Draft Jurnal'; inv.journal_reject_reason=reason||null; inv.journal_approver_name=null;
      try{ await apiApSave(mapAp(inv)); }catch(_){} }
    try{ await apiJApprovalSave(mapJA(a)); toast('Jurnal utang ditolak — status kembali Draft dan akun dapat diubah'); redrawJournalApprovalTable(); }catch(err){ Swal.fire(err.message); }
    return;
  }
  if(a.exp_id){  // jurnal pengeluaran tunai
    const ex = (S.data.cash_expenses||[]).find(x=>x.id===a.exp_id);
    if(ok){ if(ex) openExpenseJournalApprove(ex, a); return; }
    const reason = prompt(`Alasan penolakan jurnal ${a.ref} (opsional):`, ''); if(reason===null) return;
    a.status='Ditolak'; a.reject_reason=reason||null; a.approver=CURRENT_USER;
    if(ex){ ex.status='Draft Jurnal'; try{ await apiExpenseSave(ex); }catch(_){} }
    try{ await apiJApprovalSave(mapJA(a)); toast('Jurnal pengeluaran tunai ditolak'); redrawJournalApprovalTable(); }catch(err){ Swal.fire(err.message); }
    return;
  }
  if(a.stl_id){  // jurnal pertanggungjawaban
    const stl = (S.data.advance_settlements||[]).find(x=>x.id===a.stl_id);
    if(ok){ if(stl) openSettlementJournalModal(stl, 'approve', a); return; }
    const reason = prompt(`Alasan penolakan jurnal ${a.ref} (opsional):`, ''); if(reason===null) return;
    a.status='Ditolak'; a.reject_reason=reason||null; a.approver=CURRENT_USER;
    if(stl){ stl.status='Draft Jurnal'; try{ await apiSettlementSave(stl); }catch(_){} }
    try{ await apiJApprovalSave(mapJA(a)); toast('Jurnal pertanggungjawaban ditolak'); redrawJournalApprovalTable(); }catch(err){ Swal.fire(err.message); }
    return;
  }
  if(a.adv_id){  // jurnal uang muka: approve -> modal konfirmasi (Ya, Disetujui); tolak -> alasan
    const adv = (S.data.cash_advances||[]).find(x=>x.id===a.adv_id);
    if(ok){ if(adv) openAdvJournalModal(adv, 'approve', a); return; }
    const reason = prompt(`Alasan penolakan jurnal ${a.ref} (opsional):`, ''); if(reason===null) return;
    a.status='Ditolak'; a.reject_reason=reason||null; a.approver=CURRENT_USER;
    if(adv){ adv.status='Approved'; try{ await apiAdvanceSave(mapAdvance(adv)); }catch(_){} }
    try{ await apiJApprovalSave(mapJA(a)); toast('Jurnal uang muka ditolak'); redrawJournalApprovalTable(); }catch(err){ Swal.fire(err.message); }
    return;
  }
  if(!ok){
    const reason = prompt(`Alasan penolakan jurnal ${a.ref} (opsional):`, '');
    if(reason===null) return;
    const prev = {status:a.status, reject_reason:a.reject_reason, approver:a.approver};
    a.status = 'Ditolak'; a.reject_reason = reason||null; a.approver = CURRENT_USER;
    try{ await apiJApprovalSave(mapJA(a)); toast('Jurnal ditolak'); redrawJournalApprovalTable(); }
    catch(err){ Object.assign(a, prev); Swal.fire(err.message); }
    return;
  }
  if(!confirm(`Setujui jurnal ${a.ref} (${fmtRp(a.amount)})?`)) return;
  const prev = {got:a.got, status:a.status, approver:a.approver};
  a.got = Math.min((a.got||0)+1, a.needed||1);
  a.approver = CURRENT_USER;
  if(a.got >= (a.needed||1)) a.status = 'Sudah Dijurnal';
  try{
    await apiJApprovalSave(mapJA(a));
    toast(a.status==='Sudah Dijurnal' ? 'Jurnal disetujui & diposting' : `Persetujuan tercatat (${a.got}/${a.needed})`);
    redrawJournalApprovalTable();
  }catch(err){ Object.assign(a, prev); Swal.fire(err.message); }
}

async function deleteJournalApproval(a){
  if(!a) return;
  if(!hasPerm('manage_receipt') && !hasPerm('delete_receipt')){ Swal.fire('Anda tidak memiliki izin untuk menghapus pengajuan jurnal.'); return; }
  if(!confirm(`Hapus pengajuan jurnal ${a.ref}?`)) return;
  try{
    await apiJApprovalDel(a.id);
    S.data.journal_approvals = S.data.journal_approvals.filter(x=>x.id!==a.id);
    toast('Pengajuan jurnal dihapus'); redrawJournalApprovalTable();
  }catch(err){ Swal.fire(err.message); }
}

/* Kirim record utuh: server yang memilah kolom inti vs state workflow (JSONB),
   sehingga approvers, jdate, tautan sumber, dan draft baris jurnal ikut tersimpan. */
const mapJA = a => ({ ...a });

function openJournalApprovalDetail(a){
  if(!a) return;
  if(a.payj_id){ const inv=(S.data.ap_invoices||[]).find(x=>x.id===a.payj_id); if(inv){ openApPayJournalModal(inv,'view'); return; } }
  if(a.adv_id){ const adv=(S.data.cash_advances||[]).find(x=>x.id===a.adv_id); if(adv){ openAdvJournalModal(adv,'view',a); return; } }
  if(a.stl_id){ const stl=(S.data.advance_settlements||[]).find(x=>x.id===a.stl_id); if(stl){ openSettlementJournalModal(stl,'view',a); return; } }
  if(a.exp_id){ const ex=(S.data.cash_expenses||[]).find(x=>x.id===a.exp_id); if(ex){ openExpenseJournalApprove(ex,a,'view'); return; } }
  if(a.ap_id){ const inv=(S.data.ap_invoices||[]).find(x=>x.id===a.ap_id); if(inv){ openApJournalApprove(inv,a,'view'); return; } }
  const waiting = a.status==='Menunggu';
  const box = modal(`
    <div class="modal sm" role="dialog" aria-modal="true" aria-label="Detail approval jurnal">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">JU</div>
        <div><h2>${esc(a.ref)}</h2>
        <div class="mh-sub">Approval Jurnal · ${esc(a.type)} · ${jaStatusChip(a.status)}</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="detail-grid">
          ${dItem('No. Referensi', esc(a.ref))}
          ${dItem('Tipe Approval', esc(a.type))}
          ${dItem('Deskripsi', esc(a.desc||'—'), true)}
          ${dItem('Jumlah', `<b>${fmtRp(a.amount)}</b>`)}
          ${dItem('Departemen', esc(a.department||'—'))}
          ${dItem('Persetujuan (bertingkat)', `${a.got||0} / ${a.needed||1}`)}
          ${dItem('Penyetuju Terakhir', esc(a.approver||'—'))}
          ${dItem('Tgl Submit', a.submit_date?fmtD(a.submit_date):'—')}
          ${a.status==='Ditolak'?dItem('Alasan Penolakan', esc(a.reject_reason||'—'), true):''}
        </div>
        ${(a.rj_id||a.pj_id)&&a.lines?`<div style="font-size:11px;letter-spacing:.06em;color:var(--muted);text-transform:uppercase;margin:16px 0 6px">Baris Jurnal</div>${journalLinesTable(a.lines)}`:''}
        ${(a.rj_id||a.pj_id)&&a.approvers?`<div style="font-size:11px;letter-spacing:.06em;color:var(--muted);text-transform:uppercase;margin:16px 0 6px">Persetujuan</div>${approverChainHtml(a.approvers)}`:''}
      </div>
      <div class="modal-foot">
        <button class="btn btn-danger" id="delBtn">${IC.trash} Hapus</button>
        <span style="flex:1"></span>
        <button class="btn btn-ghost" id="closeBtn">Tutup</button>
        ${waiting?`<button class="btn" id="rejBtn" style="background:#EF4444;color:#fff">✕ Tolak</button>
        <button class="btn" id="okBtn" style="background:#22C55E;color:#fff">✓ Setujui</button>`:''}
      </div>
    </div>`);
  box.el.querySelector('#closeBtn').addEventListener('click', box.close);
  box.el.querySelector('#delBtn').addEventListener('click', ()=>{
    if(!hasPerm('manage_receipt') && !hasPerm('delete_receipt')){ Swal.fire('Anda tidak memiliki izin untuk menghapus pengajuan jurnal.'); return; }
    box.close(); deleteJournalApproval(a);
  });
  if(waiting){
    box.el.querySelector('#okBtn').addEventListener('click', ()=>{ box.close(); decideJournalApproval(a, true); });
    box.el.querySelector('#rejBtn').addEventListener('click', ()=>{ box.close(); decideJournalApproval(a, false); });
  }
}

/* ---------- Export Approval Jurnal ---------- */
function journalApprovalFilterText(){
  const st = S.jApp;
  return [st.year&&`Tahun: ${st.year}`, st.dept&&`Departemen: ${st.dept}`,
    st.type&&`Tipe: ${st.type}`, st.status&&`Status: ${st.status}`,
    st.scope&&`Tampilkan: ${st.scope}`, st.q.trim()&&`Kata kunci: "${st.q.trim()}"`].filter(Boolean).join('  ·  ');
}

function exportJournalApprovalExcel(){
  if(!libsReady('xlsx')) return;
  const rows = filteredJournalApprovals();
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.map((r,i)=>({
    'No':i+1, 'No. Referensi':r.ref, 'Tipe Approval':r.type, 'Deskripsi':r.desc||'-',
    'Jumlah (Rp)':Math.round(r.amount), 'Departemen':r.dept||'-',
    'Menyetujui':`${r.got}/${r.needed}`, 'Status':r.status,
    'Penyetuju':r.approver||'-', 'Tgl Submit':r.submit||'-'
  }))), 'Approval Jurnal');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Info':'Filter Aktif','Nilai':journalApprovalFilterText()||'Tidak ada'},
    {'Info':'Jumlah Entry','Nilai':rows.length},
    {'Info':'Menunggu','Nilai':rows.filter(r=>r.status==='Menunggu').length},
    {'Info':'Sudah Dijurnal','Nilai':rows.filter(r=>r.status==='Sudah Dijurnal').length},
    {'Info':'Ditolak','Nilai':rows.filter(r=>r.status==='Ditolak').length},
    {'Info':'Total Jumlah','Nilai':Math.round(rows.reduce((s,r)=>s+r.amount,0))},
    {'Info':'Tanggal Export','Nilai':TODAY.toLocaleDateString('id-ID')}
  ]), 'Info Export');
  XLSX.writeFile(wb, `ecclivion-approval-jurnal-${today8()}.xlsx`);
  toast(`Excel approval jurnal (${rows.length} entry) berhasil diunduh`);
}

function exportJournalApprovalPdf(){
  if(!libsReady('pdf')) return;
  const rows = filteredJournalApprovals(), filt = journalApprovalFilterText();
  const nWait = rows.filter(r=>r.status==='Menunggu').length;
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Approval Jurnal',
    `${rows.length} entry · ${nWait} menunggu persetujuan · ${TODAY.toLocaleDateString('id-ID')}`);
  if(filt){
    doc.setFont('helvetica','italic'); doc.setFontSize(8.5); doc.setTextColor(122,82,0);
    doc.text(`Filter aktif — ${filt}`, 28, y); y += 14;
  }
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['No. Referensi','Tipe','Deskripsi','Jumlah (Rp)','Departemen','Menyetujui','Status','Tgl Submit']],
    body: rows.map(r=>[r.ref, r.type, r.desc||'—', fmtN(r.amount), r.dept||'—',
      `${r.got}/${r.needed}`, r.status, r.submit?fmtD(r.submit):'—']),
    columnStyles:{0:{cellWidth:80, fontStyle:'bold'}, 1:{cellWidth:64}, 3:{halign:'right', cellWidth:74},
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
  doc.save(`ecclivion-approval-jurnal-${today8()}.pdf`);
  toast(`PDF approval jurnal (${rows.length} entry) berhasil diunduh`);
}
