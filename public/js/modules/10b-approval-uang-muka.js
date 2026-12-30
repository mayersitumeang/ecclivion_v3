/* ============================================================
   APPROVAL PENGELUARAN UANG MUKA
   ============================================================ */
const ADV_APPROVAL_STATUSES = ['Pending','Draft','Rejected','Approved','Diajukan untuk Jurnal','Sudah Dijurnal'];

function renderAdvanceApproval(){
  S.advApp = S.advApp || {dept:'', status:'', q:'', per:10, page:1};
  const st = S.advApp;
  const depts = [...new Set((S.data.cash_advances||[]).map(a=>a.department).filter(Boolean))].sort();
  $('#content').innerHTML = `
    <div class="bud-pills">
      <span class="bar-spacer"></span>
      <button class="btn btn-ghost btn-sm" id="aaPdf" title="Unduh daftar approval uang muka sebagai PDF (sesuai filter aktif)">${IC.download} PDF</button>
      <button class="btn btn-ghost btn-sm" id="aaXls" title="Unduh daftar approval uang muka sebagai Excel (sesuai filter aktif)">${IC.download} Excel</button>
    </div>
    <div class="card" style="padding:14px 18px; margin-bottom:14px; display:flex; gap:14px; flex-wrap:wrap; align-items:flex-end">
      <div class="f-item" style="min-width:240px"><label for="aaDept">Departemen</label>
        <select id="aaDept"><option value="">Semua</option>
          ${depts.map(dp=>`<option ${st.dept===dp?'selected':''}>${esc(dp)}</option>`).join('')}</select>
      </div>
      <div class="f-item" style="min-width:200px"><label for="aaStatus">Status</label>
        <select id="aaStatus"><option value="">Semua Proses</option>
          ${ADV_APPROVAL_STATUSES.map(s=>`<option ${st.status===s?'selected':''}>${s}</option>`).join('')}</select>
      </div>
      <button class="btn btn-ghost btn-sm" id="aaReset" style="margin-bottom:2px">Reset Filter</button>
    </div>
    <div class="card table-card">
      <div class="table-tools" style="padding:16px 18px 10px; display:flex; align-items:center; gap:12px; flex-wrap:wrap">
        <label style="font-size:12px; color:var(--muted)">Show
          <select class="mini" id="aaPer">${[10,25,50,100].map(n=>`<option ${st.per===n?'selected':''}>${n}</option>`).join('')}</select> entries
        </label>
        <span class="bar-spacer"></span>
        <div class="search-wrap" style="max-width:260px">${IC.search}
          <input class="search-input" id="aaQ" type="search" placeholder="kata kunci pencarian" value="${esc(st.q)}" aria-label="Cari approval uang muka">
        </div>
      </div>
      <div class="table-wrap">
        <table class="data bud-table">
          <thead><tr>
            <th style="white-space:nowrap">Tanggal</th><th>No. Form</th><th>Departemen</th>
            <th>Program</th><th>PIC</th><th style="text-align:right">Nominal</th>
            <th>Disetujui Oleh</th><th style="text-align:center">Status</th>
            <th style="width:240px; text-align:center">Aksi</th>
          </tr></thead>
          <tbody id="aaBody"></tbody>
          <tfoot id="aaFoot"></tfoot>
        </table>
      </div>
      <div class="table-foot" style="display:flex; align-items:center; gap:10px; flex-wrap:wrap">
        <span id="aaInfo"></span><span class="bar-spacer"></span>
        <button class="btn btn-ghost btn-sm" id="aaPrev">Previous</button>
        <div class="page-btns" id="aaPages"></div>
        <button class="btn btn-ghost btn-sm" id="aaNext">Next</button>
      </div>
    </div>`;
  $('#aaDept').addEventListener('change', e=>{ st.dept=e.target.value; st.page=1; drawAdvanceApproval(); });
  $('#aaStatus').addEventListener('change', e=>{ st.status=e.target.value; st.page=1; drawAdvanceApproval(); });
  $('#aaReset').addEventListener('click', ()=>{ Object.assign(st, {dept:'', status:'', q:'', page:1}); renderAdvanceApproval(); });
  $('#aaQ').addEventListener('input', e=>{ st.q=e.target.value; st.page=1; drawAdvanceApproval(); });
  $('#aaPer').addEventListener('change', e=>{ st.per=+e.target.value; st.page=1; drawAdvanceApproval(); });
  $('#aaPrev').addEventListener('click', ()=>{ if(st.page>1){ st.page--; drawAdvanceApproval(); } });
  $('#aaNext').addEventListener('click', ()=>{ st.page++; drawAdvanceApproval(); });
  $('#aaPdf').addEventListener('click', exportAdvanceApprovalPdf);
  $('#aaXls').addEventListener('click', exportAdvanceApprovalExcel);
  drawAdvanceApproval();
}

