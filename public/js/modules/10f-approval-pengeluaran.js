/* ============================================================
   APPROVAL PENGELUARAN (unified: Pengeluaran Tunai + Penagihan)
   ============================================================ */
const XP_STATUSES = ['Draft','Pending','Rejected','Approved','Sudah Dijurnal'];

/* Normalisasi status sumber ke kosakata approval terpadu */
function normExpStatus(src, raw){
  // Kosakata terpadu: Draft / Pending / Rejected / Approved / Sudah Dijurnal
  if(raw==='Sudah Dijurnal') return 'Sudah Dijurnal';
  if(raw==='Ditolak' || raw==='Rejected') return 'Rejected';
  if(raw==='Approved' || raw==='Disetujui') return 'Approved';
  if(raw==='Diajukan Jurnal' || raw==='Diajukan' || raw==='Pending') return 'Pending';
  return 'Draft';
}
const xpStatusChip = st => st==='Sudah Dijurnal'
  ? `<span class="chip" style="background:#EDE9FE;color:#6D28D9">Sudah Dijurnal</span>`
  : st==='Approved' ? `<span class="chip up">Approved</span>`
  : st==='Rejected' ? `<span class="chip down">Rejected</span>`
  : st==='Pending' ? `<span class="chip" style="background:#FFE9C7;color:#B07800">Pending</span>`
  : `<span class="chip flat">Draft</span>`;

function expenseApprovalRows(){
  const out = [];
  (S.data.cash_expenses||[]).forEach(r=>{
    const act = actByCode(r.code);
    out.push({ kind:'Tunai', srcId:r.id, date:r.date, doc:r.doc,
      dept: r.department || actDept(r.code) || '—', fund: r.fund || '',
      catvend: r.category || (act?act.name:'') || '—',
      amount:+r.amount, approver:r.approved_by, rawStatus:r.status,
      status: normExpStatus('Tunai', r.status) });
  });
  (S.data.ap_invoices||[]).forEach(r=>{
    if(r.status!=='Diajukan') return;   // setelah diputus, keluar dari antrean approval
    out.push({ kind:'Penagihan', srcId:r.id, date:r.date, doc:r.number,
      dept: r.department || '—', fund: r.fund || '',
      catvend: r.vendor || '—',
      amount:+r.amount, approver:r.approved_by, rawStatus:r.status,
      status: normExpStatus('Penagihan', r.status) });
  });
  (S.data.ap_invoices||[]).forEach(r=>{
    if(r.pay_stage!=='Diajukan Bayar') return;   // pengajuan pembayaran invoice
    out.push({ kind:'Pembayaran Invoice', srcId:r.id, date:(r.pay_date_plan||r.date), doc:r.number,
      dept: r.department || '—', fund: r.fund || '', catvend: r.vendor || '—',
      amount: apItemTotal(r), approver: r.pay_approver_name||null, rawStatus:r.pay_stage, status:'Pending' });
  });
  (S.data.advance_settlements||[]).forEach(r=>{
    if(r.status!=='Diajukan') return;   // hanya yang menunggu persetujuan; setelah disetujui pindah ke menu Pertanggungjawaban
    out.push({ kind:'Pertanggungjawaban', srcId:r.id, date:r.date, doc:r.form,
      dept: r.department || '—', fund: '',
      catvend: r.program || '—',
      amount: stlActual(r), approver: r.approver_name||r.approved_by||null, rawStatus:r.status,
      status: 'Pending' });
  });
  return out;
}

