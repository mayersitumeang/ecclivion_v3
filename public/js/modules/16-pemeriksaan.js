/* Ecclivion — 16-pemeriksaan.js
   Pemeriksaan Sistem (self-diagnostics)
   Bagian dari app.js yang dipecah per modul. Urutan pemuatan
   ditentukan di index.html dan tidak boleh diubah. */
"use strict";
/* ============================================================
   PEMERIKSAAN SISTEM (Self-Diagnostics)
   Menjalankan sejumlah aturan yang seharusnya SELALU benar.
   Kalau salah satu dilanggar, ada yang perlu ditelusuri.
   ============================================================ */

/* --- Perekam galat runtime --------------------------------- */
const DIAG_LOG = [];
function diagPasangPerekam(){
  if(window.__diagTerpasang) return;
  window.__diagTerpasang = true;
  window.addEventListener('error', e=>{
    DIAG_LOG.push({waktu:new Date().toISOString(), jenis:'error',
      pesan:String(e.message||''), berkas:(e.filename||'').split('/').pop(), baris:e.lineno,
      menu:location.hash||'—', tumpukan:(e.error&&e.error.stack||'').split('\n').slice(0,4).join(' ⟵ ')});
    if(DIAG_LOG.length>200) DIAG_LOG.shift();
  });
  window.addEventListener('unhandledrejection', e=>{
    const r = e.reason||{};
    DIAG_LOG.push({waktu:new Date().toISOString(), jenis:'promise',
      pesan:String(r.message||r), berkas:'—', baris:'—', menu:location.hash||'—',
      tumpukan:String(r.stack||'').split('\n').slice(0,4).join(' ⟵ ')});
    if(DIAG_LOG.length>200) DIAG_LOG.shift();
  });
}

