/* Ecclivion — 12-akuntansi.js
   ISAK 35: neraca pembuka, jurnal umum, buku besar, laporan, tutup buku
   Bagian dari app.js yang dipecah per modul. Urutan pemuatan
   ditentukan di index.html dan tidak boleh diubah. */
"use strict";
/* ============================================================
   AKUNTANSI (ISAK 35) — NERACA PEMBUKA (Opening Balance)
   ============================================================ */
const OB_CATEGORIES = ['Aset Lancar','Aset Tidak Lancar','Piutang','Utang','Kewajiban Jangka Panjang','Kewajiban Jangka Pendek','Aset Neto'];
const apiObSave = ob => apiCall('/api/opening-balance','PUT',ob);
const obFmt = v => 'Rp ' + (+v||0).toLocaleString('id-ID',{maximumFractionDigits:2});

function getOB(){
  /* objek kosong dari database baru juga dianggap belum ada */
  if(!S.data.opening_balance || !Array.isArray(S.data.opening_balance.lines)){
    S.data.opening_balance = { id:1, date:obDateSet(), reference:'OB',
      desc:'Saldo awal neraca pembuka organisasi', status:'Draft', lines:[] };
  }
  // Tanggal Neraca Pembuka bersumber tunggal dari Setting Pengguna
  S.data.opening_balance.date = obDateSet();
  return S.data.opening_balance;
}
/* Invoice sumber untuk baris kategori Piutang / Utang (source = Opening Balance) */
function obInvoices(l){
  if(l.category==='Piutang')
    return (S.data.ar_invoices||[]).filter(r=>r.source==='Opening Balance' && r.receivable_acc===l.account);
  if(l.category==='Utang')
    return (S.data.ap_invoices||[]).filter(r=>r.source==='Opening Balance' && r.payable_acc===l.account);
  return [];
}
const obIsInvoiceLine = l => l.category==='Piutang' || l.category==='Utang';
function obLineDebit(l){ return l.category==='Piutang' ? obInvoices(l).reduce((s,r)=>s+(+r.amount||0),0) : (+l.debit||0); }
function obLineCredit(l){ return l.category==='Utang' ? obInvoices(l).reduce((s,r)=>s+(+r.amount||0),0) : (+l.credit||0); }
function obTotals(){
  const ob = getOB() || {};
  const baris = ob.lines || [];                 /* aman saat neraca pembuka belum ada */
  const d = baris.reduce((s,l)=>s+obLineDebit(l),0);
  const c = baris.reduce((s,l)=>s+obLineCredit(l),0);
  return {d, c, diff:d-c, balanced: Math.abs(d-c) < 0.01};
}

function renderOpeningBalance(){
  const ob = getOB();
  const locked = ob.status==='Posted';
  const t = obTotals();
  const accs = (S.data.accounts||[]).filter(a=>a.classification==='Detail');
  $('#content').innerHTML = `
    <div class="ob-grid">
      <div class="card" style="padding:20px 22px">
        <h3 style="margin:0 0 10px; font-size:14px; color:var(--navy)">Saldo Awal Neraca Pembuka (OB)</h3>
        <div class="ob-banner">Catat saldo awal akun neraca lengkap dengan rincian invoice untuk piutang dan utang. Total debit harus seimbang dengan total kredit sebelum diposting.</div>
        <div class="form-grid" style="grid-template-columns:180px 200px 1fr; margin:14px 0 6px">
          <div class="f-item"><label>Tanggal Neraca Pembuka</label>
            <input type="date" id="obDate" value="${esc(ob.date)}" disabled>
            <span class="hint">Diatur di Pengaturan › Setting Pengguna.</span></div>
          <div class="f-item"><label>Nomor Referensi</label>
            <input id="obRef" value="${esc(ob.reference||'OB')}" ${locked?'disabled':''}></div>
          <div class="f-item"><label>Keterangan</label>
            <input id="obDesc" value="${esc(ob.desc||'')}" placeholder="Saldo awal neraca pembuka organisasi" ${locked?'disabled':''}></div>
        </div>
        <div class="table-wrap">
          <table class="data ob-table">
            <thead><tr>
              <th>Akun</th><th style="width:150px; text-align:right">Debit</th>
              <th style="width:150px; text-align:right">Kredit</th>
              <th style="width:120px; text-align:center">Rincian</th>
              <th style="width:170px">Catatan</th>
              <th style="width:84px; text-align:center">Aksi</th>
            </tr></thead>
            <tbody id="obBody"></tbody>
          </table>
        </div>
        <button class="btn btn-ghost btn-sm" id="obAddLine" style="margin-top:10px" ${(locked || (!hasPerm('manage_opening_balance') && !hasPerm('edit_opening_balance')))?'disabled':''}>${IC.plus} Tambah Baris Akun</button>
        <datalist id="obAccList">${accs.map(a=>`<option value="${esc(a.code)} - ${esc(a.name)}"></option>`).join('')}</datalist>
      </div>
      <div class="ob-side">
        <div class="card" style="padding:18px 20px; margin-bottom:14px">
          <h3 style="margin:0 0 14px; font-size:12px; text-transform:uppercase; letter-spacing:.06em; color:var(--muted)">Ringkasan Saldo</h3>
          <div style="text-align:center; margin-bottom:10px">
            <div style="font-size:34px; line-height:1">⚖️</div>
            <div id="obStatus" style="font-weight:800; margin-top:6px; color:${t.balanced?'#0E8A60':'#C23333'}">${t.balanced?'Seimbang':'Tidak Seimbang'}</div>
          </div>
          <div class="stl-fin-row"><span>Total Debit</span><b id="obTotD">${obFmt(t.d)}</b></div>
          <div class="stl-fin-row"><span>Total Kredit</span><b id="obTotC" style="color:#C56A00">${obFmt(t.c)}</b></div>
          <div class="stl-fin-row"><span>Selisih</span><b id="obDiff" style="color:${t.balanced?'#0E8A60':'#C23333'}">${obFmt(Math.abs(t.diff))}</b></div>
        </div>
        <div class="card" style="padding:16px 18px; display:flex; flex-direction:column; gap:10px">
          ${locked
            ? `<button class="btn btn-sm" disabled style="background:#3CCB7F;color:#fff; justify-content:center">✓ Terposting</button>
               <button class="btn btn-sm" id="obUnlock" style="border:1.5px solid #EF4444; color:#EF4444; background:#fff; justify-content:center" ${(hasPerm('manage_opening_balance')||hasPerm('edit_opening_balance'))?'':'disabled'}>🔓 Buka Kunci</button>`
            : `<button class="btn btn-gold btn-sm" id="obPost" style="justify-content:center" ${(hasPerm('manage_opening_balance')||hasPerm('post_opening_balance'))?'':'disabled'}>✓ Posting</button>
               <button class="btn btn-blue btn-sm" id="obSave" style="justify-content:center" ${(hasPerm('manage_opening_balance')||hasPerm('edit_opening_balance'))?'':'disabled'}>Simpan Draf</button>`}
          <button class="btn btn-ghost btn-sm" id="obXls" style="justify-content:center">${IC.download} Export Excel</button>
          <button class="btn btn-ghost btn-sm" id="obPdf" style="justify-content:center">${IC.download} Cetak / PDF</button>
        </div>
      </div>
    </div>`;
  drawObLines();
  const canEditOb = hasPerm('manage_opening_balance') || hasPerm('edit_opening_balance');
  if(!locked && canEditOb){
    $('#obRef').addEventListener('input', e=>{ ob.reference=e.target.value; });
    $('#obDesc').addEventListener('input', e=>{ ob.desc=e.target.value; });
    $('#obAddLine').addEventListener('click', ()=>{
      ob.lines.push({account:'', category:'Aset Lancar', debit:0, credit:0, note:''});
      renderOpeningBalance();
    });
    if(hasPerm('manage_opening_balance') || hasPerm('post_opening_balance')){
      $('#obPost').addEventListener('click', postOpeningBalance);
    }
    $('#obSave').addEventListener('click', async ()=>{
      try{ await apiObSave(ob); toast('Neraca pembuka tersimpan (Draf)'); }catch(e){ Swal.fire(e.message); }
    });
  } else if(locked && canEditOb) {
    $('#obUnlock').addEventListener('click', async ()=>{
      if(!confirm('Buka kunci neraca pembuka?\nStatus kembali menjadi Draf, saldo awal ditarik dari Kas & Bank hingga diposting kembali.')) return;
      ob.status='Draft';
      try{ await apiObSave(ob); }catch(e){}
      toast('Neraca pembuka dibuka — status Draf'); renderOpeningBalance();
    });
  }
  $('#obXls').addEventListener('click', exportObExcel);
  $('#obPdf').addEventListener('click', exportObPdf);
}

function drawObLines(){
  const canEditOb = hasPerm('manage_opening_balance') || hasPerm('edit_opening_balance');
  const ob = getOB(), locked = ob.status==='Posted' || !canEditOb;
  $('#obBody').innerHTML = ob.lines.length ? ob.lines.map((l,i)=>{
    const inv = obIsInvoiceLine(l);
    const invs = inv ? obInvoices(l) : [];
    const acc = coaByCode(l.account);
    return `
    <tr>
      <td>${locked || l.account
        ? `<div style="font-weight:700; font-size:12.5px">${l.account?coaLink(l.account):'—'}</div><div class="no">${esc(l.category||'')}</div>`
        : `<input name="ob_acc_${i}" value="" list="obAccList" placeholder="Pilih akun…" style="width:100%; margin-bottom:4px">
           <select name="ob_cat_${i}" style="width:100%; font-size:11px">${OB_CATEGORIES.map(c=>`<option ${l.category===c?'selected':''}>${c}</option>`).join('')}</select>`}
      </td>
      <td style="text-align:right">${inv
        ? `<span style="font-weight:700">${l.category==='Piutang'?obFmt(obLineDebit(l)):''}</span>`
        : `<input name="ob_d_${i}" type="number" step="any" value="${+l.debit||''}" ${locked?'disabled':''} style="width:100%; text-align:right" placeholder="">`}</td>
      <td style="text-align:right">${inv
        ? `<span style="font-weight:700">${l.category==='Utang'?obFmt(obLineCredit(l)):''}</span>`
        : `<input name="ob_c_${i}" type="number" step="any" value="${+l.credit||''}" ${locked?'disabled':''} style="width:100%; text-align:right" placeholder="">`}</td>
      <td style="text-align:center">${inv
        ? `<button class="btn btn-ghost btn-sm ob-inv" data-i="${i}" style="padding:4px 8px; font-size:11px">${IC.invoice||IC.eye} Invoice ${l.category} <span class="chip flat" style="font-size:10px; padding:1px 6px">${invs.length}</span></button>`
        : ''}</td>
      <td>${locked
        ? `<span class="muted" style="font-size:12px">${esc(l.note||'—')}</span>`
        : `<input name="ob_n_${i}" value="${esc(l.note||'')}" placeholder="Catatan saldo awal" style="width:100%">`}</td>
      <td style="text-align:center">${locked?'':`<button class="icon-btn danger ob-del" data-i="${i}" title="Hapus baris">${IC.trash}</button>`}</td>
    </tr>`;}).join('') : `<tr><td colspan="6" style="text-align:center;padding:30px;color:var(--muted)">Belum ada baris saldo awal. Klik "Tambah Baris Akun".</td></tr>`;
  wireCoaLinks(document);
  const ob2 = getOB();
  ob2.lines.forEach((l,i)=>{
    const acc = document.querySelector(`[name="ob_acc_${i}"]`);
    if(acc) acc.addEventListener('change', e=>{
      const code=(e.target.value.trim().match(/^(\d{5})/)||[])[1];
      if(code && coaByCode(code)){ l.account=code; renderOpeningBalance(); }
    });
    const cat = document.querySelector(`[name="ob_cat_${i}"]`);
    if(cat) cat.addEventListener('change', e=>{ l.category=e.target.value; renderOpeningBalance(); });
    const d = document.querySelector(`[name="ob_d_${i}"]`);
    if(d) d.addEventListener('input', e=>{ l.debit=+e.target.value||0; if(l.debit) l.credit=0; refreshObSummary(); });
    const c = document.querySelector(`[name="ob_c_${i}"]`);
    if(c) c.addEventListener('input', e=>{ l.credit=+e.target.value||0; if(l.credit) l.debit=0; refreshObSummary(); });
    const n = document.querySelector(`[name="ob_n_${i}"]`);
    if(n) n.addEventListener('input', e=>{ l.note=e.target.value; });
  });
  $$('.ob-del').forEach(b=>b.addEventListener('click', ()=>{
    const l = ob2.lines[+b.dataset.i];
    const inv = obIsInvoiceLine(l) ? obInvoices(l) : [];
    if(inv.length){
      Swal.fire(`Baris ini masih memiliki ${inv.length} invoice ${l.category.toLowerCase()} saldo awal `
        + `senilai ${fmtRp(inv.reduce((s,r)=>s+(+r.amount||0),0))}.\n\n`
        + `Hapus dahulu invoice-nya lewat tombol "Invoice ${l.category}" sebelum menghapus baris ini.`);
      return;
    }
    if(!confirm(`Hapus baris ${l.account?l.account+' - '+((coaByCode(l.account)||{}).name||''):'ini'}?`)) return;
    ob2.lines.splice(+b.dataset.i,1); renderOpeningBalance();
  }));
  $$('.ob-inv').forEach(b=>b.addEventListener('click', ()=>openObInvoices(ob2.lines[+b.dataset.i])));
}

function refreshObSummary(){
  // Update only the summary card in-place — do NOT re-render the table,
  // because re-rendering destroys the focused input and resets the cursor.
  const t = obTotals();
  const st = $('#obStatus'); if(st){ st.textContent = t.balanced?'Seimbang':'Tidak Seimbang'; st.style.color = t.balanced?'#0E8A60':'#C23333'; }
  const td = $('#obTotD');  if(td) td.textContent = obFmt(t.d);
  const tc = $('#obTotC');  if(tc) tc.textContent = obFmt(t.c);
  const df = $('#obDiff');  if(df){ df.textContent = obFmt(Math.abs(t.diff)); df.style.color = t.balanced?'#0E8A60':'#C23333'; }
}

async function postOpeningBalance(){
  const ob = getOB(), t = obTotals();
  if(!t.balanced){ Swal.fire(`Neraca belum seimbang.\nTotal Debit ${obFmt(t.d)} ≠ Total Kredit ${obFmt(t.c)} (selisih ${obFmt(Math.abs(t.diff))}).\nSeimbangkan dahulu sebelum posting.`); return; }
  if(ob.lines.some(l=>!l.account)){ Swal.fire('Ada baris tanpa akun — lengkapi atau hapus dahulu.'); return; }
  const kosong = ob.lines.filter(l=>obIsInvoiceLine(l) && !obInvoices(l).length);
  if(kosong.length){
    Swal.fire(`Baris ${kosong.map(l=>l.account).join(', ')} berkategori ${kosong[0].category} belum memiliki invoice saldo awal.\n\n`
      + `Isi rinciannya lewat tombol "Invoice ${kosong[0].category}" pada baris tersebut, atau hapus barisnya bila memang nihil.`);
    return;
  }
  if(!confirm(`Posting neraca pembuka per ${fmtD(ob.date)}?\nSetelah diposting, saldo awal terkunci dan mengalir sebagai saldo awal Kas & Bank.`)) return;
  ob.status='Posted';
  try{ await apiObSave(ob); }catch(e){}
  toast('Neraca pembuka terposting — saldo awal aktif');
  renderOpeningBalance();
}

/* ------------------------------------------------------------
   RINCIAN INVOICE PIUTANG / UTANG SALDO AWAL
   Invoice ini adalah saldo yang sudah ada sebelum Tanggal Neraca
   Pembuka. Pengakuannya SUDAH terjadi di pembukuan lama, sehingga
   invoice di sini tidak melewati alur Jurnal Piutang / Jurnal Utang
   dan tidak dijurnal ulang oleh sistem — nilainya langsung menjadi
   saldo baris Neraca Pembuka.
   ------------------------------------------------------------ */
const OB_INV_STATUS = 'Saldo Awal';

/* Invoice saldo awal baru dengan nilai bawaan yang aman */
function obNewInvoice(l, isAR){
  const tgl = obDateSet();
  return {
    _baru: true,
    date: tgl, number: '', due: '', amount: 0,
    source: 'Opening Balance', status: OB_INV_STATUS,
    pay_status: 'Belum Lunas',
    ...(isAR
      ? { customer: '', receivable_acc: l.account, bank: l.account }
      : { vendor: '', payable_acc: l.account })
  };
}

