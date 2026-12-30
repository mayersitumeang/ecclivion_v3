/* ============================================================
   JURNAL UTANG PENGELUARAN (payable recognition ledger)
   ============================================================ */
/* Turunan dari invoice Pengeluaran Dari Penagihan (AP) yang mengakui beban
   (punya akun anggaran/beban). Debit = akun beban; Kredit = akun utang/bank. */
function isExpenseAcct(code){
  const a = coaByCode(code);
  return !!a && ['Biaya','Beban'].includes(a.type);
}
function payableJournalNo(r){
  const tail = r.form || r.ref || r.number;
  return `AR-EXP-${tail}`;
}
function payableJournalEntries(){
  return (S.data.ap_invoices||[])
    .filter(r => ['Draft Jurnal','Diajukan Jurnal','Sudah Dijurnal'].includes(r.status))   // muncul setelah "Buat Draft Jurnal"
    .map(r => {
      const posted = r.status==='Sudah Dijurnal' || r.pay_status==='Lunas';
      const appr = r.status==='Sudah Dijurnal' ? 'Approved'
        : r.status==='Diajukan Jurnal' ? 'Pending'
        : (r.status==='Approved'||r.status==='Draft Jurnal') ? 'Draft'
        : r.status==='Ditolak' ? 'Ditolak' : 'Pending';
      return {
        no: payableJournalNo(r), modul:'Pengeluaran Dari Penagihan', date:(r.journal_date||r.approved_date||r.date),
        amount: (r.journal_lines && r.journal_lines.length)
          ? r.journal_lines.filter(l=>l.side==='D').reduce((a,l)=>a+(+l.amount||0),0) : +r.amount,
        posting: posted ? 'Posted' : 'Draft', approvalStatus: appr,
        keterangan: (r.items&&r.items[0]&&r.items[0].desc) || `Invoice ${r.number} — ${r.vendor||''}`,
        srcId: r.id, apStatus:r.status,
        lines: (r.journal_lines && r.journal_lines.length)
          ? r.journal_lines.map(l=>({code:l.code, side:l.side, amount:+l.amount||0})) : null,
        approverName: r.journal_approver_name||r.approved_by||null, approvedDate: r.journal_approved_date||null,
        debit:(()=>{ const l=(r.journal_lines||[]).find(x=>x.side==='D');
          const c=l?l.code:apDebitCoa(r); return {code:c, name:(coaByCode(c)||{}).name||''}; })(),
        credit:(()=>{ const l=(r.journal_lines||[]).find(x=>x.side==='K');
          const c=l?l.code:(coaByCode(r.payable_acc)?r.payable_acc:''); return {code:c, name:(coaByCode(c)||{}).name||''}; })(),
        chain:[{step:1,
          name: r.journal_approver_name || r.approver_name || r.approved_by || 'Sinode GKI',
          status: r.status==='Sudah Dijurnal' ? 'approved' : r.status==='Ditolak' ? 'rejected' : 'pending',
          at: r.journal_approved_date || null }]
      };
    })
    .sort((a,b)=>{
      const rank = p => p==='Draft'?0:1;
      return rank(a.posting)-rank(b.posting) || (b.date||'').localeCompare(a.date||'');
    });
}

