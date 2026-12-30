/* ============================================================
   APPROVAL PENERIMAAN (tunai & penagihan)
   ============================================================ */
const U_STATUSES = ['Draft','Pending','Ditolak','Disetujui','Sudah Dijurnal'];

/* Baris terpadu dari penerimaan tunai + invoice penagihan */
function unifiedReceiptRows(){
  const st = S.rApp;
  const rows = [];
  (S.data.cash_receipts||[]).forEach(r=>{
    const act = actByCode(r.code);
    rows.push({ kind:'Tunai', id:r.id, date:r.date, doc:r.doc,
      dept: act ? actDept(r.code) : null, fund:r.fund, amount:+r.amount,
      approved_by:r.approved_by, ustatus:r.status||'Draft', src:r });
  });
  (S.data.ar_invoices||[]).forEach(r=>{
    const u = r.pay_status==='Diajukan' ? 'Pending'
      : r.pay_status==='Lunas' ? 'Sudah Dijurnal'
      : r.status==='Approved' ? 'Disetujui'
      : (r.status||'Draft');
    rows.push({ kind:'Penagihan', id:r.id, date:r.date, doc:r.number,
      dept:r.department, fund:r.fund, amount:+r.amount, pay: r.pay_status==='Diajukan',
      approved_by:r.approved_by, ustatus:u, src:r });
  });
  return rows.filter(x=>{
    if(x.ustatus!=='Pending') return false;   // hanya pengajuan yang menunggu keputusan
    if(st.year && fiscalYearOf(x.date)!==fiscalNorm(st.year)) return false;
    if(st.type && x.kind!==st.type) return false;
    if(st.dept && (x.dept||'')!==st.dept) return false;
    const q = st.q.trim().toLowerCase();
    if(q && ![x.doc, x.kind, x.dept, x.fund, x.approved_by, x.ustatus].some(v=>(v||'').toLowerCase().includes(q))) return false;
    return true;
  }).sort((a,b)=>{
    const rank = s => s==='Pending'?0 : s==='Draft'?1 : s==='Ditolak'?2 : 3;
    return rank(a.ustatus)-rank(b.ustatus) || b.date.localeCompare(a.date);
  });
}