function advanceApprovalRows(){
  const st = S.advApp, q = st.q.trim().toLowerCase();
  return (S.data.cash_advances||[]).filter(a=>{
    if(a.status!=='Pending') return false;   // hanya yang menunggu persetujuan; setelah disetujui pindah ke menu Pengeluaran Uang Muka
    if(st.dept && (a.department||'')!==st.dept) return false;
    if(st.status && a.status!==st.status) return false;
    if(q && ![a.form, a.department, a.program, a.pic, a.approved_by, a.approver_name, a.status, a.settlement]
      .some(v=>(v||'').toLowerCase().includes(q))) return false;
    return true;
  }).sort((a,b)=>{
    const rank = s => s==='Pending'?0 : s==='Draft'?1 : s==='Approved'?2 : s==='Diajukan untuk Jurnal'?3 : s==='Rejected'?4 : 5;
    return rank(a.status)-rank(b.status) || (b.date||'').localeCompare(a.date||'');
  });
}

function drawAdvanceApproval(){
  const st = S.advApp, rows = advanceApprovalRows();
  const totalPages = Math.max(1, Math.ceil(rows.length/st.per));
  st.page = Math.min(st.page, totalPages);
  const slice = rows.slice((st.page-1)*st.per, st.page*st.per);
  $('#aaBody').innerHTML = slice.length ? slice.map(a=>{
    const amt = advAmount(a);
    return `
    <tr>
      <td style="white-space:nowrap">${fmtD(a.date)}</td>
      <td style="white-space:nowrap; font-weight:700">${esc(a.form)}</td>
      <td class="muted">${esc(a.department||'—')}</td>
      <td class="muted">${esc(a.program||'—')}</td>
      <td class="muted">${esc(a.pic||'—')}</td>
      <td style="text-align:right; white-space:nowrap; font-weight:700">${fmtRp(amt)}</td>
      <td class="muted">${a.approved_by ? esc(a.approved_by)
        : (a.approver_name ? `<span title="Menunggu persetujuan">→ ${esc(a.approver_name)}</span>` : '—')}</td>
      <td style="text-align:center">${advStatusChip(a.status)}</td>
      <td class="row-act" style="text-align:center">
        <button class="icon-btn aa-view" data-id="${a.id}" title="Lihat detail" aria-label="Lihat detail">${IC.eye}</button>
        ${advApprovalActions(a)}
      </td>
    </tr>`;}).join('') : `<tr><td colspan="9" style="text-align:center;padding:34px;color:var(--muted)">No data available in table</td></tr>`;
  const tot = rows.reduce((s,a)=>s+advAmount(a),0);
  $('#aaFoot').innerHTML = rows.length ? `
    <tr class="bud-total">
      <td></td><td></td><td></td><td></td>
      <td style="text-align:right; font-weight:800">TOTAL</td>
      <td style="text-align:right; font-weight:800">${fmtRp(tot)}</td>
      <td></td><td></td><td></td>
    </tr>` : '';
  $('#aaInfo').textContent = rows.length
    ? `Showing ${(st.page-1)*st.per+1} to ${Math.min(st.page*st.per, rows.length)} of ${rows.length} entries`
    : 'Showing 0 to 0 of 0 entries';
  const nums = [];
  for(let n=1; n<=totalPages; n++){
    if(n===1 || n===totalPages || Math.abs(n-st.page)<=2) nums.push(n);
    else if(nums[nums.length-1]!=='…') nums.push('…');
  }
  $('#aaPages').innerHTML = nums.map(n=>n==='…'
    ? `<span class="page-ellipsis">…</span>`
    : `<button class="page-num ${n===st.page?'on':''}" data-p="${n}">${n}</button>`).join('');
  $$('#aaPages .page-num').forEach(b=>b.addEventListener('click', ()=>{ st.page=+b.dataset.p; drawAdvanceApproval(); }));
  $('#aaPrev').disabled = st.page<=1;
  $('#aaNext').disabled = st.page>=totalPages;
  const find = id => (S.data.cash_advances||[]).find(a=>a.id===+id);
  $$('.aa-view').forEach(b=>b.addEventListener('click', ()=>openCashAdvanceDetail(find(b.dataset.id))));
  $$('.aa-submit').forEach(b=>b.addEventListener('click', ()=>advanceTransition(find(b.dataset.id), 'Pending')));
  $$('.aa-approve').forEach(b=>b.addEventListener('click', ()=>advanceApprove(find(b.dataset.id))));
  $$('.aa-reject').forEach(b=>b.addEventListener('click', ()=>advanceReject(find(b.dataset.id))));
  $$('.aa-tojournal').forEach(b=>b.addEventListener('click', ()=>advanceTransition(find(b.dataset.id), 'Diajukan untuk Jurnal')));
  $$('.aa-journal').forEach(b=>b.addEventListener('click', ()=>advancePostJournal(find(b.dataset.id))));
}

