/* Ecclivion — 11-kas-bank.js
   Kas & Bank
   Bagian dari app.js yang dipecah per modul. Urutan pemuatan
   ditentukan di index.html dan tidak boleh diubah. */
"use strict";
/* ============================================================
   KAS & BANK — buku kas & bank terpadu
   ============================================================ */
/* Akun kas & bank = 111xx tipe Aset (Detail). Mutasi dikumpulkan dari seluruh
   modul penerimaan & pengeluaran yang SUDAH final (posted/lunas), sehingga
   saldo tiap rekening terkendali dan dapat direkonsiliasi. */
function cashBankAccounts(){
  return (S.data.accounts||[])
    .filter(a=>a.code.startsWith('111') && a.type==='Aset' && a.classification==='Detail')
    .sort((a,b)=>a.code.localeCompare(b.code));
}
function isCashBankCode(code){ return !!code && cashBankAccounts().some(a=>a.code===code); }

/* Semua mutasi kas/bank (in=debit bank, out=kredit bank) dari modul final */
function cashBankMovements(){
  const mv = [];
  const push = (o)=>{ if(isCashBankCode(o.account)) mv.push(o); };
  // SALDO AWAL — Neraca Pembuka (Akuntansi ISAK 35) yang sudah Terposting
  const ob = S.data.opening_balance;
  if(ob && ob.status==='Posted'){
    (ob.lines||[]).forEach(l=>{
      const d=+l.debit||0, c=+l.credit||0;
      if(d>0) push({account:l.account, date:ob.date, ref:ob.reference||'OB', module:'Neraca Pembuka', dir:'in', amount:d, party:'', desc:l.note||ob.desc||'Saldo awal neraca pembuka', contra:''});
      if(c>0) push({account:l.account, date:ob.date, ref:ob.reference||'OB', module:'Neraca Pembuka', dir:'out', amount:c, party:'', desc:l.note||ob.desc||'Saldo awal neraca pembuka', contra:''});
    });
  }
  // JURNAL UMUM manual yang menyentuh akun kas/bank
  (S.data.general_journals||[]).forEach(g=>(g.lines||[]).forEach(l=>{
    if(+l.debit>0) push({account:l.account, date:g.date, ref:g.no, module:'Jurnal Umum', dir:'in', amount:+l.debit, party:'', desc:g.desc||'', contra:''});
    if(+l.credit>0) push({account:l.account, date:g.date, ref:g.no, module:'Jurnal Umum', dir:'out', amount:+l.credit, party:'', desc:g.desc||'', contra:''});
  }));
  // MASUK — Penerimaan Tunai (Sudah Dijurnal)
  (S.data.cash_receipts||[]).filter(r=>r.status==='Sudah Dijurnal').forEach(r=>push({
    account:r.bank, date:r.date, ref:r.doc, module:'Penerimaan Tunai', dir:'in', amount:+r.amount,
    party:r.customer||'', desc:r.desc||'', contra:r.income_account||'' }));
  // MASUK — Penerimaan Dengan Penagihan (AR) yang Lunas
  (S.data.ar_invoices||[]).filter(r=>r.pay_status==='Lunas').forEach(r=>push({
    account:r.bank, date:r.paid_date||r.date, ref:r.number||r.form, module:'Penerimaan Dengan Penagihan', dir:'in',
    amount:+r.amount, party:r.customer||'', desc:(r.items&&r.items[0]&&r.items[0].desc)||'', contra:r.receivable_acc||'' }));
  // MASUK — Pertanggungjawaban Uang Muka: setoran pengembalian sisa (Posted)
  (S.data.advance_settlements||[]).filter(s=>s.status==='Posted' && (+s.return_amount||0)>0).forEach(s=>push({
    account:s.return_account, date:s.return_date||s.date, ref:s.form, module:'Pengembalian Uang Muka', dir:'in',
    amount:+s.return_amount, party:s.pic||'', desc:`Setoran sisa uang muka ${s.advance_form}`, contra:'11501' }));
  // KELUAR — Pengeluaran Tunai (Sudah Dijurnal)
  (S.data.cash_expenses||[]).filter(r=>r.status==='Sudah Dijurnal').forEach(r=>push({
    account:r.bank, date:(r.journal_date||r.approved_date||r.date), ref:r.doc, module:'Pengeluaran Tunai', dir:'out', amount:+r.amount,
    party:r.vendor||'', desc:r.desc||'', contra:r.expense_account||'' }));
  // KELUAR — Pengeluaran Uang Muka (Sudah Dijurnal)
  (S.data.cash_advances||[]).filter(a=>a.status==='Sudah Dijurnal').forEach(a=>push({
    account:a.bank, date:a.date, ref:a.form, module:'Pengeluaran Uang Muka', dir:'out', amount:+a.amount,
    party:a.pic||'', desc:`Pencairan uang muka ${a.program||''}`, contra:a.adv_account||'11501' }));
  // KELUAR — Pengeluaran Dengan Penagihan (AP) yang Lunas
  (S.data.ap_invoices||[]).filter(r=>r.pay_status==='Lunas').forEach(r=>push({
    account:r.bank, date:r.paid_date||r.date, ref:r.number, module:'Pengeluaran Dengan Penagihan', dir:'out',
    amount:+r.amount, party:r.vendor||'', desc:(r.items&&r.items[0]&&r.items[0].desc)||'', contra:r.payable_acc||'' }));
  return mv.sort((a,b)=>(a.date||'').localeCompare(b.date||'') || (a.ref||'').localeCompare(b.ref||''));
}

