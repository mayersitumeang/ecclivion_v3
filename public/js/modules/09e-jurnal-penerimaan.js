/* ============================================================
   JURNAL PENERIMAAN (derived ledger, read-only)
   ============================================================ */
/* Jurnal dibangun otomatis dari penerimaan tunai yang Sudah Dijurnal
   dan invoice penagihan yang sudah Lunas. Debit = kas/bank; Kredit =
   akun pendapatan (income_account) atau piutang (invoice). */
function receiptJournalEntries(){
  const out = [];
  const rjReceiptIds = new Set(rjList().map(j=>j.receipt_id));
  // Jurnal penerimaan hasil workflow (Draft / Menunggu / Posted) — dari kas tunai maupun pelunasan invoice
  rjList().forEach(j=>{
    out.push({ no:j.no, modul: j.kind==='Penerimaan' ? 'Penerimaan Dari Penagihan' : 'Penerimaan Tunai', date:j.date, debit:j.debit,
      credit:j.credit, amount:+j.amount, desc:j.desc||'', status:j.status,
      kind: j.kind==='Penerimaan' ? 'Penagihan' : 'Tunai', srcId: j.receipt_id || j.invoice_id, rjId:j.id });
  });
  const rjInvoiceIds = new Set(rjList().filter(j=>j.kind==='Penerimaan').map(j=>j.invoice_id));
  // Penerimaan lama yang sudah dijurnal tapi belum punya record jurnal (data awal)
  (S.data.cash_receipts||[]).filter(r=>r.status==='Sudah Dijurnal' && !rjReceiptIds.has(r.id)).forEach(r=>{
    out.push({
      no: 'INC-'+r.doc, modul: 'Penerimaan Tunai', date: r.date,
      debit: r.bank, credit: r.income_account || null,
      amount: +r.amount, desc: r.desc || '', status: 'Posted',
      kind: 'Tunai', srcId: r.id
    });
  });
  (S.data.ar_invoices||[]).filter(r=>r.pay_status==='Lunas' && !rjInvoiceIds.has(r.id)).forEach(r=>{
    out.push({
      no: r.number, modul: r.source==='Opening Balance' ? 'Penerimaan Tunai' : 'Penerimaan Lainnya',
      date: r.paid_date || r.date,
      debit: r.bank, credit: r.budget_acc || null,
      amount: +r.amount, desc: r.ref ? `${r.ref} — ${r.customer}` : `Diterima pembayaran Invoice ${r.number} — ${r.customer}`,
      status: 'Posted', kind: 'Penagihan', srcId: r.id
    });
  });
  return out.sort((a,b)=>b.date.localeCompare(a.date) || a.no.localeCompare(b.no));
}

