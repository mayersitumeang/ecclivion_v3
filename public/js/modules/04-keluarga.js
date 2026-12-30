/* Ecclivion — 04-keluarga.js
   Keluarga & Pelayanan
   Bagian dari app.js yang dipecah per modul. Urutan pemuatan
   ditentukan di index.html dan tidak boleh diubah. */
"use strict";
/* ============================================================
   KELUARGA & PELAYANAN
   ============================================================ */
function openMemberPicker(title, sub, cb){
  const box = modal(`
    <div class="modal sm" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="modal-head">
        <div class="avatar-l">${IC.search}</div>
        <div><h2>${esc(title)}</h2><div class="mh-sub">${esc(sub)}</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="f-item wide"><label for="f_pick">Nama / Nomor Anggota</label>
          <input id="f_pick" name="pick" list="pickList" placeholder="Ketik nama untuk mencari…" autocomplete="off">
          ${memberDatalist('pickList')}
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" id="cancelBtn">Batal</button>
        <button class="btn btn-blue" id="pickBtn">Lanjut</button>
      </div>
    </div>`);
  box.el.querySelector('#f_pick').focus();
  const go = ()=>{
    const m = parseLinked(box.el.querySelector('[name="pick"]').value);
    if(!m){ Swal.fire('Pilih anggota dari daftar (ketik nama lalu pilih salah satu saran).'); return; }
    box.close(); cb(m);
  };
  box.el.querySelector('#pickBtn').addEventListener('click', go);
  box.el.querySelector('#f_pick').addEventListener('keydown', e=>{ if(e.key==='Enter') go(); });
  box.el.querySelector('#cancelBtn').addEventListener('click', box.close);
}

const BPJ_TYPES = ['Majelis','Komisi','Team','PokJa','Panitia','Badan','Seksi','Lainnya'];
const DEPT_STATUS = ['Aktif','Non Aktif'];
const deptAktChip = s => (s==='Non Aktif')
  ? '<span class="chip flat" style="background:#F0E2E2;color:#B23A3A">Non Aktif</span>'
  : '<span class="chip up">Aktif</span>';
const deptUsage = id => (S.data.ministry||[]).filter(x=>x.department_id===id).length;

