/* ============================================================
   PERTANGGUNGJAWABAN UANG MUKA (advance settlements)
   ============================================================ */
const STL_STATUSES = ['Draft','Diajukan','Disetujui','Draft Jurnal','Diajukan Jurnal','Sudah Dijurnal','Ditolak'];
const APPR_ROLE_STATES = { requester:'Diajukan', checker:'Ok', approver:'Disetujui', finance:'Dibayar' };
const apiSettlementAdd  = r => apiCall('/api/settlements','POST',r);
const apiSettlementSave = r => apiCall(`/api/settlements/${r.id}`,'PUT',r);
const apiSettlementDel  = id => apiCall(`/api/settlements/${id}`,'DELETE');

const stlStatusChip = st => st==='Disetujui'
  ? `<span class="chip up">Disetujui</span>`
  : st==='Posted' ? `<span class="chip up">Disetujui</span>`
  : st==='Sudah Dijurnal' ? `<span class="chip" style="background:#EDE9FE;color:#6D28D9">Sudah Dijurnal</span>`
  : st==='Draft Jurnal' ? `<span class="chip" style="background:#E7EEFB;color:#1257A6">Draft Jurnal</span>`
  : st==='Ditolak' ? `<span class="chip down">Ditolak</span>`
  : st==='Diajukan' ? `<span class="chip" style="background:#DDF6FB;color:#0E7490">Diajukan</span>`
  : `<span class="chip flat">Draft</span>`;
const stlItemTotal = s => (s.items||[]).reduce((a,it)=>a+(+it.amount||0),0);
const stlActual = s => (s.items&&s.items.length) ? stlItemTotal(s) : (+s.actual_amount||0);
const advByForm = form => (S.data.cash_advances||[]).find(a=>a.form===form);

function renderSettlements(){
  S.stl = S.stl || {dept:'', q:'', year:'', month:'', from:'', to:'', per:10, page:1};
  const st = S.stl;
  const depts = [...new Set((S.data.advance_settlements||[]).map(s=>s.department).filter(Boolean))].sort();
  $('#content').innerHTML = `
    ${periodFilterCard('stl', st)}
    <div class="bud-pills">
      <span class="bar-spacer"></span>
      <button class="btn btn-ghost btn-sm" id="stlPdf" title="Unduh daftar pertanggungjawaban sebagai PDF (sesuai filter aktif)">${IC.download} PDF</button>
      <button class="btn btn-ghost btn-sm" id="stlXls" title="Unduh daftar pertanggungjawaban sebagai Excel (sesuai filter aktif)">${IC.download} Excel</button>
      <button class="btn btn-gold btn-sm" id="stlAdd" ${(hasPerm('manage_advance')||hasPerm('create_advance_settlement'))?'':'disabled'}>${IC.plus} Tambah Pertanggungjawaban</button>
    </div>
    <div class="card" style="padding:14px 18px; margin-bottom:14px; display:flex; gap:14px; flex-wrap:wrap; align-items:flex-end">
      <div class="f-item" style="min-width:260px"><label for="stlDept">Departemen</label>
        <select id="stlDept"><option value="">Semua Departemen</option>
          ${depts.map(dp=>`<option ${st.dept===dp?'selected':''}>${esc(dp)}</option>`).join('')}</select>
      </div>
      <button class="btn btn-blue btn-sm" id="stlFilter" style="margin-bottom:2px">Filter</button>
      <button class="btn btn-ghost btn-sm" id="stlReset" style="margin-bottom:2px">Reset</button>
    </div>
    <div class="card table-card">
      <div style="padding:18px 18px 0"><h3 style="text-transform:uppercase; font-size:12px; letter-spacing:.06em; color:var(--muted)">Daftar Pertanggungjawaban</h3></div>
      <div class="table-tools" style="padding:10px 18px; display:flex; align-items:center; gap:12px; flex-wrap:wrap">
        <label style="font-size:12px; color:var(--muted)">Tampilkan
          <select class="mini" id="stlPer">${[10,25,50,100].map(n=>`<option ${st.per===n?'selected':''}>${n}</option>`).join('')}</select> entri
        </label>
        <span class="bar-spacer"></span>
        <div class="search-wrap" style="max-width:260px">${IC.search}
          <input class="search-input" id="stlQ" type="search" placeholder="kata kunci pencarian" value="${esc(st.q)}" aria-label="Cari pertanggungjawaban">
        </div>
      </div>
      <div class="table-wrap">
        <table class="data bud-table">
          <thead><tr>
            <th style="white-space:nowrap">Tanggal</th><th>Nomor Form</th><th>No. Uang Muka</th>
            <th>Departemen</th><th>Program</th><th>Penanggung Jawab</th>
            <th style="text-align:center">Status</th><th style="text-align:right">Biaya</th>
            <th style="width:112px; text-align:center">Aksi</th>
          </tr></thead>
          <tbody id="stlBody"></tbody>
          <tfoot id="stlFoot"></tfoot>
        </table>
      </div>
      <div class="table-foot" style="display:flex; align-items:center; gap:10px; flex-wrap:wrap">
        <span id="stlInfo"></span><span class="bar-spacer"></span>
        <button class="btn btn-ghost btn-sm" id="stlPrev">Sebelumnya</button>
        <div class="page-btns" id="stlPages"></div>
        <button class="btn btn-ghost btn-sm" id="stlNext">Selanjutnya</button>
      </div>
    </div>`;
  const applyDept = ()=>{ S.stl.dept = $('#stlDept').value; S.stl.page=1; drawSettlements(); };
  $('#stlFilter').addEventListener('click', applyDept);
  $('#stlDept').addEventListener('change', applyDept);
  $('#stlReset').addEventListener('click', ()=>{ Object.assign(S.stl, {dept:'', q:'', page:1}); renderSettlements(); });
  $('#stlQ').addEventListener('input', e=>{ st.q=e.target.value; st.page=1; drawSettlements(); });
  wirePeriodFilter('stl', st, drawSettlements);
  $('#stlPer').addEventListener('change', e=>{ st.per=+e.target.value; st.page=1; drawSettlements(); });
  $('#stlPrev').addEventListener('click', ()=>{ if(st.page>1){ st.page--; drawSettlements(); } });
  $('#stlNext').addEventListener('click', ()=>{ st.page++; drawSettlements(); });
  $('#stlAdd').addEventListener('click', (e)=>{ if(e.currentTarget.disabled || (!hasPerm('manage_advance') && !hasPerm('create_advance_settlement'))) return; openSettlementForm(null); });
  $('#stlPdf').addEventListener('click', exportSettlementsPdf);
  $('#stlXls').addEventListener('click', exportSettlementsExcel);
  drawSettlements();
}