function openObInvoices(l){
  const isAR = l.category === 'Piutang';
  const canEditOb = hasPerm('manage_opening_balance') || hasPerm('edit_opening_balance');
  const obLocked = getOB().status === 'Posted' || !canEditOb;
  /* salinan kerja — perubahan baru disimpan saat tombol Simpan ditekan */
  const rows = obInvoices(l).map(r => Object.assign({}, r));
  const dihapus = [];
  const namaAkun = (coaByCode(l.account) || {}).name || '';
  /* Nama pihak diambil dari master Customer / Vendor (menu Customer & Vendor) */
  const pihakList = (S.data.contacts || [])
    .filter(c => c.type === (isAR ? 'customer' : 'vendor'))
    .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  const totOf = () => rows.reduce((s, r) => s + (+r.amount || 0), 0);

  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Rincian invoice ${esc(l.category)}" style="max-width:960px">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">${isAR ? 'AR' : 'AP'}</div>
        <div><h2>Invoice ${esc(l.category)} — ${esc(l.account)} ${esc(namaAkun)}</h2>
        <div class="mh-sub">Saldo ${esc(l.category.toLowerCase())} yang sudah berjalan sebelum ${fmtD(obDateSet())} ·
          nilai baris Neraca Pembuka dihitung otomatis dari total invoice</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="ob-banner" style="margin-bottom:12px">
          Invoice saldo awal dicatat langsung di sini — tidak perlu melalui menu
          ${isAR ? 'Penerimaan' : 'Pengeluaran'} Dengan Penagihan dan tidak melewati alur
          ${isAR ? 'Jurnal Piutang' : 'Jurnal Utang'}, karena jurnalnya dianggap sudah dibukukan
          sebelum Tanggal Neraca Pembuka. Pelunasannya nanti diproses seperti invoice biasa.
        </div>
        <div class="table-wrap"><table class="data mini-table">
          <thead><tr>
            <th style="width:150px">No Invoice</th>
            <th style="width:140px">Tanggal</th>
            <th>${isAR ? 'Customer' : 'Vendor'}</th>
            <th style="width:140px">Jatuh Tempo</th>
            <th style="width:150px; text-align:right">Nominal</th>
            ${obLocked ? '<th style="width:120px; text-align:center">Pembayaran</th>'
                       : '<th style="width:84px; text-align:center">Aksi</th>'}
          </tr></thead>
          <tbody id="obInvBody"></tbody>
          <tfoot><tr class="bud-total">
            <td colspan="4" style="text-align:right; font-weight:800">Total ${esc(l.category)}</td>
            <td style="text-align:right; font-weight:800" id="obInvTot">${fmtRp(totOf())}</td>
            <td></td>
          </tr></tfoot>
        </table></div>
        <datalist id="obPihakList">${pihakList.map(c=>`<option value="${esc(c.name)}">${esc(c.code)}${c.city?' · '+esc(c.city):''}</option>`).join('')}</datalist>
        ${obLocked ? '' : `<div style="margin-top:10px; display:flex; align-items:center; gap:12px; flex-wrap:wrap">
          <button class="btn btn-ghost btn-sm" id="obInvAdd" ${!hasPerm('edit_opening_balance')?'disabled':''}>${IC.plus} Tambah Invoice ${esc(l.category)}</button>
          <span class="muted" style="font-size:12px">Nama ${isAR ? 'pelanggan' : 'vendor'} diambil dari menu
            <a href="#" class="ob-pihak-link" style="color:#1257A6; font-weight:700">${isAR ? 'Customer' : 'Vendor'}</a>
            — ${pihakList.length} ${isAR ? 'pelanggan' : 'vendor'} terdaftar.</span>
        </div>`}
      </div>
      <div class="modal-foot">
        <span style="flex:1"></span>
        ${obLocked
          ? `<button class="btn btn-ghost" id="obInvClose">Tutup</button>`
          : `<button class="btn btn-ghost" id="obInvClose">Batal</button>
             <button class="btn btn-blue" id="obInvSave">Simpan Invoice</button>`}
      </div>
    </div>`);

  const body = box.el.querySelector('#obInvBody');
  function draw(){
    body.innerHTML = rows.length ? rows.map((r, i) => obLocked ? `
      <tr>
        <td style="font-weight:700">${esc(r.number || '—')}</td>
        <td style="white-space:nowrap">${fmtD(r.date)}</td>
        <td class="muted">${esc((isAR ? r.customer : r.vendor) || '—')}</td>
        <td style="white-space:nowrap">${r.due ? fmtD(r.due) : '—'}</td>
        <td style="text-align:right; font-weight:700">${fmtRp(r.amount)}</td>
        <td style="text-align:center"><span class="chip ${r.pay_status === 'Lunas' ? 'up' : ''}"
          style="${r.pay_status === 'Lunas' ? '' : 'background:#FFE9C7;color:#B07800'}">${esc(r.pay_status || 'Belum Lunas')}</span></td>
      </tr>` : `
      <tr>
        <td><input name="obi_no_${i}" value="${esc(r.number || '')}" placeholder="No invoice" style="width:100%"></td>
        <td><input name="obi_tgl_${i}" type="date" value="${esc(r.date || '')}" max="${esc(obDateSet())}" style="width:100%"></td>
        <td><input name="obi_pihak_${i}" value="${esc((isAR ? r.customer : r.vendor) || '')}"
             list="obPihakList" autocomplete="off"
             placeholder="${isAR ? 'Pilih customer…' : 'Pilih vendor…'}" style="width:100%"></td>
        <td><input name="obi_due_${i}" type="date" value="${esc(r.due || '')}" style="width:100%"></td>
        <td><input name="obi_amt_${i}" type="number" step="any" value="${+r.amount || ''}" style="width:100%; text-align:right"></td>
        <td style="text-align:center"><button class="icon-btn danger obi-del" data-i="${i}" title="Hapus invoice">${IC.trash}</button></td>
      </tr>`).join('') : `<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:22px">
        Belum ada invoice saldo awal untuk akun ini.${obLocked ? '' : `<br>Klik "Tambah Invoice ${esc(l.category)}" untuk mencatatnya.`}</td></tr>`;

    box.el.querySelector('#obInvTot').textContent = fmtRp(totOf());
    if(obLocked) return;

    rows.forEach((r, i) => {
      const q = n => box.el.querySelector(`[name="obi_${n}_${i}"]`);
      q('no')?.addEventListener('input', e => { r.number = e.target.value; });
      q('tgl')?.addEventListener('change', e => { r.date = e.target.value; });
      q('pihak')?.addEventListener('input', e => {
        if(isAR) r.customer = e.target.value; else r.vendor = e.target.value; });
      q('due')?.addEventListener('change', e => { r.due = e.target.value; });
      q('amt')?.addEventListener('input', e => {
        r.amount = +e.target.value || 0;
        box.el.querySelector('#obInvTot').textContent = fmtRp(totOf()); });
    });
    box.el.querySelectorAll('.obi-del').forEach(b => b.addEventListener('click', () => {
      const r = rows[+b.dataset.i];
      if(!confirm(`Hapus invoice ${r.number || 'ini'}?`)) return;
      if(r.id) dihapus.push(r.id);
      rows.splice(+b.dataset.i, 1); draw();
    }));
  }
  draw();

  box.el.querySelector('#obInvClose').addEventListener('click', box.close);
  /* Tautan ke menu master Customer / Vendor — tutup modal lalu buka menunya */
  box.el.querySelectorAll('.ob-pihak-link').forEach(a => a.addEventListener('click', ev => {
    ev.preventDefault();
    box.close();
    location.hash = isAR ? '#/customer' : '#/vendor';
  }));
  box.el.querySelector('#obInvAdd')?.addEventListener('click', () => {
    rows.push(obNewInvoice(l, isAR)); draw();
    box.el.querySelector(`[name="obi_no_${rows.length - 1}"]`)?.focus();
  });

  box.el.querySelector('#obInvSave')?.addEventListener('click', async ev => {
    /* Validasi sebelum menyimpan */
    for(const [i, r] of rows.entries()){
      const baris = `Baris ${i + 1}`;
      if(!String(r.number || '').trim()) return Swal.fire(`${baris}: No Invoice wajib diisi.`);
      if(!r.date) return Swal.fire(`${baris}: Tanggal invoice wajib diisi.`);
      if(r.date > obDateSet())
        return Swal.fire(`${baris}: Tanggal invoice (${fmtD(r.date)}) melewati Tanggal Neraca Pembuka `
          + `(${fmtD(obDateSet())}). Invoice saldo awal harus bertanggal pada atau sebelum tanggal neraca pembuka.`);
      const pihak = String((isAR ? r.customer : r.vendor) || '').trim();
      if(!pihak) return Swal.fire(`${baris}: Nama ${isAR ? 'customer' : 'vendor'} wajib diisi.`);
      /* Nama harus terdaftar di master agar rincian piutang/utang dapat ditelusuri */
      if(!pihakList.some(c => (c.name || '').toLowerCase() === pihak.toLowerCase()))
        return Swal.fire({icon:'warning', title:`${isAR ? 'Customer' : 'Vendor'} belum terdaftar`,
          html:`<b>${esc(pihak)}</b> tidak ada di master ${isAR ? 'Customer' : 'Vendor'}.<br><br>`
             + `Nama ${isAR ? 'pelanggan' : 'vendor'} pada invoice saldo awal harus diambil dari menu `
             + `${isAR ? 'Customer' : 'Vendor'} agar rincian ${isAR ? 'piutang' : 'utang'} dapat ditelusuri. `
             + `Daftarkan dahulu di menu tersebut, lalu pilih dari daftar.`});
      if(!(+r.amount > 0)) return Swal.fire(`${baris}: Nominal harus lebih besar dari nol.`);
      if(r.due && r.due < r.date)
        return Swal.fire(`${baris}: Jatuh tempo tidak boleh mendahului tanggal invoice.`);
    }
    const nomor = rows.map(r => String(r.number).trim().toLowerCase());
    const kembar = nomor.find((n, i) => nomor.indexOf(n) !== i);
    if(kembar) return Swal.fire(`No Invoice "${kembar}" terpakai lebih dari sekali — nomor invoice harus unik.`);

    ev.target.disabled = true;
    try{
      /* Hapus yang dibuang */
      for(const id of dihapus){
        isAR ? await apiInvoiceDelete(id) : await apiApDelete(id);
        const arr = isAR ? S.data.ar_invoices : S.data.ap_invoices;
        const k = arr.findIndex(x => x.id === id);
        if(k >= 0) arr.splice(k, 1);
      }
      /* Tambah / perbarui */
      for(const r of rows){
        const rec = Object.assign({}, r);
        delete rec._baru;
        rec.source = 'Opening Balance';
        rec.status = OB_INV_STATUS;
        rec.amount = +rec.amount || 0;
        rec.due = rec.due || null;
        rec.number = String(rec.number || '').trim();
        /* Samakan penulisan nama dengan master agar rincian mudah ditelusuri */
        const pihak = String((isAR ? rec.customer : rec.vendor) || '').trim();
        const master = pihakList.find(c => (c.name || '').toLowerCase() === pihak.toLowerCase());
        if(isAR){ rec.customer = master ? master.name : pihak; rec.receivable_acc = l.account; rec.bank = rec.bank || l.account; }
        else    { rec.vendor   = master ? master.name : pihak; rec.payable_acc = l.account; }

        if(r._baru){
          const res = isAR ? await apiInvoiceAdd(rec) : await apiApAdd(rec);
          if(res && res.id) rec.id = res.id;
          (isAR ? (S.data.ar_invoices ||= []) : (S.data.ap_invoices ||= [])).push(rec);
        } else {
          isAR ? await apiInvoiceSave(rec) : await apiApSave(rec);
          const arr = isAR ? S.data.ar_invoices : S.data.ap_invoices;
          const k = arr.findIndex(x => x.id === rec.id);
          if(k >= 0) arr[k] = rec;
        }
      }
      box.close();
      toast(`Invoice ${l.category.toLowerCase()} saldo awal tersimpan`);
      renderOpeningBalance();
    }catch(err){
      ev.target.disabled = false;
      Swal.fire('Gagal menyimpan invoice: ' + err.message);
    }
  });
}

/* ---------- Export Neraca Pembuka ---------- */
function exportObExcel(){
  if(!libsReady('xlsx')) return;
  const ob = getOB(), t = obTotals();
  const data = ob.lines.map((l,i)=>({
    'No':i+1, 'Kode Akun':l.account, 'Nama Akun':(coaByCode(l.account)||{}).name||'-',
    'Kategori Akun':l.category||'-', 'Debit':Math.round(obLineDebit(l)*100)/100,
    'Kredit':Math.round(obLineCredit(l)*100)/100, 'Rincian':obIsInvoiceLine(l)?`${obInvoices(l).length} invoice ${l.category}`:'-',
    'Catatan':l.note||'-'
  }));
  data.push({'No':'TOTAL','Debit':Math.round(t.d*100)/100,'Kredit':Math.round(t.c*100)/100});
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), 'Neraca Pembuka');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Info':'Tanggal Neraca Pembuka','Nilai':ob.date},
    {'Info':'Nomor Referensi','Nilai':ob.reference||'OB'},
    {'Info':'Keterangan','Nilai':ob.desc||'-'},
    {'Info':'Status','Nilai':ob.status==='Posted'?'Terposting':'Draf'},
    {'Info':'Total Debit','Nilai':Math.round(t.d*100)/100},
    {'Info':'Total Kredit','Nilai':Math.round(t.c*100)/100},
    {'Info':'Selisih','Nilai':Math.round(Math.abs(t.diff)*100)/100},
    {'Info':'Keseimbangan','Nilai':t.balanced?'Seimbang':'Tidak Seimbang'},
    {'Info':'Tanggal Export','Nilai':TODAY.toLocaleDateString('id-ID')}
  ]), 'Info');
  XLSX.writeFile(wb, `ecclivion-neraca-pembuka-${today8()}.xlsx`);
  toast(`Excel neraca pembuka (${ob.lines.length} akun) berhasil diunduh`);
}

function exportObPdf(){
  if(!libsReady('pdf')) return;
  const ob = getOB(), t = obTotals();
  const doc = new window.jspdf.jsPDF({orientation:'portrait', unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Neraca Pembuka (Saldo Awal)',
    `Per ${fmtD(ob.date)} · Ref ${ob.reference||'OB'} · ${ob.status==='Posted'?'Terposting':'Draf'} · ${t.balanced?'Seimbang':'Tidak Seimbang'}`);
  doc.setFont('helvetica','normal'); doc.setFontSize(9); doc.setTextColor(90,90,90);
  doc.text(`Keterangan: ${ob.desc||'—'}`, 28, y); y+=14;
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['Kode','Nama Akun','Kategori','Debit','Kredit','Catatan']],
    body: ob.lines.map(l=>[l.account, (coaByCode(l.account)||{}).name||'—', l.category||'—',
      obLineDebit(l)?obFmt(obLineDebit(l)):'—', obLineCredit(l)?obFmt(obLineCredit(l)):'—',
      obIsInvoiceLine(l)?`${obInvoices(l).length} invoice ${l.category}`:(l.note||'—')]),
    columnStyles:{0:{cellWidth:42, fontStyle:'bold'}, 1:{cellWidth:150}, 2:{cellWidth:86},
      3:{halign:'right', cellWidth:92}, 4:{halign:'right', cellWidth:92}},
    foot: [['','TOTAL','', obFmt(t.d), obFmt(t.c), t.balanced?'Seimbang':'Selisih '+obFmt(Math.abs(t.diff))]],
    footStyles:{fillColor:[222,232,244], textColor:NAVY, fontStyle:'bold', fontSize:8, halign:'right'}
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-neraca-pembuka-${today8()}.pdf`);
  toast('PDF neraca pembuka berhasil diunduh');
}

/* ============================================================
   AKUNTANSI (ISAK 35) — JURNAL UMUM
   ============================================================ */
const GJ_TYPES = [['JU','JU — Jurnal Umum'],['JP','JP — Jurnal Penyesuaian'],['PEN','PEN — Jurnal Penutup']];
const apiGjAdd  = r => apiCall('/api/general-journals','POST',r);
const apiGjSave = r => apiCall(`/api/general-journals/${r.id}`,'PUT',r);
const apiGjDel  = id => apiCall(`/api/general-journals/${id}`,'DELETE');

/* Seluruh jurnal (manual + turunan modul) dalam format jurnal umum dua sisi */
function generalJournalEntries(){
  const out = [];
  /* ------------------------------------------------------------
     ATURAN TUNGGAL BUKU BESAR
     Buku Besar hanya mencatat jurnal yang SUDAH DIPOSTING. Draft,
     pengajuan, dan persetujuan belum memengaruhi saldo akun mana pun.
     Tidak ada lagi jalur cadangan yang mencatat transaksi hanya karena
     statusnya lunas atau disetujui.
     ------------------------------------------------------------ */
  // Jurnal Umum manual (JU / JP / PEN) — hanya yang sudah diposting
  (S.data.general_journals||[]).filter(g=>(g.status||'Posted')==='Posted').forEach(g=>out.push({
    no:g.no, tipe:g.type||'JU',
    src: g.correction_group ? (KOR_TIPE[g.type] || 'Koreksi') : 'Manual',
    date:g.date, desc:g.desc||'',
    lines:(g.lines||[]).map(l=>({account:l.account, debit:+l.debit||0, credit:+l.credit||0})),
    manual:true, gjId:g.id, korGrup:g.correction_group||null }));
  // Penerimaan Tunai (posted): D bank / K pendapatan
  (S.data.cash_receipts||[]).filter(r=>r.status==='Sudah Dijurnal').forEach(r=>out.push({
    no:r.doc, tipe:'JU', src:'Penerimaan', date:r.date, desc:r.desc||'Penerimaan tunai',
    party:r.customer||null, fund:r.fund||null, keg:r.code||null,
    lines:[{account:r.bank, debit:+r.amount, credit:0},{account:r.income_account||'43100', debit:0, credit:+r.amount}] }));
  // Piutang (AR yang mengakui pendapatan): D piutang / K pendapatan
  // Koreksi pembukuan: invoice bersumber Opening Balance TIDAK dijurnal ulang
  // (pengakuannya adalah Neraca Pembuka), dan akun piutang harus akun piutang
  // sungguhan — bukan akun kas/bank.
  (S.data.ar_invoices||[]).forEach(r=>{
    const inc = coaByCode(r.budget_acc);
    /* Jurnal Piutang wajib sudah diposting — draft & pengajuan belum masuk buku besar */
    const pjPosted = (S.data.receivable_journals||[])
      .some(j=>j.invoice_id===r.id && j.status==='Posted');
    if(pjPosted && r.source!=='Opening Balance' && r.receivable_acc && !isCashBankCode(r.receivable_acc) && inc && inc.type==='Pendapatan')
      out.push({ no:'AR-'+(r.ref||r.form||r.number), tipe:'JU', src:'Piutang', date:r.date,
        desc:`Jurnal piutang sewa dari invoice penagihan`,
        party:r.customer||null, fund:r.fund||null, keg:null,
        lines:[{account:r.receivable_acc, debit:+r.amount, credit:0},{account:r.budget_acc, debit:0, credit:+r.amount}] });
  });
  /* Pelunasan piutang: dicatat hanya setelah Jurnal Penerimaan diposting.
     Status Lunas saja tidak cukup — pelunasan yang jurnalnya masih draft atau
     menunggu persetujuan belum boleh menggerakkan saldo kas/bank. */
  (S.data.ar_invoices||[]).filter(r=>{
    if(r.pay_status!=='Lunas' || !isCashBankCode(r.bank)) return false;
    if(r.recv_journal_posted===true) return true;
    return (S.data.receipt_journals||[]).some(j=>j.invoice_id===r.id && j.status==='Posted');
  }).forEach(r=>out.push({
    no:r.number, tipe:'JU', src:'Penerimaan', date:r.paid_date||r.date,
    desc:(r.items&&r.items[0]&&r.items[0].desc)||`Diterima pembayaran invoice ${r.number}`,
    party:r.customer||null, fund:r.fund||null, keg:r.code||null,
    lines:[{account:r.bank, debit:+r.amount, credit:0},
      {account:(r.receivable_acc && !isCashBankCode(r.receivable_acc)) ? r.receivable_acc
        : (!isCashBankCode(r.budget_acc) && r.budget_acc) ? r.budget_acc : '11201', debit:0, credit:+r.amount}] }));
  // Pengeluaran Tunai (posted): D beban / K bank
  (S.data.cash_expenses||[]).filter(r=>r.status==='Sudah Dijurnal').forEach(r=>out.push({
    no:r.doc, tipe:'JU', src:'Pengeluaran', date:(r.journal_date||r.approved_date||r.date), desc:r.desc||'Pengeluaran tunai',
    party:r.vendor||null, fund:r.fund||null, keg:r.code||null, dept:r.department||null,
    lines:[{account:r.expense_account, debit:+r.amount, credit:0},{account:r.bank, debit:0, credit:+r.amount}] }));
  // Uang Muka (posted): D 11501 / K bank
  (S.data.cash_advances||[]).filter(a=>a.status==='Sudah Dijurnal').forEach(a=>out.push({
    no:a.form, tipe:'JU', src:'Uang Muka', date:(a.journal_date||a.approved_date||a.date), desc:`Pengeluaran uang muka ${a.program||''}`.trim(),
    lines:[{account:a.adv_account||'11501', debit:+a.amount, credit:0},{account:a.bank, debit:0, credit:+a.amount}] }));
  // Pertanggungjawaban (Posted): D beban aktual (+ D bank pengembalian) / K uang muka
  (S.data.advance_settlements||[]).filter(s=>s.status==='Sudah Dijurnal').forEach(s=>{
    const adv = (S.data.cash_advances||[]).find(a=>a.form===s.advance_form);
    const actual = stlActual(s), ret = +s.return_amount||0;
    const lines = (s.items||[]).filter(it=>+it.amount>0).map(it=>({account:it.account||'52201', debit:+it.amount||0, credit:0}));
    if(ret>0) lines.push({account:s.return_account||'11102', debit:ret, credit:0});
    lines.push({account:(adv&&adv.adv_account)||'11501', debit:0, credit:actual+ret});
    out.push({ no:s.form, tipe:'JU', src:'Uang Muka', date:(s.journal_date||s.approved_date||s.date),
      desc:`Pertanggungjawaban uang muka ${s.program||''}`.trim(),
      keg:s.code||(adv?adv.code:null)||null, dept:s.department||(adv?adv.department:null)||null,
      fund:s.fund||(adv?adv.fund:null)||null, lines });
  });
  // Utang (AP yang mengakui beban): D beban / K utang
  /* Pengakuan beban dari invoice (jurnal utang yang sudah disetujui):
     D Beban / K Utang. Inilah sumber angka BEBAN di laporan keuangan.
     keg sengaja dikosongkan agar realisasi anggaran tidak terhitung dua kali —
     realisasi dicatat lewat jurnal pembayaran (lihat blok berikutnya). */
  (S.data.ap_invoices||[]).filter(r=>r.status==='Sudah Dijurnal').forEach(r=>{
    const jl = (r.journal_lines||[]).filter(l=>coaByCode(l.code));
    if(!jl.length) return;
    out.push({ no:'AR-EXP-'+(r.form||r.number), tipe:'JU', src:'Utang',
      date:(r.journal_date||r.approved_date||r.date),
      desc:`Pengakuan beban invoice ${r.number} — ${r.vendor||''}`.trim(),
      party:r.vendor||null, fund:r.fund||null, keg:null, dept:r.department||null, invoice_no:r.number,
      lines: jl.map(l=>({account:l.code, debit:l.side==='D'?(+l.amount||0):0, credit:l.side==='K'?(+l.amount||0):0})) });
  });
  /* Jurnal pembayaran invoice (D Utang / K Kas-Bank) yang sudah disetujui.
     Baris akun utang ditautkan ke invoice lewat Nomor Invoice, sehingga kode & nama
     Anggaran Pengeluaran pada invoice terbaca dan nilainya masuk ke Realisasi Anggaran
     pada periode sesuai bulan pembayaran. Nilainya sama dengan beban yang diakui. */
  (S.data.ap_invoices||[]).filter(r=>r.payj_stage==='Sudah Dijurnal').forEach(r=>{
    const tgl = r.payj_date || r.paid_date || r.date;
    const pl = (r.payj_lines && r.payj_lines.length) ? r.payj_lines : apPayJournalLines(r);
    const debet = pl.filter(l=>l.side==='D').reduce((a,l)=>a+(+l.amount||0),0);
    out.push({ no:'PAY-'+(r.form||r.number), tipe:'JU', src:'Pengeluaran', date:tgl,
      desc:`Pembayaran invoice ${r.number} — ${r.vendor||''}`.trim(),
      party:r.vendor||null, fund:r.fund||null, dept:r.department||null,
      invoice_no:r.number, keg:r.budget_acc||r.code||null, realisasi:debet,
      lines: pl.map(l=>({account:l.code, debit:l.side==='D'?(+l.amount||0):0, credit:l.side==='K'?(+l.amount||0):0})) });
  });
  /* Jurnal Penyusutan Aset Tetap yang sudah disetujui (menu Depresiasi):
     D Biaya Penyusutan / K Akumulasi Penyusutan. Akumulasi penyusutan adalah
     kontra-aset (ISAK 35) sehingga mengurangi nilai aset tetap di Neraca. */
  (S.data.dep_journals||[]).filter(j=>j.status==='Sudah Dijurnal' && j.expense_account && j.accum_account)
    .forEach(j=>out.push({
      no:j.no, tipe:'JU', src:'Penyusutan', date:j.date,
      desc:j.desc || `Biaya penyusutan ${j.ym} — ${j.asset_name||j.asset_code||''}`.trim(),
      lines:[{account:j.expense_account, debit:+j.amount||0, credit:0},
             {account:j.accum_account, debit:0, credit:+j.amount||0}] }));

  /* Jalur cadangan "pelunasan AP lama" dihapus: pembayaran invoice kini hanya
     tercatat lewat Jurnal Pembayaran yang sudah diposting (blok di atas),
     sehingga angka tidak muncul lebih dulu daripada jurnalnya. */
  return out.sort((a,b)=>(a.date||'').localeCompare(b.date||'') || a.no.localeCompare(b.no));
}
const gjEntryTotal = e => e.lines.reduce((s,l)=>s+l.debit,0);