function renderReceiptApproval(){
  const years = fiscalYearList();
  S.rApp = S.rApp || {year: '', dept:'', status:'', type:'', q:'', per:10, page:1};
  const st = S.rApp;
  const depts = [...new Set([
    ...((S.data.ar_invoices||[]).map(r=>r.department)),
    ...((S.data.cash_receipts||[]).map(r=>actDept(r.code)))
  ].filter(Boolean))].sort();
  $('#content').innerHTML = `
    <div class="bud-pills">
      <span class="bar-spacer"></span>
      <button class="btn btn-ghost btn-sm" id="raPdf" title="Unduh daftar approval penerimaan sebagai PDF (sesuai filter aktif)">${IC.download} PDF</button>
      <button class="btn btn-ghost btn-sm" id="raXls" title="Unduh daftar approval penerimaan sebagai Excel (sesuai filter aktif)">${IC.download} Excel</button>
    </div>
    <div class="card" style="padding:14px 18px; margin-bottom:14px; display:flex; gap:14px; flex-wrap:wrap; align-items:flex-end">
      <div class="f-item" style="min-width:130px"><label for="raYear">Tahun</label>
        <select id="raYear"><option value="">Semua</option>
          ${years.map(y=>`<option ${st.year===y?'selected':''}>${y}</option>`).join('')}</select>
      </div>
      <div class="f-item" style="min-width:220px"><label for="raDept">Departemen</label>
        <select id="raDept"><option value="">Semua</option>
          ${depts.map(dp=>`<option ${st.dept===dp?'selected':''}>${esc(dp)}</option>`).join('')}</select>
      </div>
      <div class="f-item" style="min-width:150px"><label for="raType">Tipe</label>
        <select id="raType"><option value="">Semua</option>
          ${['Tunai','Penagihan'].map(t=>`<option ${st.type===t?'selected':''}>${t}</option>`).join('')}</select>
      </div>
      <button class="btn btn-ghost btn-sm" id="raReset" style="margin-bottom:2px">Reset Filter</button>
    </div>
    <div class="card table-card">
      <div class="table-tools" style="padding:16px 18px 10px; display:flex; align-items:center; gap:12px; flex-wrap:wrap">
        <label style="font-size:12px; color:var(--muted)">Tampilkan
          <select class="mini" id="raPer">${[10,25,50,100].map(n=>`<option ${st.per===n?'selected':''}>${n}</option>`).join('')}</select> entri
        </label>
        <span class="bar-spacer"></span>
        <div class="search-wrap" style="max-width:260px">${IC.search}
          <input class="search-input" id="raQ" type="search" placeholder="kata kunci pencarian" value="${esc(st.q)}" aria-label="Cari approval penerimaan">
        </div>
      </div>
      <div class="table-wrap">
        <table class="data bud-table">
          <thead><tr>
            <th>Jenis</th><th style="white-space:nowrap">Tanggal</th><th>No. Bukti</th>
            <th>Departemen / Tipe Dana</th><th style="text-align:right">Nominal</th>
            <th>Disetujui Oleh</th><th style="text-align:center">Status</th>
            <th style="width:130px; text-align:center">Aksi</th>
          </tr></thead>
          <tbody id="raBody"></tbody>
        </table>
      </div>
      <div class="table-foot" style="display:flex; align-items:center; gap:10px; flex-wrap:wrap">
        <span id="raInfo"></span><span class="bar-spacer"></span>
        <button class="btn btn-ghost btn-sm" id="raPrev">Sebelumnya</button>
        <div class="page-btns" id="raPages"></div>
        <button class="btn btn-ghost btn-sm" id="raNext">Selanjutnya</button>
      </div>
    </div>`;
  $('#raYear').addEventListener('change', e=>{ st.year=e.target.value; st.page=1; drawReceiptApproval(); });
  $('#raDept').addEventListener('change', e=>{ st.dept=e.target.value; st.page=1; drawReceiptApproval(); });
  $('#raType').addEventListener('change', e=>{ st.type=e.target.value; st.page=1; drawReceiptApproval(); });
  $('#raReset').addEventListener('click', ()=>{ Object.assign(st, {year:years[0]||'', dept:'', status:'', type:'', q:'', page:1}); renderReceiptApproval(); });
  $('#raQ').addEventListener('input', e=>{ st.q=e.target.value; st.page=1; drawReceiptApproval(); });
  $('#raPer').addEventListener('change', e=>{ st.per=+e.target.value; st.page=1; drawReceiptApproval(); });
  $('#raPrev').addEventListener('click', ()=>{ if(st.page>1){ st.page--; drawReceiptApproval(); } });
  $('#raNext').addEventListener('click', ()=>{ st.page++; drawReceiptApproval(); });
  $('#raPdf').addEventListener('click', exportReceiptApprovalPdf);
  $('#raXls').addEventListener('click', exportReceiptApprovalExcel);
  drawReceiptApproval();
}

const kindChip = k => k==='Tunai'
  ? `<span class="chip" style="background:#E3ECFB;color:#1257A6">Tunai</span>`
  : `<span class="chip" style="background:#EFE9FB;color:#5D3FC0">Penagihan</span>`;