/* Tombol aksi mengikuti tahap workflow */
function advApprovalActions(a){
  const S_ = a.status;
  if(S_==='Draft')
    return `<button class="btn btn-blue btn-sm aa-submit" data-id="${a.id}" style="padding:5px 10px" ${(hasPerm('manage_advance')||hasPerm('create_advance_request'))?'':'disabled'}>${IC.approve} Ajukan</button>`;
  if(S_==='Pending')
    return `<button class="btn btn-sm aa-approve" data-id="${a.id}" style="background:#22C55E;color:#fff;padding:5px 10px" ${(hasPerm('manage_advance')||hasPerm('approve_advance_request'))?'':'disabled'}>✓ Setujui</button>
            <button class="btn btn-sm aa-reject" data-id="${a.id}" style="background:#EF4444;color:#fff;padding:5px 10px" ${(hasPerm('manage_advance')||hasPerm('approve_advance_request'))?'':'disabled'}>✕ Tolak</button>`;
  if(S_==='Approved')
    return `<button class="btn btn-gold btn-sm aa-tojournal" data-id="${a.id}" style="padding:5px 10px" ${(hasPerm('manage_advance')||hasPerm('create_advance_journal_draft'))?'':'disabled'}>${IC.journal} Ajukan untuk Jurnal</button>`;
  if(S_==='Diajukan untuk Jurnal')
    return `<button class="btn btn-sm aa-journal" data-id="${a.id}" style="background:#6D28D9;color:#fff;padding:5px 10px" ${(hasPerm('manage_advance')||hasPerm('approve_advance_journal'))?'':'disabled'}>✓ Posting Jurnal</button>`;
  return '';   // Rejected / Sudah Dijurnal: tidak ada aksi lanjutan
}

async function advanceTransition(a, to){
  if(!a) return;
  if(to==='Pending' && !hasPerm('manage_advance') && !hasPerm('create_advance_request')){ Swal.fire('Anda tidak memiliki izin untuk mengajukan uang muka.'); return; }
  if(to==='Diajukan untuk Jurnal' && !hasPerm('manage_advance') && !hasPerm('create_advance_journal_draft')){ Swal.fire('Anda tidak memiliki izin untuk mengajukan jurnal.'); return; }
  const label = to==='Pending' ? 'Ajukan pengajuan uang muka untuk persetujuan'
    : 'Ajukan uang muka ini untuk dijurnal';
  if(!confirm(`${label} — ${a.form} (${fmtRp(advAmount(a))})?`)) return;
  const prev = {status:a.status};
  a.status = to;
  try{ await apiAdvanceSave(mapAdvance(a)); toast(to==='Pending'?'Diajukan untuk persetujuan':'Diajukan untuk jurnal'); drawAdvanceApproval(); }
  catch(err){ Object.assign(a, prev); Swal.fire(err.message); }
}