function renderGeneralJournal(){
  S.gj = S.gj || {type:'', src:'', from:'', to:''};
  const st = S.gj;
  $('#content').innerHTML = `
    <div class="gj-banner">
      <b>ⓘ Tentang Jurnal Umum</b><br>
      Jurnal Umum digunakan untuk mencatat transaksi <b>non-kas</b> (bukan penerimaan/pengeluaran tunai) seperti:
      <b>penyusutan aset tetap</b>, <b>penghapusan piutang</b>, <b>pembebanan biaya akhir tahun (accrued expenses)</b>, dan <b>reklasifikasi akun</b>.<br>
      <i style="color:var(--muted)">Contoh: Biaya listrik, air, internet bulan Desember yang tagihannya baru diterima Januari — harus dijurnal di bulan Desember menggunakan estimasi tagihan tertinggi di tahun berjalan.</i>
    </div>
    <div class="card table-card">
      <div style="padding:18px 18px 6px; display:flex; align-items:flex-end; gap:12px; flex-wrap:wrap">
        <h3 style="font-size:14px; color:var(--navy); margin:0 0 4px">Jurnal Umum Transaksi (JU)</h3>
        <span class="bar-spacer"></span>
        <div class="f-item" style="min-width:170px"><label for="gjType">Tipe</label>
          <select id="gjType"><option value="">Semua Tipe</option>
            ${GJ_TYPES.map(([v,l])=>`<option value="${v}" ${st.type===v?'selected':''}>${l}</option>`).join('')}
            <option value="AUTO" ${st.type==='AUTO'?'selected':''}>Otomatis (dari modul)</option></select>
        </div>
        <div class="f-item" style="min-width:150px"><label for="gjFrom">Dari Tanggal</label>
          <input type="date" id="gjFrom" value="${esc(st.from)}"></div>
        <div class="f-item" style="min-width:150px"><label for="gjTo">s.d.</label>
          <input type="date" id="gjTo" value="${esc(st.to)}"></div>
        <button class="btn btn-ghost btn-sm" id="gjRefresh" title="Muat ulang" style="margin-bottom:2px">⟳</button>
        <button class="btn btn-ghost btn-sm" id="gjPdf" style="margin-bottom:2px" title="Unduh PDF (sesuai filter aktif)">${IC.download} PDF</button>
        <button class="btn btn-ghost btn-sm" id="gjXls" style="margin-bottom:2px" title="Unduh Excel (sesuai filter aktif)">${IC.download} Excel</button>
        <button class="btn btn-blue btn-sm" id="gjAdd" style="margin-bottom:2px" ${(hasPerm('manage_journal')||hasPerm('create_general_journal'))?'':'disabled'}>${IC.plus} Tambah Jurnal</button>
      </div>
      <div class="table-wrap">
        <table class="data gj-table">
          <thead><tr>
            <th>No. Jurnal</th><th style="width:56px">Tipe</th><th style="white-space:nowrap">Tanggal</th>
            <th>Keterangan</th><th style="width:80px">Kode Akun</th><th>Nama Akun</th>
            <th style="width:120px; text-align:right">Debit</th><th style="width:120px; text-align:right">Kredit</th>
            <th style="width:132px; text-align:center">Aksi</th>
          </tr></thead>
          <tbody id="gjBody"></tbody>
          <tfoot id="gjFoot"></tfoot>
        </table>
      </div>
      <div class="table-foot"><span id="gjInfo"></span></div>
    </div>`;
  $('#gjType').addEventListener('change', e=>{ st.type=e.target.value; drawGeneralJournal(); });
  $('#gjFrom').addEventListener('change', e=>{ st.from=e.target.value; drawGeneralJournal(); });
  $('#gjTo').addEventListener('change', e=>{ st.to=e.target.value; drawGeneralJournal(); });
  $('#gjRefresh').addEventListener('click', renderGeneralJournal);
  $('#gjAdd').addEventListener('click', (e)=>{ if(e.currentTarget.disabled || (!hasPerm('manage_journal') && !hasPerm('create_general_journal'))) return; openGeneralJournalForm(null); });
  $('#gjPdf').addEventListener('click', exportGeneralJournalPdf);
  $('#gjXls').addEventListener('click', exportGeneralJournalExcel);
  drawGeneralJournal();
}

/* Baris untuk MENU Jurnal Umum: memuat draft juga, agar dapat dilihat,
   diubah, dan diposting. Buku Besar tetap hanya memakai yang sudah diposting. */
function generalJournalRows(){
  const st = S.gj;
  const draft = (S.data.general_journals||[]).filter(g=>(g.status||'Posted')!=='Posted').map(g=>({
    no:g.no, tipe:g.type||'JU',
    src: g.correction_group ? (KOR_TIPE[g.type] || 'Koreksi') : 'Manual',
    date:g.date, desc:g.desc||'',
    lines:(g.lines||[]).map(l=>({account:l.account, debit:+l.debit||0, credit:+l.credit||0})),
    manual:true, gjId:g.id, draft:true,
    korGrup:g.correction_group||null, korStatus:g.status||'Draft' }));
  return [...generalJournalEntries(), ...draft]
    .sort((a,b)=>(a.date||'').localeCompare(b.date||'') || String(a.no).localeCompare(String(b.no)))
    .filter(e=>{
    if(st.type==='AUTO' && e.manual) return false;
    if((st.type==='JU'||st.type==='JP') && (!e.manual || e.tipe!==st.type)) return false;
    if(st.from && (e.date||'') < st.from) return false;
    if(st.to && (e.date||'') > st.to) return false;
    return true;
  });
}

function drawGeneralJournal(){
  const rows = generalJournalRows();
  $('#gjBody').innerHTML = rows.length ? rows.map((e,ei)=>e.lines.map((l,li)=>{
    const acc = coaByCode(l.account);
    return `<tr class="${li===0?'gj-first':''}">
      ${li===0?`
      <td rowspan="${e.lines.length}" style="white-space:nowrap; font-weight:700; font-size:12px; vertical-align:top">${esc(e.no)}</td>
      <td rowspan="${e.lines.length}" style="vertical-align:top"><span class="chip flat" style="font-size:10px">${esc(e.tipe)}</span></td>
      <td rowspan="${e.lines.length}" style="white-space:nowrap; vertical-align:top">${fmtD(e.date)}</td>
      <td rowspan="${e.lines.length}" style="vertical-align:top; max-width:230px"><b style="font-size:12.5px">${esc(e.desc||'—')}</b>
        <div class="no">${esc(e.src)}${e.manual ? ` · ${e.draft
          ? '<span class="chip" style="background:#FFE9C7;color:#B07800;font-size:10px">Draft</span>'
          : '<span class="chip up" style="font-size:10px">Posted</span>'}` : ''}
          ${e.no ? chipKoreksi(e.no) : ''}</div></td>`:''}
      <td>${coaLink(l.account)}</td>
      <td class="muted" style="font-size:12px">${esc(acc?acc.name:'—')}</td>
      <td style="text-align:right; white-space:nowrap; font-weight:700; color:#0E8A60">${l.debit?fmtRp(l.debit).replace('Rp ','').trim():''}</td>
      <td style="text-align:right; white-space:nowrap; font-weight:700; color:#C23333">${l.credit?fmtRp(l.credit).replace('Rp ','').trim():''}</td>
      ${li===0?`
      <td rowspan="${e.lines.length}" style="vertical-align:top; padding:8px 6px">
        <div class="aksi-row">
          <button class="icon-btn gj-view" data-i="${ei}" title="Lihat detail jurnal">${IC.eye}</button>
          ${e.manual && e.draft ? (e.korGrup
            ? `<button class="btn btn-sm gj-kor-lanjut" data-grup="${esc(e.korGrup)}"
                 style="background:${e.korStatus==='Diajukan'?'#22C55E':'#F0A202'};color:#fff;padding:4px 9px"
                 title="${e.korStatus==='Diajukan'?'Setujui usulan jurnal koreksi':'Ajukan usulan jurnal koreksi untuk disetujui'}"
                 ${(e.korStatus==='Diajukan' ? (hasPerm('manage_journal')||hasPerm('approve_journal')) : (hasPerm('manage_journal')||hasPerm('create_general_journal')))?'':'disabled'}
                 >${e.korStatus==='Diajukan'?'Approve':'Ajukan'}</button>
               ${e.korStatus==='Draft' && (hasPerm('manage_journal')||hasPerm('delete_general_journal'))
                 ? `<button class="icon-btn danger gj-del" data-id="${e.gjId}" title="Hapus draft koreksi">${IC.trash}</button>` : ''}`
            : `<button class="icon-btn gj-post" data-id="${e.gjId}" title="Posting ke Buku Besar" style="color:#0E8A60" ${(hasPerm('manage_journal')||hasPerm('create_general_journal'))?'':'disabled'}>${IC.approve||'✓'}</button>
               <button class="icon-btn gj-edit" data-id="${e.gjId}" title="Ubah draft" ${(hasPerm('manage_journal')||hasPerm('edit_general_journal'))?'':'disabled'}>${IC.edit}</button>
               <button class="icon-btn danger gj-del" data-id="${e.gjId}" title="Hapus draft" ${(hasPerm('manage_journal')||hasPerm('delete_general_journal'))?'':'disabled'}>${IC.trash}</button>`) : ''}
          ${!e.draft && e.no && !e.korGrup && (hasPerm('manage_journal')||hasPerm('create_general_journal'))
            ? `<button class="icon-btn gj-koreksi" data-no="${esc(e.no)}" data-i="${ei}"
                 title="Jurnal sudah diposting dan tidak dapat dihapus — terbitkan Jurnal Koreksi (jurnal balik + pembetulan)"
                 style="color:#5B21B6">${IC.reset}</button>`
            : ''}
        </div>
      </td>`:''}
    </tr>`;}).join('')).join('') : `<tr><td colspan="9" style="text-align:center;padding:34px;color:var(--muted)">Tidak ada jurnal pada rentang ini.</td></tr>`;
  const totD = rows.reduce((s,e)=>s+e.lines.reduce((x,l)=>x+l.debit,0),0);
  const totC = rows.reduce((s,e)=>s+e.lines.reduce((x,l)=>x+l.credit,0),0);
  $('#gjFoot').innerHTML = rows.length ? `
    <tr class="bud-total">
      <td colspan="6" style="text-align:right; font-weight:800">TOTAL</td>
      <td style="text-align:right; font-weight:800; color:#0E8A60">${fmtRp(totD).replace('Rp ','')}</td>
      <td style="text-align:right; font-weight:800; color:#C23333">${fmtRp(totC).replace('Rp ','')}</td>
      <td></td>
    </tr>` : '';
  $('#gjInfo').textContent = `${rows.length} jurnal · ${rows.reduce((s,e)=>s+e.lines.length,0)} baris · Debit ${fmtRp(totD)} = Kredit ${fmtRp(totC)}`;
  wireCoaLinks(document);
  const rowsAll = generalJournalRows();
  $$('.gj-post').forEach(b=>b.addEventListener('click', async ev=>{
    const g = (S.data.general_journals||[]).find(x=>x.id===+b.dataset.id);
    if(!g) return;
    const totD = (g.lines||[]).reduce((t,l)=>t+(+l.debit||0),0);
    const totK = (g.lines||[]).reduce((t,l)=>t+(+l.credit||0),0);
    if(Math.abs(totD-totK) > 0.5)
      return Swal.fire(`Jurnal ${g.no} belum seimbang — debit ${fmtRp(totD)} vs kredit ${fmtRp(totK)}. `
        + `Seimbangkan dahulu sebelum diposting.`);
    if(!guardJournalDate(g.date, 'jurnal umum')) return;
    ev.target.disabled = true;
    const prev = {status:g.status, posted_date:g.posted_date, posted_by:g.posted_by};
    g.status = 'Posted'; g.posted_date = isoToday();
    g.posted_by = (typeof CURRENT_USER!=='undefined' ? CURRENT_USER : null);
    try{ await apiGjSave(g); toast(`Jurnal ${g.no} diposting ke Buku Besar`); drawGeneralJournal(); }
    catch(err){ Object.assign(g, prev); ev.target.disabled=false; Swal.fire(err.message); }
  }));
  $$('.gj-kor-lanjut').forEach(b=>b.addEventListener('click', ()=>{
    const g = (S.data.general_journals||[]).find(x=>x.correction_group===b.dataset.grup);
    if(!g) return;
    if(g.status==='Diajukan') openKoreksiApprove(b.dataset.grup);
    else openKoreksiSubmit(b.dataset.grup);
  }));
  $$('.gj-koreksi').forEach(b=>b.addEventListener('click', ()=>{
    const e = rowsAll[+b.dataset.i];
    if(!e) return;
    mulaiKoreksi({ no:e.no, date:e.date, desc:e.desc,
      modul: e.manual ? 'Jurnal Umum' : `Jurnal Umum · ${e.src}`, lines:e.lines });
  }));
  $$('.gj-edit').forEach(b=>b.addEventListener('click', ()=>openGeneralJournalForm((S.data.general_journals||[]).find(g=>g.id===+b.dataset.id))));
  $$('.gj-del').forEach(b=>b.addEventListener('click', async ()=>{
    const g = (S.data.general_journals||[]).find(x=>x.id===+b.dataset.id);
    if(!confirm(`Hapus jurnal ${g.no} — ${g.desc||''}?`)) return;
    try{ await apiGjDel(g.id); S.data.general_journals = S.data.general_journals.filter(x=>x.id!==g.id);
      toast('Jurnal dihapus'); drawGeneralJournal(); }catch(err){ Swal.fire(err.message); }
  }));
  $$('.gj-view').forEach(b=>b.addEventListener('click', ()=>{
    const e = rowsAll[+b.dataset.i];
    const g = e.manual ? (S.data.general_journals||[]).find(x=>x.id===e.gjId) : null;
    openExpenseJournalDetail({ no:e.no, modul:`Jurnal Umum · ${e.src}`, date:e.date, amount:gjEntryTotal(e),
      posting: e.draft ? 'Draft' : 'Posted',
      approvalStatus: e.draft ? 'Pending' : 'Approved',
      keterangan:e.desc, lines:e.lines,
      debit:e.lines.find(l=>l.debit)||{code:''}, credit:e.lines.find(l=>l.credit)||{code:''},
      chain: e.manual
        ? [{step:1, name:(g && g.posted_by) || 'Input manual', status: e.draft?'pending':'approved',
            at:(g && g.posted_date) || null}]
        : [{step:1, name:'Otomatis dari modul sumber', status:'approved'}] });
  }));
}

function nextGjNo(){
  const nums = (S.data.general_journals||[]).map(g=>{ const m=(g.no||'').match(/^JU-(\d+)$/); return m?+m[1]:0; });
  return `JU-${String(Math.max(0,...nums)+1).padStart(5,'0')}`;
}

