/* Ecclivion — 10-pengeluaran.js
   Pengeluaran: uang muka, pertanggungjawaban, tunai, penagihan, jurnal
   Bagian dari app.js yang dipecah per modul. Urutan pemuatan
   ditentukan di index.html dan tidak boleh diubah. */
"use strict";
/* ============================================================
   PENGELUARAN UANG MUKA (cash advances)
   ============================================================ */
const ADV_METHODS = ['transfer','tunai','cek/giro'];
const ADV_STATUSES = ['Draft','Pending','Approved','Rejected','Draft Jurnal','Diajukan untuk Jurnal','Sudah Dijurnal'];
const apiAdvanceAdd  = r => apiCall('/api/cash-advances','POST',r);
const apiAdvanceSave = r => apiCall(`/api/cash-advances/${r.id}`,'PUT',r);
const apiAdvanceDel  = id => apiCall(`/api/cash-advances/${id}`,'DELETE');

const advStatusChip = st => st==='Sudah Dijurnal'
  ? `<span class="chip" style="background:#EDE9FE;color:#6D28D9">Sudah Dijurnal</span>`
  : st==='Diajukan untuk Jurnal' ? `<span class="chip" style="background:#DDF6FB;color:#0E7490">Diajukan untuk Jurnal</span>`
  : st==='Draft Jurnal' ? `<span class="chip" style="background:#E7EEFB;color:#1257A6">Draft Jurnal</span>`
  : st==='Diajukan Jurnal' ? `<span class="chip" style="background:#DDF6FB;color:#0E7490">Diajukan Jurnal</span>`
  : st==='Sudah Dijurnal' ? `<span class="chip" style="background:#EDE9FE;color:#6D28D9">Sudah Dijurnal</span>`
  : st==='Draft Jurnal' ? `<span class="chip" style="background:#E7EEFB;color:#1257A6">Draft Jurnal</span>`
  : st==='Diajukan Jurnal' ? `<span class="chip" style="background:#DDF6FB;color:#0E7490">Diajukan Jurnal</span>`
  : st==='Approved' ? `<span class="chip up">Approved</span>`
  : st==='Rejected' ? `<span class="chip down">Rejected</span>`
  : st==='Pending' ? `<span class="chip" style="background:#FFE9C7;color:#B07800">Pending</span>`
  : `<span class="chip flat">Draft</span>`;
