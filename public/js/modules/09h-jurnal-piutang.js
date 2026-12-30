/* ============================================================
   JURNAL PIUTANG (piutang recognition ledger)
   ============================================================ */
/* Jurnal piutang dibangun dari invoice penagihan yang mengakui pendapatan
   (akun kredit bertipe Pendapatan). Debit = akun piutang (receivable);
   Kredit = akun pendapatan. Status Draft menunggu diajukan & disetujui
   melalui Approval Penerimaan; setelah invoice disetujui -> Posted. */
function isIncomeAcct(code){
  const a = coaByCode(code);
  return !!a && a.type === 'Pendapatan';
}
function arJournalNo(r){
  const tail = r.ref || r.form || r.number;
  return `AR-${tail}`;
}
function receivableJournalEntries(){
  const out = [];
  const pjInvIds = new Set(pjList().map(j=>j.invoice_id));
  // Jurnal piutang hasil workflow (Draft / Menunggu / Posted / Ditolak)
  pjList().forEach(j=>{
    out.push({ no:j.no, modul:'Piutang', date:j.date, debit:j.debit, credit:j.credit,
      amount:+j.amount, desc:j.desc||'', status:j.status, kind:'Piutang', srcId:j.invoice_id, pjId:j.id });
  });
  // Legacy: invoice Approved (mengakui pendapatan) yang belum punya record jurnal
  (S.data.ar_invoices||[])
    .filter(r => isIncomeAcct(r.budget_acc) && r.status==='Approved' && !pjInvIds.has(r.id))
    .forEach(r => out.push({
      no: arJournalNo(r), modul:'Piutang', date:r.date,
      debit: r.receivable_acc || r.bank, credit: r.budget_acc, amount:+r.amount,
      desc:`Jurnal piutang dari invoice penagihan ${r.number}`, status:'Posted', kind:'Piutang', srcId:r.id
    }));
  return out.sort((a,b)=>{
    const rank = s => s==='Draft'?0 : s==='Menunggu'?1 : s==='Ditolak'?2 : 3;
    return rank(a.status)-rank(b.status) || (b.date||'').localeCompare(a.date||'');
  });
}