function openGeneralJournalForm(item){
  const isNew = !item;
  if (isNew && !hasPerm('manage_journal') && !hasPerm('create_general_journal')) {
    Swal.fire('Anda tidak memiliki izin untuk menambah jurnal umum.');
    return;
  }
  if (!isNew && !hasPerm('manage_journal') && !hasPerm('edit_general_journal')) {
    Swal.fire('Anda tidak memiliki izin untuk mengubah jurnal umum.');
    return;
  }
  const v = item || {no:nextGjNo(), type:'JU', date:isoToday(), ref:'', desc:'', lines:[]};
  let lines = JSON.parse(JSON.stringify(v.lines||[]));
  while(lines.length<2) lines.push({account:'', debit:0, credit:0, memo:''});
  const accs = (S.data.accounts||[]).filter(a=>a.classification==='Detail');
  const box = modal(`
    <div class="modal lg" role="dialog" aria-modal="true" aria-label="${isNew?'Tambah':'Ubah'} jurnal umum">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">JU</div>
        <div><h2>${isNew?'Tambah Jurnal Umum':'Ubah Jurnal Umum'}</h2>
        <div class="mh-sub">Transaksi non-kas: penyusutan, penghapusan piutang, accrued expenses, reklasifikasi akun</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="form-grid" style="grid-template-columns:150px 210px 160px 1fr">
          ${fInput('no','No. Jurnal *', v.no)}
          <div class="f-item"><label for="f_type">Tipe *</label>
            <select id="f_type" name="type">${GJ_TYPES.map(([t,l])=>`<option value="${t}" ${v.type===t?'selected':''}>${l}</option>`).join('')}</select></div>
          <div class="f-item"><label for="f_date">Tanggal *</label>
            <input id="f_date" name="date" type="date" value="${esc(obClamp(v.date))}" ${obMin()}>
            ${obHint()}</div>
          ${fInput('ref','Referensi', v.ref||'')}
          ${fInput('desc','Keterangan *', v.desc||'', 'text', true)}
        </div>
        <div class="detail-sect">Baris Jurnal (debit harus seimbang dengan kredit)</div>
        <div class="table-wrap"><table class="data mini-table">
          <thead><tr><th>Kode Akun</th><th>Nama Akun</th><th style="width:140px; text-align:right">Debit</th><th style="width:140px; text-align:right">Kredit</th><th style="width:36px"></th></tr></thead>
          <tbody id="gjLineBody"></tbody>
          <tfoot><tr class="bud-total"><td colspan="2" style="text-align:right; font-weight:800">Total</td>
            <td style="text-align:right; font-weight:800" id="gjTotD">Rp 0</td>
            <td style="text-align:right; font-weight:800" id="gjTotC">Rp 0</td><td></td></tr></tfoot>
        </table></div>
        <button class="btn btn-ghost btn-sm" id="gjAddLine" style="margin-top:8px">${IC.plus} Tambah Baris</button>
        <span id="gjBalance" style="margin-left:12px; font-size:12.5px; font-weight:700"></span>
        <datalist id="gjAccList">${accs.map(a=>`<option value="${esc(a.code)} - ${esc(a.name)}"></option>`).join('')}</datalist>
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" id="gjCancel">Batal</button>
        <button class="btn btn-blue" id="gjSave">${isNew?'Simpan Jurnal':'Simpan Perubahan'}</button>
      </div>
    </div>`);
  const f = n => box.el.querySelector(`[name="${n}"]`);
  const recalc = ()=>{
    const d = lines.reduce((s,l)=>s+(+l.debit||0),0), c = lines.reduce((s,l)=>s+(+l.credit||0),0);
    box.el.querySelector('#gjTotD').textContent = fmtRp(d);
    box.el.querySelector('#gjTotC').textContent = fmtRp(c);
    const bal = Math.abs(d-c)<0.01 && d>0;
    const el = box.el.querySelector('#gjBalance');
    el.textContent = bal ? '✓ Seimbang' : `Selisih ${fmtRp(Math.abs(d-c))}`;
    el.style.color = bal ? '#0E8A60' : '#C23333';
  };
  const drawLines = ()=>{
    box.el.querySelector('#gjLineBody').innerHTML = lines.map((l,i)=>{
      const acc = coaByCode(l.account);
      return `<tr>
        <td><input name="gjl_a_${i}" value="${esc(l.account?l.account+' - '+((acc||{}).name||''):'')}" list="gjAccList" placeholder="Pilih akun…" style="width:100%"></td>
        <td class="muted" style="font-size:12px">${esc(acc?acc.type:'')}</td>
        <td><input name="gjl_d_${i}" type="number" step="any" value="${+l.debit||''}" style="width:100%; text-align:right"></td>
        <td><input name="gjl_c_${i}" type="number" step="any" value="${+l.credit||''}" style="width:100%; text-align:right"></td>
        <td style="text-align:center"><button class="icon-btn danger gjl-del" data-i="${i}">✕</button></td>
      </tr>`;}).join('');
    lines.forEach((l,i)=>{
      box.el.querySelector(`[name="gjl_a_${i}"]`).addEventListener('change', e=>{
        const code=(e.target.value.trim().match(/^(\d{5})/)||[])[1];
        l.account = code && coaByCode(code) ? code : e.target.value.trim(); drawLines(); recalc();
      });
      box.el.querySelector(`[name="gjl_d_${i}"]`).addEventListener('input', e=>{ l.debit=+e.target.value||0; if(l.debit) l.credit=0; recalc(); });
      box.el.querySelector(`[name="gjl_c_${i}"]`).addEventListener('input', e=>{ l.credit=+e.target.value||0; if(l.credit) l.debit=0; recalc(); });
    });
    box.el.querySelectorAll('.gjl-del').forEach(b=>b.addEventListener('click', ()=>{
      lines.splice(+b.dataset.i,1); while(lines.length<2) lines.push({account:'',debit:0,credit:0}); drawLines(); recalc();
    }));
  };
  drawLines(); recalc();
  box.el.querySelector('#gjAddLine').addEventListener('click', ()=>{ lines.push({account:'',debit:0,credit:0}); drawLines(); });
  box.el.querySelector('#gjCancel').addEventListener('click', box.close);
  box.el.querySelector('#gjSave').addEventListener('click', async e=>{
    const no=f('no').value.trim(), date=f('date').value, desc=f('desc').value.trim();
    if(!no||!date||!desc){ Swal.fire('No. Jurnal, Tanggal, dan Keterangan wajib diisi.'); return; }
    if(!guardJournalDate(date, 'jurnal umum')) return;
    const clean = lines.filter(l=>l.account && ((+l.debit||0)>0 || (+l.credit||0)>0));
    if(clean.length<2){ Swal.fire('Minimal dua baris jurnal (satu debit, satu kredit).'); return; }
    if(clean.some(l=>!coaByCode(l.account))){ Swal.fire('Ada akun yang tidak dikenali — pilih dari saran.'); return; }
    const d = clean.reduce((s,l)=>s+(+l.debit||0),0), c = clean.reduce((s,l)=>s+(+l.credit||0),0);
    if(Math.abs(d-c)>=0.01){ Swal.fire(`Jurnal belum seimbang: Debit ${fmtRp(d)} ≠ Kredit ${fmtRp(c)}.`); return; }
    const rec = { no, type:f('type').value, date, ref:f('ref').value.trim()||null, desc,
      /* Jurnal baru dimulai sebagai Draft — baru masuk Buku Besar setelah diposting.
         Saat mengubah jurnal lama, statusnya dipertahankan apa adanya. */
      status: isNew ? 'Draft' : (item.status || 'Draft'),
      posted_date: isNew ? null : (item.posted_date || null),
      posted_by: isNew ? null : (item.posted_by || null),
      lines: clean.map((l,i)=>({account:l.account, debit:+l.debit||0, credit:+l.credit||0, memo:l.memo||null, line:i+1})) };
    e.target.disabled = true;
    try{
      if(isNew){
        const r = await apiGjAdd(rec);
        rec.id = r.id || (Math.max(0, ...(S.data.general_journals||[]).map(x=>x.id||0)) + 1);
        (S.data.general_journals ||= []).push(rec);
      } else { rec.id=item.id; await apiGjSave(rec); Object.assign(item, rec); }
      toast(isNew?'Jurnal umum tersimpan sebagai Draft — klik Posting agar masuk Buku Besar':'Perubahan tersimpan');
      box.close(); drawGeneralJournal();
    }catch(err){ e.target.disabled=false; Swal.fire(err.message); }
  });
}

/* ---------- Export Jurnal Umum ---------- */
function gjFilterText(){
  const st = S.gj;
  const tl = st.type==='AUTO'?'Otomatis (dari modul)':(GJ_TYPES.find(([v])=>v===st.type)||[])[1];
  return [st.type&&`Tipe: ${tl}`, st.from&&`Dari: ${fmtD(st.from)}`, st.to&&`s.d.: ${fmtD(st.to)}`].filter(Boolean).join('  ·  ');
}
function exportGeneralJournalExcel(){
  if(!libsReady('xlsx')) return;
  const rows = generalJournalRows();
  const data = [];
  rows.forEach(e=>e.lines.forEach((l,li)=>data.push({
    'No. Jurnal':li===0?e.no:'', 'Tipe':li===0?e.tipe:'', 'Sumber':li===0?e.src:'',
    'Tanggal':li===0?e.date:'', 'Keterangan':li===0?(e.desc||'-'):'',
    'Kode Akun':l.account, 'Nama Akun':(coaByCode(l.account)||{}).name||'-',
    'Debit':Math.round((l.debit||0)*100)/100, 'Kredit':Math.round((l.credit||0)*100)/100 })));
  const totD = rows.reduce((s,e)=>s+e.lines.reduce((x,l)=>x+l.debit,0),0);
  const totC = rows.reduce((s,e)=>s+e.lines.reduce((x,l)=>x+l.credit,0),0);
  data.push({'No. Jurnal':'TOTAL','Debit':Math.round(totD*100)/100,'Kredit':Math.round(totC*100)/100});
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), 'Jurnal Umum');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Info':'Filter Aktif','Nilai':gjFilterText()||'Tidak ada'},
    {'Info':'Jumlah Jurnal','Nilai':rows.length},
    {'Info':'Jumlah Baris','Nilai':rows.reduce((s,e)=>s+e.lines.length,0)},
    {'Info':'Total Debit','Nilai':Math.round(totD*100)/100},
    {'Info':'Total Kredit','Nilai':Math.round(totC*100)/100},
    {'Info':'Tanggal Export','Nilai':TODAY.toLocaleDateString('id-ID')}
  ]), 'Info Export');
  XLSX.writeFile(wb, `ecclivion-jurnal-umum-${today8()}.xlsx`);
  toast(`Excel jurnal umum (${rows.length} jurnal) berhasil diunduh`);
}
function exportGeneralJournalPdf(){
  if(!libsReady('pdf')) return;
  const rows = generalJournalRows(), filt = gjFilterText();
  const totD = rows.reduce((s,e)=>s+e.lines.reduce((x,l)=>x+l.debit,0),0);
  const totC = rows.reduce((s,e)=>s+e.lines.reduce((x,l)=>x+l.credit,0),0);
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Jurnal Umum (ISAK 35)',
    `${rows.length} jurnal · Debit ${fmtRp(totD)} = Kredit ${fmtRp(totC)} · ${TODAY.toLocaleDateString('id-ID')}`);
  if(filt){ doc.setFont('helvetica','italic'); doc.setFontSize(8.5); doc.setTextColor(122,82,0);
    doc.text(`Filter aktif — ${filt}`, 28, y); y += 14; }
  const body = [];
  rows.forEach(e=>e.lines.forEach((l,li)=>body.push([
    li===0?e.no:'', li===0?e.tipe:'', li===0?fmtD(e.date):'', li===0?(e.desc||'—'):'',
    l.account, (coaByCode(l.account)||{}).name||'—',
    l.debit?fmtRp(l.debit):'', l.credit?fmtRp(l.credit):'' ])));
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['No. Jurnal','Tipe','Tanggal','Keterangan','Kode Akun','Nama Akun','Debit','Kredit']],
    body,
    columnStyles:{0:{cellWidth:92, fontStyle:'bold'}, 1:{cellWidth:30, halign:'center'}, 2:{cellWidth:54},
      3:{cellWidth:150}, 4:{cellWidth:52}, 6:{halign:'right', cellWidth:76}, 7:{halign:'right', cellWidth:76}},
    foot: [['','','','','','TOTAL', fmtRp(totD), fmtRp(totC)]],
    footStyles:{fillColor:[222,232,244], textColor:NAVY, fontStyle:'bold', fontSize:8, halign:'right'}
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-jurnal-umum-${today8()}.pdf`);
  toast(`PDF jurnal umum (${rows.length} jurnal) berhasil diunduh`);
}

/* ============================================================
   AKUNTANSI (ISAK 35) — BUKU BESAR (General Ledger)
   ============================================================ */
/* Sumber tunggal: seluruh jurnal (generalJournalEntries) + saldo awal dari
   Neraca Pembuka yang sudah Terposting. Saldo berjalan mengikuti saldo
   normal akun (Debit: aset/biaya · Kredit: kewajiban/pendapatan/aset neto). */
function glNormalDebit(a){ return (a.normal_balance||'Debit')==='Debit'; }

/* Semua baris jurnal untuk satu akun */
function glMovements(code){
  const rows = [];
  generalJournalEntries().forEach(e=>e.lines.forEach(l=>{
    if(l.account===code && ((+l.debit||0)>0 || (+l.credit||0)>0))
      rows.push({date:e.date, ref:e.no, desc:e.desc||e.src, debit:+l.debit||0, credit:+l.credit||0, src:e.src});
  }));
  return rows.sort((a,b)=>(a.date||'').localeCompare(b.date||'') || a.ref.localeCompare(b.ref));
}
/* Nilai neraca pembuka (Posted) untuk satu akun, berorientasi saldo normal */
function glOpeningOB(code){
  const ob = S.data.opening_balance;
  if(!ob || ob.status!=='Posted') return 0;
  const a = coaByCode(code); if(!a) return 0;
  let d=0, c=0;
  (ob.lines||[]).forEach(l=>{ if(l.account===code){ d+=obLineDebit(l); c+=obLineCredit(l); } });
  return glNormalDebit(a) ? d-c : c-d;
}
function glPeriod(){
  const st = S.gl;
  if(st.mode==='Tahun' && st.year){
    return fiscalRange(st.year);
  }
  if(st.mode==='Bulan' && st.month && st.myear){
    const m = String(st.month).padStart(2,'0');
    const last = new Date(+st.myear, +st.month, 0).getDate();
    return {from:`${st.myear}-${m}-01`, to:`${st.myear}-${m}-${String(last).padStart(2,'0')}`};
  }
  if(st.mode==='Rentang') return {from:st.from||'', to:st.to||''};
  return {from:'', to:''};
}
/* Buku besar terhitung: saldo awal + baris periode dengan saldo berjalan */
function glLedger(code){
  const a = coaByCode(code); if(!a) return null;
  const {from, to} = glPeriod();
  const all = glMovements(code);
  const sgn = glNormalDebit(a) ? 1 : -1;
  const pre = all.filter(m=>from && (m.date||'')<from);
  const opening = glOpeningOB(code) + pre.reduce((s,m)=>s + sgn*(m.debit-m.credit), 0);
  const period = all.filter(m=>(!from || (m.date||'')>=from) && (!to || (m.date||'')<=to));
  let run = opening;
  const rows = period.map(m=>{ run += sgn*(m.debit-m.credit); return {...m, saldo:run}; });
  return { acct:a, from, to, opening, rows,
    totD: period.reduce((s,m)=>s+m.debit,0), totC: period.reduce((s,m)=>s+m.credit,0), closing: run };
}

function renderGeneralLedger(){
  const years = budgetYears();
  const calYears = [...new Set(generalJournalEntries().map(e=>(e.date||'').slice(0,4)).filter(Boolean))].sort().reverse();
  S.gl = S.gl || {acct:'', mode:'Tahun', year:defaultBudgetYear(), month:'', myear:calYears[0]||''+TODAY.getFullYear(), from:'', to:''};
  const st = S.gl;
  const accs = (S.data.accounts||[]).filter(a=>a.classification==='Detail');
  $('#content').innerHTML = `
    <div class="card" style="padding:20px 22px">
      <h3 style="margin:0 0 14px; font-size:14px; color:var(--navy)">Buku Besar (General Ledger)</h3>
      <div class="gl-filter">
        <div style="display:flex; gap:20px; flex-wrap:wrap; align-items:flex-end">
          <div class="f-item" style="min-width:300px"><label for="glAcct">Pilih Akun</label>
            <input id="glAcct" list="glAccList" value="${esc(st.acct?st.acct+' - '+((coaByCode(st.acct)||{}).name||''):'')}" placeholder="-- Cari & Pilih Akun --" autocomplete="off">
            <datalist id="glAccList">${accs.map(a=>`<option value="${esc(a.code)} - ${esc(a.name)}"></option>`).join('')}</datalist>
          </div>
          <div class="f-item"><label>Mode Filter Periode</label>
            <div class="gl-modes">
              ${['Rentang Tanggal','Bulan','Tahun'].map(m=>{const key=m==='Rentang Tanggal'?'Rentang':m;
                return `<button class="gl-mode ${st.mode===key?'on':''}" data-mode="${key}">${m}</button>`;}).join('')}
            </div>
          </div>
        </div>
        <div style="display:flex; gap:10px; margin:12px 0 14px; flex-wrap:wrap">
          <button class="btn btn-blue btn-sm" id="glApply">⟳ Terapkan</button>
          <button class="btn btn-ghost btn-sm" id="glXls" style="border-color:#3CCB7F; color:#0E8A60">${IC.download} Export Excel</button>
          <button class="btn btn-ghost btn-sm" id="glPdf" style="border-color:#EF9C9C; color:#C23333">${IC.download} Cetak / PDF</button>
        </div>
        <div style="border-top:1px solid var(--line); padding-top:12px; display:flex; gap:14px; flex-wrap:wrap">
          ${st.mode==='Tahun' ? `
          <div class="f-item" style="min-width:150px"><label for="glYear">Tahun</label>
            <select id="glYear">${years.map(y=>`<option ${st.year===y?'selected':''}>${y}</option>`).join('')}</select></div>` : ''}
          ${st.mode==='Bulan' ? `
          <div class="f-item" style="min-width:150px"><label for="glMonth">Bulan</label>
            <select id="glMonth">${MONTH_ID.map((m,i)=>`<option value="${i+1}" ${st.month==''+(i+1)?'selected':''}>${m}</option>`).join('')}</select></div>
          <div class="f-item" style="min-width:110px"><label for="glMYear">Tahun</label>
            <select id="glMYear">${calYears.map(y=>`<option ${st.myear===y?'selected':''}>${y}</option>`).join('')}</select></div>` : ''}
          ${st.mode==='Rentang' ? `
          <div class="f-item" style="min-width:160px"><label for="glFrom">Tanggal Mulai</label>
            <input type="date" id="glFrom" value="${esc(st.from)}"></div>
          <div class="f-item" style="min-width:160px"><label for="glTo">Tanggal Akhir</label>
            <input type="date" id="glTo" value="${esc(st.to)}"></div>` : ''}
        </div>
      </div>
      <div class="table-wrap" style="margin-top:14px">
        <table class="data bud-table">
          <thead><tr>
            <th style="white-space:nowrap">Tanggal</th><th>Referensi</th><th>Keterangan</th>
            <th style="width:130px; text-align:right">Debit (Rp)</th>
            <th style="width:130px; text-align:right">Kredit (Rp)</th>
            <th style="width:150px; text-align:right">Saldo (Rp)</th>
          </tr></thead>
          <tbody id="glBody"></tbody>
          <tfoot id="glFoot"></tfoot>
        </table>
      </div>
      <div class="table-foot"><span id="glInfo"></span></div>
    </div>`;
  $$('.gl-mode').forEach(b=>b.addEventListener('click', ()=>{ st.mode=b.dataset.mode; renderGeneralLedger(); }));
  $('#glAcct').addEventListener('change', e=>{
    const code=(e.target.value.trim().match(/^(\d{5})/)||[])[1];
    st.acct = code && coaByCode(code) ? code : '';
  });
  if(st.mode==='Tahun') $('#glYear').addEventListener('change', e=>{ st.year=e.target.value; });
  if(st.mode==='Bulan'){
    $('#glMonth').addEventListener('change', e=>{ st.month=e.target.value; });
    $('#glMYear').addEventListener('change', e=>{ st.myear=e.target.value; });
  }
  if(st.mode==='Rentang'){
    $('#glFrom').addEventListener('change', e=>{ st.from=e.target.value; });
    $('#glTo').addEventListener('change', e=>{ st.to=e.target.value; });
  }
  $('#glApply').addEventListener('click', drawGeneralLedger);
  $('#glXls').addEventListener('click', exportGeneralLedgerExcel);
  $('#glPdf').addEventListener('click', exportGeneralLedgerPdf);
  drawGeneralLedger();
}

function drawGeneralLedger(){
  const st = S.gl;
  if(!st.acct){
    $('#glBody').innerHTML = `<tr><td colspan="6" style="text-align:center;padding:34px;color:var(--muted)">Pilih akun untuk menampilkan buku besar.</td></tr>`;
    $('#glFoot').innerHTML = ''; $('#glInfo').textContent = '';
    return;
  }
  const L = glLedger(st.acct);
  const normal = glNormalDebit(L.acct) ? 'Debit' : 'Kredit';
  $('#glBody').innerHTML = `
    <tr style="background:#F6F9FD">
      <td style="white-space:nowrap; font-style:italic">${L.from?fmtD(L.from):'—'}</td>
      <td style="font-style:italic; font-weight:700">SALDO AWAL</td>
      <td class="muted" style="font-style:italic">Neraca pembuka terposting + mutasi sebelum periode</td>
      <td></td><td></td>
      <td style="text-align:right; font-weight:800">${fmtRp(L.opening)}</td>
    </tr>` + (L.rows.length ? L.rows.map(m=>`
    <tr>
      <td style="white-space:nowrap">${fmtD(m.date)}</td>
      <td style="white-space:nowrap; font-weight:700; font-size:12px">${esc(m.ref)}</td>
      <td class="muted" style="max-width:300px">${esc(m.desc||'—')}<div class="no">${esc(m.src)}</div></td>
      <td style="text-align:right; white-space:nowrap; color:#0E8A60; font-weight:700">${m.debit?fmtRp(m.debit).replace('Rp ',''):''}</td>
      <td style="text-align:right; white-space:nowrap; color:#C23333; font-weight:700">${m.credit?fmtRp(m.credit).replace('Rp ',''):''}</td>
      <td style="text-align:right; white-space:nowrap; font-weight:700; color:var(--blue-600)">${fmtRp(m.saldo).replace('Rp ','')}</td>
    </tr>`).join('') : `<tr><td colspan="6" style="text-align:center;padding:20px;color:var(--muted)">Tidak ada mutasi pada periode ini.</td></tr>`);
  $('#glFoot').innerHTML = `
    <tr class="bud-total">
      <td></td><td></td><td style="text-align:right; font-weight:800">TOTAL MUTASI</td>
      <td style="text-align:right; font-weight:800; color:#0E8A60">${fmtRp(L.totD).replace('Rp ','')}</td>
      <td style="text-align:right; font-weight:800; color:#C23333">${fmtRp(L.totC).replace('Rp ','')}</td>
      <td style="text-align:right; font-weight:800">SALDO AKHIR ${fmtRp(L.closing)}</td>
    </tr>`;
  $('#glInfo').textContent = `${L.acct.code} — ${L.acct.name} · Saldo normal ${normal} · ${L.rows.length} mutasi · Periode ${L.from?fmtD(L.from):'awal'} s.d. ${L.to?fmtD(L.to):'akhir'}`;
}

/* ---------- Export Buku Besar ---------- */
function glPeriodText(){
  const {from, to} = glPeriod();
  const st = S.gl;
  const mode = st.mode==='Rentang'?'Rentang Tanggal':st.mode;
  return `Mode: ${mode} · ${from?fmtD(from):'awal'} s.d. ${to?fmtD(to):'akhir'}`;
}
function exportGeneralLedgerExcel(){
  if(!libsReady('xlsx')) return;
  if(!S.gl.acct){ Swal.fire('Pilih akun terlebih dahulu.'); return; }
  const L = glLedger(S.gl.acct);
  const data = [{'Tanggal':L.from||'-', 'Referensi':'SALDO AWAL', 'Keterangan':'Neraca pembuka terposting + mutasi sebelum periode',
    'Debit':0, 'Kredit':0, 'Saldo':Math.round(L.opening*100)/100}];
  L.rows.forEach(m=>data.push({'Tanggal':m.date, 'Referensi':m.ref, 'Keterangan':m.desc||'-',
    'Debit':Math.round(m.debit*100)/100, 'Kredit':Math.round(m.credit*100)/100, 'Saldo':Math.round(m.saldo*100)/100}));
  data.push({'Referensi':'TOTAL MUTASI','Debit':Math.round(L.totD*100)/100,'Kredit':Math.round(L.totC*100)/100,'Saldo':Math.round(L.closing*100)/100});
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), 'Buku Besar');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Info':'Akun','Nilai':`${L.acct.code} — ${L.acct.name}`},
    {'Info':'Saldo Normal','Nilai':L.acct.normal_balance||'Debit'},
    {'Info':'Periode','Nilai':glPeriodText()},
    {'Info':'Saldo Awal','Nilai':Math.round(L.opening*100)/100},
    {'Info':'Total Debit','Nilai':Math.round(L.totD*100)/100},
    {'Info':'Total Kredit','Nilai':Math.round(L.totC*100)/100},
    {'Info':'Saldo Akhir','Nilai':Math.round(L.closing*100)/100},
    {'Info':'Tanggal Export','Nilai':TODAY.toLocaleDateString('id-ID')}
  ]), 'Info');
  XLSX.writeFile(wb, `ecclivion-buku-besar-${L.acct.code}-${today8()}.xlsx`);
  toast(`Excel buku besar ${L.acct.code} berhasil diunduh`);
}
function exportGeneralLedgerPdf(){
  if(!libsReady('pdf')) return;
  if(!S.gl.acct){ Swal.fire('Pilih akun terlebih dahulu.'); return; }
  const L = glLedger(S.gl.acct);
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  let y = pdfHeader(doc, `Buku Besar — ${L.acct.code} ${L.acct.name}`,
    `${glPeriodText()} · Saldo awal ${fmtRp(L.opening)} · Saldo akhir ${fmtRp(L.closing)} · ${TODAY.toLocaleDateString('id-ID')}`);
  const body = [[L.from?fmtD(L.from):'—','SALDO AWAL','Neraca pembuka terposting + mutasi sebelum periode','','',fmtRp(L.opening)]];
  L.rows.forEach(m=>body.push([fmtD(m.date), m.ref, m.desc||'—',
    m.debit?fmtRp(m.debit):'', m.credit?fmtRp(m.credit):'', fmtRp(m.saldo)]));
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['Tanggal','Referensi','Keterangan','Debit (Rp)','Kredit (Rp)','Saldo (Rp)']],
    body,
    columnStyles:{0:{cellWidth:58}, 1:{cellWidth:110, fontStyle:'bold'},
      3:{halign:'right', cellWidth:84}, 4:{halign:'right', cellWidth:84}, 5:{halign:'right', cellWidth:96}},
    foot: [['','','TOTAL MUTASI', fmtRp(L.totD), fmtRp(L.totC), 'AKHIR '+fmtRp(L.closing)]],
    footStyles:{fillColor:[222,232,244], textColor:NAVY, fontStyle:'bold', fontSize:8, halign:'right'},
    didParseCell: d=>{ if(d.section==='body' && d.row.index===0){ d.cell.styles.fontStyle='italic'; d.cell.styles.fillColor=[246,249,253]; } }
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-buku-besar-${L.acct.code}-${today8()}.pdf`);
  toast(`PDF buku besar ${L.acct.code} berhasil diunduh`);
}