function drawReceiptApproval(){
  const st = S.rApp, rows = unifiedReceiptRows();
  const totalPages = Math.max(1, Math.ceil(rows.length/st.per));
  st.page = Math.min(st.page, totalPages);
  const slice = rows.slice((st.page-1)*st.per, st.page*st.per);
  $('#raBody').innerHTML = slice.length ? slice.map(x=>`
    <tr>
      <td>${kindChip(x.kind)}</td>
      <td style="white-space:nowrap">${fmtD(x.date)}</td>
      <td style="font-weight:700">${esc(x.doc)}</td>
      <td class="muted" style="font-size:12px">${esc(x.dept||'—')} / ${esc(x.fund||'—')}</td>
      <td style="text-align:right; white-space:nowrap; font-weight:700">${fmtRp(x.amount)}</td>
      <td class="muted">${esc(x.approved_by||'—')}</td>
      <td style="text-align:center">${uStatusChip(x.ustatus)}</td>
      <td class="row-act" style="text-align:center">
        ${x.ustatus==='Pending'?`
        <button class="icon-btn ra-ok" data-kind="${x.kind}" data-id="${x.id}" title="Setujui" aria-label="Setujui" style="color:#0E8A60" ${(hasPerm('manage_receipt')||hasPerm('approve_receipt'))?'':'disabled'}>✓</button>
        <button class="icon-btn danger ra-no" data-kind="${x.kind}" data-id="${x.id}" title="Tolak" aria-label="Tolak" ${(hasPerm('manage_receipt')||hasPerm('approve_receipt'))?'':'disabled'}>✕</button>`:''}
        <button class="icon-btn ra-view" data-kind="${x.kind}" data-id="${x.id}" title="Lihat" aria-label="Lihat detail">${IC.eye}</button>
      </td>
    </tr>`).join('') : `<tr><td colspan="8" style="text-align:center;padding:34px;color:var(--muted)">Tidak ada data yang tersedia pada tabel ini</td></tr>`;
  $('#raInfo').textContent = rows.length
    ? `Menampilkan ${(st.page-1)*st.per+1} sampai ${Math.min(st.page*st.per, rows.length)} dari ${rows.length} entri`
    : 'Menampilkan 0 sampai 0 dari 0 entri';
  const nums = [];
  for(let n=1; n<=totalPages; n++){
    if(n===1 || n===totalPages || Math.abs(n-st.page)<=2) nums.push(n);
    else if(nums[nums.length-1]!=='…') nums.push('…');
  }
  $('#raPages').innerHTML = totalPages>1 ? nums.map(n=>n==='…'
    ? `<span class="page-ellipsis">…</span>`
    : `<button class="page-num ${n===st.page?'on':''}" data-p="${n}">${n}</button>`).join('') : '';
  $$('#raPages .page-num').forEach(b=>b.addEventListener('click', ()=>{ st.page=+b.dataset.p; drawReceiptApproval(); }));
  $('#raPrev').disabled = st.page<=1;
  $('#raNext').disabled = st.page>=totalPages;
  const findSrc = (kind,id) => kind==='Tunai'
    ? (S.data.cash_receipts||[]).find(r=>r.id===+id)
    : (S.data.ar_invoices||[]).find(r=>r.id===+id);
  $$('.ra-view').forEach(b=>b.addEventListener('click', ()=>{
    const src = findSrc(b.dataset.kind, b.dataset.id);
    if(b.dataset.kind==='Tunai') openCashReceiptDetail(src); else openArInvoiceDetail(src);
  }));
  $$('.ra-ok').forEach(b=>b.addEventListener('click', ()=>{
    if(!hasPerm('manage_receipt') && !hasPerm('approve_receipt')){ Swal.fire('Anda tidak memiliki izin untuk menyetujui penerimaan.'); return; }
    const src = findSrc(b.dataset.kind, b.dataset.id);
    if(b.dataset.kind==='Tunai'){ openCashReceiptDetail(src, 'approve'); return; }
    if(b.dataset.kind==='Penagihan' && src && src.status==='Pending'){ openArInvoiceDetail(src, 'approve'); return; }
    decideReceipt(src, b.dataset.kind, true);
  }));
  $$('.ra-no').forEach(b=>b.addEventListener('click', ()=>{
    if(!hasPerm('manage_receipt') && !hasPerm('approve_receipt')){ Swal.fire('Anda tidak memiliki izin untuk menolak penerimaan.'); return; }
    decideReceipt(findSrc(b.dataset.kind, b.dataset.id), b.dataset.kind, false);
  }));
}