function renderDepartments(){
  const all = S.data.departments||[];
  const bidangs = all.filter(d=>(d.level||'bidang')==='bidang')
    .sort((a,b)=>String(a.kode_unit||'').localeCompare(String(b.kode_unit||'')));
  const bpjOf = pid => all.filter(d=>d.level==='bpj' && d.parent_id===pid)
    .sort((a,b)=>String(a.kode_unit||'').localeCompare(String(b.kode_unit||'')));
  $('#content').innerHTML = `
    <div class="card table-card">
      <div class="table-tools" style="padding:18px 18px 12px; display:flex; align-items:center; gap:12px">
        <div style="flex:1">
          <h3>Bidang &amp; Departemen</h3>
          <div class="card-sub">Struktur unit pelayanan — Bidang/Departemen (induk) dan Badan Pelayanan Jemaat: Komisi, Team, PokJa, Panitia, dll.</div>
        </div>
        <button class="btn btn-ghost btn-sm" id="deptXls" title="Unduh struktur ke Excel (ExcelJS, dengan logo)">${IC.download} Excel</button>
        <button class="btn btn-ghost btn-sm" id="deptPdf" title="Unduh struktur ke PDF">${IC.download} PDF</button>
        <button class="btn btn-gold" id="deptAdd" ${hasPerm('manage_department')?'':'disabled'}>${IC.plus} Tambah Bidang/Departemen</button>
      </div>
      <div style="padding:0 18px 18px">
        ${bidangs.length ? bidangs.map(b=>`
          <div class="dept-block">
            <div class="dept-head">
              <div class="dept-head-main">
                <span class="dept-kode">${esc(b.kode_unit||'—')}</span>
                <span class="dept-name">${esc(b.name)}</span>
                ${deptAktChip(b.status)}
              </div>
              <div class="dept-head-act">
                <button class="btn btn-ghost btn-sm dept-add-bpj" data-id="${b.id}" ${hasPerm('manage_department')?'':'disabled'}>${IC.plus} Badan Pelayanan Jemaat</button>
                <button class="icon-btn dept-edit" data-id="${b.id}" title="Ubah" ${hasPerm('manage_department')?'':'disabled'}>${IC.edit}</button>
                <button class="icon-btn danger dept-del" data-id="${b.id}" title="Hapus" ${hasPerm('manage_department')?'':'disabled'}>✕</button>
              </div>
            </div>
            ${b.keterangan?`<div class="dept-ket">${esc(b.keterangan)}</div>`:''}
            <div class="table-wrap"><table class="data">
              <thead><tr>
                <th style="width:96px">Kode Unit</th><th style="width:110px">Jenis</th>
                <th style="width:230px">Nama Badan Pelayanan Jemaat</th><th>Keterangan</th>
                <th style="width:96px">Status</th><th style="width:90px"></th>
              </tr></thead>
              <tbody>${bpjOf(b.id).length ? bpjOf(b.id).map(c=>`
                <tr>
                  <td class="muted" style="font-weight:700">${esc(c.kode_unit||'—')}</td>
                  <td><span class="chip flat">${esc(c.bpj_type||'—')}</span></td>
                  <td><b>${esc(c.name)}</b></td>
                  <td class="muted" style="font-size:12px">${esc(c.keterangan||'—')}</td>
                  <td>${deptAktChip(c.status)}</td>
                  <td class="row-act" style="text-align:right">
                    <button class="icon-btn dept-edit" data-id="${c.id}" title="Ubah" ${hasPerm('manage_department')?'':'disabled'}>${IC.edit}</button>
                    <button class="icon-btn danger dept-del" data-id="${c.id}" title="Hapus" ${hasPerm('manage_department')?'':'disabled'}>✕</button>
                  </td>
                </tr>`).join('') : `<tr><td colspan="6" style="text-align:center;padding:14px;color:var(--muted)">Belum ada Badan Pelayanan Jemaat pada bidang ini.</td></tr>`}
              </tbody></table></div>
          </div>`).join('') : `<div class="empty-note" style="margin-top:12px">Belum ada data. Klik <b>Tambah Bidang/Departemen</b> untuk memulai.</div>`}
      </div>
    </div>`;
  $('#deptAdd').addEventListener('click', (e)=>{ if(!hasPerm('manage_department') || e.currentTarget.disabled) return; openDeptUnitForm(null, 'bidang', null); });
  $('#deptXls').addEventListener('click', exportDepartmentsXlsEJ);
  $('#deptPdf').addEventListener('click', exportDepartmentsPdf);
  $$('.dept-add-bpj').forEach(b=>b.addEventListener('click', ()=>openDeptUnitForm(null, 'bpj', +b.dataset.id)));
  $$('.dept-edit').forEach(b=>b.addEventListener('click', ()=>openDeptUnitForm(all.find(x=>x.id===+b.dataset.id))));
  $$('.dept-del').forEach(b=>b.addEventListener('click', ()=>deleteDeptUnit(all.find(x=>x.id===+b.dataset.id))));
}