function renderExpenseApproval(){
  const years = fiscalYearList();
  S.xApp = S.xApp || {year: '', dept:'', status:'', type:'', q:'', per:10, page:1};
  const st = S.xApp;
  const depts = [...new Set(expenseApprovalRows().map(r=>r.dept).filter(d=>d&&d!=='—'))].sort();
  $('#content').innerHTML = `
    <div class="bud-pills">
      <span class="bar-spacer"></span>
      <button class="btn btn-ghost btn-sm" id="xaPdf" title="Unduh daftar approval pengeluaran sebagai PDF (sesuai filter aktif)">${IC.download} PDF</button>
      <button class="btn btn-ghost btn-sm" id="xaXls" title="Unduh daftar approval pengeluaran sebagai Excel (sesuai filter aktif)">${IC.download} Excel</button>
    </div>
    <div class="card" style="padding:14px 18px; margin-bottom:14px; display:flex; gap:14px; flex-wrap:wrap; align-items:flex-end">
      <div class="f-item" style="min-width:130px"><label for="xaYear">Tahun</label>
        <select id="xaYear"><option value="">Semua</option>
          ${years.map(y=>`<option ${st.year===y?'selected':''}>${y}</option>`).join('')}</select>
      </div>
      <div class="f-item" style="min-width:220px"><label for="xaDept">Departemen</label>
        <select id="xaDept"><option value="">Semua</option>
          ${depts.map(dp=>`<option ${st.dept===dp?'selected':''}>${esc(dp)}</option>`).join('')}</select>
      </div>
      <div class="f-item" style="min-width:160px"><label for="xaStatus">Status</label>
        <select id="xaStatus"><option value="">Semua</option>
          ${XP_STATUSES.map(s=>`<option ${st.status===s?'selected':''}>${s}</option>`).join('')}</select>
      </div>
      <div class="f-item" style="min-width:150px"><label for="xaType">Tipe</label>
        <select id="xaType"><option value="">Semua</option>
          ${['Tunai','Penagihan','Pertanggungjawaban','Pembayaran Invoice'].map(t=>`<option ${st.type===t?'selected':''}>${t}</option>`).join('')}</select>
      </div>
      <button class="btn btn-ghost btn-sm" id="xaReset" style="margin-bottom:2px">Reset Filter</button>
    </div>
    <div class="card table-card">
      <div class="table-tools" style="padding:16px 18px 10px; display:flex; align-items:center; gap:12px; flex-wrap:wrap">
        <label style="font-size:12px; color:var(--muted)">Tampilkan
          <select class="mini" id="xaPer">${[10,25,50,100].map(n=>`<option ${st.per===n?'selected':''}>${n}</option>`).join('')}</select> entri
        </label>
        <span class="bar-spacer"></span>
        <div class="search-wrap" style="max-width:260px">${IC.search}
          <input class="search-input" id="xaQ" type="search" placeholder="kata kunci pencarian" value="${esc(st.q)}" aria-label="Cari approval pengeluaran">
        </div>
      </div>
      <div class="table-wrap">
        <table class="data bud-table">
          <thead><tr>
            <th>Tipe</th><th style="white-space:nowrap">Tanggal</th><th>No. Bukti</th>
            <th>Departemen</th><th>Kategori / Vendor</th><th style="text-align:right">Nominal</th>
            <th>Disetujui Oleh</th><th style="text-align:center">Status</th>
            <th style="width:150px; text-align:center">Aksi</th>
          </tr></thead>
          <tbody id="xaBody"></tbody>
          <tfoot id="xaFoot"></tfoot>
        </table>
      </div>
      <div class="table-foot" style="display:flex; align-items:center; gap:10px; flex-wrap:wrap">
        <span id="xaInfo"></span><span class="bar-spacer"></span>
        <button class="btn btn-ghost btn-sm" id="xaPrev">Sebelumnya</button>
        <div class="page-btns" id="xaPages"></div>
        <button class="btn btn-ghost btn-sm" id="xaNext">Selanjutnya</button>
      </div>
    </div>`;
  $('#xaYear').addEventListener('change', e=>{ st.year=e.target.value; st.page=1; drawExpenseApproval(); });
  $('#xaDept').addEventListener('change', e=>{ st.dept=e.target.value; st.page=1; drawExpenseApproval(); });
  $('#xaStatus').addEventListener('change', e=>{ st.status=e.target.value; st.page=1; drawExpenseApproval(); });
  $('#xaType').addEventListener('change', e=>{ st.type=e.target.value; st.page=1; drawExpenseApproval(); });
  $('#xaReset').addEventListener('click', ()=>{ Object.assign(st, {dept:'', status:'', type:'', q:'', page:1}); renderExpenseApproval(); });
  $('#xaQ').addEventListener('input', e=>{ st.q=e.target.value; st.page=1; drawExpenseApproval(); });
  $('#xaPer').addEventListener('change', e=>{ st.per=+e.target.value; st.page=1; drawExpenseApproval(); });
  $('#xaPrev').addEventListener('click', ()=>{ if(st.page>1){ st.page--; drawExpenseApproval(); } });
  $('#xaNext').addEventListener('click', ()=>{ st.page++; drawExpenseApproval(); });
  $('#xaPdf').addEventListener('click', exportExpenseApprovalPdf);
  $('#xaXls').addEventListener('click', exportExpenseApprovalExcel);
  drawExpenseApproval();
}