function settlementRows(){
  const st = S.stl, q = st.q.trim().toLowerCase();
  return (S.data.advance_settlements||[]).filter(s=>{
    if(!periodMatch(st, s.date)) return false;
    if(st.dept && (s.department||'')!==st.dept) return false;
    if(q && ![s.form, s.advance_form, s.department, s.program, s.pic, s.status]
      .some(v=>(v||'').toLowerCase().includes(q))) return false;
    return true;
  }).sort((a,b)=>(b.date||'').localeCompare(a.date||''));
}

function drawSettlements(){
  const st = S.stl, rows = settlementRows();
  const totalPages = Math.max(1, Math.ceil(rows.length/st.per));
  st.page = Math.min(st.page, totalPages);
  const slice = rows.slice((st.page-1)*st.per, st.page*st.per);
  $('#stlBody').innerHTML = slice.length ? slice.map(s=>`
    <tr>
      <td style="white-space:nowrap">${fmtD(s.date)}</td>
      <td style="white-space:nowrap; font-weight:700">${esc(s.form)}</td>
      <td style="white-space:nowrap">${esc(s.advance_form)}</td>
      <td class="muted">${esc(s.department||'—')}</td>
      <td class="muted">${esc(s.program||'—')}</td>
      <td class="muted">${esc(s.pic||'—')}</td>
      <td style="text-align:center">${stlStatusChip(s.status)}</td>
      <td style="text-align:right; white-space:nowrap; font-weight:700">${fmtRp(stlActual(s))}</td>
      <td class="row-act" style="text-align:center">
        <button class="icon-btn stl-view" data-id="${s.id}" title="Lihat detail" aria-label="Lihat detail">${IC.eye}</button>
        ${s.status==='Draft'?`<button class="icon-btn stl-edit" data-id="${s.id}" title="Ubah" aria-label="Ubah" style="color:#C56A00;border-color:#F0C98A;background:#FFF6E6" ${(hasPerm('manage_advance')||hasPerm('create_advance_settlement'))?'':'disabled'}>${IC.edit}</button>`:''}
        ${s.status==='Draft'?`<button class="btn btn-sm stl-submit" data-id="${s.id}" style="background:#F0A202;color:#fff;padding:5px 10px" ${(hasPerm('manage_advance')||hasPerm('create_advance_settlement'))?'':'disabled'}>${IC.approve||''} Pengajuan untuk Approval</button>`:''}
        ${s.status==='Disetujui'?`<button class="btn btn-sm stl-mkjrnl" data-id="${s.id}" style="background:#0E8A60;color:#fff;padding:5px 10px" ${(hasPerm('manage_advance')||hasPerm('create_advance_journal_draft'))?'':'disabled'}>${IC.journal||''} Buat Draft Jurnal</button>`:''}
      </td>
    </tr>`).join('') : `<tr><td colspan="9" style="text-align:center;padding:34px;color:var(--muted)">Belum ada pertanggungjawaban uang muka.</td></tr>`;
  const tot = rows.reduce((a,s)=>a+stlActual(s),0);
  $('#stlFoot').innerHTML = rows.length ? `
    <tr class="bud-total">
      <td></td><td></td><td></td><td></td><td></td><td></td>
      <td style="text-align:right; font-weight:800">TOTAL</td>
      <td style="text-align:right; font-weight:800">${fmtRp(tot)}</td><td></td>
    </tr>` : '';
  $('#stlInfo').textContent = rows.length
    ? `Menampilkan ${(st.page-1)*st.per+1} sampai ${Math.min(st.page*st.per, rows.length)} dari ${rows.length} entri`
    : 'Menampilkan 0 sampai 0 dari 0 entri';
  const nums = [];
  for(let n=1; n<=totalPages; n++){
    if(n===1 || n===totalPages || Math.abs(n-st.page)<=2) nums.push(n);
    else if(nums[nums.length-1]!=='…') nums.push('…');
  }
  $('#stlPages').innerHTML = nums.map(n=>n==='…'
    ? `<span class="page-ellipsis">…</span>`
    : `<button class="page-num ${n===st.page?'on':''}" data-p="${n}">${n}</button>`).join('');
  $$('#stlPages .page-num').forEach(b=>b.addEventListener('click', ()=>{ st.page=+b.dataset.p; drawSettlements(); }));
  $('#stlPrev').disabled = st.page<=1;
  $('#stlNext').disabled = st.page>=totalPages;
  const find = id => (S.data.advance_settlements||[]).find(s=>s.id===+id);
  $$('.stl-view').forEach(b=>b.addEventListener('click', ()=>openSettlementDetail(find(b.dataset.id))));
  $$('.stl-edit').forEach(b=>b.addEventListener('click', ()=>openSettlementForm(find(b.dataset.id))));
  $$('.stl-submit').forEach(b=>b.addEventListener('click', ()=>openSettlementForm(find(b.dataset.id), 'submit')));
  $$('.stl-mkjrnl').forEach(b=>b.addEventListener('click', ()=>openSettlementJournalModal(find(b.dataset.id))));
}

function apprRow(role, label, name, status){
  const done = !!status;
  return `<div class="appr-row">
    <div><div class="appr-role">${esc(label)}</div><div class="appr-name">${esc(name||'—')}</div></div>
    <span class="chip ${done?'up':'flat'}">${done?'✓ '+esc(status):'Menunggu'}</span>
  </div>`;
}