/* ============================================================
   AKUNTANSI (ISAK 35) — NERACA PERCOBAAN (Trial Balance)
   ============================================================ */
/* Prosedur: saldo awal = Neraca Pembuka Terposting + mutasi jurnal SEBELUM
   periode; mutasi periode = jumlah debit & kredit jurnal DALAM periode;
   saldo akhir = saldo awal ± mutasi, ditempatkan di kolom debit/kredit
   sesuai posisi netonya. Sumber tunggal: jurnal terpadu (sama dg Buku Besar). */
/* KOREKSI ISAK 35 / PSAK: Akumulasi Penyusutan (223xx) adalah KONTRA-ASET.
   Ia harus MENGURANGI Aset Tetap, bukan disajikan sebagai Liabilitas.
   Saldo normalnya tetap Kredit (itu ciri kontra-aset), tetapi penyajiannya di
   Laporan Posisi Keuangan dan Neraca Percobaan berada di kelompok Aset. */
const isKontraAset = code => /^223/.test(String(code||''));
const TB_KATEGORI = {'Aset':'Aset','Liabilitas':'Kewajiban','Aset Netto':'Aset Neto / Dana','Aset Neto':'Aset Neto / Dana','Pendapatan':'Pendapatan','Biaya':'Beban','Beban':'Beban'};
const tbKategori = a => isKontraAset(a.code) ? 'Aset' : (TB_KATEGORI[a.type] || a.type || '—');
const tbChipStyle = k => k==='Aset' ? 'background:#E3ECFB;color:#1257A6'
  : k==='Kewajiban' ? 'background:#FBE9E9;color:#C23333'
  : k==='Aset Neto / Dana' ? 'background:#EDE9FE;color:#6D28D9'
  : k==='Pendapatan' ? 'background:#E7F6EE;color:#0E8A60'
  : 'background:#FFF3DD;color:#B07800';

let TB_OVERRIDE = null;      // dipakai Sentral Laporan
function tbPeriod(){
  if(TB_OVERRIDE) return TB_OVERRIDE;
  const st = S.tb;
  if(st.mode==='Tahun' && st.year){
    return fiscalRange(st.year);
  }
  if(st.mode==='Bulan' && st.month && st.myear){
    const m = String(st.month).padStart(2,'0');
    const last = new Date(+st.myear, +st.month, 0).getDate();
    return {from:`${st.myear}-${m}-01`, to:`${st.myear}-${m}-${String(last).padStart(2,'0')}`};
  }
  if(st.mode==='Rentang') return {from:st.from||'', to:st.to||''};
  return {from:'', to:''};
}

/* Hitung neraca percobaan: per akun {sa (neto, debit+), mutD, mutK, akhir} */
function trialBalanceRows(){
  const {from, to} = tbPeriod();
  // agregasi satu-lintasan atas seluruh jurnal
  const agg = {};   // code -> {preD,preK,perD,perK}
  generalJournalEntries().forEach(e=>e.lines.forEach(l=>{
    const d=+l.debit||0, c=+l.credit||0;
    if(!d && !c) return;
    const a = agg[l.account] ||= {preD:0,preK:0,perD:0,perK:0};
    const inPre = from && (e.date||'') < from;
    const inPer = (!from || (e.date||'')>=from) && (!to || (e.date||'')<=to);
    if(inPre){ a.preD+=d; a.preK+=c; }
    else if(inPer){ a.perD+=d; a.perK+=c; }
  }));
  /* PERLAKUAN NERACA PEMBUKA (sesuai praktik akuntansi Indonesia):
     Neraca Pembuka menetapkan POSISI AWAL, bukan transaksi periode berjalan.
     Karena itu ia masuk kolom SALDO AWAL, bukan kolom Mutasi — sama dengan
     perlakuan pada Buku Besar. Kolom Mutasi hanya berisi transaksi periode.
     Pengecualian: bila tanggal OB jatuh SETELAH awal periode (kasus tak lazim),
     barulah ia diperlakukan sebagai mutasi periode. */
  const obm = {}, obMut = {};   // code -> neto debit
  const ob = S.data.opening_balance;
  const obDate = obDateSet();
  const obDidalam = ob && ob.status==='Posted'
    && from && obDate > from && (!to || obDate <= to);
  if(ob && ob.status==='Posted')
    (ob.lines||[]).forEach(l=>{
      const d = obLineDebit(l), k = obLineCredit(l);
      if(obDidalam){ const m = obMut[l.account] ||= {D:0,K:0}; m.D+=d; m.K+=k; }
      else if(!from || obDate <= from) obm[l.account] = (obm[l.account]||0) + d - k;
    });
  const rows = [];
  (S.data.accounts||[]).filter(a=>a.classification==='Detail')
    .sort((a,b)=>a.code.localeCompare(b.code))
    .forEach(a=>{
      const g0 = agg[a.code] || {preD:0,preK:0,perD:0,perK:0};
      const om = obMut[a.code] || {D:0,K:0};
      const g = {preD:g0.preD, preK:g0.preK, perD:g0.perD+om.D, perK:g0.perK+om.K};
      const sa = (obm[a.code]||0) + g.preD - g.preK;      // neto saldo awal (debit +)
      const akhir = sa + g.perD - g.perK;                  // neto saldo akhir
      if(Math.abs(sa)<0.005 && g.perD<0.005 && g.perK<0.005 && Math.abs(akhir)<0.005) return;
      rows.push({ code:a.code, name:a.name, kategori:tbKategori(a),
        saD: sa>0?sa:0, saK: sa<0?-sa:0, mutD:g.perD, mutK:g.perK,
        akD: akhir>0?akhir:0, akK: akhir<0?-akhir:0 });
    });
  return rows;
}
function tbTotals(rows){
  const t = {saD:0,saK:0,mutD:0,mutK:0,akD:0,akK:0};
  rows.forEach(r=>{ for(const k in t) t[k]+=r[k]; });
  t.balanced = Math.abs(t.saD-t.saK)<0.01 && Math.abs(t.mutD-t.mutK)<0.01 && Math.abs(t.akD-t.akK)<0.01;
  return t;
}
const tbN = v => v>0.005 ? fmtRp(Math.round(v*100)/100).replace('Rp ','') : '';

function renderTrialBalance(){
  const years = budgetYears();
  const calYears = [...new Set(generalJournalEntries().map(e=>(e.date||'').slice(0,4)).filter(Boolean))].sort().reverse();
  S.tb = S.tb || {mode:'Rentang', year:defaultBudgetYear(), month:'1', myear:calYears[calYears.length-1]||''+TODAY.getFullYear(), from:'2026-01-01', to:'2026-01-31'};
  const st = S.tb;
  const rows = trialBalanceRows();
  const t = tbTotals(rows);
  $('#content').innerHTML = `
    <div class="card" style="padding:20px 22px">
      <h3 style="margin:0 0 14px; font-size:14px; color:var(--navy); display:flex; align-items:center; gap:10px">
        Neraca Percobaan (Trial Balance)
        <span class="chip" style="${t.balanced?'background:#E7F6EE;color:#0E8A60':'background:#FBE9E9;color:#C23333'}">${t.balanced?'✓ SEIMBANG':'✗ TIDAK SEIMBANG'}</span>
      </h3>
      <div class="gl-filter">
        <div style="display:flex; gap:20px; flex-wrap:wrap; align-items:flex-end">
          <div class="f-item"><label>Mode Filter Periode</label>
            <div class="gl-modes">
              ${['Rentang Tanggal','Bulan','Tahun'].map(m=>{const key=m==='Rentang Tanggal'?'Rentang':m;
                return `<button class="gl-mode tb-mode ${st.mode===key?'on':''}" data-mode="${key}">${m}</button>`;}).join('')}
            </div>
          </div>
          ${st.mode==='Rentang' ? `
          <div class="f-item" style="min-width:160px"><label for="tbFrom">Dari Tanggal</label>
            <input type="date" id="tbFrom" value="${esc(st.from)}"></div>
          <div class="f-item" style="min-width:160px"><label for="tbTo">Sampai Tanggal</label>
            <input type="date" id="tbTo" value="${esc(st.to)}"></div>` : ''}
          ${st.mode==='Bulan' ? `
          <div class="f-item" style="min-width:150px"><label for="tbMonth">Bulan</label>
            <select id="tbMonth">${MONTH_ID.map((m,i)=>`<option value="${i+1}" ${st.month==''+(i+1)?'selected':''}>${m}</option>`).join('')}</select></div>
          <div class="f-item" style="min-width:110px"><label for="tbMYear">Tahun</label>
            <select id="tbMYear">${calYears.map(y=>`<option ${st.myear===y?'selected':''}>${y}</option>`).join('')}</select></div>` : ''}
          ${st.mode==='Tahun' ? `
          <div class="f-item" style="min-width:150px"><label for="tbYear">Tahun</label>
            <select id="tbYear">${years.map(y=>`<option ${st.year===y?'selected':''}>${y}</option>`).join('')}</select></div>` : ''}
        </div>
        <div style="display:flex; gap:10px; margin:12px 0 2px; flex-wrap:wrap">
          <button class="btn btn-blue btn-sm" id="tbApply">⟳ Terapkan</button>
          <button class="btn btn-ghost btn-sm" id="tbXls" style="border-color:#3CCB7F; color:#0E8A60">${IC.download} Export Excel</button>
          <button class="btn btn-ghost btn-sm" id="tbPdf" style="border-color:#EF9C9C; color:#C23333">${IC.download} Cetak / PDF</button>
        </div>
      </div>
      <div class="table-wrap" style="margin-top:14px">
        <table class="data bud-table tb-table">
          <thead>
            <tr>
              <th rowspan="2" style="width:70px">Kode</th><th rowspan="2">Nama Akun</th>
              <th rowspan="2" style="width:130px">Kategori</th>
              <th colspan="2" style="text-align:center; border-bottom:1px solid var(--line)">Saldo Awal</th>
              <th colspan="2" style="text-align:center; border-bottom:1px solid var(--line)">Mutasi Periode</th>
              <th colspan="2" style="text-align:center; border-bottom:1px solid var(--line)">Saldo Akhir</th>
            </tr>
            <tr>
              <th style="text-align:right; width:110px">Debit</th><th style="text-align:right; width:110px">Kredit</th>
              <th style="text-align:right; width:110px">Debit</th><th style="text-align:right; width:110px">Kredit</th>
              <th style="text-align:right; width:110px">Debit</th><th style="text-align:right; width:110px">Kredit</th>
            </tr>
          </thead>
          <tbody id="tbBody"></tbody>
          <tfoot id="tbFoot"></tfoot>
        </table>
      </div>
      <div class="table-foot"><span id="tbInfo"></span></div>
    </div>`;
  $$('.tb-mode').forEach(b=>b.addEventListener('click', ()=>{ st.mode=b.dataset.mode; renderTrialBalance(); }));
  if(st.mode==='Rentang'){
    $('#tbFrom').addEventListener('change', e=>{ st.from=e.target.value; });
    $('#tbTo').addEventListener('change', e=>{ st.to=e.target.value; });
  }
  if(st.mode==='Bulan'){
    $('#tbMonth').addEventListener('change', e=>{ st.month=e.target.value; });
    $('#tbMYear').addEventListener('change', e=>{ st.myear=e.target.value; });
  }
  if(st.mode==='Tahun') $('#tbYear').addEventListener('change', e=>{ st.year=e.target.value; });
  $('#tbApply').addEventListener('click', renderTrialBalance);
  $('#tbXls').addEventListener('click', exportTrialBalanceExcel);
  $('#tbPdf').addEventListener('click', exportTrialBalancePdf);
  drawTrialBalance(rows, t);
}

function drawTrialBalance(rows, t){
  const {from, to} = tbPeriod();
  $('#tbBody').innerHTML = rows.length ? rows.map(r=>`
    <tr>
      <td style="font-weight:700; font-size:12px">${coaLink(r.code)}</td>
      <td class="muted" style="font-size:12.5px">${esc(r.name)}</td>
      <td><span class="chip" style="font-size:10.5px; ${tbChipStyle(r.kategori)}">${esc(r.kategori)}</span></td>
      <td style="text-align:right; white-space:nowrap">${tbN(r.saD)}</td>
      <td style="text-align:right; white-space:nowrap">${tbN(r.saK)}</td>
      <td style="text-align:right; white-space:nowrap; color:#0E8A60">${tbN(r.mutD)}</td>
      <td style="text-align:right; white-space:nowrap; color:#C23333">${tbN(r.mutK)}</td>
      <td style="text-align:right; white-space:nowrap; font-weight:700; color:var(--blue-600)">${tbN(r.akD)}</td>
      <td style="text-align:right; white-space:nowrap; font-weight:700; color:#6D28D9">${tbN(r.akK)}</td>
    </tr>`).join('') : `<tr><td colspan="9" style="text-align:center;padding:34px;color:var(--muted)">Tidak ada saldo maupun mutasi pada periode ini.</td></tr>`;
  $('#tbFoot').innerHTML = rows.length ? `
    <tr class="bud-total">
      <td></td><td style="font-weight:800">TOTAL</td><td></td>
      <td style="text-align:right; font-weight:800">${tbN(t.saD)}</td>
      <td style="text-align:right; font-weight:800">${tbN(t.saK)}</td>
      <td style="text-align:right; font-weight:800; color:#0E8A60">${tbN(t.mutD)}</td>
      <td style="text-align:right; font-weight:800; color:#C23333">${tbN(t.mutK)}</td>
      <td style="text-align:right; font-weight:800; color:var(--blue-600)">${tbN(t.akD)}</td>
      <td style="text-align:right; font-weight:800; color:#6D28D9">${tbN(t.akK)}</td>
    </tr>` : '';
  $('#tbInfo').textContent = `${rows.length} akun · Periode ${from?fmtD(from):'awal'} s.d. ${to?fmtD(to):'akhir'} · Saldo awal ${fmtRp(t.saD)} = ${fmtRp(t.saK)} · Mutasi ${fmtRp(t.mutD)} = ${fmtRp(t.mutK)} · Saldo akhir ${fmtRp(t.akD)} = ${fmtRp(t.akK)}`;
  wireCoaLinks(document);
}