function openAdvanceApproveModal(a){
  if(!a || a.status!=='Pending') return;
  if(!hasPerm('manage_advance') && !hasPerm('approve_advance_request')){ Swal.fire('Anda tidak memiliki izin untuk menyetujui uang muka.'); return; }
  const users = (S.data.app_users||[]);
  const userOpts = users.map(u=>`<option value="${u.id}">${esc((u.full_name||u.username)+(u.email?' ('+u.email+')':''))}</option>`).join('');
  const items = a.items||[];
  const defTgl = a.pay_date || a.date || isoToday();
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Persetujuan uang muka" style="max-width:820px">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">UM</div>
        <div><h2>Detail Pengajuan Uang Muka</h2><div class="mh-sub">Persetujuan pengajuan uang muka</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="detail-grid">
          ${dItem('No Form', `<b>${esc(a.form)}</b>`)}
          ${dItem('Tanggal Pengajuan', fmtD(a.date))}
          ${dItem('Status', advStatusChip(a.status))}
          ${dItem('Departemen', esc(a.department||'-'))}
          ${dItem('Kegiatan', esc((a.code?a.code+' — ':'')+(a.program||'-')))}
          ${dItem('PIC', esc(a.pic||'-'))}
          ${dItem('Metode Pembayaran', esc(a.method||'-'))}
          ${dItem('Tanggal Pembayaran', a.pay_date?fmtD(a.pay_date):'-')}
          ${dItem('Nominal', `<b>${fmtRp(a.amount)}</b>`)}
        </div>
        <div class="detail-sect">Rincian Kebutuhan</div>
        <div class="table-wrap"><table class="data mini-table">
          <thead><tr><th>Keterangan</th><th style="text-align:center">Unit</th><th style="text-align:right">Harga Satuan</th><th style="text-align:right">Nilai</th></tr></thead>
          <tbody>${items.length?items.map(it=>`<tr><td>${esc(it.desc||'-')}</td><td style="text-align:center">${+it.unit||0}</td><td style="text-align:right">${fmtRp(it.price)}</td><td style="text-align:right">${fmtRp((+it.unit||0)*(+it.price||0))}</td></tr>`).join(''):`<tr><td colspan="4" style="text-align:center;color:var(--muted)">Tidak ada rincian</td></tr>`}</tbody>
          <tfoot><tr class="bud-total"><td colspan="3" style="text-align:right;font-weight:800">Total</td><td style="text-align:right;font-weight:800">${fmtRp(a.amount)}</td></tr></tfoot>
        </table></div>
        <div class="detail-sect">Persetujuan</div>
        <div class="form-grid" style="grid-template-columns:1fr 1fr; gap:16px 18px">
          <div class="f-item"><label for="apvTgl">Tanggal Disetujui <span class="req">*</span></label>
            <input type="date" id="apvTgl" value="${esc(defTgl)}">
            <div class="f-hint">Default dari Tanggal Pembayaran — menjadi tanggal draft jurnal (dapat diubah).</div></div>
          <div class="f-item"><label for="apvUser">Pilih User Approver <span class="req">*</span></label>
            <select id="apvUser">${userOpts}</select></div>
        </div>
      </div>
      <div class="modal-foot"><span style="flex:1"></span>
        <button class="btn btn-ghost" id="apvCancel">Batal</button>
        <button class="btn btn-blue" id="apvOk" style="background:#22C55E;border-color:#22C55E">Ya, Disetujui</button></div>
    </div>`);
  box.el.querySelector('#apvCancel').addEventListener('click', box.close);
  box.el.querySelector('#apvOk').addEventListener('click', async e=>{
    const tgl = box.el.querySelector('#apvTgl').value;
    const uid = +box.el.querySelector('#apvUser').value; const u = users.find(x=>x.id===uid);
    if(!tgl){ Swal.fire('Tanggal Disetujui wajib diisi.'); return; }
    if(!u){ Swal.fire('Pilih user approver.'); return; }
    e.target.disabled = true;
    const prev = {status:a.status, approved_by:a.approved_by, approved_date:a.approved_date, journal_date:a.journal_date};
    a.status = 'Approved'; a.approved_by = (u.full_name||u.username); a.approved_date = tgl; a.journal_date = tgl;
    try{ await apiAdvanceSave(mapAdvance(a)); toast('Uang muka disetujui oleh '+(u.full_name||u.username)); box.close(); drawAdvanceApproval(); }
    catch(err){ Object.assign(a, prev); e.target.disabled=false; Swal.fire(err.message); }
  });
}

async function advanceApprove(a){
  if(!a || a.status!=='Pending') return;
  if(!hasPerm('manage_advance') && !hasPerm('approve_advance_request')){ Swal.fire('Anda tidak memiliki izin untuk menyetujui uang muka.'); return; }
  openAdvanceApproveModal(a);
}

async function advanceReject(a){
  if(!a || a.status!=='Pending') return;
  if(!hasPerm('manage_advance') && !hasPerm('approve_advance_request')){ Swal.fire('Anda tidak memiliki izin untuk menolak uang muka.'); return; }
  const reason = prompt(`Alasan penolakan uang muka ${a.form} (opsional):`, '');
  if(reason===null) return;
  const prev = {status:a.status, approved_by:a.approved_by};
  a.status = 'Rejected'; a.approved_by = CURRENT_USER;
  try{ await apiAdvanceSave(mapAdvance(a)); toast('Uang muka ditolak'); drawAdvanceApproval(); }
  catch(err){ Object.assign(a, prev); Swal.fire(err.message); }
}

/* Posting jurnal: debit Uang Muka (11501), kredit Kas/Bank; bebani realisasi Anggaran Pengeluaran */
async function advancePostJournal(a){
  if(!a || a.status!=='Diajukan untuk Jurnal') return;
  if(!hasPerm('manage_advance') && !hasPerm('approve_advance_journal')){ Swal.fire('Anda tidak memiliki izin untuk posting jurnal.'); return; }
  const b = advBudget(a);
  const linked = b ? `\nRealisasi Anggaran Pengeluaran "${b.name}" akan bertambah ${fmtRp(advAmount(a))}.` : '';
  if(!confirm(`Posting jurnal uang muka ${a.form} (${fmtRp(advAmount(a))})?\nDebit ${a.adv_account||'11501'} — Uang Muka; Kredit ${a.bank||'-'} — Kas/Bank.${linked}`)) return;
  const prev = {status:a.status};
  a.status = 'Sudah Dijurnal';
  if(!a.settlement) a.settlement = nextSettlementNo();
  try{
    await apiAdvanceSave(mapAdvance(a));
    let synced = false;
    if(b){ synced = true; }   // realisasi tidak lagi ditambah manual — dihitung dari jurnal
    toast(synced ? 'Jurnal diposting — realisasi anggaran diperbarui' : 'Jurnal uang muka diposting');
    drawAdvanceApproval();
  }catch(err){ Object.assign(a, prev); Swal.fire(err.message); }
}

function nextSettlementNo(){
  const nums = (S.data.cash_advances||[]).map(a=>{ const m=(a.settlement||'').match(/^ADV-STL-(\d+)$/); return m?+m[1]:0; });
  return `ADV-STL-${String(Math.max(0,...nums)+1).padStart(5,'0')}`;
}

/* Kirim record utuh: server memilah kolom inti vs state workflow (JSONB). */
const mapAdvance = a => ({ ...a });

/* ---------- Export Approval Uang Muka ---------- */
function advApprovalFilterText(){
  const st = S.advApp;
  return [st.dept&&`Departemen: ${st.dept}`, st.status&&`Status: ${st.status}`,
    st.q.trim()&&`Kata kunci: "${st.q.trim()}"`].filter(Boolean).join('  ·  ');
}

function exportAdvanceApprovalExcel(){
  if(!libsReady('xlsx')) return;
  const rows = advanceApprovalRows();
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.map((a,i)=>({
    'No':i+1, 'Tanggal':a.date, 'No. Form':a.form, 'Departemen':a.department||'-',
    'Program':a.program||'-', 'PIC':a.pic||'-', 'Nominal':Math.round(advAmount(a)),
    'Diajukan Kepada':a.approver_name||'-', 'Disetujui Oleh':a.approved_by||'-', 'Status':a.status,
    'No. Pertanggungjawaban':a.settlement||'-'
  }))), 'Approval Uang Muka');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Info':'Filter Aktif','Nilai':advApprovalFilterText()||'Tidak ada'},
    {'Info':'Jumlah Pengajuan','Nilai':rows.length},
    {'Info':'Pending','Nilai':rows.filter(a=>a.status==='Pending').length},
    {'Info':'Approved','Nilai':rows.filter(a=>a.status==='Approved').length},
    {'Info':'Rejected','Nilai':rows.filter(a=>a.status==='Rejected').length},
    {'Info':'Diajukan untuk Jurnal','Nilai':rows.filter(a=>a.status==='Diajukan untuk Jurnal').length},
    {'Info':'Sudah Dijurnal','Nilai':rows.filter(a=>a.status==='Sudah Dijurnal').length},
    {'Info':'Total Nominal','Nilai':Math.round(rows.reduce((s,a)=>s+advAmount(a),0))},
    {'Info':'Tanggal Export','Nilai':TODAY.toLocaleDateString('id-ID')}
  ]), 'Info Export');
  XLSX.writeFile(wb, `ecclivion-approval-uang-muka-${today8()}.xlsx`);
  toast(`Excel approval uang muka (${rows.length} pengajuan) berhasil diunduh`);
}

function exportAdvanceApprovalPdf(){
  if(!libsReady('pdf')) return;
  const rows = advanceApprovalRows(), filt = advApprovalFilterText();
  const nPend = rows.filter(a=>a.status==='Pending').length;
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Approval Pengeluaran Uang Muka',
    `${rows.length} pengajuan · ${nPend} menunggu persetujuan · ${TODAY.toLocaleDateString('id-ID')}`);
  if(filt){
    doc.setFont('helvetica','italic'); doc.setFontSize(8.5); doc.setTextColor(122,82,0);
    doc.text(`Filter aktif — ${filt}`, 28, y); y += 14;
  }
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['Tanggal','No. Form','Departemen','Program','PIC','Nominal','Diajukan Kepada','Disetujui Oleh','Status']],
    body: rows.map(a=>[fmtD(a.date), a.form, a.department||'—', a.program||'—', a.pic||'—',
      fmtRp(advAmount(a)), a.approver_name||'—', a.approved_by||'—', a.status]),
    columnStyles:{0:{cellWidth:56}, 1:{cellWidth:90, fontStyle:'bold'}, 5:{halign:'right', cellWidth:80},
      8:{cellWidth:100}},
    didParseCell: d => {
      /* kolom Status kini di indeks 8 setelah penambahan "Diajukan Kepada" */
      if(d.section==='body' && d.column.index===8){
        const s = rows[d.row.index].status;
        d.cell.styles.textColor = s==='Sudah Dijurnal' ? [109,40,217]
          : s==='Approved' ? [21,140,90] : s==='Rejected' ? [200,52,52]
          : s==='Diajukan untuk Jurnal' ? [14,116,144] : s==='Pending' ? [176,120,0] : [104,117,138];
        d.cell.styles.fontStyle = 'bold';
      }
    }
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-approval-uang-muka-${today8()}.pdf`);
  toast(`PDF approval uang muka (${rows.length} pengajuan) berhasil diunduh`);
}