function filteredExpenseApprovals(){
  const st = S.xApp, q = st.q.trim().toLowerCase();
  return expenseApprovalRows().filter(r=>{
    if(st.year && (!r.date || fiscalYearOf(r.date)!==fiscalNorm(st.year))) return false;
    if(st.dept && r.dept!==st.dept) return false;
    if(st.status && r.status!==st.status) return false;
    if(st.type && r.kind!==st.type) return false;
    if(q && ![r.doc, r.dept, r.catvend, r.fund, r.approver, r.status, r.kind]
      .some(v=>(v||'').toLowerCase().includes(q))) return false;
    return true;
  }).sort((a,b)=>{
    const rank = s => s==='Pending'?0 : s==='Draft'?1 : s==='Approved'?2 : s==='Rejected'?3 : 4;
    return rank(a.status)-rank(b.status) || (b.date||'').localeCompare(a.date||'');
  });
}

function drawExpenseApproval(){
  const st = S.xApp, rows = filteredExpenseApprovals();
  const totalPages = Math.max(1, Math.ceil(rows.length/st.per));
  st.page = Math.min(st.page, totalPages);
  const slice = rows.slice((st.page-1)*st.per, st.page*st.per);
  $('#xaBody').innerHTML = slice.length ? slice.map(r=>`
    <tr>
      <td><span class="chip" style="background:${r.kind==='Tunai'?'#E3ECFB;color:#1257A6':'#DDF6FB;color:#0E7490'}">${esc(r.kind)}</span></td>
      <td style="white-space:nowrap">${fmtD(r.date)}</td>
      <td style="white-space:nowrap; font-weight:700">${esc(r.doc)}</td>
      <td class="muted">${esc(r.dept)}</td>
      <td class="muted">${esc(r.catvend)}${r.fund?`<div class="no">${esc(r.fund)}</div>`:''}</td>
      <td style="text-align:right; white-space:nowrap; font-weight:700">${fmtRp(r.amount)}</td>
      <td class="muted">${esc(r.approver||'—')}</td>
      <td style="text-align:center">${xpStatusChip(r.status)}</td>
      <td class="row-act" style="text-align:center">
        <button class="icon-btn xa-view" data-kind="${r.kind}" data-id="${r.srcId}" title="Lihat detail" aria-label="Lihat detail">${IC.eye}</button>
        ${xpApprovalActions(r)}
      </td>
    </tr>`).join('') : `<tr><td colspan="9" style="text-align:center;padding:34px;color:var(--muted)">Tidak ada data yang tersedia pada tabel ini</td></tr>`;
  const tot = rows.reduce((s,r)=>s+r.amount,0);
  $('#xaFoot').innerHTML = rows.length ? `
    <tr class="bud-total">
      <td></td><td></td><td></td><td></td>
      <td style="text-align:right; font-weight:800">TOTAL</td>
      <td style="text-align:right; font-weight:800">${fmtRp(tot)}</td>
      <td></td><td></td><td></td>
    </tr>` : '';
  $('#xaInfo').textContent = rows.length
    ? `Menampilkan ${(st.page-1)*st.per+1} sampai ${Math.min(st.page*st.per, rows.length)} dari ${rows.length} entri`
    : 'Menampilkan 0 sampai 0 dari 0 entri';
  const nums = [];
  for(let n=1; n<=totalPages; n++){
    if(n===1 || n===totalPages || Math.abs(n-st.page)<=2) nums.push(n);
    else if(nums[nums.length-1]!=='…') nums.push('…');
  }
  $('#xaPages').innerHTML = nums.map(n=>n==='…'
    ? `<span class="page-ellipsis">…</span>`
    : `<button class="page-num ${n===st.page?'on':''}" data-p="${n}">${n}</button>`).join('');
  $$('#xaPages .page-num').forEach(b=>b.addEventListener('click', ()=>{ st.page=+b.dataset.p; drawExpenseApproval(); }));
  $('#xaPrev').disabled = st.page<=1;
  $('#xaNext').disabled = st.page>=totalPages;
  const findT = id => (S.data.cash_expenses||[]).find(x=>x.id===+id);
  const findP = id => (S.data.ap_invoices||[]).find(x=>x.id===+id);
  $$('.xa-view').forEach(b=>b.addEventListener('click', ()=>{
    if(b.dataset.kind==='Tunai'){ const r=findT(b.dataset.id); if(r) openCashExpenseDetail(r); }
    else if(b.dataset.kind==='Pertanggungjawaban'){ const r=xaFindS(b.dataset.id); if(r) openSettlementDetail(r); }
    else if(b.dataset.kind==='Pembayaran Invoice'){ const r=xaFindP(b.dataset.id); if(r) openApPaymentModal(r,'view'); }
    else { const r=findP(b.dataset.id); if(r) openApInvoiceDetail(r); }
  }));
  $$('.xa-approve').forEach(b=>b.addEventListener('click', ()=>expenseApprove(b.dataset.kind, b.dataset.id)));
  $$('.xa-reject').forEach(b=>b.addEventListener('click', ()=>expenseReject(b.dataset.kind, b.dataset.id)));
  $$('.xa-submit').forEach(b=>b.addEventListener('click', ()=>expenseSubmit(b.dataset.kind, b.dataset.id)));
  $$('.xa-post').forEach(b=>b.addEventListener('click', ()=>expensePost(b.dataset.kind, b.dataset.id)));
}