/* ---------- Export Neraca Percobaan ---------- */
function tbPeriodText(){
  const {from, to} = tbPeriod();
  const st = S.tb;
  const mode = st.mode==='Rentang'?'Rentang Tanggal':st.mode;
  return `Mode: ${mode} · ${from?fmtD(from):'awal'} s.d. ${to?fmtD(to):'akhir'}`;
}
function exportTrialBalanceExcel(){
  if(!libsReady('xlsx')) return;
  const rows = trialBalanceRows(), t = tbTotals(rows);
  const R = v => Math.round(v*100)/100;
  const data = rows.map(r=>({
    'Kode':r.code, 'Nama Akun':r.name, 'Kategori':r.kategori,
    'Saldo Awal Debit':R(r.saD), 'Saldo Awal Kredit':R(r.saK),
    'Mutasi Debit':R(r.mutD), 'Mutasi Kredit':R(r.mutK),
    'Saldo Akhir Debit':R(r.akD), 'Saldo Akhir Kredit':R(r.akK) }));
  data.push({'Nama Akun':'TOTAL','Saldo Awal Debit':R(t.saD),'Saldo Awal Kredit':R(t.saK),
    'Mutasi Debit':R(t.mutD),'Mutasi Kredit':R(t.mutK),'Saldo Akhir Debit':R(t.akD),'Saldo Akhir Kredit':R(t.akK)});
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), 'Neraca Percobaan');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Info':'Laporan','Nilai':'Neraca Percobaan (Trial Balance)'},
    {'Info':'Periode','Nilai':tbPeriodText()},
    {'Info':'Jumlah Akun','Nilai':rows.length},
    {'Info':'Saldo Awal (D=K)','Nilai':R(t.saD)},
    {'Info':'Mutasi Periode (D=K)','Nilai':R(t.mutD)},
    {'Info':'Saldo Akhir (D=K)','Nilai':R(t.akD)},
    {'Info':'Keseimbangan','Nilai':t.balanced?'SEIMBANG':'TIDAK SEIMBANG'},
    {'Info':'Tanggal Export','Nilai':TODAY.toLocaleDateString('id-ID')}
  ]), 'Info');
  XLSX.writeFile(wb, `ecclivion-neraca-percobaan-${today8()}.xlsx`);
  toast(`Excel neraca percobaan (${rows.length} akun) berhasil diunduh`);
}
function exportTrialBalancePdf(){
  if(!libsReady('pdf')) return;
  const rows = trialBalanceRows(), t = tbTotals(rows);
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Neraca Percobaan (Trial Balance)',
    `${tbPeriodText()} · ${rows.length} akun · ${t.balanced?'SEIMBANG':'TIDAK SEIMBANG'} · ${TODAY.toLocaleDateString('id-ID')}`);
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [
      [{content:'Kode',rowSpan:2},{content:'Nama Akun',rowSpan:2},{content:'Kategori',rowSpan:2},
       {content:'Saldo Awal',colSpan:2,styles:{halign:'center'}},
       {content:'Mutasi Periode',colSpan:2,styles:{halign:'center'}},
       {content:'Saldo Akhir',colSpan:2,styles:{halign:'center'}}],
      [{content:'Debit',styles:{halign:'right'}},{content:'Kredit',styles:{halign:'right'}},
       {content:'Debit',styles:{halign:'right'}},{content:'Kredit',styles:{halign:'right'}},
       {content:'Debit',styles:{halign:'right'}},{content:'Kredit',styles:{halign:'right'}}]
    ],
    body: rows.map(r=>[r.code, r.name, r.kategori,
      tbN(r.saD)||'—', tbN(r.saK)||'—', tbN(r.mutD)||'—', tbN(r.mutK)||'—', tbN(r.akD)||'—', tbN(r.akK)||'—']),
    columnStyles:{0:{cellWidth:40, fontStyle:'bold'}, 1:{cellWidth:140}, 2:{cellWidth:70},
      3:{halign:'right', cellWidth:78}, 4:{halign:'right', cellWidth:78},
      5:{halign:'right', cellWidth:76}, 6:{halign:'right', cellWidth:76},
      7:{halign:'right', cellWidth:80}, 8:{halign:'right', cellWidth:80}},
    styles: Object.assign({}, AT.styles, {fontSize:7}),
    foot: [['','TOTAL','', tbN(t.saD), tbN(t.saK), tbN(t.mutD), tbN(t.mutK), tbN(t.akD), tbN(t.akK)]],
    footStyles:{fillColor:[222,232,244], textColor:NAVY, fontStyle:'bold', fontSize:7.5, halign:'right'}
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-neraca-percobaan-${today8()}.pdf`);
  toast(`PDF neraca percobaan (${rows.length} akun) berhasil diunduh`);
}

/* ============================================================
   AKUNTANSI (ISAK 35) — LAPORAN KEUANGAN
   Prinsip dana: Dana Tanpa Pembatasan & Dana Dengan Pembatasan.
   Sumber tunggal: jurnal terpadu (sama dg Buku Besar & Neraca Percobaan).
   ============================================================ */
const FR_TABS = [
  ['posisi','Laporan Posisi Keuangan'],
  ['komprehensif','Laporan Penghasilan Komprehensif'],
  ['asetneto','Laporan Perubahan Aset Neto'],
  ['aruskas','Laporan Arus Kas']
];
/* Klasifikasi dana per akun */
function frFund(a){
  if(!a) return 'Tanpa';
  const s = `${a.fund_type||''} ${a.name||''}`.toLowerCase();
  return s.includes('dengan pembatasan') ? 'Dengan' : 'Tanpa';
}
let FR_OVERRIDE = null;      // dipakai Sentral Laporan agar mesin yang sama bisa memakai periode bebas
function frPeriod(){
  if(FR_OVERRIDE) return FR_OVERRIDE;
  const st = S.fr;
  if(st.month){
    const m = +st.month;
    const cy = fiscalMonthYear(st.year, m);    // tahun kalender pemilik bulan (mengikuti periode pembukuan)
    const last = new Date(cy, m, 0).getDate();
    return {from:`${cy}-${String(m).padStart(2,'0')}-01`, to:`${cy}-${String(m).padStart(2,'0')}-${String(last).padStart(2,'0')}`};
  }
  return fiscalRange(st.year);
}
/* Agregasi satu-lintasan: per akun {preD,preK,perD,perK} + peta OB neto-debit */
function frAggregate(){
  const {from, to} = frPeriod();
  const agg = {}, aggOper = {};   // agg = seluruh jurnal (book); aggOper = tanpa jurnal penutup (PEN)
  generalJournalEntries().forEach(e=>e.lines.forEach(l=>{
    const d=+l.debit||0, c=+l.credit||0; if(!d&&!c) return;
    const tgt = [agg]; if(e.tipe!=='PEN') tgt.push(aggOper);
    tgt.forEach(t=>{
      const a = t[l.account] ||= {preD:0,preK:0,perD:0,perK:0};
      if((e.date||'') < from){ a.preD+=d; a.preK+=c; }
      else if((e.date||'') <= to){ a.perD+=d; a.perK+=c; }
    });
  }));
  const obm = {};
  const ob = S.data.opening_balance;
  if(ob && ob.status==='Posted')
    (ob.lines||[]).forEach(l=>{ obm[l.account]=(obm[l.account]||0)+obLineDebit(l)-obLineCredit(l); });
  return {agg, aggOper, obm, from, to};
}
/* Surplus (defisit) per dana: {Tanpa:{pre,per}, Dengan:{pre,per}, rincian akun} */
function frSurplus(){
  const {agg, aggOper, obm} = frAggregate();
  const out = {Tanpa:{pre:0,per:0,perOper:0,inc:[],exp:[]}, Dengan:{pre:0,per:0,perOper:0,inc:[],exp:[]}};
  (S.data.accounts||[]).filter(a=>a.classification==='Detail').forEach(a=>{
    const g = agg[a.code], go = aggOper[a.code];
    if(!g && !obm[a.code]) return;
    const f = frFund(a);
    if(a.type==='Pendapatan'){
      const pre=(g?g.preK-g.preD:0)-(obm[a.code]||0), per=g?g.perK-g.perD:0;
      const perOp = go?go.perK-go.perD:0;
      out[f].pre+=pre; out[f].per+=per; out[f].perOper+=perOp;
      if(Math.abs(perOp)>0.005) out[f].inc.push({code:a.code,name:a.name,amt:perOp});
    } else if(a.type==='Biaya'||a.type==='Beban'){
      const pre=(g?g.preD-g.preK:0)+(obm[a.code]||0), per=g?g.perD-g.perK:0;
      const perOp = go?go.perD-go.perK:0;
      out[f].pre-=pre; out[f].per-=per; out[f].perOper-=perOp;
      if(Math.abs(perOp)>0.005) out[f].exp.push({code:a.code,name:a.name,amt:perOp});
    }
  });
  return out;
}
/* Mutasi jurnal langsung pada akun Aset Neto (termasuk jurnal penutup) per dana */
function frNetAssetMov(){
  const {agg} = frAggregate();
  const out = {Tanpa:{pre:0,per:0}, Dengan:{pre:0,per:0}};
  (S.data.accounts||[]).filter(a=>a.classification==='Detail' && (a.type==='Aset Netto'||a.type==='Aset Neto'))
    .forEach(a=>{
      const g = agg[a.code]; if(!g) return;
      const f = frFund(a);
      out[f].pre += g.preK-g.preD;
      out[f].per += g.perK-g.perD;
    });
  return out;
}
/* Saldo awal aset neto per dana dari OB (31000/32000 dsb) */
function frNetAssetOB(){
  const out = {Tanpa:0, Dengan:0};
  const ob = S.data.opening_balance;
  if(ob && ob.status==='Posted')
    (ob.lines||[]).forEach(l=>{
      const a = coaByCode(l.account);
      if(a && (a.type==='Aset Netto'||a.type==='Aset Neto'))
        out[frFund(a)] += obLineCredit(l)-obLineDebit(l);
    });
  return out;
}

function renderFinancialReports(){
  const years = budgetYears();
  S.fr = S.fr || {year: defaultBudgetYear(), month:'', tab:'posisi'};
  const st = S.fr;
  const fiscalMonths = fiscalMonthOrder();
  $('#content').innerHTML = `
    <div class="card" style="padding:20px 22px">
      <div style="display:flex; gap:14px; flex-wrap:wrap; align-items:flex-end; margin-bottom:14px">
        <div class="f-item" style="min-width:150px"><label for="frYear">Tahun</label>
          <select id="frYear">${years.map(y=>`<option ${st.year===y?'selected':''}>${y}</option>`).join('')}</select></div>
        <div class="f-item" style="min-width:170px"><label for="frMonth">Bulan</label>
          <select id="frMonth"><option value="">Semua Bulan (Setahun Fiskal)</option>
            ${fiscalMonths.map(m=>`<option value="${m}" ${st.month==''+m?'selected':''}>${MONTH_ID[m-1]}</option>`).join('')}</select></div>
        <button class="btn btn-blue btn-sm" id="frApply" style="margin-bottom:2px">⟳ Terapkan</button>
        <span class="bar-spacer"></span>
        <button class="btn btn-ghost btn-sm" id="frXls" style="margin-bottom:2px; border-color:#3CCB7F; color:#0E8A60">${IC.download} Export Excel</button>
        <button class="btn btn-ghost btn-sm" id="frPdf" style="margin-bottom:2px; border-color:#EF9C9C; color:#C23333">${IC.download} Cetak / PDF</button>
      </div>
      <div class="gl-modes" style="display:inline-flex; margin-bottom:16px">
        ${FR_TABS.map(([k,l])=>`<button class="gl-mode fr-tab ${st.tab===k?'on':''}" data-tab="${k}">${l.replace('Laporan ','')}</button>`).join('')}
      </div>
      <div id="frBody"></div>
    </div>`;
  $('#frYear').addEventListener('change', e=>{ st.year=e.target.value; });
  $('#frMonth').addEventListener('change', e=>{ st.month=e.target.value; });
  $('#frApply').addEventListener('click', renderFinancialReports);
  $$('.fr-tab').forEach(b=>b.addEventListener('click', ()=>{ st.tab=b.dataset.tab; renderFinancialReports(); }));
  $('#frXls').addEventListener('click', exportFinancialReportExcel);
  $('#frPdf').addEventListener('click', exportFinancialReportPdf);
  drawFinancialReport();
}
const frPeriodLabel = ()=>{
  const st = S.fr, {from,to} = frPeriod();
  return st.month ? `Bulan ${MONTH_ID[+st.month-1]} ${from.slice(0,4)}` : `Tahun ${st.year} (${fmtD(from)} s.d. ${fmtD(to)})`;
};
const frRow = (label, val, opt={}) => `
  <tr class="${opt.cls||''}">
    <td style="${opt.ind?'padding-left:'+(14+opt.ind*16)+'px;':''}${opt.bold?'font-weight:800;':''}">${label}</td>
    <td style="text-align:right; white-space:nowrap; ${opt.bold?'font-weight:800;':''} ${opt.color?'color:'+opt.color+';':''}">${val}</td>
  </tr>`;
const frRp = v => (v<0?'(':'')+fmtRp(Math.abs(Math.round(v*100)/100)).replace('Rp ','')+(v<0?')':'');

/* Periode pembanding (tahun/bulan sebelumnya) untuk format laporan komparatif */
function frPeriodPrev(){
  const st = S.fr;
  if(FR_OVERRIDE) {
    const d1 = new Date(FR_OVERRIDE.from), d2 = new Date(FR_OVERRIDE.to);
    const span = Math.round((d2-d1)/86400000)+1;
    const pe = new Date(d1); pe.setDate(pe.getDate()-1);
    const ps = new Date(pe); ps.setDate(ps.getDate()-span+1);
    const iso = d => isoDate(d);
    return {from:iso(ps), to:iso(pe)};
  }
  /* Pembanding = periode setara pada TAHUN BUKU SEBELUMNYA:
     mode Tahun  → tahun buku sebelumnya;
     mode Bulan  → bulan yang SAMA pada tahun buku sebelumnya
                   (mis. Januari 2025-2026 dibandingkan Januari 2024-2025). */
  const prevLabel = fiscalLabel(fiscalStartYear(st.year) - 1);
  if(st.month){
    const m = +st.month, cy = fiscalMonthYear(prevLabel, m);
    const last = new Date(cy, m, 0).getDate();
    return {from:`${cy}-${String(m).padStart(2,'0')}-01`, to:`${cy}-${String(m).padStart(2,'0')}-${String(last).padStart(2,'0')}`};
  }
  return fiscalRange(prevLabel);
}
/* Judul kolom angka — mengikuti persis pilihan pada filter periode.
   Mode Tahun  : "Tahun 2026"           / "Tahun 2025"
                 "Tahun 2025-2026"      / "Tahun 2024-2025"
   Mode Bulan  : "Januari 2025-2026"    / "Januari 2024-2025" */
function frColLabel(prev){
  const st = S.fr;
  const label = prev ? fiscalLabel(fiscalStartYear(st.year) - 1) : fiscalNorm(st.year);
  return st.month ? `${MONTH_ID[+st.month-1]} ${label}` : `Tahun ${label}`;
}
/* Baris laporan komparatif: label + nilai periode berjalan + periode lalu */
const frRow2 = (label, cur, prev, opt={}) => `
  <tr class="${opt.cls||''}">
    <td style="${opt.ind?'padding-left:'+(14+opt.ind*16)+'px;':''}${opt.bold?'font-weight:800;':''}${opt.italic?'font-style:italic;':''}">${label}</td>
    <td style="text-align:right; white-space:nowrap; ${opt.bold?'font-weight:800;':''}${opt.color?'color:'+opt.color+';':''}">${cur==null?'':cur}</td>
    <td style="text-align:right; white-space:nowrap; color:var(--muted); ${opt.bold?'font-weight:700;':''}">${prev==null?'':prev}</td>
  </tr>`;
const frHead2 = (a,b) => `<thead><tr>
    <th></th><th style="text-align:right; width:150px">${a}</th>
    <th style="text-align:right; width:150px">${b}</th></tr></thead>`;

function drawFinancialReport(){
  const tab = S.fr.tab;
  if(tab==='posisi') drawFrPosisi();
  else if(tab==='komprehensif') drawFrKomprehensif();
  else if(tab==='asetneto') drawFrAsetNeto();
  else drawFrArusKas();
}

/* ---- 1. Laporan Posisi Keuangan (per tanggal akhir periode) ---- */
function frPosisiData(keepZero){
  const {agg, obm, to} = frAggregate();
  const ending = code => (obm[code]||0) + (agg[code]?(agg[code].preD-agg[code].preK+agg[code].perD-agg[code].perK):0);
  const list = t => (S.data.accounts||[]).filter(a=>a.classification==='Detail' && a.type===t)
    .map(a=>({code:a.code, name:a.name, amt: t==='Aset' ? ending(a.code) : -ending(a.code)}))
    .filter(r=>keepZero || Math.abs(r.amt)>0.005).sort((a,b)=>a.code.localeCompare(b.code));
  const aset = list('Aset');
  const liabAll = list('Liabilitas');
  // Akumulasi penyusutan dipindahkan dari Liabilitas ke kelompok Aset sebagai pengurang
  const kontra = liabAll.filter(r=>isKontraAset(r.code));
  const liab   = liabAll.filter(r=>!isKontraAset(r.code));
  const sp = frSurplus(), obNA = frNetAssetOB(), nam = frNetAssetMov();
  const na = {
    Tanpa: obNA.Tanpa + nam.Tanpa.pre + nam.Tanpa.per + sp.Tanpa.pre + sp.Tanpa.per,
    Dengan: obNA.Dengan + nam.Dengan.pre + nam.Dengan.per + sp.Dengan.pre + sp.Dengan.per };
  const totKontra = kontra.reduce((s,r)=>s+r.amt,0);
  const totA = aset.reduce((s,r)=>s+r.amt,0) - totKontra;     // aset tetap disajikan NETO
  const totL = liab.reduce((s,r)=>s+r.amt,0);
  return {aset, kontra, totKontra, liab, na, totA, totL, totNA: na.Tanpa+na.Dengan, to,
    balanced: Math.abs(totA-(totL+na.Tanpa+na.Dengan))<0.01};
}
function drawFrPosisi(){
  const P = frPeriod(), Q = frPeriodPrev();
  const D = frPosisiData();
  const C = srWith(Q, ()=>frPosisiData());          // periode pembanding
  const cari = (arr, code) => { const r = (C[arr]||[]).find(x=>x.code===code); return r ? r.amt : 0; };
  $('#frBody').innerHTML = `
    <h3 style="margin:0 0 2px; font-size:14px; color:var(--navy)">Laporan Posisi Keuangan</h3>
    <div class="muted" style="font-size:12px; margin-bottom:10px">Per ${fmtD(D.to)} · ${frPeriodLabel()} · disajikan komparatif dengan periode sebelumnya
      <span class="chip" style="margin-left:8px; ${D.balanced?'background:#E7F6EE;color:#0E8A60':'background:#FBE9E9;color:#C23333'}">${D.balanced?'✓ SEIMBANG':'✗ TIDAK SEIMBANG'}</span></div>
    <div class="table-wrap"><table class="data fr-table">
      ${frHead2(frColLabel(false), frColLabel(true))}
      <tbody>
      ${frRow2('<b>ASET</b>', null, null, {cls:'fr-sect'})}
      ${D.aset.map(r=>frRow2(`${r.code} — ${esc(r.name)}`, frRp(r.amt), frRp(cari('aset', r.code)), {ind:1})).join('')}
      ${D.kontra.map(r=>frRow2(`${r.code} — ${esc(r.name)}`, `(${frRp(r.amt)})`, `(${frRp(cari('kontra', r.code))})`, {ind:1, color:'#C23333'})).join('')}
      ${frRow2('TOTAL ASET (NETO)', frRp(D.totA), frRp(C.totA), {bold:true, color:'var(--blue-600)', cls:'bud-total'})}
      ${frRow2('<b>LIABILITAS</b>', null, null, {cls:'fr-sect'})}
      ${D.liab.length?D.liab.map(r=>frRow2(`${r.code} — ${esc(r.name)}`, frRp(r.amt), frRp(cari('liab', r.code)), {ind:1})).join('')
        :frRow2('Tidak ada liabilitas', frRp(0), frRp(0), {ind:1})}
      ${frRow2('TOTAL LIABILITAS', frRp(D.totL), frRp(C.totL), {bold:true, color:'#C23333', cls:'bud-total'})}
      ${frRow2('<b>ASET NETO</b>', null, null, {cls:'fr-sect'})}
      ${frRow2('Aset Neto Tanpa Pembatasan', frRp(D.na.Tanpa), frRp(C.na.Tanpa), {ind:1})}
      ${frRow2('Aset Neto Dengan Pembatasan', frRp(D.na.Dengan), frRp(C.na.Dengan), {ind:1})}
      ${frRow2('TOTAL ASET NETO', frRp(D.totNA), frRp(C.totNA), {bold:true, color:'#6D28D9', cls:'bud-total'})}
      ${frRow2('TOTAL LIABILITAS + ASET NETO', frRp(D.totL+D.totNA), frRp(C.totL+C.totNA), {bold:true, cls:'bud-total'})}
    </tbody></table></div>`;
}
function drawFrKomprehensif(){
  const P = frPeriod(), Q = frPeriodPrev();
  const sp = frSurplus();
  const C  = srWith(Q, ()=>frSurplus());            // periode pembanding
  const cmp = (f, sisi, code) => { const r = (C[f][sisi]||[]).find(x=>x.code===code); return frRp(r ? r.amt : 0); };
  const jml = (o, f, sisi) => (o[f][sisi]||[]).reduce((s,r)=>s+r.amt, 0);
  const sect = (f, label) => `
    ${frRow2(`<b>${label.toUpperCase()}</b>`, null, null, {cls:'fr-sect'})}
    ${frRow2('Pendapatan', null, null, {bold:true, ind:1})}
    ${sp[f].inc.length?sp[f].inc.map(r=>frRow2(`${r.code} — ${esc(r.name)}`, frRp(r.amt), cmp(f,'inc',r.code), {ind:2})).join('')
      :frRow2('Tidak ada pendapatan', frRp(0), frRp(0), {ind:2})}
    ${frRow2('Jumlah Pendapatan '+label, frRp(jml(sp,f,'inc')), frRp(jml(C,f,'inc')), {bold:true, ind:1})}
    ${frRow2('Beban', null, null, {bold:true, ind:1})}
    ${sp[f].exp.length?sp[f].exp.map(r=>frRow2(`${r.code} — ${esc(r.name)}`, frRp(r.amt), cmp(f,'exp',r.code), {ind:2})).join('')
      :frRow2('Tidak ada beban', frRp(0), frRp(0), {ind:2})}
    ${frRow2('Jumlah Beban '+label, frRp(jml(sp,f,'exp')), frRp(jml(C,f,'exp')), {bold:true, ind:1})}
    ${frRow2(`SURPLUS (DEFISIT) ${label.toUpperCase()}`, frRp(sp[f].perOper), frRp(C[f].perOper),
      {bold:true, color: sp[f].perOper>=0?'#0E8A60':'#C23333', cls:'bud-total'})}`;
  const totD = sp.Tanpa.perOper + sp.Dengan.perOper, totC = C.Tanpa.perOper + C.Dengan.perOper;
  $('#frBody').innerHTML = `
    <h3 style="margin:0 0 2px; font-size:14px; color:var(--navy)">Laporan Penghasilan Komprehensif</h3>
    <div class="muted" style="font-size:12px; margin-bottom:10px">Periode ${frPeriodLabel()} · disajikan komparatif dengan periode sebelumnya</div>
    <div class="table-wrap"><table class="data fr-table">
      ${frHead2(frColLabel(false), frColLabel(true))}
      <tbody>
      ${sect('Tanpa','Dana Tanpa Pembatasan')}
      ${sect('Dengan','Dana Dengan Pembatasan')}
      ${frRow2('TOTAL SURPLUS (DEFISIT) PENGHASILAN KOMPREHENSIF', frRp(totD), frRp(totC),
        {bold:true, color: totD>=0?'#0E8A60':'#C23333', cls:'bud-total'})}
    </tbody></table></div>`;
}
function frAsetNetoData(){
  const sp = frSurplus(), obNA = frNetAssetOB(), nam = frNetAssetMov();
  const mk = f => {
    const awal = obNA[f] + nam[f].pre + sp[f].pre;
    const surplus = sp[f].perOper;
    const langsung = nam[f].per + (sp[f].per - sp[f].perOper);   // jurnal penutup + mutasi langsung NA (neto nol saat penutupan wajar)
    return {awal, surplus, langsung, akhir: awal + surplus + langsung};
  };
  return {Tanpa:mk('Tanpa'), Dengan:mk('Dengan')};
}
function drawFrAsetNeto(){
  const Q = frPeriodPrev();
  const D = frAsetNetoData();
  const C = srWith(Q, ()=>frAsetNetoData());        // periode pembanding
  const sect = (f, label) => `
    ${frRow2(`<b>${label.toUpperCase()}</b>`, null, null, {cls:'fr-sect'})}
    ${frRow2('Saldo Awal '+label, frRp(D[f].awal), frRp(C[f].awal), {ind:1})}
    ${frRow2(`Surplus (Defisit) ${label} — periode berjalan`, frRp(D[f].surplus), frRp(C[f].surplus),
      {ind:1, color:D[f].surplus>=0?'#0E8A60':'#C23333'})}
    ${(Math.abs(D[f].langsung)>0.005 || Math.abs(C[f].langsung)>0.005)
      ? frRow2('Jurnal Penutup & Mutasi Langsung Aset Neto (neto)', frRp(D[f].langsung), frRp(C[f].langsung), {ind:1}) : ''}
    ${frRow2('Saldo Akhir '+label, frRp(D[f].akhir), frRp(C[f].akhir), {bold:true, cls:'bud-total'})}`;
  $('#frBody').innerHTML = `
    <h3 style="margin:0 0 2px; font-size:14px; color:var(--navy)">Laporan Perubahan Aset Neto</h3>
    <div class="muted" style="font-size:12px; margin-bottom:10px">Periode ${frPeriodLabel()} · disajikan komparatif dengan periode sebelumnya</div>
    <div class="table-wrap"><table class="data fr-table">
      ${frHead2(frColLabel(false), frColLabel(true))}
      <tbody>
      ${sect('Tanpa','Dana Tanpa Pembatasan')}
      ${sect('Dengan','Dana Dengan Pembatasan')}
      ${frRow2('TOTAL ASET NETO AKHIR PERIODE', frRp(D.Tanpa.akhir+D.Dengan.akhir), frRp(C.Tanpa.akhir+C.Dengan.akhir),
        {bold:true, color:'#6D28D9', cls:'bud-total'})}
    </tbody></table></div>`;
}
function akKlasifikasi(code){
  const a = coaByCode(code); if(!a) return 'operasi';
  const c = String(code||'');
  if(/^12/.test(c)) return 'investasi';               // aset tetap: pembelian/penjualan
  if(isKontraAset(c)) return 'investasi';             // akumulasi penyusutan
  if(/^22/.test(c)) return 'pendanaan';               // liabilitas jangka panjang
  if(/^3/.test(c))  return 'pendanaan';               // aset neto (sumbangan dibatasi/endowment)
  return 'operasi';                                   // pendapatan, beban, modal kerja
}
const AK_LABEL = {
  operasi:   {judul:'AKTIVITAS OPERASI',   neto:'Kas neto dari aktivitas operasi'},
  investasi: {judul:'AKTIVITAS INVESTASI', neto:'Kas neto yang digunakan untuk aktivitas investasi'},
  pendanaan: {judul:'AKTIVITAS PENDANAAN', neto:'Kas neto yang digunakan untuk aktivitas pendanaan'},
};
/* Arus kas satu periode, sudah terklasifikasi */
function akPeriode(from, to){
  const kas = new Set(cashBankAccounts().map(a=>a.code));
  const grup = {operasi:{}, investasi:{}, pendanaan:{}};
  const obDate = obDateSet();
  const ob = S.data.opening_balance;
  const obPosted = !!(ob && ob.status==='Posted');

  /* Saldo kas awal periode = neraca pembuka (bila tanggalnya sebelum periode)
     ditambah seluruh mutasi kas sebelum periode. */
  let kasAwal = 0;
  /* Neraca Pembuka yang bertanggal pada atau sebelum awal periode adalah
     KAS DAN SETARA KAS PADA AWAL PERIODE — bukan arus kas dari suatu aktivitas. */
  if(obPosted && (!from || obDate <= from))
    (ob.lines||[]).forEach(l=>{ if(kas.has(l.account)) kasAwal += obLineDebit(l) - obLineCredit(l); });

  const tambah = (kls, nama, nilai) => {
    if(Math.abs(nilai) < 0.005) return;
    grup[kls][nama] = (grup[kls][nama] || 0) + nilai;
  };

  /* Neraca pembuka yang jatuh DI DALAM periode diperlakukan sebagai
     penerimaan kas awal — konsisten dengan Buku Besar & Neraca Percobaan. */
  let obDidalam = 0;   // hanya bila OB jatuh SETELAH awal periode (kasus tak lazim)
  if(obPosted && from && obDate > from && (!to || obDate <= to))
    (ob.lines||[]).forEach(l=>{ if(kas.has(l.account)) obDidalam += obLineDebit(l) - obLineCredit(l); });

  generalJournalEntries().forEach(e=>{
    const d = e.date || '';
    const kasNeto = (e.lines||[]).reduce((s,l)=>
      kas.has(l.account) ? s + (+l.debit||0) - (+l.credit||0) : s, 0);
    if(Math.abs(kasNeto) < 0.005) return;              // jurnal tanpa mutasi kas
    if(from && d < from){ kasAwal += kasNeto; return; }
    if(to && d > to) return;
    /* Alokasikan mutasi kas ke akun lawan yang BERLAWANAN ARAH dengannya:
       kas masuk bersumber dari akun lawan bersaldo kredit, kas keluar
       mengalir ke akun lawan bersaldo debit. Akun lawan yang searah
       (mis. beban yang ditutup ke uang muka) bukan sumber/penggunaan kas. */
    const lawan = (e.lines||[]).filter(l=>!kas.has(l.account))
      .map(l=>({acct:l.account, net:(+l.debit||0) - (+l.credit||0)}));
    const sumber = kasNeto > 0 ? lawan.filter(l=>l.net < 0) : lawan.filter(l=>l.net > 0);
    const tot = sumber.reduce((s,l)=>s + Math.abs(l.net), 0);
    if(!sumber.length || tot < 0.005){
      tambah('operasi', e.desc || 'Mutasi kas lainnya', kasNeto);
      return;
    }
    sumber.forEach(l=>{
      const a = coaByCode(l.acct);
      tambah(akKlasifikasi(l.acct), a ? a.name : l.acct, kasNeto * (Math.abs(l.net) / tot));
    });
  });

  const bagian = k => {
    const items = Object.entries(grup[k])
      .map(([name, amt]) => ({name, amt}))
      .sort((x,y)=>y.amt - x.amt);
    return {items, neto: items.reduce((s,r)=>s+r.amt, 0)};
  };
  const operasi = bagian('operasi'), investasi = bagian('investasi'), pendanaan = bagian('pendanaan');
  if(Math.abs(obDidalam) > 0.005){
    operasi.items.unshift({name:'Saldo awal neraca pembuka organisasi', amt:obDidalam});
    operasi.neto += obDidalam;
  }
  const kenaikan = operasi.neto + investasi.neto + pendanaan.neto;
  return {from, to, operasi, investasi, pendanaan, kenaikan,
    kasAwal, kasAkhir: kasAwal + kenaikan};
}
function frArusKasData(){
  const {from, to} = frPeriod();
  const D = akPeriode(from, to);
  /* Bidang lama dipertahankan agar menu lain yang memakainya tetap berjalan */
  const masuk = [], keluar = [];
  ['operasi','investasi','pendanaan'].forEach(k=>D[k].items.forEach(r=>
    (r.amt >= 0 ? masuk : keluar).push({name:r.name, amt:Math.abs(r.amt)})));
  const totIn = masuk.reduce((s,r)=>s+r.amt,0), totOut = keluar.reduce((s,r)=>s+r.amt,0);
  return Object.assign(D, {masuk, keluar, totIn, totOut, neto:D.kenaikan});
}
function drawFrArusKas(){
  const P = frPeriod(), Q = frPeriodPrev();
  const D = akPeriode(P.from, P.to), C = akPeriode(Q.from, Q.to);
  const cari = (bag, nama) => { const r = C[bag].items.find(x=>x.name===nama); return r ? r.amt : 0; };
  const bagian = key => {
    const L = AK_LABEL[key], d = D[key];
    return `
      ${frRow2(`<b>${L.judul}</b>`, null, null, {cls:'fr-sect'})}
      ${d.items.length
        ? d.items.map(r=>frRow2(esc(r.name), frRp(r.amt), frRp(cari(key, r.name)),
            {ind:1, color: r.amt<0 ? '#C23333' : '#0E8A60'})).join('')
        : frRow2('<span class="muted">Tidak ada arus kas dari aktivitas ini</span>', frRp(0), frRp(0), {ind:1})}
      ${frRow2(L.neto, frRp(d.neto), frRp(C[key].neto),
        {bold:true, italic:true, cls:'fr-subtotal', color: d.neto<0 ? '#C23333' : '#0E8A60'})}`;
  };
  $('#frBody').innerHTML = `
    <h3 style="margin:0 0 2px; font-size:14px; color:var(--navy)">Laporan Arus Kas (Metode Langsung)</h3>
    <div class="muted" style="font-size:12px; margin-bottom:10px">Periode ${frPeriodLabel()} · disajikan komparatif dengan periode sebelumnya</div>
    <div class="table-wrap"><table class="data fr-table">
      ${frHead2(frColLabel(false), frColLabel(true))}
      <tbody>
        ${bagian('operasi')}
        ${frRow2('&nbsp;', null, null)}
        ${bagian('investasi')}
        ${frRow2('&nbsp;', null, null)}
        ${bagian('pendanaan')}
        ${frRow2('&nbsp;', null, null)}
        ${frRow2('KENAIKAN (PENURUNAN) NETO KAS DAN SETARA KAS', frRp(D.kenaikan), frRp(C.kenaikan),
          {bold:true, cls:'bud-total', color: D.kenaikan<0 ? '#C23333' : '#0E8A60'})}
        ${frRow2('KAS DAN SETARA KAS PADA AWAL PERIODE', frRp(D.kasAwal), frRp(C.kasAwal), {bold:true})}
        ${frRow2('KAS DAN SETARA KAS PADA AKHIR PERIODE', frRp(D.kasAkhir), frRp(C.kasAkhir),
          {bold:true, cls:'bud-total', color:'var(--blue-600)'})}
      </tbody>
    </table></div>`;
}

/* ---------- Export Laporan Keuangan (tab aktif) ---------- */
function frActiveTitle(){ return (FR_TABS.find(([k])=>k===S.fr.tab)||[])[1]; }
/* Baris export dibaca dari tabel yang sedang tampil, sehingga isinya
   selalu sama persis dengan yang dilihat pengguna — termasuk kolom
   pembanding periode sebelumnya. */
function frExportRows(){
  const rows = [];
  document.querySelectorAll('#frBody tbody tr').forEach(tr=>{
    const c = [...tr.children].map(td=>td.textContent.trim());
    if(c.length) rows.push([c[0]||'', c[1]||'', c[2]||'']);
  });
  return rows;
}
/* Keempat tab Laporan Keuangan memakai ExcelJS agar logo ikut tampil */
async function exportFinancialReportExcel(){
  if(!excelJsSiap()) return;
  const nama = S.fr.tab==='posisi' ? 'posisi-keuangan'
    : S.fr.tab==='komprehensif' ? 'penghasilan-komprehensif'
    : S.fr.tab==='asetneto' ? 'perubahan-aset-neto' : 'arus-kas';
  try{
    await excelJsUnduh({
      filename: `ecclivion-${nama}-${today8()}.xlsx`,
      sheetName: frActiveTitle(),
      title: frActiveTitle(),
      subtitle: `Periode ${frPeriodLabel()}`,
      headers: ['Uraian', frColLabel(false), frColLabel(true)],
      rows: frExportRows(),
      colWidths: [58, 26, 26],
      info: [
        ['Organisasi', orgName()],
        ['Laporan', frActiveTitle()],
        ['Standar', 'ISAK 35 — Dana Tanpa & Dengan Pembatasan'],
        ['Periode', frPeriodLabel()],
        ['Kolom', `${frColLabel(false)} vs ${frColLabel(true)}`],
        ['Dicetak', TODAY.toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric'})],
        ['Oleh', CURRENT_USER],
      ],
    });
    logAudit({table:'reports', module:'Laporan Keuangan', activity:'EXPORT', label:`${frActiveTitle()} (Excel)`});
    toast(`Excel ${frActiveTitle()} berhasil diunduh`);
  }catch(e){ console.error(e); Swal.fire('Gagal membuat berkas Excel: '+e.message); }
}
function exportFinancialReportPdf(){
  if(!libsReady('pdf')) return;
  const rows = frExportRows();
  const doc = new window.jspdf.jsPDF({orientation:'portrait', unit:'pt', format:'a4'});
  let y = pdfKopLaporan(doc, frActiveTitle(), `Periode ${frPeriodLabel()}`);
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['Uraian', frColLabel(false), frColLabel(true)]],
    body: rows,
    /* Kolom angka rata kanan, termasuk pada baris header */
    headStyles: Object.assign({}, AT.headStyles, {halign:'left'}),
    columnStyles:{0:{cellWidth:250, halign:'left'},
      1:{halign:'right', cellWidth:130}, 2:{halign:'right', cellWidth:130}},
    didParseCell: d=>{
      if(d.section==='head' && d.column.index>0) d.cell.styles.halign = 'right';
      if(d.section==='body'){
        if(d.column.index>0) d.cell.styles.halign = 'right';
        const t = String(d.row.raw[0]||'');
        if(/^[A-Z].*[A-Z]$/.test(t) && t===t.toUpperCase()){ d.cell.styles.fontStyle='bold'; d.cell.styles.fillColor=[238,243,250]; }
        else if(/^(Jumlah|Saldo Akhir|TOTAL|KENAIKAN|KAS DAN|Kas neto)/.test(t)) d.cell.styles.fontStyle='bold';
      }
    }
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-laporan-keuangan-${S.fr.tab}-${today8()}.pdf`);
  toast(`PDF ${frActiveTitle()} berhasil diunduh`);
}

