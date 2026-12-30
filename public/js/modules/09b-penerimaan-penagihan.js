/* ============================================================
   PENERIMAAN DENGAN PENAGIHAN (AR invoices)
   ============================================================ */
const INV_SOURCES = ['Input Manual','Opening Balance'];
const apiInvoiceAdd    = r => apiCall('/api/ar-invoices','POST',r);
const apiInvoiceSave   = r => apiCall(`/api/ar-invoices/${r.id}`,'PUT',r);
const apiInvoiceDelete = id => apiCall(`/api/ar-invoices/${id}`,'DELETE');

const payChip = st => st==='Lunas'
  ? `<span class="chip up">Lunas</span>`
  : `<span class="chip" style="background:#FFF4DE;color:#B07800">Belum Lunas</span>`;
const srcChip = s => s==='Opening Balance'
  ? `<span class="chip" style="background:#DDF6FB;color:#0E7490">Opening Balance</span>`
  : `<span class="chip flat">Input Manual</span>`;
function custLink(name){
  return name ? `<a href="#/customer" class="xref-link cust-link" data-name="${esc(name)}" title="Buka di menu Customer" style="font-family:inherit">${esc(name)}</a>` : '—';
}
function incBudByCoaLink(coaCode){
  const b = (S.data.budgets||[]).find(x=>x.type==='Penerimaan' && x.coa===coaCode);
  return b ? ` · <a href="#/anggaran-penerimaan" class="xref-link incbud-link" data-code="${esc(b.code)}" title="Buka entry Anggaran Penerimaan">anggaran</a>` : '';
}
function wireInvoiceLinks(root){
  wireReceiptLinks(root);
  root.querySelectorAll('.cust-link').forEach(a=>a.addEventListener('click', e=>{
    e.preventDefault();
    S.kontak = S.kontak || {}; S.kontak.customer = {q:a.dataset.name};
    document.querySelector('.modal-overlay')?.remove();
    location.hash = '#/customer';
  }));
}

const INV_STATUSES = ['Draft','Pending','Approved','Saldo Awal','Ditolak'];
/* Invoice saldo awal (Neraca Pembuka): pengakuan piutangnya sudah tercatat di
   Neraca Pembuka, sehingga tidak melalui pengajuan, persetujuan, maupun
   Jurnal Piutang. Yang tersisa hanyalah proses pelunasannya. */
const isObInvoice = r => r && (r.status==='Saldo Awal' || r.source==='Opening Balance');
const incomeBudgetByKeg = code => (S.data.budgets||[]).find(b=>b.type==='Penerimaan' && b.code===code) || null;
function renderArInvoices(){
  const years = fiscalYearList();
  S.inv = S.inv || {year:''+(years[0]||new Date().getFullYear()), month:'', fYear:''+(years[0]||new Date().getFullYear()), fMonth:'', status:'', fStatus:'', q:'', per:10, page:1};
  const st = S.inv;
  $('#content').innerHTML = `
    <div class="bud-pills">
      <span class="bar-spacer"></span>
      <button class="btn btn-ghost btn-sm" id="invPdf" title="Unduh daftar penerimaan dengan penagihan sebagai PDF (sesuai filter aktif)">${IC.download} PDF</button>
      <button class="btn btn-ghost btn-sm" id="invXls" title="Unduh daftar penerimaan dengan penagihan sebagai Excel (sesuai filter aktif)">${IC.download} Excel</button>
      <button class="btn btn-gold btn-sm" id="invAdd" ${(hasPerm('manage_receipt')||hasPerm('create_receipt'))?'':'disabled'}>${IC.plus} Tambah Invoice</button>
    </div>
    <div class="card" style="padding:14px 18px; margin-bottom:14px; display:flex; gap:14px; flex-wrap:wrap; align-items:flex-end">
      <div class="f-item" style="min-width:140px"><label for="invYear">Tahun</label>
        <select id="invYear">${years.map(y=>`<option ${st.fYear==''+y?'selected':''}>${y}</option>`).join('')}</select>
      </div>
      <div class="f-item" style="min-width:180px"><label for="invMonth">Bulan</label>
        <select id="invMonth"><option value="">Semua Bulan</option>
          ${MONTH_ID.map((m,i)=>`<option value="${i+1}" ${st.fMonth==''+(i+1)?'selected':''}>${m}</option>`).join('')}</select>
      </div>
      <div class="f-item" style="min-width:170px"><label for="invStatus">Status</label>
        <select id="invStatus"><option value="">Semua Status</option>
          ${INV_STATUSES.map(s=>`<option value="${s}" ${st.fStatus===s?'selected':''}>${s}</option>`).join('')}</select>
      </div>
      <button class="btn btn-blue btn-sm" id="invApply" style="margin-bottom:2px">Terapkan</button>
      <button class="btn btn-ghost btn-sm" id="invReset" style="margin-bottom:2px">Reset</button>
    </div>
    <div class="card table-card">
      <div style="padding:18px 18px 0"><h3>Daftar Penerimaan</h3></div>
      <div class="table-tools" style="padding:10px 18px; display:flex; align-items:center; gap:12px; flex-wrap:wrap">
        <label style="font-size:12px; color:var(--muted)">Tampilkan
          <select class="mini" id="invPer">${[10,25,50,100].map(n=>`<option ${st.per===n?'selected':''}>${n}</option>`).join('')}</select> data
        </label>
        <span class="bar-spacer"></span>
        <div class="search-wrap" style="max-width:260px">${IC.search}
          <input class="search-input" id="invQ" type="search" placeholder="kata kunci pencarian" value="${esc(st.q)}" aria-label="Cari invoice">
        </div>
      </div>
      <div class="table-wrap">
        <table class="data bud-table">
          <thead><tr>
            <th style="white-space:nowrap">Tanggal</th><th>No Invoice</th><th>Pelanggan</th>
            <th>Departemen</th><th>Tipe Dana</th><th>Anggaran</th><th>No Rekening Bank</th>
            <th style="white-space:nowrap">Jatuh Tempo</th><th style="text-align:center">Status Pembayaran</th>
            <th style="text-align:right">Nominal</th><th>Disetujui Oleh</th>
            <th style="text-align:center">Status</th><th style="text-align:center">Sumber</th>
            <th style="width:120px; text-align:center">Aksi</th>
          </tr></thead>
          <tbody id="invBody"></tbody>
          <tfoot id="invFoot"></tfoot>
        </table>
      </div>
      <div class="table-foot" style="display:flex; align-items:center; gap:10px; flex-wrap:wrap">
        <span id="invInfo"></span><span class="bar-spacer"></span>
        <button class="btn btn-ghost btn-sm" id="invPrev">Sebelumnya</button>
        <div class="page-btns" id="invPages"></div>
        <button class="btn btn-ghost btn-sm" id="invNext">Selanjutnya</button>
      </div>
    </div>`;
  $('#invApply').addEventListener('click', ()=>{ st.year=$('#invYear').value; st.month=$('#invMonth').value; st.status=$('#invStatus').value; st.page=1; drawArInvoices(); });
  $('#invReset').addEventListener('click', ()=>{
    Object.assign(st, {year:''+(years[0]||''), month:'', fYear:''+(years[0]||''), fMonth:'', status:'', fStatus:'', q:'', page:1});
    renderArInvoices();
  });
  $('#invYear').addEventListener('change', e=>{ st.fYear=e.target.value; });
  $('#invMonth').addEventListener('change', e=>{ st.fMonth=e.target.value; });
  $('#invStatus').addEventListener('change', e=>{ st.fStatus=e.target.value; });
  $('#invQ').addEventListener('input', e=>{ st.q=e.target.value; st.page=1; drawArInvoices(); });
  $('#invPer').addEventListener('change', e=>{ st.per=+e.target.value; st.page=1; drawArInvoices(); });
  $('#invPrev').addEventListener('click', ()=>{ if(st.page>1){ st.page--; drawArInvoices(); } });
  $('#invNext').addEventListener('click', ()=>{ st.page++; drawArInvoices(); });
  $('#invAdd').addEventListener('click', (e)=>{ if(e.currentTarget.disabled || (!hasPerm('manage_receipt') && !hasPerm('create_receipt'))) return; openArInvoiceForm(null); });
  $('#invPdf').addEventListener('click', exportArInvoicesPdf);
  $('#invXls').addEventListener('click', exportArInvoicesExcel);
  drawArInvoices();
}