const advItemTotal = a => (a.items||[]).reduce((s,it)=>s+(+it.unit||0)*(+it.price||0),0);
const fmtDLong = s => { if(!s) return '—'; const d=new Date(s+'T00:00:00');
  const days=['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
  const mons=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
  return `${days[d.getDay()]}, ${d.getDate()} ${mons[d.getMonth()]} ${d.getFullYear()}`; };
const advAmount = a => (a.items&&a.items.length) ? advItemTotal(a) : (+a.amount||0);

/* Ringkasan anggaran kegiatan terkait uang muka */
/* Cocokkan nama departemen kegiatan dengan opsi di daftar Bidang/Departemen
   (toleran terhadap "&" vs "dan", tambahan tanda kurung, dan beda spasi/kapital). */
function deptNorm(x){
  return String(x||'').toLowerCase()
    .replace(/\(.*?\)/g,' ')          // buang keterangan dalam kurung
    .replace(/&/g,' dan ')
    .replace(/[^a-z0-9]+/g,' ').trim();
}
/* Daftar Anggaran Pengeluaran yang sesuai Bidang/Departemen terpilih.
   Departemen kegiatan dipakai sebagai acuan utama (penulisannya paling lengkap),
   dengan cadangan ke departemen pada baris anggaran. */
/* Nama kegiatan / anggaran dari kode anggaran (bukan kode CoA) */
function budgetActName(code){
  if(!code) return '';
  const b = (S.data.budgets||[]).find(x=>x.code===code && x.type==='Pengeluaran')
         || (S.data.budgets||[]).find(x=>x.code===code);
  if(b && b.name) return b.name;
  const a = actByCode(code);
  if(a && a.name) return a.name;
  return (coaByCode(code)||{}).name || '';
}

function expBudgetsForDept(dept){
  const all = (S.data.budgets||[]).filter(b=>b.type==='Pengeluaran');
  if(!dept) return all;
  const hit = all.filter(b=>{
    const a = actByCode(b.code);
    if(a && a.department && matchDeptOption(a.department, [dept])===dept) return true;
    return !!(b.department && matchDeptOption(b.department, [dept])===dept);
  });
  return hit.length ? hit : all;   // bila tak ada yang cocok, tampilkan semua agar tidak buntu
}

function matchDeptOption(name, options){
  const t = deptNorm(name); if(!t) return '';
  let hit = options.find(o=>deptNorm(o)===t);
  if(hit) return hit;
  hit = options.find(o=>{ const n=deptNorm(o); return n && (n.includes(t)||t.includes(n)); });
  if(hit) return hit;
  const tw = t.split(' ').filter(w=>w.length>3);
  let best='', score=0;
  options.forEach(o=>{ const ow=deptNorm(o).split(' ');
    const sc = tw.filter(w=>ow.includes(w)).length;
    if(sc>score){ score=sc; best=o; } });
  return score>=2 ? best : '';
}

/* Nama Kegiatan mengikuti Bidang/Departemen terpilih — dipakai form Uang Muka & Pengeluaran Tunai.
   Form harus memiliki [name=department], [name=act], #f_code, #actByDeptList, dan #actByDeptHint.
   Mengembalikan fungsi pencari bidang pemilik suatu kegiatan (untuk validasi saat simpan). */
function wireActByDept(box, acts, depts, onChange){
  const f = n => box.el.querySelector(`[name="${n}"]`), codeEl = box.el.querySelector('#f_code');
  /* Dicocokkan ke seluruh daftar (bukan hanya bidang terpilih) agar nama yang mirip,
     mis. "Komisi Dewasa" dan "Komisi Dewasa Muda", tidak tertukar. */
  const deptOfAct = a => (a && a.department) ? matchDeptOption(a.department, depts) : '';
  const clearAct = () => { f('act').value = ''; codeEl.value = ''; };
  function refresh(){
    const dept = f('department').value, list = dept ? acts.filter(a=>deptOfAct(a)===dept) : acts;
    box.el.querySelector('#actByDeptList').innerHTML =
      list.map(a=>`<option value="${esc(a.code)} - ${esc(a.name)}"></option>`).join('');
    box.el.querySelector('#actByDeptHint').textContent = !dept ? ''
      : list.length ? `${list.length} kegiatan pada ${dept}`
      : `Belum ada kegiatan pengeluaran untuk ${dept}. Atur di menu Kegiatan.`;
  }
  refresh();
  f('department').addEventListener('change', ()=>{
    const dept = f('department').value;
    if(dept && deptOfAct(actByCode(codeEl.value))!==dept) clearAct();   // kegiatan lama bukan milik bidang ini
    refresh(); onChange();
  });
  f('act').addEventListener('change', ()=>{
    const code = (f('act').value.match(/^([\d.]+)/)||[])[1];
    const a = acts.find(x=>x.code===code), dept = f('department').value;
    if(a && dept && deptOfAct(a)!==dept){
      clearAct();
      Swal.fire(`Kegiatan "${a.name}" bukan milik ${dept}. Pilih kegiatan yang sesuai dengan Bidang / Departemen.`);
    } else {
      codeEl.value = a ? a.code : '';
      if(a && !dept && deptOfAct(a)){ f('department').value = deptOfAct(a); refresh(); }
    }
    onChange();
  });
  return deptOfAct;
}

function advBudget(a){
  const buds = (S.data.budgets||[]).filter(b=>b.type==='Pengeluaran' && b.code===a.code);
  if(!buds.length) return null;
  const fy = (a && a.date) ? fiscalYearOf(a.date) : null;
  return buds.find(b=>fiscalNorm(b.year)===fy) || buds[0];
}
function advBudgetSummary(a){
  const b = advBudget(a);
  // Anggaran tersedia diambil dari menu Anggaran Pengeluaran untuk kegiatan tsb
  // (anggaran tahun berjalan; bila kosong pakai anggaran yang tercatat pada baris anggaran)
  const tersedia = b ? (+b.budget_cur || +b.budget_prev || 0) : 0;
  // "sudah digunakan" = realisasi anggaran kegiatan yang sudah terpakai (dari jurnal terposting)
  const digunakan = b ? Math.max(0, bReal(b)) : 0;
  const diajukan = advAmount(a);
  return { tersedia, digunakan, diajukan, sisa: tersedia - digunakan - diajukan, budget:b };
}

/* ===== Filter periode reusable (Tahun / Bulan / Rentang Tanggal) ===== */
function periodFilterCard(prefix, st){
  return `<div class="card" style="padding:14px 18px; margin-bottom:14px; display:flex; gap:14px; flex-wrap:wrap; align-items:flex-end">
    <div class="f-item" style="min-width:120px"><label for="${prefix}Year">Tahun</label>
      <select id="${prefix}Year"><option value="">Semua</option>${fiscalYearList().map(y=>`<option ${st.year==''+y?'selected':''}>${y}</option>`).join('')}</select></div>
    <div class="f-item" style="min-width:150px"><label for="${prefix}Month">Bulan</label>
      <select id="${prefix}Month"><option value="">Semua Bulan</option>${MONTH_ID.map((m,i)=>`<option value="${i+1}" ${st.month==''+(i+1)?'selected':''}>${m}</option>`).join('')}</select></div>
    <div class="f-item" style="min-width:150px"><label for="${prefix}From">Dari Tanggal</label><input type="date" id="${prefix}From" value="${esc(st.from||'')}"></div>
    <div class="f-item" style="min-width:150px"><label for="${prefix}To">Sampai Tanggal</label><input type="date" id="${prefix}To" value="${esc(st.to||'')}"></div>
    <button class="btn btn-blue btn-sm" id="${prefix}Apply" style="margin-bottom:2px">Terapkan</button>
    <button class="btn btn-ghost btn-sm" id="${prefix}Reset" style="margin-bottom:2px">Reset</button>
  </div>`;
}
function wirePeriodFilter(prefix, st, redraw){
  const g = id => document.getElementById(prefix+id);
  if(!g('Apply')) return;
  g('Apply').addEventListener('click', ()=>{ st.year=g('Year').value; st.month=g('Month').value; st.from=g('From').value; st.to=g('To').value; st.page=1; redraw(); });
  g('Reset').addEventListener('click', ()=>{ st.year=''; st.month=''; st.from=''; st.to=''; st.page=1; redraw(); });
}
function periodMatch(st, d){
  d = d || ''; if(!st) return true;
  if(st.year && fiscalYearOf(d)!==fiscalNorm(st.year)) return false;
  if(st.month && (+String(d).slice(5,7))!==(+st.month)) return false;
  if(st.from && d < st.from) return false;
  if(st.to && d > st.to) return false;
  return true;
}

function renderCashAdvances(){
  S.adv = S.adv || {q:'', year:'', month:'', from:'', to:'', per:10, page:1};
  const st = S.adv;
  $('#content').innerHTML = `
    ${periodFilterCard('adv', st)}
    <div class="bud-pills">
      <span class="bar-spacer"></span>
      <button class="btn btn-ghost btn-sm" id="advPdf" title="Unduh daftar uang muka sebagai PDF (sesuai pencarian aktif)">${IC.download} PDF</button>
      <button class="btn btn-ghost btn-sm" id="advXls" title="Unduh daftar uang muka sebagai Excel (sesuai pencarian aktif)">${IC.download} Excel</button>
      <button class="btn btn-blue btn-sm" id="advAdd" ${(hasPerm('manage_advance')||hasPerm('create_advance_request'))?'':'disabled'}>${IC.plus} Tambah Uang Muka</button>
    </div>
    <div class="card table-card">
      <div class="table-tools" style="padding:16px 18px 10px; display:flex; align-items:center; gap:12px; flex-wrap:wrap">
        <label style="font-size:12px; color:var(--muted)">Tampilkan
          <select class="mini" id="advPer">${[10,25,50,100].map(n=>`<option ${st.per===n?'selected':''}>${n}</option>`).join('')}</select> data
        </label>
        <span class="bar-spacer"></span>
        ${fResetBtn('advReset', ['q'].filter(k=>String(st[k]||'').trim()).length)}

        <div class="search-wrap" style="max-width:260px">${IC.search}
          <input class="search-input" id="advQ" type="search" placeholder="kata kunci pencarian" value="${esc(st.q)}" aria-label="Cari uang muka">
        </div>
      </div>
      <div class="table-wrap">
        <table class="data bud-table">
          <thead><tr>
            <th style="white-space:nowrap">Tanggal</th><th>Nomor Form</th><th>Departemen</th>
            <th>Program</th><th>Penanggung Jawab</th><th style="text-align:right">Nominal</th>
            <th>No. Pertanggungjawaban</th><th style="text-align:center">Status</th>
            <th style="width:112px; text-align:center">Aksi</th>
          </tr></thead>
          <tbody id="advBody"></tbody>
          <tfoot id="advFoot"></tfoot>
        </table>
      </div>
      <div class="table-foot" style="display:flex; align-items:center; gap:10px; flex-wrap:wrap">
        <span id="advInfo"></span><span class="bar-spacer"></span>
        <button class="btn btn-ghost btn-sm" id="advPrev">Sebelumnya</button>
        <div class="page-btns" id="advPages"></div>
        <button class="btn btn-ghost btn-sm" id="advNext">Selanjutnya</button>
      </div>
    </div>`;
  $('#advReset')?.addEventListener('click', ()=>{
    Object.assign(st, { q:'', page:1 }); renderCashAdvances(); });
  $('#advQ').addEventListener('input', e=>{ st.q=e.target.value; st.page=1; drawCashAdvances(); });
  wirePeriodFilter('adv', st, drawCashAdvances);
  $('#advPer').addEventListener('change', e=>{ st.per=+e.target.value; st.page=1; drawCashAdvances(); });
  $('#advPrev').addEventListener('click', ()=>{ if(st.page>1){ st.page--; drawCashAdvances(); } });
  $('#advNext').addEventListener('click', ()=>{ st.page++; drawCashAdvances(); });
  $('#advAdd').addEventListener('click', (e)=>{ if(e.currentTarget.disabled || (!hasPerm('manage_advance') && !hasPerm('create_advance_request'))) return; openCashAdvanceForm(null); });
  $('#advPdf').addEventListener('click', exportCashAdvancesPdf);
  $('#advXls').addEventListener('click', exportCashAdvancesExcel);
  drawCashAdvances();
}

function cashAdvanceRows(){
  const q = S.adv.q.trim().toLowerCase();
  return (S.data.cash_advances||[]).filter(a=>{
    if(!periodMatch(S.adv, a.date)) return false;
    if(!q) return true;
    return [a.form, a.department, a.program, a.pic, a.settlement, a.status, a.code]
      .some(v=>(v||'').toLowerCase().includes(q));
  }).sort((a,b)=>b.date.localeCompare(a.date) || (b.form||'').localeCompare(a.form||''));
}

function drawCashAdvances(){
  const st = S.adv, rows = cashAdvanceRows();
  const totalPages = Math.max(1, Math.ceil(rows.length/st.per));
  st.page = Math.min(st.page, totalPages);
  const slice = rows.slice((st.page-1)*st.per, st.page*st.per);
  $('#advBody').innerHTML = slice.length ? slice.map(a=>`
    <tr>
      <td style="white-space:nowrap">${fmtD(a.date)}</td>
      <td style="white-space:nowrap; font-weight:700">${esc(a.form)}</td>
      <td class="muted">${esc(a.department||'—')}</td>
      <td>${esc(a.program||'—')}</td>
      <td class="muted">${esc(a.pic||'—')}</td>
      <td style="text-align:right; white-space:nowrap; font-weight:700">${fmtRp(advAmount(a))}</td>
      <td>${a.settlement?`<a href="#" class="xref-link adv-stl" data-id="${a.id}" style="font-family:inherit; font-weight:700">${esc(a.settlement)}</a>`:'—'}</td>
      <td style="text-align:center">${advStatusChip(a.status)}</td>
      <td class="row-act" style="text-align:center">
        <button class="icon-btn adv-view" data-id="${a.id}" title="Lihat" aria-label="Lihat detail">${IC.eye}</button>
        ${a.status==='Draft'?`<button class="icon-btn adv-edit" data-id="${a.id}" title="Edit Draft" aria-label="Edit Draft" style="color:#C56A00;border-color:#F0C98A;background:#FFF6E6" ${(hasPerm('manage_advance')||hasPerm('edit_advance_request'))?'':'disabled'}>${IC.edit}</button>`:''}
        ${a.status==='Draft'?`<button class="icon-btn adv-submit" data-id="${a.id}" title="Submit untuk Approval" aria-label="Submit untuk Approval" style="color:#fff;background:#F0A202;border-color:#F0A202" ${(hasPerm('manage_advance')||hasPerm('create_advance_request'))?'':'disabled'}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:15px;height:15px"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg></button>`:''}
        ${a.status==='Approved'?`<button class="icon-btn adv-mkjrnl" data-id="${a.id}" title="Buat Draft Jurnal Uang Muka" aria-label="Buat Draft Jurnal Uang Muka" style="color:#0E8A60;border-color:#B7E3CC;background:#EAF7F0" ${(hasPerm('manage_advance')||hasPerm('create_advance_journal_draft'))?'':'disabled'}>${IC.journal}</button>`:''}
      </td>
    </tr>`).join('') : `<tr><td colspan="9" style="text-align:center;padding:34px;color:var(--muted)">Belum ada pengajuan uang muka.</td></tr>`;
  const tot = rows.reduce((s,a)=>s+advAmount(a),0);
  $('#advFoot').innerHTML = rows.length ? `
    <tr class="bud-total">
      <td></td><td></td><td></td><td></td>
      <td style="text-align:right; font-weight:800">TOTAL</td>
      <td style="text-align:right; font-weight:800">${fmtRp(tot)}</td>
      <td></td><td></td><td></td>
    </tr>` : '';
  $('#advInfo').textContent = rows.length
    ? `Menampilkan ${(st.page-1)*st.per+1} sampai ${Math.min(st.page*st.per, rows.length)} dari ${rows.length} data`
    : 'Tidak ada data';
  const nums = [];
  for(let n=1; n<=totalPages; n++){
    if(n===1 || n===totalPages || Math.abs(n-st.page)<=2) nums.push(n);
    else if(nums[nums.length-1]!=='…') nums.push('…');
  }
  $('#advPages').innerHTML = nums.map(n=>n==='…'
    ? `<span class="page-ellipsis">…</span>`
    : `<button class="page-num ${n===st.page?'on':''}" data-p="${n}">${n}</button>`).join('');
  $$('#advPages .page-num').forEach(b=>b.addEventListener('click', ()=>{ st.page=+b.dataset.p; drawCashAdvances(); }));
  $('#advPrev').disabled = st.page<=1;
  $('#advNext').disabled = st.page>=totalPages;
  const find = id => S.data.cash_advances.find(a=>a.id===+id);
  $$('.adv-view').forEach(b=>b.addEventListener('click', ()=>openCashAdvanceDetail(find(b.dataset.id))));
  $$('.adv-edit').forEach(b=>b.addEventListener('click', (e)=>{ if(b.disabled || (!hasPerm('manage_advance') && !hasPerm('edit_advance_request'))) return; openCashAdvanceForm(find(b.dataset.id)); }));
  $$('.adv-submit').forEach(b=>b.addEventListener('click', (e)=>{ if(b.disabled || (!hasPerm('manage_advance') && !hasPerm('create_advance_request'))) return; openCashAdvanceDetail(find(b.dataset.id)); }));
  $$('.adv-mkjrnl').forEach(b=>b.addEventListener('click', (e)=>{ if(b.disabled || (!hasPerm('manage_advance') && !hasPerm('create_advance_journal_draft'))) return; makeAdvanceDraftJournal(find(b.dataset.id)); }));
  $$('.adv-stl').forEach(b=>b.addEventListener('click', e=>{ e.preventDefault(); openCashAdvanceDetail(find(b.dataset.id)); }));
}

/* ---------- Detail Pengeluaran Uang Muka ---------- */
/* User yang dapat dipilih sebagai approver uang muka */
function advApproverList(){
  return (S.data.app_users||[])
    .filter(u=>u.is_active!==false)
    .sort((x,y)=>String(x.full_name||x.username).localeCompare(String(y.full_name||y.username)));
}

function submitAdvanceConfirm(a, u){
  if(!a || a.status!=='Draft'){ toast('Hanya draft yang dapat disubmit'); return; }
  const box = modal(`
    <div class="modal ak-modal" role="dialog" aria-modal="true" aria-label="Konfirmasi submit approval" style="max-width:440px">
      <button class="modal-x" aria-label="Tutup">✕</button>
      <div class="ak-body">
        <div class="ak-icon" aria-hidden="true">?</div>
        <h2>Submit untuk Approval?</h2>
        <p>Pengajuan dikirim ke <b>${esc(u ? (u.full_name||u.username) : 'approver')}</b> dan tidak dapat diedit lagi.</p>
        <div class="ak-actions">
          <button class="btn ak-yes" id="subYes">Ya, Submit</button>
          <button class="btn ak-no" id="subNo">Batal</button>
        </div>
      </div>
    </div>`);
  box.el.querySelector('#subNo').addEventListener('click', box.close);
  box.el.querySelector('#subYes').addEventListener('click', async ()=>{ box.close(); await submitAdvance(a, u); });
}
async function submitAdvance(a, u){
  if(!a || a.status!=='Draft') return;
  const prev = { status:a.status, submit_date:a.submit_date,
    approver_id:a.approver_id, approver_name:a.approver_name, approvers:a.approvers };
  a.status = 'Pending';
  a.submit_date = isoToday();
  if(u){
    a.approver_id = u.id;
    a.approver_name = u.full_name || u.username;
    a.approvers = [{ id:u.id, name:(u.full_name||u.username), email:u.email||'',
      status:'Menunggu', at:null, note:'' }];
  }
  try{ await apiAdvanceSave(mapAdvance(a)); }
  catch(e){ Object.assign(a, prev); Swal.fire('Gagal mengirim pengajuan: ' + e.message); return; }
  toast(`Pengajuan uang muka dikirim ke ${u ? (u.full_name||u.username) : 'approver'} — masuk ke menu Approval Uang Muka`);
  if($('#advBody')) drawCashAdvances();
}

/* Buat draft jurnal uang muka (modal) — Dr Uang Muka / Cr Kas-Bank (kredit dapat diubah dari CoA) */
/* ===== Modal Jurnal Uang Muka — mode: create | ajukan | approve | view ===== */
function openAdvJournalModal(a, mode, ja){
  if(!a) return;
  const amt = advAmount(a);
  const drCode = a.adv_account || '11501';
  const drName = (coaByCode(drCode)||{}).name || 'Uang Muka';
  const crCode = a.bank || '';
  const editable = (mode==='create');
  const acctOpts = coaPickList().map(x=>`<option value="${esc(x.code+' - '+x.name)}"></option>`).join('');
  const postingLbl = (a.status==='Sudah Dijurnal') ? 'Posted' : 'Draft';
  const apprLbl = (mode==='approve') ? 'Pending'
    : (a.status==='Sudah Dijurnal') ? 'Approved'
    : (a.status==='Diajukan untuk Jurnal') ? 'Pending' : 'Draft';
  let footer;
  if(mode==='create') footer = `<button class="btn btn-ghost" id="ajCancel">Batal</button><button class="btn btn-blue" id="ajCreate">Buat Draft Jurnal</button>`;
  else if(mode==='ajukan') footer = `<button class="btn btn-ghost" id="ajCancel">Batal</button><button class="btn btn-blue" id="ajSubmit">Ajukan Untuk Approval</button>`;
  else if(mode==='approve') footer = `<button class="btn btn-ghost" id="ajCancel">Batal</button><button class="btn btn-danger" id="ajReject">Ditolak</button><button class="btn btn-blue" id="ajApprove" style="background:#22C55E;border-color:#22C55E">Ya, Disetujui</button>`;
  else footer = `<button class="btn btn-ghost" id="ajCancel">Tutup</button>`;
  const chain = (ja && ja.approvers) || [{step:1, name:a.journal_approver_name||a.approved_by||'Sinode GKI', status: a.status==='Sudah Dijurnal'?'approved':'pending'}];
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Jurnal uang muka" style="max-width:860px">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">📄</div>
        <div><h2>Detail Jurnal Pengeluaran</h2><div class="mh-sub">Draft Jurnal Uang Muka</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="detail-grid">
          ${dItem('No Jurnal', `<b>${esc(a.form)}</b>`)}
          ${dItem('Modul', 'Pengeluaran Uang Muka')}
          ${editable
            ? dItem('Tanggal', `<input type="date" id="ajDate" value="${esc(jrClamp(a.journal_date||a.approved_date||a.pay_date||a.date, a.approved_date))}" ${jrMin(a.approved_date)} style="padding:5px 9px;border:1px solid #D6DEE8;border-radius:7px">${jrHint(a.approved_date)}`)
            : dItem('Tanggal', fmtD(a.journal_date||a.approved_date||a.date))}
          ${dItem('Status Posting', postingChip(postingLbl))}
          ${dItem('Status Approval', xpStatusChip(apprLbl))}
          ${dItem('Total', `<b>${fmtRp(amt)}</b>`)}
          ${dItem('Keterangan', esc(`Pengajuan uang muka ${a.program||''} — ${a.pic||''}`.trim())||'—', true)}
        </div>
        ${mode==='approve' ? approvalBlock('ajApv', {
            date: a.journal_approved_date || a.journal_date || a.approved_date,
            by: a.journal_approver_name, userId: a.journal_approver_id,
            floor: a.approved_date, konteks: 'jurnal uang muka' })
          : (a.journal_approved_date || a.journal_approver_name)
            ? approvalBlock('ajApv', { view:true, date:a.journal_approved_date, by:a.journal_approver_name })
            : ''}
        <div class="detail-sect">Baris Jurnal</div>
        <div class="table-wrap"><table class="data mini-table">
          <thead><tr><th style="width:150px">Akun</th><th>Nama Akun</th><th style="text-align:right">Debit</th><th style="text-align:right">Kredit</th></tr></thead>
          <tbody>
            <tr><td><b>${esc(drCode)}</b></td><td class="muted">${esc(drName)}</td>
              <td style="text-align:right; font-weight:700; color:#0E8A60">${fmtRp(amt)}</td><td style="text-align:right">${fmtRp(0)}</td></tr>
            <tr>
              ${editable
                ? `<td colspan="2"><input id="ajCr" list="ajCoaList" value="${esc(crCode?crCode+' - '+((coaByCode(crCode)||{}).name||''):'')}" placeholder="Cari akun kredit dari Chart of Accounts…" autocomplete="off" style="width:100%"></td>`
                : `<td><b>${esc(crCode)}</b></td><td class="muted">${esc((coaByCode(crCode)||{}).name||'')}</td>`}
              <td style="text-align:right">${fmtRp(0)}</td><td style="text-align:right; font-weight:700; color:#C23333">${fmtRp(amt)}</td></tr>
          </tbody>
          <tfoot><tr class="bud-total"><td colspan="2" style="text-align:right; font-weight:800">Total</td>
            <td style="text-align:right; font-weight:800">${fmtRp(amt)}</td>
            <td style="text-align:right; font-weight:800">${fmtRp(amt)}</td></tr></tfoot>
        </table></div>
        ${editable?`<datalist id="ajCoaList">${acctOpts}</datalist><div class="f-hint" style="margin-top:6px">Akun Kredit default mengikuti Akun Kas/Bank pada pengajuan, namun dapat diubah — dicari dari Chart of Accounts.</div>`:''}
        <div class="detail-sect">Rantai Approval</div>
        ${chainHtml(chain)}
      </div>
      <div class="modal-foot"><span style="flex:1"></span>${footer}</div>
    </div>`);
  box.el.querySelector('#ajCancel').addEventListener('click', box.close);
  const readCr = () => { const el=box.el.querySelector('#ajCr'); if(!el) return crCode; return (el.value.trim().match(/^(\d{4,6})/)||[])[1] || crCode; };
  box.el.querySelector('#ajCreate')?.addEventListener('click', async e=>{
    const cr = readCr();
    if(!cr || !coaByCode(cr)){ Swal.fire('Akun Kredit wajib dipilih dari Chart of Accounts.'); return; }
    const jdate = box.el.querySelector('#ajDate') ? box.el.querySelector('#ajDate').value : (a.journal_date||a.approved_date||a.date);
    if(!jdate){ Swal.fire('Tanggal jurnal wajib diisi.'); return; }
    if(!guardJournalAfterApproval(jdate, a.approved_date, 'jurnal uang muka')) return;
    e.target.disabled = true; const prev = {status:a.status, bank:a.bank, journal_date:a.journal_date};
    a.bank = cr; a.journal_date = jdate; a.status = 'Draft Jurnal';
    try{ await apiAdvanceSave(mapAdvance(a)); toast('Draft jurnal uang muka dibuat — muncul di menu Jurnal Pengeluaran');
      box.close(); if($('#advBody')) drawCashAdvances(); location.hash = '#/jurnal-pengeluaran'; }
    catch(err){ Object.assign(a, prev); e.target.disabled=false; Swal.fire(err.message); }
  });
  box.el.querySelector('#ajSubmit')?.addEventListener('click', ()=>{ box.close(); openAdvanceApproverSelect(a); });
  box.el.querySelector('#ajApprove')?.addEventListener('click', async e=>{
    const apv = readApproval(box.el, 'ajApv', { floor:a.approved_date, konteks:'jurnal uang muka' });
    if(!apv) return;
    e.target.disabled = true;
    const prev = { status:a.status, settlement:a.settlement, journal_date:a.journal_date,
      journal_approved_date:a.journal_approved_date, journal_approver_name:a.journal_approver_name,
      journal_approver_id:a.journal_approver_id };
    a.status = 'Sudah Dijurnal'; if(!a.settlement) a.settlement = nextSettlementNo();
    a.journal_date = apv.date;                       /* tanggal jurnal mengikuti persetujuan */
    a.journal_approved_date = apv.date;
    a.journal_approver_name = apv.name;
    a.journal_approver_id = apv.user.id;
    if(ja){ ja.got = ja.needed||1; ja.status = 'Sudah Dijurnal'; ja.approver = apv.name;
      ja.approved_date = apv.date;
      if((ja.approvers||[])[0]) { ja.approvers[0].status='approved'; ja.approvers[0].at=apv.date;
        ja.approvers[0].name = apv.name; }
      try{ await apiJApprovalSave(mapJA(ja)); }catch(_){} }
    try{ await apiAdvanceSave(mapAdvance(a));
      toast(`Jurnal uang muka disetujui oleh ${apv.name} per ${fmtD(apv.date)}`);
      box.close(); if($('#xjaBody')) drawExpenseJournalApproval(); }
    catch(err){ Object.assign(a, prev); e.target.disabled=false; Swal.fire(err.message); }
  });
  box.el.querySelector('#ajReject')?.addEventListener('click', async ()=>{
    const reason = prompt('Alasan penolakan jurnal uang muka (opsional):', ''); if(reason===null) return;
    a.status = 'Approved';   // kembali ke Approved agar bisa dibuat draft jurnal lagi
    if(ja){ ja.status = 'Ditolak'; ja.reject_reason = reason||null; ja.approver = CURRENT_USER; try{ await apiJApprovalSave(mapJA(ja)); }catch(_){} }
    try{ await apiAdvanceSave(mapAdvance(a)); toast('Jurnal uang muka ditolak'); box.close(); if($('#xjaBody')) drawExpenseJournalApproval(); }
    catch(err){ Swal.fire(err.message); }
  });
}

/* Pilih user approver untuk draft jurnal uang muka -> buat record approval */
function openAdvanceApproverSelect(a){
  const users = (S.data.app_users||[]);
  if(!users.length){ Swal.fire('Belum ada pengguna di User Management untuk dipilih sebagai approver.'); return; }
  const opts = users.map(u=>`<option value="${u.id}">${esc((u.full_name||u.username)+(u.email?' ('+u.email+')':''))}</option>`).join('');
  const box = modal(`
    <div class="modal sm" role="dialog" aria-modal="true" aria-label="Pilih approver" style="max-width:520px">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">✓</div>
        <div><h2>Pilih Approver</h2><div class="mh-sub">Pilih user yang akan menyetujui jurnal uang muka ini</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="f-item"><label for="advApprover">User Approver</label>
          <select id="advApprover">${opts}</select></div>
      </div>
      <div class="modal-foot"><span style="flex:1"></span>
        <button class="btn btn-ghost" id="apvCancel">Batal</button>
        <button class="btn btn-blue" id="apvOk">Kirim ke Approver</button></div>
    </div>`);
  box.el.querySelector('#apvCancel').addEventListener('click', box.close);
  box.el.querySelector('#apvOk').addEventListener('click', async e=>{
    const uid = +box.el.querySelector('#advApprover').value;
    const u = users.find(x=>x.id===uid);
    if(!u){ Swal.fire('Pilih user approver.'); return; }
    e.target.disabled = true;
    const jaId = Math.max(0, ...((S.data.journal_approvals||[]).map(x=>x.id||0))) + 1;
    const approvers = [{ id:u.id, name:(u.full_name||u.username), email:u.email||'', status:'Menunggu', at:null, note:'' }];
    const rec = { id:jaId, ref:a.form, type:'Pengeluaran', desc:`Uang Muka — ${a.program||''} (${a.pic||''})`.trim(),
      amount:+a.amount, department:a.department, needed:1, got:0, approver:null, status:'Menunggu',
      submit_date:isoToday(), jdate:a.date, adv_id:a.id, approvers };
    const prev = {status:a.status, journal_approver_name:a.journal_approver_name};
    a.status = 'Diajukan untuk Jurnal'; a.journal_approver_name = (u.full_name||u.username);
    try{
      const jres = await apiJApprovalAdd(rec); if(jres && jres.id) rec.id = jres.id;
      (S.data.journal_approvals ||= []).push(rec);
      await apiAdvanceSave(mapAdvance(a));
      toast(`Draft jurnal diajukan ke ${u.full_name||u.username} — masuk ke Approval Jurnal Pengeluaran`);
      box.close(); if($('#advBody')) drawCashAdvances(); location.hash = '#/approval-jurnal-pengeluaran';
    }catch(err){ Object.assign(a, prev); e.target.disabled=false; Swal.fire(err.message); }
  });
}

function makeAdvanceDraftJournal(a){
  if(!a || a.status!=='Approved'){ toast('Uang muka harus berstatus Approved dulu'); return; }
  if(!hasPerm('manage_advance') && !hasPerm('create_advance_journal_draft')){
    Swal.fire('Anda tidak memiliki izin untuk membuat draft jurnal uang muka.'); return;
  }
  openAdvJournalModal(a, 'create');
}

function openCashAdvanceDetail(a){
  if(!a) return;
  const sum = advBudgetSummary(a);
  const amt = advAmount(a);
  const box = modal(`
    <div class="modal lg" role="dialog" aria-modal="true" aria-label="Detail pengajuan uang muka">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">UM</div>
        <div><h2>Detail Pengajuan Uang Muka</h2>
        <div class="mh-sub">${esc(a.form)} · ${fmtD(a.date)} · ${advStatusChip(a.status)}</div></div>
        <button class="btn btn-ghost btn-sm" id="advDetPdf" style="margin-left:auto; color:#C23333; border-color:#F3C6C6">${IC.download} Simpan PDF</button>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="detail-grid">
          ${dItem('No. Form', esc(a.form))}
          ${dItem('Tanggal', fmtD(a.date))}
          ${dItem('Status', advStatusChip(a.status))}
          ${dItem('Departemen', esc(a.department||'—'))}
          ${dItem('PIC', esc(a.pic||'—'))}
          ${dItem('Kode Kegiatan', a.code?`<a href="#/kegiatan" class="xref-link adv-act" data-code="${esc(a.code)}" style="font-family:inherit">${esc(a.code)}</a>`:'—')}
          ${dItem('Nama Program', esc(a.program||'—'))}
          ${dItem('No. Referensi / TOR', esc(a.tor||'—'))}
        </div>
        <div class="detail-sect">Informasi Pembayaran</div>
        <div class="detail-grid">
          ${dItem('Metode Pembayaran', esc(a.method||'—'))}
          ${dItem('Tanggal Pembayaran', a.pay_date?fmtD(a.pay_date):'—')}
          ${dItem('Info Rekening', esc(a.bank_info||'—'))}
          ${dItem('Akun Uang Muka (Debit)', a.adv_account?coaLink(a.adv_account)+' — '+esc((coaByCode(a.adv_account)||{}).name||''):'—', true)}
          ${dItem('Akun Kas / Bank (Kredit)', a.bank?coaLink(a.bank)+' — '+esc((coaByCode(a.bank)||{}).name||''):'—', true)}
          ${dItem('Disetujui Oleh', esc(a.approved_by||'—'))}
          ${dItem('No. Pertanggungjawaban', esc(a.settlement||'—'))}
        </div>
        <div class="detail-sect">Ringkasan Anggaran &amp; Nominal</div>
        <div class="adv-cards">
          <div class="adv-card"><span>Anggaran Tersedia</span><b>${fmtRp(sum.tersedia)}</b></div>
          <div class="adv-card"><span>Anggaran Sudah Digunakan</span><b>${fmtRp(sum.digunakan)}</b></div>
          <div class="adv-card"><span>Nilai Diajukan</span><b style="color:#C56A00">${fmtRp(sum.diajukan)}</b></div>
          <div class="adv-card"><span>Sisa Anggaran</span><b style="color:${sum.sisa>=0?'#0E8A60':'#C23333'}">${fmtRp(sum.sisa)}</b></div>
        </div>
        <div class="detail-sect">Baris Jurnal</div>
        <div class="table-wrap mini"><table class="data mini-table">
          <thead><tr><th style="width:110px">Kode Akun</th><th>Nama Akun</th><th style="text-align:right">Debit</th><th style="text-align:right">Kredit</th></tr></thead>
          <tbody>
            <tr><td>${a.adv_account?coaLink(a.adv_account):'—'}</td><td>${esc((coaByCode(a.adv_account)||{}).name||'Uang Muka')}</td>
              <td style="text-align:right; color:#0E8A60; font-weight:700">${fmtRp(amt)}</td><td style="text-align:right; color:var(--muted)">-</td></tr>
            <tr><td>${a.bank?coaLink(a.bank):'—'}</td><td>${esc((coaByCode(a.bank)||{}).name||'Kas / Bank')}</td>
              <td style="text-align:right; color:var(--muted)">-</td><td style="text-align:right; color:#C23333; font-weight:700">${fmtRp(amt)}</td></tr>
          </tbody>
        </table></div>
        ${a.status==='Draft' ? `
        <div class="detail-sect">User yang Akan Melakukan Approval</div>
        <div class="detail-grid">
          <div class="f-item" style="grid-column:1/-1; max-width:420px">
            <label for="advApprover">Pilih User Approver <span class="req">*</span></label>
            <select id="advApprover">
              <option value="">— Pilih user —</option>
              ${advApproverList().map(u=>`<option value="${u.id}" ${String(a.approver_id||'')===String(u.id)?'selected':''}>${esc(u.full_name||u.username)}${u.role?` · ${esc(u.role)}`:''}</option>`).join('')}
            </select>
            <div class="f-hint">Pengajuan dikirim ke user ini dan muncul di menu Approval Uang Muka.</div>
          </div>
        </div>` : (a.approver_name ? `
        <div class="detail-sect">Approval</div>
        <div class="detail-grid">
          ${dItem('Diajukan Kepada', esc(a.approver_name))}
          ${dItem('Tanggal Pengajuan', a.submit_date?fmtD(a.submit_date):'—')}
        </div>` : '')}
        <div class="detail-sect">Rincian Kebutuhan</div>
        <div class="table-wrap mini"><table class="data mini-table">
          <thead><tr><th>Keterangan</th><th style="text-align:center; width:70px">Unit</th><th style="text-align:right; width:130px">Harga Satuan</th><th style="text-align:right; width:130px">Nilai</th></tr></thead>
          <tbody>
            ${(a.items||[]).length ? a.items.map(it=>`<tr>
              <td>${esc(it.desc)}</td>
              <td style="text-align:center">${fmtN(it.unit)}</td>
              <td style="text-align:right; white-space:nowrap">${fmtRp(it.price)}</td>
              <td style="text-align:right; white-space:nowrap; font-weight:600">${fmtRp((+it.unit||0)*(+it.price||0))}</td>
            </tr>`).join('') : `<tr><td colspan="4" style="text-align:center; color:var(--muted); padding:14px">Tidak ada rincian kebutuhan.</td></tr>`}
            ${(a.items||[]).length?`<tr class="bud-total"><td colspan="3" style="text-align:right; font-weight:800">TOTAL</td>
              <td style="text-align:right; font-weight:800">${fmtRp(advItemTotal(a))}</td></tr>`:''}
          </tbody>
        </table></div>
      </div>
      <div class="modal-foot">
        <button class="btn btn-danger" id="delBtn" ${(hasPerm('manage_advance')||hasPerm('delete_advance_request'))?'':'disabled'}>${IC.trash} Hapus</button>
        <span style="flex:1"></span>
        ${a.status==='Draft'?`<button class="btn btn-gold" id="submitBtn" ${(hasPerm('manage_advance')||hasPerm('create_advance_request'))?'':'disabled'}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:15px;height:15px;vertical-align:-2px;margin-right:5px"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>Submit untuk Approval</button>`:''}
        ${a.status==='Draft'?`<button class="btn btn-blue" id="editBtn" ${(hasPerm('manage_advance')||hasPerm('edit_advance_request'))?'':'disabled'}>${IC.edit} Ubah</button>`:''}
        <button class="btn btn-ghost" id="closeBtn">Tutup</button>
      </div>
    </div>`);
  wireCoaLinks(box.el);
  box.el.querySelector('#advDetPdf').addEventListener('click', ()=>exportCashAdvanceDetailPdf(a));
  box.el.querySelector('#closeBtn').addEventListener('click', box.close);
  box.el.querySelector('#editBtn')?.addEventListener('click', ()=>{
    if(!hasPerm('manage_advance') && !hasPerm('edit_advance_request')) return;
    box.close(); openCashAdvanceForm(a);
  });
  box.el.querySelector('#submitBtn')?.addEventListener('click', ()=>{
    if(!hasPerm('manage_advance') && !hasPerm('create_advance_request')) return;
    const sel = box.el.querySelector('#advApprover');
    const uid = sel ? sel.value : '';
    if(!uid){ Swal.fire('Pilih user yang akan melakukan approval terlebih dahulu.'); sel?.focus(); return; }
    const u = advApproverList().find(x=>String(x.id)===String(uid));
    box.close(); submitAdvanceConfirm(a, u);
  });
  box.el.querySelector('#delBtn')?.addEventListener('click', ()=>{
    if(!hasPerm('manage_advance') && !hasPerm('delete_advance_request')) return;
    box.close(); deleteCashAdvance(a);
  });
  const actLink2 = box.el.querySelector('.adv-act');
  if(actLink2) actLink2.addEventListener('click', e=>{ e.preventDefault(); S.keg={q:a.code,dept:'',type:''};
    document.querySelector('.modal-overlay')?.remove(); location.hash='#/kegiatan'; });
}

async function deleteCashAdvance(a){
  if(!a) return;
  if(!hasPerm('manage_advance') && !hasPerm('delete_advance_request')){
    Swal.fire('Anda tidak memiliki izin untuk menghapus pengajuan uang muka.'); return;
  }
  if(!confirm(`Hapus pengajuan uang muka ${a.form} (${fmtRp(advAmount(a))})?`)) return;
  try{
    await apiAdvanceDel(a.id);
    S.data.cash_advances = S.data.cash_advances.filter(x=>x.id!==a.id);
    toast('Uang muka dihapus'); drawCashAdvances();
  }catch(err){ Swal.fire(err.message); }
}

function nextAdvanceForm(){
  const nums = (S.data.cash_advances||[]).map(a=>{ const m=(a.form||'').match(/^ADV-REQ-(\d+)$/); return m?+m[1]:0; });
  return `ADV-REQ-${String(Math.max(0,...nums)+1).padStart(5,'0')}`;
}

function terbilang(n){
  n = Math.floor(Math.abs(+n||0));
  const sat = ['','satu','dua','tiga','empat','lima','enam','tujuh','delapan','sembilan','sepuluh','sebelas'];
  function w(x){
    x = Math.floor(x);
    if(x < 12) return sat[x];
    if(x < 20) return w(x-10)+' belas';
    if(x < 100) return w(Math.floor(x/10))+' puluh'+(x%10?' '+w(x%10):'');
    if(x < 200) return 'seratus'+(x-100?' '+w(x-100):'');
    if(x < 1000) return w(Math.floor(x/100))+' ratus'+(x%100?' '+w(x%100):'');
    if(x < 2000) return 'seribu'+(x-1000?' '+w(x-1000):'');
    if(x < 1e6) return w(Math.floor(x/1000))+' ribu'+(x%1000?' '+w(x%1000):'');
    if(x < 1e9) return w(Math.floor(x/1e6))+' juta'+(x%1e6?' '+w(x%1e6):'');
    if(x < 1e12) return w(Math.floor(x/1e9))+' miliar'+(x%1e9?' '+w(x%1e9):'');
    return w(Math.floor(x/1e12))+' triliun'+(x%1e12?' '+w(x%1e12):'');
  }
  if(n===0) return 'Nol rupiah';
  let s = w(n).replace(/\s+/g,' ').trim();
  return s.charAt(0).toUpperCase()+s.slice(1)+' rupiah';
}

function openCashAdvanceForm(item){
  const isNew = !item;
  if (isNew && !hasPerm('manage_advance') && !hasPerm('create_advance_request')) {
    Swal.fire('Anda tidak memiliki izin untuk menambah pengajuan uang muka.');
    return;
  }
  if (!isNew && !hasPerm('manage_advance') && !hasPerm('edit_advance_request')) {
    Swal.fire('Anda tidak memiliki izin untuk mengubah pengajuan uang muka.');
    return;
  }
  const v = item || {date:isoToday(), form:nextAdvanceForm(), department:'',
    code:'', program:'', pic:'', tor:'', notes:'', method:'', pay_date:'', bank_info:'',
    adv_account:'11501', bank:'', amount:0, settlement:'', status:'Draft', items:[]};
  const acts = (S.data.activities||[]).filter(a=>a.type==='Pengeluaran');
  const depts = (S.data.departments||[]).map(d=>d.name||d);
  const banks = (S.data.accounts||[]).filter(a=>a.type==='Aset' && a.classification==='Detail' && a.code.startsWith('111'));
  const advAccts = (S.data.accounts||[]).filter(a=>a.type==='Aset' && a.classification==='Detail' && a.code.startsWith('115'));
  let items = (v.items||[]).map(it=>({desc:it.desc||'', unit:+it.unit||1, price:+it.price||0}));
  if(!items.length) items = [{desc:'', unit:1, price:0}];
  const grand = () => items.reduce((s,it)=>s+(+it.unit||0)*(+it.price||0), 0);
  const nm = c => (coaByCode(c)||{}).name||'';
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="${isNew?'Tambah':'Ubah'} pengeluaran uang muka" style="max-width:1080px">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">UM</div>
        <div><h2>${isNew?'Tambah Pengeluaran Uang Muka':'Ubah Pengeluaran Uang Muka'}</h2>
        <div class="mh-sub">Formulir Pengajuan Uang Muka</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="fsect"><div class="fsect-title">Informasi Kegiatan</div>
          <div class="form-grid" style="grid-template-columns:repeat(3,1fr); gap:16px 18px">
            <div class="f-item"><label for="f_department">Bidang / Departemen <span class="req">*</span></label>
              <select id="f_department" name="department"><option value="">-- Pilih Bidang / Departemen --</option>
                ${depts.map(d=>`<option ${v.department===d?'selected':''}>${esc(d)}</option>`).join('')}</select></div>
            <div class="f-item"><label for="f_act">Nama Kegiatan <span class="req">*</span></label>
              <input id="f_act" name="act" value="${esc(v.code ? v.code+' - '+((actByCode(v.code)||{}).name||'') : '')}" list="actByDeptList" placeholder="Cari kode atau nama kegiatan…" autocomplete="off">
              <datalist id="actByDeptList"></datalist>
              <div class="f-hint" id="actByDeptHint"></div></div>
            <div class="f-item"><label for="f_code">Kode Kegiatan</label>
              <input id="f_code" value="${esc(v.code||'')}" placeholder="Otomatis dari kegiatan" readonly style="background:#F3F5F9"></div>
            <div class="f-item"><label for="f_pic">PIC <span class="req">*</span></label>
              <input id="f_pic" name="pic" value="${esc(v.pic||'')}" placeholder="Nama penanggung jawab"></div>
            <div class="f-item"><label for="f_date">Tanggal Pengajuan <span class="req">*</span></label>
              <input type="date" id="f_date" name="date" value="${esc(v.date)}"></div>
            <div class="f-item"><label for="f_tor">No. Referensi / TOR</label>
              <input id="f_tor" name="tor" value="${esc(v.tor||'')}" placeholder="Nomor referensi / TOR / KAK"></div>
            <div class="f-item" style="grid-column:1/-1"><label for="f_notes">Keterangan</label>
              <textarea id="f_notes" name="notes" rows="2" placeholder="Keterangan tambahan">${esc(v.notes||'')}</textarea></div>
          </div>
        </div>
        <div class="fsect">
          <div class="fsect-head"><div class="fsect-title" style="margin:0">Rincian Kebutuhan Dana</div>
            <button class="btn btn-blue btn-sm" id="advAddItem">+ Tambah Baris</button></div>
          <div class="table-wrap"><table class="data adv-items"><thead><tr>
            <th style="width:48px">NO</th><th>KETERANGAN</th><th style="width:90px;text-align:center">UNIT</th>
            <th style="width:170px;text-align:right">HARGA SATUAN (RP)</th><th style="width:170px;text-align:right">NILAI (RP)</th><th style="width:52px;text-align:center"></th>
          </tr></thead><tbody id="advItemsBody"></tbody>
          <tfoot><tr class="bud-total"><td colspan="4" style="text-align:right;font-weight:800">Total Kebutuhan</td>
            <td style="text-align:right;font-weight:800" id="advItemsTotal">Rp 0</td><td></td></tr></tfoot>
          </table></div>
        </div>
        <div class="fsect"><div class="fsect-title">Ringkasan Anggaran Kegiatan</div>
          <div class="form-grid" style="grid-template-columns:repeat(4,1fr); gap:16px 18px">
            <div class="f-item"><label>Anggaran Yang Tersedia</label><input id="sumTersedia" value="Rp 0" readonly style="background:#F3F5F9"></div>
            <div class="f-item"><label>Anggaran Yang Sudah Digunakan</label><input id="sumDigunakan" value="Rp 0" readonly style="background:#F3F5F9"></div>
            <div class="f-item"><label>Nilai Diajukan</label><input id="sumDiajukan" value="Rp 0" readonly style="background:#F3F5F9"></div>
            <div class="f-item"><label>Sisa Anggaran</label><input id="sumSisa" value="Rp 0" readonly style="background:#F3F5F9"></div>
            <div class="f-item" style="grid-column:1/-1"><label>Terbilang</label>
              <input id="sumTerbilang" value="" placeholder="Otomatis dari Total Kebutuhan" readonly style="background:#F3F5F9"></div>
          </div>
        </div>
        <div class="fsect"><div class="fsect-title">Informasi Pembayaran</div>
          <div class="form-grid" style="grid-template-columns:repeat(2,1fr); gap:16px 18px">
            <div class="f-item"><label for="f_adv_account">Akun Uang Muka (Debit) <span class="req">*</span></label>
              <input id="f_adv_account" name="adv_account" value="${esc(v.adv_account ? v.adv_account+' - '+nm(v.adv_account) : '')}" list="advAdvList" placeholder="Cari kode atau nama akun…" autocomplete="off">
              <datalist id="advAdvList">${advAccts.map(a=>`<option value="${esc(a.code)} - ${esc(a.name)}"></option>`).join('')}</datalist></div>
            <div class="f-item"><label for="f_bank">Akun Kas / Bank (Kredit) <span class="req">*</span></label>
              <input id="f_bank" name="bank" value="${esc(v.bank ? v.bank+' - '+nm(v.bank) : '')}" list="advBankList" placeholder="Cari kode atau nama akun…" autocomplete="off">
              <datalist id="advBankList">${banks.map(a=>`<option value="${esc(a.code)} - ${esc(a.name)}"></option>`).join('')}</datalist></div>
          </div>
          <div class="form-grid" style="grid-template-columns:repeat(3,1fr); gap:16px 18px; margin-top:16px">
            <div class="f-item"><label for="f_method">Metode Pembayaran</label>
              <select id="f_method" name="method"><option value="">-- Pilih --</option>
                ${ADV_METHODS.map(m=>`<option ${v.method===m?'selected':''}>${m}</option>`).join('')}</select></div>
            <div class="f-item"><label for="f_pay_date">Tanggal Pembayaran</label>
              <input type="date" id="f_pay_date" name="pay_date" value="${esc(v.pay_date||'')}"></div>
            <div class="f-item"><label for="f_bank_info">Rekening / Info Kas</label>
              <input id="f_bank_info" name="bank_info" value="${esc(v.bank_info||'')}" placeholder="No. rekening atau info kas"></div>
          </div>
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" id="advXls" title="Export ke Excel (ExcelJS, dengan logo)">${IC.download} Excel</button>
        <button class="btn btn-ghost" id="advPdf" title="Export ke PDF">${IC.download} PDF</button>
        <span style="flex:1"></span>
        <button class="btn btn-ghost" id="cancelBtn">✕ Batal</button>
        <button class="btn btn-blue" id="saveBtn">${isNew?'Simpan':'Simpan Perubahan'}</button>
      </div>
    </div>`);
  const f = n => box.el.querySelector(`[name="${n}"]`);
  const curCode = () => (box.el.querySelector('#f_code').value||'').trim() || null;
  function updateSummary(){
    const s = advBudgetSummary({ code: curCode(), amount: grand(), items, date: f('date').value });
    box.el.querySelector('#sumTersedia').value = fmtRp(s.tersedia);
    box.el.querySelector('#sumDigunakan').value = fmtRp(s.digunakan);
    box.el.querySelector('#sumDiajukan').value = fmtRp(s.diajukan);
    const sisa = box.el.querySelector('#sumSisa'); sisa.value = fmtRp(s.sisa); sisa.style.color = s.sisa>=0 ? '#0E8A60' : '#C23333';
    box.el.querySelector('#sumTerbilang').value = terbilang(grand());
  }
  function drawItems(){
    box.el.querySelector('#advItemsBody').innerHTML = items.map((it,i)=>`
      <tr>
        <td style="text-align:center">${i+1}</td>
        <td><input class="cell-in" data-i="${i}" data-k="desc" value="${esc(it.desc)}" placeholder="Keterangan kebutuhan…" style="width:100%"></td>
        <td><input class="cell-in" data-i="${i}" data-k="unit" type="text" inputmode="numeric" value="${it.unit}" style="width:70px;text-align:center"></td>
        <td><input class="cell-in" data-i="${i}" data-k="price" type="text" inputmode="numeric" value="${fmtN(it.price)}" style="width:150px;text-align:right"></td>
        <td style="text-align:right;font-weight:600">${fmtRp((+it.unit||0)*(+it.price||0))}</td>
        <td style="text-align:center">${items.length>1?`<button class="icon-btn danger adv-item-del" data-i="${i}" title="Hapus baris">${IC.trash}</button>`:''}</td>
      </tr>`).join('');
    box.el.querySelector('#advItemsTotal').textContent = fmtRp(grand());
    box.el.querySelectorAll('.cell-in').forEach(inp=>inp.addEventListener('input', ()=>{
      const i=+inp.dataset.i, k=inp.dataset.k;
      items[i][k] = k==='desc' ? inp.value : (+String(inp.value).replace(/[^0-9]/g,'')||0);
      if(k!=='desc'){ box.el.querySelector('#advItemsTotal').textContent = fmtRp(grand());
        const cell = inp.closest('tr').children[4]; cell.textContent = fmtRp((+items[i].unit||0)*(+items[i].price||0)); updateSummary(); }
    }));
    box.el.querySelectorAll('.adv-item-del').forEach(b=>b.addEventListener('click', ()=>{ items.splice(+b.dataset.i,1); if(!items.length) items=[{desc:'',unit:1,price:0}]; drawItems(); updateSummary(); }));
  }
  drawItems(); updateSummary();
  box.el.querySelector('#advAddItem').addEventListener('click', ()=>{ items.push({desc:'',unit:1,price:0}); drawItems(); });
  const deptOfAct = wireActByDept(box, acts, depts, updateSummary);
  f('date').addEventListener('change', updateSummary);
  const currentRec = () => {
    const code = curCode();
    const advAcc = (f('adv_account').value.trim().match(/^(\d{5})/)||[])[1]||null;
    const bank = (f('bank').value.trim().match(/^(\d{5})/)||[])[1]||null;
    return { date:f('date').value, form:v.form, department:f('department').value||null, code,
      program: code ? (actByCode(code)||{}).name : null, pic:f('pic').value.trim()||null,
      tor:f('tor').value.trim()||null, notes:f('notes').value.trim()||null, method:f('method').value||null,
      pay_date:f('pay_date').value||null, bank_info:f('bank_info').value.trim()||null,
      adv_account:advAcc, bank, amount:grand(), status:v.status||'Draft',
      items: items.filter(it=>it.desc.trim()||+it.price>0) };
  };
  box.el.querySelector('#advPdf').addEventListener('click', ()=>exportAdvancePdf(currentRec()));
  box.el.querySelector('#advXls').addEventListener('click', ()=>exportAdvanceXlsEJ(currentRec()));
  box.el.querySelector('#cancelBtn').addEventListener('click', box.close);
  box.el.querySelector('#saveBtn').addEventListener('click', async e=>{
    const date=f('date').value, code=curCode();
    const advAcc=(f('adv_account').value.trim().match(/^(\d{5})/)||[])[1]||null;
    const bank=(f('bank').value.trim().match(/^(\d{5})/)||[])[1]||null;
    const cleanItems = items.filter(it=>it.desc.trim()||+it.price>0);
    const amount = cleanItems.reduce((s,it)=>s+(+it.unit||0)*(+it.price||0),0);
    if(!date){ Swal.fire('Tanggal Pengajuan wajib diisi.'); return; }
    if(!f('department').value){ Swal.fire('Bidang / Departemen wajib dipilih.'); return; }
    if(!code || !actByCode(code)){ Swal.fire('Nama Kegiatan wajib dipilih dari daftar Kegiatan.'); return; }
    if(deptOfAct(actByCode(code))!==f('department').value){ Swal.fire('Nama Kegiatan tidak sesuai dengan Bidang / Departemen yang dipilih.'); return; }
    if(!f('pic').value.trim()){ Swal.fire('PIC (penanggung jawab) wajib diisi.'); return; }
    if(!advAcc || !coaByCode(advAcc)){ Swal.fire('Akun Uang Muka (Debit) wajib dipilih dari Chart of Accounts.'); return; }
    if(!bank || !coaByCode(bank)){ Swal.fire('Akun Kas / Bank (Kredit) wajib dipilih dari Chart of Accounts.'); return; }
    if(!cleanItems.length || amount<=0){ Swal.fire('Tambahkan minimal satu rincian kebutuhan dengan nilai.'); return; }
    const rec = { date, form:v.form, department:f('department').value, code,
      program: (actByCode(code)||{}).name || null, pic:f('pic').value.trim(),
      tor:f('tor').value.trim()||null, notes:f('notes').value.trim()||null, method:f('method').value||null,
      pay_date:f('pay_date').value||null, bank_info:f('bank_info').value.trim()||null,
      adv_account:advAcc, bank, amount,
      settlement: isNew ? null : item.settlement, approved_by: isNew ? null : item.approved_by,
      status: isNew ? 'Draft' : item.status, items:cleanItems };
    e.target.disabled = true;
    try{
      if(isNew){
        const r = await apiAdvanceAdd(rec);
        rec.id = r.id || (Math.max(0, ...(S.data.cash_advances||[]).map(x=>x.id||0)) + 1);
        rec.items = cleanItems.map((it,idx)=>({id:idx+1, ...it, line:idx+1}));
        (S.data.cash_advances ||= []).push(rec);
      } else {
        rec.id = item.id; await apiAdvanceSave(rec);
        rec.items = cleanItems.map((it,idx)=>({id:idx+1, ...it, line:idx+1}));
        Object.assign(item, rec);
      }
      toast(isNew ? 'Uang muka tersimpan (Draft)' : 'Perubahan tersimpan');
      box.close(); drawCashAdvances();
    }catch(err){ e.target.disabled=false; Swal.fire(err.message); }
  });
}

/* ---------- Export satu pengajuan uang muka ---------- */
function advanceSummaryFields(rec){
  const s = advBudgetSummary(rec);
  return [
    ['Nomor Form', rec.form||'-'],
    ['Tanggal Pengajuan', fmtD(rec.date)],
    ['Bidang / Departemen', rec.department||'-'],
    ['Nama Kegiatan', rec.code ? rec.code+' — '+((actByCode(rec.code)||{}).name||'') : '-'],
    ['PIC', rec.pic||'-'],
    ['No. Referensi / TOR', rec.tor||'-'],
    ['Keterangan', rec.notes||'-'],
    ['Akun Uang Muka (Debit)', rec.adv_account ? rec.adv_account+' — '+((coaByCode(rec.adv_account)||{}).name||'') : '-'],
    ['Akun Kas / Bank (Kredit)', rec.bank ? rec.bank+' — '+((coaByCode(rec.bank)||{}).name||'') : '-'],
    ['Metode Pembayaran', rec.method||'-'],
    ['Tanggal Pembayaran', rec.pay_date?fmtD(rec.pay_date):'-'],
    ['Rekening / Info Kas', rec.bank_info||'-'],
    ['Anggaran Tersedia', fmtRp(s.tersedia)],
    ['Anggaran Sudah Digunakan', fmtRp(s.digunakan)],
    ['Nilai Diauukan', fmtRp(s.diajukan)],
    ['Sisa Anggaran', fmtRp(s.sisa)],
    ['Total Kebutuhan', fmtRp(rec.amount)],
    ['Terbilang', terbilang(rec.amount)]
  ];
}
function advanceItemRows(rec){
  const its = rec.items||[];
  const rows = its.map((it,i)=>[i+1, it.desc||'-', +it.unit||0, Math.round(+it.price||0), Math.round((+it.unit||0)*(+it.price||0))]);
  rows.push(['', 'Total Kebutuhan', '', '', Math.round(rec.amount||0)]);
  return rows;
}
async function exportAdvanceXlsEJ(rec){
  if(typeof ExcelJS==='undefined'){ Swal.fire('Library ExcelJS tidak tersedia.'); return; }
  try{
    await excelJsUnduh({
      filename:`ecclivion-uang-muka-${rec.form||'draft'}.xlsx`, sheetName:'Uang Muka',
      title:`Pengajuan Uang Muka · ${rec.form||''}`,
      subtitle:`${rec.department||''} · ${fmtRp(rec.amount)}`,
      info: advanceSummaryFields(rec),
      headers:['No','Keterangan','Unit','Harga Satuan','Nilai'],
      rows: advanceItemRows(rec), colWidths:[6,44,10,18,18]
    });
    toast('Excel uang muka berhasil diunduh (dengan logo)');
  }catch(e){ Swal.fire('Gagal membuat Excel: '+(e&&e.message||e)); }
}
function exportAdvancePdf(rec){
  if(!libsReady('pdf')) return;
  const doc = new window.jspdf.jsPDF({unit:'pt', format:'a4'});
  let y = pdfHeader(doc, `Pengajuan Uang Muka · ${rec.form||''}`, `${rec.department||''} · ${fmtRp(rec.amount)}`);
  doc.autoTable(Object.assign({}, AT, { startY:y, head:[['Keterangan','Nilai']], body:advanceSummaryFields(rec),
    columnStyles:{0:{cellWidth:190, fontStyle:'bold'}, 1:{cellWidth:'auto'}} }));
  doc.autoTable(Object.assign({}, AT, { startY:doc.lastAutoTable.finalY + 16,
    head:[['No','Keterangan','Unit','Harga Satuan','Nilai']],
    body:(rec.items||[]).map((it,i)=>[i+1, it.desc||'-', +it.unit||0, fmtRp(it.price), fmtRp((+it.unit||0)*(+it.price||0))]),
    columnStyles:{0:{cellWidth:30,halign:'center'},2:{halign:'center'},3:{halign:'right'},4:{halign:'right'}},
    foot:[['','Total Kebutuhan','','',fmtRp(rec.amount)]], footStyles:{fillColor:[240,242,247],textColor:[20,44,90],fontStyle:'bold'} }));
  pdfFooter(doc);
  doc.save(`ecclivion-uang-muka-${rec.form||'draft'}.pdf`);
  toast('PDF uang muka berhasil diunduh');
}

/* ---------- Export daftar ---------- */
function exportCashAdvancesExcel(){
  if(!libsReady('xlsx')) return;
  const rows = cashAdvanceRows();
  const data = rows.map((a,i)=>({
    'No':i+1, 'Tanggal':a.date, 'Nomor Form':a.form, 'Departemen':a.department||'-',
    'Program':a.program||'-', 'Penanggung Jawab':a.pic||'-', 'Nominal':Math.round(advAmount(a)),
    'No. Pertanggungjawaban':a.settlement||'-', 'Status':a.status
  }));
  const tot = rows.reduce((s,a)=>s+advAmount(a),0);
  data.push({'No':'TOTAL','Nominal':Math.round(tot)});
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), 'Pengeluaran Uang Muka');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Info':'Pencarian Aktif','Nilai':S.adv.q.trim()?`"${S.adv.q.trim()}"`:'Tidak ada'},
    {'Info':'Jumlah Pengajuan','Nilai':rows.length},
    {'Info':'Total Nominal','Nilai':Math.round(tot)},
    {'Info':'Sudah Dijurnal','Nilai':rows.filter(a=>a.status==='Sudah Dijurnal').length},
    {'Info':'Tanggal Export','Nilai':TODAY.toLocaleDateString('id-ID')}
  ]), 'Info Export');
  XLSX.writeFile(wb, `ecclivion-uang-muka-${today8()}.xlsx`);
  toast(`Excel uang muka (${rows.length} pengajuan) berhasil diunduh`);
}