function renderReceivableJournal(){
  S.arj = S.arj || {q:'', status:'', per:10, page:1};
  const st = S.arj;
  const all = receivableJournalEntries();
  const posted = all.filter(e=>e.status==='Posted');
  const totDebit = all.reduce((s,e)=>s+e.amount,0);
  $('#content').innerHTML = `
    <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr); margin-bottom:16px">
      <div class="jr-kpi"><span>Total Jurnal</span><b style="color:var(--blue-600)">${fmtN(all.length)}</b></div>
      <div class="jr-kpi"><span>Terposting</span><b style="color:#0E8A60">${fmtN(posted.length)}</b></div>
      <div class="jr-kpi"><span>Total Debit</span><b style="color:#C56A00">${fmtRp(totDebit)}</b></div>
      <div class="jr-kpi"><span>Total Kredit</span><b style="color:#5D3FC0">${fmtRp(totDebit)}</b></div>
    </div>
    <div class="card table-card">
      <div style="padding:18px 18px 0; display:flex; align-items:center; gap:12px">
        <h3 style="text-transform:uppercase; font-size:12px; letter-spacing:.06em; color:var(--muted); margin:0">Daftar Jurnal Piutang</h3>
        <span class="bar-spacer"></span>
        <button class="btn btn-ghost btn-sm" id="arjPdf" title="Unduh jurnal piutang sebagai PDF (sesuai pencarian aktif)">${IC.download} PDF</button>
        <button class="btn btn-ghost btn-sm" id="arjXls" title="Unduh jurnal piutang sebagai Excel (sesuai pencarian aktif)">${IC.download} Excel</button>
      </div>
      <div class="table-tools" style="padding:12px 18px; display:flex; align-items:center; gap:12px; flex-wrap:wrap">
        <label style="font-size:12px; color:var(--muted)">Tampilkan
          <select class="mini" id="arjPer">${[10,25,50,100].map(n=>`<option ${st.per===n?'selected':''}>${n}</option>`).join('')}</select> entri
        </label>
        <label style="font-size:12px; color:var(--muted)">Status
          <select class="mini" id="arjStatus"><option value="">Semua</option>
            ${RJ_STATUSES.map(s=>`<option ${st.status===s?'selected':''}>${s}</option>`).join('')}</select>
        </label>
        <span class="bar-spacer"></span>
        ${fResetBtn('arjReset', ['q', 'status'].filter(k=>String(st[k]||'').trim()).length)}

        <div class="search-wrap" style="max-width:240px">${IC.search}
          <input class="search-input" id="arjQ" type="search" placeholder="kata kunci pencarian" value="${esc(st.q)}" aria-label="Cari jurnal piutang">
        </div>
      </div>
      <div class="table-wrap">
        <table class="data bud-table">
          <thead><tr>
            <th>No Jurnal</th><th>Modul</th><th style="white-space:nowrap">Tanggal</th>
            <th>Akun Debit</th><th>Akun Kredit</th><th style="text-align:right">Nominal</th>
            <th>Keterangan</th><th style="text-align:center">Status</th><th style="width:230px; text-align:center">Aksi</th>
          </tr></thead>
          <tbody id="arjBody"></tbody>
          <tfoot id="arjFoot"></tfoot>
        </table>
      </div>
      <div class="table-foot" style="display:flex; align-items:center; gap:10px; flex-wrap:wrap">
        <span id="arjInfo"></span><span class="bar-spacer"></span>
        <button class="btn btn-ghost btn-sm" id="arjPrev">Sebelumnya</button>
        <div class="page-btns" id="arjPages"></div>
        <button class="btn btn-ghost btn-sm" id="arjNext">Selanjutnya</button>
      </div>
    </div>`;
  $('#arjReset')?.addEventListener('click', ()=>{
    Object.assign(st, { q:'', status:'', page:1 }); renderReceivableJournal(); });
  $('#arjQ').addEventListener('input', e=>{ st.q=e.target.value; st.page=1; drawReceivableJournal(); });
  $('#arjStatus').addEventListener('change', e=>{ st.status=e.target.value; st.page=1; drawReceivableJournal(); });
  $('#arjPer').addEventListener('change', e=>{ st.per=+e.target.value; st.page=1; drawReceivableJournal(); });
  $('#arjPrev').addEventListener('click', ()=>{ if(st.page>1){ st.page--; drawReceivableJournal(); } });
  $('#arjNext').addEventListener('click', ()=>{ st.page++; drawReceivableJournal(); });
  $('#arjPdf').addEventListener('click', exportReceivableJournalPdf);
  $('#arjXls').addEventListener('click', exportReceivableJournalExcel);
  drawReceivableJournal();
}

function arJournalRows(){
  const q = S.arj.q.trim().toLowerCase(), stt = S.arj.status;
  return receivableJournalEntries().filter(e=>{
    if(stt && e.status!==stt) return false;
    if(!q) return true;
    return [e.no, e.modul, e.desc, e.debit, coaFull(e.debit), e.credit, e.credit&&coaFull(e.credit), e.status]
      .some(v=>(v||'').toString().toLowerCase().includes(q));
  });
}