function renderPayableJournal(){
  S.uj = S.uj || {q:'', year:'', month:'', from:'', to:'', per:10, page:1};
  const st = S.uj;
  const all = payableJournalEntries();
  const posted = all.filter(e=>e.posting==='Posted');
  const totDebit = all.reduce((s,e)=>s+e.amount,0);
  $('#content').innerHTML = `
    ${periodFilterCard('uj', st)}
    <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr); margin-bottom:16px">
      <div class="jr-kpi"><span>Total Jurnal</span><b style="color:var(--blue-600)">${fmtN(all.length)}</b></div>
      <div class="jr-kpi"><span>Terposting</span><b style="color:#0E8A60">${fmtN(posted.length)}</b></div>
      <div class="jr-kpi"><span>Total Debit</span><b style="color:#C56A00">${fmtRp(totDebit)}</b></div>
      <div class="jr-kpi"><span>Total Kredit</span><b style="color:#5D3FC0">${fmtRp(totDebit)}</b></div>
    </div>
    <div class="card table-card">
      <div style="padding:18px 18px 0; display:flex; align-items:center; gap:12px">
        <h3 style="text-transform:uppercase; font-size:12px; letter-spacing:.06em; color:var(--muted); margin:0">Daftar Jurnal Utang dari Pengeluaran Penagihan</h3>
        <span class="bar-spacer"></span>
        <button class="btn btn-ghost btn-sm" id="ujPdf" title="Unduh jurnal utang sebagai PDF (sesuai pencarian aktif)">${IC.download} PDF</button>
        <button class="btn btn-ghost btn-sm" id="ujXls" title="Unduh jurnal utang sebagai Excel (sesuai pencarian aktif)">${IC.download} Excel</button>
      </div>
      <div class="table-tools" style="padding:12px 18px; display:flex; align-items:center; gap:12px; flex-wrap:wrap">
        <label style="font-size:12px; color:var(--muted)">Tampilkan
          <select class="mini" id="ujPer">${[10,25,50,100].map(n=>`<option ${st.per===n?'selected':''}>${n}</option>`).join('')}</select> entri
        </label>
        <span class="bar-spacer"></span>
        ${fResetBtn('ujReset', ['q'].filter(k=>String(st[k]||'').trim()).length)}

        <div class="search-wrap" style="max-width:240px">${IC.search}
          <input class="search-input" id="ujQ" type="search" placeholder="kata kunci pencarian" value="${esc(st.q)}" aria-label="Cari jurnal utang">
        </div>
      </div>
      <div class="table-wrap">
        <table class="data bud-table">
          <thead><tr>
            <th>No Jurnal</th><th>Modul</th><th style="white-space:nowrap">Tanggal</th>
            <th>Akun Debit</th><th>Akun Kredit</th><th style="text-align:right">Nominal</th>
            <th>Keterangan</th><th style="text-align:center">Status</th>
            <th style="width:150px; text-align:center">Aksi</th>
          </tr></thead>
          <tbody id="ujBody"></tbody>
          <tfoot id="ujFoot"></tfoot>
        </table>
      </div>
      <div class="table-foot" style="display:flex; align-items:center; gap:10px; flex-wrap:wrap">
        <span id="ujInfo"></span><span class="bar-spacer"></span>
        <button class="btn btn-ghost btn-sm" id="ujPrev">Sebelumnya</button>
        <div class="page-btns" id="ujPages"></div>
        <button class="btn btn-ghost btn-sm" id="ujNext">Selanjutnya</button>
      </div>
    </div>`;
  $('#ujReset')?.addEventListener('click', ()=>{
    Object.assign(st, { q:'', page:1 }); renderPayableJournal(); });
  $('#ujQ').addEventListener('input', e=>{ st.q=e.target.value; st.page=1; drawPayableJournal(); });
  wirePeriodFilter('uj', st, drawPayableJournal);
  $('#ujPer').addEventListener('change', e=>{ st.per=+e.target.value; st.page=1; drawPayableJournal(); });
  $('#ujPrev').addEventListener('click', ()=>{ if(st.page>1){ st.page--; drawPayableJournal(); } });
  $('#ujNext').addEventListener('click', ()=>{ st.page++; drawPayableJournal(); });
  $('#ujPdf').addEventListener('click', exportPayableJournalPdf);
  $('#ujXls').addEventListener('click', exportPayableJournalExcel);
  drawPayableJournal();
}

function payableJournalRows(){
  const q = S.uj.q.trim().toLowerCase();
  return payableJournalEntries().filter(e=>{
    if(!periodMatch(S.uj, e.date)) return false;
    if(!q) return true;
    return [e.no, e.modul, e.keterangan, e.debit.code, coaFull(e.debit.code), e.credit.code, coaFull(e.credit.code), e.posting, e.approvalStatus]
      .some(v=>(v||'').toString().toLowerCase().includes(q));
  });
}