function arInvoiceRows(){
  const st = S.inv, q = st.q.trim().toLowerCase();
  return (S.data.ar_invoices||[]).filter(r=>{
    if(st.year && fiscalYearOf(r.date)!==fiscalNorm(st.year)) return false;
    if(st.month && (+String(r.date).slice(5,7))!==(+st.month)) return false;
    if(st.status && (r.status||'Draft')!==st.status) return false;
    if(!q) return true;
    return [r.number, r.form, r.ref, r.customer, r.department, r.fund,
      r.budget_acc && coaFull(r.budget_acc), coaFull(r.bank),
      r.pay_status, r.status, r.source, r.approved_by]
      .some(v=>(v||'').toLowerCase().includes(q));
  }).sort((a,b)=>{
    const rank = s => s==='Draft'?0:1;
    return rank(a.status)-rank(b.status) || b.date.localeCompare(a.date) || (+b.id)-(+a.id);
  });
}

function drawArInvoices(){
  const st = S.inv, rows = arInvoiceRows();
  const totalPages = Math.max(1, Math.ceil(rows.length/st.per));
  st.page = Math.min(st.page, totalPages);
  const slice = rows.slice((st.page-1)*st.per, st.page*st.per);
  $('#invBody').innerHTML = slice.length ? slice.map(r=>{
    const canPay = (hasPerm('manage_receipt') || hasPerm('create_receipt')) && r.status==='Approved' && r.pay_status!=='Lunas';
    const canSubmit = (hasPerm('manage_receipt') || hasPerm('create_receipt')) && !isObInvoice(r) && (r.status==='Draft' || r.status==='Ditolak');
    const pendingApproval = r.status==='Pending';
    const canMakeJournal = hasPerm('manage_journal') || hasPerm('manage_receipt');
    return `
    <tr>
      <td style="white-space:nowrap">${fmtD(r.date)}</td>
      <td><span class="chip flat" style="font-weight:800">${esc(r.number)}</span>
        <div class="no" style="margin-top:4px">Form: ${esc(r.form||'—')}</div>
        <div class="no">Ref: ${esc(r.ref||'—')}</div></td>
      <td>${custLink(r.customer)}</td>
      <td class="muted">${esc(r.department||'—')}</td>
      <td class="muted" style="font-size:12px">${esc(r.fund||'—')}</td>
      <td style="font-size:12px">${r.budget_acc ? coaLink(r.budget_acc) + incBudByCoaLink(r.budget_acc) : '—'}</td>
      <td style="font-size:12px">${coaLink(r.bank)}</td>
      <td style="white-space:nowrap">${r.due?fmtD(r.due):'—'}
        ${r.pay_status==='Lunas'&&r.paid_date?`<div style="color:#0E8A60;font-size:11px;font-weight:700">Lunas ${fmtD(r.paid_date)}</div>`:''}</td>
      <td style="text-align:center">${payChip(r.pay_status)}</td>
      <td style="text-align:right; white-space:nowrap; font-weight:700">${fmtRp(r.amount)}</td>
      <td class="muted">${esc(r.approved_by||'—')}</td>
      <td style="text-align:center">${budStatusChip(r.status)}</td>
      <td style="text-align:center">${srcChip(r.source)}</td>
      <td class="row-act" style="text-align:center">
        ${canSubmit?`<button class="icon-btn inv-submit" data-id="${r.id}" title="Ajukan untuk persetujuan" aria-label="Ajukan" style="color:#B07800">&#8679;</button>`:''}
        ${pendingApproval?`<span class="muted" style="font-size:10px;padding:0 4px" title="Menunggu persetujuan di menu Approval Penerimaan">menunggu approval</span>`:''}
        ${((r.status==='Approved' && (pjByInvoice(r.id)||{}).status==='Posted') || isObInvoice(r)) && r.pay_status!=='Lunas'
          ?`<button class="icon-btn inv-pay" data-id="${r.id}" title="Penerimaan uang" aria-label="Penerimaan uang" style="color:#1257A6" ${canPay?'':'disabled'}>Rp</button>`:''}
        ${r.status==='Approved' && !isObInvoice(r) && (!pjByInvoice(r.id) || pjByInvoice(r.id).status==='Draft')
          ?`<button class="btn btn-sm inv-pjrnl" data-id="${r.id}" style="background:#1257A6;color:#fff;padding:5px 10px" ${canMakeJournal?'':'disabled'}>${pjByInvoice(r.id)?'Ubah Draft Jurnal Piutang':'Buat Draft Jurnal Piutang'}</button>`:''}
        ${(r.status==='Approved'||isObInvoice(r)) && r.pay_status==='Lunas' && (!rjByInvoice(r.id) || rjByInvoice(r.id).status==='Draft')
          ?`<button class="btn btn-sm inv-recvjrnl" data-id="${r.id}" style="background:#0E8A60;color:#fff;padding:5px 10px" ${canMakeJournal?'':'disabled'}>${rjByInvoice(r.id)?'Ubah Draft Jurnal Penerimaan':'Buat Draft Jurnal Penerimaan'}</button>`:''}
        ${r.status==='Approved'?`<button class="icon-btn inv-print" data-id="${r.id}" title="Cetak invoice" aria-label="Cetak invoice" style="color:#5B6B80"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg></button>`:''}
        <button class="icon-btn inv-view" data-id="${r.id}" title="Lihat" aria-label="Lihat detail">${IC.eye}</button>
        <button class="icon-btn danger inv-del" data-id="${r.id}" title="Hapus" aria-label="Hapus" ${(hasPerm('manage_receipt')||hasPerm('delete_receipt'))?'':'disabled'}>✕</button>
      </td>
    </tr>`;}).join('') : `<tr><td colspan="14" style="text-align:center;padding:34px;color:var(--muted)">Belum ada invoice penagihan.</td></tr>`;
  const tot = rows.reduce((s,r)=>s+(+r.amount||0),0);
  const outstanding = rows.filter(r=>r.pay_status!=='Lunas').reduce((s,r)=>s+(+r.amount||0),0);
  $('#invFoot').innerHTML = rows.length ? `
    <tr class="bud-total">
      <td></td><td></td><td></td><td></td><td></td><td></td><td></td>
      <td style="text-align:right; font-weight:800">TOTAL</td>
      <td style="text-align:center; font-size:11px; color:var(--muted)">Piutang ${fmtRp(outstanding)}</td>
      <td style="text-align:right; font-weight:800">${fmtRp(tot)}</td>
      <td></td><td></td><td></td><td></td>
    </tr>` : '';
  $('#invInfo').textContent = rows.length
    ? `Menampilkan ${(st.page-1)*st.per+1} sampai ${Math.min(st.page*st.per, rows.length)} dari ${rows.length} data`
    : 'Tidak ada data';
  const nums = [];
  for(let n=1; n<=totalPages; n++){
    if(n===1 || n===totalPages || Math.abs(n-st.page)<=2) nums.push(n);
    else if(nums[nums.length-1]!=='…') nums.push('…');
  }
  $('#invPages').innerHTML = nums.map(n=>n==='…'
    ? `<span class="page-ellipsis">…</span>`
    : `<button class="page-num ${n===st.page?'on':''}" data-p="${n}">${n}</button>`).join('');
  $$('#invPages .page-num').forEach(b=>b.addEventListener('click', ()=>{ st.page=+b.dataset.p; drawArInvoices(); }));
  $('#invPrev').disabled = st.page<=1;
  $('#invNext').disabled = st.page>=totalPages;
  wireCoaLinks(document); wireInvoiceLinks(document);
  const find = id => S.data.ar_invoices.find(r=>r.id===+id);
  $$('.inv-view').forEach(b=>b.addEventListener('click', ()=>openArInvoiceDetail(find(b.dataset.id))));
  $$('.inv-print').forEach(b=>b.addEventListener('click', ()=>openInvoicePrint(find(b.dataset.id))));
  $$('.inv-submit').forEach(b=>b.addEventListener('click', ()=>openArInvoiceDetail(find(b.dataset.id), 'submit')));
  $$('.inv-pjrnl').forEach(b=>b.addEventListener('click', ()=>openReceivableJournalForm(find(b.dataset.id))));
  $$('.inv-pay').forEach(b=>b.addEventListener('click', ()=>confirmInvoicePayment(find(b.dataset.id))));
  $$('.inv-recvjrnl').forEach(b=>b.addEventListener('click', ()=>openInvoiceReceiptJournalForm(find(b.dataset.id))));
  $$('.inv-del').forEach(b=>b.addEventListener('click', ()=>deleteArInvoice(find(b.dataset.id))));
}

/* ---------- Cetak Invoice (Penerimaan Dengan Penagihan) ---------- */
function openInvoicePrint(inv){
  if(!inv) return;
  const cust = (S.data.contacts||[]).find(c=>c.type==='customer' && c.name===inv.customer);
  const addrParts = cust ? [cust.address, cust.village, cust.district, cust.city, cust.province, cust.postal_code].filter(Boolean) : [];
  const custAddr = addrParts.join(', ');
  const items = (inv.items && inv.items.length) ? inv.items
    : [{name: inv.desc || 'Tagihan', unit:'-', qty:1, price:+inv.amount}];
  const subtotal = items.reduce((s,it)=>s + (+it.qty||0)*(+it.price||0), 0) || +inv.amount;
  const sigs = sigList();
  const orgAddr = (SET().address||'').trim();
  const orgPhone = (SET().phone||SET().mobile||'').trim();
  const logo = orgLogo();
  const statusChip = inv.status==='Approved'
    ? `<span class="inv-status-chip">DISETUJUI</span>`
    : `<span class="inv-status-chip" style="background:#FCEFD6;color:#9A6A00">${esc((inv.status||'').toUpperCase())}</span>`;
  const wrap = document.createElement('div');
  wrap.className = 'print-overlay';
  wrap.innerHTML = `
    <div class="print-topbar no-print">
      <button class="btn btn-ghost" id="prtBack">← Kembali</button>
      <button class="btn btn-blue" id="prtDo"><svg viewBox="0 0 24 24" width="15" height="15" style="vertical-align:-2px;margin-right:5px" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>Cetak</button>
    </div>
    <div class="invoice-sheet" id="invSheet">
      <div class="inv-topline"></div>
      <div class="inv-hd">
        <div class="inv-hd-org">
          ${logo?`<img src="${esc(logo)}" class="inv-logo" alt="logo">`:''}
          <div>
            <div class="inv-org-name">${esc(orgName())}</div>
            ${orgAddr?`<div class="inv-org-meta">${esc(orgAddr)}</div>`:''}
            ${orgPhone?`<div class="inv-org-meta">${esc(orgPhone)}</div>`:''}
          </div>
        </div>
        <div class="inv-hd-box">
          <div class="inv-word">INVOICE</div>
          <div class="inv-box-no">${esc(inv.number||'')}</div>
          <div class="inv-box-date">Diterbitkan ${fmtD(inv.date)}</div>
        </div>
      </div>
      <div class="inv-hr"></div>
      <div class="inv-title-row">
        <div>
          <div class="inv-big-no">${esc(inv.number||'')}</div>
          <div class="inv-big-date">Diterbitkan ${fmtD(inv.date)}</div>
        </div>
        <div>${statusChip}</div>
      </div>
      <div class="inv-parties">
        <div class="inv-bill-to">
          <div class="inv-label">INFORMASI PENERIMA TAGIHAN</div>
          <div class="inv-cust-name">${esc(inv.customer||'-')}</div>
          ${custAddr?`<div class="inv-cust-addr">${esc(custAddr)}</div>`:''}
          ${cust&&cust.phone?`<div class="inv-cust-addr">${esc(cust.phone)}</div>`:''}
        </div>
        <div class="inv-meta">
          <div class="inv-meta-row"><span>Tanggal Jatuh Tempo</span><b>${inv.due?fmtD(inv.due):'-'}</b></div>
          <div class="inv-meta-row"><span>Nomor Referensi</span><b>${esc(inv.ref||inv.number||'-')}</b></div>
          <div class="inv-meta-row"><span>Rekening Bank</span><b>${inv.bank?esc(coaFull(inv.bank)):'-'}</b></div>
        </div>
      </div>
      <table class="inv-items">
        <thead><tr><th>DESKRIPSI</th><th>SATUAN</th><th style="text-align:center">QTY</th><th style="text-align:right">HARGA SATUAN</th><th style="text-align:right">TOTAL</th></tr></thead>
        <tbody>${items.map(it=>`<tr>
          <td>${esc(it.name||'-')}</td><td>${esc(it.unit||'-')}</td>
          <td style="text-align:center">${(+it.qty||0).toFixed(2)}</td>
          <td style="text-align:right">${fmtRp(it.price)}</td>
          <td style="text-align:right">${fmtRp((+it.qty||0)*(+it.price||0))}</td></tr>`).join('')}</tbody>
      </table>
      <div class="inv-totals">
        <div class="inv-tot-row"><span>Subtotal</span><span>${fmtRp(subtotal)}</span></div>
        <div class="inv-tot-row grand"><span>Total</span><span>${fmtRp(inv.amount)}</span></div>
      </div>
      ${inv.desc?`<div class="inv-note">ⓘ&nbsp; ${esc(inv.desc)}</div>`:''}
      <div class="inv-hr"></div>
      <div class="inv-sign">
        <div class="inv-sign-col">
          <div class="inv-sign-box" id="sigDisplay"></div>
          <div class="inv-sign-picker no-print">
            <div class="inv-label">PILIH TANDA TANGAN</div>
            <select id="sigSelect">
              <option value="">Pilih tanda tangan…</option>
              ${sigs.map(s=>`<option value="${s.id}">${esc(s.signer_name)}${s.position?' — '+esc(s.position):''}</option>`).join('')}
            </select>
          </div>
        </div>
      </div>
      <div class="inv-foot">Dokumen ini dicetak oleh sistem pada ${fmtDT(new Date().toISOString())}</div>
    </div>`;
  document.body.appendChild(wrap);
  const close = ()=>{ wrap.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = e=>{ if(e.key==='Escape') close(); };
  wrap.querySelector('#prtBack').addEventListener('click', close);
  wrap.querySelector('#prtDo').addEventListener('click', ()=>window.print());
  document.addEventListener('keydown', onKey);
  const sigSel = wrap.querySelector('#sigSelect'), sigDisplay = wrap.querySelector('#sigDisplay');
  sigSel.addEventListener('change', ()=>{
    const s = sigs.find(x=>x.id===+sigSel.value);
    sigDisplay.innerHTML = s ? `
      ${s.image?`<img src="${esc(s.image)}" class="inv-sign-img" alt="tanda tangan">`:`<div class="inv-sign-line"></div>`}
      <div class="inv-sign-name">${esc(s.signer_name)}</div>
      ${s.position?`<div class="inv-sign-pos">${esc(s.position)}</div>`:''}` : '';
  });
}

/* Cari entry Anggaran Penerimaan ber-akun COA: tahun buku tanggal terkait dulu, lalu tahun terbaru */
function findIncomeBudgetByCoa(coa, dates){
  const cands = (S.data.budgets||[]).filter(x=>x.type==='Penerimaan' && x.coa===coa);
  if(!cands.length) return null;
  for(const dt of (dates||[]).filter(Boolean)){
    const b = cands.find(x=>x.year===receiptFiscalYear(dt));
    if(b) return b;
  }
  return cands.slice().sort((a,b)=>(b.year||'').localeCompare(a.year||''))[0];
}

/* Prosedur: approve → pelunasan → realisasi anggaran */
async function submitArInvoice(r){
  if(!r || (r.status!=='Draft' && r.status!=='Ditolak')) return;
  if(!confirm(`Ajukan invoice ${r.number} (${fmtRp(r.amount)}) untuk persetujuan?`)) return;
  const prev = {status:r.status, approved_by:r.approved_by};
  r.status = 'Pending'; r.approved_by = null;
  try{ await apiInvoiceSave(r); toast('Invoice diajukan — menunggu persetujuan'); if($('#invBody')) drawArInvoices(); }
  catch(err){ Object.assign(r, prev); Swal.fire(err.message); }
}

async function approveArInvoice(r){
  if(!r || r.status!=='Pending') return;
  if(!confirm(`Setujui invoice ${r.number} (${fmtRp(r.amount)}) untuk ${r.customer}?`)) return;
  r.status = 'Approved'; r.approved_by = authName ? authName() : CURRENT_USER;
  try{ await apiInvoiceSave(r); toast('Invoice disetujui'); refreshInvoiceViews(); }
  catch(err){ r.status='Pending'; r.approved_by=null; Swal.fire(err.message); }
}
/* Segarkan tampilan yang sedang aktif setelah aksi invoice (list / approval / jurnal) */
function refreshInvoiceViews(){
  if(document.querySelector('#invBody')) { drawArInvoices(); return; }
  if(typeof route==='function') route();
}

async function settleArInvoice(r){
  if(!r || r.status!=='Approved' || r.pay_status==='Lunas') return;
  const linked = r.budget_acc ? `\nRealisasi Anggaran Penerimaan (akun ${r.budget_acc}) akan bertambah ${fmtRp(r.amount)}.` : '';
  if(!confirm(`Terima pelunasan invoice ${r.number} sebesar ${fmtRp(r.amount)} dari ${r.customer}?${linked}`)) return;
  r.pay_status = 'Lunas';
  r.paid_date = isoToday();
  try{
    await apiInvoiceSave(r);
    let synced = false;
    if(r.budget_acc){
      const b = findIncomeBudgetByCoa(r.budget_acc, [r.paid_date, r.date]);
      if(b){ synced = true; }   // realisasi tidak lagi ditambah manual — dihitung dari jurnal
    }
    toast(synced ? 'Pelunasan diterima — realisasi anggaran diperbarui' : 'Pelunasan diterima');
    refreshInvoiceViews();
  }catch(err){ r.pay_status='Belum Lunas'; r.paid_date=null; Swal.fire(err.message); }
}

async function deleteArInvoice(r){
  if(!r) return;
  if(!hasPerm('manage_receipt') && !hasPerm('delete_receipt')){
    Swal.fire('Anda tidak memiliki izin untuk menghapus invoice penagihan.');
    return;
  }
  const revert = r.pay_status==='Lunas' && r.budget_acc;
  if(!confirm(`Hapus invoice ${r.number} (${fmtRp(r.amount)})?${revert?'\nRealisasi Anggaran Penerimaan terkait akan dikurangi kembali.':''}`)) return;
  try{
    await apiInvoiceDelete(r.id);
    S.data.ar_invoices = S.data.ar_invoices.filter(x=>x.id!==r.id);
    if(revert){
      const b = findIncomeBudgetByCoa(r.budget_acc, [r.paid_date, r.date]);
      if(b){ /* realisasi dihitung ulang dari jurnal — tidak ada penghitung yang perlu dikurangi */ }
    }
    toast('Invoice dihapus'); refreshInvoiceViews();
  }catch(err){ Swal.fire(err.message); }
}

function openArInvoiceDetail(r, mode){
  if(!r) return;
  const canManageOrRecv = hasPerm('manage_receipt') || hasPerm('create_receipt');
  const canApprove = hasPerm('manage_receipt') || hasPerm('approve_receipt');
  const canMakeJournal = hasPerm('manage_journal') || hasPerm('manage_receipt');
  const approve = (mode==='approve'), submit = (mode==='submit');
  const users = (S.data.app_users||[]);
  const defApv = r.approved_date || r.date || isoToday();
  const pendingApproval = r.status==='Pending';
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Detail invoice" style="max-width:980px">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">INV</div>
        <div><h2>${esc(r.number)}</h2>
        <div class="mh-sub">${esc(r.customer)} · ${payChip(r.pay_status)} · ${budStatusChip(r.status)}</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="stl-cards" style="grid-template-columns:repeat(3,1fr)">
          <div class="stl-card"><span>No. Invoice</span><b>${esc(r.number)}</b></div>
          <div class="stl-card"><span>Tanggal Invoice</span><b>${fmtD(r.date)}</b></div>
          <div class="stl-card"><span>Status</span><b>${budStatusChip(r.status)}</b></div>
        </div>
        <div class="detail-sect">Informasi Penerimaan</div>
        <div class="detail-grid">
          ${dItem('Jatuh Tempo', r.due?fmtD(r.due):'—')}
          ${dItem('Nomor Referensi', esc(r.ref||'—'))}
          ${dItem('No. Formulir', esc(r.form||'—'))}
          ${dItem('Departemen', esc(r.department||'—'))}
          ${dItem('Kas / Bank', coaLink(r.bank))}
          ${dItem('Pelanggan', custLink(r.customer))}
          ${dItem('Akun Pendapatan', r.budget_acc ? coaLink(r.budget_acc) + incBudByCoaLink(r.budget_acc) : '—')}
          ${dItem('Pos Anggaran', esc(r.fund||'—'))}
          ${dItem('Disetujui Oleh', esc(r.approved_by||'—'))}
          ${dItem('Tanggal Persetujuan', r.approved_date?fmtD(r.approved_date):'—')}
          ${dItem('Status Pembayaran', payChip(r.pay_status))}
          ${dItem('Tanggal Lunas', r.paid_date?fmtD(r.paid_date):'—')}
        </div>
        ${r.desc?`<div style="margin-top:10px;font-size:12px;color:var(--muted)">Keterangan: ${esc(r.desc)}</div>`:''}
        ${r.reject_reason?`<div class="bud-box" style="margin-top:12px;background:#FDE8E8;color:#9B1C1C">Alasan Ditolak: ${esc(r.reject_reason)}</div>`:''}
        <div class="detail-sect">Rincian Item Penagihan</div>
        <table class="data-table" style="margin-top:8px">
          <thead><tr><th style="width:36px">#</th><th>Nama Tagihan</th><th style="width:100px">Satuan</th><th style="width:70px;text-align:center">Qty</th><th style="width:140px;text-align:right">Harga</th><th style="width:160px;text-align:right">Subtotal</th></tr></thead>
          <tbody>
            ${(r.items&&r.items.length)?r.items.map((it,i)=>`<tr><td class="muted">${i+1}</td><td><b>${esc(it.name||'-')}</b></td><td>${esc(it.unit||'-')}</td><td style="text-align:center">${+it.qty||1}</td><td style="text-align:right">${fmtRp(it.price)}</td><td style="text-align:right;font-weight:700">${fmtRp((+it.qty||1)*(+it.price||0))}</td></tr>`).join('') : `<tr><td colspan="6" class="muted" style="text-align:center;padding:16px">Tidak ada rincian item. Total tagihan: ${fmtRp(r.amount)}</td></tr>`}
          </tbody>
          <tfoot>
            <tr style="font-weight:800;background:var(--card-bg, #fff)"><td colspan="5" style="text-align:right">TOTAL TAGIHAN</td><td style="text-align:right">${fmtRp(r.amount)}</td></tr>
          </tfoot>
        </table>
        ${submit?`
        <div class="detail-sect">Pengajuan Approval</div>
        <div class="form-grid" style="grid-template-columns:1fr; gap:14px 18px">
          <div class="f-item"><label for="arApvUser">User yang akan melakukan Approval <span class="req">*</span></label>
            <select id="arApvUser">${users.map(u=>`<option value="${u.id}" ${((r.approver_name)===(u.full_name||u.username))?'selected':''}>${esc((u.full_name||u.username)+(u.email?' ('+u.email+')':''))}</option>`).join('')}</select>
            <div class="f-hint">Invoice akan dikirim ke user ini di menu Approval Penerimaan.</div></div>
        </div>`:''}
        ${approve?`
        <div class="detail-sect">Persetujuan</div>
        <div class="form-grid" style="grid-template-columns:repeat(2,1fr); gap:14px 18px">
          <div class="f-item"><label for="arApvDate">Tanggal Disetujui <span class="req">*</span></label>
            <input type="date" id="arApvDate" value="${esc(defApv)}"><div class="f-hint">Dapat diubah.</div></div>
          <div class="f-item"><label>Nama User yang melakukan Approval</label>
            <input value="${esc(r.approver_name||CURRENT_USER)}" readonly style="background:#F3F5F9;font-weight:600"></div>
        </div>`:''}
      </div>
      <div class="modal-foot">
        ${submit?`<span style="flex:1"></span>
          <button class="btn btn-ghost" id="closeBtn">Batal</button>
          <button class="btn btn-ghost" id="editBtn" style="color:#C56A00;border-color:#F0C98A" ${(hasPerm('manage_receipt')||hasPerm('edit_receipt'))?'':'disabled'}>${IC.edit} Ubah</button>
          <button class="btn btn-blue" id="arSubmitBtn" ${canManageOrRecv?'':'disabled'}>Ajukan Persetujuan</button>`:
        approve?`<span style="flex:1"></span>
          <button class="btn btn-ghost" id="closeBtn">Batal</button>
          <button class="btn btn-danger" id="arApvNo" ${canApprove?'':'disabled'}>Ditolak</button>
          <button class="btn btn-blue" id="arApvYes" style="background:#22C55E;border-color:#22C55E" ${canApprove?'':'disabled'}>Ya, Disetujui</button>`:`
        <button class="btn btn-danger" id="delBtn" ${(hasPerm('manage_receipt')||hasPerm('delete_receipt'))?'':'disabled'}>${IC.trash} Hapus</button>
        <span style="flex:1"></span>
        <button class="btn btn-ghost" id="closeBtn">Tutup</button>
        ${(!isObInvoice(r) && (r.status==='Draft' || r.status==='Ditolak'))?`<button class="btn btn-gold" id="submitBtn" ${canManageOrRecv?'':'disabled'}>&#8679; Ajukan</button>`:''}
        ${pendingApproval?`<span class="muted" style="align-self:center;font-size:11px">menunggu persetujuan di Approval Penerimaan</span>`:''}
        ${(r.status==='Approved' && r.pay_status!=='Lunas')?`<button class="btn btn-gold" id="payBtn" ${canManageOrRecv?'':'disabled'}>Rp Penerimaan Uang</button>`:''}
        ${r.status==='Approved' && r.pay_status==='Lunas' && (!rjByInvoice(r.id) || rjByInvoice(r.id).status==='Draft')
          ?`<button class="btn btn-gold" id="recvJrnlBtn" ${canMakeJournal?'':'disabled'}>${IC.journal} ${rjByInvoice(r.id)?'Ubah Draft Jurnal Penerimaan':'Buat Draft Jurnal Penerimaan'}</button>`:''}
        ${r.status==='Approved' && (!pjByInvoice(r.id) || pjByInvoice(r.id).status==='Draft')
          ?`<button class="btn btn-gold" id="mkjrnlBtn" ${canMakeJournal?'':'disabled'}>${IC.journal} ${pjByInvoice(r.id)?'Ubah Draft Jurnal Piutang':'Buat Draft Jurnal Piutang'}</button>`:''}
        ${(r.status==='Draft'||r.status==='Ditolak'||r.status==='Pending')?`<button class="btn btn-blue" id="editBtn" ${(hasPerm('manage_receipt')||hasPerm('edit_receipt'))?'':'disabled'}>${IC.edit} Ubah</button>`:''}`}
      </div>
    </div>`);
  wireCoaLinks(box.el); wireInvoiceLinks(box.el);
  box.el.querySelectorAll('.coa-link, .xref-link').forEach(a=>a.addEventListener('click', box.close));
  box.el.querySelector('#closeBtn').addEventListener('click', box.close);
  box.el.querySelector('#editBtn')?.addEventListener('click', ()=>{ box.close(); openArInvoiceForm(r); });
  box.el.querySelector('#delBtn')?.addEventListener('click', ()=>{ box.close(); deleteArInvoice(r); });
  box.el.querySelector('#arSubmitBtn')?.addEventListener('click', async e=>{
    const u = users.find(x=>x.id===+box.el.querySelector('#arApvUser').value);
    if(!u){ Swal.fire('Pilih user yang akan melakukan approval.'); return; }
    e.target.disabled = true;
    const prev = {status:r.status, approver_name:r.approver_name};
    r.status = 'Pending'; r.approver_name = (u.full_name||u.username);
    try{ await apiInvoiceSave(r);
      toast(`Invoice diajukan ke ${r.approver_name} — masuk ke menu Approval Penerimaan`);
      box.close(); if(typeof refreshInvoiceViews==='function') refreshInvoiceViews();
      location.hash = '#/approval-penerimaan'; }
    catch(err){ Object.assign(r, prev); e.target.disabled=false; Swal.fire(err.message); }
  });
  box.el.querySelector('#arApvYes')?.addEventListener('click', async e=>{
    const tgl = box.el.querySelector('#arApvDate').value;
    if(!tgl){ Swal.fire('Tanggal Disetujui wajib diisi.'); return; }
    e.target.disabled = true;
    const prev = {status:r.status, approved_by:r.approved_by, approved_date:r.approved_date};
    r.status='Approved'; r.approved_date=tgl;
    r.approved_by = r.approver_name || (typeof authName==='function'?authName():CURRENT_USER);
    try{ await apiInvoiceSave(r); toast(`Invoice ${r.number} disetujui`);
      box.close(); if($('#raBody')) drawReceiptApproval(); if(typeof refreshInvoiceViews==='function') refreshInvoiceViews(); }
    catch(err){ Object.assign(r, prev); e.target.disabled=false; Swal.fire(err.message); }
  });
  box.el.querySelector('#arApvNo')?.addEventListener('click', async ()=>{
    const alasan = prompt(`Alasan penolakan ${r.number} (opsional):`, ''); if(alasan===null) return;
    const prev = {status:r.status};
    r.status='Ditolak'; r.reject_reason=alasan||null; r.approver_name=null;
    try{ await apiInvoiceSave(r); toast('Invoice ditolak');
      box.close(); if($('#raBody')) drawReceiptApproval(); if(typeof refreshInvoiceViews==='function') refreshInvoiceViews(); }
    catch(err){ Object.assign(r, prev); Swal.fire(err.message); }
  });
  box.el.querySelector('#submitBtn')?.addEventListener('click', ()=>{ box.close(); openArInvoiceDetail(r, 'submit'); });
  if(r.status==='Approved' && r.pay_status!=='Lunas') box.el.querySelector('#payBtn')?.addEventListener('click', ()=>{ box.close(); confirmInvoicePayment(r); });
  box.el.querySelector('#recvJrnlBtn')?.addEventListener('click', ()=>{ box.close(); openInvoiceReceiptJournalForm(r); });
  if(r.status==='Approved' && !pjByInvoice(r.id)) box.el.querySelector('#mkjrnlBtn')?.addEventListener('click', ()=>{ box.close(); openReceivableJournalForm(r); });
}

function nextInvoiceNumber(){
  const nums = (S.data.ar_invoices||[]).map(r=>{
    const m = (r.number||'').match(/^INV-AR-(\d+)$/); return m? +m[1] : 0; });
  return `INV-AR-${String(Math.max(0,...nums)+1).padStart(3,'0')}`;
}
function newFormNumber(){
  const d = new Date(), pad = n=>String(n).padStart(2,'0');
  const rnd = Math.random().toString(36).slice(2,7).toUpperCase();
  return `RCV-BILL-${d.getFullYear()}${pad(d.getMonth()+1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}-${rnd}`;
}

const UNIT_OPTIONS = ['Buah','Paket','Unit','Lembar','Eksemplar','Set','Box','Rim','Kotak','Pcs','Kg','Liter','Meter','Jam','Hari','Bulan','Orang','Kegiatan'];
function openArInvoiceForm(item){
  const isNew = !item;
  if (isNew && !hasPerm('manage_receipt') && !hasPerm('create_receipt')) {
    Swal.fire('Anda tidak memiliki izin untuk menambah invoice penagihan.');
    return;
  }
  if (!isNew && !hasPerm('manage_receipt') && !hasPerm('edit_receipt')) {
    Swal.fire('Anda tidak memiliki izin untuk mengubah invoice penagihan.');
    return;
  }
  const v = item || {date:isoToday(), number:nextInvoiceNumber(),
    form:newFormNumber(), ref:'', customer:'', fund:'', budget_acc:'', bank:'',
    due:'', pay_status:'Belum Lunas', amount:0, source:'Input Manual', status:'Draft', items:[]};
  const customers = (S.data.contacts||[]).filter(c=>c.type==='customer');
  const incomeActs = (S.data.activities||[]).filter(a=>a.type==='Penerimaan' && a.status!=='Nonaktif');
  const arAccs = (S.data.accounts||[]).filter(a=>a.type==='Aset' && a.classification==='Detail' && (a.code.startsWith('111')||a.code.startsWith('112')));
  let items = (v.items && v.items.length)
    ? v.items.map(it=>({name:it.name||'', unit:it.unit||'', qty:+it.qty||1, price:+it.price||0}))
    : [{name:'', unit:'', qty:1, price:0}];
  const grand = () => items.reduce((s,it)=>s + (+it.qty||0)*(+it.price||0), 0);
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="${isNew?'Tambah':'Ubah'} penerimaan dari penagihan" style="max-width:1120px">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">INV</div>
        <div><h2>${isNew?'Tambah Penerimaan Dari Penagihan':'Ubah Penerimaan Dari Penagihan'}</h2>
        <div class="mh-sub">Penerimaan dengan penagihan · piutang usaha</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="form-grid" style="grid-template-columns:repeat(4,1fr); gap:16px 18px">
          <div class="f-item"><label for="f_customer">Pelanggan</label>
            <input id="f_customer" name="customer" value="${esc(v.customer||'')}" list="invCustList" placeholder="Cari pelanggan…" autocomplete="off">
            <datalist id="invCustList">${customers.map(c=>`<option value="${esc(c.name)}"></option>`).join('')}</datalist>
          </div>
          <div class="f-item"><label for="f_number">Nomor Invoice <span style="color:#C0392B">*</span></label>
            <input id="f_number" name="number" value="${esc(v.number||'')}" placeholder="Wajib diisi"></div>
          ${fInput('date','Tanggal', v.date, 'date')}
          ${fInput('due','Tanggal Jatuh Tempo', v.due||'', 'date')}
          <div class="f-item"><label for="f_ref">No Referensi</label>
            <input id="f_ref" name="ref" value="${esc(v.ref||'')}" placeholder="Opsional"></div>
          ${fSelect('fund','Tipe Dana', v.fund||'', ['', ...FUND_TYPES])}
          <div class="f-item"><label for="f_budget_acc">Nama Anggaran Penerimaan <span style="color:#C0392B">*</span></label>
            <input id="f_budget_acc" name="budget_acc" value="${esc(v.code ? v.code+' - '+((actByCode(v.code)||{}).name||'') : '')}" list="invIncList" placeholder="Cari kegiatan / anggaran penerimaan…" autocomplete="off">
            <datalist id="invIncList">${incomeActs.map(a=>`<option value="${esc(a.code)} - ${esc(a.name)}"></option>`).join('')}</datalist>
            <div class="f-hint">Diambil dari menu Kegiatan (Pengaturan) — jenis penerimaan.</div></div>
          <div class="f-item"><label for="f_bank">No. Rekening Bank <span style="color:#C0392B">*</span></label>
            <input id="f_bank" name="bank" value="${esc(v.bank ? v.bank+' - '+((coaByCode(v.bank)||{}).name||'') : '')}" list="invBankList" placeholder="Cari no. rekening bank…" autocomplete="off">
            <datalist id="invBankList">${arAccs.map(a=>`<option value="${esc(a.code)} - ${esc(a.name)}"></option>`).join('')}</datalist>
          </div>
          <div class="f-item" style="grid-column:1/-1"><label for="f_desc">Keterangan</label>
            <textarea id="f_desc" name="desc" rows="2" placeholder="Opsional">${esc(v.desc||'')}</textarea></div>
        </div>
        <div class="inv-items-head">
          <div class="inv-items-title">${IC.receivable||IC.invoice||''} Item yang Ditagih</div>
          <button class="btn btn-blue btn-sm" id="invAddItem">+ Tambah Item</button>
        </div>
        <div class="table-wrap"><table class="data inv-items-table"><thead><tr>
          <th style="width:44px">NO</th><th>NAMA TAGIHAN</th><th style="width:180px">SATUAN</th>
          <th style="width:90px;text-align:center">QTY</th><th style="width:150px;text-align:right">HARGA</th>
          <th style="width:150px;text-align:right">TOTAL</th><th style="width:56px;text-align:center">AKSI</th>
        </tr></thead><tbody id="invItems"></tbody></table></div>
        <datalist id="invUnitList">${UNIT_OPTIONS.map(u=>`<option value="${u}"></option>`).join('')}</datalist>
        <div class="inv-grand"><span>Total:</span><b id="invGrand">${fmtRp(grand())}</b></div>
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" id="invXls" title="Export ke Excel (ExcelJS, dengan logo)">${IC.download} Excel</button>
        <button class="btn btn-ghost" id="invPdf" title="Export ke PDF">${IC.download} PDF</button>
        <span style="flex:1"></span>
        <button class="btn btn-ghost" id="cancelBtn">✕ Batal</button>
        <button class="btn btn-blue" id="saveBtn">${isNew?'Simpan':'Simpan Perubahan'}</button>
      </div>
    </div>`);
  const f = n => box.el.querySelector(`[name="${n}"]`);
  function updRow(i){
    const cell = box.el.querySelector(`[data-total="${i}"]`);
    if(cell) cell.textContent = fmtRp((+items[i].qty||0)*(+items[i].price||0));
    box.el.querySelector('#invGrand').textContent = fmtRp(grand());
  }
  function drawItems(){
    box.el.querySelector('#invItems').innerHTML = items.map((it,i)=>`
      <tr>
        <td>${i+1}</td>
        <td><input class="it-name" data-i="${i}" value="${esc(it.name||'')}" placeholder="Nama tagihan" style="width:100%"></td>
        <td><input class="it-unit" data-i="${i}" list="invUnitList" value="${esc(it.unit||'')}" placeholder="Cari satuan…" autocomplete="off" style="width:100%"></td>
        <td><input class="it-qty" data-i="${i}" type="text" inputmode="numeric" value="${it.qty||1}" style="width:70px;text-align:center"></td>
        <td><input class="it-price" data-i="${i}" type="text" inputmode="numeric" value="${fmtN(it.price||0)}" style="width:130px;text-align:right"></td>
        <td style="text-align:right;font-weight:600" data-total="${i}">${fmtRp((+it.qty||0)*(+it.price||0))}</td>
        <td style="text-align:center">${items.length>1?`<button class="icon-btn danger it-del" data-i="${i}" title="Hapus">${IC.trash}</button>`:''}</td>
      </tr>`).join('');
    box.el.querySelector('#invGrand').textContent = fmtRp(grand());
    box.el.querySelectorAll('.it-name').forEach(el=>el.addEventListener('input', e=>{ items[+e.target.dataset.i].name=e.target.value; }));
    box.el.querySelectorAll('.it-unit').forEach(el=>el.addEventListener('input', e=>{ items[+e.target.dataset.i].unit=e.target.value; }));
    box.el.querySelectorAll('.it-qty').forEach(el=>el.addEventListener('input', e=>{ const i=+e.target.dataset.i; items[i].qty=+String(e.target.value).replace(/[^0-9]/g,'')||0; updRow(i); }));
    box.el.querySelectorAll('.it-price').forEach(el=>el.addEventListener('input', e=>{ const i=+e.target.dataset.i; items[i].price=+String(e.target.value).replace(/[^0-9]/g,'')||0; updRow(i); }));
    box.el.querySelectorAll('.it-del').forEach(b=>b.addEventListener('click', ()=>{ items.splice(+b.dataset.i,1); drawItems(); }));
  }
  drawItems();
  box.el.querySelector('#invAddItem').addEventListener('click', ()=>{ items.push({name:'',unit:'',qty:1,price:0}); drawItems(); });
  const currentRec = () => {
    const bankC = (f('bank').value.trim().match(/^(\d{5})/)||[])[1] || v.bank || null;
    const baRaw2 = f('budget_acc').value.trim();
    const keg2 = baRaw2 ? baRaw2.split(/\s+[-—]\s+/)[0].trim() : null;
    const bud2 = keg2 ? incomeBudgetByKeg(keg2) : null;
    return { date:f('date').value, due:f('due').value||null, number:f('number').value.trim(),
      ref:f('ref').value.trim()||null, form:v.form||null, customer:f('customer').value.trim(),
      /* Anggaran menunjuk kode kegiatan; akun COA dipilih terpisah
         (akun piutang di form ini, akun pendapatan saat Jurnal Piutang). */
      fund:f('fund').value||null, code:keg2,
      budget_acc: keg2 || v.budget_acc || null,
      budget_name: (bud2 && bud2.name) || v.budget_name || null, bank:bankC,
      amount: grand(), source: v.source||'Input Manual',
      pay_status: isNew ? 'Belum Lunas' : item.pay_status, status: isNew ? 'Draft' : item.status,
      desc:f('desc').value.trim()||null, items: items.filter(it=>it.name||it.price) };
  };
  box.el.querySelector('#invPdf').addEventListener('click', ()=>exportInvoicePdf(currentRec()));
  box.el.querySelector('#invXls').addEventListener('click', ()=>exportInvoiceXls(currentRec()));
  box.el.querySelector('#cancelBtn').addEventListener('click', box.close);
  box.el.querySelector('#saveBtn').addEventListener('click', async e=>{
    const date = f('date').value, number = f('number').value.trim(), customer = f('customer').value.trim();
    const bank = (f('bank').value.trim().match(/^(\d{5})/)||[])[1];
    const baRaw = f('budget_acc').value.trim();
    const keg = baRaw ? baRaw.split(/\s+[-—]\s+/)[0].trim() : null;
    const code = (keg && (S.data.activities||[]).some(a=>a.code===keg && a.type==='Penerimaan')) ? keg : null;
    const bud = code ? incomeBudgetByKeg(code) : null;
    /* Simpan kode kegiatan; akun COA ditentukan saat Jurnal Piutang. */
    const budget_acc = code || v.budget_acc || null;
    const cleanItems = items.filter(it=>(it.name&&it.name.trim()) || (+it.price>0));
    const amount = cleanItems.reduce((s,it)=>s+(+it.qty||0)*(+it.price||0),0);
    if(!date || !number || !customer){ Swal.fire('Tanggal, Nomor Invoice, dan Pelanggan wajib diisi.'); return; }
    if(!code){ Swal.fire('Nama Anggaran Penerimaan wajib dipilih dari daftar Kegiatan penerimaan.'); return; }
    if(!bank || !coaByCode(bank)){ Swal.fire('No. Rekening Bank wajib dipilih dari saran.'); return; }
    if(!cleanItems.length || amount<=0){ Swal.fire('Tambahkan minimal satu item tagihan dengan harga (Total harus lebih dari 0).'); return; }
    const rec = { date, number, form:v.form||null, ref:f('ref').value.trim()||null, customer,
      fund:f('fund').value||null, code, budget_acc, bank, due:f('due').value||null, amount,
      desc:f('desc').value.trim()||null,
      items: cleanItems.map(it=>({name:(it.name||'').trim(), unit:it.unit||'', qty:+it.qty||1, price:+it.price||0})),
      pay_status: isNew ? 'Belum Lunas' : item.pay_status,
      paid_date: isNew ? null : item.paid_date,
      approved_by: isNew ? null : item.approved_by,
      status: isNew ? 'Draft' : item.status,
      source: v.source || 'Input Manual' };
    e.target.disabled = true;
    try{
      if(isNew){
        const r = await apiInvoiceAdd(rec);
        rec.id = r.id || (Math.max(0, ...(S.data.ar_invoices||[]).map(x=>x.id||0)) + 1);
        (S.data.ar_invoices ||= []).push(rec);
      } else { rec.id = item.id; await apiInvoiceSave(rec); Object.assign(item, rec); }
      toast(isNew ? 'Penerimaan dari penagihan tersimpan (Draft — ajukan untuk persetujuan)' : 'Perubahan tersimpan');
      box.close(); refreshInvoiceViews();
    }catch(err){ e.target.disabled=false; Swal.fire(err.message); }
  });
}

/* ---------- Export Invoice (satu invoice: ringkasan + item) ---------- */
function invoiceSummaryFields(rec){
  return [
    ['Pelanggan', rec.customer||'-'],
    ['No Invoice', rec.number||'-'],
    ['Form', rec.form||'-'],
    ['Tanggal', fmtD(rec.date)],
    ['Jatuh Tempo', rec.due?fmtD(rec.due):'-'],
    ['No Referensi', rec.ref||'-'],
    ['Tipe Dana', rec.fund||'-'],
    ['Nama Anggaran Penerimaan', rec.code ? rec.code+' — '+((actByCode(rec.code)||{}).name||'') : (rec.budget_acc ? rec.budget_acc+' — '+((coaByCode(rec.budget_acc)||{}).name||'') : '-')],
    ['No. Rekening Bank', rec.bank ? coaFull(rec.bank) : '-'],
    ['Status Pembayaran', rec.pay_status||'Belum Lunas'],
    ['Status', rec.status||'Draft'],
    ['Keterangan', rec.desc||'-'],
    ['Total Tagihan', fmtRp(rec.amount)]
  ];
}
function invoiceItemRows(rec){
  const its = rec.items||[];
  const rows = its.map((it,i)=>[ i+1, it.name||'-', it.unit||'-', +it.qty||0, Math.round(+it.price||0), Math.round((+it.qty||0)*(+it.price||0)) ]);
  rows.push(['', 'TOTAL', '', '', '', Math.round(rec.amount||0)]);
  return rows;
}
async function exportInvoiceXls(rec){
  if(typeof ExcelJS==='undefined'){ Swal.fire('Library ExcelJS tidak tersedia.'); return; }
  try{
    await excelJsUnduh({
      filename:`ecclivion-invoice-${rec.number||'draft'}.xlsx`, sheetName:'Invoice',
      title:`Invoice Penagihan · ${rec.number||''}`,
      subtitle:`${rec.customer||''} · ${fmtRp(rec.amount)}`,
      info: invoiceSummaryFields(rec),
      headers:['No','Nama Tagihan','Satuan','Qty','Harga','Total'],
      rows: invoiceItemRows(rec), colWidths:[6,42,14,8,16,18]
    });
    toast('Excel invoice berhasil diunduh (dengan logo)');
  }catch(e){ Swal.fire('Gagal membuat Excel: '+(e&&e.message||e)); }
}
function exportInvoicePdf(rec){
  if(!libsReady('pdf')) return;
  const doc = new window.jspdf.jsPDF({unit:'pt', format:'a4'});
  let y = pdfHeader(doc, `Invoice Penagihan · ${rec.number||''}`, `${rec.customer||''} · ${fmtRp(rec.amount)}`);
  doc.autoTable(Object.assign({}, AT, {
    startY: y, head: [['Keterangan','Nilai']], body: invoiceSummaryFields(rec),
    columnStyles:{0:{cellWidth:180, fontStyle:'bold'}, 1:{cellWidth:'auto'}}
  }));
  doc.autoTable(Object.assign({}, AT, {
    startY: doc.lastAutoTable.finalY + 16,
    head: [['No','Nama Tagihan','Satuan','Qty','Harga','Total']],
    body: (rec.items||[]).map((it,i)=>[i+1, it.name||'-', it.unit||'-', +it.qty||0, fmtRp(it.price), fmtRp((+it.qty||0)*(+it.price||0))]),
    columnStyles:{0:{cellWidth:30,halign:'center'},3:{halign:'center'},4:{halign:'right'},5:{halign:'right'}},
    foot: [['', 'TOTAL', '', '', '', fmtRp(rec.amount)]], footStyles:{fillColor:[240,242,247], textColor:[20,44,90], fontStyle:'bold'}
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-invoice-${rec.number||'draft'}.pdf`);
  toast('PDF invoice berhasil diunduh');
}