/* Tombol aksi mengikuti status ternormalisasi */
function xpApprovalActions(r){
  if(r.status==='Draft')
    return `<button class="btn btn-blue btn-sm xa-submit" data-kind="${r.kind}" data-id="${r.srcId}" style="padding:5px 9px" ${(hasPerm('manage_expense')||hasPerm('create_expense'))?'':'disabled'}>${IC.approve} Ajukan</button>`;
  if(r.status==='Pending')
    return `<button class="btn btn-sm xa-approve" data-kind="${r.kind}" data-id="${r.srcId}" style="background:#22C55E;color:#fff;padding:5px 9px" ${(hasPerm('manage_expense')||hasPerm('approve_expense'))?'':'disabled'}>Disetujui</button>
            <button class="btn btn-sm xa-reject" data-kind="${r.kind}" data-id="${r.srcId}" style="background:#EF4444;color:#fff;padding:5px 9px" ${(hasPerm('manage_expense')||hasPerm('approve_expense'))?'':'disabled'}>Ditolak</button>`;
  return '';
}

function xaFindT(id){ return (S.data.cash_expenses||[]).find(x=>x.id===+id); }
function xaFindP(id){ return (S.data.ap_invoices||[]).find(x=>x.id===+id); }
function xaFindS(id){ return (S.data.advance_settlements||[]).find(x=>x.id===+id); }

async function expenseSubmit(kind, id){
  if(kind==='Tunai'){ const r=xaFindT(id); if(r) openCashExpenseDetail(r, 'submit'); return; }
  const r = xaFindP(id); if(!r || normExpStatus('Penagihan',r.status)!=='Draft') return;
  if(!confirm(`Ajukan invoice ${r.number} (${fmtRp(r.amount)}) untuk persetujuan?`)) return;
  const prev={status:r.status}; r.status='Pending';
  try{ await apiApSave(mapAp(r)); toast('Diajukan untuk persetujuan'); drawExpenseApproval(); }
  catch(err){ Object.assign(r,prev); Swal.fire(err.message); }
}