/* ============================================================
   AKUNTANSI (ISAK 35) — TUTUP BUKU (Jurnal Penutup / Closing)
   ============================================================ */
/* Prosedur: seluruh saldo akun nominal (Pendapatan & Beban) s.d. tanggal
   penutupan dipindahkan ke akun Aset Neto / Dana. Sesuai prinsip dana ISAK 35,
   mode "Otomatis per Dana" menutup surplus Dana Tanpa Pembatasan ke 31000 dan
   Dana Dengan Pembatasan ke 32000. Jurnal penutup tercatat sebagai jurnal tipe
   PEN pada Jurnal Umum, sehingga Buku Besar, Neraca Percobaan, dan seluruh
   Laporan Keuangan menyesuaikan otomatis (laporan penghasilan tetap menampilkan
   surplus operasional periode, tidak ternolkan oleh jurnal penutup). */
function closingNetAssetAccounts(){
  return (S.data.accounts||[]).filter(a=>a.classification==='Detail' && (a.type==='Aset Netto'||a.type==='Aset Neto'))
    .sort((a,b)=>a.code.localeCompare(b.code));
}
function closingDefaultNA(fund){
  const list = closingNetAssetAccounts();
  const hit = list.find(a=>frFund(a)===fund);
  return hit ? hit.code : (list[0]?list[0].code:'31000');
}
/* Saldo nominal (book, termasuk PEN sebelumnya) s.d. tanggal penutupan */
function closingPreview(){
  const st = S.close;
  const upto = st.date;
  const bal = {};   // code -> {d,c}
  generalJournalEntries().forEach(e=>{ if((e.date||'')<=upto) e.lines.forEach(l=>{
    const b = bal[l.account] ||= {d:0,c:0}; b.d+=+l.debit||0; b.c+=+l.credit||0; }); });
  const obm = {};
  const ob = S.data.opening_balance;
  if(ob && ob.status==='Posted') (ob.lines||[]).forEach(l=>{ obm[l.account]=(obm[l.account]||0)+obLineDebit(l)-obLineCredit(l); });
  const rows = [];   // entri penutupan per akun nominal
  const sur = {Tanpa:0, Dengan:0};
  let totInc=0, totExp=0;
  (S.data.accounts||[]).filter(a=>a.classification==='Detail').forEach(a=>{
    const b = bal[a.code], o = obm[a.code]||0;
    if(!b && !o) return;
    const f = frFund(a);
    if(a.type==='Pendapatan'){
      const s = (b?b.c-b.d:0) - o;                 // saldo kredit
      if(Math.abs(s)>0.005){
        rows.push({code:a.code, name:a.name, fund:f, saldo:s, debit:s>0?s:0, credit:s<0?-s:0, kind:'inc'});
        sur[f]+=s; totInc+=s;
      }
    } else if(a.type==='Biaya'||a.type==='Beban'){
      const s = (b?b.d-b.c:0) + o;                 // saldo debit
      if(Math.abs(s)>0.005){
        rows.push({code:a.code, name:a.name, fund:f, saldo:s, debit:s<0?-s:0, credit:s>0?s:0, kind:'exp'});
        sur[f]-=s; totExp+=s;
      }
    }
  });
  rows.sort((a,b)=>a.code.localeCompare(b.code));
  // baris tujuan aset neto
  const naLines = [];
  if(rows.length){
    if(st.dest==='AUTO'){
      ['Tanpa','Dengan'].forEach(f=>{
        if(Math.abs(sur[f])>0.005){
          const code = closingDefaultNA(f);
          naLines.push({code, name:(coaByCode(code)||{}).name||'', fund:f, saldo:sur[f],
            debit: sur[f]<0?-sur[f]:0, credit: sur[f]>0?sur[f]:0, kind:'na'});
        }
      });
    } else {
      const tot = sur.Tanpa+sur.Dengan;
      naLines.push({code:st.dest, name:(coaByCode(st.dest)||{}).name||'', fund:frFund(coaByCode(st.dest)), saldo:tot,
        debit: tot<0?-tot:0, credit: tot>0?tot:0, kind:'na'});
    }
  }
  return {rows, naLines, sur, totInc, totExp, surTotal:sur.Tanpa+sur.Dengan};
}
function closingHistory(){
  return (S.data.general_journals||[]).filter(g=>g.type==='PEN')
    .sort((a,b)=>(b.date||'').localeCompare(a.date||''));
}
function nextPenNo(){
  const nums = (S.data.general_journals||[]).map(g=>{ const m=(g.no||'').match(/^JPen-(\d+)$/); return m?+m[1]:0; });
  return `JPen-${String(Math.max(0,...nums)+1).padStart(5,'0')}`;
}