/* Jurnal Penerimaan: ringkasan jurnal invoice lunas */
function openArJournalModal(){
  const rows = (S.data.ar_invoices||[]).filter(r=>r.pay_status==='Lunas')
    .sort((a,b)=>(a.paid_date||a.date).localeCompare(b.paid_date||b.date));
  const tot = rows.reduce((s,r)=>s+(+r.amount||0),0);
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Jurnal penerimaan">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">JU</div>
        <div><h2>Jurnal Penerimaan</h2>
        <div class="mh-sub">Jurnal atas invoice yang sudah lunas · ${rows.length} transaksi</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        ${rows.length ? `<div class="table-wrap mini"><table class="data mini-table">
          <thead><tr><th>Tgl Lunas</th><th>No Invoice</th><th>Debit (Kas/Bank)</th><th>Kredit (Pendapatan/Piutang)</th><th style="text-align:right">Nominal</th></tr></thead>
          <tbody>${rows.map(r=>`<tr>
            <td style="white-space:nowrap">${fmtD(r.paid_date||r.date)}</td>
            <td><b>${esc(r.number)}</b></td>
            <td style="font-size:12px">${coaLink(r.bank)} ${esc((coaByCode(r.bank)||{}).name||'')}</td>
            <td style="font-size:12px">${r.budget_acc ? coaLink(r.budget_acc)+' '+esc((coaByCode(r.budget_acc)||{}).name||'') : '—'}</td>
            <td style="text-align:right; white-space:nowrap; font-weight:700">${fmtRp(r.amount)}</td>
          </tr>`).join('')}
          <tr class="bud-total"><td></td><td></td><td></td><td style="text-align:right;font-weight:800">TOTAL</td>
            <td style="text-align:right;font-weight:800">${fmtRp(tot)}</td></tr>
          </tbody></table></div>`
        : `<div class="empty-note">Belum ada invoice yang lunas — jurnal penerimaan akan muncul setelah pelunasan diterima.</div>`}
      </div>
      <div class="modal-foot"><span style="flex:1"></span>
        <button class="btn btn-ghost" id="closeBtn">Tutup</button>
      </div>
    </div>`);
  wireCoaLinks(box.el);
  box.el.querySelectorAll('.coa-link').forEach(a=>a.addEventListener('click', box.close));
  box.el.querySelector('#closeBtn').addEventListener('click', box.close);
}

/* ---------- Export Penerimaan Dengan Penagihan ---------- */
function exportArInvoicesExcel(){
  if(!libsReady('xlsx')) return;
  const rows = arInvoiceRows();
  const data = rows.map((r,i)=>({
    'No':i+1, 'Tanggal':r.date, 'No Invoice':r.number, 'Form':r.form||'-', 'Ref':r.ref||'-',
    'Pelanggan':r.customer, 'Departemen':r.department||'-', 'Tipe Dana':r.fund||'-',
    'Anggaran':r.budget_acc ? coaFull(r.budget_acc) : '-',
    'No Rekening Bank':coaFull(r.bank), 'Jatuh Tempo':r.due||'-',
    'Status Pembayaran':r.pay_status, 'Tgl Lunas':r.paid_date||'-',
    'Nominal':Math.round(+r.amount||0), 'Disetujui Oleh':r.approved_by||'-',
    'Status':r.status, 'Sumber':r.source
  }));
  const tot = rows.reduce((s,r)=>s+(+r.amount||0),0);
  data.push({'No':'TOTAL','Nominal':Math.round(tot)});
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), 'Penerimaan Dari Penagihan');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Info':'Pencarian Aktif','Nilai':S.inv.q.trim()?`"${S.inv.q.trim()}"`:'Tidak ada'},
    {'Info':'Jumlah Invoice','Nilai':rows.length},
    {'Info':'Total Nominal','Nilai':Math.round(tot)},
    {'Info':'Piutang Belum Lunas','Nilai':Math.round(rows.filter(r=>r.pay_status!=='Lunas').reduce((s,r)=>s+(+r.amount||0),0))},
    {'Info':'Sudah Lunas','Nilai':rows.filter(r=>r.pay_status==='Lunas').length},
    {'Info':'Tanggal Export','Nilai':TODAY.toLocaleDateString('id-ID')}
  ]), 'Info Export');
  XLSX.writeFile(wb, `ecclivion-penerimaan-penagihan-${today8()}.xlsx`);
  toast(`Excel penerimaan dengan penagihan (${rows.length} invoice) berhasil diunduh`);
}

function exportArInvoicesPdf(){
  if(!libsReady('pdf')) return;
  const rows = arInvoiceRows();
  const tot = rows.reduce((s,r)=>s+(+r.amount||0),0);
  const outstanding = rows.filter(r=>r.pay_status!=='Lunas').reduce((s,r)=>s+(+r.amount||0),0);
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Penerimaan Dengan Penagihan',
    `${rows.length} invoice · Piutang belum lunas ${fmtRp(outstanding)} · ${TODAY.toLocaleDateString('id-ID')}`);
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['Tanggal','No Invoice','Pelanggan','Tipe Dana','Anggaran','No Rekening Bank','Jatuh Tempo','Status Pembayaran','Nominal','Status','Sumber']],
    body: rows.map(r=>[fmtD(r.date), `${r.number}\n${r.form||''}`, r.customer, r.fund||'—',
      r.budget_acc ? coaFull(r.budget_acc) : '—', coaFull(r.bank),
      r.due?fmtD(r.due)+(r.pay_status==='Lunas'&&r.paid_date?`\nLunas ${fmtD(r.paid_date)}`:''):'—',
      r.pay_status, fmtRp(r.amount), r.status, r.source]),
    columnStyles:{0:{cellWidth:50}, 1:{cellWidth:96, fontStyle:'bold'}, 2:{cellWidth:80},
      4:{cellWidth:100}, 5:{cellWidth:100}, 6:{cellWidth:56}, 8:{halign:'right', cellWidth:70}},
    foot: [['','','','','','','','TOTAL', fmtRp(tot), '','']],
    footStyles:{fillColor:[222,232,244], textColor:NAVY, fontStyle:'bold', fontSize:8, halign:'right'},
    didParseCell: d => {
      if(d.section!=='body') return;
      const r = rows[d.row.index];
      if(d.column.index===7){
        d.cell.styles.textColor = r.pay_status==='Lunas' ? [21,140,90] : [176,120,0];
        d.cell.styles.fontStyle = 'bold';
      }
      if(d.column.index===9){
        d.cell.styles.textColor = r.status==='Approved' ? [21,140,90] : r.status==='Draft' ? [104,117,138] : [200,52,52];
        d.cell.styles.fontStyle = 'bold';
      }
    }
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-penerimaan-penagihan-${today8()}.pdf`);
  toast(`PDF penerimaan dengan penagihan (${rows.length} invoice) berhasil diunduh`);
}