async function expenseApprove(kind, id){
  const r = kind==='Tunai' ? xaFindT(id)
    : (kind==='Penagihan'||kind==='Pembayaran Invoice') ? xaFindP(id) : xaFindS(id);
  if(!r) return;
  if(kind==='Pertanggungjawaban'){ openSettlementDetail(r, 'approve'); return; }
  if(kind==='Tunai'){ openCashExpenseDetail(r, 'approve'); return; }
  if(kind==='Penagihan'){ openApInvoiceDetail(r, 'approve'); return; }
  if(kind==='Pembayaran Invoice'){ openApPaymentModal(r, 'approve'); return; }
  const label = kind==='Tunai'?r.doc : r.number;
  if(!confirm(`Setujui pengeluaran ${label} (${fmtRp(r.amount)})?`)) return;
  const prev = {status:r.status, approved_by:r.approved_by};
  r.approved_by = CURRENT_USER; r.status = 'Approved';
  try{
    if(kind==='Tunai') await apiExpenseSave(r); else await apiApSave(mapAp(r));
    toast('Pengeluaran disetujui'); drawExpenseApproval();
  }catch(err){ Object.assign(r, prev); Swal.fire(err.message); }
}

async function expenseReject(kind, id){
  const r = kind==='Tunai' ? xaFindT(id)
    : (kind==='Penagihan'||kind==='Pembayaran Invoice') ? xaFindP(id) : xaFindS(id);
  if(!r) return;
  if(kind==='Pembayaran Invoice'){   // tolak pembayaran -> kembali ke Draft Bayar
    const alasan = prompt(`Alasan penolakan pembayaran ${r.number} (opsional):`, ''); if(alasan===null) return;
    const prevP = {pay_stage:r.pay_stage};
    r.pay_stage='Draft Bayar'; r.pay_reject_reason=alasan||null; r.pay_approver_name=null;
    try{ await apiApSave(mapAp(r)); toast('Pembayaran ditolak — kembali ke Draft Bayar'); drawExpenseApproval(); }
    catch(err){ Object.assign(r, prevP); Swal.fire(err.message); }
    return;
  }
  const label = kind==='Tunai'?r.doc : kind==='Penagihan'?r.number : r.form;
  const reason = prompt(`Alasan penolakan ${label} (opsional):`, '');
  if(reason===null) return;
  const prev = {status:r.status, approved_by:r.approved_by, approver_name:r.approver_name};
  if(kind==='Pertanggungjawaban'){ r.status='Ditolak'; r.approver_name=CURRENT_USER; }
  else { r.approved_by = CURRENT_USER; r.status = 'Ditolak'; }
  try{
    if(kind==='Tunai') await apiExpenseSave(r); else if(kind==='Penagihan') await apiApSave(mapAp(r)); else await apiSettlementSave(r);
    toast(kind==='Pertanggungjawaban'?'Pertanggungjawaban ditolak':'Pengeluaran ditolak'); drawExpenseApproval();
  }catch(err){ Object.assign(r, prev); Swal.fire(err.message); }
}

async function expensePost(kind, id){
  if(kind!=='Tunai') return;
  const r = xaFindT(id); if(!r) return;
  if(!confirm(`Posting jurnal pengeluaran ${r.doc} (${fmtRp(r.amount)})?\nDebit ${r.expense_account} — ${(coaByCode(r.expense_account)||{}).name||''}; Kredit ${r.bank} — Kas/Bank.\nRealisasi Anggaran Pengeluaran kegiatan ${r.code} akan bertambah.`)) return;
  const prev = {status:r.status, approved_by:r.approved_by};
  r.status = 'Sudah Dijurnal'; r.approved_by = r.approved_by || CURRENT_USER;
  try{
    await apiExpenseSave(r);
    const ok = await adjustExpenseRealization(r.code, expenseFiscalYear(r.date), +r.amount);
    toast(ok ? 'Dijurnal — realisasi anggaran pengeluaran diperbarui' : 'Dijurnal (anggaran kegiatan ini belum ada)');
    drawExpenseApproval();
  }catch(err){ Object.assign(r, prev); Swal.fire(err.message); }
}