/* --- Kumpulan aturan --------------------------------------- */
function diagJalankan(){
  const hasil = [];
  const tambah = (nama, lolos, ringkas, rincian) =>
    hasil.push({nama, lolos, ringkas, rincian: rincian||[]});
  const rp = n => fmtRp(Math.round(+n||0));

  let gj = [];
  try{ gj = generalJournalEntries(); }catch(e){
    tambah('Menyusun Jurnal Umum', false, 'Gagal: '+e.message, []);
    return hasil;
  }

  /* 1. Setiap entri jurnal harus seimbang */
  const timpang = gj.filter(e=>{
    const d=(e.lines||[]).reduce((a,l)=>a+(+l.debit||0),0);
    const k=(e.lines||[]).reduce((a,l)=>a+(+l.credit||0),0);
    return Math.abs(d-k) > 0.5;
  });
  tambah('Setiap jurnal seimbang', timpang.length===0,
    timpang.length ? `${timpang.length} jurnal tidak seimbang` : `${gj.length} jurnal seimbang`,
    timpang.slice(0,20).map(e=>{
      const d=(e.lines||[]).reduce((a,l)=>a+(+l.debit||0),0);
      const k=(e.lines||[]).reduce((a,l)=>a+(+l.credit||0),0);
      return `${e.no} (${e.src||'—'}, ${fmtD(e.date)}) — debit ${rp(d)} vs kredit ${rp(k)}, selisih ${rp(d-k)}`;
    }));

  /* 2. Total debit = total kredit */
  let D=0,K=0; gj.forEach(e=>(e.lines||[]).forEach(l=>{D+=+l.debit||0;K+=+l.credit||0;}));
  tambah('Total debit = total kredit', Math.abs(D-K)<0.5,
    Math.abs(D-K)<0.5 ? `Seimbang pada ${rp(D)}` : `Selisih ${rp(D-K)}`, []);

  /* 3. Akun jurnal harus ada di Chart of Accounts */
  const asing = {};
  gj.forEach(e=>(e.lines||[]).forEach(l=>{
    if(l.account && !coaByCode(l.account)) (asing[l.account] = asing[l.account]||[]).push(e.no);
  }));
  const kodeAsing = Object.keys(asing);
  tambah('Akun jurnal terdaftar di CoA', kodeAsing.length===0,
    kodeAsing.length ? `${kodeAsing.length} kode akun tidak dikenal` : 'Semua akun dikenal',
    kodeAsing.slice(0,20).map(c=>`${c} dipakai pada ${asing[c].slice(0,4).join(', ')}`));

  /* 4. Persamaan akuntansi */
  const saldo = {};
  gj.forEach(e=>(e.lines||[]).forEach(l=>{
    if(l.account) saldo[l.account] = (saldo[l.account]||0) + (+l.debit||0) - (+l.credit||0);
  }));
  let aset=0, lia=0, neto=0, pend=0, beb=0;
  Object.entries(saldo).forEach(([c,v])=>{
    const t = (coaByCode(c)||{}).type;
    if(t==='Aset') aset+=v;
    else if(t==='Liabilitas') lia+=-v;
    else if(t==='Aset Netto') neto+=-v;
    else if(t==='Pendapatan') pend+=-v;
    else if(t==='Beban'||t==='Biaya') beb+=v;
  });
  const surplus = pend-beb, selisih = aset-(lia+neto+surplus);
  tambah('Aset = Liabilitas + Aset Neto + Surplus', Math.abs(selisih)<0.5,
    Math.abs(selisih)<0.5 ? 'Neraca seimbang' : `Selisih ${rp(selisih)}`,
    [`Aset ${rp(aset)}`, `Liabilitas ${rp(lia)}`, `Aset Neto ${rp(neto)}`,
     `Surplus (Pendapatan ${rp(pend)} − Beban ${rp(beb)}) ${rp(surplus)}`]);

  /* 5. Nomor dokumen tidak kembar */
  const kembar = [];
  const cekKembar = (arr, ambil, nama) => {
    const c = {};
    (arr||[]).forEach(x=>{ const v=ambil(x); if(v) c[v]=(c[v]||0)+1; });
    Object.entries(c).filter(([,n])=>n>1).forEach(([v,n])=>kembar.push(`${nama}: ${v} muncul ${n}×`));
  };
  cekKembar(S.data.cash_expenses, x=>x.doc, 'Pengeluaran Tunai');
  cekKembar(S.data.cash_receipts, x=>x.doc, 'Penerimaan Tunai');
  cekKembar(S.data.ar_invoices, x=>x.number, 'Invoice Penerimaan');
  cekKembar(S.data.ap_invoices, x=>x.number, 'Invoice Penagihan');
  cekKembar(S.data.cash_advances, x=>x.form, 'Uang Muka');
  cekKembar(S.data.advance_settlements, x=>x.form, 'Pertanggungjawaban');
  cekKembar(S.data.accounts, x=>x.code, 'Chart of Accounts');
  tambah('Nomor dokumen tidak kembar', kembar.length===0,
    kembar.length ? `${kembar.length} nomor kembar` : 'Tidak ada nomor kembar', kembar.slice(0,20));

  /* 6. Transaksi berstatus Sudah Dijurnal harus muncul di Jurnal Umum */
  const noJurnal = new Set(gj.map(e=>e.no));
  const hilang = [];
  (S.data.cash_receipts||[]).forEach(r=>{ if(r.status==='Sudah Dijurnal' && !noJurnal.has(r.doc))
    hilang.push(`Penerimaan Tunai ${r.doc}`); });
  (S.data.cash_expenses||[]).forEach(r=>{ if(r.status==='Sudah Dijurnal' && !noJurnal.has(r.doc))
    hilang.push(`Pengeluaran Tunai ${r.doc}`); });
  tambah('Transaksi Sudah Dijurnal ada di Jurnal Umum', hilang.length===0,
    hilang.length ? `${hilang.length} transaksi tidak ditemukan jurnalnya` : 'Semua tercatat',
    hilang.slice(0,20));

  /* 7. Referensi antar modul tidak menggantung */
  const yatim = [];
  (S.data.advance_settlements||[]).forEach(s=>{
    if(s.advance_form && !advByForm(s.advance_form))
      yatim.push(`Pertanggungjawaban ${s.form} menunjuk uang muka ${s.advance_form} yang tidak ada`); });
  (S.data.receipt_journals||[]).forEach(j=>{
    if(j.invoice_id && !(S.data.ar_invoices||[]).some(i=>i.id===j.invoice_id))
      yatim.push(`Jurnal ${j.no} menunjuk invoice yang sudah tidak ada`); });
  (S.data.journal_approvals||[]).forEach(a=>{
    if(a.status==='Menunggu' && a.adv_id && !(S.data.cash_advances||[]).some(x=>x.id===a.adv_id))
      yatim.push(`Approval ${a.ref} menunggu, tapi uang mukanya sudah tidak ada`); });
  tambah('Referensi antar modul utuh', yatim.length===0,
    yatim.length ? `${yatim.length} referensi menggantung` : 'Semua referensi utuh', yatim.slice(0,20));

  /* 8. Realisasi anggaran wajar */
  const anehAnggaran = [];
  (S.data.budgets||[]).forEach(b=>{
    let real = 0; try{ real = bReal(b); }catch(e){ return; }
    const pagu = (+b.budget_cur || +b.budget_prev || 0);
    if(real < 0) anehAnggaran.push(`${b.code} (${b.year}) realisasi negatif ${rp(real)}`);
    else if(pagu > 0 && real > pagu * 1.5)
      anehAnggaran.push(`${b.code} (${b.year}) realisasi ${rp(real)} jauh melebihi pagu ${rp(pagu)}`);
  });
  tambah('Realisasi anggaran wajar', anehAnggaran.length===0,
    anehAnggaran.length ? `${anehAnggaran.length} anggaran perlu ditinjau` : 'Tidak ada kejanggalan',
    anehAnggaran.slice(0,20));

  /* 9. Antrean approval bersih */
  const antrean = [];
  (S.data.journal_approvals||[]).forEach(a=>{
    if(a.status!=='Menunggu') return;
    const src = a.adv_id ? (S.data.cash_advances||[]).find(x=>x.id===a.adv_id)
      : a.exp_id ? (S.data.cash_expenses||[]).find(x=>x.id===a.exp_id)
      : a.stl_id ? (S.data.advance_settlements||[]).find(x=>x.id===a.stl_id)
      : a.ap_id ? (S.data.ap_invoices||[]).find(x=>x.id===a.ap_id) : null;
    if(src && /Sudah Dijurnal|Disetujui|Approved|Ditolak/.test(src.status||''))
      antrean.push(`${a.ref} masih menunggu, padahal sumbernya sudah "${src.status}"`);
  });
  tambah('Antrean approval sesuai status sumber', antrean.length===0,
    antrean.length ? `${antrean.length} antrean tertinggal` : 'Antrean bersih', antrean.slice(0,20));

  /* 10. Integritas Neraca Pembuka */
  const obMasalah = [];
  const obData = S.data.opening_balance;
  if(obData && Array.isArray(obData.lines) && obData.lines.length){
    const obT = obTotals();
    if(!obT.balanced)
      obMasalah.push(`Neraca pembuka belum seimbang — selisih ${rp(Math.abs(obT.diff))}`);
    obData.lines.forEach(l=>{
      if(!l.account){ obMasalah.push('Ada baris neraca pembuka tanpa akun'); return; }
      if(obIsInvoiceLine(l) && !obInvoices(l).length)
        obMasalah.push(`Baris ${l.account} berkategori ${l.category} belum memiliki rincian invoice saldo awal`);
      if(obIsInvoiceLine(l) && (+l.debit || +l.credit))
        obMasalah.push(`Baris ${l.account} berkategori ${l.category} masih menyimpan nilai manual — nilainya harus murni dari invoice`);
    });
    /* Invoice saldo awal harus bertanggal tidak melewati Tanggal Neraca Pembuka
       dan tidak boleh ikut alur jurnal piutang/utang */
    const tglOb = obDateSet();
    (S.data.ar_invoices||[]).filter(r=>r.source==='Opening Balance').forEach(r=>{
      if(r.date > tglOb) obMasalah.push(`Invoice piutang saldo awal ${r.number} bertanggal ${r.date}, melewati tanggal neraca pembuka`);
      if(!r.receivable_acc) obMasalah.push(`Invoice piutang saldo awal ${r.number} belum menunjuk akun piutang`);
    });
    (S.data.ap_invoices||[]).filter(r=>r.source==='Opening Balance').forEach(r=>{
      if(r.date > tglOb) obMasalah.push(`Invoice utang saldo awal ${r.number} bertanggal ${r.date}, melewati tanggal neraca pembuka`);
      if(!r.payable_acc) obMasalah.push(`Invoice utang saldo awal ${r.number} belum menunjuk akun utang`);
      if(r.status==='Sudah Dijurnal') obMasalah.push(`Invoice utang saldo awal ${r.number} berstatus Sudah Dijurnal — berpotensi terjurnal dua kali`);
    });
    /* Akumulasi penyusutan aset s/d Neraca Pembuka harus tercermin di baris
       neraca pembuka akun Akumulasi Penyusutan (kontra-aset, sisi kredit) */
    const perAkun = {};
    (S.data.assets||[]).forEach(a=>{
      if(!isDepreciable(a) || !a.accum_dep_account) return;
      perAkun[a.accum_dep_account] = (perAkun[a.accum_dep_account]||0) + accumAtOb(a);
    });
    Object.entries(perAkun).forEach(([kode, nilai])=>{
      if(nilai < 0.5) return;
      const baris = (obData.lines||[]).filter(l=>l.account===kode);
      const diOb = baris.reduce((t,l)=>t+obLineCredit(l)-obLineDebit(l), 0);
      if(!baris.length)
        obMasalah.push(`Akun ${kode} (akumulasi penyusutan) belum ada di neraca pembuka — seharusnya ${rp(nilai)} di sisi kredit`);
      else if(Math.abs(diOb - nilai) > 0.5)
        obMasalah.push(`Akumulasi penyusutan akun ${kode} di neraca pembuka ${rp(diOb)}, sedangkan hasil hitung aset ${rp(nilai)}`);
    });
    (S.data.assets||[]).forEach(a=>{
      if(isDepreciable(a) && !a.accum_dep_account)
        obMasalah.push(`Aset ${a.code} belum menunjuk Akun Akumulasi Penyusutan`);
    });
  }
  tambah('Neraca pembuka utuh', obMasalah.length===0,
    obMasalah.length ? `${obMasalah.length} hal perlu dibereskan`
      : (obData && (obData.lines||[]).length ? 'Seimbang & rincian lengkap' : 'Belum ada neraca pembuka'),
    obMasalah.slice(0,20));

  /* 11. Jurnal yang belum diposting — belum memengaruhi Buku Besar */
  const belumPosting = [];
  (S.data.general_journals||[]).filter(g=>(g.status||'Posted')!=='Posted').forEach(g=>
    belumPosting.push(`Jurnal Umum ${g.no} (${g.date||'-'}) masih Draft`));
  (S.data.receipt_journals||[]).filter(j=>j.status!=='Posted' && j.status!=='Ditolak').forEach(j=>
    belumPosting.push(`Jurnal Penerimaan ${j.no} berstatus ${j.status||'Draft'}`));
  (S.data.receivable_journals||[]).filter(j=>j.status!=='Posted' && j.status!=='Ditolak').forEach(j=>
    belumPosting.push(`Jurnal Piutang ${j.no} berstatus ${j.status||'Draft'}`));
  (S.data.ap_invoices||[]).filter(r=>r.pay_status==='Lunas' && r.payj_stage!=='Sudah Dijurnal').forEach(r=>
    belumPosting.push(`Pembayaran invoice ${r.number} sudah lunas tetapi jurnal pembayarannya belum diposting`));
  /* Jurnal penyusutan yang periodenya sudah lewat tetapi belum disetujui */
  (S.data.assets||[]).filter(a=>{ try{ return isDepreciable(a); }catch(e){ return false; } }).forEach(a=>{
    let lewat = 0;
    try{
      lewat = depMonthsOf(a).filter(ym => ym < curYM() && !depJournalOf(a.code, ym)).length;
    }catch(e){ lewat = 0; }
    if(lewat) belumPosting.push(`Aset ${a.code} — ${lewat} bulan penyusutan yang sudah lewat belum dijurnal`);
  });
  tambah('Jurnal sudah diposting', belumPosting.length===0,
    belumPosting.length ? `${belumPosting.length} jurnal belum masuk Buku Besar`
      : 'Tidak ada jurnal menggantung',
    belumPosting.slice(0,20));

  /* 12. Galat runtime yang terekam */
  tambah('Tidak ada galat runtime terekam', DIAG_LOG.length===0,
    DIAG_LOG.length ? `${DIAG_LOG.length} galat terekam sesi ini` : 'Bersih',
    DIAG_LOG.slice(-20).map(g=>`[${g.waktu.slice(11,19)}] ${g.menu} — ${g.pesan} (${g.berkas}:${g.baris})`));

  return hasil;
}