function drawReceivableJournal(){
  const st = S.arj, rows = arJournalRows();
  const totalPages = Math.max(1, Math.ceil(rows.length/st.per));
  st.page = Math.min(st.page, totalPages);
  const slice = rows.slice((st.page-1)*st.per, st.page*st.per);
  $('#arjBody').innerHTML = slice.length ? slice.map(e=>{
    const draft = e.status==='Draft';
    return `
    <tr>
      <td style="white-space:nowrap"><a href="#/penerimaan-penagihan" class="xref-link arj-src" data-id="${e.srcId}" style="font-family:inherit; font-weight:700">${esc(e.no)}</a></td>
      <td><span class="chip" style="background:#DDF6FB;color:#0E7490">${esc(e.modul)}</span></td>
      <td style="white-space:nowrap">${fmtD(e.date)}</td>
      <td style="font-size:12px">${acctCell(e.debit)}</td>
      <td style="font-size:12px">${acctCell(e.credit)}</td>
      <td style="text-align:right; white-space:nowrap; font-weight:700; color:#C56A00">${fmtRp(e.amount)}</td>
      <td class="muted" style="max-width:200px">${esc(e.desc||'—')}</td>
      <td style="text-align:center">${rjChip(e.status)}</td>
      <td class="row-act" style="text-align:center; white-space:nowrap">
        ${e.pjId && e.status==='Draft' ? `<button class="btn btn-sm arj-jsubmit" data-pj="${e.pjId}" style="background:#1257A6;color:#fff;padding:5px 10px" ${(hasPerm('manage_journal')||hasPerm('manage_receipt'))?'':'disabled'}>${IC.approve||''} Ajukan Approval</button>` : ''}
        ${e.pjId
          ? `<button class="icon-btn arj-detail" data-pj="${e.pjId}" title="Lihat" aria-label="Lihat detail">${IC.eye}</button>`
          : `<button class="icon-btn arj-view" data-id="${e.srcId}" title="Lihat sumber" aria-label="Lihat sumber">${IC.eye}</button>`}
      </td>
    </tr>`;}).join('') : `<tr><td colspan="9" style="text-align:center;padding:34px;color:var(--muted)">Belum ada jurnal piutang. Jurnal dibuat dari invoice penagihan yang sudah disetujui melalui tombol "Buat Draft Jurnal Piutang".</td></tr>`;
  const tot = rows.reduce((s,e)=>s+e.amount,0);
  $('#arjFoot').innerHTML = rows.length ? `
    <tr class="bud-total">
      <td></td><td></td><td></td><td></td>
      <td style="text-align:right; font-weight:800">TOTAL</td>
      <td style="text-align:right; font-weight:800; color:#C56A00">${fmtRp(tot)}</td>
      <td></td><td></td><td></td>
    </tr>` : '';
  $('#arjInfo').textContent = rows.length
    ? `Menampilkan ${(st.page-1)*st.per+1} sampai ${Math.min(st.page*st.per, rows.length)} dari ${rows.length} entri`
    : 'Menampilkan 0 sampai 0 dari 0 entri';
  const nums = [];
  for(let n=1; n<=totalPages; n++){
    if(n===1 || n===totalPages || Math.abs(n-st.page)<=2) nums.push(n);
    else if(nums[nums.length-1]!=='…') nums.push('…');
  }
  $('#arjPages').innerHTML = nums.map(n=>n==='…'
    ? `<span class="page-ellipsis">…</span>`
    : `<button class="page-num ${n===st.page?'on':''}" data-p="${n}">${n}</button>`).join('');
  $$('#arjPages .page-num').forEach(b=>b.addEventListener('click', ()=>{ st.page=+b.dataset.p; drawReceivableJournal(); }));
  $('#arjPrev').disabled = st.page<=1;
  $('#arjNext').disabled = st.page>=totalPages;
  wireCoaLinks(document);
  const find = id => (S.data.ar_invoices||[]).find(x=>x.id===+id);
  $$('.arj-view').forEach(b=>b.addEventListener('click', ()=>{ const r=find(b.dataset.id); if(r) openArInvoiceDetail(r); }));
  $$('.arj-src').forEach(a=>a.addEventListener('click', e=>{ e.preventDefault(); const r=find(a.dataset.id); if(r) openArInvoiceDetail(r); }));
  $$('.arj-jsubmit').forEach(b=>b.addEventListener('click', ()=>openReceivableJournalSubmit(pjById(b.dataset.pj))));
  $$('.arj-detail').forEach(b=>b.addEventListener('click', ()=>openReceivableJournalDetail(pjById(b.dataset.pj))));
}