function openDeptUnitForm(item, level, parentId){
  if (!hasPerm('manage_department')) {
    Swal.fire('Anda tidak memiliki izin untuk mengelola bidang/departemen.');
    return;
  }
  const isNew = !item;
  const lvl = item ? (item.level||'bidang') : (level||'bidang');
  const isBpj = lvl==='bpj';
  const bidangs = (S.data.departments||[]).filter(d=>(d.level||'bidang')==='bidang');
  const v = item || {id: Math.max(0, ...(S.data.departments||[]).map(d=>d.id||0)) + 1,
    kode_unit:'', name:'', level:lvl, bpj_type:'Komisi', parent_id: parentId||null, keterangan:'', status:'Aktif'};
  const titleTxt = (isNew?'Tambah ':'Ubah ') + (isBpj?'Badan Pelayanan Jemaat':'Bidang / Departemen');
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="${esc(titleTxt)}" style="max-width:580px">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">${isBpj?'BPJ':'BID'}</div>
        <div><h2>${esc(titleTxt)}</h2><div class="mh-sub">Struktur unit pelayanan gereja</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="form-grid" style="grid-template-columns:1fr 1fr; gap:16px 18px">
          ${isBpj?`
          <div class="f-item"><label for="d_parent">Induk Bidang / Departemen <span class="req">*</span></label>
            <select id="d_parent"><option value="">-- Pilih Bidang / Departemen --</option>
              ${bidangs.map(b=>`<option value="${b.id}" ${v.parent_id===b.id?'selected':''}>${esc(b.kode_unit?b.kode_unit+' — ':'')}${esc(b.name)}</option>`).join('')}</select></div>
          <div class="f-item"><label for="d_type">Jenis Badan Pelayanan Jemaat <span class="req">*</span></label>
            <select id="d_type">${BPJ_TYPES.map(t=>`<option ${v.bpj_type===t?'selected':''}>${t}</option>`).join('')}</select></div>`:''}
          <div class="f-item"><label for="d_kode">Kode Unit (4 digit) <span class="req">*</span></label>
            <input id="d_kode" value="${esc(v.kode_unit||'')}" maxlength="4" inputmode="numeric" placeholder="mis. 1000"></div>
          <div class="f-item"><label for="d_name">Nama ${isBpj?'Badan Pelayanan Jemaat':'Bidang / Departemen'} <span class="req">*</span></label>
            <input id="d_name" value="${esc(v.name||'')}" placeholder="Nama unit"></div>
          <div class="f-item"><label for="d_status">Status</label>
            <select id="d_status">${DEPT_STATUS.map(s=>`<option ${(v.status||'Aktif')===s?'selected':''}>${s}</option>`).join('')}</select></div>
          <div class="f-item" style="grid-column:1/-1"><label for="d_ket">Keterangan</label>
            <textarea id="d_ket" rows="3" placeholder="Uraian tugas / penjelasan unit…">${esc(v.keterangan||'')}</textarea></div>
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" id="cancelBtn">Batal</button>
        <button class="btn btn-gold" id="saveBtn">${isNew?'Simpan':'Simpan Perubahan'}</button>
      </div>
    </div>`);
  box.el.querySelector('#cancelBtn').addEventListener('click', box.close);
  box.el.querySelector('#saveBtn').addEventListener('click', async e=>{
    const kode = (box.el.querySelector('#d_kode').value||'').trim();
    const name = (box.el.querySelector('#d_name').value||'').trim();
    const status = box.el.querySelector('#d_status').value;
    const keterangan = (box.el.querySelector('#d_ket').value||'').trim() || null;
    const parent_id = isBpj ? (+box.el.querySelector('#d_parent').value || null) : null;
    const bpj_type = isBpj ? box.el.querySelector('#d_type').value : null;
    if(!/^\d{4}$/.test(kode)){ Swal.fire('Kode Unit harus tepat 4 digit angka.'); return; }
    if(!name){ Swal.fire('Nama wajib diisi.'); return; }
    if(isBpj && !parent_id){ Swal.fire('Induk Bidang / Departemen wajib dipilih.'); return; }
    if((S.data.departments||[]).some(d=>String(d.kode_unit)===kode && d.id!==v.id)){ Swal.fire(`Kode Unit ${kode} sudah dipakai unit lain.`); return; }
    const rec = { id:v.id, kode_unit:kode, name, level:lvl, bpj_type, parent_id, keterangan, status };
    e.target.disabled = true;
    try{
      if(isNew){ await apiLookupAdd('departments', rec); (S.data.departments ||= []).push(rec); }
      else { await apiLookupSave('departments', rec); Object.assign(item, rec); }
      toast(isNew ? 'Unit tersimpan' : 'Perubahan tersimpan');
      box.close(); renderDepartments();
    }catch(err){ e.target.disabled=false; Swal.fire(err.message); }
  });
}

async function deleteDeptUnit(item){
  if(!item) return;
  const all = S.data.departments||[];
  const children = all.filter(d=>d.level==='bpj' && d.parent_id===item.id);
  const isBidang = (item.level||'bidang')==='bidang';
  const used = deptUsage(item.id) + children.reduce((s,c)=>s+deptUsage(c.id),0);
  if(used){ if(!confirm(`Unit ini (atau Badan Pelayanan Jemaat di bawahnya) masih dipakai pada ${used} data pelayanan. Tetap hapus? Data pelayanan terkait perlu diperbarui.`)) return; }
  const msg = isBidang && children.length
    ? `Hapus "${item.name}" beserta ${children.length} Badan Pelayanan Jemaat di bawahnya?`
    : `Hapus "${item.name}"?`;
  if(!confirm(msg)) return;
  /* Anak dihapus lebih dahulu, baru induknya — server menolak menghapus
     bidang yang masih menaungi Badan Pelayanan Jemaat. */
  const ids = [...(isBidang ? children.map(c=>c.id) : []), item.id];
  const gagal = [];
  for(const id of ids){
    try{ await apiLookupDelete('departments', id); }
    catch(e){ gagal.push({ id, nama:(all.find(x=>x.id===id)||{}).name || id, sebab:e.message }); }
  }
  const terhapus = ids.filter(id=>!gagal.some(g=>g.id===id));
  S.data.departments = all.filter(d=>!terhapus.includes(d.id));
  renderDepartments();
  if(gagal.length){
    Swal.fire({icon:'warning', title:'Sebagian Unit Tidak Terhapus',
      html:gagal.map(g=>`<b>${esc(g.nama)}</b><br><span style="font-size:12px">${esc(g.sebab)}</span>`).join('<br><br>')});
  } else toast(isBidang && children.length
    ? `${ids.length} unit dihapus (${item.name} beserta unit di bawahnya)`
    : 'Data dihapus');
}
/* ---------- Export struktur Bidang & Departemen ---------- */
function departmentExportRows(){
  const all = S.data.departments||[];
  const bidangs = all.filter(d=>(d.level||'bidang')==='bidang').sort((a,b)=>String(a.kode_unit||'').localeCompare(String(b.kode_unit||'')));
  const bpjOf = pid => all.filter(d=>d.level==='bpj' && d.parent_id===pid).sort((a,b)=>String(a.kode_unit||'').localeCompare(String(b.kode_unit||'')));
  const rows = []; let n = 0;
  bidangs.forEach(b=>{
    rows.push([++n, b.kode_unit||'-', 'Bidang/Departemen', b.name||'-', '-', b.keterangan||'-', b.status||'Aktif']);
    bpjOf(b.id).forEach(c=>{
      rows.push([++n, c.kode_unit||'-', c.bpj_type||'BPJ', c.name||'-', b.name||'-', c.keterangan||'-', c.status||'Aktif']);
    });
  });
  return rows;
}
async function exportDepartmentsXlsEJ(){
  if(typeof ExcelJS==='undefined'){ Swal.fire('Library ExcelJS tidak tersedia.'); return; }
  try{
    const rows = departmentExportRows();
    const all = S.data.departments||[];
    await excelJsUnduh({
      filename:'ecclivion-bidang-departemen.xlsx', sheetName:'Bidang & Departemen',
      title:'Struktur Bidang & Departemen', subtitle:'Bidang/Departemen dan Badan Pelayanan Jemaat',
      info:[['Jumlah Bidang/Departemen', String(all.filter(d=>(d.level||'bidang')==='bidang').length)],
        ['Jumlah Badan Pelayanan Jemaat', String(all.filter(d=>d.level==='bpj').length)],
        ['Total Unit', String(all.length)]],
      headers:['No','Kode Unit','Tingkat / Jenis','Nama Unit','Induk Bidang/Departemen','Keterangan','Status'],
      rows, colWidths:[6,12,20,34,30,44,12]
    });
    toast('Excel struktur berhasil diunduh (dengan logo)');
  }catch(e){ Swal.fire('Gagal membuat Excel: '+(e&&e.message||e)); }
}
function exportDepartmentsPdf(){
  if(!libsReady('pdf')) return;
  const doc = new window.jspdf.jsPDF({unit:'pt', format:'a4', orientation:'landscape'});
  const all = S.data.departments||[];
  let y = pdfHeader(doc, 'Struktur Bidang & Departemen',
    `${all.filter(d=>(d.level||'bidang')==='bidang').length} Bidang/Departemen · ${all.filter(d=>d.level==='bpj').length} Badan Pelayanan Jemaat`);
  doc.autoTable(Object.assign({}, AT, {
    startY:y, head:[['No','Kode Unit','Tingkat / Jenis','Nama Unit','Induk','Keterangan','Status']],
    body: departmentExportRows(),
    columnStyles:{0:{cellWidth:26,halign:'center'},1:{cellWidth:56,halign:'center'},2:{cellWidth:96},3:{cellWidth:150},4:{cellWidth:120},5:{cellWidth:'auto'},6:{cellWidth:60,halign:'center'}}
  }));
  pdfFooter(doc);
  doc.save('ecclivion-bidang-departemen.pdf');
  toast('PDF struktur berhasil diunduh');
}

function renderTitles(){
  renderLookup({
    kind:'titles', list:()=>S.data.titles,
    title:'Jabatan', sub:'Jabatan pelayanan — menjadi pilihan pada form Data Pelayanan',
    idLabel:'Kode', nameLabel:'Nama Jabatan', addLabel:'Tambah Jabatan',
    nextId:()=> Math.max(0,...S.data.titles.map(t=>t.id)) + 1
  });
}

function renderLookup(cfg){
  const canManage = hasPerm(cfg.kind==='departments' ? 'manage_department' : 'manage_position');
  const usage = id => (S.data.ministry||[]).filter(x=>
    cfg.kind==='departments' ? x.department_id===id : x.title_id===id).length;
  const rows = cfg.list().slice().sort((a,b)=>a.id-b.id);
  $('#content').innerHTML = `
    <div class="card table-card">
      <div class="table-tools" style="padding:18px 18px 12px; display:flex; align-items:center; gap:12px">
        <div style="flex:1">
          <h3>${esc(cfg.title)}</h3>
          <div class="card-sub">${esc(cfg.sub)}</div>
        </div>
        <button class="btn btn-gold" id="lkAdd" ${canManage?'':'disabled'}>${IC.plus} ${esc(cfg.addLabel)}</button>
      </div>
      <div class="table-wrap"><table class="data">
        <thead><tr><th style="width:90px">${esc(cfg.idLabel)}</th><th>${esc(cfg.nameLabel)}</th><th style="width:170px">Dipakai pada Pelayanan</th><th style="width:110px"></th></tr></thead>
        <tbody>${rows.length ? rows.map(r=>`
          <tr>
            <td class="muted">${r.id}</td>
            <td><b>${esc(r.name)}</b></td>
            <td>${usage(r.id) ? `${usage(r.id)} penempatan` : '<span class="muted">—</span>'}</td>
            <td class="row-act" style="text-align:right">
              <button class="icon-btn lk-edit" data-id="${r.id}" title="Ubah" aria-label="Ubah" ${canManage?'':'disabled'}>${IC.edit}</button>
              <button class="icon-btn danger lk-del" data-id="${r.id}" title="Hapus" aria-label="Hapus" ${canManage?'':'disabled'}>✕</button>
            </td>
          </tr>`).join('') : `<tr><td colspan="4" style="text-align:center;padding:34px;color:var(--muted)">Belum ada data.</td></tr>`}
        </tbody></table></div>
    </div>`;
  $('#lkAdd').addEventListener('click', (e)=>{ if(!canManage || e.currentTarget.disabled) return; openLookupForm(cfg, null); });
  $$('.lk-edit').forEach(b=>b.addEventListener('click', ()=>{
    openLookupForm(cfg, cfg.list().find(x=>x.id===+b.dataset.id));
  }));
  $$('.lk-del').forEach(b=>b.addEventListener('click', async ()=>{
    const id=+b.dataset.id, item=cfg.list().find(x=>x.id===id);
    if(usage(id)){ Swal.fire(`"${item.name}" masih dipakai pada ${usage(id)} data pelayanan dan tidak dapat dihapus. Hapus atau ubah data pelayanan terkait terlebih dahulu.`); return; }
    if(!confirm(`Hapus "${item.name}"?`)) return;
    try{
      await apiLookupDelete(cfg.kind, id);
      const arr=cfg.list(); arr.splice(arr.findIndex(x=>x.id===id),1);
      toast('Data dihapus'); renderLookup(cfg);
    }catch(err){ Swal.fire(err.message); }
  }));
}

function openLookupForm(cfg, item){
  const canManage = hasPerm(cfg.kind==='departments' ? 'manage_department' : 'manage_position');
  if (!canManage) {
    Swal.fire(`Anda tidak memiliki izin untuk mengelola ${cfg.title}.`);
    return;
  }
  const isNew = !item;
  const v = item || {id:cfg.nextId(), name:''};
  const box = modal(`
    <div class="modal sm" role="dialog" aria-modal="true" aria-label="${isNew?'Tambah':'Ubah'} ${esc(cfg.title)}">
      <div class="modal-head">
        <div class="avatar-l">${isNew?'+':esc(String(v.id))}</div>
        <div><h2>${isNew?cfg.addLabel:'Ubah '+cfg.title}</h2>
        <div class="mh-sub">${esc(cfg.title)}</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="form-grid">
          ${fInput('id', cfg.idLabel+' *', v.id, 'number')}
          ${fInput('name', cfg.nameLabel+' *', v.name)}
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" id="cancelBtn">Batal</button>
        <button class="btn btn-gold" id="saveBtn">${isNew?'Simpan':'Simpan Perubahan'}</button>
      </div>
    </div>`);
  if(!isNew) box.el.querySelector('[name="id"]').disabled = true;
  box.el.querySelector('#cancelBtn').addEventListener('click', box.close);
  box.el.querySelector('#saveBtn').addEventListener('click', async e=>{
    const id = +box.el.querySelector('[name="id"]').value;
    const name = box.el.querySelector('[name="name"]').value.trim();
    if(!id || !name){ Swal.fire('Kode dan nama wajib diisi.'); return; }
    if(isNew && cfg.list().some(x=>x.id===id)){ Swal.fire(`Kode ${id} sudah dipakai.`); return; }
    e.target.disabled = true;
    try{
      if(isNew){ await apiLookupAdd(cfg.kind, {id, name}); cfg.list().push({id, name}); }
      else { await apiLookupSave(cfg.kind, {id:item.id, name}); item.name = name; }
      toast(isNew ? 'Data tersimpan' : 'Perubahan tersimpan');
      box.close(); renderLookup(cfg);
    }catch(err){ e.target.disabled=false; Swal.fire(err.message); }
  });
}