function renderDiagnostics(){
  diagPasangPerekam();
  $('#content').innerHTML = `
    <div class="card">
      <div class="fsect-head">
        <div>
          <h3 style="margin:0">Pemeriksaan Sistem</h3>
          <div class="muted" style="font-size:12px">Menguji aturan yang seharusnya selalu benar. Jalankan setelah input data atau setelah ada perubahan aplikasi.</div>
        </div>
        <div style="display:flex; gap:8px">
          <button class="btn btn-ghost btn-sm" id="diagSalin">Salin Hasil</button>
          <button class="btn btn-blue btn-sm" id="diagRun">Jalankan Pemeriksaan</button>
        </div>
      </div>
      <div id="diagHasil" style="margin-top:14px"><div class="muted">Tekan “Jalankan Pemeriksaan”.</div></div>
    </div>`;
  const gambar = ()=>{
    const t0 = performance.now();
    const hasil = diagJalankan();
    const durasi = Math.round(performance.now()-t0);
    const gagal = hasil.filter(h=>!h.lolos).length;
    $('#diagHasil').innerHTML = `
      <div class="stl-cards" style="grid-template-columns:repeat(3,1fr)">
        <div class="stl-card"><span>Aturan Diuji</span><b>${hasil.length}</b></div>
        <div class="stl-card"><span>Lolos</span><b style="color:#0E8A60">${hasil.length-gagal}</b></div>
        <div class="stl-card"><span>Perlu Ditelusuri</span><b style="color:${gagal?'#C23333':'#0E8A60'}">${gagal}</b></div>
      </div>
      <div class="muted" style="font-size:11px;margin:8px 0 12px">Selesai dalam ${durasi} md · ${fmtDT(new Date())}</div>
      ${hasil.map(h=>`
        <div class="dg-item ${h.lolos?'ok':'bad'}">
          <div class="dg-head">
            <span class="chip ${h.lolos?'up':'down'}">${h.lolos?'Lolos':'Perlu ditelusuri'}</span>
            <b>${esc(h.nama)}</b>
            <span class="muted" style="font-size:12px">${esc(h.ringkas)}</span>
          </div>
          ${h.rincian.length?`<ul class="dg-list">${h.rincian.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}
        </div>`).join('')}`;
    window.__diagHasil = hasil;
  };
  $('#diagRun').addEventListener('click', gambar);
  $('#diagSalin').addEventListener('click', ()=>{
    const h = window.__diagHasil || [];
    const teks = h.map(x=>`${x.lolos?'[LOLOS]':'[PERIKSA]'} ${x.nama} — ${x.ringkas}\n` +
      x.rincian.map(r=>'   · '+r).join('\n')).join('\n');
    navigator.clipboard?.writeText(teks);
    toast('Hasil pemeriksaan disalin');
  });
  gambar();
}

function renderAccounts(){
  S.coa = S.coa || {q:'', type:'', cls:''};
  $('#content').innerHTML = `
    <div class="toolbar">
      <div class="search-wrap">${IC.search}
        <input class="search-input" id="coaQ" type="search" placeholder="Cari kode, nama akun, kategori, atau deskripsi…" value="${esc(S.coa.q)}" aria-label="Cari akun">
      </div>
      <select class="mini" id="coaType" aria-label="Filter tipe akun">
        <option value="">Semua Tipe</option>
        ${fOptionTags(COA_TYPES, (S.data.accounts||[]).map(a=>a.type), S.coa.type)}
      </select>
      <select class="mini" id="coaCls" aria-label="Filter klasifikasi">
        <option value="">Header &amp; Detail</option>
        <option ${S.coa.cls==='Header'?'selected':''}>Header</option>
        <option ${S.coa.cls==='Detail'?'selected':''}>Detail</option>
      </select>
      ${fResetBtn('coaReset', ['q','type','cls'].filter(k=>String(S.coa[k]||'').trim()).length)}
      <button class="btn btn-ghost" id="coaPdf" style="margin-left:auto" title="Unduh Chart of Accounts sebagai PDF (sesuai filter aktif)">${IC.download} PDF</button>
      <button class="btn btn-ghost" id="coaXls" title="Unduh Chart of Accounts sebagai Excel (sesuai filter aktif)">${IC.download} Excel</button>
      <button class="btn btn-gold" id="coaAdd" ${hasPerm('manage_coa')?'':'disabled'}>${IC.plus} Tambah Akun</button>
    </div>
    <div class="card table-card">
      <div class="table-wrap">
        <table class="data coa-table">
          <thead><tr>
            <th style="width:76px">Kode</th><th>Nama Akun</th><th>Tipe Akun</th><th>Kategori</th>
            <th>Klasifikasi</th><th>Saldo Normal</th><th>Tipe Dana</th><th>Status</th><th style="width:90px"></th>
          </tr></thead>
          <tbody id="coaBody"></tbody>
        </table>
      </div>
      <div class="table-foot"><span id="coaInfo"></span></div>
    </div>`;
  $('#coaReset')?.addEventListener('click', ()=>{
    Object.assign(S.coa, { q:'', type:'', cls:'' }); renderAccounts(); });
  $('#coaQ').addEventListener('input', e=>{ S.coa.q=e.target.value; drawCoaTable(); });
  $('#coaType').addEventListener('change', e=>{ S.coa.type=e.target.value; drawCoaTable(); });
  $('#coaCls').addEventListener('change', e=>{ S.coa.cls=e.target.value; drawCoaTable(); });
  $('#coaAdd').addEventListener('click', (e)=>{ if(e.currentTarget.disabled || !hasPerm('manage_coa')) return; openAccountForm(null); });
  $('#coaPdf').addEventListener('click', exportCoaPdf);
  $('#coaXls').addEventListener('click', exportCoaExcel);
  drawCoaTable();
}

function coaRows(){
  const q = S.coa.q.trim().toLowerCase();
  return (S.data.accounts||[]).filter(a=>{
    if(!fEq(a.type, S.coa.type)) return false;
    if(!fEq(a.classification, S.coa.cls)) return false;
    if(q && ![a.code,a.name,a.category,a.description].some(v=>(v||'').toLowerCase().includes(q))) return false;
    return true;
  }).sort((a,b)=>a.code.localeCompare(b.code));
}

function drawCoaTable(){
  const rows = coaRows();
  $('#coaBody').innerHTML = rows.length ? rows.map(a=>`
    <tr class="${a.classification==='Header'?'coa-header':''}">
      <td class="coa-code">${esc(a.code)}</td>
      <td class="coa-name"${a.description?` title="${esc(a.description)}"`:''}>${esc(a.name)}</td>
      <td>${esc(a.type)}</td>
      <td>${esc(a.category||'—')}</td>
      <td><span class="badge ${a.classification==='Header'?'rel':'aktif'}" style="${a.classification==='Header'?'':'background:var(--sky-100);color:var(--blue-600)'}">${esc(a.classification)}</span></td>
      <td>${esc(a.normal_balance||'—')}</td>
      <td class="muted">${esc(a.fund_type||'—')}</td>
      <td><span class="badge ${a.status==='Aktif'?'aktif':'meninggal'}">${esc(a.status)}</span></td>
      <td class="row-act" style="text-align:right">
        ${(a.code.startsWith('111') && a.type==='Aset' && a.classification==='Detail')
          ? `<button class="icon-btn coa-kbdetail" data-code="${esc(a.code)}" title="Detail mutasi kas & bank" aria-label="Detail kas & bank" style="color:var(--blue-600)">${IC.eye}</button>` : ''}
        <button class="icon-btn coa-edit" data-code="${esc(a.code)}" title="Ubah" aria-label="Ubah akun" ${hasPerm('manage_coa')?'':'disabled'}>${IC.edit}</button>
        <button class="icon-btn danger coa-del" data-code="${esc(a.code)}" title="Hapus" aria-label="Hapus akun" ${hasPerm('manage_coa')?'':'disabled'}>✕</button>
      </td>
    </tr>`).join('') : `<tr><td colspan="9" style="text-align:center;padding:34px;color:var(--muted)">Tidak ada akun yang cocok.</td></tr>`;
  $('#coaInfo').textContent = `${fmtN(rows.length)} dari ${fmtN((S.data.accounts||[]).length)} akun`;
  $$('.coa-kbdetail').forEach(b=>b.addEventListener('click', ()=>openCashBankAccountDetail(b.dataset.code)));
  $$('.coa-edit').forEach(b=>b.addEventListener('click', ()=>{
    openAccountForm(S.data.accounts.find(a=>a.code===b.dataset.code));
  }));
  $$('.coa-del').forEach(b=>b.addEventListener('click', async ()=>{
    const a = S.data.accounts.find(x=>x.code===b.dataset.code);
    if(!a) return;
    /* Periksa dulu apakah akun punya anak atau sudah dipakai, supaya
       pengguna tahu alasannya sebelum mengklik konfirmasi. */
    let cek = null;
    try{ cek = await apiCoaUsage(a.code); }catch(e){}
    const anak = (cek && cek.children) || [];
    const pakai = (cek && cek.usage) || [];

    if(a.classification === 'Header' && anak.length){
      return Swal.fire({icon:'warning', title:'Akun Header Masih Punya Detail',
        html:`Akun <b>${esc(a.code)} — ${esc(a.name)}</b> masih memiliki `
           + `<b>${anak.length}</b> akun detail di bawahnya:<br><br>`
           + `<span style="font-size:12px">${anak.slice(0,8).map(x=>esc(x.code+' '+x.name)).join('<br>')}`
           + `${anak.length>8?'<br>…dan '+(anak.length-8)+' lainnya':''}</span><br><br>`
           + `Hapus atau pindahkan akun detail tersebut lebih dahulu.`});
    }
    if(pakai.length){
      const total = pakai.reduce((s2,p)=>s2+p.jumlah,0);
      return Swal.fire({icon:'warning', title:'Akun Sudah Dipakai',
        html:`Akun <b>${esc(a.code)} — ${esc(a.name)}</b> sudah dipakai pada `
           + `<b>${total}</b> data sehingga tidak dapat dihapus:<br><br>`
           + `<span style="font-size:12px">${pakai.map(p=>`${esc(p.menu)} — ${p.jumlah} data`).join('<br>')}</span><br><br>`
           + `Hapus atau ubah data tersebut lebih dahulu. Bila hanya ingin menyembunyikannya `
           + `dari daftar pilihan, ubah statusnya menjadi Nonaktif lewat tombol Ubah.`});
    }

    const ket = a.classification === 'Header'
      ? 'Akun header ini tidak memiliki akun detail dan belum dipakai.'
      : 'Akun ini belum dipakai pada jurnal maupun transaksi.';
    if(!confirm(`Hapus akun ${a.code} — ${a.name}?\n\n${ket}`)) return;
    try{
      await apiCoaDelete(a.code);
      S.data.accounts = S.data.accounts.filter(x=>x.code!==a.code);
      toast(`Akun ${a.code} dihapus`); drawCoaTable();
    }catch(err){ Swal.fire(err.message); }
  }));
}

function coaFilterText(){
  const parts = [];
  if(S.coa.q.trim()) parts.push(`Kata kunci: "${S.coa.q.trim()}"`);
  if(S.coa.type) parts.push(`Tipe: ${S.coa.type}`);
  if(S.coa.cls) parts.push(`Klasifikasi: ${S.coa.cls}`);
  return parts.join('  ·  ');
}

function exportCoaExcel(){
  if(!libsReady('xlsx')) return;
  const rows = coaRows(), filt = coaFilterText();
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.map(a=>({
    'Kode':a.code, 'Nama Akun':a.name, 'Tipe Akun':a.type, 'Kategori':a.category||'-',
    'Klasifikasi':a.classification, 'Saldo Normal':a.normal_balance||'-',
    'Tipe Dana':a.fund_type||'-', 'Status':a.status, 'Deskripsi':a.description||'-'
  }))), 'Chart of Accounts');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Info':'Tanggal Export','Nilai':TODAY.toLocaleDateString('id-ID')},
    {'Info':'Filter Aktif','Nilai':filt || 'Tidak ada (seluruh akun)'},
    {'Info':'Jumlah Akun','Nilai':`${rows.length} dari ${(S.data.accounts||[]).length}`}
  ]), 'Info Export');
  XLSX.writeFile(wb, `ecclivion-chart-of-accounts-${today8()}.xlsx`);
  toast(`Excel berisi ${fmtN(rows.length)} akun berhasil diunduh`);
}

function exportCoaPdf(){
  if(!libsReady('pdf')) return;
  const rows = coaRows(), filt = coaFilterText();
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Chart of Accounts — Bagan Akun Keuangan',
    `${fmtN(rows.length)} akun${filt?' (sesuai filter aktif)':''} · ${TODAY.toLocaleDateString('id-ID')}`);
  if(filt){
    doc.setFont('helvetica','italic'); doc.setFontSize(8.5); doc.setTextColor(122,82,0);
    doc.text(`Filter aktif — ${filt}`, 28, y); y += 14;
  }
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['Kode','Nama Akun','Tipe Akun','Kategori','Klasifikasi','Saldo Normal','Tipe Dana','Status','Deskripsi']],
    body: rows.map(a=>[a.code, a.name, a.type, a.category||'—', a.classification,
      a.normal_balance||'—', a.fund_type||'—', a.status, a.description||'—']),
    columnStyles:{ 0:{cellWidth:44, fontStyle:'bold'}, 1:{cellWidth:150}, 8:{cellWidth:200} },
    didParseCell: d => {
      if(d.section==='body' && rows[d.row.index] && rows[d.row.index].classification==='Header'){
        d.cell.styles.fillColor = [222,232,244];
        d.cell.styles.fontStyle = 'bold';
        d.cell.styles.textColor = NAVY;
      }
    }
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-chart-of-accounts-${today8()}.pdf`);
  toast(`PDF berisi ${fmtN(rows.length)} akun berhasil diunduh`);
}