/* Prosedur: ajukan jurnal piutang Draft untuk persetujuan (masuk Approval Penerimaan) */
async function submitReceivableJournal(r){
  if(!r || r.status!=='Draft') return;
  if(!confirm(`Ajukan jurnal piutang ${arJournalNo(r)} (${fmtRp(r.amount)}) untuk persetujuan?`)) return;
  const prev = {status:r.status};
  r.status = 'Pending';
  try{
    await apiInvoiceSave(r);
    toast('Jurnal piutang diajukan — menunggu persetujuan di Approval Penerimaan');
    if($('#arjBody')) drawReceivableJournal();
  }catch(err){ Object.assign(r, prev); Swal.fire(err.message); }
}

/* ---------- Export Jurnal Piutang ---------- */
function exportReceivableJournalExcel(){
  if(!libsReady('xlsx')) return;
  const rows = arJournalRows();
  const data = rows.map((e,i)=>({
    'No':i+1, 'No Jurnal':e.no, 'Modul':e.modul, 'Tanggal':e.date,
    'Akun Debit':coaFull(e.debit), 'Akun Kredit':coaFull(e.credit),
    'Nominal':Math.round(e.amount), 'Keterangan':e.desc||'-', 'Status':e.status
  }));
  const tot = rows.reduce((s,e)=>s+e.amount,0);
  data.push({'No':'TOTAL','Nominal':Math.round(tot)});
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), 'Jurnal Piutang');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Info':'Pencarian Aktif','Nilai':S.arj.q.trim()?`"${S.arj.q.trim()}"`:'Tidak ada'},
    {'Info':'Total Jurnal','Nilai':rows.length},
    {'Info':'Terposting','Nilai':rows.filter(e=>e.status==='Posted').length},
    {'Info':'Draft','Nilai':rows.filter(e=>e.status==='Draft').length},
    {'Info':'Total Debit','Nilai':Math.round(tot)},
    {'Info':'Total Kredit','Nilai':Math.round(tot)},
    {'Info':'Tanggal Export','Nilai':TODAY.toLocaleDateString('id-ID')}
  ]), 'Info Export');
  XLSX.writeFile(wb, `ecclivion-jurnal-piutang-${today8()}.xlsx`);
  toast(`Excel jurnal piutang (${rows.length} entri) berhasil diunduh`);
}

function exportReceivableJournalPdf(){
  if(!libsReady('pdf')) return;
  const rows = arJournalRows();
  const tot = rows.reduce((s,e)=>s+e.amount,0);
  const nPost = rows.filter(e=>e.status==='Posted').length;
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Jurnal Piutang',
    `${rows.length} jurnal · ${nPost} terposting · Total debit/kredit ${fmtRp(tot)} · ${TODAY.toLocaleDateString('id-ID')}`);
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['No Jurnal','Modul','Tanggal','Akun Debit','Akun Kredit','Nominal','Keterangan','Status']],
    body: rows.map(e=>[e.no, e.modul, fmtD(e.date), coaFull(e.debit),
      coaFull(e.credit), fmtRp(e.amount), e.desc||'—', e.status]),
    columnStyles:{0:{cellWidth:96, fontStyle:'bold'}, 1:{cellWidth:66}, 2:{cellWidth:56},
      3:{cellWidth:120}, 4:{cellWidth:130}, 5:{halign:'right', cellWidth:78}, 7:{cellWidth:46}},
    foot: [['','','','','TOTAL', fmtRp(tot), '','']],
    footStyles:{fillColor:[222,232,244], textColor:NAVY, fontStyle:'bold', fontSize:8, halign:'right'},
    didParseCell: d => {
      if(d.section==='body' && d.column.index===7){
        const s = rows[d.row.index].status;
        d.cell.styles.textColor = s==='Posted' ? [21,140,90] : s==='Ditolak' ? [200,52,52] : [176,120,0];
        d.cell.styles.fontStyle = 'bold';
      }
    }
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-jurnal-piutang-${today8()}.pdf`);
  toast(`PDF jurnal piutang (${rows.length} entri) berhasil diunduh`);
}