function exportCashAdvancesPdf(){
  if(!libsReady('pdf')) return;
  const rows = cashAdvanceRows();
  const tot = rows.reduce((s,a)=>s+advAmount(a),0);
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Pengeluaran Uang Muka',
    `${rows.length} pengajuan · Total ${fmtRp(tot)} · ${TODAY.toLocaleDateString('id-ID')}`);
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['Tanggal','Nomor Form','Departemen','Program','Penanggung Jawab','Nominal','No. Pertanggungjawaban','Status']],
    body: rows.map(a=>[fmtD(a.date), a.form, a.department||'—', a.program||'—', a.pic||'—',
      fmtRp(advAmount(a)), a.settlement||'—', a.status]),
    columnStyles:{0:{cellWidth:56}, 1:{cellWidth:92, fontStyle:'bold'}, 5:{halign:'right', cellWidth:82},
      6:{cellWidth:110}, 7:{cellWidth:78}},
    foot: [['','','','','TOTAL', fmtRp(tot), '','']],
    footStyles:{fillColor:[222,232,244], textColor:NAVY, fontStyle:'bold', fontSize:8, halign:'right'},
    didParseCell: d => {
      if(d.section==='body' && d.column.index===7){
        const s = rows[d.row.index].status;
        d.cell.styles.textColor = s==='Sudah Dijurnal' ? [109,40,217] : s==='Ditolak' ? [200,52,52] : [104,117,138];
        d.cell.styles.fontStyle = 'bold';
      }
    }
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-uang-muka-${today8()}.pdf`);
  toast(`PDF uang muka (${rows.length} pengajuan) berhasil diunduh`);
}

/* ---------- Export detail (Simpan PDF) ---------- */
function exportCashAdvanceDetailPdf(a){
  const cap = captureModal(openCashAdvanceDetail, a);
  exportModalPdf(cap, 'uang-muka');
}