function renderReceiptJournal(){
  S.jrnl = S.jrnl || {q:'', status:'', year:'', month:'', from:'', to:'', per:10, page:1};
  const st = S.jrnl;
  const all = receiptJournalEntries();
  const posted = all.filter(e=>e.status==='Posted');
  const totDebit = all.reduce((s,e)=>s+e.amount,0);
  const totKredit = all.reduce((s,e)=>s+e.amount,0);
  $('#content').innerHTML = `
    <div class="card" style="padding:14px 18px; margin-bottom:14px; display:flex; gap:14px; flex-wrap:wrap; align-items:flex-end">
      <div class="f-item" style="min-width:130px"><label for="jrYear">Tahun</label>
        <select id="jrYear"><option value="">Semua</option>${fiscalYearList().map(y=>`<option ${st.year==''+y?'selected':''}>${y}</option>`).join('')}</select>
      </div>
      <div class="f-item" style="min-width:150px"><label for="jrMonth">Bulan</label>
        <select id="jrMonth"><option value="">Semua Bulan</option>
          ${MONTH_ID.map((m,i)=>`<option value="${i+1}" ${st.month==''+(i+1)?'selected':''}>${m}</option>`).join('')}</select>
      </div>
      <div class="f-item" style="min-width:150px"><label for="jrFrom">Dari Tanggal</label><input type="date" id="jrFrom" value="${esc(st.from||'')}"></div>
      <div class="f-item" style="min-width:150px"><label for="jrTo">Sampai Tanggal</label><input type="date" id="jrTo" value="${esc(st.to||'')}"></div>
      <button class="btn btn-blue btn-sm" id="jrApply" style="margin-bottom:2px">Terapkan</button>
      <button class="btn btn-ghost btn-sm" id="jrReset" style="margin-bottom:2px">Reset</button>
    </div>
    <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr); margin-bottom:16px">
      <div class="jr-kpi"><span>Total Jurnal</span><b style="color:var(--blue-600)">${fmtN(all.length)}</b></div>
      <div class="jr-kpi"><span>Terposting</span><b style="color:#0E8A60">${fmtN(posted.length)}</b></div>
      <div class="jr-kpi"><span>Total Debit</span><b style="color:#C56A00">${fmtRp(totDebit)}</b></div>
      <div class="jr-kpi"><span>Total Kredit</span><b style="color:#5D3FC0">${fmtRp(totKredit)}</b></div>
    </div>
    <div class="card table-card">
      <div style="padding:18px 18px 0"><h3 style="text-transform:uppercase; font-size:12px; letter-spacing:.06em; color:var(--muted)">Daftar Jurnal Semua Modul Penerimaan</h3></div>
      <div class="table-tools" style="padding:12px 18px; display:flex; align-items:center; gap:12px; flex-wrap:wrap">
        <label style="font-size:12px; color:var(--muted)">Tampilkan
          <select class="mini" id="jrPer">${[10,25,50,100].map(n=>`<option ${st.per===n?'selected':''}>${n}</option>`).join('')}</select> entri
        </label>
        <label style="font-size:12px; color:var(--muted)">Status
          <select class="mini" id="jrStatus"><option value="">Semua</option>
            ${RJ_STATUSES.map(s=>`<option ${st.status===s?'selected':''}>${s}</option>`).join('')}</select>
        </label>
        <span class="bar-spacer"></span>
        <button class="btn btn-ghost btn-sm" id="jrPdf" title="Unduh jurnal penerimaan sebagai PDF (sesuai pencarian aktif)">${IC.download} PDF</button>
        <button class="btn btn-ghost btn-sm" id="jrXls" title="Unduh jurnal penerimaan sebagai Excel (sesuai pencarian aktif)">${IC.download} Excel</button>
        <div class="search-wrap" style="max-width:240px">${IC.search}
          <input class="search-input" id="jrQ" type="search" placeholder="kata kunci pencarian" value="${esc(st.q)}" aria-label="Cari jurnal">
        </div>
      </div>
      <div class="table-wrap">
        <table class="data bud-table">
          <thead><tr>
            <th>No Jurnal</th><th>Modul</th><th style="white-space:nowrap">Tanggal</th>
            <th>Akun Debit</th><th>Akun Kredit</th><th style="text-align:right">Nominal</th>
            <th>Keterangan</th><th style="text-align:center">Status</th><th style="width:220px; text-align:center">Aksi</th>
          </tr></thead>
          <tbody id="jrBody"></tbody>
          <tfoot id="jrFoot"></tfoot>
        </table>
      </div>
      <div class="table-foot" style="display:flex; align-items:center; gap:10px; flex-wrap:wrap">
        <span id="jrInfo"></span><span class="bar-spacer"></span>
        <button class="btn btn-ghost btn-sm" id="jrPrev">Sebelumnya</button>
        <div class="page-btns" id="jrPages"></div>
        <button class="btn btn-ghost btn-sm" id="jrNext">Selanjutnya</button>
      </div>
    </div>`;
  $('#jrApply').addEventListener('click', ()=>{ st.year=$('#jrYear').value; st.month=$('#jrMonth').value; st.from=$('#jrFrom').value; st.to=$('#jrTo').value; st.page=1; drawReceiptJournal(); });
  $('#jrReset').addEventListener('click', ()=>{ Object.assign(st, {year:'',month:'',from:'',to:'',q:'',status:'',page:1}); renderReceiptJournal(); });
  $('#jrQ').addEventListener('input', e=>{ st.q=e.target.value; st.page=1; drawReceiptJournal(); });
  $('#jrStatus').addEventListener('change', e=>{ st.status=e.target.value; st.page=1; drawReceiptJournal(); });
  $('#jrPer').addEventListener('change', e=>{ st.per=+e.target.value; st.page=1; drawReceiptJournal(); });
  $('#jrPrev').addEventListener('click', ()=>{ if(st.page>1){ st.page--; drawReceiptJournal(); } });
  $('#jrNext').addEventListener('click', ()=>{ st.page++; drawReceiptJournal(); });
  $('#jrPdf').addEventListener('click', exportReceiptJournalPdf);
  $('#jrXls').addEventListener('click', exportReceiptJournalExcel);
  drawReceiptJournal();
}

function journalRows(){
  const st = S.jrnl, q = st.q.trim().toLowerCase(), stt = st.status;
  return receiptJournalEntries().filter(e=>{
    if(stt && e.status!==stt) return false;
    if(st.year && fiscalYearOf(e.date)!==fiscalNorm(st.year)) return false;
    if(st.month && (+String(e.date).slice(5,7))!==(+st.month)) return false;
    if(st.from && (e.date||'') < st.from) return false;
    if(st.to && (e.date||'') > st.to) return false;
    if(!q) return true;
    return [e.no, e.modul, e.desc, e.debit, coaFull(e.debit), e.credit, e.credit&&coaFull(e.credit), e.status]
      .some(v=>(v||'').toString().toLowerCase().includes(q));
  });
}