/* ---------- Export Approval Pengeluaran ---------- */
function expenseApprovalFilterText(){
  const st = S.xApp;
  return [st.year&&`Tahun: ${st.year}`, st.dept&&`Departemen: ${st.dept}`,
    st.status&&`Status: ${st.status}`, st.type&&`Tipe: ${st.type}`,
    st.q.trim()&&`Kata kunci: "${st.q.trim()}"`].filter(Boolean).join('  ·  ');
}

function exportExpenseApprovalExcel(){
  if(!libsReady('xlsx')) return;
  const rows = filteredExpenseApprovals();
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.map((r,i)=>({
    'No':i+1, 'Tipe':r.kind, 'Tanggal':r.date, 'No. Bukti':r.doc, 'Departemen':r.dept,
    'Kategori / Vendor':r.catvend, 'Tipe Dana':r.fund||'-', 'Nominal':Math.round(r.amount),
    'Disetujui Oleh':r.approver||'-', 'Status':r.status
  }))), 'Approval Pengeluaran');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Info':'Filter Aktif','Nilai':expenseApprovalFilterText()||'Tidak ada'},
    {'Info':'Jumlah Entry','Nilai':rows.length},
    {'Info':'Draft','Nilai':rows.filter(r=>r.status==='Draft').length},
    {'Info':'Pending','Nilai':rows.filter(r=>r.status==='Pending').length},
    {'Info':'Approved','Nilai':rows.filter(r=>r.status==='Approved').length},
    {'Info':'Rejected','Nilai':rows.filter(r=>r.status==='Rejected').length},
    {'Info':'Sudah Dijurnal','Nilai':rows.filter(r=>r.status==='Sudah Dijurnal').length},
    {'Info':'Total Nominal','Nilai':Math.round(rows.reduce((s,r)=>s+r.amount,0))},
    {'Info':'Tanggal Export','Nilai':TODAY.toLocaleDateString('id-ID')}
  ]), 'Info Export');
  XLSX.writeFile(wb, `ecclivion-approval-pengeluaran-${today8()}.xlsx`);
  toast(`Excel approval pengeluaran (${rows.length} entry) berhasil diunduh`);
}

function exportExpenseApprovalPdf(){
  if(!libsReady('pdf')) return;
  const rows = filteredExpenseApprovals(), filt = expenseApprovalFilterText();
  const nPend = rows.filter(r=>r.status==='Pending').length;
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Approval Pengeluaran',
    `${rows.length} entry · ${nPend} menunggu persetujuan · ${TODAY.toLocaleDateString('id-ID')}`);
  if(filt){ doc.setFont('helvetica','italic'); doc.setFontSize(8.5); doc.setTextColor(122,82,0);
    doc.text(`Filter aktif — ${filt}`, 28, y); y += 14; }
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['Tipe','Tanggal','No. Bukti','Departemen','Kategori / Vendor','Nominal','Disetujui Oleh','Status']],
    body: rows.map(r=>[r.kind, fmtD(r.date), r.doc, r.dept, r.catvend,
      fmtRp(r.amount), r.approver||'—', r.status]),
    columnStyles:{0:{cellWidth:56}, 1:{cellWidth:56}, 2:{cellWidth:70, fontStyle:'bold'},
      5:{halign:'right', cellWidth:80}, 7:{cellWidth:80}},
    foot: [['','','','','TOTAL', fmtRp(rows.reduce((s,r)=>s+r.amount,0)), '','']],
    footStyles:{fillColor:[222,232,244], textColor:NAVY, fontStyle:'bold', fontSize:8, halign:'right'},
    didParseCell: d => {
      if(d.section==='body' && d.column.index===7){
        const s = rows[d.row.index].status;
        d.cell.styles.textColor = s==='Sudah Dijurnal' ? [109,40,217] : s==='Approved' ? [21,140,90]
          : s==='Rejected' ? [200,52,52] : s==='Pending' ? [176,120,0] : [104,117,138];
        d.cell.styles.fontStyle = 'bold';
      }
    }
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-approval-pengeluaran-${today8()}.pdf`);
  toast(`PDF approval pengeluaran (${rows.length} entry) berhasil diunduh`);
}