function openSettlementDetail(s, mode){
  if(!s) return;
  const approve = (mode==='approve');
  const actual = stlActual(s);
  const sisa = (+s.advance_amount||0) - actual;
  const defApvDate = s.approved_date || s.settle_sub_date || s.date || isoToday();
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Detail pertanggungjawaban uang muka" style="max-width:940px">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">PJ</div>
        <div><h2>${approve?'Persetujuan Pertanggungjawaban Uang Muka':'Detail Pertanggungjawaban Uang Muka'}</h2>
        <div class="mh-sub">Realisasi penggunaan uang muka · ${esc(s.form)}</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="stl-hero">
          <div>
            <div class="stl-hero-form">${esc(s.form)}</div>
            <div class="stl-hero-prog">${esc(s.program||'—')}</div>
            <div class="stl-hero-meta">${esc(s.department||'—')} &nbsp;·&nbsp; PIC ${esc(s.pic||'—')} &nbsp;·&nbsp; ${fmtD(s.date)}</div>
          </div>
          <div style="text-align:right">${stlStatusChip(s.status)}<div class="stl-hero-adv">Uang Muka: ${esc(s.advance_form||'—')}</div></div>
        </div>
        <div class="stl-cards">
          <div class="stl-card"><span>Jumlah Uang Muka</span><b>${fmtRp(s.advance_amount)}</b></div>
          <div class="stl-card"><span>Total Realisasi</span><b style="color:#0E8A60">${fmtRp(actual)}</b></div>
          <div class="stl-card"><span>${sisa>=0?'Sisa Uang Muka':'Kelebihan Pengeluaran'}</span><b style="color:${sisa>=0?'#C56A00':'#C23333'}">${fmtRp(Math.abs(sisa))}</b></div>
        </div>

        <div class="detail-sect">Informasi Kegiatan &amp; Uang Muka</div>
        <div class="detail-grid">
          ${dItem('No. Uang Muka (ADV-REQ)', esc(s.advance_form||'—'))}
          ${dItem('No. Form Pertanggungjawaban', esc(s.form))}
          ${dItem('Tanggal Pertanggungjawaban', fmtD(s.date))}
          ${dItem('Bidang / Departemen', esc(s.department||'—'))}
          ${dItem('Kode Kegiatan', s.code?`<span class="chip flat">${esc(s.code)}</span>`:'—')}
          ${dItem('Reference (TOR/KAK)', esc(s.ref_tor||'—'))}
          ${dItem('Nama Kegiatan', esc(s.program||'—'), true)}
          ${dItem('PIC / Penanggung Jawab', esc(s.pic||'—'))}
        </div>

        <div class="detail-sect">Rincian Realisasi Pengeluaran</div>
        <div class="table-wrap"><table class="data mini-table">
          <thead><tr><th style="width:36px">No.</th><th style="width:150px">Kode Akun</th><th>Nama Akun</th><th>Keterangan</th><th style="text-align:right">Jumlah (Rp)</th></tr></thead>
          <tbody>${(s.items||[]).map((it,i)=>`<tr>
            <td>${i+1}</td>
            <td>${it.account?coaLink(it.account):'—'}</td>
            <td class="muted">${esc(it.account?((coaByCode(it.account)||{}).name||''):'')}</td>
            <td>${esc(it.desc||'—')}</td>
            <td style="text-align:right; white-space:nowrap; font-weight:700">${fmtRp(it.amount)}</td>
          </tr>`).join('')||`<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:14px">Belum ada rincian.</td></tr>`}</tbody>
          <tfoot><tr class="bud-total"><td colspan="4" style="text-align:right; font-weight:800">Total Realisasi</td>
            <td style="text-align:right; font-weight:800; color:#0E8A60">${fmtRp(actual)}</td></tr></tfoot>
        </table></div>

        ${(+s.return_amount||0)>0 ? `
        <div class="detail-sect">Setoran Pengembalian Sisa</div>
        <div class="detail-grid">
          ${dItem('Tanggal Setor', s.return_date?fmtD(s.return_date):'—')}
          ${dItem('Nilai Setoran', `<b>${fmtRp(s.return_amount)}</b>`)}
          ${dItem('Metode', esc(s.return_method||'—'))}
          ${dItem('Akun Kas/Bank', s.return_account?esc(coaFull(s.return_account)):'—', true)}
        </div>` : ''}

        <div class="detail-sect">Persetujuan</div>
        <div class="form-grid" style="grid-template-columns:1fr 1fr; gap:14px 18px">
          <div class="f-item"><label${approve?' for="stlApvUser"':''}>Disetujui Oleh ${approve?'<span class="req">*</span>':''}</label>
            ${approve
              ? `<select id="stlApvUser">${approverOptions(s.approver_id)}</select>
                 <div class="f-hint">Nama ini tercatat sebagai penyetuju pertanggungjawaban.</div>`
              : `<input value="${esc(s.approver_name||'—')}" readonly style="background:#F3F5F9;font-weight:600">`}</div>
          <div class="f-item"><label>Tanggal Disetujui</label>
            ${approve
              ? `<input type="date" id="stlApvDate" value="${esc(defApvDate)}"><div class="f-hint">Dapat diubah — menjadi tanggal persetujuan pertanggungjawaban.</div>`
              : `<input value="${s.approved_date?fmtD(s.approved_date):'—'}" readonly style="background:#F3F5F9">`}</div>
        </div>
      </div>
      <div class="modal-foot">
        ${approve
          ? `<button class="btn btn-ghost" id="stlApvCancel">Batal</button><span style="flex:1"></span>
             <button class="btn btn-danger" id="stlApvReject" ${(!hasPerm('manage_advance')&&!hasPerm('approve_advance_settlement'))?'disabled':''}>Ditolak</button>
             <button class="btn btn-blue" id="stlApvOk" style="background:#22C55E;border-color:#22C55E" ${(!hasPerm('manage_advance')&&!hasPerm('approve_advance_settlement'))?'disabled':''}>Ya, Disetujui</button>`
          : `<button class="btn btn-sm btn-head" id="stlDetPdf">${IC.download} Cetak PDF</button>
              ${s.status==='Draft' ? `<button class="btn btn-danger" id="stlDelBtn" ${(hasPerm('manage_advance')||hasPerm('delete_advance_request'))?'':'disabled'}>${IC.trash} Hapus</button>` : ''}
              <span style="flex:1"></span>
              <button class="btn btn-ghost" id="stlCloseBtn">← Kembali</button>
              ${s.status==='Draft' ? `<button class="btn btn-blue" id="stlEditBtn" ${(hasPerm('manage_advance')||hasPerm('create_advance_settlement'))?'':'disabled'}>${IC.edit} Ubah</button>` : ''}`}
      </div>
    </div>`);
  wireCoaLinks(box.el);
  box.el.querySelectorAll('.coa-link').forEach(a=>a.addEventListener('click', box.close));
  box.el.querySelector('#stlCloseBtn')?.addEventListener('click', box.close);
  box.el.querySelector('#stlApvCancel')?.addEventListener('click', box.close);
  box.el.querySelector('#stlEditBtn')?.addEventListener('click', ()=>{ if(!hasPerm('manage_advance') && !hasPerm('create_advance_settlement')){ Swal.fire('Anda tidak memiliki izin untuk mengubah pertanggungjawaban.'); return; } box.close(); openSettlementForm(s); });
  box.el.querySelector('#stlDetPdf')?.addEventListener('click', ()=>exportSettlementDetailPdf(s));
  box.el.querySelector('#stlDelBtn')?.addEventListener('click', async ()=>{
    if(!hasPerm('manage_advance') && !hasPerm('delete_advance_request')){ Swal.fire('Anda tidak memiliki izin untuk menghapus pertanggungjawaban.'); return; }
    if(!confirm(`Hapus pertanggungjawaban ${s.form}?`)) return;
    try{ await apiSettlementDel(s.id); S.data.advance_settlements = S.data.advance_settlements.filter(x=>x.id!==s.id);
      box.close(); toast('Pertanggungjawaban dihapus'); drawSettlements(); }catch(err){ Swal.fire(err.message); }
  });
  box.el.querySelector('#stlApvOk')?.addEventListener('click', async e=>{
    const tgl = box.el.querySelector('#stlApvDate').value;
    if(!tgl){ Swal.fire('Tanggal Disetujui wajib diisi.'); return; }
    if(!guardJournalDate(tgl, 'persetujuan pertanggungjawaban')) return;
    const selU = box.el.querySelector('#stlApvUser');
    const u = (S.data.app_users||[]).find(x=>String(x.id)===String(selU && selU.value));
    if(selU && !u){ Swal.fire('Pilih user yang menyetujui.'); return; }
    e.target.disabled = true;
    const prev = {status:s.status, approved_date:s.approved_date,
      approver_name:s.approver_name, approver_id:s.approver_id, approver_status:s.approver_status};
    s.status = 'Disetujui'; s.approved_date = tgl;
    if(u){ s.approver_name = (u.full_name||u.username); s.approver_id = u.id; }
    else if(!s.approver_name) s.approver_name = CURRENT_USER;
    s.approver_status = 'Disetujui';
    try{ await apiSettlementSave(s);
      toast(`Pertanggungjawaban disetujui oleh ${s.approver_name} per ${fmtD(tgl)}`);
      box.close(); if($('#xaBody')||true) drawExpenseApproval(); }
    catch(err){ Object.assign(s, prev); e.target.disabled=false; Swal.fire(err.message); }
  });
  box.el.querySelector('#stlApvReject')?.addEventListener('click', async ()=>{
    const reason = prompt(`Alasan penolakan ${s.form} (opsional):`, ''); if(reason===null) return;
    const prev = {status:s.status};
    s.status = 'Ditolak'; s.reject_reason = reason||null;
    try{ await apiSettlementSave(s); toast('Pertanggungjawaban ditolak'); box.close(); drawExpenseApproval(); }
    catch(err){ Object.assign(s, prev); Swal.fire(err.message); }
  });
}

function settlementJournalLines(s){
  const actual = stlActual(s); const ret = +s.return_amount||0;
  const adv = advByForm(s.advance_form);
  const advAcc = (adv && adv.adv_account) || '11501';
  const lines = [];
  (s.items||[]).forEach(it=>{ if(+it.amount>0) lines.push({code:it.account||'52000', side:'D', amount:+it.amount}); });
  if(ret>0 && s.return_account) lines.push({code:s.return_account, side:'D', amount:ret});
  lines.push({code:advAcc, side:'K', amount:actual+ret});
  return lines;
}

/* Buat Draft Jurnal Pertanggungjawaban (Dr rincian biaya / Cr Uang Muka) */
function openSettlementJournalModal(s, mode, ja){
  const create = !mode || mode==='create';
  if(create && (!s || s.status!=='Disetujui')){ toast('Pertanggungjawaban harus berstatus Disetujui'); return; }
  if(!s) return;
  const lines = settlementJournalLines(s);
  const totD = lines.filter(l=>l.side==='D').reduce((a,l)=>a+l.amount,0);
  const totK = lines.filter(l=>l.side==='K').reduce((a,l)=>a+l.amount,0);
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Buat draft jurnal pertanggungjawaban" style="max-width:880px">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">📄</div>
        <div><h2>Detail Jurnal Pengeluaran</h2><div class="mh-sub">Buat Draft Jurnal Pertanggungjawaban Uang Muka</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="detail-grid">
          ${dItem('No Jurnal', `<b>${esc(s.form)}</b>`)}
          ${dItem('Modul', 'Pertanggungjawaban Uang Muka')}
          ${create
            ? dItem('Tanggal', `<input type="date" id="sjDate" value="${esc(jrClamp(s.journal_date||s.approved_date||s.date, s.approved_date))}" ${jrMin(s.approved_date)} style="padding:5px 9px;border:1px solid #D6DEE8;border-radius:7px">${jrHint(s.approved_date)}`)
            : dItem('Tanggal', fmtD(s.journal_date||s.approved_date||s.date))}
          ${dItem('Status Posting', postingChip(s.status==='Sudah Dijurnal'?'Posted':'Draft'))}
          ${dItem('Status Approval', xpStatusChip(s.status==='Sudah Dijurnal'?'Approved':(mode==='approve'||s.status==='Diajukan Jurnal')?'Pending':'Draft'))}
          ${dItem('Total', `<b>${fmtRp(totD)}</b>`)}
          ${dItem('Keterangan', esc(`Pertanggungjawaban uang muka ${s.program||''} — ${s.advance_form||''}`.trim()), true)}
        </div>
        ${mode==='approve' ? approvalBlock('sjApv', {
            date: s.journal_approved_date || s.journal_date || s.approved_date,
            by: s.journal_approver_name, userId: s.journal_approver_id,
            floor: s.approved_date, konteks: 'jurnal pertanggungjawaban' })
          : (s.journal_approved_date || s.journal_approver_name)
            ? approvalBlock('sjApv', { view:true, date:s.journal_approved_date, by:s.journal_approver_name })
            : ''}
        <div class="detail-sect">Baris Jurnal</div>
        <div class="table-wrap"><table class="data mini-table">
          <thead><tr><th style="width:150px">Akun</th><th>Nama Akun</th><th style="text-align:right">Debit</th><th style="text-align:right">Kredit</th></tr></thead>
          <tbody>${lines.map(l=>`<tr>
            <td><b>${esc(l.code)}</b></td><td class="muted">${esc((coaByCode(l.code)||{}).name||'')}</td>
            <td style="text-align:right;${l.side==='D'?'font-weight:700;color:#0E8A60':''}">${l.side==='D'?fmtRp(l.amount):fmtRp(0)}</td>
            <td style="text-align:right;${l.side==='K'?'font-weight:700;color:#C23333':''}">${l.side==='K'?fmtRp(l.amount):fmtRp(0)}</td>
          </tr>`).join('')}</tbody>
          <tfoot><tr class="bud-total"><td colspan="2" style="text-align:right;font-weight:800">Total</td>
            <td style="text-align:right;font-weight:800">${fmtRp(totD)}</td><td style="text-align:right;font-weight:800">${fmtRp(totK)}</td></tr></tfoot>
        </table></div>
        <div class="f-hint" style="margin-top:6px">Debit: rincian realisasi biaya${(+s.return_amount||0)>0?' + setoran pengembalian sisa':''}. Kredit: Uang Muka.</div>
      </div>
      <div class="modal-foot"><span style="flex:1"></span>
        ${mode==='approve'
          ? `<button class="btn btn-ghost" id="sjCancel">Batal</button>
             <button class="btn btn-danger" id="sjReject" ${(!hasPerm('manage_advance')&&!hasPerm('approve_advance_journal'))?'disabled':''}>Ditolak</button>
             <button class="btn btn-blue" id="sjApprove" style="background:#22C55E;border-color:#22C55E" ${(!hasPerm('manage_advance')&&!hasPerm('approve_advance_journal'))?'disabled':''}>Ya, Disetujui</button>`
          : mode==='view'
            ? `<button class="btn btn-ghost" id="sjCancel">Tutup</button>`
            : `<button class="btn btn-ghost" id="sjCancel">Batal</button>
               <button class="btn btn-blue" id="sjCreate" ${(!hasPerm('manage_advance')&&!hasPerm('create_advance_journal_draft'))?'disabled':''}>Buat Draft Jurnal</button>`}</div>
    </div>`);
  box.el.querySelector('#sjCancel').addEventListener('click', box.close);
  box.el.querySelector('#sjApprove')?.addEventListener('click', async ev=>{
    if(!hasPerm('manage_advance') && !hasPerm('approve_advance_journal')){ Swal.fire('Anda tidak memiliki izin untuk menyetujui jurnal.'); return; }
    const apv = readApproval(box.el, 'sjApv', { floor:s.approved_date, konteks:'jurnal pertanggungjawaban' });
    if(!apv) return;
    ev.target.disabled = true;
    const prev = { status:s.status, journal_date:s.journal_date,
      journal_approved_date:s.journal_approved_date, journal_approver_name:s.journal_approver_name,
      journal_approver_id:s.journal_approver_id };
    s.status = 'Sudah Dijurnal';
    s.journal_date = apv.date;
    s.journal_approved_date = apv.date;
    s.journal_approver_name = apv.name;
    s.journal_approver_id = apv.user.id;
    if(ja){ ja.got = ja.needed||1; ja.status='Sudah Dijurnal'; ja.approver=apv.name; ja.approved_date=apv.date;
      if((ja.approvers||[])[0]){ ja.approvers[0].status='approved'; ja.approvers[0].at=apv.date;
        ja.approvers[0].name = apv.name; }
      try{ await apiJApprovalSave(mapJA(ja)); }catch(_){} }
    try{ await apiSettlementSave(s);
      toast(`Jurnal pertanggungjawaban disetujui oleh ${apv.name} per ${fmtD(apv.date)}`);
      box.close(); if($('#xjaBody')) drawExpenseJournalApproval(); }
    catch(err){ Object.assign(s, prev); ev.target.disabled=false; Swal.fire(err.message); }
  });
  box.el.querySelector('#sjReject')?.addEventListener('click', async ()=>{
    if(!hasPerm('manage_advance') && !hasPerm('approve_advance_journal')){ Swal.fire('Anda tidak memiliki izin untuk menolak jurnal.'); return; }
    const reason = prompt('Alasan penolakan (opsional):',''); if(reason===null) return;
    s.status = 'Draft Jurnal';
    if(ja){ ja.status='Ditolak'; ja.reject_reason=reason||null; ja.approver=CURRENT_USER; try{ await apiJApprovalSave(mapJA(ja)); }catch(_){} }
    try{ await apiSettlementSave(s); toast('Jurnal pertanggungjawaban ditolak'); box.close(); if($('#xjaBody')) drawExpenseJournalApproval(); }
    catch(err){ Swal.fire(err.message); }
  });
  box.el.querySelector('#sjCreate')?.addEventListener('click', async e=>{
    if(!hasPerm('manage_advance') && !hasPerm('create_advance_journal_draft')){ Swal.fire('Anda tidak memiliki izin untuk membuat draft jurnal.'); return; }
    const jdate = box.el.querySelector('#sjDate').value || s.approved_date || s.date;
    if(!guardJournalAfterApproval(jdate, s.approved_date, 'jurnal pertanggungjawaban')) return;
    e.target.disabled = true; const prev = {status:s.status, journal_date:s.journal_date};
    s.journal_date = jdate; s.status = 'Draft Jurnal';
    try{ await apiSettlementSave(s); toast('Draft jurnal pertanggungjawaban dibuat — muncul di menu Jurnal Pengeluaran');
      box.close(); if($('#stlBody')) drawSettlements(); location.hash = '#/jurnal-pengeluaran'; }
    catch(err){ Object.assign(s, prev); e.target.disabled=false; Swal.fire(err.message); }
  });
}