function acctCell(code){
  if(!code) return '—';
  return coaLink(code);
}

/* Baris jurnal untuk keperluan koreksi: pakai baris tersimpan bila ada,
   selain itu susun dari akun debit/kredit yang tercatat. */
function jrBarisJurnal(e){
  if(e.lines && e.lines.length)
    return e.lines.map(l=>({ account:l.code||l.account,
      debit: l.side ? (l.side==='D' ? (+l.amount||0) : 0) : (+l.debit||0),
      credit: l.side ? (l.side==='K' ? (+l.amount||0) : 0) : (+l.credit||0) }));
  return [{ account:e.debit, debit:+e.amount||0, credit:0 },
          { account:e.credit, debit:0, credit:+e.amount||0 }];
}

function drawReceiptJournal(){
  const st = S.jrnl, rows = journalRows();
  const totalPages = Math.max(1, Math.ceil(rows.length/st.per));
  st.page = Math.min(st.page, totalPages);
  const slice = rows.slice((st.page-1)*st.per, st.page*st.per);
  $('#jrBody').innerHTML = slice.length ? slice.map(e=>`
    <tr>
      <td style="white-space:nowrap"><a href="#/${e.kind==='Tunai'?'penerimaan-tunai':'penerimaan-penagihan'}" class="xref-link jr-src" data-kind="${e.kind}" data-id="${e.srcId}" style="font-family:inherit; font-weight:700">${esc(e.no)}</a></td>
      <td><span class="chip" style="background:#E3ECFB;color:#1257A6">${esc(e.modul)}</span></td>
      <td style="white-space:nowrap">${fmtD(e.date)}</td>
      <td style="font-size:12px">${acctCell(e.debit)}</td>
      <td style="font-size:12px">${acctCell(e.credit)}</td>
      <td style="text-align:right; white-space:nowrap; font-weight:700; color:#C56A00">${fmtRp(e.amount)}</td>
      <td class="muted" style="max-width:220px">${esc(e.desc||'—')}</td>
      <td style="text-align:center">${rjChip(e.status)}</td>
      <td class="row-act" style="text-align:center; white-space:nowrap">
        ${e.rjId && e.status==='Draft' ? `<button class="btn btn-sm jr-submit" data-rj="${e.rjId}" style="background:#1257A6;color:#fff;padding:5px 10px" ${(hasPerm('manage_journal')||hasPerm('manage_receipt'))?'':'disabled'}>${IC.approve||''} Ajukan Approval</button>` : ''}
        ${e.rjId
          ? `<button class="icon-btn jr-detail" data-rj="${e.rjId}" title="Lihat" aria-label="Lihat detail">${IC.eye}</button>`
          : `<button class="icon-btn jr-view" data-kind="${e.kind}" data-id="${e.srcId}" title="Lihat sumber" aria-label="Lihat sumber">${IC.eye}</button>`}
        ${e.status==='Posted'
          ? `${(hasPerm('manage_journal')||hasPerm('manage_receipt'))?`<button class="icon-btn jr-koreksi" data-i="${idx}" style="color:#5B21B6"
               title="Jurnal sudah diposting dan tidak dapat dihapus — terbitkan Jurnal Koreksi">${IC.reset}</button>`:''}
             ${chipKoreksi(e.no)}`
          : ''}
      </td>
    </tr>`).join('') : `<tr><td colspan="9" style="text-align:center;padding:34px;color:var(--muted)">Belum ada jurnal penerimaan. Jurnal dibuat dari penerimaan tunai yang sudah disetujui melalui tombol "Buat Draft Jurnal".</td></tr>`;
  const tot = rows.reduce((s,e)=>s+e.amount,0);
  $('#jrFoot').innerHTML = rows.length ? `
    <tr class="bud-total">
      <td></td><td></td><td></td><td></td>
      <td style="text-align:right; font-weight:800">TOTAL</td>
      <td style="text-align:right; font-weight:800; color:#C56A00">${fmtRp(tot)}</td>
      <td></td><td></td><td></td>
    </tr>` : '';
  $('#jrInfo').textContent = rows.length
    ? `Menampilkan ${(st.page-1)*st.per+1} sampai ${Math.min(st.page*st.per, rows.length)} dari ${rows.length} entri`
    : 'Menampilkan 0 sampai 0 dari 0 entri';
  const nums = [];
  for(let n=1; n<=totalPages; n++){
    if(n===1 || n===totalPages || Math.abs(n-st.page)<=2) nums.push(n);
    else if(nums[nums.length-1]!=='…') nums.push('…');
  }
  $('#jrPages').innerHTML = nums.map(n=>n==='…'
    ? `<span class="page-ellipsis">…</span>`
    : `<button class="page-num ${n===st.page?'on':''}" data-p="${n}">${n}</button>`).join('');
  $$('#jrPages .page-num').forEach(b=>b.addEventListener('click', ()=>{ st.page=+b.dataset.p; drawReceiptJournal(); }));
  $('#jrPrev').disabled = st.page<=1;
  $('#jrNext').disabled = st.page>=totalPages;
  wireCoaLinks(document);
  const openSrc = (kind,id)=>{
    if(kind==='Tunai'){ const r=(S.data.cash_receipts||[]).find(x=>x.id===+id); if(r) openCashReceiptDetail(r); }
    else { const r=(S.data.ar_invoices||[]).find(x=>x.id===+id); if(r) openArInvoiceDetail(r); }
  };
  $$('.jr-view').forEach(b=>b.addEventListener('click', ()=>openSrc(b.dataset.kind, b.dataset.id)));
  $$('.jr-koreksi').forEach(b=>b.addEventListener('click', ()=>{
    const e = rows[+b.dataset.i];
    if(!e) return;
    mulaiKoreksi({ no:e.no, date:e.date, desc:e.desc, modul:'Jurnal Penerimaan',
      lines: jrBarisJurnal(e) });
  }));
  $$('.jr-src').forEach(a=>a.addEventListener('click', e=>{ e.preventDefault(); openSrc(a.dataset.kind, a.dataset.id); }));
  $$('.jr-submit').forEach(b=>b.addEventListener('click', ()=>openReceiptJournalSubmit(rjById(b.dataset.rj))));
  $$('.jr-detail').forEach(b=>b.addEventListener('click', ()=>openReceiptJournalDetail(rjById(b.dataset.rj))));
}