/* Filter periode (Tahun / Bulan / rentang tanggal) untuk Kas & Bank */
function kbPeriodMatch(m){
  const st = S.kb || {};
  const d = m.date || '';
  if(st.year && fiscalYearOf(d)!==fiscalNorm(st.year)) return false;
  if(st.month && (+d.slice(5,7))!==(+st.month)) return false;
  if(st.from && d < st.from) return false;
  if(st.to && d > st.to) return false;
  return true;
}

/* Ringkasan saldo per rekening (saldo = total masuk − total keluar) */
function cashBankSummary(){
  const mv = cashBankMovements().filter(kbPeriodMatch);
  return cashBankAccounts().map(a=>{
    const rows = mv.filter(m=>m.account===a.code);
    const masuk = rows.filter(m=>m.dir==='in').reduce((s,m)=>s+m.amount,0);
    const keluar = rows.filter(m=>m.dir==='out').reduce((s,m)=>s+m.amount,0);
    return { code:a.code, name:a.name, masuk, keluar, saldo:masuk-keluar, count:rows.length };
  });
}

function renderCashBank(){
  S.kb = S.kb || {acct:'', module:'', dir:'', year:'', month:'', from:'', to:'', q:'', per:15, page:1};
  const st = S.kb;
  const sum = cashBankSummary();
  const totMasuk = sum.reduce((s,a)=>s+a.masuk,0);
  const totKeluar = sum.reduce((s,a)=>s+a.keluar,0);
  const totSaldo = totMasuk-totKeluar;
  const modules = [...new Set(cashBankMovements().map(m=>m.module))];
  $('#content').innerHTML = `
    <div class="bud-pills">
      <span class="bar-spacer"></span>
      <button class="btn btn-ghost btn-sm" id="kbPdf" title="Unduh buku kas & bank sebagai PDF (sesuai filter aktif)">${IC.download} PDF</button>
      <button class="btn btn-ghost btn-sm" id="kbXls" title="Unduh buku kas & bank sebagai Excel (sesuai filter aktif)">${IC.download} Excel</button>
    </div>
    <div class="kpi-grid" style="grid-template-columns:repeat(3,1fr); margin-bottom:16px">
      <div class="jr-kpi"><span>Total Kas Masuk</span><b style="color:#0E8A60">${fmtRp(totMasuk)}</b></div>
      <div class="jr-kpi"><span>Total Kas Keluar</span><b style="color:#C23333">${fmtRp(totKeluar)}</b></div>
      <div class="jr-kpi"><span>Saldo Kas &amp; Bank</span><b style="color:var(--blue-600)">${fmtRp(totSaldo)}</b></div>
    </div>
    <div class="card" style="padding:16px 18px; margin-bottom:16px">
      <h3 style="text-transform:uppercase; font-size:12px; letter-spacing:.06em; color:var(--muted); margin:0 0 12px">Saldo per Rekening</h3>
      <div class="kb-acct-grid">
        ${sum.map(a=>`
          <button class="kb-acct-card ${st.acct===a.code?'on':''}" data-code="${a.code}">
            <div class="kb-acct-head"><span class="kb-acct-code">${esc(a.code)}</span><span class="chip flat" style="font-size:10px">${a.count} mutasi</span></div>
            <div class="kb-acct-name">${esc(a.name)}</div>
            <div class="kb-acct-saldo">${fmtRp(a.saldo)}</div>
            <div class="kb-acct-io"><span style="color:#0E8A60">▲ ${fmtRp(a.masuk)}</span><span style="color:#C23333">▼ ${fmtRp(a.keluar)}</span></div>
          </button>`).join('')}
      </div>
    </div>
    <div class="card table-card">
      <div style="padding:18px 18px 0; display:flex; align-items:center; gap:12px; flex-wrap:wrap">
        <h3 style="text-transform:uppercase; font-size:12px; letter-spacing:.06em; color:var(--muted); margin:0">Mutasi Kas &amp; Bank</h3>
        <span class="bar-spacer"></span>
        <select class="mini" id="kbAcct" aria-label="Filter rekening"><option value="">Semua Rekening</option>
          ${sum.map(a=>`<option value="${a.code}" ${st.acct===a.code?'selected':''}>${esc(a.code)} — ${esc(a.name)}</option>`).join('')}</select>
        <select class="mini" id="kbModule" aria-label="Filter modul"><option value="">Semua Modul</option>
          ${modules.map(m=>`<option ${st.module===m?'selected':''}>${esc(m)}</option>`).join('')}</select>
        <select class="mini" id="kbDir" aria-label="Filter arah"><option value="">Masuk & Keluar</option>
          <option value="in" ${st.dir==='in'?'selected':''}>Kas Masuk</option>
          <option value="out" ${st.dir==='out'?'selected':''}>Kas Keluar</option></select>
      </div>
      <div style="padding:12px 18px 0; display:flex; align-items:flex-end; gap:14px; flex-wrap:wrap">
        <div class="f-item" style="min-width:110px"><label for="kbYear">Tahun</label>
          <select id="kbYear"><option value="">Semua</option>
            ${fiscalYearList().map(y=>`<option ${fiscalNorm(st.year||y)===y&&st.year?'selected':''}>${y}</option>`).join('')}</select>
        </div>
        <div class="f-item" style="min-width:150px"><label for="kbMonth">Bulan</label>
          <select id="kbMonth"><option value="">Semua Bulan</option>
            ${MONTH_ID.map((m,i)=>`<option value="${i+1}" ${st.month==''+(i+1)?'selected':''}>${m}</option>`).join('')}</select>
        </div>
        <div class="f-item" style="min-width:160px"><label for="kbFrom">Tanggal Mulai</label>
          <input type="date" id="kbFrom" value="${esc(st.from)}"></div>
        <div class="f-item" style="min-width:160px"><label for="kbTo">Tanggal Akhir</label>
          <input type="date" id="kbTo" value="${esc(st.to)}"></div>
        <button class="btn btn-blue btn-sm" id="kbApply" style="margin-bottom:2px">Terapkan</button>
        <button class="btn btn-ghost btn-sm" id="kbReset" style="margin-bottom:2px">Reset</button>
      </div>
      <div class="table-tools" style="padding:12px 18px; display:flex; align-items:center; gap:12px; flex-wrap:wrap">
        <label style="font-size:12px; color:var(--muted)">Tampilkan
          <select class="mini" id="kbPer">${[15,25,50,100].map(n=>`<option ${st.per===n?'selected':''}>${n}</option>`).join('')}</select> entri
        </label>
        <span class="bar-spacer"></span>
        <div class="search-wrap" style="max-width:240px">${IC.search}
          <input class="search-input" id="kbQ" type="search" placeholder="kata kunci pencarian" value="${esc(st.q)}" aria-label="Cari mutasi">
        </div>
      </div>
      <div class="table-wrap">
        <table class="data bud-table">
          <thead><tr>
            <th style="white-space:nowrap">Tanggal</th><th>No. Referensi</th><th>Modul</th>
            <th>Rekening</th><th>Uraian</th>
            <th style="text-align:right">Masuk</th><th style="text-align:right">Keluar</th>
            <th style="text-align:right">Saldo</th>
          </tr></thead>
          <tbody id="kbBody"></tbody>
          <tfoot id="kbFoot"></tfoot>
        </table>
      </div>
      <div class="table-foot" style="display:flex; align-items:center; gap:10px; flex-wrap:wrap">
        <span id="kbInfo"></span><span class="bar-spacer"></span>
        <button class="btn btn-ghost btn-sm" id="kbPrev">Sebelumnya</button>
        <div class="page-btns" id="kbPages"></div>
        <button class="btn btn-ghost btn-sm" id="kbNext">Selanjutnya</button>
      </div>
    </div>`;
  $$('.kb-acct-card').forEach(b=>b.addEventListener('click', ()=>{
    st.acct = st.acct===b.dataset.code ? '' : b.dataset.code; st.page=1; renderCashBank();
  }));
  $('#kbAcct').addEventListener('change', e=>{ st.acct=e.target.value; st.page=1; renderCashBank(); });
  $('#kbModule').addEventListener('change', e=>{ st.module=e.target.value; st.page=1; drawCashBank(); });
  $('#kbDir').addEventListener('change', e=>{ st.dir=e.target.value; st.page=1; drawCashBank(); });
  $('#kbApply').addEventListener('click', ()=>{ st.year=$('#kbYear').value; st.month=$('#kbMonth').value; st.from=$('#kbFrom').value; st.to=$('#kbTo').value; st.page=1; renderCashBank(); });
  $('#kbReset').addEventListener('click', ()=>{ Object.assign(st, {year:'', month:'', from:'', to:'', page:1}); renderCashBank(); });
  $('#kbQ').addEventListener('input', e=>{ st.q=e.target.value; st.page=1; drawCashBank(); });
  $('#kbPer').addEventListener('change', e=>{ st.per=+e.target.value; st.page=1; drawCashBank(); });
  $('#kbPrev').addEventListener('click', ()=>{ if(st.page>1){ st.page--; drawCashBank(); } });
  $('#kbNext').addEventListener('click', ()=>{ st.page++; drawCashBank(); });
  $('#kbPdf').addEventListener('click', exportCashBankPdf);
  $('#kbXls').addEventListener('click', exportCashBankExcel);
  drawCashBank();
}