/* Kategori akun ditampilkan menurut susunan Akuntansi (bukan abjad):
   Aset Lancar → Piutang → Aset Tidak Lancar → Liabilitas Jangka Pendek → Utang →
   Liabilitas Jangka Panjang → Aset Neto → Pendapatan → Beban.
   Kategori lain yang sudah dipakai di data ikut ditampilkan pada kelompoknya. */
const COA_CATEGORIES = ['Aset Lancar','Piutang','Aset Tidak Lancar','Liabilitas Jangka Pendek',
  'Utang','Liabilitas Jangka Panjang','Aset Neto','Pendapatan','Beban'];
function coaCategoryRank(c){
  const i = COA_CATEGORIES.indexOf(c);
  if(i >= 0) return i * 10;
  const t = String(c||'').toLowerCase();          // kategori turunan mengikuti kelompok induknya
  if(t.startsWith('aset lancar')) return 0 + 1;
  if(t.startsWith('piutang')) return 10 + 1;
  if(t.startsWith('aset tidak lancar')) return 20 + 1;
  if(t.includes('jangka pendek')) return 30 + 1;
  if(t.startsWith('utang') || t.startsWith('hutang')) return 40 + 1;
  if(t.includes('jangka panjang')) return 50 + 1;   // termasuk "Kewajiban Jangka Panjang"
  if(t.startsWith('aset neto')) return 60 + 1;
  if(t.startsWith('pendapatan')) return 70 + 1;
  if(t.startsWith('beban') || t.startsWith('biaya')) return 80 + 1;
  return 999;
}
function coaCategoryList(){ return [...COA_CATEGORIES]; }