async function decideReceipt(src, kind, ok){
  if(!src) return;
  if(!hasPerm('manage_receipt') && !hasPerm('approve_receipt')){ Swal.fire('Anda tidak memiliki izin untuk menyetujui/menolak penerimaan.'); return; }
  const doc = kind==='Tunai' ? src.doc : src.number;
  const isPayment = (kind==='Penagihan' && src.pay_status==='Diajukan');
  const label = isPayment ? 'penerimaan uang' : 'penerimaan ' + kind.toLowerCase();

  /* Penolakan cukup dikonfirmasi */
  if(!ok){
    const alasan = prompt(`Alasan penolakan ${label} ${doc} (opsional):`, '');
    if(alasan===null) return;
    const prevT = {status:src.status, pay_status:src.pay_status, approved_by:src.approved_by};
    if(isPayment) src.pay_status = 'Belum Lunas';
    else src.status = 'Ditolak';
    src.approved_by = (typeof authName==='function' ? authName() : CURRENT_USER);
    src.reject_reason = alasan || null;
    try{
      if(kind==='Tunai') await apiReceiptSave(src); else await apiInvoiceSave(src);
      toast(`${label.charAt(0).toUpperCase()+label.slice(1)} ditolak`);
      if($('#raBody')) drawReceiptApproval();
    }catch(err){ Object.assign(src, prevT); Swal.fire(err.message); }
    return;
  }

  /* Persetujuan: catat tanggal disetujui dan siapa yang menyetujui */
  const box = modal(`
    <div class="modal sm" role="dialog" aria-modal="true" aria-label="Setujui penerimaan" style="max-width:560px">
      <div class="modal-head"><div class="avatar-l" style="font-size:11px">${isPayment?'Rp':'PN'}</div>
        <div><h2>Setujui ${esc(label.charAt(0).toUpperCase()+label.slice(1))}</h2>
        <div class="mh-sub">${esc(doc)} · ${fmtRp(src.amount)}</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button></div>
      <div class="modal-body">
        <div class="detail-grid">
          ${dItem('Nomor', `<b>${esc(doc)}</b>`)}
          ${dItem('Tanggal Transaksi', fmtD(src.date))}
          ${dItem(kind==='Tunai'?'Penyetor':'Customer', esc(src.customer||'—'))}
          ${dItem('Nominal', `<b>${fmtRp(src.amount)}</b>`)}
        </div>
        ${approvalBlock('rcApv', { date: src.approved_date, by: src.approved_by,
          userId: src.approved_by_id, konteks:'persetujuan penerimaan' })}
      </div>
      <div class="modal-foot"><span style="flex:1"></span>
        <button class="btn btn-ghost" id="rcCancel">Batal</button>
        <button class="btn btn-blue" id="rcOk" style="background:#22C55E;border-color:#22C55E">Ya, Disetujui</button>
      </div>
    </div>`);
  box.el.querySelector('#rcCancel').addEventListener('click', box.close);
  box.el.querySelector('#rcOk').addEventListener('click', async ev=>{
    const apv = readApproval(box.el, 'rcApv', { konteks:'persetujuan penerimaan' });
    if(!apv) return;
    ev.target.disabled = true;
    const prev = {status:src.status, pay_status:src.pay_status, approved_by:src.approved_by,
      approved_date:src.approved_date, approved_by_id:src.approved_by_id};
    if(isPayment) src.pay_status = 'Disetujui';
    else src.status = (kind==='Tunai') ? 'Disetujui' : 'Approved';
    src.approved_by = apv.name;
    src.approved_date = apv.date;
    src.approved_by_id = apv.user.id;
    try{
      if(kind==='Tunai') await apiReceiptSave(src); else await apiInvoiceSave(src);
      toast(`${label.charAt(0).toUpperCase()+label.slice(1)} disetujui oleh ${apv.name} per ${fmtD(apv.date)}`);
      box.close();
      if($('#raBody')) drawReceiptApproval();
    }catch(err){ Object.assign(src, prev); ev.target.disabled=false; Swal.fire(err.message); }
  });
}