/* Mutasi terfilter + saldo berjalan (running balance per rekening bila difilter satu rekening) */
function cashBankRows(){
  const st = S.kb, q = st.q.trim().toLowerCase();
  let mv = cashBankMovements().filter(kbPeriodMatch);
  // running balance dihitung per rekening pada urutan tanggal (dalam periode terfilter)
  const bal = {};
  mv = mv.map(m=>{
    bal[m.account] = (bal[m.account]||0) + (m.dir==='in'?m.amount:-m.amount);
    return {...m, running: bal[m.account]};
  });
  return mv.filter(m=>{
    if(st.acct && m.account!==st.acct) return false;
    if(st.module && m.module!==st.module) return false;
    if(st.dir && m.dir!==st.dir) return false;
    if(q && ![m.ref, m.module, m.party, m.desc, m.account, coaFull(m.account)].some(v=>(v||'').toLowerCase().includes(q))) return false;
    return true;
  });
}

function drawCashBank(){
  const st = S.kb, rows = cashBankRows();
  const totalPages = Math.max(1, Math.ceil(rows.length/st.per));
  st.page = Math.min(st.page, totalPages);
  const slice = rows.slice((st.page-1)*st.per, st.page*st.per);
  const showRunning = !!st.acct;   // saldo berjalan hanya bermakna bila satu rekening
  $('#kbBody').innerHTML = slice.length ? slice.map(m=>`
    <tr>
      <td style="white-space:nowrap">${fmtD(m.date)}</td>
      <td style="white-space:nowrap; font-weight:700">${esc(m.ref)}</td>
      <td><span class="chip" style="background:${m.dir==='in'?'#E7F6EE;color:#0E8A60':'#FBE9E9;color:#C23333'}">${esc(m.module)}</span></td>
      <td style="font-size:12px">${acctCell(m.account)}</td>
      <td class="muted" style="max-width:220px">${esc(m.party?m.party+' — ':'')}${esc(m.desc||'')}</td>
      <td style="text-align:right; white-space:nowrap; font-weight:700; color:#0E8A60">${m.dir==='in'?fmtRp(m.amount):'—'}</td>
      <td style="text-align:right; white-space:nowrap; font-weight:700; color:#C23333">${m.dir==='out'?fmtRp(m.amount):'—'}</td>
      <td style="text-align:right; white-space:nowrap; font-weight:700; color:${showRunning?'var(--blue-600)':'var(--muted)'}">${showRunning?fmtRp(m.running):'—'}</td>
    </tr>`).join('') : `<tr><td colspan="8" style="text-align:center;padding:34px;color:var(--muted)">Belum ada mutasi kas & bank untuk filter ini. Mutasi tercatat otomatis dari penerimaan/pengeluaran yang telah final.</td></tr>`;
  const masuk = rows.filter(m=>m.dir==='in').reduce((s,m)=>s+m.amount,0);
  const keluar = rows.filter(m=>m.dir==='out').reduce((s,m)=>s+m.amount,0);
  $('#kbFoot').innerHTML = rows.length ? `
    <tr class="bud-total">
      <td></td><td></td><td></td><td></td>
      <td style="text-align:right; font-weight:800">TOTAL</td>
      <td style="text-align:right; font-weight:800; color:#0E8A60">${fmtRp(masuk)}</td>
      <td style="text-align:right; font-weight:800; color:#C23333">${fmtRp(keluar)}</td>
      <td style="text-align:right; font-weight:800">${fmtRp(masuk-keluar)}</td>
    </tr>` : '';
  $('#kbInfo').textContent = rows.length
    ? `Menampilkan ${(st.page-1)*st.per+1} sampai ${Math.min(st.page*st.per, rows.length)} dari ${rows.length} mutasi`
    : 'Menampilkan 0 sampai 0 dari 0 mutasi';
  const nums = [];
  for(let n=1; n<=totalPages; n++){
    if(n===1 || n===totalPages || Math.abs(n-st.page)<=2) nums.push(n);
    else if(nums[nums.length-1]!=='…') nums.push('…');
  }
  $('#kbPages').innerHTML = nums.map(n=>n==='…'
    ? `<span class="page-ellipsis">…</span>`
    : `<button class="page-num ${n===st.page?'on':''}" data-p="${n}">${n}</button>`).join('');
  $$('#kbPages .page-num').forEach(b=>b.addEventListener('click', ()=>{ st.page=+b.dataset.p; drawCashBank(); }));
  $('#kbPrev').disabled = st.page<=1;
  $('#kbNext').disabled = st.page>=totalPages;
  wireCoaLinks(document);
}