/* Padankan kategori lama ke salah satu kategori akuntansi baku */
function coaCategoryNorm(c){
  if(!c) return null;
  if(COA_CATEGORIES.includes(c)) return c;
  const t = String(c).toLowerCase();
  if(t.startsWith('aset lancar')) return 'Aset Lancar';
  if(t.startsWith('piutang')) return 'Piutang';
  if(t.startsWith('aset tidak lancar')) return 'Aset Tidak Lancar';
  if(t.includes('jangka pendek')) return 'Liabilitas Jangka Pendek';
  if(t.startsWith('utang') || t.startsWith('hutang')) return 'Utang';
  if(t.includes('jangka panjang')) return 'Liabilitas Jangka Panjang';
  if(t.startsWith('aset neto') || t.startsWith('aset netto')) return 'Aset Neto';
  if(t.startsWith('pendapatan')) return 'Pendapatan';
  if(t.startsWith('beban') || t.startsWith('biaya')) return 'Beban';
  return null;
}

function openAccountForm(item){
  const isNew = !item;
  if (!hasPerm('manage_coa')) {
    Swal.fire('Anda tidak memiliki izin untuk mengelola Chart of Accounts.');
    return;
  }
  const v = item || {code:'', name:'', type:'Aset', category:'', classification:'Detail',
    normal_balance:'', fund_type:'', status:'Aktif', description:''};
  const cats = coaCategoryList();
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="${isNew?'Tambah':'Ubah'} akun">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:13px">${isNew?'+':esc(v.code)}</div>
        <div><h2>${isNew?'Tambah Akun':'Ubah Akun'}</h2>
        <div class="mh-sub">Chart of Accounts · Bagan akun keuangan</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="form-grid">
          ${fInput('code','Kode Akun *', v.code)}
          ${fInput('name','Nama Akun *', v.name)}
          ${fSelect('type','Tipe Akun *', v.type, COA_TYPES)}
          <div class="f-item"><label for="f_category">Kategori</label>
            <input id="f_category" name="category" value="${esc(v.category||'')}" list="catList" autocomplete="off">
            <datalist id="catList">${cats.map(c=>`<option value="${esc(c)}"></option>`).join('')}</datalist>
          </div>
          ${fSelect('classification','Klasifikasi *', v.classification, ['Header','Detail'])}
          ${fSelect('normal_balance','Saldo Normal', v.normal_balance||'', ['','Debit','Kredit'])}
          ${fSelect('fund_type','Tipe Dana', v.fund_type||'', ['','Tanpa Pembatasan','Dengan Pembatasan'])}
          ${fSelect('status','Status *', v.status, ['Aktif','Nonaktif'])}
          ${fInput('description','Deskripsi', v.description||'', 'text', true)}
        </div>
        <div class="empty-note" style="margin-top:12px">Akun <b>Header</b> adalah kelompok/induk (mis. 11000 Aset Lancar) dan tidak menampung transaksi;
          akun <b>Detail</b> dipakai untuk mencatat transaksi pada modul Keuangan.</div>
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" id="cancelBtn">Batal</button>
        <button class="btn btn-gold" id="saveBtn">${isNew?'Simpan Akun':'Simpan Perubahan'}</button>
      </div>
    </div>`);
  if(!isNew) box.el.querySelector('[name="code"]').disabled = true;
  const f = n => box.el.querySelector(`[name="${n}"]`);
  box.el.querySelector('#cancelBtn').addEventListener('click', box.close);
  box.el.querySelector('#saveBtn').addEventListener('click', async e=>{
    const code = f('code').value.trim(), name = f('name').value.trim();
    if(!code || !name){ Swal.fire('Kode dan Nama Akun wajib diisi.'); return; }
    if(isNew && (S.data.accounts||[]).some(a=>a.code===code)){ Swal.fire(`Kode ${code} sudah dipakai.`); return; }
    const rec = { code, name, type:f('type').value,
      category:f('category').value.trim() || null,
      classification:f('classification').value,
      normal_balance:f('normal_balance').value || null,
      fund_type:f('fund_type').value || null,
      status:f('status').value,
      description:f('description').value.trim() || null };
    e.target.disabled = true;
    try{
      if(isNew){ await apiCoaAdd(rec); (S.data.accounts ||= []).push(rec); }
      else { await apiCoaSave(rec); Object.assign(item, rec); }
      toast(isNew ? 'Akun tersimpan' : 'Perubahan tersimpan');
      box.close(); drawCoaTable();
    }catch(err){ e.target.disabled=false; Swal.fire(err.message); }
  });
}