/* ---------- Export Approval Penerimaan ---------- */
function receiptApprovalFilterText(){
  const st = S.rApp;
  return [st.year&&`Tahun: ${st.year}`, st.dept&&`Departemen: ${st.dept}`,
    st.status&&`Status: ${st.status}`, st.type&&`Tipe: ${st.type}`,
    st.q.trim()&&`Kata kunci: "${st.q.trim()}"`].filter(Boolean).join('  ·  ');
}

function exportReceiptApprovalExcel(){
  if(!libsReady('xlsx')) return;
  const rows = unifiedReceiptRows();
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.map((x,i)=>({
    'No':i+1, 'Jenis':x.kind, 'Tanggal':x.date, 'No. Bukti':x.doc,
    'Departemen':x.dept||'-', 'Tipe Dana':x.fund||'-',
    'Nominal':Math.round(x.amount), 'Disetujui Oleh':x.approved_by||'-', 'Status':x.ustatus
  }))), 'Approval Penerimaan');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Info':'Filter Aktif','Nilai':receiptApprovalFilterText()||'Tidak ada'},
    {'Info':'Jumlah Entry','Nilai':rows.length},
    {'Info':'Pending','Nilai':rows.filter(x=>x.ustatus==='Pending').length},
    {'Info':'Disetujui','Nilai':rows.filter(x=>x.ustatus==='Disetujui').length},
    {'Info':'Sudah Dijurnal','Nilai':rows.filter(x=>x.ustatus==='Sudah Dijurnal').length},
    {'Info':'Total Nominal','Nilai':Math.round(rows.reduce((s,x)=>s+x.amount,0))},
    {'Info':'Tanggal Export','Nilai':TODAY.toLocaleDateString('id-ID')}
  ]), 'Info Export');
  XLSX.writeFile(wb, `ecclivion-approval-penerimaan-${today8()}.xlsx`);
  toast(`Excel approval penerimaan (${rows.length} entry) berhasil diunduh`);
}

function exportReceiptApprovalPdf(){
  if(!libsReady('pdf')) return;
  const rows = unifiedReceiptRows(), filt = receiptApprovalFilterText();
  const nPend = rows.filter(x=>x.ustatus==='Pending').length;
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Approval Penerimaan',
    `${rows.length} entry · ${nPend} menunggu persetujuan · ${TODAY.toLocaleDateString('id-ID')}`);
  if(filt){
    doc.setFont('helvetica','italic'); doc.setFontSize(8.5); doc.setTextColor(122,82,0);
    doc.text(`Filter aktif — ${filt}`, 28, y); y += 14;
  }
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['Jenis','Tanggal','No. Bukti','Departemen / Tipe Dana','Nominal','Disetujui Oleh','Status']],
    body: rows.map(x=>[x.kind, fmtD(x.date), x.doc, `${x.dept||'—'} / ${x.fund||'—'}`,
      fmtRp(x.amount), x.approved_by||'—', x.ustatus]),
    columnStyles:{0:{cellWidth:60}, 1:{cellWidth:60}, 2:{cellWidth:78, fontStyle:'bold'},
      4:{halign:'right', cellWidth:90}, 6:{cellWidth:74}},
    didParseCell: d => {
      if(d.section!=='body') return;
      const x = rows[d.row.index];
      if(d.column.index===0){
        d.cell.styles.textColor = x.kind==='Tunai' ? [18,87,166] : [93,63,192];
        d.cell.styles.fontStyle = 'bold';
      }
      if(d.column.index===6){
        d.cell.styles.textColor =
          x.ustatus==='Sudah Dijurnal' ? [18,87,166] :
          x.ustatus==='Disetujui' ? [21,140,90] :
          x.ustatus==='Pending' ? [176,120,0] :
          x.ustatus==='Ditolak' ? [200,52,52] : [104,117,138];
        d.cell.styles.fontStyle = 'bold';
      }
    }
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-approval-penerimaan-${today8()}.pdf`);
  toast(`PDF approval penerimaan (${rows.length} entry) berhasil diunduh`);
}
