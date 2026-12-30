/* Ecclivion — 15-master-data.js
   Master data: status, wilayah, kategori, CoA
   Bagian dari app.js yang dipecah per modul. Urutan pemuatan
   ditentukan di index.html dan tidak boleh diubah. */
"use strict";
/* ============================================================
   PENGATURAN — STATUS PENDETA (master data)
   Tersambung ke Database Pendeta: klik nama status → buka daftar
   pendeta yang berstatus itu.
   ============================================================ */
const pastorStatusList = () => S.data.pastor_statuses || (S.data.pastor_statuses = []);
const psDT = v => { if(!v) return '—'; const d=new Date(v); if(isNaN(d)) return String(v).slice(0,16).replace('T',' ');
  const p=n=>String(n).padStart(2,'0');
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
const psCount = name => (S.data.pastors||[]).filter(p=>(p.status||'Aktif')===name).length;

function renderPastorStatus(){
  S.ps = S.ps || {q:'', per:10, page:1, sort:'name', dir:1};
  const st = S.ps;
  $('#content').innerHTML = `
    <div class="card table-card">
      <div style="display:flex; align-items:center; padding:18px 18px 4px">
        <h3 style="margin:0; font-size:15px; color:var(--navy)">Daftar Status Pendeta</h3>
        <span style="flex:1"></span>
        <button class="btn btn-sm" id="psXls" style="background:#22A565; color:#fff">${IC.download} Export Excel</button>
        <button class="btn btn-sm" id="psPdf" style="background:#22A565; color:#fff; margin-left:8px">${IC.download} Export PDF</button>
        <button class="btn btn-sm btn-blue" id="psAdd" style="margin-left:8px" ${hasPerm('manage_position')?'':'disabled'}>${IC.plus} Tambah Status</button>
      </div>
      <div class="table-bar">
        <span class="muted" style="font-size:12.5px">Tampilkan
          <select class="mini" id="psPer">${[10,25,50].map(n=>`<option ${st.per===n?'selected':''}>${n}</option>`).join('')}</select> entri</span>
        <span class="bar-spacer"></span>
        <span class="muted" style="font-size:12.5px; margin-right:8px">Cari:</span>
        <input id="psQ" class="search" placeholder="kata kunci pencarian" value="${esc(st.q)}">
        ${fResetBtn('psReset', String(st.q||'').trim() ? 1 : 0)}
      </div>
      <div class="table-wrap"><table class="data">
        <thead><tr>
          ${[['name','Nama'],['created_at','Dibuat'],['updated_at','Diperbarui']]
            .map(([k,l])=>`<th class="ps-sort" data-k="${k}" style="cursor:pointer">${l} <span class="muted">⇅</span></th>`).join('')}
          <th style="width:110px">Aksi</th>
        </tr></thead>
        <tbody id="psBody"></tbody>
      </table></div>
      <div class="table-foot"><span id="psInfo"></span><span id="psPag" class="pager"></span></div>
    </div>`;
  $('#psAdd').addEventListener('click', (e)=>{ if(e.currentTarget.disabled || !hasPerm('manage_position')) return; openPastorStatusForm(null); });
  $('#psPer').addEventListener('change', e=>{ st.per=+e.target.value; st.page=1; drawPastorStatus(); });
  $('#psReset')?.addEventListener('click', ()=>{
    st.q=''; st.page=1;
    const el=document.querySelector('#psQ'); if(el) el.value='';
    drawPastorStatus(); });
  $('#psQ').addEventListener('input', e=>{ st.q=e.target.value; st.page=1; drawPastorStatus(); });
  $('#psXls').addEventListener('click', exportPastorStatusExcel);
  $('#psPdf').addEventListener('click', exportPastorStatusPdf);
  $$('.ps-sort').forEach(h=>h.addEventListener('click', ()=>{
    const k=h.dataset.k; if(st.sort===k) st.dir*=-1; else { st.sort=k; st.dir=1; } drawPastorStatus();
  }));
  drawPastorStatus();
}
function psRows(){
  const st = S.ps, q = st.q.trim().toLowerCase();
  return pastorStatusList()
    .filter(s=>!q || s.name.toLowerCase().includes(q))
    .sort((a,b)=>{ const k=st.sort; return String(a[k]||'').localeCompare(String(b[k]||'')) * st.dir; });
}
function drawPastorStatus(){
  const st = S.ps, rows = psRows();
  const start = (st.page-1)*st.per, page = rows.slice(start, start+st.per);
  $('#psBody').innerHTML = page.length ? page.map(s=>{
    const n = psCount(s.name);
    return `<tr>
      <td>
        <a href="#" class="ps-link" data-status="${esc(s.name)}" title="Lihat ${n} pendeta berstatus ${esc(s.name)} di Database Pendeta"
          style="font-weight:600; color:var(--blue-600); text-decoration:none">${esc(s.name)}</a>
        ${n?`<span class="chip flat" style="margin-left:8px; font-size:10px">${n} pendeta</span>`:'<span class="muted" style="margin-left:8px; font-size:11px">belum dipakai</span>'}
        ${s.is_system?'<span class="chip" style="margin-left:6px; background:#EDE9FE; color:#6D28D9; font-size:9.5px">BAWAAN</span>':''}
      </td>
      <td class="muted" style="white-space:nowrap">${psDT(s.created_at)}</td>
      <td class="muted" style="white-space:nowrap">${psDT(s.updated_at)}</td>
      <td class="row-act" style="white-space:nowrap">
        <button class="icon-btn danger ps-del" data-id="${s.id}" title="${s.is_system?'Status bawaan tidak dapat dihapus':'Hapus'}" ${s.is_system?'disabled style="opacity:.35; cursor:not-allowed"':(!hasPerm('manage_position')?'disabled':'')}>${IC.trash}</button>
        <button class="icon-btn ps-edit" data-id="${s.id}" title="Ubah" ${hasPerm('manage_position')?'':'disabled'}>${IC.edit}</button>
      </td>
    </tr>`;}).join('') : `<tr><td colspan="4" style="text-align:center; padding:30px; color:var(--muted)">Belum ada status.</td></tr>`;
  $('#psInfo').textContent = rows.length
    ? `Menampilkan ${start+1} sampai ${Math.min(start+st.per, rows.length)} dari ${rows.length} entri` : 'Tidak ada entri';
  const pages = Math.max(1, Math.ceil(rows.length/st.per));
  $('#psPag').innerHTML = `
    <button class="pg" ${st.page<=1?'disabled':''} data-p="${st.page-1}">Sebelumnya</button>
    ${Array.from({length:pages},(_,i)=>`<button class="pg ${st.page===i+1?'on':''}" data-p="${i+1}">${i+1}</button>`).join('')}
    <button class="pg" ${st.page>=pages?'disabled':''} data-p="${st.page+1}">Selanjutnya</button>`;
  $$('#psPag .pg').forEach(b=>b.addEventListener('click', ()=>{ if(!b.disabled){ st.page=+b.dataset.p; drawPastorStatus(); } }));
  // TAUTAN ke Database Pendeta dengan filter status terpasang
  $$('.ps-link').forEach(a=>a.addEventListener('click', e=>{
    e.preventDefault();
    S.pendeta = S.pendeta || {q:'', status:''};
    S.pendeta.status = a.dataset.status;
    location.hash = '#/pendeta';
  }));
  $$('.ps-edit').forEach(b=>b.addEventListener('click', ()=>openPastorStatusForm(pastorStatusList().find(s=>s.id===+b.dataset.id))));
  $$('.ps-del').forEach(b=>b.addEventListener('click', async ()=>{
    if(b.disabled) return;
    const s = pastorStatusList().find(x=>x.id===+b.dataset.id);
    const n = psCount(s.name);
    if(n){ Swal.fire(`Status "${s.name}" masih dipakai ${n} pendeta dan tidak dapat dihapus.\nUbah status pendeta terkait terlebih dahulu.`); return; }
    if(!confirm(`Hapus status "${s.name}"?`)) return;
    try{ await apiCall(`/api/pastor-statuses/${s.id}`,'DELETE'); }catch(e){}
    S.data.pastor_statuses = pastorStatusList().filter(x=>x.id!==s.id);
    logAudit({table:'pastor_statuses', module:'Status Pendeta', activity:'DELETE', record_id:s.id, label:s.name});
    toast('Status dihapus'); drawPastorStatus();
  }));
}
function openPastorStatusForm(item){
  if (!hasPerm('manage_position')) {
    Swal.fire('Anda tidak memiliki izin untuk mengelola status pendeta.');
    return;
  }
  const isNew = !item;
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="${isNew?'Tambah':'Ubah'} status pendeta">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">STS</div>
        <div><h2>${isNew?'Tambah Status':'Ubah Status'}</h2>
          <div class="mh-sub">Status pendeta — menjadi pilihan pada Database Pendeta</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="f-item">
          <label class="set-lbl">Nama Status <span class="req">*</span></label>
          <input id="psName" value="${esc(item?item.name:'')}" placeholder="mis. Cuti Pelayanan" maxlength="60" ${item&&item.is_system?'':''}>
          ${item&&item.is_system?'<span class="muted" style="font-size:11px">Ini status bawaan. Nama boleh disesuaikan, tetapi status tidak dapat dihapus.</span>':''}
        </div>
      </div>
      <div class="modal-foot">
        <span style="flex:1"></span>
        <button class="btn btn-ghost" id="psCancel">Batal</button>
        <button class="btn btn-blue" id="psSave">${isNew?'Tambah':'Simpan'}</button>
      </div>
    </div>`);
  box.el.querySelector('#psCancel').addEventListener('click', box.close);
  box.el.querySelector('#psSave').addEventListener('click', async ()=>{
    const name = box.el.querySelector('#psName').value.trim();
    if(!name){ Swal.fire('Nama status wajib diisi.'); return; }
    const dup = pastorStatusList().some(s=>s.name.toLowerCase()===name.toLowerCase() && (!item || s.id!==item.id));
    if(dup){ Swal.fire('Status dengan nama itu sudah ada.'); return; }
    const now = new Date().toISOString();
    if(isNew){
      const rec = {id: Math.max(0,...pastorStatusList().map(s=>s.id||0))+1, name, is_system:false, created_at:now, updated_at:now};
      pastorStatusList().push(rec);
      try{ await apiCall('/api/pastor-statuses','POST',{name}); }catch(e){}
      logAudit({table:'pastor_statuses', module:'Status Pendeta', activity:'CREATE', record_id:rec.id, label:name});
    } else {
      const before = item.name;
      item.name = name; item.updated_at = now;
      try{ await apiCall(`/api/pastor-statuses/${item.id}`,'PUT',{name}); }catch(e){}
      logAudit({table:'pastor_statuses', module:'Status Pendeta', activity:'UPDATE', record_id:item.id, label:name,
        changes: before!==name ? [{field:'name', before, after:name}] : []});
    }
    box.close(); toast(isNew?'Status ditambahkan':'Status diperbarui'); drawPastorStatus();
  });
}
function exportPastorStatusExcel(){
  if(!libsReady('xlsx')) return;
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(psRows().map((s,i)=>({
    'No':i+1, 'Nama Status':s.name, 'Jumlah Pendeta':psCount(s.name),
    'Bawaan':s.is_system?'Ya':'Tidak', 'Dibuat':psDT(s.created_at), 'Diperbarui':psDT(s.updated_at),
  }))), 'Status Pendeta');
  XLSX.writeFile(wb, `ecclivion-status-pendeta-${today8()}.xlsx`);
  logAudit({table:'pastor_statuses', module:'Status Pendeta', activity:'EXPORT', label:'Export Excel'});
  toast('Excel status pendeta diunduh');
}
function exportPastorStatusPdf(){
  if(!libsReady('pdf')) return;
  const doc = new window.jspdf.jsPDF({unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Daftar Status Pendeta', `${SET().org_name||''} · ${TODAY.toLocaleDateString('id-ID')}`);
  doc.autoTable(Object.assign({}, AT, {startY:y,
    head:[['Nama Status','Jumlah Pendeta','Bawaan','Dibuat','Diperbarui']],
    body:psRows().map(s=>[s.name, psCount(s.name), s.is_system?'Ya':'Tidak', psDT(s.created_at), psDT(s.updated_at)]),
    columnStyles:{1:{halign:'center'}, 2:{halign:'center'}}}));
  pdfFooter(doc);
  doc.save(`ecclivion-status-pendeta-${today8()}.pdf`);
  logAudit({table:'pastor_statuses', module:'Status Pendeta', activity:'EXPORT', label:'Export PDF'});
  toast('PDF status pendeta diunduh');
}

/* ============================================================
   SETTINGS / MASTER DATA — WILAYAH
   Master data wilayah; menjadi sumber kolom Wilayah pada Database Anggota.
   Klik nama wilayah → buka Database Anggota terfilter wilayah itu.
   ============================================================ */
const regionList = () => S.data.regions || (S.data.regions = []);
const wlDT = v => { if(!v) return '—'; const d=new Date(v); if(isNaN(d)) return String(v).slice(0,16).replace('T',' ');
  const p=n=>String(n).padStart(2,'0');
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
const wlCount = name => (S.members||S.data.members||[]).filter(m=>(m.region||'')===name).length;

function renderRegions(){
  S.wl = S.wl || {q:'', per:10, page:1, sort:'code', dir:1};
  const st = S.wl;
  $('#content').innerHTML = `
    <div class="card table-card">
      <div style="display:flex; align-items:center; padding:18px 18px 4px">
        <h3 style="margin:0; font-size:15px; color:var(--navy)">Daftar Wilayah</h3>
        <span style="flex:1"></span>
        <button class="btn btn-sm" id="wlXls" style="background:#22A565; color:#fff">${IC.download} Export Excel</button>
        <button class="btn btn-sm" id="wlPdf" style="background:#22A565; color:#fff; margin-left:8px">${IC.download} Export PDF</button>
        <button class="btn btn-sm btn-blue" id="wlAdd" style="margin-left:8px" ${hasPerm('manage_master_data')?'':'disabled'}>${IC.plus} Tambah Wilayah</button>
      </div>
      <div class="table-bar">
        <span class="muted" style="font-size:12.5px">Tampilkan
          <select class="mini" id="wlPer">${[10,25,50].map(n=>`<option ${st.per===n?'selected':''}>${n}</option>`).join('')}</select> entri</span>
        <span class="bar-spacer"></span>
        <span class="muted" style="font-size:12.5px; margin-right:8px">Cari:</span>
        <input id="wlQ" class="search" placeholder="kata kunci pencarian" value="${esc(st.q)}">
        ${fResetBtn('wlReset', String(st.q||'').trim() ? 1 : 0)}
      </div>
      <div class="table-wrap"><table class="data">
        <thead><tr>
          ${[['code','Kode Wilayah'],['name','Nama Wilayah'],['notes','Keterangan'],['created_at','Dibuat'],['updated_at','Diperbarui']]
            .map(([k,l])=>`<th class="wl-sort" data-k="${k}" style="cursor:pointer; white-space:nowrap">${l} <span class="muted">⇅</span></th>`).join('')}
          <th style="width:110px">Aksi</th>
        </tr></thead>
        <tbody id="wlBody"></tbody>
      </table></div>
      <div class="table-foot"><span id="wlInfo"></span><span id="wlPag" class="pager"></span></div>
    </div>`;
  $('#wlAdd').addEventListener('click', (e)=>{ if(e.currentTarget.disabled || !hasPerm('manage_master_data')) return; openRegionForm(null); });
  $('#wlPer').addEventListener('change', e=>{ st.per=+e.target.value; st.page=1; drawRegions(); });
  $('#wlReset')?.addEventListener('click', ()=>{
    st.q=''; st.page=1;
    const el=document.querySelector('#wlQ'); if(el) el.value='';
    drawRegions(); });
  $('#wlQ').addEventListener('input', e=>{ st.q=e.target.value; st.page=1; drawRegions(); });
  $('#wlXls').addEventListener('click', exportRegionsExcel);
  $('#wlPdf').addEventListener('click', exportRegionsPdf);
  $$('.wl-sort').forEach(h=>h.addEventListener('click', ()=>{
    const k=h.dataset.k; if(st.sort===k) st.dir*=-1; else { st.sort=k; st.dir=1; } drawRegions();
  }));
  drawRegions();
}
function wlRows(){
  const st = S.wl, q = st.q.trim().toLowerCase();
  return regionList()
    .filter(r=>!q || `${r.code} ${r.name} ${r.notes||''}`.toLowerCase().includes(q))
    .sort((a,b)=>{ const k=st.sort; return String(a[k]||'').localeCompare(String(b[k]||''),'id',{numeric:true}) * st.dir; });
}
function drawRegions(){
  const st = S.wl, rows = wlRows();
  const start = (st.page-1)*st.per, page = rows.slice(start, start+st.per);
  $('#wlBody').innerHTML = page.length ? page.map(r=>{
    const n = wlCount(r.name);
    return `<tr>
      <td style="font-weight:600">${esc(r.code)}</td>
      <td>
        <a href="#" class="wl-link" data-region="${esc(r.name)}" title="Lihat ${n} anggota di Wilayah ${esc(r.name)}"
          style="color:var(--blue-600); text-decoration:none; font-weight:600">${esc(r.name)}</a>
        ${n?`<span class="chip flat" style="margin-left:8px; font-size:10px">${n} anggota</span>`:'<span class="muted" style="margin-left:8px; font-size:11px">belum dipakai</span>'}
      </td>
      <td class="${r.notes?'':'muted'}">${esc(r.notes||'-')}</td>
      <td class="muted" style="white-space:nowrap">${wlDT(r.created_at)}</td>
      <td class="muted" style="white-space:nowrap">${wlDT(r.updated_at)}</td>
      <td class="row-act" style="white-space:nowrap">
        <button class="icon-btn danger wl-del" data-id="${r.id}" title="Hapus" ${hasPerm('manage_master_data')?'':'disabled'}>${IC.trash}</button>
        <button class="icon-btn wl-edit" data-id="${r.id}" title="Ubah" ${hasPerm('manage_master_data')?'':'disabled'}>${IC.edit}</button>
      </td>
    </tr>`;}).join('') : `<tr><td colspan="6" style="text-align:center; padding:30px; color:var(--muted)">Belum ada wilayah.</td></tr>`;
  $('#wlInfo').textContent = rows.length
    ? `Menampilkan ${start+1} sampai ${Math.min(start+st.per, rows.length)} dari ${rows.length} entri` : 'Tidak ada entri';
  const pages = Math.max(1, Math.ceil(rows.length/st.per));
  $('#wlPag').innerHTML = `
    <button class="pg" ${st.page<=1?'disabled':''} data-p="${st.page-1}">Sebelumnya</button>
    ${Array.from({length:pages},(_,i)=>`<button class="pg ${st.page===i+1?'on':''}" data-p="${i+1}">${i+1}</button>`).join('')}
    <button class="pg" ${st.page>=pages?'disabled':''} data-p="${st.page+1}">Selanjutnya</button>`;
  $$('#wlPag .pg').forEach(b=>b.addEventListener('click', ()=>{ if(!b.disabled){ st.page=+b.dataset.p; drawRegions(); } }));
  $$('.wl-link').forEach(a=>a.addEventListener('click', e=>{
    e.preventDefault();
    S.tbl = S.tbl || {}; S.tbl.region = a.dataset.region; S.tbl.page = 1;
    location.hash = '#/anggota';
  }));
  $$('.wl-edit').forEach(b=>b.addEventListener('click', ()=>openRegionForm(regionList().find(r=>r.id===+b.dataset.id))));
  $$('.wl-del').forEach(b=>b.addEventListener('click', async ()=>{
    const r = regionList().find(x=>x.id===+b.dataset.id), n = wlCount(r.name);
    if(n){ Swal.fire(`Wilayah "${r.name}" masih dipakai ${n} anggota dan tidak dapat dihapus.\nUbah wilayah anggota terkait terlebih dahulu.`); return; }
    if(!confirm(`Hapus wilayah "${r.name}"?`)) return;
    try{ await apiCall(`/api/regions/${r.id}`,'DELETE'); }catch(e){}
    S.data.regions = regionList().filter(x=>x.id!==r.id);
    logAudit({table:'regions', module:'Wilayah', activity:'DELETE', record_id:r.id, label:r.name});
    toast('Wilayah dihapus'); drawRegions();
  }));
}
function openRegionForm(item){
  if (!hasPerm('manage_master_data')) {
    Swal.fire('Anda tidak memiliki izin untuk mengelola wilayah.');
    return;
  }
  const isNew = !item;
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="${isNew?'Tambah':'Ubah'} wilayah">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">WIL</div>
        <div><h2>${isNew?'Tambah Wilayah':'Ubah Wilayah'}</h2>
          <div class="mh-sub">Master wilayah — menjadi pilihan pada Database Anggota</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="f-item">
          <label class="set-lbl">Kode Wilayah <span class="req">*</span></label>
          <input id="wlCode" value="${esc(item?item.code:'')}" placeholder="mis. Wilayah 5" maxlength="40">
        </div>
        <div class="f-item">
          <label class="set-lbl">Nama Wilayah <span class="req">*</span></label>
          <input id="wlName" value="${esc(item?item.name:'')}" placeholder="mis. Wilayah 5" maxlength="120">
        </div>
        <div class="f-item">
          <label class="set-lbl">Keterangan</label>
          <input id="wlNotes" value="${esc(item?(item.notes||''):'')}" placeholder="opsional" maxlength="200">
        </div>
        ${item ? `<div class="muted" style="font-size:11px">Mengubah nama wilayah akan otomatis memperbarui wilayah pada anggota yang memakainya.</div>` : ''}
      </div>
      <div class="modal-foot">
        <span style="flex:1"></span>
        <button class="btn btn-ghost" id="wlCancel">Batal</button>
        <button class="btn btn-blue" id="wlSave">${isNew?'Tambah':'Simpan'}</button>
      </div>
    </div>`);
  box.el.querySelector('#wlCancel').addEventListener('click', box.close);
  box.el.querySelector('#wlSave').addEventListener('click', async ()=>{
    const code = box.el.querySelector('#wlCode').value.trim();
    const name = box.el.querySelector('#wlName').value.trim();
    const notes = box.el.querySelector('#wlNotes').value.trim() || null;
    if(!code || !name){ Swal.fire('Kode dan Nama Wilayah wajib diisi.'); return; }
    const dup = regionList().some(r=>r.code.toLowerCase()===code.toLowerCase() && (!item || r.id!==item.id));
    if(dup){ Swal.fire('Kode wilayah sudah dipakai.'); return; }
    const now = new Date().toISOString();
    if(isNew){
      const rec = {id: Math.max(0,...regionList().map(r=>r.id||0))+1, code, name, notes, created_at:now, updated_at:now};
      regionList().push(rec);
      try{ await apiCall('/api/regions','POST',{code,name,notes}); }catch(e){}
      logAudit({table:'regions', module:'Wilayah', activity:'CREATE', record_id:rec.id, label:`${code} — ${name}`});
    } else {
      const before = {code:item.code, name:item.name, notes:item.notes};
      const oldName = item.name;
      item.code=code; item.name=name; item.notes=notes; item.updated_at=now;
      // Jaga konsistensi: perbarui wilayah anggota bila namanya berubah
      if(oldName!==name) (S.members||S.data.members||[]).forEach(m=>{ if(m.region===oldName) m.region=name; });
      try{ await apiCall(`/api/regions/${item.id}`,'PUT',{code,name,notes}); }catch(e){}
      logAudit({table:'regions', module:'Wilayah', activity:'UPDATE', record_id:item.id, label:`${code} — ${name}`,
        changes: auditDiff(before, {code,name,notes}, ['code','name','notes'])});
    }
    box.close(); toast(isNew?'Wilayah ditambahkan':'Wilayah diperbarui'); drawRegions();
  });
}
function exportRegionsExcel(){
  if(!libsReady('xlsx')) return;
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(wlRows().map((r,i)=>({
    'No':i+1, 'Kode Wilayah':r.code, 'Nama Wilayah':r.name, 'Keterangan':r.notes||'-',
    'Jumlah Anggota':wlCount(r.name), 'Dibuat':wlDT(r.created_at), 'Diperbarui':wlDT(r.updated_at),
  }))), 'Wilayah');
  XLSX.writeFile(wb, `ecclivion-wilayah-${today8()}.xlsx`);
  logAudit({table:'regions', module:'Wilayah', activity:'EXPORT', label:'Export Excel'});
  toast('Excel wilayah diunduh');
}
function exportRegionsPdf(){
  if(!libsReady('pdf')) return;
  const doc = new window.jspdf.jsPDF({unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Daftar Wilayah', `${SET().org_name||''} · ${TODAY.toLocaleDateString('id-ID')}`);
  doc.autoTable(Object.assign({}, AT, {startY:y,
    head:[['Kode Wilayah','Nama Wilayah','Keterangan','Jumlah Anggota','Dibuat','Diperbarui']],
    body:wlRows().map(r=>[r.code, r.name, r.notes||'-', wlCount(r.name), wlDT(r.created_at), wlDT(r.updated_at)]),
    columnStyles:{3:{halign:'center'}}}));
  pdfFooter(doc);
  doc.save(`ecclivion-wilayah-${today8()}.pdf`);
  logAudit({table:'regions', module:'Wilayah', activity:'EXPORT', label:'Export PDF'});
  toast('PDF wilayah diunduh');
}

/* ============================================================
   PENGATURAN — KATEGORI ASET TETAP (master data)
   Tersambung ke aset: menjadi pilihan kategori pada form Aset Tetap
   dan pada Daftar Aset Tetap (Sentral Laporan).
   ============================================================ */
const assetCatList = () => S.data.asset_categories || (S.data.asset_categories = []);
const acDT = v => { if(!v) return '—'; const d=new Date(v); if(isNaN(d)) return String(v).slice(0,16).replace('T',' ');
  const p=n=>String(n).padStart(2,'0');
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
const acCount = name => (S.data.assets||[]).filter(a=>a.category===name).length;

function renderAssetCategories(){
  S.ac = S.ac || {q:'', per:10, page:1, sort:'name', dir:1};
  const st = S.ac;
  $('#content').innerHTML = `
    <div class="card table-card">
      <div style="display:flex; align-items:center; padding:18px 18px 4px">
        <h3 style="margin:0; font-size:15px; color:var(--navy)">Daftar Kategori Aset</h3>
        <span style="flex:1"></span>
        <button class="btn btn-sm" id="acXls" style="background:#22A565; color:#fff">${IC.download} Export Excel</button>
        <button class="btn btn-sm" id="acPdf" style="background:#22A565; color:#fff; margin-left:8px">${IC.download} Export PDF</button>
        <button class="btn btn-sm btn-blue" id="acAdd" style="margin-left:8px" ${hasPerm('manage_asset')?'':'disabled'}>${IC.plus} Tambah Kategori</button>
      </div>
      <div class="table-bar">
        <span class="muted" style="font-size:12.5px">Tampilkan
          <select class="mini" id="acPer">${[10,25,50].map(n=>`<option ${st.per===n?'selected':''}>${n}</option>`).join('')}</select> entri</span>
        <span class="bar-spacer"></span>
        <span class="muted" style="font-size:12.5px; margin-right:8px">Cari:</span>
        <input id="acQ" class="search" placeholder="kata kunci pencarian" value="${esc(st.q)}">
        ${fResetBtn('acReset', String(st.q||'').trim() ? 1 : 0)}
      </div>
      <div class="table-wrap"><table class="data">
        <thead><tr>
          ${[['name','Nama'],['description','Deskripsi'],['active','Status'],['created_at','Dibuat'],['updated_at','Diperbarui']]
            .map(([k,l])=>`<th class="ac-sort" data-k="${k}" style="cursor:pointer">${l} <span class="muted">⇅</span></th>`).join('')}
          <th style="width:110px">Aksi</th>
        </tr></thead>
        <tbody id="acBody"></tbody>
      </table></div>
      <div class="table-foot"><span id="acInfo"></span><span id="acPag" class="pager"></span></div>
    </div>`;
  $('#acAdd').addEventListener('click', (e)=>{ if(e.currentTarget.disabled || !hasPerm('manage_asset')) return; openAssetCategoryForm(null); });
  $('#acPer').addEventListener('change', e=>{ st.per=+e.target.value; st.page=1; drawAssetCategories(); });
  $('#acReset')?.addEventListener('click', ()=>{
    st.q=''; st.page=1;
    const el=document.querySelector('#acQ'); if(el) el.value='';
    drawAssetCategories(); });
  $('#acQ').addEventListener('input', e=>{ st.q=e.target.value; st.page=1; drawAssetCategories(); });
  $('#acXls').addEventListener('click', exportAssetCategoriesExcel);
  $('#acPdf').addEventListener('click', exportAssetCategoriesPdf);
  $$('.ac-sort').forEach(h=>h.addEventListener('click', ()=>{
    const k=h.dataset.k; if(st.sort===k) st.dir*=-1; else { st.sort=k; st.dir=1; } drawAssetCategories();
  }));
  drawAssetCategories();
}
function acRows(){
  const st = S.ac, q = st.q.trim().toLowerCase();
  return assetCatList()
    .filter(c=>!q || c.name.toLowerCase().includes(q) || (c.description||'').toLowerCase().includes(q))
    .sort((a,b)=>{ const k=st.sort;
      if(k==='active') return ((a.active?1:0)-(b.active?1:0))*st.dir;
      return String(a[k]||'').localeCompare(String(b[k]||'')) * st.dir; });
}
function drawAssetCategories(){
  const st = S.ac, rows = acRows();
  const start = (st.page-1)*st.per, page = rows.slice(start, start+st.per);
  $('#acBody').innerHTML = page.length ? page.map(c=>{
    const n = acCount(c.name);
    const active = c.active !== false;
    return `<tr>
      <td>
        <a href="#" class="ac-link" data-cat="${esc(c.name)}" title="Lihat ${n} aset berkategori ${esc(c.name)} di Daftar Aset Tetap"
          style="font-weight:600; color:var(--blue-600); text-decoration:none">${esc(c.name)}</a>
        ${n?`<span class="chip flat" style="margin-left:8px; font-size:10px">${n} aset</span>`:'<span class="muted" style="margin-left:8px; font-size:11px">belum dipakai</span>'}
        ${c.is_system?'<span class="chip" style="margin-left:6px; background:#EDE9FE; color:#6D28D9; font-size:9.5px">BAWAAN</span>':''}
      </td>
      <td style="max-width:340px">${c.description?esc(c.description):'<span class="muted">—</span>'}</td>
      <td><span class="chip" style="${active?'background:#DCFCE7; color:#16A34A':'background:#F1F5F9; color:#94A3B8'}; font-weight:700; font-size:10.5px">${active?'Aktif':'Nonaktif'}</span></td>
      <td class="muted" style="white-space:nowrap">${acDT(c.created_at)}</td>
      <td class="muted" style="white-space:nowrap">${acDT(c.updated_at)}</td>
      <td class="row-act" style="white-space:nowrap">
        <button class="icon-btn danger ac-del" data-id="${c.id}" title="${c.is_system?'Kategori bawaan tidak dapat dihapus':'Hapus'}" ${c.is_system?'disabled style="opacity:.35; cursor:not-allowed"':(!hasPerm('manage_asset')?'disabled':'')}>${IC.trash}</button>
        <button class="icon-btn ac-edit" data-id="${c.id}" title="Ubah" ${hasPerm('manage_asset')?'':'disabled'}>${IC.edit}</button>
      </td>
    </tr>`;}).join('') : `<tr><td colspan="6" style="text-align:center; padding:30px; color:var(--muted)">Belum ada kategori.</td></tr>`;
  $('#acInfo').textContent = rows.length
    ? `Menampilkan ${start+1} sampai ${Math.min(start+st.per, rows.length)} dari ${rows.length} entri` : 'Tidak ada entri';
  const pages = Math.max(1, Math.ceil(rows.length/st.per));
  $('#acPag').innerHTML = `
    <button class="pg" ${st.page<=1?'disabled':''} data-p="${st.page-1}">Sebelumnya</button>
    ${Array.from({length:pages},(_,i)=>`<button class="pg ${st.page===i+1?'on':''}" data-p="${i+1}">${i+1}</button>`).join('')}
    <button class="pg" ${st.page>=pages?'disabled':''} data-p="${st.page+1}">Selanjutnya</button>`;
  $$('#acPag .pg').forEach(b=>b.addEventListener('click', ()=>{ if(!b.disabled){ st.page=+b.dataset.p; drawAssetCategories(); } }));
  // TAUTAN ke Daftar Aset Tetap (Sentral Laporan) — belum ada filter kategori di sana,
  // jadi kita pakai pencarian bawaan: set S.sr.kind & buka; pengguna lihat aset kategori itu.
  $$('.ac-link').forEach(a=>a.addEventListener('click', e=>{
    e.preventDefault();
    S.sr = S.sr || {};
    S.sr.kind = 'lap-aset'; S.sr.asetCat = a.dataset.cat;
    location.hash = '#/lap-aset';
  }));
  $$('.ac-edit').forEach(b=>b.addEventListener('click', ()=>openAssetCategoryForm(assetCatList().find(c=>c.id===+b.dataset.id))));
  $$('.ac-del').forEach(b=>b.addEventListener('click', async ()=>{
    if(b.disabled) return;
    const c = assetCatList().find(x=>x.id===+b.dataset.id);
    const n = acCount(c.name);
    if(n){ Swal.fire(`Kategori "${c.name}" masih dipakai ${n} aset dan tidak dapat dihapus.\nUbah kategori aset terkait terlebih dahulu.`); return; }
    if(!confirm(`Hapus kategori "${c.name}"?`)) return;
    try{ await apiCall(`/api/asset-categories/${c.id}`,'DELETE'); }catch(e){}
    S.data.asset_categories = assetCatList().filter(x=>x.id!==c.id);
    logAudit({table:'asset_categories', module:'Kategori Aset', activity:'DELETE', record_id:c.id, label:c.name});
    toast('Kategori dihapus'); drawAssetCategories();
  }));
}
function openAssetCategoryForm(item){
  if (!hasPerm('manage_asset')) {
    Swal.fire('Anda tidak memiliki izin untuk mengelola kategori aset.');
    return;
  }
  const isNew = !item;
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="${isNew?'Tambah':'Ubah'} kategori aset">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">KAT</div>
        <div><h2>${isNew?'Tambah Kategori':'Ubah Kategori'}</h2>
          <div class="mh-sub">Kategori aset tetap — menjadi pilihan pada form Aset Tetap</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="f-item">
          <label class="set-lbl">Nama Kategori <span class="req">*</span></label>
          <input id="acName" value="${esc(item?item.name:'')}" placeholder="mis. Peralatan Elektronik" maxlength="80">
          ${item&&item.is_system?'<span class="muted" style="font-size:11px">Ini kategori bawaan. Nama & deskripsi boleh disesuaikan, tetapi kategori tidak dapat dihapus.</span>':''}
        </div>
        <div class="f-item">
          <label class="set-lbl">Deskripsi</label>
          <textarea id="acDesc" rows="2" placeholder="Keterangan singkat kategori">${esc(item?(item.description||''):'')}</textarea>
        </div>
        <div class="f-item">
          <label class="set-lbl" style="display:flex; align-items:center; gap:8px; cursor:pointer">
            <input type="checkbox" id="acActive" ${!item || item.active!==false?'checked':''} style="width:auto"> Kategori aktif (tampil sebagai pilihan pada form aset)
          </label>
        </div>
      </div>
      <div class="modal-foot">
        <span style="flex:1"></span>
        <button class="btn btn-ghost" id="acCancel">Batal</button>
        <button class="btn btn-blue" id="acSave">${isNew?'Tambah':'Simpan'}</button>
      </div>
    </div>`);
  box.el.querySelector('#acCancel').addEventListener('click', box.close);
  box.el.querySelector('#acSave').addEventListener('click', async ()=>{
    const name = box.el.querySelector('#acName').value.trim();
    const description = box.el.querySelector('#acDesc').value.trim() || null;
    const active = box.el.querySelector('#acActive').checked;
    if(!name){ Swal.fire('Nama kategori wajib diisi.'); return; }
    const dup = assetCatList().some(c=>c.name.toLowerCase()===name.toLowerCase() && (!item || c.id!==item.id));
    if(dup){ Swal.fire('Kategori dengan nama itu sudah ada.'); return; }
    const now = new Date().toISOString();
    if(isNew){
      const rec = {id: Math.max(0,...assetCatList().map(c=>c.id||0))+1, name, description, active, is_system:false, created_at:now, updated_at:now};
      assetCatList().push(rec);
      try{ await apiCall('/api/asset-categories','POST',{name, description, active}); }catch(e){}
      logAudit({table:'asset_categories', module:'Kategori Aset', activity:'CREATE', record_id:rec.id, label:name});
    } else {
      const before = {name:item.name, description:item.description, active:item.active};
      const oldName = item.name;
      item.name = name; item.description = description; item.active = active; item.updated_at = now;
      // rename ikut memperbarui aset yang memakai kategori lama
      if(oldName !== name)
        (S.data.assets||[]).forEach(a=>{ if(a.category===oldName) a.category = name; });
      try{ await apiCall(`/api/asset-categories/${item.id}`,'PUT',{name, description, active}); }catch(e){}
      const changes=[];
      if(before.name!==name) changes.push({field:'name', before:before.name, after:name});
      if(before.description!==description) changes.push({field:'description', before:before.description||'', after:description||''});
      if(before.active!==active) changes.push({field:'active', before:String(before.active), after:String(active)});
      logAudit({table:'asset_categories', module:'Kategori Aset', activity:'UPDATE', record_id:item.id, label:name, changes});
    }
    box.close(); toast(isNew?'Kategori ditambahkan':'Kategori diperbarui'); drawAssetCategories();
  });
}
function exportAssetCategoriesExcel(){
  if(!libsReady('xlsx')) return;
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(acRows().map((c,i)=>({
    'No':i+1, 'Nama':c.name, 'Deskripsi':c.description||'', 'Status':c.active!==false?'Aktif':'Nonaktif',
    'Jumlah Aset':acCount(c.name), 'Bawaan':c.is_system?'Ya':'Tidak',
    'Dibuat':acDT(c.created_at), 'Diperbarui':acDT(c.updated_at),
  }))), 'Kategori Aset');
  XLSX.writeFile(wb, `ecclivion-kategori-aset-${today8()}.xlsx`);
  logAudit({table:'asset_categories', module:'Kategori Aset', activity:'EXPORT', label:'Export Excel'});
  toast('Excel kategori aset diunduh');
}
function exportAssetCategoriesPdf(){
  if(!libsReady('pdf')) return;
  const doc = new window.jspdf.jsPDF({unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Daftar Kategori Aset', `${SET().org_name||''} · ${TODAY.toLocaleDateString('id-ID')}`);
  doc.autoTable(Object.assign({}, AT, {startY:y,
    head:[['Nama','Deskripsi','Status','Jml Aset','Dibuat','Diperbarui']],
    body:acRows().map(c=>[c.name, c.description||'', c.active!==false?'Aktif':'Nonaktif', acCount(c.name), acDT(c.created_at), acDT(c.updated_at)]),
    columnStyles:{3:{halign:'center'}}}));
  pdfFooter(doc);
  doc.save(`ecclivion-kategori-aset-${today8()}.pdf`);
  logAudit({table:'asset_categories', module:'Kategori Aset', activity:'EXPORT', label:'Export PDF'});
  toast('PDF kategori aset diunduh');
}

/* ============================================================
   PENGATURAN — STATUS ASET TETAP (master data)
   Tersambung ke aset: menjadi pilihan status pada form Aset Tetap
   dan filter status pada Daftar Aset Tetap (Sentral Laporan).
   ============================================================ */
const assetStatusList = () => S.data.asset_statuses || (S.data.asset_statuses = []);
const asDT = v => { if(!v) return '—'; const d=new Date(v); if(isNaN(d)) return String(v).slice(0,16).replace('T',' ');
  const p=n=>String(n).padStart(2,'0');
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
const asCount = name => (S.data.assets||[]).filter(a=>(a.status||'Aktif')===name).length;

function renderAssetStatuses(){
  S.as = S.as || {q:'', per:10, page:1, sort:'name', dir:1};
  const st = S.as;
  $('#content').innerHTML = `
    <div class="card table-card">
      <div style="display:flex; align-items:center; padding:18px 18px 4px">
        <h3 style="margin:0; font-size:15px; color:var(--navy)">Daftar Status Aset</h3>
        <span style="flex:1"></span>
        <button class="btn btn-sm" id="asXls" style="background:#22A565; color:#fff">${IC.download} Export Excel</button>
        <button class="btn btn-sm" id="asPdf" style="background:#22A565; color:#fff; margin-left:8px">${IC.download} Export PDF</button>
        <button class="btn btn-sm btn-blue" id="asAdd" style="margin-left:8px" ${hasPerm('manage_asset')?'':'disabled'}>${IC.plus} Tambah Status</button>
      </div>
      <div class="table-bar">
        <span class="muted" style="font-size:12.5px">Tampilkan
          <select class="mini" id="asPer">${[10,25,50].map(n=>`<option ${st.per===n?'selected':''}>${n}</option>`).join('')}</select> entri</span>
        <span class="bar-spacer"></span>
        <span class="muted" style="font-size:12.5px; margin-right:8px">Cari:</span>
        <input id="asQ" class="search" placeholder="kata kunci pencarian" value="${esc(st.q)}">
        ${fResetBtn('asReset', String(st.q||'').trim() ? 1 : 0)}
      </div>
      <div class="table-wrap"><table class="data">
        <thead><tr>
          ${[['name','Nama'],['description','Deskripsi'],['active','Status'],['created_at','Tanggal Dibuat']]
            .map(([k,l])=>`<th class="as-sort" data-k="${k}" style="cursor:pointer">${l} <span class="muted">⇅</span></th>`).join('')}
          <th style="width:110px">Aksi</th>
        </tr></thead>
        <tbody id="asBody"></tbody>
      </table></div>
      <div class="table-foot"><span id="asInfo"></span><span id="asPag" class="pager"></span></div>
    </div>`;
  $('#asAdd').addEventListener('click', (e)=>{ if(e.currentTarget.disabled || !hasPerm('manage_asset')) return; openAssetStatusForm(null); });
  $('#asPer').addEventListener('change', e=>{ st.per=+e.target.value; st.page=1; drawAssetStatuses(); });
  $('#asReset')?.addEventListener('click', ()=>{
    st.q=''; st.page=1;
    const el=document.querySelector('#asQ'); if(el) el.value='';
    drawAssetStatuses(); });
  $('#asQ').addEventListener('input', e=>{ st.q=e.target.value; st.page=1; drawAssetStatuses(); });
  $('#asXls').addEventListener('click', exportAssetStatusesExcel);
  $('#asPdf').addEventListener('click', exportAssetStatusesPdf);
  $$('.as-sort').forEach(h=>h.addEventListener('click', ()=>{
    const k=h.dataset.k; if(st.sort===k) st.dir*=-1; else { st.sort=k; st.dir=1; } drawAssetStatuses();
  }));
  drawAssetStatuses();
}
function asRows(){
  const st = S.as, q = st.q.trim().toLowerCase();
  return assetStatusList()
    .filter(s=>!q || s.name.toLowerCase().includes(q) || (s.description||'').toLowerCase().includes(q))
    .sort((a,b)=>{ const k=st.sort;
      if(k==='active') return ((a.active?1:0)-(b.active?1:0))*st.dir;
      return String(a[k]||'').localeCompare(String(b[k]||'')) * st.dir; });
}
function drawAssetStatuses(){
  const st = S.as, rows = asRows();
  const start = (st.page-1)*st.per, page = rows.slice(start, start+st.per);
  $('#asBody').innerHTML = page.length ? page.map(s=>{
    const n = asCount(s.name);
    const active = s.active !== false;
    return `<tr>
      <td>
        <a href="#" class="as-link" data-status="${esc(s.name)}" title="Lihat ${n} aset berstatus ${esc(s.name)} di Daftar Aset Tetap"
          style="font-weight:600; color:var(--blue-600); text-decoration:none">${esc(s.name)}</a>
        ${n?`<span class="chip flat" style="margin-left:8px; font-size:10px">${n} aset</span>`:'<span class="muted" style="margin-left:8px; font-size:11px">belum dipakai</span>'}
        ${s.is_system?'<span class="chip" style="margin-left:6px; background:#EDE9FE; color:#6D28D9; font-size:9.5px">BAWAAN</span>':''}
      </td>
      <td style="max-width:380px">${s.description?esc(s.description):'<span class="muted">—</span>'}</td>
      <td><span class="chip" style="${active?'background:#DCFCE7; color:#16A34A':'background:#F1F5F9; color:#94A3B8'}; font-weight:700; font-size:10.5px">${active?'Aktif':'Nonaktif'}</span></td>
      <td class="muted" style="white-space:nowrap">${asDT(s.created_at)}</td>
      <td class="row-act" style="white-space:nowrap">
        <button class="icon-btn danger as-del" data-id="${s.id}" title="${s.is_system?'Status bawaan tidak dapat dihapus':'Hapus'}" ${s.is_system?'disabled style="opacity:.35; cursor:not-allowed"':(!hasPerm('manage_asset')?'disabled':'')}>${IC.trash}</button>
        <button class="icon-btn as-edit" data-id="${s.id}" title="Ubah" ${hasPerm('manage_asset')?'':'disabled'}>${IC.edit}</button>
      </td>
    </tr>`;}).join('') : `<tr><td colspan="5" style="text-align:center; padding:30px; color:var(--muted)">Belum ada status.</td></tr>`;
  $('#asInfo').textContent = rows.length
    ? `Menampilkan ${start+1} sampai ${Math.min(start+st.per, rows.length)} dari ${rows.length} entri` : 'Tidak ada entri';
  const pages = Math.max(1, Math.ceil(rows.length/st.per));
  $('#asPag').innerHTML = `
    <button class="pg" ${st.page<=1?'disabled':''} data-p="${st.page-1}">Sebelumnya</button>
    ${Array.from({length:pages},(_,i)=>`<button class="pg ${st.page===i+1?'on':''}" data-p="${i+1}">${i+1}</button>`).join('')}
    <button class="pg" ${st.page>=pages?'disabled':''} data-p="${st.page+1}">Selanjutnya</button>`;
  $$('#asPag .pg').forEach(b=>b.addEventListener('click', ()=>{ if(!b.disabled){ st.page=+b.dataset.p; drawAssetStatuses(); } }));
  // TAUTAN ke Daftar Aset Tetap dengan filter status terpasang
  $$('.as-link').forEach(a=>a.addEventListener('click', e=>{
    e.preventDefault();
    S.sr = S.sr || {};
    S.sr.kind = 'lap-aset'; S.sr.asetStatus = a.dataset.status; S.sr.asetCat = '';
    location.hash = '#/lap-aset';
  }));
  $$('.as-edit').forEach(b=>b.addEventListener('click', ()=>openAssetStatusForm(assetStatusList().find(s=>s.id===+b.dataset.id))));
  $$('.as-del').forEach(b=>b.addEventListener('click', async ()=>{
    if(b.disabled) return;
    const s = assetStatusList().find(x=>x.id===+b.dataset.id);
    const n = asCount(s.name);
    if(n){ Swal.fire(`Status "${s.name}" masih dipakai ${n} aset dan tidak dapat dihapus.\nUbah status aset terkait terlebih dahulu.`); return; }
    if(!confirm(`Hapus status "${s.name}"?`)) return;
    try{ await apiCall(`/api/asset-statuses/${s.id}`,'DELETE'); }catch(e){}
    S.data.asset_statuses = assetStatusList().filter(x=>x.id!==s.id);
    logAudit({table:'asset_statuses', module:'Status Aset', activity:'DELETE', record_id:s.id, label:s.name});
    toast('Status dihapus'); drawAssetStatuses();
  }));
}
function openAssetStatusForm(item){
  if (!hasPerm('manage_asset')) {
    Swal.fire('Anda tidak memiliki izin untuk mengelola status aset.');
    return;
  }
  const isNew = !item;
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="${isNew?'Tambah':'Ubah'} status aset">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">STS</div>
        <div><h2>${isNew?'Tambah Status':'Ubah Status'}</h2>
          <div class="mh-sub">Status aset tetap — menjadi pilihan pada form Aset Tetap</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="f-item">
          <label class="set-lbl">Nama Status <span class="req">*</span></label>
          <input id="asName" value="${esc(item?item.name:'')}" placeholder="mis. Dipinjamkan" maxlength="80">
          ${item&&item.is_system?'<span class="muted" style="font-size:11px">Ini status bawaan. Nama & deskripsi boleh disesuaikan, tetapi status tidak dapat dihapus.</span>':''}
        </div>
        <div class="f-item">
          <label class="set-lbl">Deskripsi</label>
          <textarea id="asDesc" rows="3" placeholder="Keterangan singkat status">${esc(item?(item.description||''):'')}</textarea>
        </div>
        <div class="f-item">
          <label class="set-lbl" style="display:flex; align-items:center; gap:8px; cursor:pointer">
            <input type="checkbox" id="asActive" ${!item || item.active!==false?'checked':''} style="width:auto"> Status aktif (tampil sebagai pilihan pada form aset)
          </label>
        </div>
      </div>
      <div class="modal-foot">
        <span style="flex:1"></span>
        <button class="btn btn-ghost" id="asCancel">Batal</button>
        <button class="btn btn-blue" id="asSave">${isNew?'Tambah':'Simpan'}</button>
      </div>
    </div>`);
  box.el.querySelector('#asCancel').addEventListener('click', box.close);
  box.el.querySelector('#asSave').addEventListener('click', async ()=>{
    const name = box.el.querySelector('#asName').value.trim();
    const description = box.el.querySelector('#asDesc').value.trim() || null;
    const active = box.el.querySelector('#asActive').checked;
    if(!name){ Swal.fire('Nama status wajib diisi.'); return; }
    const dup = assetStatusList().some(s=>s.name.toLowerCase()===name.toLowerCase() && (!item || s.id!==item.id));
    if(dup){ Swal.fire('Status dengan nama itu sudah ada.'); return; }
    const now = new Date().toISOString();
    if(isNew){
      const rec = {id: Math.max(0,...assetStatusList().map(s=>s.id||0))+1, name, description, active, is_system:false, created_at:now, updated_at:now};
      assetStatusList().push(rec);
      try{ await apiCall('/api/asset-statuses','POST',{name, description, active}); }catch(e){}
      logAudit({table:'asset_statuses', module:'Status Aset', activity:'CREATE', record_id:rec.id, label:name});
    } else {
      const before = {name:item.name, description:item.description, active:item.active};
      const oldName = item.name;
      item.name = name; item.description = description; item.active = active; item.updated_at = now;
      if(oldName !== name)
        (S.data.assets||[]).forEach(a=>{ if((a.status||'Aktif')===oldName) a.status = name; });
      try{ await apiCall(`/api/asset-statuses/${item.id}`,'PUT',{name, description, active}); }catch(e){}
      const changes=[];
      if(before.name!==name) changes.push({field:'name', before:before.name, after:name});
      if(before.description!==description) changes.push({field:'description', before:before.description||'', after:description||''});
      if(before.active!==active) changes.push({field:'active', before:String(before.active), after:String(active)});
      logAudit({table:'asset_statuses', module:'Status Aset', activity:'UPDATE', record_id:item.id, label:name, changes});
    }
    box.close(); toast(isNew?'Status ditambahkan':'Status diperbarui'); drawAssetStatuses();
  });
}
function exportAssetStatusesExcel(){
  if(!libsReady('xlsx')) return;
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(asRows().map((s,i)=>({
    'No':i+1, 'Nama':s.name, 'Deskripsi':s.description||'', 'Status':s.active!==false?'Aktif':'Nonaktif',
    'Jumlah Aset':asCount(s.name), 'Bawaan':s.is_system?'Ya':'Tidak', 'Tanggal Dibuat':asDT(s.created_at),
  }))), 'Status Aset');
  XLSX.writeFile(wb, `ecclivion-status-aset-${today8()}.xlsx`);
  logAudit({table:'asset_statuses', module:'Status Aset', activity:'EXPORT', label:'Export Excel'});
  toast('Excel status aset diunduh');
}
function exportAssetStatusesPdf(){
  if(!libsReady('pdf')) return;
  const doc = new window.jspdf.jsPDF({unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Daftar Status Aset', `${SET().org_name||''} · ${TODAY.toLocaleDateString('id-ID')}`);
  doc.autoTable(Object.assign({}, AT, {startY:y,
    head:[['Nama','Deskripsi','Status','Jml Aset','Tanggal Dibuat']],
    body:asRows().map(s=>[s.name, s.description||'', s.active!==false?'Aktif':'Nonaktif', asCount(s.name), asDT(s.created_at)]),
    columnStyles:{3:{halign:'center'}}}));
  pdfFooter(doc);
  doc.save(`ecclivion-status-aset-${today8()}.pdf`);
  logAudit({table:'asset_statuses', module:'Status Aset', activity:'EXPORT', label:'Export PDF'});
  toast('PDF status aset diunduh');
}

/* ============================================================
   PENGATURAN — STATUS ANGGOTA (master data)
   Tersambung ke Database Anggota: pilihan status pada form anggota,
   kolom Status pada tabel, filter status, dan tautan balik.
   ============================================================ */
const memberStatusList = () => S.data.member_statuses || (S.data.member_statuses = []);
const MEMBER_STATUS_DEFAULT = ['Aktif','Pindah','Meninggal','Non-Aktif'];
function memberStatusOptions(){
  const m = memberStatusList().filter(s=>s.active!==false).map(s=>s.name);
  return m.length ? m : MEMBER_STATUS_DEFAULT;
}
const msDT = v => { if(!v) return '—'; const d=new Date(v); if(isNaN(d)) return String(v).slice(0,16).replace('T',' ');
  const p=n=>String(n).padStart(2,'0');
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
const msCount = name => (S.data.members||[]).filter(m=>(m.status||'Aktif')===name).length;

function renderMemberStatuses(){
  S.ms = S.ms || {q:'', per:10, page:1, sort:'name', dir:1};
  const st = S.ms;
  $('#content').innerHTML = `
    <div class="card table-card">
      <div style="display:flex; align-items:center; padding:18px 18px 4px">
        <h3 style="margin:0; font-size:15px; color:var(--navy)">Daftar Status Anggota</h3>
        <span style="flex:1"></span>
        <button class="btn btn-sm" id="msXls" style="background:#22A565; color:#fff">${IC.download} Export Excel</button>
        <button class="btn btn-sm" id="msPdf" style="background:#22A565; color:#fff; margin-left:8px">${IC.download} Export PDF</button>
        <button class="btn btn-sm btn-blue" id="msAdd" style="margin-left:8px" ${hasPerm('manage_member')?'':'disabled'}>${IC.plus} Tambah Status</button>
      </div>
      <div class="table-bar">
        <span class="muted" style="font-size:12.5px">Tampilkan
          <select class="mini" id="msPer">${[10,25,50].map(n=>`<option ${st.per===n?'selected':''}>${n}</option>`).join('')}</select> entri</span>
        <span class="bar-spacer"></span>
        <span class="muted" style="font-size:12.5px; margin-right:8px">Cari:</span>
        <input id="msQ" class="search" placeholder="kata kunci pencarian" value="${esc(st.q)}">
        ${fResetBtn('msReset', String(st.q||'').trim() ? 1 : 0)}
      </div>
      <div class="table-wrap"><table class="data">
        <thead><tr>
          ${[['name','Nama'],['description','Deskripsi'],['active','Status'],['created_at','Tanggal Dibuat']]
            .map(([k,l])=>`<th class="ms-sort" data-k="${k}" style="cursor:pointer">${l} <span class="muted">⇅</span></th>`).join('')}
          <th style="width:110px">Aksi</th>
        </tr></thead>
        <tbody id="msBody"></tbody>
      </table></div>
      <div class="table-foot"><span id="msInfo"></span><span id="msPag" class="pager"></span></div>
    </div>`;
  $('#msAdd').addEventListener('click', (e)=>{ if(e.currentTarget.disabled || !hasPerm('manage_member')) return; openMemberStatusForm(null); });
  $('#msPer').addEventListener('change', e=>{ st.per=+e.target.value; st.page=1; drawMemberStatuses(); });
  $('#msReset')?.addEventListener('click', ()=>{
    st.q=''; st.page=1;
    const el=document.querySelector('#msQ'); if(el) el.value='';
    drawMemberStatuses(); });
  $('#msQ').addEventListener('input', e=>{ st.q=e.target.value; st.page=1; drawMemberStatuses(); });
  $('#msXls').addEventListener('click', exportMemberStatusesExcel);
  $('#msPdf').addEventListener('click', exportMemberStatusesPdf);
  $$('.ms-sort').forEach(h=>h.addEventListener('click', ()=>{
    const k=h.dataset.k; if(st.sort===k) st.dir*=-1; else { st.sort=k; st.dir=1; } drawMemberStatuses();
  }));
  drawMemberStatuses();
}
function msRows(){
  const st = S.ms, q = st.q.trim().toLowerCase();
  return memberStatusList()
    .filter(s=>!q || s.name.toLowerCase().includes(q) || (s.description||'').toLowerCase().includes(q))
    .sort((a,b)=>{ const k=st.sort;
      if(k==='active') return ((a.active?1:0)-(b.active?1:0))*st.dir;
      return String(a[k]||'').localeCompare(String(b[k]||'')) * st.dir; });
}
function drawMemberStatuses(){
  const st = S.ms, rows = msRows();
  const start = (st.page-1)*st.per, page = rows.slice(start, start+st.per);
  $('#msBody').innerHTML = page.length ? page.map(s=>{
    const n = msCount(s.name);
    const active = s.active !== false;
    return `<tr>
      <td>
        <a href="#" class="ms-link" data-status="${esc(s.name)}" title="Lihat ${n} anggota berstatus ${esc(s.name)} di Database Anggota"
          style="font-weight:600; color:var(--blue-600); text-decoration:none">${esc(s.name)}</a>
        ${n?`<span class="chip flat" style="margin-left:8px; font-size:10px">${n} anggota</span>`:'<span class="muted" style="margin-left:8px; font-size:11px">belum dipakai</span>'}
        ${s.is_system?'<span class="chip" style="margin-left:6px; background:#EDE9FE; color:#6D28D9; font-size:9.5px">BAWAAN</span>':''}
      </td>
      <td style="max-width:380px">${s.description?esc(s.description):'<span class="muted">—</span>'}</td>
      <td><span class="chip" style="${active?'background:#DCFCE7; color:#16A34A':'background:#F1F5F9; color:#94A3B8'}; font-weight:700; font-size:10.5px">${active?'Aktif':'Nonaktif'}</span></td>
      <td class="muted" style="white-space:nowrap">${msDT(s.created_at)}</td>
      <td class="row-act" style="white-space:nowrap">
        <button class="icon-btn danger ms-del" data-id="${s.id}" title="${s.is_system?'Status bawaan tidak dapat dihapus':'Hapus'}" ${s.is_system?'disabled style="opacity:.35; cursor:not-allowed"':(!hasPerm('manage_member')?'disabled':'')}>${IC.trash}</button>
        <button class="icon-btn ms-edit" data-id="${s.id}" title="Ubah" ${hasPerm('manage_member')?'':'disabled'}>${IC.edit}</button>
      </td>
    </tr>`;}).join('') : `<tr><td colspan="5" style="text-align:center; padding:30px; color:var(--muted)">Belum ada status.</td></tr>`;
  $('#msInfo').textContent = rows.length
    ? `Menampilkan ${start+1} sampai ${Math.min(start+st.per, rows.length)} dari ${rows.length} entri` : 'Tidak ada entri';
  const pages = Math.max(1, Math.ceil(rows.length/st.per));
  $('#msPag').innerHTML = `
    <button class="pg" ${st.page<=1?'disabled':''} data-p="${st.page-1}">Sebelumnya</button>
    ${Array.from({length:pages},(_,i)=>`<button class="pg ${st.page===i+1?'on':''}" data-p="${i+1}">${i+1}</button>`).join('')}
    <button class="pg" ${st.page>=pages?'disabled':''} data-p="${st.page+1}">Selanjutnya</button>`;
  $$('#msPag .pg').forEach(b=>b.addEventListener('click', ()=>{ if(!b.disabled){ st.page=+b.dataset.p; drawMemberStatuses(); } }));
  $$('.ms-link').forEach(a=>a.addEventListener('click', e=>{
    e.preventDefault();
    S.tbl = S.tbl || {};
    S.tbl.status = a.dataset.status;
    location.hash = '#/anggota';
  }));
  $$('.ms-edit').forEach(b=>b.addEventListener('click', ()=>openMemberStatusForm(memberStatusList().find(s=>s.id===+b.dataset.id))));
  $$('.ms-del').forEach(b=>b.addEventListener('click', async ()=>{
    if(b.disabled) return;
    const s = memberStatusList().find(x=>x.id===+b.dataset.id);
    const n = msCount(s.name);
    if(n){ Swal.fire(`Status "${s.name}" masih dipakai ${n} anggota dan tidak dapat dihapus.\nUbah status anggota terkait terlebih dahulu.`); return; }
    if(!confirm(`Hapus status "${s.name}"?`)) return;
    try{ await apiCall(`/api/member-statuses/${s.id}`,'DELETE'); }catch(e){}
    S.data.member_statuses = memberStatusList().filter(x=>x.id!==s.id);
    logAudit({table:'member_statuses', module:'Status Anggota', activity:'DELETE', record_id:s.id, label:s.name});
    toast('Status dihapus'); drawMemberStatuses();
  }));
}
function openMemberStatusForm(item){
  if (!hasPerm('manage_member')) {
    Swal.fire('Anda tidak memiliki izin untuk mengelola status anggota.');
    return;
  }
  const isNew = !item;
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="${isNew?'Tambah':'Ubah'} status anggota">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">STS</div>
        <div><h2>${isNew?'Tambah Status':'Ubah Status'}</h2>
          <div class="mh-sub">Status anggota — menjadi pilihan pada Database Anggota</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="f-item">
          <label class="set-lbl">Nama Status <span class="req">*</span></label>
          <input id="msName" value="${esc(item?item.name:'')}" placeholder="mis. Atestasi Masuk" maxlength="80">
          ${item&&item.is_system?'<span class="muted" style="font-size:11px">Ini status bawaan. Nama & deskripsi boleh disesuaikan, tetapi status tidak dapat dihapus.</span>':''}
        </div>
        <div class="f-item">
          <label class="set-lbl">Deskripsi</label>
          <textarea id="msDesc" rows="3" placeholder="Keterangan singkat status">${esc(item?(item.description||''):'')}</textarea>
        </div>
        <div class="f-item">
          <label class="set-lbl" style="display:flex; align-items:center; gap:8px; cursor:pointer">
            <input type="checkbox" id="msActive" ${!item || item.active!==false?'checked':''} style="width:auto"> Status aktif (tampil sebagai pilihan pada form anggota)
          </label>
        </div>
      </div>
      <div class="modal-foot">
        <span style="flex:1"></span>
        <button class="btn btn-ghost" id="msCancel">Batal</button>
        <button class="btn btn-blue" id="msSave">${isNew?'Tambah':'Simpan'}</button>
      </div>
    </div>`);
  box.el.querySelector('#msCancel').addEventListener('click', box.close);
  box.el.querySelector('#msSave').addEventListener('click', async ()=>{
    const name = box.el.querySelector('#msName').value.trim();
    const description = box.el.querySelector('#msDesc').value.trim() || null;
    const active = box.el.querySelector('#msActive').checked;
    if(!name){ Swal.fire('Nama status wajib diisi.'); return; }
    const dup = memberStatusList().some(s=>s.name.toLowerCase()===name.toLowerCase() && (!item || s.id!==item.id));
    if(dup){ Swal.fire('Status dengan nama itu sudah ada.'); return; }
    const now = new Date().toISOString();
    if(isNew){
      const rec = {id: Math.max(0,...memberStatusList().map(s=>s.id||0))+1, name, description, active, is_system:false, created_at:now, updated_at:now};
      memberStatusList().push(rec);
      try{ await apiCall('/api/member-statuses','POST',{name, description, active}); }catch(e){}
      logAudit({table:'member_statuses', module:'Status Anggota', activity:'CREATE', record_id:rec.id, label:name});
    } else {
      const oldName = item.name;
      item.name = name; item.description = description; item.active = active; item.updated_at = now;
      if(oldName !== name)
        (S.data.members||[]).forEach(m=>{ if((m.status||'Aktif')===oldName) m.status = name; });
      try{ await apiCall(`/api/member-statuses/${item.id}`,'PUT',{name, description, active}); }catch(e){}
      logAudit({table:'member_statuses', module:'Status Anggota', activity:'UPDATE', record_id:item.id, label:name});
    }
    box.close(); toast(isNew?'Status ditambahkan':'Status diperbarui'); drawMemberStatuses();
  });
}
function exportMemberStatusesExcel(){
  if(!libsReady('xlsx')) return;
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(msRows().map((s,i)=>({
    'No':i+1, 'Nama':s.name, 'Deskripsi':s.description||'', 'Status':s.active!==false?'Aktif':'Nonaktif',
    'Jumlah Anggota':msCount(s.name), 'Bawaan':s.is_system?'Ya':'Tidak', 'Tanggal Dibuat':msDT(s.created_at),
  }))), 'Status Anggota');
  XLSX.writeFile(wb, `ecclivion-status-anggota-${today8()}.xlsx`);
  logAudit({table:'member_statuses', module:'Status Anggota', activity:'EXPORT', label:'Export Excel'});
  toast('Excel status anggota diunduh');
}
function exportMemberStatusesPdf(){
  if(!libsReady('pdf')) return;
  const doc = new window.jspdf.jsPDF({unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Daftar Status Anggota', `${SET().org_name||''} · ${TODAY.toLocaleDateString('id-ID')}`);
  doc.autoTable(Object.assign({}, AT, {startY:y,
    head:[['Nama','Deskripsi','Status','Jml Anggota','Tanggal Dibuat']],
    body:msRows().map(s=>[s.name, s.description||'', s.active!==false?'Aktif':'Nonaktif', msCount(s.name), msDT(s.created_at)]),
    columnStyles:{3:{halign:'center'}}}));
  pdfFooter(doc);
  doc.save(`ecclivion-status-anggota-${today8()}.pdf`);
  logAudit({table:'member_statuses', module:'Status Anggota', activity:'EXPORT', label:'Export PDF'});
  toast('PDF status anggota diunduh');
}

/* ============================================================
   PENGATURAN — DATA SUKU (master data)
   Kolom sesuai berkas Excel: Kode, Suku, Keterangan.
   Tersambung ke Database Anggota: menjadi pilihan field Suku.
   ============================================================ */
const ethnicList = () => S.data.ethnicities || (S.data.ethnicities = []);
const ETHNIC_DEFAULT = ['Batak','Nias','Jawa','Sunda','Dayak','Ambon','Minahasa','Timor','Papua','Toraja','Mentawai','Bali','Tionghoa','Suku lainnya'];
function ethnicOptions(){
  const m = ethnicList().filter(e=>e.active!==false).map(e=>e.name);
  return m.length ? m : ETHNIC_DEFAULT;
}
const etDT = v => { if(!v) return '—'; const d=new Date(v); if(isNaN(d)) return String(v).slice(0,16).replace('T',' ');
  const p=n=>String(n).padStart(2,'0');
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
const etCount = name => (S.data.members||[]).filter(m=>m.ethnic===name).length;

function renderEthnicities(){
  S.et = S.et || {q:'', per:10, page:1, sort:'code', dir:1};
  const st = S.et;
  $('#content').innerHTML = `
    <div class="card table-card">
      <div style="display:flex; align-items:center; padding:18px 18px 4px">
        <h3 style="margin:0; font-size:15px; color:var(--navy)">Daftar Suku</h3>
        <span style="flex:1"></span>
        <button class="btn btn-sm" id="etXls" style="background:#22A565; color:#fff">${IC.download} Export Excel</button>
        <button class="btn btn-sm" id="etPdf" style="background:#22A565; color:#fff; margin-left:8px">${IC.download} Export PDF</button>
        <button class="btn btn-sm btn-blue" id="etAdd" style="margin-left:8px" ${hasPerm('manage_master_data')?'':'disabled'}>${IC.plus} Tambah Suku</button>
      </div>
      <div class="table-bar">
        <span class="muted" style="font-size:12.5px">Tampilkan
          <select class="mini" id="etPer">${[10,25,50].map(n=>`<option ${st.per===n?'selected':''}>${n}</option>`).join('')}</select> entri</span>
        <span class="bar-spacer"></span>
        <span class="muted" style="font-size:12.5px; margin-right:8px">Cari:</span>
        <input id="etQ" class="search" placeholder="kata kunci pencarian" value="${esc(st.q)}">
        ${fResetBtn('etReset', String(st.q||'').trim() ? 1 : 0)}
      </div>
      <div class="table-wrap"><table class="data">
        <thead><tr>
          ${[['code','Kode'],['name','Suku'],['notes','Keterangan'],['active','Status'],['created_at','Dibuat']]
            .map(([k,l])=>`<th class="et-sort" data-k="${k}" style="cursor:pointer">${l} <span class="muted">⇅</span></th>`).join('')}
          <th style="width:110px">Aksi</th>
        </tr></thead>
        <tbody id="etBody"></tbody>
      </table></div>
      <div class="table-foot"><span id="etInfo"></span><span id="etPag" class="pager"></span></div>
    </div>`;
  $('#etAdd').addEventListener('click', (e)=>{ if(e.currentTarget.disabled || !hasPerm('manage_master_data')) return; openEthnicForm(null); });
  $('#etPer').addEventListener('change', e=>{ st.per=+e.target.value; st.page=1; drawEthnicities(); });
  $('#etReset')?.addEventListener('click', ()=>{
    st.q=''; st.page=1;
    const el=document.querySelector('#etQ'); if(el) el.value='';
    drawEthnicities(); });
  $('#etQ').addEventListener('input', e=>{ st.q=e.target.value; st.page=1; drawEthnicities(); });
  $('#etXls').addEventListener('click', exportEthnicitiesExcel);
  $('#etPdf').addEventListener('click', exportEthnicitiesPdf);
  $$('.et-sort').forEach(h=>h.addEventListener('click', ()=>{
    const k=h.dataset.k; if(st.sort===k) st.dir*=-1; else { st.sort=k; st.dir=1; } drawEthnicities();
  }));
  drawEthnicities();
}
function etRows(){
  const st = S.et, q = st.q.trim().toLowerCase();
  return ethnicList()
    .filter(e=>!q || e.name.toLowerCase().includes(q) || (e.code||'').toLowerCase().includes(q) || (e.notes||'').toLowerCase().includes(q))
    .sort((a,b)=>{ const k=st.sort;
      if(k==='active') return ((a.active?1:0)-(b.active?1:0))*st.dir;
      return String(a[k]||'').localeCompare(String(b[k]||''), 'id', {numeric:true}) * st.dir; });
}
function drawEthnicities(){
  const st = S.et, rows = etRows();
  const start = (st.page-1)*st.per, page = rows.slice(start, start+st.per);
  $('#etBody').innerHTML = page.length ? page.map(e=>{
    const n = etCount(e.name);
    const active = e.active !== false;
    return `<tr>
      <td style="font-weight:700; white-space:nowrap">${esc(e.code||'—')}</td>
      <td>
        <a href="#" class="et-link" data-ethnic="${esc(e.name)}" title="Lihat ${n} anggota bersuku ${esc(e.name)} di Database Anggota"
          style="font-weight:600; color:var(--blue-600); text-decoration:none">${esc(e.name)}</a>
        ${n?`<span class="chip flat" style="margin-left:8px; font-size:10px">${n} anggota</span>`:'<span class="muted" style="margin-left:8px; font-size:11px">belum dipakai</span>'}
        ${e.is_system?'<span class="chip" style="margin-left:6px; background:#EDE9FE; color:#6D28D9; font-size:9.5px">BAWAAN</span>':''}
      </td>
      <td style="max-width:320px">${e.notes?esc(e.notes):'<span class="muted">—</span>'}</td>
      <td><span class="chip" style="${active?'background:#DCFCE7; color:#16A34A':'background:#F1F5F9; color:#94A3B8'}; font-weight:700; font-size:10.5px">${active?'Aktif':'Nonaktif'}</span></td>
      <td class="muted" style="white-space:nowrap">${etDT(e.created_at)}</td>
      <td class="row-act" style="white-space:nowrap">
        <button class="icon-btn danger et-del" data-id="${e.id}" title="${e.is_system?'Suku bawaan tidak dapat dihapus':'Hapus'}" ${e.is_system?'disabled style="opacity:.35; cursor:not-allowed"':(!hasPerm('manage_master_data')?'disabled':'')}>${IC.trash}</button>
        <button class="icon-btn et-edit" data-id="${e.id}" title="Ubah" ${hasPerm('manage_master_data')?'':'disabled'}>${IC.edit}</button>
      </td>
    </tr>`;}).join('') : `<tr><td colspan="6" style="text-align:center; padding:30px; color:var(--muted)">Belum ada data suku.</td></tr>`;
  $('#etInfo').textContent = rows.length
    ? `Menampilkan ${start+1} sampai ${Math.min(start+st.per, rows.length)} dari ${rows.length} entri` : 'Tidak ada entri';
  const pages = Math.max(1, Math.ceil(rows.length/st.per));
  $('#etPag').innerHTML = `
    <button class="pg" ${st.page<=1?'disabled':''} data-p="${st.page-1}">Sebelumnya</button>
    ${Array.from({length:pages},(_,i)=>`<button class="pg ${st.page===i+1?'on':''}" data-p="${i+1}">${i+1}</button>`).join('')}
    <button class="pg" ${st.page>=pages?'disabled':''} data-p="${st.page+1}">Selanjutnya</button>`;
  $$('#etPag .pg').forEach(b=>b.addEventListener('click', ()=>{ if(!b.disabled){ st.page=+b.dataset.p; drawEthnicities(); } }));
  // TAUTAN ke Database Anggota dengan filter suku terpasang
  $$('.et-link').forEach(a=>a.addEventListener('click', ev=>{
    ev.preventDefault();
    S.tbl = S.tbl || {};
    S.tbl.ethnic = a.dataset.ethnic;
    location.hash = '#/anggota';
  }));
  $$('.et-edit').forEach(b=>b.addEventListener('click', ()=>openEthnicForm(ethnicList().find(e=>e.id===+b.dataset.id))));
  $$('.et-del').forEach(b=>b.addEventListener('click', async ()=>{
    if(b.disabled) return;
    const e = ethnicList().find(x=>x.id===+b.dataset.id);
    const n = etCount(e.name);
    if(n){ Swal.fire(`Suku "${e.name}" masih dipakai ${n} anggota dan tidak dapat dihapus.\nUbah suku anggota terkait terlebih dahulu.`); return; }
    if(!confirm(`Hapus suku "${e.name}"?`)) return;
    try{ await apiCall(`/api/ethnicities/${e.id}`,'DELETE'); }catch(err){}
    S.data.ethnicities = ethnicList().filter(x=>x.id!==e.id);
    logAudit({table:'ethnicities', module:'Data Suku', activity:'DELETE', record_id:e.id, label:e.name});
    toast('Suku dihapus'); drawEthnicities();
  }));
}
function openEthnicForm(item){
  if (!hasPerm('manage_master_data')) {
    Swal.fire('Anda tidak memiliki izin untuk mengelola data suku.');
    return;
  }
  const isNew = !item;
  const nextCode = () => {
    const nums = ethnicList().map(e=>+String(e.code||'').replace(/\D/g,'')).filter(n=>!isNaN(n));
    return 'SUKU-' + String(Math.max(0,...nums)+1).padStart(2,'0');
  };
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="${isNew?'Tambah':'Ubah'} data suku">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">SKU</div>
        <div><h2>${isNew?'Tambah Suku':'Ubah Suku'}</h2>
          <div class="mh-sub">Data suku — menjadi pilihan field Suku pada Database Anggota</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="f-item">
          <label class="set-lbl">Kode <span class="req">*</span></label>
          <input id="etCode" value="${esc(item?(item.code||''):nextCode())}" placeholder="mis. SUKU-15" maxlength="20">
        </div>
        <div class="f-item">
          <label class="set-lbl">Suku <span class="req">*</span></label>
          <input id="etName" value="${esc(item?item.name:'')}" placeholder="mis. Bugis" maxlength="80">
          ${item&&item.is_system?'<span class="muted" style="font-size:11px">Ini suku bawaan. Kode, nama & keterangan boleh disesuaikan, tetapi tidak dapat dihapus.</span>':''}
        </div>
        <div class="f-item">
          <label class="set-lbl">Keterangan</label>
          <textarea id="etNotes" rows="2" placeholder="Keterangan singkat (opsional)">${esc(item?(item.notes||''):'')}</textarea>
        </div>
        <div class="f-item">
          <label class="set-lbl" style="display:flex; align-items:center; gap:8px; cursor:pointer">
            <input type="checkbox" id="etActive" ${!item || item.active!==false?'checked':''} style="width:auto"> Suku aktif (tampil sebagai pilihan pada form anggota)
          </label>
        </div>
      </div>
      <div class="modal-foot">
        <span style="flex:1"></span>
        <button class="btn btn-ghost" id="etCancel">Batal</button>
        <button class="btn btn-blue" id="etSave">${isNew?'Tambah':'Simpan'}</button>
      </div>
    </div>`);
  box.el.querySelector('#etCancel').addEventListener('click', box.close);
  box.el.querySelector('#etSave').addEventListener('click', async ()=>{
    const code = box.el.querySelector('#etCode').value.trim();
    const name = box.el.querySelector('#etName').value.trim();
    const notes = box.el.querySelector('#etNotes').value.trim() || null;
    const active = box.el.querySelector('#etActive').checked;
    if(!code){ Swal.fire('Kode suku wajib diisi.'); return; }
    if(!name){ Swal.fire('Nama suku wajib diisi.'); return; }
    const dupC = ethnicList().some(e=>(e.code||'').toLowerCase()===code.toLowerCase() && (!item || e.id!==item.id));
    if(dupC){ Swal.fire('Kode suku itu sudah dipakai.'); return; }
    const dupN = ethnicList().some(e=>e.name.toLowerCase()===name.toLowerCase() && (!item || e.id!==item.id));
    if(dupN){ Swal.fire('Nama suku itu sudah ada.'); return; }
    const now = new Date().toISOString();
    if(isNew){
      const rec = {id: Math.max(0,...ethnicList().map(e=>e.id||0))+1, code, name, notes, active, is_system:false, created_at:now, updated_at:now};
      ethnicList().push(rec);
      try{ await apiCall('/api/ethnicities','POST',{code, name, notes, active}); }catch(e){}
      logAudit({table:'ethnicities', module:'Data Suku', activity:'CREATE', record_id:rec.id, label:name});
    } else {
      const oldName = item.name;
      item.code = code; item.name = name; item.notes = notes; item.active = active; item.updated_at = now;
      // rename ikut memperbarui anggota yang memakai suku lama
      if(oldName !== name)
        (S.data.members||[]).forEach(m=>{ if(m.ethnic===oldName) m.ethnic = name; });
      try{ await apiCall(`/api/ethnicities/${item.id}`,'PUT',{code, name, notes, active}); }catch(e){}
      logAudit({table:'ethnicities', module:'Data Suku', activity:'UPDATE', record_id:item.id, label:name});
    }
    box.close(); toast(isNew?'Suku ditambahkan':'Suku diperbarui'); drawEthnicities();
  });
}
function exportEthnicitiesExcel(){
  if(!libsReady('xlsx')) return;
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(etRows().map(e=>({
    'Kode':e.code||'', 'Suku':e.name, 'Keterangan':e.notes||'',
    'Status':e.active!==false?'Aktif':'Nonaktif', 'Jumlah Anggota':etCount(e.name),
    'Bawaan':e.is_system?'Ya':'Tidak', 'Dibuat':etDT(e.created_at),
  }))), 'Daftar Suku');
  XLSX.writeFile(wb, `ecclivion-data-suku-${today8()}.xlsx`);
  logAudit({table:'ethnicities', module:'Data Suku', activity:'EXPORT', label:'Export Excel'});
  toast('Excel data suku diunduh');
}
function exportEthnicitiesPdf(){
  if(!libsReady('pdf')) return;
  const doc = new window.jspdf.jsPDF({unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Daftar Suku', `${SET().org_name||''} · ${TODAY.toLocaleDateString('id-ID')}`);
  doc.autoTable(Object.assign({}, AT, {startY:y,
    head:[['Kode','Suku','Keterangan','Status','Jml Anggota']],
    body:etRows().map(e=>[e.code||'', e.name, e.notes||'', e.active!==false?'Aktif':'Nonaktif', etCount(e.name)]),
    columnStyles:{4:{halign:'center'}}}));
  pdfFooter(doc);
  doc.save(`ecclivion-data-suku-${today8()}.pdf`);
  logAudit({table:'ethnicities', module:'Data Suku', activity:'EXPORT', label:'Export PDF'});
  toast('PDF data suku diunduh');
}

/* ============================================================
   PENGATURAN — DATA GOLONGAN DARAH (master data)
   Kolom sesuai berkas Excel: Kode, Golongan Darah, Keterangan.
   Tersambung ke Database Anggota (dan Database Pendeta).
   ============================================================ */
const bloodList = () => S.data.blood_types || (S.data.blood_types = []);
const BLOOD_DEFAULT = ['A+','B+','AB+','O+','A-','B-','AB-','O-'];
function bloodOptions(){
  const m = bloodList().filter(b=>b.active!==false).map(b=>b.name);
  return m.length ? m : BLOOD_DEFAULT;
}
const btDT = v => { if(!v) return '—'; const d=new Date(v); if(isNaN(d)) return String(v).slice(0,16).replace('T',' ');
  const p=n=>String(n).padStart(2,'0');
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
const btCount = name => (S.data.members||[]).filter(m=>m.blood===name).length
                      + (S.data.pastors||[]).filter(p=>p.blood===name).length;

function renderBloodTypes(){
  S.bt = S.bt || {q:'', per:10, page:1, sort:'code', dir:1};
  const st = S.bt;
  $('#content').innerHTML = `
    <div class="card table-card">
      <div style="display:flex; align-items:center; padding:18px 18px 4px">
        <h3 style="margin:0; font-size:15px; color:var(--navy)">Daftar Golongan Darah</h3>
        <span style="flex:1"></span>
        <button class="btn btn-sm" id="btXls" style="background:#22A565; color:#fff">${IC.download} Export Excel</button>
        <button class="btn btn-sm" id="btPdf" style="background:#22A565; color:#fff; margin-left:8px">${IC.download} Export PDF</button>
        <button class="btn btn-sm btn-blue" id="btAdd" style="margin-left:8px" ${hasPerm('manage_master_data')?'':'disabled'}>${IC.plus} Tambah Golongan Darah</button>
      </div>
      <div class="table-bar">
        <span class="muted" style="font-size:12.5px">Tampilkan
          <select class="mini" id="btPer">${[10,25,50].map(n=>`<option ${st.per===n?'selected':''}>${n}</option>`).join('')}</select> entri</span>
        <span class="bar-spacer"></span>
        <span class="muted" style="font-size:12.5px; margin-right:8px">Cari:</span>
        <input id="btQ" class="search" placeholder="kata kunci pencarian" value="${esc(st.q)}">
        ${fResetBtn('btReset', String(st.q||'').trim() ? 1 : 0)}
      </div>
      <div class="table-wrap"><table class="data">
        <thead><tr>
          ${[['code','Kode'],['name','Golongan Darah'],['notes','Keterangan'],['active','Status'],['created_at','Dibuat']]
            .map(([k,l])=>`<th class="bt-sort" data-k="${k}" style="cursor:pointer">${l} <span class="muted">⇅</span></th>`).join('')}
          <th style="width:110px">Aksi</th>
        </tr></thead>
        <tbody id="btBody"></tbody>
      </table></div>
      <div class="table-foot"><span id="btInfo"></span><span id="btPag" class="pager"></span></div>
    </div>`;
  $('#btAdd').addEventListener('click', (e)=>{ if(e.currentTarget.disabled || !hasPerm('manage_master_data')) return; openBloodForm(null); });
  $('#btPer').addEventListener('change', e=>{ st.per=+e.target.value; st.page=1; drawBloodTypes(); });
  $('#btReset')?.addEventListener('click', ()=>{
    st.q=''; st.page=1;
    const el=document.querySelector('#btQ'); if(el) el.value='';
    drawBloodTypes(); });
  $('#btQ').addEventListener('input', e=>{ st.q=e.target.value; st.page=1; drawBloodTypes(); });
  $('#btXls').addEventListener('click', exportBloodTypesExcel);
  $('#btPdf').addEventListener('click', exportBloodTypesPdf);
  $$('.bt-sort').forEach(h=>h.addEventListener('click', ()=>{
    const k=h.dataset.k; if(st.sort===k) st.dir*=-1; else { st.sort=k; st.dir=1; } drawBloodTypes();
  }));
  drawBloodTypes();
}
function btRows(){
  const st = S.bt, q = st.q.trim().toLowerCase();
  return bloodList()
    .filter(b=>!q || b.name.toLowerCase().includes(q) || (b.code||'').toLowerCase().includes(q) || (b.notes||'').toLowerCase().includes(q))
    .sort((a,b)=>{ const k=st.sort;
      if(k==='active') return ((a.active?1:0)-(b.active?1:0))*st.dir;
      return String(a[k]||'').localeCompare(String(b[k]||''), 'id', {numeric:true}) * st.dir; });
}
function drawBloodTypes(){
  const st = S.bt, rows = btRows();
  const start = (st.page-1)*st.per, page = rows.slice(start, start+st.per);
  $('#btBody').innerHTML = page.length ? page.map(b=>{
    const n = btCount(b.name);
    const active = b.active !== false;
    return `<tr>
      <td style="font-weight:700; white-space:nowrap">${esc(b.code||'—')}</td>
      <td>
        <a href="#" class="bt-link" data-blood="${esc(b.name)}" title="Lihat ${n} anggota bergolongan darah ${esc(b.name)} di Database Anggota"
          style="font-weight:700; color:var(--blue-600); text-decoration:none">${esc(b.name)}</a>
        ${n?`<span class="chip flat" style="margin-left:8px; font-size:10px">${n} data</span>`:'<span class="muted" style="margin-left:8px; font-size:11px">belum dipakai</span>'}
        ${b.is_system?'<span class="chip" style="margin-left:6px; background:#EDE9FE; color:#6D28D9; font-size:9.5px">BAWAAN</span>':''}
      </td>
      <td style="max-width:320px">${b.notes?esc(b.notes):'<span class="muted">—</span>'}</td>
      <td><span class="chip" style="${active?'background:#DCFCE7; color:#16A34A':'background:#F1F5F9; color:#94A3B8'}; font-weight:700; font-size:10.5px">${active?'Aktif':'Nonaktif'}</span></td>
      <td class="muted" style="white-space:nowrap">${btDT(b.created_at)}</td>
      <td class="row-act" style="white-space:nowrap">
        <button class="icon-btn danger bt-del" data-id="${b.id}" title="${b.is_system?'Golongan darah bawaan tidak dapat dihapus':'Hapus'}" ${b.is_system?'disabled style="opacity:.35; cursor:not-allowed"':(!hasPerm('manage_master_data')?'disabled':'')}>${IC.trash}</button>
        <button class="icon-btn bt-edit" data-id="${b.id}" title="Ubah" ${hasPerm('manage_master_data')?'':'disabled'}>${IC.edit}</button>
      </td>
    </tr>`;}).join('') : `<tr><td colspan="6" style="text-align:center; padding:30px; color:var(--muted)">Belum ada data golongan darah.</td></tr>`;
  $('#btInfo').textContent = rows.length
    ? `Menampilkan ${start+1} sampai ${Math.min(start+st.per, rows.length)} dari ${rows.length} entri` : 'Tidak ada entri';
  const pages = Math.max(1, Math.ceil(rows.length/st.per));
  $('#btPag').innerHTML = `
    <button class="pg" ${st.page<=1?'disabled':''} data-p="${st.page-1}">Sebelumnya</button>
    ${Array.from({length:pages},(_,i)=>`<button class="pg ${st.page===i+1?'on':''}" data-p="${i+1}">${i+1}</button>`).join('')}
    <button class="pg" ${st.page>=pages?'disabled':''} data-p="${st.page+1}">Selanjutnya</button>`;
  $$('#btPag .pg').forEach(x=>x.addEventListener('click', ()=>{ if(!x.disabled){ st.page=+x.dataset.p; drawBloodTypes(); } }));
  // TAUTAN ke Database Anggota dengan filter golongan darah terpasang
  $$('.bt-link').forEach(a=>a.addEventListener('click', ev=>{
    ev.preventDefault();
    S.tbl = S.tbl || {};
    S.tbl.blood = a.dataset.blood;
    location.hash = '#/anggota';
  }));
  $$('.bt-edit').forEach(x=>x.addEventListener('click', ()=>openBloodForm(bloodList().find(b=>b.id===+x.dataset.id))));
  $$('.bt-del').forEach(x=>x.addEventListener('click', async ()=>{
    if(x.disabled) return;
    const b = bloodList().find(y=>y.id===+x.dataset.id);
    const n = btCount(b.name);
    if(n){ Swal.fire(`Golongan darah "${b.name}" masih dipakai ${n} data anggota/pendeta dan tidak dapat dihapus.`); return; }
    if(!confirm(`Hapus golongan darah "${b.name}"?`)) return;
    try{ await apiCall(`/api/blood-types/${b.id}`,'DELETE'); }catch(e){}
    S.data.blood_types = bloodList().filter(y=>y.id!==b.id);
    logAudit({table:'blood_types', module:'Data Golongan Darah', activity:'DELETE', record_id:b.id, label:b.name});
    toast('Golongan darah dihapus'); drawBloodTypes();
  }));
}
function openBloodForm(item){
  if (!hasPerm('manage_master_data')) {
    Swal.fire('Anda tidak memiliki izin untuk mengelola data golongan darah.');
    return;
  }
  const isNew = !item;
  const nextCode = () => {
    const nums = bloodList().map(b=>+String(b.code||'').replace(/\D/g,'')).filter(n=>!isNaN(n));
    return 'DARAH-' + (Math.max(0,...nums)+1);
  };
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="${isNew?'Tambah':'Ubah'} golongan darah">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">GOL</div>
        <div><h2>${isNew?'Tambah Golongan Darah':'Ubah Golongan Darah'}</h2>
          <div class="mh-sub">Menjadi pilihan field Golongan Darah pada Database Anggota</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="f-item">
          <label class="set-lbl">Kode <span class="req">*</span></label>
          <input id="btCode" value="${esc(item?(item.code||''):nextCode())}" placeholder="mis. DARAH-9" maxlength="20">
        </div>
        <div class="f-item">
          <label class="set-lbl">Golongan Darah <span class="req">*</span></label>
          <input id="btName" value="${esc(item?item.name:'')}" placeholder="mis. A+" maxlength="20">
          ${item&&item.is_system?'<span class="muted" style="font-size:11px">Ini golongan darah bawaan. Kode, nama & keterangan boleh disesuaikan, tetapi tidak dapat dihapus.</span>':''}
        </div>
        <div class="f-item">
          <label class="set-lbl">Keterangan</label>
          <textarea id="btNotes" rows="2" placeholder="Keterangan singkat (opsional)">${esc(item?(item.notes||''):'')}</textarea>
        </div>
        <div class="f-item">
          <label class="set-lbl" style="display:flex; align-items:center; gap:8px; cursor:pointer">
            <input type="checkbox" id="btActive" ${!item || item.active!==false?'checked':''} style="width:auto"> Aktif (tampil sebagai pilihan pada form anggota)
          </label>
        </div>
      </div>
      <div class="modal-foot">
        <span style="flex:1"></span>
        <button class="btn btn-ghost" id="btCancel">Batal</button>
        <button class="btn btn-blue" id="btSave">${isNew?'Tambah':'Simpan'}</button>
      </div>
    </div>`);
  box.el.querySelector('#btCancel').addEventListener('click', box.close);
  box.el.querySelector('#btSave').addEventListener('click', async ()=>{
    const code = box.el.querySelector('#btCode').value.trim();
    const name = box.el.querySelector('#btName').value.trim();
    const notes = box.el.querySelector('#btNotes').value.trim() || null;
    const active = box.el.querySelector('#btActive').checked;
    if(!code){ Swal.fire('Kode wajib diisi.'); return; }
    if(!name){ Swal.fire('Golongan darah wajib diisi.'); return; }
    const dupC = bloodList().some(b=>(b.code||'').toLowerCase()===code.toLowerCase() && (!item || b.id!==item.id));
    if(dupC){ Swal.fire('Kode itu sudah dipakai.'); return; }
    const dupN = bloodList().some(b=>b.name.toLowerCase()===name.toLowerCase() && (!item || b.id!==item.id));
    if(dupN){ Swal.fire('Golongan darah itu sudah ada.'); return; }
    const now = new Date().toISOString();
    if(isNew){
      const rec = {id: Math.max(0,...bloodList().map(b=>b.id||0))+1, code, name, notes, active, is_system:false, created_at:now, updated_at:now};
      bloodList().push(rec);
      try{ await apiCall('/api/blood-types','POST',{code, name, notes, active}); }catch(e){}
      logAudit({table:'blood_types', module:'Data Golongan Darah', activity:'CREATE', record_id:rec.id, label:name});
    } else {
      const oldName = item.name;
      item.code = code; item.name = name; item.notes = notes; item.active = active; item.updated_at = now;
      if(oldName !== name){
        (S.data.members||[]).forEach(m=>{ if(m.blood===oldName) m.blood = name; });
        (S.data.pastors||[]).forEach(p=>{ if(p.blood===oldName) p.blood = name; });
      }
      try{ await apiCall(`/api/blood-types/${item.id}`,'PUT',{code, name, notes, active}); }catch(e){}
      logAudit({table:'blood_types', module:'Data Golongan Darah', activity:'UPDATE', record_id:item.id, label:name});
    }
    box.close(); toast(isNew?'Golongan darah ditambahkan':'Golongan darah diperbarui'); drawBloodTypes();
  });
}
function exportBloodTypesExcel(){
  if(!libsReady('xlsx')) return;
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(btRows().map(b=>({
    'Kode':b.code||'', 'Golongan Darah':b.name, 'Keterangan':b.notes||'',
    'Status':b.active!==false?'Aktif':'Nonaktif', 'Jumlah Data':btCount(b.name),
    'Bawaan':b.is_system?'Ya':'Tidak', 'Dibuat':btDT(b.created_at),
  }))), 'Golongan Darah');
  XLSX.writeFile(wb, `ecclivion-golongan-darah-${today8()}.xlsx`);
  logAudit({table:'blood_types', module:'Data Golongan Darah', activity:'EXPORT', label:'Export Excel'});
  toast('Excel golongan darah diunduh');
}
function exportBloodTypesPdf(){
  if(!libsReady('pdf')) return;
  const doc = new window.jspdf.jsPDF({unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Daftar Golongan Darah', `${SET().org_name||''} · ${TODAY.toLocaleDateString('id-ID')}`);
  doc.autoTable(Object.assign({}, AT, {startY:y,
    head:[['Kode','Golongan Darah','Keterangan','Status','Jml Data']],
    body:btRows().map(b=>[b.code||'', b.name, b.notes||'', b.active!==false?'Aktif':'Nonaktif', btCount(b.name)]),
    columnStyles:{4:{halign:'center'}}}));
  pdfFooter(doc);
  doc.save(`ecclivion-golongan-darah-${today8()}.pdf`);
  logAudit({table:'blood_types', module:'Data Golongan Darah', activity:'EXPORT', label:'Export PDF'});
  toast('PDF golongan darah diunduh');
}

/* ============================================================
   PENGATURAN — DATA PEKERJAAN (master data)
   Kolom sesuai berkas Excel: Kode, Nama Pekerjaan, Keterangan.
   Tersambung ke Database Anggota (field Pekerjaan).
   ============================================================ */
const occList = () => S.data.occupations || (S.data.occupations = []);
const OCC_DEFAULT = ['Wirausaha','Pegawai Swasta','Pegawai Negeri Sipil','Profesional','TNI','Dokter','Ibu Rumah Tangga','Pelajar/Mahasiswa','Pensiunan','Lain-Lain'];
function occOptions(){
  const m = occList().filter(o=>o.active!==false).map(o=>o.name);
  return m.length ? m : OCC_DEFAULT;
}
const ocDT = v => { if(!v) return '—'; const d=new Date(v); if(isNaN(d)) return String(v).slice(0,16).replace('T',' ');
  const p=n=>String(n).padStart(2,'0');
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
const ocCount = name => (S.data.members||[]).filter(m=>m.occ===name).length;

function renderOccupations(){
  S.oc = S.oc || {q:'', per:10, page:1, sort:'code', dir:1};
  const st = S.oc;
  $('#content').innerHTML = `
    <div class="card table-card">
      <div style="display:flex; align-items:center; padding:18px 18px 4px">
        <h3 style="margin:0; font-size:15px; color:var(--navy)">Daftar Pekerjaan</h3>
        <span style="flex:1"></span>
        <button class="btn btn-sm" id="ocXls" style="background:#22A565; color:#fff">${IC.download} Export Excel</button>
        <button class="btn btn-sm" id="ocPdf" style="background:#22A565; color:#fff; margin-left:8px">${IC.download} Export PDF</button>
        <button class="btn btn-sm btn-blue" id="ocAdd" style="margin-left:8px" ${hasPerm('manage_master_data')?'':'disabled'}>${IC.plus} Tambah Pekerjaan</button>
      </div>
      <div class="table-bar">
        <span class="muted" style="font-size:12.5px">Tampilkan
          <select class="mini" id="ocPer">${[10,25,50].map(n=>`<option ${st.per===n?'selected':''}>${n}</option>`).join('')}</select> entri</span>
        <span class="bar-spacer"></span>
        <span class="muted" style="font-size:12.5px; margin-right:8px">Cari:</span>
        <input id="ocQ" class="search" placeholder="kata kunci pencarian" value="${esc(st.q)}">
        ${fResetBtn('ocReset', String(st.q||'').trim() ? 1 : 0)}
      </div>
      <div class="table-wrap"><table class="data">
        <thead><tr>
          ${[['code','Kode'],['name','Nama Pekerjaan'],['notes','Keterangan'],['active','Status'],['created_at','Dibuat']]
            .map(([k,l])=>`<th class="oc-sort" data-k="${k}" style="cursor:pointer">${l} <span class="muted">⇅</span></th>`).join('')}
          <th style="width:110px">Aksi</th>
        </tr></thead>
        <tbody id="ocBody"></tbody>
      </table></div>
      <div class="table-foot"><span id="ocInfo"></span><span id="ocPag" class="pager"></span></div>
    </div>`;
  $('#ocAdd').addEventListener('click', (e)=>{ if(e.currentTarget.disabled || !hasPerm('manage_master_data')) return; openOccupationForm(null); });
  $('#ocPer').addEventListener('change', e=>{ st.per=+e.target.value; st.page=1; drawOccupations(); });
  $('#ocReset')?.addEventListener('click', ()=>{
    st.q=''; st.page=1;
    const el=document.querySelector('#ocQ'); if(el) el.value='';
    drawOccupations(); });
  $('#ocQ').addEventListener('input', e=>{ st.q=e.target.value; st.page=1; drawOccupations(); });
  $('#ocXls').addEventListener('click', exportOccupationsExcel);
  $('#ocPdf').addEventListener('click', exportOccupationsPdf);
  $$('.oc-sort').forEach(h=>h.addEventListener('click', ()=>{
    const k=h.dataset.k; if(st.sort===k) st.dir*=-1; else { st.sort=k; st.dir=1; } drawOccupations();
  }));
  drawOccupations();
}
function ocRows(){
  const st = S.oc, q = st.q.trim().toLowerCase();
  return occList()
    .filter(o=>!q || o.name.toLowerCase().includes(q) || (o.code||'').toLowerCase().includes(q) || (o.notes||'').toLowerCase().includes(q))
    .sort((a,b)=>{ const k=st.sort;
      if(k==='active') return ((a.active?1:0)-(b.active?1:0))*st.dir;
      return String(a[k]||'').localeCompare(String(b[k]||''), 'id', {numeric:true}) * st.dir; });
}
function drawOccupations(){
  const st = S.oc, rows = ocRows();
  const start = (st.page-1)*st.per, page = rows.slice(start, start+st.per);
  $('#ocBody').innerHTML = page.length ? page.map(o=>{
    const n = ocCount(o.name);
    const active = o.active !== false;
    return `<tr>
      <td style="font-weight:700; white-space:nowrap">${esc(o.code||'—')}</td>
      <td>
        <a href="#" class="oc-link" data-occ="${esc(o.name)}" title="Lihat ${n} anggota dengan pekerjaan ${esc(o.name)} di Database Anggota"
          style="font-weight:600; color:var(--blue-600); text-decoration:none">${esc(o.name)}</a>
        ${n?`<span class="chip flat" style="margin-left:8px; font-size:10px">${n} anggota</span>`:'<span class="muted" style="margin-left:8px; font-size:11px">belum dipakai</span>'}
        ${o.is_system?'<span class="chip" style="margin-left:6px; background:#EDE9FE; color:#6D28D9; font-size:9.5px">BAWAAN</span>':''}
      </td>
      <td style="max-width:320px">${o.notes?esc(o.notes):'<span class="muted">—</span>'}</td>
      <td><span class="chip" style="${active?'background:#DCFCE7; color:#16A34A':'background:#F1F5F9; color:#94A3B8'}; font-weight:700; font-size:10.5px">${active?'Aktif':'Nonaktif'}</span></td>
      <td class="muted" style="white-space:nowrap">${ocDT(o.created_at)}</td>
      <td class="row-act" style="white-space:nowrap">
        <button class="icon-btn danger oc-del" data-id="${o.id}" title="${o.is_system?'Pekerjaan bawaan tidak dapat dihapus':'Hapus'}" ${o.is_system?'disabled style="opacity:.35; cursor:not-allowed"':(!hasPerm('manage_master_data')?'disabled':'')}>${IC.trash}</button>
        <button class="icon-btn oc-edit" data-id="${o.id}" title="Ubah" ${hasPerm('manage_master_data')?'':'disabled'}>${IC.edit}</button>
      </td>
    </tr>`;}).join('') : `<tr><td colspan="6" style="text-align:center; padding:30px; color:var(--muted)">Belum ada data pekerjaan.</td></tr>`;
  $('#ocInfo').textContent = rows.length
    ? `Menampilkan ${start+1} sampai ${Math.min(start+st.per, rows.length)} dari ${rows.length} entri` : 'Tidak ada entri';
  const pages = Math.max(1, Math.ceil(rows.length/st.per));
  $('#ocPag').innerHTML = `
    <button class="pg" ${st.page<=1?'disabled':''} data-p="${st.page-1}">Sebelumnya</button>
    ${Array.from({length:pages},(_,i)=>`<button class="pg ${st.page===i+1?'on':''}" data-p="${i+1}">${i+1}</button>`).join('')}
    <button class="pg" ${st.page>=pages?'disabled':''} data-p="${st.page+1}">Selanjutnya</button>`;
  $$('#ocPag .pg').forEach(x=>x.addEventListener('click', ()=>{ if(!x.disabled){ st.page=+x.dataset.p; drawOccupations(); } }));
  // TAUTAN ke Database Anggota dengan filter pekerjaan terpasang
  $$('.oc-link').forEach(a=>a.addEventListener('click', ev=>{
    ev.preventDefault();
    S.tbl = S.tbl || {};
    S.tbl.occ = a.dataset.occ;
    location.hash = '#/anggota';
  }));
  $$('.oc-edit').forEach(x=>x.addEventListener('click', ()=>openOccupationForm(occList().find(o=>o.id===+x.dataset.id))));
  $$('.oc-del').forEach(x=>x.addEventListener('click', async ()=>{
    if(x.disabled) return;
    const o = occList().find(y=>y.id===+x.dataset.id);
    const n = ocCount(o.name);
    if(n){ Swal.fire(`Pekerjaan "${o.name}" masih dipakai ${n} anggota dan tidak dapat dihapus.\nUbah pekerjaan anggota terkait terlebih dahulu.`); return; }
    if(!confirm(`Hapus pekerjaan "${o.name}"?`)) return;
    try{ await apiCall(`/api/occupations/${o.id}`,'DELETE'); }catch(e){}
    S.data.occupations = occList().filter(y=>y.id!==o.id);
    logAudit({table:'occupations', module:'Data Pekerjaan', activity:'DELETE', record_id:o.id, label:o.name});
    toast('Pekerjaan dihapus'); drawOccupations();
  }));
}
function openOccupationForm(item){
  if (!hasPerm('manage_master_data')) {
    Swal.fire('Anda tidak memiliki izin untuk mengelola data pekerjaan.');
    return;
  }
  const isNew = !item;
  const nextCode = () => {
    const nums = occList().map(o=>+String(o.code||'').replace(/\D/g,'')).filter(n=>!isNaN(n));
    return 'KERJA-' + String(Math.max(0,...nums)+1).padStart(2,'0');
  };
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="${isNew?'Tambah':'Ubah'} data pekerjaan">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">KRJ</div>
        <div><h2>${isNew?'Tambah Pekerjaan':'Ubah Pekerjaan'}</h2>
          <div class="mh-sub">Menjadi pilihan field Pekerjaan pada Database Anggota</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="f-item">
          <label class="set-lbl">Kode <span class="req">*</span></label>
          <input id="ocCode" value="${esc(item?(item.code||''):nextCode())}" placeholder="mis. KERJA-11" maxlength="20">
        </div>
        <div class="f-item">
          <label class="set-lbl">Nama Pekerjaan <span class="req">*</span></label>
          <input id="ocName" value="${esc(item?item.name:'')}" placeholder="mis. Guru" maxlength="120">
          ${item&&item.is_system?'<span class="muted" style="font-size:11px">Ini pekerjaan bawaan. Kode, nama & keterangan boleh disesuaikan, tetapi tidak dapat dihapus.</span>':''}
        </div>
        <div class="f-item">
          <label class="set-lbl">Keterangan</label>
          <textarea id="ocNotes" rows="2" placeholder="Keterangan singkat (opsional)">${esc(item?(item.notes||''):'')}</textarea>
        </div>
        <div class="f-item">
          <label class="set-lbl" style="display:flex; align-items:center; gap:8px; cursor:pointer">
            <input type="checkbox" id="ocActive" ${!item || item.active!==false?'checked':''} style="width:auto"> Aktif (tampil sebagai pilihan pada form anggota)
          </label>
        </div>
      </div>
      <div class="modal-foot">
        <span style="flex:1"></span>
        <button class="btn btn-ghost" id="ocCancel">Batal</button>
        <button class="btn btn-blue" id="ocSave">${isNew?'Tambah':'Simpan'}</button>
      </div>
    </div>`);
  box.el.querySelector('#ocCancel').addEventListener('click', box.close);
  box.el.querySelector('#ocSave').addEventListener('click', async ()=>{
    const code = box.el.querySelector('#ocCode').value.trim();
    const name = box.el.querySelector('#ocName').value.trim();
    const notes = box.el.querySelector('#ocNotes').value.trim() || null;
    const active = box.el.querySelector('#ocActive').checked;
    if(!code){ Swal.fire('Kode wajib diisi.'); return; }
    if(!name){ Swal.fire('Nama pekerjaan wajib diisi.'); return; }
    const dupC = occList().some(o=>(o.code||'').toLowerCase()===code.toLowerCase() && (!item || o.id!==item.id));
    if(dupC){ Swal.fire('Kode itu sudah dipakai.'); return; }
    const dupN = occList().some(o=>o.name.toLowerCase()===name.toLowerCase() && (!item || o.id!==item.id));
    if(dupN){ Swal.fire('Nama pekerjaan itu sudah ada.'); return; }
    const now = new Date().toISOString();
    if(isNew){
      const rec = {id: Math.max(0,...occList().map(o=>o.id||0))+1, code, name, notes, active, is_system:false, created_at:now, updated_at:now};
      occList().push(rec);
      try{ await apiCall('/api/occupations','POST',{code, name, notes, active}); }catch(e){}
      logAudit({table:'occupations', module:'Data Pekerjaan', activity:'CREATE', record_id:rec.id, label:name});
    } else {
      const oldName = item.name;
      item.code = code; item.name = name; item.notes = notes; item.active = active; item.updated_at = now;
      // rename ikut memperbarui anggota yang memakai pekerjaan lama
      if(oldName !== name){
        (S.data.members||[]).forEach(m=>{ if(m.occ===oldName) m.occ = name; });
        (S.members||[]).forEach(m=>{ if(m.occ===oldName) m.occ = name; });
      }
      try{ await apiCall(`/api/occupations/${item.id}`,'PUT',{code, name, notes, active}); }catch(e){}
      logAudit({table:'occupations', module:'Data Pekerjaan', activity:'UPDATE', record_id:item.id, label:name});
    }
    box.close(); toast(isNew?'Pekerjaan ditambahkan':'Pekerjaan diperbarui'); drawOccupations();
  });
}
function exportOccupationsExcel(){
  if(!libsReady('xlsx')) return;
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(ocRows().map(o=>({
    'Kode':o.code||'', 'Nama Pekerjaan':o.name, 'Keterangan':o.notes||'',
    'Status':o.active!==false?'Aktif':'Nonaktif', 'Jumlah Anggota':ocCount(o.name),
    'Bawaan':o.is_system?'Ya':'Tidak', 'Dibuat':ocDT(o.created_at),
  }))), 'Daftar Pekerjaan');
  XLSX.writeFile(wb, `ecclivion-data-pekerjaan-${today8()}.xlsx`);
  logAudit({table:'occupations', module:'Data Pekerjaan', activity:'EXPORT', label:'Export Excel'});
  toast('Excel data pekerjaan diunduh');
}
function exportOccupationsPdf(){
  if(!libsReady('pdf')) return;
  const doc = new window.jspdf.jsPDF({unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Daftar Pekerjaan', `${SET().org_name||''} · ${TODAY.toLocaleDateString('id-ID')}`);
  doc.autoTable(Object.assign({}, AT, {startY:y,
    head:[['Kode','Nama Pekerjaan','Keterangan','Status','Jml Anggota']],
    body:ocRows().map(o=>[o.code||'', o.name, o.notes||'', o.active!==false?'Aktif':'Nonaktif', ocCount(o.name)]),
    columnStyles:{4:{halign:'center'}}}));
  pdfFooter(doc);
  doc.save(`ecclivion-data-pekerjaan-${today8()}.pdf`);
  logAudit({table:'occupations', module:'Data Pekerjaan', activity:'EXPORT', label:'Export PDF'});
  toast('PDF data pekerjaan diunduh');
}

/* ============================================================
   CHART OF ACCOUNTS
   ============================================================ */
const COA_TYPES = ['Aset','Liabilitas','Aset Netto','Pendapatan','Beban'];
const apiCoaAdd    = a => apiCall('/api/accounts','POST',a);
const apiCoaSave   = a => apiCall(`/api/accounts/${encodeURIComponent(a.code)}`,'PUT',a);
const apiCoaDelete = c => apiCall(`/api/accounts/${encodeURIComponent(c)}`,'DELETE');
const apiCoaUsage  = c => apiCall(`/api/accounts/${encodeURIComponent(c)}/usage`,'GET');