/* ---------- Export Kas & Bank ---------- */
function cashBankFilterText(){
  const st = S.kb;
  return [st.acct&&`Rekening: ${coaFull(st.acct)}`, st.module&&`Modul: ${st.module}`,
    st.dir&&`Arah: ${st.dir==='in'?'Kas Masuk':'Kas Keluar'}`,
    st.year&&`Tahun: ${st.year}`, st.month&&`Bulan: ${MONTH_ID[+st.month-1]}`,
    st.from&&`Mulai: ${fmtD(st.from)}`, st.to&&`Akhir: ${fmtD(st.to)}`,
    st.q.trim()&&`Kata kunci: "${st.q.trim()}"`]
    .filter(Boolean).join('  ·  ');
}

function exportCashBankExcel(){
  if(!libsReady('xlsx')) return;
  const rows = cashBankRows();
  const showRunning = !!S.kb.acct;
  const data = rows.map((m,i)=>({
    'No':i+1, 'Tanggal':m.date, 'No. Referensi':m.ref, 'Modul':m.module,
    'Rekening':coaFull(m.account), 'Pihak':m.party||'-', 'Uraian':m.desc||'-',
    'Masuk':m.dir==='in'?Math.round(m.amount):0, 'Keluar':m.dir==='out'?Math.round(m.amount):0,
    ...(showRunning?{'Saldo Berjalan':Math.round(m.running)}:{})
  }));
  const masuk = rows.filter(m=>m.dir==='in').reduce((s,m)=>s+m.amount,0);
  const keluar = rows.filter(m=>m.dir==='out').reduce((s,m)=>s+m.amount,0);
  data.push({'No':'TOTAL','Masuk':Math.round(masuk),'Keluar':Math.round(keluar),...(showRunning?{'Saldo Berjalan':Math.round(masuk-keluar)}:{})});
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), 'Mutasi Kas & Bank');
  // sheet ringkasan saldo per rekening
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(cashBankSummary().map(a=>({
    'Kode':a.code, 'Rekening':a.name, 'Kas Masuk':Math.round(a.masuk),
    'Kas Keluar':Math.round(a.keluar), 'Saldo':Math.round(a.saldo), 'Jumlah Mutasi':a.count
  }))), 'Saldo per Rekening');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Info':'Filter Aktif','Nilai':cashBankFilterText()||'Tidak ada'},
    {'Info':'Jumlah Mutasi','Nilai':rows.length},
    {'Info':'Total Masuk','Nilai':Math.round(masuk)},
    {'Info':'Total Keluar','Nilai':Math.round(keluar)},
    {'Info':'Saldo','Nilai':Math.round(masuk-keluar)},
    {'Info':'Tanggal Export','Nilai':TODAY.toLocaleDateString('id-ID')}
  ]), 'Info Export');
  XLSX.writeFile(wb, `ecclivion-kas-bank-${today8()}.xlsx`);
  toast(`Excel kas & bank (${rows.length} mutasi) berhasil diunduh`);
}