function drawPayableJournal(){
  const st = S.uj, rows = payableJournalRows();
  const totalPages = Math.max(1, Math.ceil(rows.length/st.per));
  st.page = Math.min(st.page, totalPages);
  const slice = rows.slice((st.page-1)*st.per, st.page*st.per);
  $('#ujBody').innerHTML = slice.length ? slice.map((e,idx)=>`
    <tr>
      <td style="white-space:nowrap; font-weight:700; color:var(--blue-600)">${esc(e.no)}</td>
      <td><span class="chip" style="background:#DDF6FB;color:#0E7490">${esc(e.modul)}</span></td>
      <td style="white-space:nowrap">${fmtD(e.date)}</td>
      <td style="font-size:12px">${acctCell(e.debit.code)}</td>
      <td style="font-size:12px">${acctCell(e.credit.code)}</td>
      <td style="text-align:right; white-space:nowrap; font-weight:700; color:#C56A00">${fmtRp(e.amount)}</td>
      <td class="muted" style="max-width:200px">${esc(e.keterangan||'—')}</td>
      <td style="text-align:center">${postingChip(e.posting)}</td>
      <td class="row-act" style="text-align:center">
        ${(e.posting==='Draft' && e.approvalStatus!=='Pending' && !((S.data.journal_approvals||[]).some(a=>a.ref===e.no && a.status==='Menunggu')))
          ? `<button class="btn btn-sm uj-approve" data-i="${(st.page-1)*st.per+idx}" style="background:#F0A202;color:#fff;padding:5px 10px" ${(hasPerm('manage_journal')||hasPerm('manage_expense'))?'':'disabled'}>Ajukan Approval</button>`
          : (e.posting==='Draft' ? `<span class="chip" style="background:#FFE9C7;color:#B07800; margin-right:4px">Menunggu Approval</span>` : '')}
        <button class="icon-btn uj-view" data-i="${(st.page-1)*st.per+idx}" title="Detail Jurnal" aria-label="Detail" style="color:var(--blue-600)">${IC.eye}</button>
        ${(e.apStatus==='Draft Jurnal') ? `<button class="icon-btn uj-edit" data-i="${(st.page-1)*st.per+idx}" title="Ubah akun jurnal" aria-label="Ubah akun jurnal" style="color:#C56A00;border-color:#F0C98A;background:#FFF6E6" ${(hasPerm('manage_journal')||hasPerm('manage_expense'))?'':'disabled'}>${IC.edit}</button>` : ''}
        ${(e.apStatus==='Draft Jurnal') ? `<button class="icon-btn danger uj-del" data-i="${(st.page-1)*st.per+idx}" title="Hapus draft jurnal" aria-label="Hapus draft jurnal" ${(hasPerm('manage_journal')||hasPerm('manage_expense'))?'':'disabled'}>${IC.trash}</button>` : ''}
      </td>
    </tr>`).join('') : `<tr><td colspan="9" style="text-align:center;padding:34px;color:var(--muted)">Belum ada jurnal utang. Jurnal terbentuk otomatis dari invoice Pengeluaran Dari Penagihan yang mengakui beban.</td></tr>`;
  const tot = rows.reduce((s,e)=>s+e.amount,0);
  $('#ujFoot').innerHTML = rows.length ? `
    <tr class="bud-total">
      <td></td><td></td><td></td><td></td>
      <td style="text-align:right; font-weight:800">TOTAL</td>
      <td style="text-align:right; font-weight:800; color:#C56A00">${fmtRp(tot)}</td>
      <td></td><td></td><td></td>
    </tr>` : '';
  $('#ujInfo').textContent = rows.length
    ? `Menampilkan ${(st.page-1)*st.per+1} sampai ${Math.min(st.page*st.per, rows.length)} dari ${rows.length} entri`
    : 'Menampilkan 0 sampai 0 dari 0 entri';
  const nums = [];
  for(let n=1; n<=totalPages; n++){
    if(n===1 || n===totalPages || Math.abs(n-st.page)<=2) nums.push(n);
    else if(nums[nums.length-1]!=='…') nums.push('…');
  }
  $('#ujPages').innerHTML = nums.map(n=>n==='…'
    ? `<span class="page-ellipsis">…</span>`
    : `<button class="page-num ${n===st.page?'on':''}" data-p="${n}">${n}</button>`).join('');
  $$('#ujPages .page-num').forEach(b=>b.addEventListener('click', ()=>{ st.page=+b.dataset.p; drawPayableJournal(); }));
  $('#ujPrev').disabled = st.page<=1;
  $('#ujNext').disabled = st.page>=totalPages;
  wireCoaLinks(document);
  const rowsAll = payableJournalRows();
  $$('.uj-view').forEach(b=>b.addEventListener('click', ()=>openExpenseJournalDetail(rowsAll[+b.dataset.i])));
  $$('.uj-edit').forEach(b=>b.addEventListener('click', ()=>{
    if(!hasPerm('manage_journal') && !hasPerm('manage_expense')) return;
    const e = rowsAll[+b.dataset.i]; const inv=(S.data.ap_invoices||[]).find(x=>x.id===e.srcId);
    if(inv) openApDraftJournalModal(inv);
  }));
  $$('.uj-del').forEach(b=>b.addEventListener('click', async ()=>{
    if(!hasPerm('manage_journal') && !hasPerm('manage_expense')) return;
    const e = rowsAll[+b.dataset.i]; const inv=(S.data.ap_invoices||[]).find(x=>x.id===e.srcId);
    if(!inv) return;
    if(inv.status!=='Draft Jurnal'){ toast('Jurnal yang sudah diajukan tidak dapat dihapus'); return; }
    if(!confirm(`Hapus draft jurnal ${e.no}?\n\nInvoice ${inv.number} akan kembali ke status Approved dan draft jurnal dapat dibuat ulang.`)) return;
    const prev = {status:inv.status, journal_lines:inv.journal_lines, journal_date:inv.journal_date};
    inv.status = 'Approved'; inv.journal_lines = null; inv.journal_date = null;
    try{ await apiApSave(mapAp(inv)); toast('Draft jurnal utang dihapus'); drawPayableJournal();
      if($('#apBody')) drawApInvoices(); }
    catch(err){ Object.assign(inv, prev); Swal.fire(err.message); }
  }));
  $$('.uj-approve').forEach(b=>b.addEventListener('click', ()=>submitPayableForApproval(rowsAll[+b.dataset.i])));
}