/* ---------- Export Jurnal Penerimaan ---------- */
function exportReceiptJournalExcel(){
  if(!libsReady('xlsx')) return;
  const rows = journalRows();
  const data = rows.map((e,i)=>({
    'No':i+1, 'No Jurnal':e.no, 'Modul':e.modul, 'Tanggal':e.date,
    'Akun Debit':coaFull(e.debit), 'Akun Kredit':e.credit?coaFull(e.credit):'-',
    'Nominal':Math.round(e.amount), 'Keterangan':e.desc||'-', 'Status':e.status
  }));
  const tot = rows.reduce((s,e)=>s+e.amount,0);
  data.push({'No':'TOTAL','Nominal':Math.round(tot)});
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), 'Jurnal Penerimaan');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Info':'Pencarian Aktif','Nilai':S.jrnl.q.trim()?`"${S.jrnl.q.trim()}"`:'Tidak ada'},
    {'Info':'Total Jurnal','Nilai':rows.length},
    {'Info':'Terposting','Nilai':rows.filter(e=>e.status==='Posted').length},
    {'Info':'Total Debit','Nilai':Math.round(tot)},
    {'Info':'Total Kredit','Nilai':Math.round(tot)},
    {'Info':'Tanggal Export','Nilai':TODAY.toLocaleDateString('id-ID')}
  ]), 'Info Export');
  XLSX.writeFile(wb, `ecclivion-jurnal-penerimaan-${today8()}.xlsx`);
  toast(`Excel jurnal penerimaan (${rows.length} entri) berhasil diunduh`);
}

function exportReceiptJournalPdf(){
  if(!libsReady('pdf')) return;
  const rows = journalRows();
  const tot = rows.reduce((s,e)=>s+e.amount,0);
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Jurnal Penerimaan',
    `${rows.length} jurnal · Total debit/kredit ${fmtRp(tot)} · ${TODAY.toLocaleDateString('id-ID')}`);
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['No Jurnal','Modul','Tanggal','Akun Debit','Akun Kredit','Nominal','Keterangan','Status']],
    body: rows.map(e=>[e.no, e.modul, fmtD(e.date), coaFull(e.debit),
      e.credit?coaFull(e.credit):'—', fmtRp(e.amount), e.desc||'—', e.status]),
    columnStyles:{0:{cellWidth:70, fontStyle:'bold'}, 1:{cellWidth:78}, 2:{cellWidth:56},
      3:{cellWidth:120}, 4:{cellWidth:130}, 5:{halign:'right', cellWidth:78}, 7:{cellWidth:46}},
    foot: [['','','','','TOTAL', fmtRp(tot), '','']],
    footStyles:{fillColor:[222,232,244], textColor:NAVY, fontStyle:'bold', fontSize:8, halign:'right'},
    didParseCell: d => {
      if(d.section==='body' && d.column.index===7){
        d.cell.styles.textColor = [21,140,90]; d.cell.styles.fontStyle = 'bold';
      }
    }
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-jurnal-penerimaan-${today8()}.pdf`);
  toast(`PDF jurnal penerimaan (${rows.length} entri) berhasil diunduh`);
}