function nextSettlementFormNo(){
  const nums = (S.data.advance_settlements||[]).map(s=>{ const m=(s.form||'').match(/^ADV-STL-(\d+)$/); return m?+m[1]:0; });
  return `ADV-STL-${String(Math.max(0,...nums)+1).padStart(5,'0')}`;
}

function openSettlementForm(item, mode){
  const isNew = !item;
  if (isNew && !hasPerm('manage_advance') && !hasPerm('create_advance_settlement')) {
    Swal.fire('Anda tidak memiliki izin untuk menambah pertanggungjawaban uang muka.');
    return;
  }
  if (!isNew && !hasPerm('manage_advance') && !hasPerm('create_advance_settlement')) {
    Swal.fire('Anda tidak memiliki izin untuk mengubah pertanggungjawaban uang muka.');
    return;
  }
  const submitMode = (mode==='submit');
  const advances = (S.data.cash_advances||[]);
  const v = item || {date:isoToday(), form:nextSettlementFormNo(), advance_form:'',
    department:'', code:'', program:'', pic:'', ref_tor:'', advance_amount:0, actual_amount:0,
    advance_sub_date:'', settle_sub_date:isoToday(),
    return_amount:0, return_date:'', return_method:'Transfer Bank', return_account:'',
    requester_name:'', status:'Draft', items:[]};
  const expAccs = (S.data.accounts||[]).filter(a=>['Biaya','Beban'].includes(a.type) && a.classification==='Detail');
  const bankAccs = (S.data.accounts||[]).filter(a=>a.type==='Aset' && a.classification==='Detail' && a.code.startsWith('111'));
  let items = JSON.parse(JSON.stringify(v.items||[]));
  if(!items.length) items.push({account:'', desc:'', amount:0});
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="${isNew?'Tambah':(submitMode?'Ajukan':'Ubah')} pertanggungjawaban uang muka" style="max-width:1000px">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">PJ</div>
        <div><h2>${submitMode?'Pengajuan Approval Pertanggungjawaban':(isNew?'Tambah Pertanggungjawaban Uang Muka':'Ubah Pertanggungjawaban Uang Muka')}</h2>
        <div class="mh-sub">Realisasi penggunaan uang muka & penyelesaian sisa dana</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">

        <div class="fsect"><div class="fsect-title">1 · Informasi Kegiatan &amp; Uang Muka</div>
          <div class="form-grid" style="grid-template-columns:repeat(3,1fr); gap:16px 18px">
            <div class="f-item" style="grid-column:1/-1"><label for="f_advance">No. Uang Muka (ADV-REQ) <span class="req">*</span></label>
              <input id="f_advance" name="advance_form" value="${esc(v.advance_form||'')}" list="stlAdvList" placeholder="Cari / pilih pengajuan uang muka yang sudah disetujui…" autocomplete="off">
              <datalist id="stlAdvList">${advances.map(a=>`<option value="${esc(a.form)}">${esc(a.program||'')} · ${esc(a.pic||'')} · ${fmtRp(a.amount)}</option>`).join('')}</datalist>
              <div class="f-hint">Memilih uang muka akan mengisi otomatis Departemen, Kegiatan, PIC, dan Jumlah Uang Muka.</div></div>
            <div class="f-item"><label>Departemen</label><input name="department_v" value="${esc(v.department||'')}" placeholder="Otomatis" readonly style="background:#F3F5F9"></div>
            <div class="f-item"><label>Kegiatan / Program</label><input name="program_v" value="${esc(v.program||'')}" placeholder="Otomatis" readonly style="background:#F3F5F9"></div>
            <div class="f-item"><label>Kode Kegiatan</label><input name="code_v" value="${esc(v.code||'')}" placeholder="Otomatis" readonly style="background:#F3F5F9"></div>
            <div class="f-item"><label for="f_form">Nomor Form Pertanggungjawaban <span class="req">*</span></label><input id="f_form" name="form" value="${esc(v.form||'')}"></div>
            <div class="f-item"><label for="f_date">Tanggal Pertanggungjawaban <span class="req">*</span></label><input type="date" id="f_date" name="date" value="${esc(v.date)}"></div>
            <div class="f-item"><label for="f_pic">PIC / Penanggung Jawab</label><input id="f_pic" name="requester_name" value="${esc(v.requester_name||v.pic||'')}" placeholder="Nama PIC"></div>
            <div class="f-item"><label for="f_tor">Reference (TOR / KAK)</label><input id="f_tor" name="ref_tor" value="${esc(v.ref_tor||'')}" placeholder="No. referensi"></div>
          </div>
        </div>

        <div class="fsect">
          <div class="fsect-head"><div class="fsect-title" style="margin:0">2 · Rincian Realisasi Pengeluaran</div>
            <button class="btn btn-blue btn-sm" id="stlAddItem">${IC.plus} Tambah Rincian</button></div>
          <div class="table-wrap"><table class="data adv-items"><thead><tr>
            <th style="width:170px">KODE AKUN (COA)</th><th>KETERANGAN</th><th style="width:180px;text-align:right">JUMLAH (RP)</th><th style="width:48px"></th>
          </tr></thead><tbody id="stlItemBody"></tbody>
          <tfoot><tr class="bud-total"><td colspan="2" style="text-align:right;font-weight:800">Total Realisasi</td>
            <td style="text-align:right;font-weight:800" id="stlActualCell">Rp 0</td><td></td></tr></tfoot>
          </table></div>
          <datalist id="stlExpAccList">${expAccs.map(a=>`<option value="${esc(a.code)} - ${esc(a.name)}"></option>`).join('')}</datalist>
        </div>

        <div class="fsect"><div class="fsect-title">3 · Ringkasan Penyelesaian Uang Muka</div>
          <div class="form-grid" style="grid-template-columns:repeat(3,1fr); gap:16px 18px">
            <div class="f-item"><label for="f_advamt">Jumlah Uang Muka (Rp)</label><input id="f_advamt" name="advance_amount" type="text" inputmode="numeric" value="${fmtN(Math.round(+v.advance_amount||0))}" style="text-align:right"></div>
            <div class="f-item"><label>Total Realisasi (Rp)</label><input name="actualview" value="Rp 0" readonly style="background:#F3F5F9;text-align:right"></div>
            <div class="f-item"><label>Sisa / (Kurang) Uang Muka (Rp)</label><input name="sisaview" value="Rp 0" readonly style="background:#F3F5F9;text-align:right;font-weight:700"></div>
            <div class="f-item" style="grid-column:1/-1"><div class="f-hint" id="sisaNote">Sisa positif = disetor kembali; negatif = kekurangan yang dibayarkan tambahan.</div></div>
          </div>
        </div>

        <div class="fsect"><div class="fsect-title">4 · Setoran Pengembalian Sisa <span style="font-weight:500;color:var(--muted)">(opsional)</span></div>
          <div class="form-grid" style="grid-template-columns:repeat(3,1fr); gap:16px 18px">
            <div class="f-item"><label for="f_retamt">Nilai Setoran (Rp)</label><input id="f_retamt" name="return_amount" type="text" inputmode="numeric" value="${fmtN(Math.round(+v.return_amount||0))}" style="text-align:right"></div>
            <div class="f-item"><label for="f_retdate">Tanggal Setor</label><input type="date" id="f_retdate" name="return_date" value="${esc(v.return_date||'')}"></div>
            <div class="f-item"><label for="f_retmethod">Metode</label><select id="f_retmethod" name="return_method">${['Transfer Bank','Tunai'].map(m=>`<option ${((v.return_method||'Transfer Bank')===m)?'selected':''}>${m}</option>`).join('')}</select></div>
            <div class="f-item" style="grid-column:1/-1"><label for="f_return_account">Akun Kas / Bank Penerima Setoran</label>
              <input id="f_return_account" name="return_account" value="${esc(v.return_account?v.return_account+' - '+((coaByCode(v.return_account)||{}).name||''):'')}" list="stlBankList" placeholder="Cari akun kas/bank…" autocomplete="off">
              <datalist id="stlBankList">${bankAccs.map(a=>`<option value="${esc(a.code)} - ${esc(a.name)}"></option>`).join('')}</datalist></div>
          </div>
        </div>

        ${submitMode?`<div class="fsect" style="border-color:#CFE0F5;background:#F5F9FF"><div class="fsect-title">5 · Pengajuan Approval</div>
          <div class="form-grid" style="grid-template-columns:1fr; gap:16px 18px">
            <div class="f-item"><label for="f_approver">User yang akan melakukan Approval <span class="req">*</span></label>
              <select id="f_approver" name="approver_user">
                ${(S.data.app_users||[]).map(u=>`<option value="${u.id}" ${((v.approver_name||'')===(u.full_name||u.username))?'selected':''}>${esc((u.full_name||u.username)+(u.email?' ('+u.email+')':''))}</option>`).join('')}</select>
              <div class="f-hint">Pertanggungjawaban akan dikirim ke user ini untuk disetujui di menu Approval Pengeluaran.</div></div>
          </div>
        </div>`:''}

      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" id="stlCancelBtn">Batal</button>
        <span style="flex:1"></span>
        ${submitMode
          ? `<button class="btn btn-blue" id="stlSubmitBtn">${IC.approve||''} Ajukan Approval</button>`
          : `<button class="btn btn-gold" id="stlSaveBtn">${isNew?'Simpan':'Simpan Perubahan'}</button>`}
      </div>
    </div>`);
  const f = n => box.el.querySelector(`[name="${n}"]`);
  const numVal = el => +String(el.value||'').replace(/[^0-9]/g,'') || 0;
  const recalc = ()=>{
    const total = items.reduce((a,it)=>a+(+it.amount||0),0);
    f('actualview').value = fmtRp(total);
    box.el.querySelector('#stlActualCell').textContent = fmtRp(total);
    const sisa = numVal(f('advance_amount')) - total;
    f('sisaview').value = fmtRp(sisa);
    f('sisaview').style.color = sisa>=0 ? '#0E8A60' : '#C23333';
    box.el.querySelector('#sisaNote').textContent = sisa>=0
      ? `Sisa Rp ${fmtN(sisa)} disetor kembali (isi Setoran Pengembalian di bawah).`
      : `Kekurangan Rp ${fmtN(Math.abs(sisa))} — diproses lewat pengeluaran kas tunai.`;
    if(!f('return_amount').dataset.touched) f('return_amount').value = fmtN(Math.max(0, Math.round(sisa)));
  };
  const drawItems = ()=>{
    box.el.querySelector('#stlItemBody').innerHTML = items.map((it,i)=>`
      <tr>
        <td><input name="it_acc_${i}" value="${esc(it.account?it.account+' - '+((coaByCode(it.account)||{}).name||''):'')}" list="stlExpAccList" placeholder="Cari akun biaya…" style="width:100%"></td>
        <td><input name="it_desc_${i}" value="${esc(it.desc||'')}" placeholder="Keterangan realisasi" style="width:100%"></td>
        <td><input name="it_amt_${i}" type="text" inputmode="numeric" value="${fmtN(Math.round(+it.amount||0))}" style="width:100%; text-align:right"></td>
        <td style="text-align:center"><button class="icon-btn danger it-del" data-i="${i}" title="Hapus">✕</button></td>
      </tr>`).join('');
    items.forEach((it,i)=>{
      box.el.querySelector(`[name="it_acc_${i}"]`).addEventListener('input', e=>{ const m=e.target.value.trim().match(/^(\d{4,6})/); it.account = m?m[1]:e.target.value.trim(); });
      box.el.querySelector(`[name="it_desc_${i}"]`).addEventListener('input', e=>{ it.desc=e.target.value; });
      box.el.querySelector(`[name="it_amt_${i}"]`).addEventListener('input', e=>{ it.amount=+String(e.target.value).replace(/[^0-9]/g,'')||0; recalc(); });
    });
    box.el.querySelectorAll('.it-del').forEach(b=>b.addEventListener('click', ()=>{ items.splice(+b.dataset.i,1); if(!items.length) items.push({account:'',desc:'',amount:0}); drawItems(); recalc(); }));
  };
  drawItems(); recalc();
  f('advance_amount').addEventListener('input', recalc);
  f('return_amount').addEventListener('input', ()=>{ f('return_amount').dataset.touched='1'; });
  box.el.querySelector('#stlAddItem').addEventListener('click', ()=>{ items.push({account:'',desc:'',amount:0}); drawItems(); });
  f('advance_form').addEventListener('change', ()=>{
    const a = advByForm(f('advance_form').value.trim());
    if(a){
      f('advance_amount').value = fmtN(Math.round(+a.amount||0));
      f('department_v').value = a.department||''; f('program_v').value = a.program||''; f('code_v').value = a.code||'';
      if(!f('ref_tor').value) f('ref_tor').value = a.tor || '';
      if(!f('requester_name').value) f('requester_name').value = a.pic || '';
      recalc(); box._adv = a;
    }
  });
  box.el.querySelector('#stlCancelBtn').addEventListener('click', box.close);

  const buildRec = (statusVal)=>{
    const cleanItems = items.filter(it=>it.desc && +it.amount).map(it=>({
      account: (String(it.account||'').match(/^(\d{4,6})/)||[])[1] || (it.account||null), desc:it.desc, amount:+it.amount||0 }));
    const a = advByForm(f('advance_form').value.trim()) || box._adv || {};
    const actual = cleanItems.reduce((s,it)=>s+it.amount,0);
    const ret_acc = (f('return_account').value.trim().match(/^(\d{4,6})/)||[])[1] || null;
    return { cleanItems, rec: { date:f('date').value, form:f('form').value.trim(), advance_form:f('advance_form').value.trim(),
      department: a.department||f('department_v').value||(item&&item.department)||null, code: a.code||f('code_v').value||(item&&item.code)||null,
      program: a.program||f('program_v').value||(item&&item.program)||null, pic: f('requester_name').value.trim()||a.pic||null,
      ref_tor:f('ref_tor').value.trim()||null, advance_amount:numVal(f('advance_amount')), actual_amount:actual,
      settle_sub_date:f('date').value||null, requester_name:f('requester_name').value.trim()||null,
      return_amount:numVal(f('return_amount')), return_date:f('return_date').value||null,
      return_method:f('return_method').value, return_account:ret_acc,
      status:statusVal, items:cleanItems } };
  };
  const validate = (rec, cleanItems)=>{
    if(!rec.advance_form || !rec.form || !rec.date){ Swal.fire('No. Uang Muka, Nomor Form, dan Tanggal wajib diisi.'); return false; }
    if(!cleanItems.length){ Swal.fire('Tambahkan minimal satu rincian realisasi pengeluaran.'); return false; }
    return true;
  };
  const persist = async (rec, cleanItems, okMsg, after)=>{
    if(isNew){
      const r = await apiSettlementAdd(rec);
      rec.id = r.id || (Math.max(0, ...(S.data.advance_settlements||[]).map(x=>x.id||0)) + 1);
      rec.items = cleanItems.map((it,i)=>({id:i+1, ...it, line:i+1}));
      (S.data.advance_settlements ||= []).push(rec);
    } else {
      rec.id = item.id; await apiSettlementSave(rec);
      rec.items = cleanItems.map((it,i)=>({id:i+1, ...it, line:i+1}));
      Object.assign(item, rec);
    }
    toast(okMsg); box.close(); drawSettlements(); if(after) after();
  };

  box.el.querySelector('#stlSaveBtn')?.addEventListener('click', async e=>{
    const {cleanItems, rec} = buildRec(item&&item.status ? item.status : 'Draft');
    if(!validate(rec, cleanItems)) return;
    e.target.disabled = true;
    try{ await persist(rec, cleanItems, isNew?'Pertanggungjawaban tersimpan (Draft)':'Perubahan tersimpan'); }
    catch(err){ e.target.disabled=false; Swal.fire(err.message); }
  });
  box.el.querySelector('#stlSubmitBtn')?.addEventListener('click', async e=>{
    const {cleanItems, rec} = buildRec('Diajukan');
    if(!validate(rec, cleanItems)) return;
    const sel = box.el.querySelector('#f_approver');
    const u = (S.data.app_users||[]).find(x=>x.id===+(sel&&sel.value));
    if(!u){ Swal.fire('Pilih User yang akan melakukan Approval.'); return; }
    rec.approver_name = (u.full_name||u.username);
    e.target.disabled = true;
    try{ await persist(rec, cleanItems, `Pertanggungjawaban diajukan ke ${u.full_name||u.username} — masuk ke menu Approval Pengeluaran`, ()=>{ location.hash='#/approval-pengeluaran'; }); }
    catch(err){ e.target.disabled=false; Swal.fire(err.message); }
  });
}

/* ---------- Export Pertanggungjawaban (list) ---------- */
function exportSettlementsExcel(){
  if(!libsReady('xlsx')) return;
  const rows = settlementRows();
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.map((s,i)=>({
    'No':i+1, 'Tanggal':s.date, 'Nomor Form':s.form, 'No. Uang Muka':s.advance_form,
    'Departemen':s.department||'-', 'Program':s.program||'-', 'Penanggung Jawab':s.pic||'-',
    'Status':s.status, 'Biaya':Math.round(stlActual(s)),
    'Jumlah Uang Muka':Math.round(+s.advance_amount||0), 'Sisa Dikembalikan':Math.round(+s.return_amount||0)
  }))), 'Pertanggungjawaban');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Info':'Filter Departemen','Nilai':S.stl.dept||'Semua'},
    {'Info':'Jumlah Entry','Nilai':rows.length},
    {'Info':'Total Biaya Aktual','Nilai':Math.round(rows.reduce((a,s)=>a+stlActual(s),0))},
    {'Info':'Total Uang Muka','Nilai':Math.round(rows.reduce((a,s)=>a+(+s.advance_amount||0),0))},
    {'Info':'Total Dikembalikan','Nilai':Math.round(rows.reduce((a,s)=>a+(+s.return_amount||0),0))},
    {'Info':'Tanggal Export','Nilai':TODAY.toLocaleDateString('id-ID')}
  ]), 'Info Export');
  XLSX.writeFile(wb, `ecclivion-pertanggungjawaban-um-${today8()}.xlsx`);
  toast(`Excel pertanggungjawaban (${rows.length} entri) berhasil diunduh`);
}

function exportSettlementsPdf(){
  if(!libsReady('pdf')) return;
  const rows = settlementRows();
  const tot = rows.reduce((a,s)=>a+stlActual(s),0);
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Pertanggungjawaban Uang Muka',
    `${rows.length} entri · Total biaya ${fmtRp(tot)} · ${TODAY.toLocaleDateString('id-ID')}`);
  if(S.stl.dept){ doc.setFont('helvetica','italic'); doc.setFontSize(8.5); doc.setTextColor(122,82,0);
    doc.text(`Departemen: ${S.stl.dept}`, 28, y); y += 14; }
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['Tanggal','Nomor Form','No. Uang Muka','Departemen','Program','Penanggung Jawab','Status','Biaya']],
    body: rows.map(s=>[fmtD(s.date), s.form, s.advance_form, s.department||'—', s.program||'—',
      s.pic||'—', s.status, fmtRp(stlActual(s))]),
    columnStyles:{0:{cellWidth:58}, 1:{cellWidth:90, fontStyle:'bold'}, 2:{cellWidth:90}, 7:{halign:'right', cellWidth:80}},
    foot: [['','','','','','','TOTAL', fmtRp(tot)]],
    footStyles:{fillColor:[222,232,244], textColor:NAVY, fontStyle:'bold', fontSize:8, halign:'right'},
    didParseCell: d => {
      if(d.section==='body' && d.column.index===6){
        const s = rows[d.row.index].status;
        d.cell.styles.textColor = s==='Posted' ? [21,140,90] : s==='Ditolak' ? [200,52,52] : s==='Diajukan' ? [14,116,144] : [104,117,138];
        d.cell.styles.fontStyle = 'bold';
      }
    }
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-pertanggungjawaban-um-${today8()}.pdf`);
  toast(`PDF pertanggungjawaban (${rows.length} entri) berhasil diunduh`);
}

/* ---------- Export Detail Pertanggungjawaban ---------- */
function exportSettlementDetailPdf(s){
  const cap = captureModal(openSettlementDetail, s);
  exportModalPdf(cap, 'pertanggungjawaban');
}