/* ---------- Export Jurnal Utang ---------- */
function exportPayableJournalExcel(){
  if(!libsReady('xlsx')) return;
  const rows = payableJournalRows();
  const data = rows.map((e,i)=>({
    'No':i+1, 'No Jurnal':e.no, 'Modul':e.modul, 'Tanggal':e.date,
    'Akun Debit':coaFull(e.debit.code), 'Akun Kredit':coaFull(e.credit.code),
    'Nominal':Math.round(e.amount), 'Keterangan':e.keterangan||'-',
    'Status Posting':e.posting, 'Status Approval':e.approvalStatus
  }));
  const tot = rows.reduce((s,e)=>s+e.amount,0);
  data.push({'No':'TOTAL','Nominal':Math.round(tot)});
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), 'Jurnal Utang');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Info':'Pencarian Aktif','Nilai':S.uj.q.trim()?`"${S.uj.q.trim()}"`:'Tidak ada'},
    {'Info':'Total Jurnal','Nilai':rows.length},
    {'Info':'Terposting','Nilai':rows.filter(e=>e.posting==='Posted').length},
    {'Info':'Total Debit','Nilai':Math.round(tot)},
    {'Info':'Total Kredit','Nilai':Math.round(tot)},
    {'Info':'Tanggal Export','Nilai':TODAY.toLocaleDateString('id-ID')}
  ]), 'Info Export');
  XLSX.writeFile(wb, `ecclivion-jurnal-utang-${today8()}.xlsx`);
  toast(`Excel jurnal utang (${rows.length} entri) berhasil diunduh`);
}

function exportPayableJournalPdf(){
  if(!libsReady('pdf')) return;
  const rows = payableJournalRows();
  const tot = rows.reduce((s,e)=>s+e.amount,0);
  const nPost = rows.filter(e=>e.posting==='Posted').length;
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Jurnal Utang',
    `${rows.length} jurnal · ${nPost} terposting · Total debit/kredit ${fmtRp(tot)} · ${TODAY.toLocaleDateString('id-ID')}`);
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['No Jurnal','Modul','Tanggal','Akun Debit','Akun Kredit','Nominal','Keterangan','Status']],
    body: rows.map(e=>[e.no, e.modul, fmtD(e.date), coaFull(e.debit.code),
      coaFull(e.credit.code), fmtRp(e.amount), e.keterangan||'—', e.posting]),
    columnStyles:{0:{cellWidth:110, fontStyle:'bold'}, 1:{cellWidth:96}, 2:{cellWidth:52},
      3:{cellWidth:110}, 4:{cellWidth:110}, 5:{halign:'right', cellWidth:70}, 7:{cellWidth:46}},
    foot: [['','','','','TOTAL', fmtRp(tot), '','']],
    footStyles:{fillColor:[222,232,244], textColor:NAVY, fontStyle:'bold', fontSize:8, halign:'right'},
    didParseCell: d => {
      if(d.section==='body' && d.column.index===7){
        d.cell.styles.textColor = rows[d.row.index].posting==='Posted' ? [21,140,90] : [104,117,138];
        d.cell.styles.fontStyle = 'bold';
      }
    }
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-jurnal-utang-${today8()}.pdf`);
  toast(`PDF jurnal utang (${rows.length} entri) berhasil diunduh`);
}