function exportCashBankPdf(){
  if(!libsReady('pdf')) return;
  const rows = cashBankRows(), filt = cashBankFilterText();
  const showRunning = !!S.kb.acct;
  const masuk = rows.filter(m=>m.dir==='in').reduce((s,m)=>s+m.amount,0);
  const keluar = rows.filter(m=>m.dir==='out').reduce((s,m)=>s+m.amount,0);
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Buku Kas & Bank',
    `${rows.length} mutasi · Masuk ${fmtRp(masuk)} · Keluar ${fmtRp(keluar)} · Saldo ${fmtRp(masuk-keluar)} · ${TODAY.toLocaleDateString('id-ID')}`);
  if(filt){ doc.setFont('helvetica','italic'); doc.setFontSize(8.5); doc.setTextColor(122,82,0);
    doc.text(`Filter aktif — ${filt}`, 28, y); y += 14; }
  const head = ['Tanggal','No. Referensi','Modul','Rekening','Uraian','Masuk','Keluar'];
  if(showRunning) head.push('Saldo');
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [head],
    body: rows.map(m=>{
      const row = [fmtD(m.date), m.ref, m.module, coaFull(m.account),
        (m.party?m.party+' — ':'')+(m.desc||''),
        m.dir==='in'?fmtRp(m.amount):'—', m.dir==='out'?fmtRp(m.amount):'—'];
      if(showRunning) row.push(fmtRp(m.running));
      return row;
    }),
    columnStyles:{0:{cellWidth:52}, 1:{cellWidth:74, fontStyle:'bold'}, 3:{cellWidth:96},
      5:{halign:'right', cellWidth:66}, 6:{halign:'right', cellWidth:66}, 7:{halign:'right', cellWidth:70}},
    foot: [showRunning ? ['','','','','TOTAL', fmtRp(masuk), fmtRp(keluar), fmtRp(masuk-keluar)]
      : ['','','','TOTAL', fmtRp(masuk), fmtRp(keluar), '']],
    footStyles:{fillColor:[222,232,244], textColor:NAVY, fontStyle:'bold', fontSize:8, halign:'right'}
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-kas-bank-${today8()}.pdf`);
  toast(`PDF kas & bank (${rows.length} mutasi) berhasil diunduh`);
}

/* ============================================================
   DETAIL AKUN KAS & BANK (dari Chart of Accounts)
   ============================================================ */
function openCashBankAccountDetail(code){
  const a = coaByCode(code); if(!a) return;
  const mv = cashBankMovements().filter(m=>m.account===code);
  let run = 0;
  const rows = mv.map(m=>{ run += (m.dir==='in'?m.amount:-m.amount); return {...m, running:run}; });
  const masuk = rows.filter(m=>m.dir==='in').reduce((s,m)=>s+m.amount,0);
  const keluar = rows.filter(m=>m.dir==='out').reduce((s,m)=>s+m.amount,0);
  const box = modal(`
    <div class="modal lg" role="dialog" aria-modal="true" aria-label="Detail akun kas & bank">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">${esc(code.slice(-2))}</div>
        <div><h2>${esc(a.name)}</h2>
        <div class="mh-sub">Detail Akun Kas &amp; Bank · ${esc(code)} · Saldo Normal ${esc(a.normal_balance||'Debit')}</div></div>
        <button class="btn btn-ghost btn-sm" id="kbAcctPdf" style="margin-left:auto">${IC.download} PDF</button>
        <button class="btn btn-ghost btn-sm" id="kbAcctXls">${IC.download} Excel</button>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="kpi-grid" style="grid-template-columns:repeat(3,1fr); margin-bottom:14px">
          <div class="jr-kpi"><span>Kas Masuk</span><b style="color:#0E8A60">${fmtRp(masuk)}</b></div>
          <div class="jr-kpi"><span>Kas Keluar</span><b style="color:#C23333">${fmtRp(keluar)}</b></div>
          <div class="jr-kpi"><span>Saldo Akhir</span><b style="color:var(--blue-600)">${fmtRp(masuk-keluar)}</b></div>
        </div>
        <div class="detail-sect">Mutasi Rekening (${rows.length})</div>
        <div class="table-wrap"><table class="data mini-table">
          <thead><tr><th>Tanggal</th><th>No. Referensi</th><th>Modul</th><th>Uraian</th>
            <th style="text-align:right">Masuk</th><th style="text-align:right">Keluar</th><th style="text-align:right">Saldo</th></tr></thead>
          <tbody>${rows.length ? rows.map(m=>`<tr>
            <td style="white-space:nowrap">${fmtD(m.date)}</td>
            <td style="white-space:nowrap; font-weight:600">${esc(m.ref)}</td>
            <td class="muted" style="font-size:12px">${esc(m.module)}</td>
            <td class="muted" style="font-size:12px; max-width:200px">${esc(m.party?m.party+' — ':'')}${esc(m.desc||'')}</td>
            <td style="text-align:right; color:#0E8A60">${m.dir==='in'?fmtRp(m.amount):'—'}</td>
            <td style="text-align:right; color:#C23333">${m.dir==='out'?fmtRp(m.amount):'—'}</td>
            <td style="text-align:right; font-weight:700">${fmtRp(m.running)}</td>
          </tr>`).join('') : `<tr><td colspan="7" style="text-align:center;color:var(--muted);padding:20px">Belum ada mutasi pada rekening ini.</td></tr>`}</tbody>
          <tfoot><tr class="bud-total"><td colspan="4" style="text-align:right; font-weight:800">TOTAL</td>
            <td style="text-align:right; font-weight:800; color:#0E8A60">${fmtRp(masuk)}</td>
            <td style="text-align:right; font-weight:800; color:#C23333">${fmtRp(keluar)}</td>
            <td style="text-align:right; font-weight:800">${fmtRp(masuk-keluar)}</td></tr></tfoot>
        </table></div>
      </div>
      <div class="modal-foot"><span style="flex:1"></span><button class="btn btn-blue" id="kbAcctOpen">Buka di Kas &amp; Bank</button><button class="btn btn-ghost" id="kbAcctClose">Tutup</button></div>
    </div>`);
  box.el.querySelector('#kbAcctClose').addEventListener('click', box.close);
  box.el.querySelector('#kbAcctOpen').addEventListener('click', ()=>{ box.close(); S.kb = Object.assign(S.kb||{per:15,page:1}, {acct:code, module:'', dir:'', q:'', page:1}); location.hash='#/keu-kas'; });
  box.el.querySelector('#kbAcctPdf').addEventListener('click', ()=>exportCashBankAccountPdf(code));
  box.el.querySelector('#kbAcctXls').addEventListener('click', ()=>exportCashBankAccountExcel(code));
}

function exportCashBankAccountExcel(code){
  if(!libsReady('xlsx')) return;
  const a = coaByCode(code);
  const mv = cashBankMovements().filter(m=>m.account===code);
  let run = 0; const rows = mv.map(m=>{ run += (m.dir==='in'?m.amount:-m.amount); return {...m, running:run}; });
  const masuk = rows.filter(m=>m.dir==='in').reduce((s,m)=>s+m.amount,0);
  const keluar = rows.filter(m=>m.dir==='out').reduce((s,m)=>s+m.amount,0);
  const data = rows.map((m,i)=>({
    'No':i+1, 'Tanggal':m.date, 'No. Referensi':m.ref, 'Modul':m.module, 'Pihak':m.party||'-',
    'Uraian':m.desc||'-', 'Masuk':m.dir==='in'?Math.round(m.amount):0,
    'Keluar':m.dir==='out'?Math.round(m.amount):0, 'Saldo Berjalan':Math.round(m.running)
  }));
  data.push({'No':'TOTAL','Masuk':Math.round(masuk),'Keluar':Math.round(keluar),'Saldo Berjalan':Math.round(masuk-keluar)});
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), 'Mutasi');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Info':'Kode Akun','Nilai':code},
    {'Info':'Nama Rekening','Nilai':a.name},
    {'Info':'Saldo Normal','Nilai':a.normal_balance||'Debit'},
    {'Info':'Kas Masuk','Nilai':Math.round(masuk)},
    {'Info':'Kas Keluar','Nilai':Math.round(keluar)},
    {'Info':'Saldo Akhir','Nilai':Math.round(masuk-keluar)},
    {'Info':'Tanggal Export','Nilai':TODAY.toLocaleDateString('id-ID')}
  ]), 'Info Rekening');
  XLSX.writeFile(wb, `ecclivion-rekening-${code}-${today8()}.xlsx`);
  toast(`Excel rekening ${code} berhasil diunduh`);
}

function exportCashBankAccountPdf(code){
  if(!libsReady('pdf')) return;
  const a = coaByCode(code);
  const mv = cashBankMovements().filter(m=>m.account===code);
  let run = 0; const rows = mv.map(m=>{ run += (m.dir==='in'?m.amount:-m.amount); return {...m, running:run}; });
  const masuk = rows.filter(m=>m.dir==='in').reduce((s,m)=>s+m.amount,0);
  const keluar = rows.filter(m=>m.dir==='out').reduce((s,m)=>s+m.amount,0);
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  let y = pdfHeader(doc, `Rekening ${code} — ${a.name}`,
    `Kas Masuk ${fmtRp(masuk)} · Kas Keluar ${fmtRp(keluar)} · Saldo ${fmtRp(masuk-keluar)} · ${TODAY.toLocaleDateString('id-ID')}`);
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['Tanggal','No. Referensi','Modul','Uraian','Masuk','Keluar','Saldo']],
    body: rows.map(m=>[fmtD(m.date), m.ref, m.module, (m.party?m.party+' — ':'')+(m.desc||''),
      m.dir==='in'?fmtRp(m.amount):'—', m.dir==='out'?fmtRp(m.amount):'—', fmtRp(m.running)]),
    columnStyles:{0:{cellWidth:56}, 1:{cellWidth:90, fontStyle:'bold'}, 4:{halign:'right', cellWidth:72},
      5:{halign:'right', cellWidth:72}, 6:{halign:'right', cellWidth:80}},
    foot: [['','','','TOTAL', fmtRp(masuk), fmtRp(keluar), fmtRp(masuk-keluar)]],
    footStyles:{fillColor:[222,232,244], textColor:NAVY, fontStyle:'bold', fontSize:8, halign:'right'}
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-rekening-${code}-${today8()}.pdf`);
  toast(`PDF rekening ${code} berhasil diunduh`);
}