function renderClosing(){
  S.close = S.close || {date:'2026-06-30', dest:'AUTO'};
  const st = S.close;
  const P = closingPreview();
  const hist = closingHistory();
  const canPost = P.rows.length>0 && (hasPerm('manage_journal') || hasPerm('close_book'));
  const naOpts = closingNetAssetAccounts();
  $('#content').innerHTML = `
    <div class="bud-pills">
      <span class="bar-spacer"></span>
      <button class="btn btn-ghost btn-sm" id="clXls" style="border-color:#3CCB7F; color:#0E8A60" title="Unduh pratinjau jurnal penutup & riwayat sebagai Excel">${IC.download} Export Excel</button>
      <button class="btn btn-ghost btn-sm" id="clPdf" style="border-color:#EF9C9C; color:#C23333" title="Unduh pratinjau jurnal penutup & riwayat sebagai PDF">${IC.download} Cetak / PDF</button>
    </div>
    <div class="ob-grid" style="grid-template-columns:380px 1fr">
      <div class="card" style="padding:20px 22px">
        <h3 style="margin:0 0 12px; font-size:14px; color:var(--navy)">Proses Jurnal Penutup (Closing)</h3>
        <div class="cl-banner">Langkah ini akan menutup semua saldo akun nominal (Pendapatan &amp; Beban) ke akun Aset Neto / Dana yang ditentukan. Pastikan semua transaksi periode ini sudah diposting.</div>
        <div class="f-item" style="margin-top:14px"><label for="clDate">Tanggal Akhir Periode (Penutupan)</label>
          <input type="date" id="clDate" value="${esc(obClamp(st.date))}" ${obMin()}>
          ${obHint()}</div>
        <div class="f-item" style="margin-top:10px"><label for="clDest">Akun Dana/Aset Neto Tujuan</label>
          <select id="clDest">
            <option value="AUTO" ${st.dest==='AUTO'?'selected':''}>Otomatis per Dana — 31000 Tanpa &amp; 32000 Dengan (ISAK 35)</option>
            ${naOpts.map(a=>`<option value="${a.code}" ${st.dest===a.code?'selected':''}>${a.code} - ${esc(a.name)}</option>`).join('')}
          </select></div>
        <div class="cl-surplus">
          <span>Total Surplus / (Defisit)</span>
          <b style="color:${P.surTotal>=0?'#0E8A60':'#C23333'}">${frRp(P.surTotal)}</b>
          <div class="no">Total Pendapatan: ${fmtRp(P.totInc)} &nbsp;|&nbsp; Total Beban: ${fmtRp(P.totExp)}</div>
          ${st.dest==='AUTO'?`<div class="no" style="margin-top:4px">Tanpa Pembatasan: ${frRp(P.sur.Tanpa)} · Dengan Pembatasan: ${frRp(P.sur.Dengan)}</div>`:''}
        </div>
        <button class="btn btn-sm" id="clPost" ${canPost?'':'disabled'}
          style="width:100%; justify-content:center; margin-top:12px; ${canPost?'background:#F0A202;color:#fff':'background:#F5D9A0;color:#fff;cursor:not-allowed'}">
          🔒 Posting Jurnal Penutup</button>
      </div>
      <div class="card" style="padding:20px 22px">
        <h3 style="margin:0 0 12px; font-size:14px; color:var(--navy)">Pratinjau Akun Penutupan</h3>
        <div class="table-wrap"><table class="data mini-table">
          <thead><tr><th style="width:70px">Kode</th><th>Nama Akun</th>
            <th style="text-align:right; width:130px">Saldo</th>
            <th style="text-align:right; width:130px">Debit (Entri)</th>
            <th style="text-align:right; width:130px">Kredit (Entri)</th></tr></thead>
          <tbody>${P.rows.length ? P.rows.concat(P.naLines).map(r=>`
            <tr style="${r.kind==='na'?'background:#F6F2FE':''}">
              <td style="font-weight:700; font-size:12px">${coaLink(r.code)}</td>
              <td class="muted" style="font-size:12px">${esc(r.name)}${r.kind==='na'?` <span class="chip" style="font-size:10px; background:#EDE9FE;color:#6D28D9">Dana ${esc(r.fund)} Pembatasan</span>`:''}</td>
              <td style="text-align:right; white-space:nowrap">${frRp(r.saldo)}</td>
              <td style="text-align:right; white-space:nowrap; color:#0E8A60; font-weight:700">${r.debit?fmtRp(r.debit).replace('Rp ',''):''}</td>
              <td style="text-align:right; white-space:nowrap; color:#C23333; font-weight:700">${r.credit?fmtRp(r.credit).replace('Rp ',''):''}</td>
            </tr>`).join('') : `<tr><td colspan="5" style="text-align:center;padding:26px;color:var(--muted)">Tidak ada nominal saldo pendapatan/beban yang perlu ditutup.</td></tr>`}
          </tbody>
          ${P.rows.length?`<tfoot><tr class="bud-total">
            <td></td><td style="text-align:right; font-weight:800">TOTAL ENTRI</td><td></td>
            <td style="text-align:right; font-weight:800; color:#0E8A60">${fmtRp(P.rows.concat(P.naLines).reduce((s,r)=>s+r.debit,0)).replace('Rp ','')}</td>
            <td style="text-align:right; font-weight:800; color:#C23333">${fmtRp(P.rows.concat(P.naLines).reduce((s,r)=>s+r.credit,0)).replace('Rp ','')}</td>
          </tr></tfoot>`:''}
        </table></div>
        <h3 style="margin:20px 0 10px; font-size:12px; text-transform:uppercase; letter-spacing:.06em; color:var(--muted)">Riwayat Jurnal Penutup Periode Ini</h3>
        <div class="table-wrap"><table class="data mini-table">
          <thead><tr><th>No. Jurnal</th><th style="width:100px">Tanggal</th><th>Keterangan</th>
            <th style="text-align:right; width:140px">Total Nilai</th><th style="width:90px; text-align:center">Aksi</th></tr></thead>
          <tbody>${hist.length ? hist.map(g=>`
            <tr>
              <td style="font-weight:700; font-size:12px">${esc(g.no)}</td>
              <td style="white-space:nowrap">${fmtD(g.date)}</td>
              <td class="muted" style="font-size:12px">${esc(g.desc||'—')}</td>
              <td style="text-align:right; font-weight:700">${fmtRp((g.lines||[]).reduce((s,l)=>s+(+l.debit||0),0))}</td>
              <td style="text-align:center">
                <button class="icon-btn cl-view" data-id="${g.id}" title="Lihat baris jurnal">${IC.eye}</button>
                ${(hasPerm('manage_journal')||hasPerm('close_book'))?`<button class="icon-btn danger cl-del" data-id="${g.id}" title="Batalkan tutup buku (hapus jurnal penutup)">${IC.trash}</button>`:''}
              </td>
            </tr>`).join('') : `<tr><td colspan="5" style="text-align:center;padding:22px;color:var(--muted)">Belum ada riwayat jurnal penutup periode berjalan.</td></tr>`}
          </tbody>
        </table></div>
      </div>
    </div>`;
  wireCoaLinks(document);
  $('#clDate').addEventListener('change', e=>{
    if(!guardJournalDate(e.target.value, 'penutupan buku')){ e.target.value = st.date; return; }
    st.date=e.target.value; renderClosing(); });
  $('#clDest').addEventListener('change', e=>{ st.dest=e.target.value; renderClosing(); });
  if(canPost) $('#clPost').addEventListener('click', postClosingJournal);
  $('#clXls').addEventListener('click', exportClosingExcel);
  $('#clPdf').addEventListener('click', exportClosingPdf);
  $$('.cl-view').forEach(b=>b.addEventListener('click', ()=>openClosingDetail((S.data.general_journals||[]).find(g=>g.id===+b.dataset.id))));
  $$('.cl-del').forEach(b=>b.addEventListener('click', async ()=>{
    if(!hasPerm('manage_journal') && !hasPerm('close_book')) return;
    const g = (S.data.general_journals||[]).find(x=>x.id===+b.dataset.id);
    if(!confirm(`Batalkan tutup buku ${g.no}?\nJurnal penutup dihapus; saldo pendapatan & beban terbuka kembali.`)) return;
    try{ await apiGjDel(g.id); S.data.general_journals = S.data.general_journals.filter(x=>x.id!==g.id);
      toast('Tutup buku dibatalkan — periode terbuka kembali'); renderClosing(); }catch(err){ Swal.fire(err.message); }
  }));
}

async function postClosingJournal(){
  if(!hasPerm('manage_journal') && !hasPerm('close_book')){
    Swal.fire('Anda tidak memiliki izin untuk melakukan tutup buku.'); return;
  }
  const st = S.close, P = closingPreview();
  if(!P.rows.length) return;
  const all = P.rows.concat(P.naLines);
  const totD = all.reduce((s,r)=>s+r.debit,0), totC = all.reduce((s,r)=>s+r.credit,0);
  if(Math.abs(totD-totC)>=0.01){ Swal.fire('Entri penutupan tidak seimbang — periksa data jurnal.'); return; }
  if(!confirm(`Posting jurnal penutup per ${fmtD(st.date)}?\n${P.rows.length} akun nominal ditutup · Surplus (Defisit) ${frRp(P.surTotal)} dipindahkan ke Aset Neto${st.dest==='AUTO'?' per dana (ISAK 35)':' '+st.dest}.\nJurnal tercatat sebagai tipe PEN di Jurnal Umum.`)) return;
  const rec = { no: nextPenNo(), type:'PEN', date: st.date, ref: null,
    /* Tutup buku memang aksi memposting, jadi jurnal penutup langsung berstatus Posted */
    status:'Posted', posted_date: isoToday(),
    posted_by: (typeof CURRENT_USER!=='undefined' ? CURRENT_USER : null),
    desc: `Jurnal penutup periode s.d. ${fmtD(st.date)} — menutup pendapatan & beban ke Aset Neto${st.dest==='AUTO'?' per dana':''}`,
    lines: all.map((r,i)=>({account:r.code, debit:Math.round(r.debit*100)/100, credit:Math.round(r.credit*100)/100, memo:r.kind==='na'?`Surplus (defisit) Dana ${r.fund} Pembatasan`:null, line:i+1})) };
  try{
    const r = await apiGjAdd(rec);
    rec.id = r.id || (Math.max(0, ...(S.data.general_journals||[]).map(x=>x.id||0)) + 1);
    (S.data.general_journals ||= []).push(rec);
    toast(`Tutup buku berhasil — ${rec.no} diposting`);
    renderClosing();
  }catch(err){ Swal.fire(err.message); }
}

function openClosingDetail(g){
  if(!g) return;
  const totD = (g.lines||[]).reduce((s,l)=>s+(+l.debit||0),0);
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Detail jurnal penutup">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:10px">PEN</div>
        <div><h2>${esc(g.no)} — Jurnal Penutup</h2>
        <div class="mh-sub">${fmtD(g.date)} · ${esc(g.desc||'')}</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="table-wrap"><table class="data mini-table">
          <thead><tr><th>Akun</th><th>Nama Akun</th><th style="text-align:right">Debit</th><th style="text-align:right">Kredit</th></tr></thead>
          <tbody>${(g.lines||[]).map(l=>`<tr>
            <td>${coaLink(l.account)}</td><td class="muted" style="font-size:12px">${esc((coaByCode(l.account)||{}).name||'')}${l.memo?`<div class="no">${esc(l.memo)}</div>`:''}</td>
            <td style="text-align:right">${l.debit?fmtRp(l.debit):''}</td>
            <td style="text-align:right">${l.credit?fmtRp(l.credit):''}</td></tr>`).join('')}</tbody>
          <tfoot><tr class="bud-total"><td colspan="2" style="text-align:right; font-weight:800">Total</td>
            <td style="text-align:right; font-weight:800">${fmtRp(totD)}</td>
            <td style="text-align:right; font-weight:800">${fmtRp(totD)}</td></tr></tfoot>
        </table></div>
      </div>
      <div class="modal-foot"><span style="flex:1"></span><button class="btn btn-ghost" id="clDetClose">Tutup</button></div>
    </div>`);
  wireCoaLinks(box.el);
  box.el.querySelectorAll('.coa-link').forEach(a=>a.addEventListener('click', box.close));
  box.el.querySelector('#clDetClose').addEventListener('click', box.close);
}

/* ---------- Export Tutup Buku ---------- */
function exportClosingExcel(){
  if(!libsReady('xlsx')) return;
  const st = S.close, P = closingPreview(), hist = closingHistory();
  const all = P.rows.concat(P.naLines);
  const R = v => Math.round(v*100)/100;
  const wb = XLSX.utils.book_new();
  const data = all.map(r=>({'Kode':r.code, 'Nama Akun':r.name, 'Jenis':r.kind==='inc'?'Pendapatan':r.kind==='exp'?'Beban':'Aset Neto (tujuan)',
    'Dana':`${r.fund} Pembatasan`, 'Saldo':R(r.saldo), 'Debit (Entri)':R(r.debit), 'Kredit (Entri)':R(r.credit)}));
  if(all.length) data.push({'Nama Akun':'TOTAL ENTRI','Debit (Entri)':R(all.reduce((s,r)=>s+r.debit,0)),'Kredit (Entri)':R(all.reduce((s,r)=>s+r.credit,0))});
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data.length?data:[{'Info':'Tidak ada nominal saldo pendapatan/beban yang perlu ditutup.'}]), 'Jurnal Penutup');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(hist.length?hist.map(g=>({
    'No. Jurnal':g.no, 'Tanggal':g.date, 'Keterangan':g.desc||'-',
    'Total Nilai':R((g.lines||[]).reduce((s,l)=>s+(+l.debit||0),0)), 'Jumlah Baris':(g.lines||[]).length
  })):[{'Info':'Belum ada riwayat jurnal penutup.'}]), 'Riwayat');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Info':'Tanggal Penutupan','Nilai':st.date},
    {'Info':'Akun Tujuan','Nilai':st.dest==='AUTO'?'Otomatis per Dana (31000 Tanpa & 32000 Dengan) — ISAK 35':st.dest},
    {'Info':'Total Pendapatan','Nilai':R(P.totInc)},
    {'Info':'Total Beban','Nilai':R(P.totExp)},
    {'Info':'Surplus (Defisit) Dana Tanpa Pembatasan','Nilai':R(P.sur.Tanpa)},
    {'Info':'Surplus (Defisit) Dana Dengan Pembatasan','Nilai':R(P.sur.Dengan)},
    {'Info':'Total Surplus (Defisit)','Nilai':R(P.surTotal)},
    {'Info':'Tanggal Export','Nilai':TODAY.toLocaleDateString('id-ID')}
  ]), 'Info');
  XLSX.writeFile(wb, `ecclivion-tutup-buku-${today8()}.xlsx`);
  toast('Excel tutup buku berhasil diunduh');
}
function exportClosingPdf(){
  if(!libsReady('pdf')) return;
  const st = S.close, P = closingPreview(), hist = closingHistory();
  const all = P.rows.concat(P.naLines);
  const doc = new window.jspdf.jsPDF({orientation:'portrait', unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Tutup Buku (Jurnal Penutup)',
    `Per ${fmtD(st.date)} · Surplus (Defisit) ${frRp(P.surTotal)} · Pendapatan ${fmtRp(P.totInc)} · Beban ${fmtRp(P.totExp)} · ${TODAY.toLocaleDateString('id-ID')}`);
  doc.setFont('helvetica','italic'); doc.setFontSize(8.5); doc.setTextColor(122,82,0);
  doc.text(`Akun tujuan: ${st.dest==='AUTO'?'Otomatis per Dana — 31000 Tanpa & 32000 Dengan Pembatasan (ISAK 35)':st.dest}`, 28, y); y+=14;
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['Kode','Nama Akun','Dana','Saldo','Debit (Entri)','Kredit (Entri)']],
    body: all.length ? all.map(r=>[r.code, r.name, r.fund, frRp(r.saldo),
      r.debit?fmtRp(r.debit):'—', r.credit?fmtRp(r.credit):'—'])
      : [['','Tidak ada nominal saldo pendapatan/beban yang perlu ditutup.','','','','']],
    columnStyles:{0:{cellWidth:44, fontStyle:'bold'}, 1:{cellWidth:170}, 2:{cellWidth:50},
      3:{halign:'right', cellWidth:88}, 4:{halign:'right', cellWidth:88}, 5:{halign:'right', cellWidth:88}},
    foot: all.length ? [['','TOTAL ENTRI','','', fmtRp(all.reduce((s,r)=>s+r.debit,0)), fmtRp(all.reduce((s,r)=>s+r.credit,0))]] : undefined,
    footStyles:{fillColor:[222,232,244], textColor:NAVY, fontStyle:'bold', fontSize:8, halign:'right'},
    didParseCell: d=>{ if(d.section==='body' && all[d.row.index] && all[d.row.index].kind==='na'){ d.cell.styles.fillColor=[246,242,254]; d.cell.styles.fontStyle='bold'; } }
  }));
  y = doc.lastAutoTable.finalY + 16;
  doc.setFont('helvetica','bold'); doc.setFontSize(10); doc.setTextColor(10,53,104);
  doc.text('Riwayat Jurnal Penutup', 28, y); y+=6;
  doc.autoTable(Object.assign({}, AT, { startY:y,
    head:[['No. Jurnal','Tanggal','Keterangan','Total Nilai']],
    body: hist.length ? hist.map(g=>[g.no, fmtD(g.date), g.desc||'—',
      fmtRp((g.lines||[]).reduce((s,l)=>s+(+l.debit||0),0))])
      : [['','Belum ada riwayat jurnal penutup.','','']],
    columnStyles:{0:{cellWidth:80, fontStyle:'bold'}, 1:{cellWidth:64}, 3:{halign:'right', cellWidth:100}} }));
  pdfFooter(doc);
  doc.save(`ecclivion-tutup-buku-${today8()}.pdf`);
  toast('PDF tutup buku berhasil diunduh');
}
