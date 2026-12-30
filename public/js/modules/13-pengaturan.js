/* Ecclivion — 13-pengaturan.js
   Setting pengguna, user, role, permission, audit, backup
   Bagian dari app.js yang dipecah per modul. Urutan pemuatan
   ditentukan di index.html dan tidak boleh diubah. */
"use strict";
/* ============================================================
   PENGATURAN — SETTING PENGGUNA (identitas, konfigurasi, tanda tangan)
   ============================================================ */
const apiSetSave = s => apiCall('/api/settings','PUT',s);
const apiSigAdd  = r => apiCall('/api/signatures','POST',r);
const apiSigSave = r => apiCall(`/api/signatures/${r.id}`,'PUT',r);
const apiSigDel  = id => apiCall(`/api/signatures/${id}`,'DELETE');
const SESSION_OPTS = [15,30,60,120];
const sigList = () => S.data.signatures || (S.data.signatures = []);
const fmtDT = v => { if(!v) return '—'; const d=new Date(v);
  return isNaN(d) ? String(v) : `${fmtD(isoDate(d))} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`; };

function renderUserSettings(){
  S.set = S.set || {tab:'pengguna', q:'', per:10, page:1};
  const st = S.set;
  $('#content').innerHTML = `
    <div class="card" style="padding:0">
      <div class="set-tabs">
        <button class="set-tab ${st.tab==='pengguna'?'on':''}" data-tab="pengguna">${IC.gear} Setting Pengguna</button>
        <button class="set-tab ${st.tab==='ttd'?'on':''}" data-tab="ttd">${IC.badge} Tanda Tangan</button>
        <span style="flex:1"></span>
        <div style="display:flex; gap:8px; padding:10px 16px">
          <button class="btn btn-ghost btn-sm" id="setXls" style="border-color:#3CCB7F; color:#0E8A60">${IC.download} Export Excel</button>
          <button class="btn btn-ghost btn-sm" id="setPdf" style="border-color:#EF9C9C; color:#C23333">${IC.download} Cetak / PDF</button>
        </div>
      </div>
      <div id="setBody" style="padding:22px"></div>
    </div>`;
  $$('.set-tab').forEach(b=>b.addEventListener('click', ()=>{ st.tab=b.dataset.tab; renderUserSettings(); }));
  $('#setXls').addEventListener('click', exportSettingsExcel);
  $('#setPdf').addEventListener('click', exportSettingsPdf);
  if(st.tab==='pengguna') drawSettingsForm(); else drawSignatures();
}

/* ---------- Tab 1: Setting Pengguna ---------- */
function drawSettingsForm(){
  const s = SET();
  const canManageSettings = hasPerm('manage_settings');
  const disAttr = canManageSettings ? '' : 'disabled';
  const obPosted = (S.data.opening_balance||{}).status==='Posted';
  const logo = s.logo || window.ECCLIVION_LOGO || '';
  $('#setBody').innerHTML = `
    <div class="set-sect">${IC.church||IC.dept} Identitas & Kontak Organisasi</div>
    <div class="muted" style="font-size:12px; margin:-6px 0 14px">Kelola informasi identitas utama, logo, dan kontak resmi organisasi Anda.</div>
    <div class="set-logo-box">
      <div class="set-logo">${logo?`<img src="${esc(logo)}" alt="Logo organisasi">`:'<span class="muted" style="font-size:11px">Tanpa logo</span>'}</div>
      <div style="flex:1">
        <label class="set-lbl">Logo Organisasi</label>
        <input type="file" id="setLogo" accept="image/jpeg,image/png,image/webp" ${disAttr}>
        <div class="hint">Format yang didukung: <b>JPEG, PNG, WebP</b>. Maksimal <b>5 MB</b>.</div>
      </div>
    </div>
    ${!canManageSettings ? `<div class="pm-note" style="margin-bottom:14px">${IC.info||'ⓘ'} Anda hanya memiliki izin <b>view_settings</b>. Data bersifat read-only.</div>` : ''}
    <div class="form-grid" style="grid-template-columns:1fr 1fr 1fr; margin-top:16px">
      <div class="f-item"><label class="set-lbl">Kode Pengguna <span class="req">*</span></label>
        <input id="setCode" value="${esc(s.user_code||'')}" ${disAttr}></div>
      <div class="f-item" style="grid-column:span 2"><label class="set-lbl">Nama <span class="req">*</span></label>
        <input id="setName" value="${esc(s.org_name||'')}" ${disAttr}></div>
      <div class="f-item"><label class="set-lbl">Email <span class="req">*</span></label>
        <input id="setEmail" type="email" value="${esc(s.email||'')}" ${disAttr}></div>
      <div class="f-item"><label class="set-lbl">Telepon</label>
        <input id="setPhone" value="${esc(s.phone||'')}" ${disAttr}></div>
      <div class="f-item"><label class="set-lbl">Mobile <span class="req">*</span></label>
        <input id="setMobile" value="${esc(s.mobile||'')}" ${disAttr}></div>
      <div class="f-item" style="grid-column:span 3"><label class="set-lbl">Alamat <span class="req">*</span></label>
        <textarea id="setAddr" rows="3" ${disAttr}>${esc(s.address||'')}</textarea></div>
    </div>
    <div class="set-sect" style="margin-top:22px">${IC.calendar||IC.report} Konfigurasi Keuangan & Sistem</div>
    <div class="muted" style="font-size:12px; margin:-6px 0 14px">Atur periode awal pembukuan akuntansi dan parameter keamanan sesi sistem Anda.</div>
    <div class="form-grid" style="grid-template-columns:1fr 1fr 1fr">
      <div class="f-item"><label class="set-lbl">Bulan Awal Pembukuan</label>
        <select id="setFiscal" ${disAttr}>${MONTH_ID.map((m,i)=>`<option value="${i+1}" ${fiscalStartMonth()===i+1?'selected':''}>${m}</option>`).join('')}</select>
        <div class="hint">Periode pembukuan harus 12 bulan.</div></div>
      <div class="f-item"><label class="set-lbl">Bulan Akhir Pembukuan</label>
        <input id="setFiscalEnd" value="${MONTH_ID[fiscalEndMonth()-1]}" disabled>
        <div class="hint">Dihitung otomatis (tidak dapat diedit).</div></div>
      <div class="f-item"><label class="set-lbl">Tanggal Neraca Pembuka</label>
        <input type="date" id="setObDate" value="${esc(s.ob_date||'')}" ${(obPosted||!canManageSettings)?'disabled':''}>
        <div class="hint" style="${obPosted?'color:#B07800':''}">${obPosted
          ? '🔒 Tidak dapat diubah karena neraca pembuka sudah diposting.'
          : 'Tanggal transaksi pertama di sistem — semua transaksi tidak boleh mendahului tanggal ini.'}</div></div>
      <div class="f-item"><label class="set-lbl">Pengaturan Waktu Sesi Berakhir</label>
        <select id="setTimeout" ${disAttr}>${SESSION_OPTS.map(v=>`<option value="${v}" ${(+s.session_timeout||30)===v?'selected':''}>${v} Menit</option>`).join('')}</select>
        <div class="hint">Membatasi durasi tidak aktif sebelum otomatis logout.</div></div>
      <div class="f-item" style="grid-column:span 2"><label class="set-lbl">Tanggal Aktivasi Langganan</label>
        <input type="date" id="setAct" value="${esc(s.activation_date||'')}" disabled>
        <div class="hint">Hanya dapat diubah oleh Super Admin.</div></div>
    </div>
    <div style="display:flex; align-items:center; margin-top:20px; padding-top:16px; border-top:1px solid var(--line)">
      <span class="muted" style="font-size:12px"><span class="req">*</span> Wajib diisi</span>
      <span style="flex:1"></span>
      <button class="btn btn-ghost" id="setCancel">✕ Batal</button>
      <button class="btn btn-blue" id="setSave" style="margin-left:8px" ${disAttr}>${IC.save||''} Simpan Perubahan</button>
    </div>`;
  $('#setFiscal').addEventListener('change', e=>{
    const m = +e.target.value;
    $('#setFiscalEnd').value = MONTH_ID[((m+10)%12)];
  });
  if(canManageSettings){
    $('#setLogo').addEventListener('change', e=>{
      const f = e.target.files[0]; if(!f) return;
      if(!/^image\/(jpeg|png|webp)$/.test(f.type)){ Swal.fire('Format tidak didukung. Gunakan JPEG, PNG, atau WebP.'); e.target.value=''; return; }
      if(f.size > 5*1024*1024){ Swal.fire('Ukuran logo melebihi 5 MB.'); e.target.value=''; return; }
      const rd = new FileReader();
      rd.onload = () => { SET().logo = rd.result; toast('Logo dimuat — klik Simpan Perubahan'); drawSettingsForm(); };
      rd.readAsDataURL(f);
    });
  }
  $('#setCancel').addEventListener('click', ()=>{ location.hash = '#/dashboard'; });
  if(canManageSettings){
    $('#setSave').addEventListener('click', saveSettings);
  }
}

async function saveSettings(){
  if(!hasPerm('manage_settings')){
    Swal.fire('Anda tidak memiliki izin untuk mengubah pengaturan.'); return;
  }
  const s = SET();
  const code=$('#setCode').value.trim(), name=$('#setName').value.trim(),
        email=$('#setEmail').value.trim(), mobile=$('#setMobile').value.trim(),
        addr=$('#setAddr').value.trim();
  if(!code||!name||!email||!mobile||!addr){ Swal.fire('Kode Pengguna, Nama, Email, Mobile, dan Alamat wajib diisi.'); return; }
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){ Swal.fire('Format email tidak valid.'); return; }
  const setBefore = {...s};
  const obPosted = (S.data.opening_balance||{}).status==='Posted';
  const newOb = obPosted ? s.ob_date : ($('#setObDate').value || s.ob_date);
  const newFiscal = +$('#setFiscal').value;
  // Prosedur: perubahan tanggal neraca pembuka tidak boleh mengorbankan transaksi yang sudah ada
  if(!obPosted && newOb !== s.ob_date){
    /* Draft jurnal umum ikut diperiksa: bila tanggalnya berada sebelum tanggal
       neraca pembuka yang baru, draft itu tidak akan bisa diposting nantinya. */
    const draftAwal = (S.data.general_journals||[])
      .filter(g=>(g.status||'Posted')!=='Posted' && (g.date||'') < newOb);
    const early = generalJournalEntries().filter(e=>(e.date||'') < newOb).concat(draftAwal);
    if(early.length && !confirm(`Terdapat ${early.length} jurnal bertanggal sebelum ${fmtD(newOb)}.\nTanggal Neraca Pembuka adalah tanggal transaksi pertama di sistem — transaksi tersebut akan berada di luar periode. Lanjutkan?`)) return;
  }
  const changedFiscal = newFiscal !== fiscalStartMonth();
  Object.assign(s, {user_code:code, org_name:name, email, phone:$('#setPhone').value.trim(),
    mobile, address:addr, fiscal_start_month:newFiscal, ob_date:newOb,
    session_timeout:+$('#setTimeout').value});
  try{ await apiSetSave(s); }catch(e){}
  if(typeof startSessionTimer === 'function') startSessionTimer();
  logAudit({table:'org_settings', module:'Setting Pengguna', activity:'UPDATE',
    record_id:s.id||1, label:s.org_name,
    changes: auditDiff(setBefore, s, ['user_code','org_name','email','phone','mobile','address','fiscal_start_month','ob_date','session_timeout'])});
  /* Bila periode pembukuan berubah, seluruh pilihan Tahun yang sedang aktif
     dinormalkan ke format label yang baru agar tidak ada menu yang tertinggal. */
  if(changedFiscal) normalizeFiscalState();
  toast(changedFiscal
    ? `Pengaturan tersimpan — periode pembukuan kini ${MONTH_ID[newFiscal-1]}–${MONTH_ID[fiscalEndMonth()-1]}`
    : 'Pengaturan tersimpan');
  location.hash = '#/dashboard';   // keluar & tutup menu Setting Pengguna
}

/* ---------- Tab 2: Tanda Tangan ---------- */
function sigRows(){
  const q = S.set.q.trim().toLowerCase();
  return sigList().filter(r=>!q || `${r.signer_name} ${r.position}`.toLowerCase().includes(q));
}
function drawSignatures(){
  const st = S.set;
  $('#setBody').innerHTML = `
    <div style="display:flex; align-items:center; margin-bottom:14px">
      <h3 style="margin:0; font-size:15px; color:var(--navy)">Daftar Tanda Tangan</h3>
      <span style="flex:1"></span>
      <button class="btn btn-blue btn-sm" id="sigAdd" ${canManageSettings?'':'disabled'}>${IC.plus} Tambah Tanda Tangan</button>
    </div>
    <div class="table-bar">
      <span class="muted" style="font-size:12.5px">Tampilkan
        <select class="mini" id="sigPer">${[10,25,50].map(n=>`<option ${st.per===n?'selected':''}>${n}</option>`).join('')}</select> entri</span>
      <span class="bar-spacer"></span>
      <span class="muted" style="font-size:12.5px; margin-right:8px">Cari:</span>
      <input id="sigQ" class="search" placeholder="kata kunci pencarian" value="${esc(st.q)}">
    </div>
    <div class="table-wrap">
      <table class="data">
        <thead><tr>
          <th style="width:110px">Tanda Tangan</th><th>Nama Penanda Tangan</th><th>Jabatan</th>
          <th style="white-space:nowrap">Dibuat</th><th style="white-space:nowrap">Diperbarui</th>
          <th style="width:80px; text-align:center">Aksi</th>
        </tr></thead>
        <tbody id="sigBody"></tbody>
      </table>
    </div>
    <div class="table-foot"><span id="sigInfo"></span></div>`;
  $('#sigAdd').addEventListener('click', ()=>openSignatureForm(null));
  $('#sigPer').addEventListener('change', e=>{ st.per=+e.target.value; st.page=1; drawSigTable(); });
  $('#sigQ').addEventListener('input', e=>{ st.q=e.target.value; st.page=1; drawSigTable(); });
  drawSigTable();
}
function drawSigTable(){
  const st = S.set, rows = sigRows();
  const start = (st.page-1)*st.per, page = rows.slice(start, start+st.per);
  $('#sigBody').innerHTML = page.length ? page.map(r=>`
    <tr>
      <td>${r.image
        ? `<img src="${esc(r.image)}" alt="Tanda tangan ${esc(r.signer_name)}" class="sig-img">`
        : `<div class="sig-img sig-empty">✍️</div>`}</td>
      <td style="font-weight:600">${esc(r.signer_name)}</td>
      <td class="muted">${esc(r.position)}</td>
      <td class="muted" style="white-space:nowrap; font-size:12px">${fmtDT(r.created_at)}</td>
      <td class="muted" style="white-space:nowrap; font-size:12px">${fmtDT(r.updated_at)}</td>
      <td style="text-align:center">
        <button class="icon-btn danger sig-del" data-id="${r.id}" title="Hapus" ${canManageSettings?'':'disabled'}>${IC.trash}</button>
        <button class="icon-btn sig-edit" data-id="${r.id}" title="Ubah" ${canManageSettings?'':'disabled'}>${IC.edit}</button>
      </td>
    </tr>`).join('') : `<tr><td colspan="6" style="text-align:center;padding:30px;color:var(--muted)">Belum ada tanda tangan.</td></tr>`;
  $('#sigInfo').textContent = rows.length
    ? `Menampilkan ${start+1} sampai ${Math.min(start+st.per, rows.length)} dari ${rows.length} entri` : 'Tidak ada entri';
  $$('.sig-edit').forEach(b=>b.addEventListener('click', ()=>openSignatureForm(sigList().find(x=>x.id===+b.dataset.id))));
  $$('.sig-del').forEach(b=>b.addEventListener('click', async ()=>{
    const r = sigList().find(x=>x.id===+b.dataset.id);
    if(!confirm(`Hapus tanda tangan ${r.signer_name} (${r.position})?`)) return;
    try{ await apiSigDel(r.id); S.data.signatures = sigList().filter(x=>x.id!==r.id);
      toast('Tanda tangan dihapus'); drawSigTable(); }catch(e){ Swal.fire(e.message); }
  }));
}
function openSignatureForm(item){
  const isNew = !item;
  if(isNew && !hasPerm('manage_settings')){ Swal.fire('Anda tidak memiliki izin untuk mengelola tanda tangan.'); return; }
  const v = item || {signer_name:'', position:'', image:''};
  let img = v.image || '';
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="${isNew?'Tambah':'Ubah'} tanda tangan">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">TTD</div>
        <div><h2>${isNew?'Tambah Tanda Tangan':'Ubah Tanda Tangan'}</h2>
        <div class="mh-sub">Tanda tangan dipakai pada dokumen dan laporan resmi</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="form-grid" style="grid-template-columns:1fr 1fr">
          ${fInput('signer_name','Nama Penanda Tangan *', v.signer_name)}
          ${fInput('position','Jabatan *', v.position)}
        </div>
        <div class="f-item" style="margin-top:10px"><label>Gambar Tanda Tangan</label>
          <input type="file" id="sigFile" accept="image/jpeg,image/png,image/webp">
          <div class="hint">Format: JPEG, PNG, WebP. Maksimal 5 MB.</div></div>
        <div id="sigPrev" style="margin-top:10px">${img?`<img src="${esc(img)}" class="sig-img" style="width:120px;height:60px">`:''}</div>
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" id="sigCancel">Batal</button>
        <button class="btn btn-blue" id="sigSave" ${!hasPerm('manage_settings')?'disabled':''}>${isNew?'Simpan':'Simpan Perubahan'}</button>
      </div>
    </div>`);
  const f = n => box.el.querySelector(`[name="${n}"]`);
  box.el.querySelector('#sigFile').addEventListener('change', e=>{
    const file = e.target.files[0]; if(!file) return;
    if(!/^image\/(jpeg|png|webp)$/.test(file.type)){ Swal.fire('Format tidak didukung.'); e.target.value=''; return; }
    if(file.size > 5*1024*1024){ Swal.fire('Ukuran melebihi 5 MB.'); e.target.value=''; return; }
    const rd = new FileReader();
    rd.onload = ()=>{ img = rd.result;
      box.el.querySelector('#sigPrev').innerHTML = `<img src="${img}" class="sig-img" style="width:120px;height:60px">`; };
    rd.readAsDataURL(file);
  });
  box.el.querySelector('#sigCancel').addEventListener('click', box.close);
  box.el.querySelector('#sigSave').addEventListener('click', async e=>{
    if(!hasPerm('manage_settings')){ Swal.fire('Anda tidak memiliki izin untuk mengelola tanda tangan.'); return; }
    const name=f('signer_name').value.trim(), pos=f('position').value.trim();
    if(!name||!pos){ Swal.fire('Nama Penanda Tangan dan Jabatan wajib diisi.'); return; }
    e.target.disabled = true;
    const now = new Date().toISOString();
    try{
      if(isNew){
        const rec = {image:img, signer_name:name, position:pos};
        const r = await apiSigAdd(rec);
        rec.id = (r&&r.sig_id) || (Math.max(0,...sigList().map(x=>x.id||0))+1);
        rec.created_at = (r&&r.created_at) || now; rec.updated_at = (r&&r.updated_at) || now;
        sigList().push(rec);
      } else {
        const rec = {id:item.id, image:img, signer_name:name, position:pos};
        const r = await apiSigSave(rec);
        Object.assign(item, rec, {updated_at:(r&&r.updated_at)||now});
      }
      toast(isNew?'Tanda tangan tersimpan':'Perubahan tersimpan');
      box.close(); drawSigTable();
    }catch(err){ e.target.disabled=false; Swal.fire(err.message); }
  });
}

/* ---------- Export Setting Pengguna ---------- */
function exportSettingsExcel(){
  if(!libsReady('xlsx')) return;
  const s = SET();
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Field':'Kode Pengguna','Nilai':s.user_code||'-'},
    {'Field':'Nama','Nilai':s.org_name||'-'},
    {'Field':'Email','Nilai':s.email||'-'},
    {'Field':'Telepon','Nilai':s.phone||'-'},
    {'Field':'Mobile','Nilai':s.mobile||'-'},
    {'Field':'Alamat','Nilai':s.address||'-'},
    {'Field':'Bulan Awal Pembukuan','Nilai':MONTH_ID[fiscalStartMonth()-1]},
    {'Field':'Bulan Akhir Pembukuan','Nilai':MONTH_ID[fiscalEndMonth()-1]},
    {'Field':'Tanggal Neraca Pembuka','Nilai':s.ob_date||'-'},
    {'Field':'Status Neraca Pembuka','Nilai':(S.data.opening_balance||{}).status||'-'},
    {'Field':'Pengaturan Waktu Sesi Berakhir','Nilai':`${s.session_timeout||30} Menit`},
    {'Field':'Tanggal Aktivasi Langganan','Nilai':s.activation_date||'-'}
  ]), 'Setting Pengguna');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(
    sigList().length ? sigList().map((r,i)=>({'No':i+1, 'Nama Penanda Tangan':r.signer_name,
      'Jabatan':r.position, 'Dibuat':fmtDT(r.created_at), 'Diperbarui':fmtDT(r.updated_at),
      'Gambar':r.image?'Ada':'Tidak ada'}))
    : [{'Info':'Belum ada tanda tangan'}]), 'Tanda Tangan');
  XLSX.writeFile(wb, `ecclivion-setting-pengguna-${today8()}.xlsx`);
  toast('Excel setting pengguna berhasil diunduh');
}
function exportSettingsPdf(){
  if(!libsReady('pdf')) return;
  const s = SET();
  const doc = new window.jspdf.jsPDF({orientation:'portrait', unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Setting Pengguna',
    `${s.org_name||'-'} · Periode pembukuan ${MONTH_ID[fiscalStartMonth()-1]}–${MONTH_ID[fiscalEndMonth()-1]} · ${TODAY.toLocaleDateString('id-ID')}`);
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['Identitas & Kontak Organisasi','']],
    body: [['Kode Pengguna', s.user_code||'—'], ['Nama', s.org_name||'—'], ['Email', s.email||'—'],
      ['Telepon', s.phone||'—'], ['Mobile', s.mobile||'—'], ['Alamat', s.address||'—']],
    columnStyles:{0:{cellWidth:170, fontStyle:'bold'}}
  }));
  doc.autoTable(Object.assign({}, AT, {
    startY: doc.lastAutoTable.finalY + 14,
    head: [['Konfigurasi Keuangan & Sistem','']],
    body: [['Bulan Awal Pembukuan', MONTH_ID[fiscalStartMonth()-1]],
      ['Bulan Akhir Pembukuan', MONTH_ID[fiscalEndMonth()-1] + ' (dihitung otomatis)'],
      ['Tanggal Neraca Pembuka', fmtD(s.ob_date) + ((S.data.opening_balance||{}).status==='Posted'?' — terkunci (sudah diposting)':'')],
      ['Pengaturan Waktu Sesi Berakhir', `${s.session_timeout||30} Menit`],
      ['Tanggal Aktivasi Langganan', s.activation_date?fmtD(s.activation_date):'—']],
    columnStyles:{0:{cellWidth:170, fontStyle:'bold'}}
  }));
  doc.autoTable(Object.assign({}, AT, {
    startY: doc.lastAutoTable.finalY + 14,
    head: [['No','Nama Penanda Tangan','Jabatan','Dibuat','Diperbarui']],
    body: sigList().length ? sigList().map((r,i)=>[i+1, r.signer_name, r.position, fmtDT(r.created_at), fmtDT(r.updated_at)])
      : [['—','Belum ada tanda tangan','','','']],
    columnStyles:{0:{cellWidth:28}, 3:{cellWidth:100}, 4:{cellWidth:100}}
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-setting-pengguna-${today8()}.pdf`);
  toast('PDF setting pengguna berhasil diunduh');
}

/* ============================================================
   PENGATURAN — USER MANAGEMENT
   ============================================================ */
/* REVISI: peran bersumber dari Role Management (data), bukan konstanta teks */
const UM_ROLES = () => roleList().filter(r=>r.is_active).map(r=>[r.name, r.name]);
const roleByName = n => roleList().find(r=>r.name===n);
const roleLabel = n => (roleByName(n)||{}).label || n || '-';
const UM_LEVELS = ['Level 1 — Pemohon','Level 2 — Kepala Departemen','Level 3 — Bendahara','Level 4 — Ketua Majelis'];
const apiUserAdd  = r => apiCall('/api/users','POST',r);
const apiUserSave = r => apiCall(`/api/users/${r.id}`,'PUT',r);
const apiUserDel  = id => apiCall(`/api/users/${id}`,'DELETE');
const umList = () => S.data.app_users || (S.data.app_users = []);
const umDeptName = id => ((S.data.departments||[]).find(d=>d.id===+id)||{}).name || '-';
const umChurchName = id => ((S.data.churches||[]).find(c=>c.id===+id)||{}).name || '-';
const umActiveSupers = (exceptId) => umList().filter(u=>u.role==='super_admin' && u.is_active && u.id!==exceptId).length;

function renderUserManagement(){
  S.um = S.um || {view:'list', q:'', per:10, page:1, sort:'username', dir:1, editing:null};
  if(S.um.view==='form') return drawUserForm();
  const st = S.um;
  $('#content').innerHTML = `
    <div class="card table-card">
      <div style="display:flex; align-items:center; padding:18px 18px 4px">
        <h3 style="margin:0; font-size:15px; color:var(--navy)">Daftar Pengguna</h3>
        <span style="flex:1"></span>
        <button class="btn btn-sm" id="umXls" style="background:#22A565; color:#fff">${IC.download} Export Excel</button>
        <button class="btn btn-sm" id="umPdf" style="background:#22A565; color:#fff; margin-left:8px">${IC.download} Export PDF</button>
        <button class="btn btn-blue btn-sm" id="umAdd" style="margin-left:8px" ${hasPerm('manage_user')?'':'disabled'}>${IC.plus} Tambah Pengguna</button>
      </div>
      <div class="table-bar">
        <span class="muted" style="font-size:12.5px">Tampilkan
          <select class="mini" id="umPer">${[10,25,50].map(n=>`<option ${st.per===n?'selected':''}>${n}</option>`).join('')}</select> entri</span>
        <span class="bar-spacer"></span>
        <span class="muted" style="font-size:12.5px; margin-right:8px">Cari:</span>
        <input id="umQ" class="search" placeholder="kata kunci pencarian" value="${esc(st.q)}">
      </div>
      <div class="table-wrap">
        <table class="data">
          <thead><tr>
            ${[['username','Nama Pengguna'],['email','Email'],['church','Nama Gereja'],['full_name','Nama Lengkap'],
               ['dept','Departemen'],['role','Peran'],['is_active','Status']]
              .map(([k,l])=>`<th class="um-sort" data-k="${k}" style="cursor:pointer; white-space:nowrap">${l} <span class="muted">⇅</span></th>`).join('')}
            <th style="width:80px">Aksi</th>
          </tr></thead>
          <tbody id="umBody"></tbody>
        </table>
      </div>
      <div class="table-foot"><span id="umInfo"></span><span id="umPag" class="pager"></span></div>
    </div>`;
  $('#umAdd')?.addEventListener('click', ()=>{ st.editing=null; st.view='form'; renderUserManagement(); });
  $('#umPer').addEventListener('change', e=>{ st.per=+e.target.value; st.page=1; drawUserTable(); });
  $('#umQ').addEventListener('input', e=>{ st.q=e.target.value; st.page=1; drawUserTable(); });
  $('#umXls').addEventListener('click', exportUsersExcel);
  $('#umPdf').addEventListener('click', exportUsersPdf);
  $$('.um-sort').forEach(h=>h.addEventListener('click', ()=>{
    const k=h.dataset.k;
    if(st.sort===k) st.dir*=-1; else { st.sort=k; st.dir=1; }
    drawUserTable();
  }));
  drawUserTable();
}

function umRows(){
  const st = S.um, q = st.q.trim().toLowerCase();
  const key = u => ({username:u.username, email:u.email, church:umChurchName(u.church_id),
    full_name:u.full_name, dept:umDeptName(u.department_id), role:u.role,
    is_active:u.is_active?'1':'0'}[st.sort] || '');
  return umList()
    .filter(u=>!q || `${u.username} ${u.email} ${u.full_name} ${u.role} ${umDeptName(u.department_id)} ${umChurchName(u.church_id)}`.toLowerCase().includes(q))
    .sort((a,b)=>String(key(a)).localeCompare(String(key(b))) * st.dir);
}
function drawUserTable(){
  const st = S.um, rows = umRows();
  const start = (st.page-1)*st.per, page = rows.slice(start, start+st.per);
  $('#umBody').innerHTML = page.length ? page.map(u=>`
    <tr>
      <td style="font-weight:600">${esc(u.username)}</td>
      <td class="muted">${esc(u.email)}</td>
      <td class="muted">${esc(umChurchName(u.church_id))}</td>
      <td>${esc(u.full_name)}</td>
      <td class="muted">${esc(umDeptName(u.department_id))}</td>
      <td class="muted">${esc(u.role)}</td>
      <td><span class="chip" style="${u.is_active?'background:#22C55E;color:#fff':'background:#E2E8F0;color:#64748B'}">${u.is_active?'Active':'Inactive'}</span></td>
      <td style="text-align:center; white-space:nowrap">
        <button class="icon-btn danger um-del" data-id="${u.id}" title="Hapus" ${hasPerm('manage_user')?'':'disabled'}>${IC.trash}</button>
        <button class="icon-btn um-edit" data-id="${u.id}" title="Ubah" ${hasPerm('manage_user')?'':'disabled'}>${IC.edit}</button>
      </td>
    </tr>`).join('') : `<tr><td colspan="8" style="text-align:center;padding:30px;color:var(--muted)">Tidak ada pengguna.</td></tr>`;
  $('#umInfo').textContent = rows.length
    ? `Menampilkan ${start+1} sampai ${Math.min(start+st.per, rows.length)} dari ${rows.length} entri` : 'Tidak ada entri';
  const pages = Math.max(1, Math.ceil(rows.length/st.per));
  $('#umPag').innerHTML = `
    <button class="pg" ${st.page<=1?'disabled':''} data-p="${st.page-1}">Sebelumnya</button>
    ${Array.from({length:pages},(_,i)=>`<button class="pg ${st.page===i+1?'on':''}" data-p="${i+1}">${i+1}</button>`).join('')}
    <button class="pg" ${st.page>=pages?'disabled':''} data-p="${st.page+1}">Selanjutnya</button>`;
  $$('#umPag .pg').forEach(b=>b.addEventListener('click', ()=>{
    if(b.disabled) return; st.page=+b.dataset.p; drawUserTable();
  }));
  $$('.um-edit').forEach(b=>b.addEventListener('click', ()=>{
    st.editing = umList().find(u=>u.id===+b.dataset.id); st.view='form'; renderUserManagement();
  }));
  $$('.um-del').forEach(b=>b.addEventListener('click', async ()=>{
    const u = umList().find(x=>x.id===+b.dataset.id);
    // Koreksi prosedur: super admin terakhir tidak boleh dihapus
    if(u.role==='super_admin' && umActiveSupers(u.id)===0){
      Swal.fire('Super Admin terakhir tidak dapat dihapus.\nSistem harus selalu memiliki minimal satu Super Admin yang aktif.'); return;
    }
    if(!confirm(`Hapus pengguna "${u.username}" (${u.full_name})?\nTindakan ini tidak dapat dibatalkan.`)) return;
    try{ await apiUserDel(u.id); S.data.app_users = umList().filter(x=>x.id!==u.id);
      logAudit({table:'users', module:'User Management', activity:'DELETE',
        record_id:u.id, label:u.username,
        changes:[{field:'akun', before:`${u.username} (${u.role})`, after:'dihapus'}]});
      toast('Pengguna dihapus'); drawUserTable(); }catch(e){ Swal.fire(e.message); }
  }));
}

/* ---------- Form Tambah / Ubah Pengguna ---------- */
function drawUserForm(){
  const st = S.um, item = st.editing, isNew = !item;
  const canManageUser = hasPerm('manage_user');
  if(isNew && !canManageUser){
    Swal.fire('Anda tidak memiliki izin untuk menambah pengguna.');
    st.view = 'list'; renderUserManagement(); return;
  }
  const disAttr = canManageUser ? '' : 'disabled';
  const v = item || {username:'', email:'', full_name:'', phone:'', church_id:'', department_id:'',
    role:'', user_level:'', is_active:true};
  const depts = (S.data.departments||[]).slice().sort((a,b)=>a.name.localeCompare(b.name));
  const churches = (S.data.churches||[]).slice().sort((a,b)=>a.name.localeCompare(b.name));
  $('#content').innerHTML = `
    <div class="card" style="padding:22px 24px; max-width:900px">
      <h3 style="margin:0 0 18px; font-size:15px; color:var(--navy)">${isNew?'Form Tambah Pengguna':(canManageUser?'Form Ubah Pengguna':'Detail Pengguna')}</h3>
      ${!canManageUser ? `<div class="pm-note" style="margin-bottom:14px">${IC.info||'ⓘ'} Anda hanya memiliki izin <b>view_user</b>. Data pengguna bersifat read-only.</div>` : ''}
      <div class="um-form">
        <div class="f-item"><label class="set-lbl">Username <span class="req">*</span></label>
          <input id="umUser" value="${esc(v.username)}" autocomplete="off" ${disAttr}></div>
        <div class="f-item"><label class="set-lbl">Email <span class="req">*</span></label>
          <input id="umEmail" type="email" value="${esc(v.email)}" autocomplete="off" ${disAttr}></div>
        <div class="f-item"><label class="set-lbl">Nama Lengkap <span class="req">*</span></label>
          <input id="umFull" value="${esc(v.full_name)}" ${disAttr}></div>
        <div class="f-item"><label class="set-lbl">Telepon</label>
          <input id="umPhone" value="${esc(v.phone||'')}" ${disAttr}></div>
        <div class="f-item"><label class="set-lbl">Nama Gereja</label>
          <select id="umChurch" ${disAttr}><option value="">-- Pilih Gereja --</option>
            ${churches.map(c=>`<option value="${c.id}" ${+v.church_id===c.id?'selected':''}>${esc(c.name)}</option>`).join('')}</select></div>
        <div class="f-item"><label class="set-lbl">Departemen</label>
          <select id="umDept" ${disAttr}><option value="">-- Pilih Departemen --</option>
            ${depts.map(d=>`<option value="${d.id}" ${+v.department_id===d.id?'selected':''}>${esc(d.name)}</option>`).join('')}</select></div>
        <div class="f-item"><label class="set-lbl">Peran <span class="req">*</span></label>
          <select id="umRole" ${disAttr}><option value="">-- Pilih Peran --</option>
            ${UM_ROLES().map(([k,l])=>`<option value="${k}" ${v.role===k?'selected':''}>${esc(l)}</option>`).join('')}</select>
          <div class="hint">Hak akses peran diatur di Pengaturan › Role Management.</div></div>
        <div class="f-item"><label class="set-lbl">User Level</label>
          <select id="umLevel" ${disAttr}><option value="">-- Tidak Ada --</option>
            ${UM_LEVELS.map(l=>`<option ${v.user_level===l?'selected':''}>${l}</option>`).join('')}</select>
          <div class="hint">Menentukan jenjang persetujuan pada rantai approval.</div></div>
        ${canManageUser ? `
        <div class="f-item"><label class="set-lbl">Password ${isNew?'<span class="req">*</span>':''}</label>
          <input id="umPass" type="password" autocomplete="new-password" placeholder="${isNew?'Minimal 8 karakter':'Kosongkan bila tidak diubah'}">
          <div class="hint">Minimal 8 karakter. Disimpan ter-hash (scrypt), tidak pernah dalam bentuk polos.</div></div>
        <div class="f-item"><label class="set-lbl">Konfirmasi Password ${isNew?'<span class="req">*</span>':''}</label>
          <input id="umPass2" type="password" autocomplete="new-password" placeholder="${isNew?'Ulangi password':'Kosongkan bila tidak diubah'}"></div>` : ''}
      </div>
      <label class="um-toggle" style="margin-top:16px">
        <input type="checkbox" id="umActive" ${v.is_active?'checked':''} ${disAttr}><span class="um-slider"></span>
        <span style="font-size:13px; font-weight:600">Aktif</span>
      </label>
      <div style="display:flex; gap:10px; margin-top:22px; padding-top:16px; border-top:1px solid var(--line)">
        <button class="btn" id="umBack" style="background:#94A3B8; color:#fff">Kembali</button>
        ${canManageUser ? `<button class="btn btn-blue" id="umSave">Simpan</button>` : ''}
        <span style="flex:1"></span>
        <span class="muted" style="font-size:12px; align-self:center"><span class="req">*</span> Wajib diisi</span>
      </div>
    </div>`;
  $('#umBack').addEventListener('click', ()=>{ st.view='list'; st.editing=null; renderUserManagement(); });
  if(canManageUser){
    $('#umSave').addEventListener('click', saveUser);
  }
}

async function saveUser(){
  if(!hasPerm('manage_user')){
    Swal.fire('Anda tidak memiliki izin untuk mengelola pengguna.'); return;
  }
  const st = S.um, item = st.editing, isNew = !item;
  const username=$('#umUser').value.trim(), email=$('#umEmail').value.trim(),
        full=$('#umFull').value.trim(), role=$('#umRole').value,
        pass=$('#umPass').value, pass2=$('#umPass2').value,
        active=$('#umActive').checked;
  if(!username||!email||!full||!role){ Swal.fire('Username, Email, Nama Lengkap, dan Peran wajib diisi.'); return; }
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){ Swal.fire('Format email tidak valid.'); return; }
  // Keunikan username & email
  const clash = umList().find(u=>u.id!==(item&&item.id) &&
    (u.username.toLowerCase()===username.toLowerCase() || u.email.toLowerCase()===email.toLowerCase()));
  if(clash){ Swal.fire(`Username atau Email sudah digunakan oleh "${clash.username}".`); return; }
  // Password: wajib saat tambah; saat ubah boleh kosong (= tidak diubah)
  if(isNew || pass || pass2){
    if(isNew && !pass){ Swal.fire('Password wajib diisi.'); return; }
    if(pass.length < 8){ Swal.fire('Password minimal 8 karakter.'); return; }
    if(pass !== pass2){ Swal.fire('Konfirmasi Password tidak cocok dengan Password.'); return; }
  }
  // Jaga minimal satu Super Admin aktif
  if(item && item.role==='super_admin' && (role!=='super_admin' || !active) && umActiveSupers(item.id)===0){
    Swal.fire('Minimal harus ada satu Super Admin yang aktif.\nUbah peran/status pengguna lain menjadi Super Admin aktif terlebih dahulu.'); return;
  }
  const before = item ? {...item} : null;
  const umBefore = item ? {...item} : null;
  const rec = {username, email, full_name:full, phone:$('#umPhone').value.trim()||null,
    church_id:$('#umChurch').value||null, department_id:$('#umDept').value||null,
    role, user_level:$('#umLevel').value||null, is_active:active};
  if(pass) rec.password = pass;
  const btn = $('#umSave'); btn.disabled = true;
  const now = new Date().toISOString();
  try{
    if(isNew){
      const r = await apiUserAdd(rec);
      rec.id = (r&&r.user_id) || (Math.max(0,...umList().map(u=>u.id||0))+1);
      rec.created_at = (r&&r.created_at)||now; rec.updated_at = (r&&r.updated_at)||now;
      delete rec.password;                       // jangan simpan kata sandi di state klien
      umList().push(rec);
    } else {
      rec.id = item.id;
      const r = await apiUserSave(rec);
      delete rec.password;
      Object.assign(item, rec, {updated_at:(r&&r.updated_at)||now});
    }
    logAudit({table:'users', module:'User Management', activity:isNew?'CREATE':'UPDATE',
      record_id:rec.id, label:username,
      changes: isNew
        ? [{field:'akun', before:'—', after:`${username} (${role})`}]
        : auditDiff(umBefore, rec, ['username','email','full_name','phone','role','user_level','is_active'])
          .concat(pass ? [{field:'password', before:'••••••••', after:'diganti'}] : [])});
    toast(isNew?`Pengguna "${username}" ditambahkan`:'Perubahan pengguna tersimpan');
    st.view='list'; st.editing=null; renderUserManagement();
  }catch(err){ btn.disabled=false; Swal.fire(err.message); }
}

/* ---------- Export User Management ---------- */
function exportUsersExcel(){
  if(!libsReady('xlsx')) return;
  const rows = umRows();
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.map((u,i)=>({
    'No':i+1, 'Nama Pengguna':u.username, 'Email':u.email, 'Nama Gereja':umChurchName(u.church_id),
    'Nama Lengkap':u.full_name, 'Telepon':u.phone||'-', 'Departemen':umDeptName(u.department_id),
    'Peran':u.role, 'User Level':u.user_level||'-', 'Status':u.is_active?'Active':'Inactive'
  }))), 'Daftar Pengguna');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Info':'Total Pengguna','Nilai':umList().length},
    {'Info':'Aktif','Nilai':umList().filter(u=>u.is_active).length},
    {'Info':'Nonaktif','Nilai':umList().filter(u=>!u.is_active).length},
    {'Info':'Super Admin','Nilai':umList().filter(u=>u.role==='super_admin').length},
    {'Info':'Admin','Nilai':umList().filter(u=>u.role==='admin').length},
    {'Info':'User','Nilai':umList().filter(u=>u.role==='user').length},
    {'Info':'Filter Aktif','Nilai':S.um.q.trim()?`Cari: "${S.um.q.trim()}"`:'Tidak ada'},
    {'Info':'Tanggal Export','Nilai':TODAY.toLocaleDateString('id-ID')}
  ]), 'Info');
  XLSX.writeFile(wb, `ecclivion-user-management-${today8()}.xlsx`);
  toast(`Excel user management (${rows.length} pengguna) berhasil diunduh`);
}
function exportUsersPdf(){
  if(!libsReady('pdf')) return;
  const rows = umRows();
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'User Management — Daftar Pengguna',
    `${rows.length} pengguna · ${umList().filter(u=>u.is_active).length} aktif · ${TODAY.toLocaleDateString('id-ID')}`);
  if(S.um.q.trim()){ doc.setFont('helvetica','italic'); doc.setFontSize(8.5); doc.setTextColor(122,82,0);
    doc.text(`Filter aktif — Cari: "${S.um.q.trim()}"`, 28, y); y += 14; }
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['Nama Pengguna','Email','Nama Gereja','Nama Lengkap','Departemen','Peran','User Level','Status']],
    body: rows.map(u=>[u.username, u.email, umChurchName(u.church_id), u.full_name,
      umDeptName(u.department_id), u.role, u.user_level||'—', u.is_active?'Active':'Inactive']),
    columnStyles:{0:{cellWidth:80, fontStyle:'bold'}, 1:{cellWidth:120}, 5:{cellWidth:66}, 7:{cellWidth:52, halign:'center'}}
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-user-management-${today8()}.pdf`);
  toast(`PDF user management (${rows.length} pengguna) berhasil diunduh`);
}

/* ============================================================
   PENGATURAN — ROLE & PERMISSION MANAGEMENT (RBAC)
   Izin bersifat GLOBAL & read-only; peran super_admin BYPASS seluruh izin.
   ============================================================ */
const SUPER_ROLE = 'super_admin';
const apiRoleAdd  = r => apiCall('/api/roles','POST',r);
const apiRoleSave = r => apiCall(`/api/roles/${r.id}`,'PUT',r);
const apiRoleDel  = id => apiCall(`/api/roles/${id}`,'DELETE');
const roleList = () => S.data.roles || (S.data.roles = []);
const permList = () => S.data.permissions || (S.data.permissions = []);
const isSuperRole = r => r && r.name===SUPER_ROLE;
/* Jumlah peran yang memiliki sebuah izin (super_admin bypass → tidak dihitung) */
const permRoleCount = name => roleList().filter(r=>!isSuperRole(r) && (r.permissions||[]).includes(name)).length;
/* Jumlah pengguna yang memakai sebuah peran — dipakai untuk menjaga integritas */
const roleUserCount = name => (S.data.app_users||[]).filter(u=>u.role===name).length;
/* Izin efektif sebuah peran (super_admin = semua) */
const rolePerms = r => isSuperRole(r) ? permList().map(p=>p.name) : (r.permissions||[]);
/* Kelompok izin berdasarkan awalan modul agar matriks mudah dibaca */
const PERM_GROUPS = [
  ['Uang Muka', /advance/],
  ['Pengeluaran', /expense|payable/],
  ['Penerimaan', /receipt|receivable/],
  ['Anggaran', /budget/],
  ['Kas & Bank', /cash_bank/],
  ['Akuntansi (ISAK 35)', /journal|ledger|trial_balance|opening_balance|financial_report|closing/],
  ['Aset Tetap', /asset|depreciation/],
  ['Database & Statistik', /member|family|pastor|church|synod|classis|service|stats|master_data/],
  ['Pengaturan & Sistem', /coa|department|position|customer|vendor|donor|settings|user|role|permission|finance_approver|audit_log|backup|diagnostics/],
];
function permGroupOf(name){
  for(const [label, re] of PERM_GROUPS) if(re.test(name)) return label;
  return 'Lainnya';
}
const fmtTS = v => { if(!v) return '—'; const d=new Date(v); if(isNaN(d)) return String(v);
  const p=n=>String(n).padStart(2,'0');
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };

/* ============================================================
   ROLE MANAGEMENT
   ============================================================ */
function renderRoleManagement(){
  S.rm = S.rm || {view:'list', q:'', per:10, page:1, editing:null};
  if(S.rm.view==='form') return drawRoleForm();
  const st = S.rm;
  $('#content').innerHTML = `
    <div class="card table-card">
      <div style="display:flex; align-items:center; padding:18px 18px 4px">
        <h3 style="margin:0; font-size:15px; color:var(--navy)">Daftar Peran</h3>
        <span style="flex:1"></span>
        <button class="btn btn-sm" id="rmXls" style="background:#22A565; color:#fff">${IC.download} Export Excel</button>
        <button class="btn btn-sm" id="rmPdf" style="background:#22A565; color:#fff; margin-left:8px">${IC.download} Export PDF</button>
        <button class="btn btn-blue btn-sm" id="rmAdd" style="margin-left:8px" ${hasPerm('manage_role')?'':'disabled'}>${IC.plus} Tambah Peran</button>
      </div>
      <div class="table-bar">
        <span class="muted" style="font-size:12.5px">Tampilkan
          <select class="mini" id="rmPer">${[10,25,50].map(n=>`<option ${st.per===n?'selected':''}>${n}</option>`).join('')}</select> entri</span>
        <span class="bar-spacer"></span>
        <span class="muted" style="font-size:12.5px; margin-right:8px">Cari:</span>
        <input id="rmQ" class="search" placeholder="kata kunci pencarian" value="${esc(st.q)}">
      </div>
      <div class="table-wrap">
        <table class="data">
          <thead><tr>
            <th>Nama Peran</th><th>Deskripsi</th>
            <th style="text-align:center; width:100px">Jumlah Izin</th>
            <th style="text-align:center; width:110px">Jumlah Pengguna</th>
            <th style="width:90px">Status</th><th style="width:80px; text-align:center">Aksi</th>
          </tr></thead>
          <tbody id="rmBody"></tbody>
        </table>
      </div>
      <div class="table-foot"><span id="rmInfo"></span><span id="rmPag" class="pager"></span></div>
    </div>`;
  $('#rmAdd')?.addEventListener('click', ()=>{ if(!hasPerm('manage_role')) return; st.editing=null; st.view='form'; renderRoleManagement(); });
  $('#rmPer').addEventListener('change', e=>{ st.per=+e.target.value; st.page=1; drawRoleTable(); });
  $('#rmQ').addEventListener('input', e=>{ st.q=e.target.value; st.page=1; drawRoleTable(); });
  $('#rmXls').addEventListener('click', exportRolesExcel);
  $('#rmPdf').addEventListener('click', exportRolesPdf);
  drawRoleTable();
}
function rmRows(){
  const q = S.rm.q.trim().toLowerCase();
  return roleList().filter(r=>!q || `${r.name} ${r.description||''}`.toLowerCase().includes(q));
}
function drawRoleTable(){
  const st = S.rm, rows = rmRows();
  const start = (st.page-1)*st.per, page = rows.slice(start, start+st.per);
  $('#rmBody').innerHTML = page.length ? page.map(r=>{
    const sup = isSuperRole(r), users = roleUserCount(r.name);
    return `<tr>
      <td style="font-weight:700">${esc(r.name)}
        ${r.is_system?'<span class="chip flat" style="font-size:9.5px; margin-left:5px">SISTEM</span>':''}</td>
      <td class="muted" style="font-size:12.5px">${esc(r.description||'—')}</td>
      <td style="text-align:center; font-weight:700">${sup
        ? `<span class="chip" style="background:#EDE9FE;color:#6D28D9">Semua (${permList().length})</span>`
        : `${rolePerms(r).length}${(r.locked_permissions||[]).length ? ` <span title="${(r.locked_permissions||[]).length} izin dikunci oleh Super Admin" style="font-size:11px; cursor:help">🔒${(r.locked_permissions||[]).length}</span>` : ''}`}</td>
      <td style="text-align:center">${users}</td>
      <td><span class="chip" style="${r.is_active?'background:#22C55E;color:#fff':'background:#E2E8F0;color:#64748B'}">${r.is_active?'Active':'Inactive'}</span></td>
      <td style="text-align:center; white-space:nowrap">
        ${sup ? `<button class="icon-btn rm-view" data-id="${r.id}" title="Lihat izin (super_admin tidak dapat diubah)">${IC.eye}</button>`
              : `<button class="icon-btn danger rm-del" data-id="${r.id}" title="${r.is_system?'Peran bawaan tidak dapat dihapus':'Hapus'}" ${r.is_system||!hasPerm('manage_role')?'disabled style="opacity:.4"':''}>${IC.trash}</button>
                 <button class="icon-btn rm-edit" data-id="${r.id}" title="${hasPerm('manage_role')?'Ubah izin':'Lihat izin'}" ${hasPerm('manage_role')?'':'disabled'}>${IC.edit}</button>
                 ${!hasPerm('manage_role')?`<button class="icon-btn rm-view" data-id="${r.id}" title="Lihat izin">${IC.eye}</button>`:''}`}
      </td>
    </tr>`;}).join('') : `<tr><td colspan="6" style="text-align:center;padding:30px;color:var(--muted)">Tidak ada peran.</td></tr>`;
  $('#rmInfo').textContent = rows.length
    ? `Menampilkan ${start+1} sampai ${Math.min(start+st.per, rows.length)} dari ${rows.length} entri` : 'Tidak ada entri';
  const pages = Math.max(1, Math.ceil(rows.length/st.per));
  $('#rmPag').innerHTML = `
    <button class="pg" ${st.page<=1?'disabled':''} data-p="${st.page-1}">Sebelumnya</button>
    ${Array.from({length:pages},(_,i)=>`<button class="pg ${st.page===i+1?'on':''}" data-p="${i+1}">${i+1}</button>`).join('')}
    <button class="pg" ${st.page>=pages?'disabled':''} data-p="${st.page+1}">Selanjutnya</button>`;
  $$('#rmPag .pg').forEach(b=>b.addEventListener('click', ()=>{ if(!b.disabled){ st.page=+b.dataset.p; drawRoleTable(); } }));
  $$('.rm-edit, .rm-view').forEach(b=>b.addEventListener('click', ()=>{
    st.editing = roleList().find(r=>r.id===+b.dataset.id); st.view='form'; renderRoleManagement();
  }));
  $$('.rm-del').forEach(b=>b.addEventListener('click', async ()=>{
    if(b.disabled) return;
    const r = roleList().find(x=>x.id===+b.dataset.id);
    if(r.is_system){ Swal.fire('Peran bawaan sistem tidak dapat dihapus.'); return; }
    const used = roleUserCount(r.name);
    if(used){ Swal.fire(`Peran "${r.name}" masih dipakai oleh ${used} pengguna.\nPindahkan pengguna tersebut ke peran lain sebelum menghapus.`); return; }
    if(!confirm(`Hapus peran "${r.name}"?`)) return;
    try{ await apiRoleDel(r.id); S.data.roles = roleList().filter(x=>x.id!==r.id);
      logAudit({table:'roles', module:'Role Management', activity:'DELETE',
        record_id:r.id, label:r.name,
        changes:[{field:'peran', before:`${r.name} (${(r.permissions||[]).length} izin)`, after:'dihapus'}]});
      toast('Peran dihapus'); drawRoleTable(); }catch(e){ Swal.fire(e.message); }
  }));
}

/* Form peran + matriks izin (terintegrasi dengan Permission Management) */
function drawRoleForm(){
  const st = S.rm, item = st.editing, isNew = !item;
  const sup = isSuperRole(item);
  const canManage = hasPerm('manage_role');
  if(isNew && !canManage) { Swal.fire('Anda tidak memiliki izin untuk menambah peran.'); st.view='list'; renderRoleManagement(); return; }
  const readOnly = sup || !canManage;  // read-only jika super_admin ATAU hanya punya view_role
  const v = item || {name:'', description:'', is_active:true, permissions:[], is_system:false, locked_permissions:[]};
  let sel = new Set(sup ? permList().map(p=>p.name) : (v.permissions||[]));
  const lockedSet = new Set(sup ? [] : (v.locked_permissions||[]));
  const isSuperCaller = S.auth && (S.auth.role||'').toLowerCase() === 'super_admin';
  /* --- Admin permission cap ---
     Saat tambah/edit peran (bukan super_admin caller, bukan edit admin/super_admin):
     hanya permission yang dimiliki role "admin" yang ditampilkan & bisa dipilih. */
  const adminRole = roleList().find(r => (r.name||'').toLowerCase() === 'admin');
  const adminPermSet = new Set(adminRole ? (adminRole.permissions || []) : []);
  const isEditingAdmin = item && (item.name||'').toLowerCase() === 'admin';
  const applyAdminCap = !sup && !isEditingAdmin && !isSuperCaller && adminPermSet.size > 0;
  /* Daftar permission yang ditampilkan di form */
  const visiblePerms = applyAdminCap
    ? permList().filter(p => adminPermSet.has(p.name))
    : permList();
  const groups = {};
  visiblePerms.forEach(p=>(groups[permGroupOf(p.name)] ||= []).push(p));
  const formTitle = isNew ? 'Tambah' : (readOnly ? 'Lihat' : 'Ubah');
  $('#content').innerHTML = `
    <div class="card" style="padding:22px 24px">
      <h3 style="margin:0 0 6px; font-size:15px; color:var(--navy)">Form ${formTitle} Peran</h3>
      ${sup?`<div class="pm-note" style="margin-bottom:14px">${IC.info||'ⓘ'} Peran <b>super_admin</b> memiliki akses penuh (bypass seluruh izin) dan tidak dapat diubah.</div>`:''}
      ${!sup&&!canManage?`<div class="pm-note" style="margin-bottom:14px">${IC.info||'ⓘ'} Anda hanya memiliki izin <b>view_role</b>. Data bersifat read-only.</div>`:''}
      ${applyAdminCap?`<div class="pm-note" style="margin-bottom:14px">${IC.info||'ⓘ'} Izin yang tersedia dibatasi sesuai cakupan peran <b>admin</b> (${adminPermSet.size} izin).</div>`:''}
      <div class="form-grid" style="grid-template-columns:260px 1fr; max-width:900px">
        <div class="f-item"><label class="set-lbl">Nama Peran <span class="req">*</span></label>
          <input id="rmName" value="${esc(v.name)}" ${readOnly||v.is_system?'disabled':''}>
          ${v.is_system&&!sup?'<div class="hint">Peran bawaan — nama tidak dapat diubah.</div>':''}</div>
        <div class="f-item"><label class="set-lbl">Deskripsi</label>
          <input id="rmDesc" value="${esc(v.description||'')}" ${readOnly?'disabled':''}></div>
      </div>
      <label class="um-toggle" style="margin-top:12px">
        <input type="checkbox" id="rmActive" ${v.is_active?'checked':''} ${readOnly?'disabled':''}><span class="um-slider"></span>
        <span style="font-size:13px; font-weight:600">Aktif</span>
      </label>
      <div class="set-sect" style="margin-top:20px">${IC.approve} Hak Akses (Permissions)</div>
      <div class="muted" style="font-size:12px; margin:-6px 0 12px">
        Daftar izin bersumber dari <b>Permission Management</b> (global & read-only). ${canManage&&!sup?'Centang izin yang dimiliki peran ini.':'Hak akses peran ini (read-only).'}
        <span id="rmCount" style="margin-left:8px; font-weight:700; color:var(--blue-600)"></span>
      </div>
      ${readOnly?'':`<div style="display:flex; gap:8px; margin-bottom:12px">
        <button class="btn btn-ghost btn-sm" id="rmAll">Pilih Semua</button>
        <button class="btn btn-ghost btn-sm" id="rmNone">Kosongkan</button>
      </div>`}
      <div class="pm-groups">
        ${Object.entries(groups).map(([g, ps])=>`
          <div class="pm-group">
            <div class="pm-group-head">
              <b>${esc(g)}</b>
              ${readOnly?'':`<button class="btn btn-ghost btn-sm rm-grp" data-g="${esc(g)}" style="padding:2px 8px; font-size:11px">Toggle</button>`}
            </div>
            ${ps.map(p=>{
              const isLocked = lockedSet.has(p.name) && !isSuperCaller;
              return `
              <label class="pm-perm" ${isLocked?'title="🔒 Dikunci oleh Super Admin — hanya Super Admin yang dapat mengubah"':''} style="${isLocked?'opacity:.85':''}">
                <input type="checkbox" class="rm-p" value="${esc(p.name)}" ${sel.has(p.name)?'checked':''} ${readOnly||isLocked?'disabled':''} ${isLocked?'data-locked="1"':''}>
                <span><code>${esc(p.name)}</code>${isLocked?' <span style="font-size:10px;color:#B45309" title="Dikunci oleh Super Admin">🔒</span>':''}<span class="muted" style="display:block; font-size:11px">${esc(p.description||'')}</span></span>
              </label>`}).join('')}
          </div>`).join('')}
      </div>
      <div style="display:flex; gap:10px; margin-top:22px; padding-top:16px; border-top:1px solid var(--line)">
        <button class="btn" id="rmBack" style="background:#94A3B8; color:#fff">Kembali</button>
        ${readOnly?'':'<button class="btn btn-blue" id="rmSave">Simpan</button>'}
      </div>
    </div>`;
  const refresh = ()=>{ $('#rmCount').textContent = `${sel.size} dari ${visiblePerms.length} izin dipilih`; };
  refresh();
  $$('.rm-p').forEach(c=>c.addEventListener('change', ()=>{
    c.checked ? sel.add(c.value) : sel.delete(c.value); refresh();
  }));
  if(!readOnly){
    $('#rmAll').addEventListener('click', ()=>{ visiblePerms.forEach(p=>{
      if(!lockedSet.has(p.name)||isSuperCaller) sel.add(p.name);
    });
      $$('.rm-p').forEach(c=>{ if(!c.dataset.locked) c.checked=true; }); refresh(); });
    $('#rmNone').addEventListener('click', ()=>{
      // Hanya hapus izin yang tidak dikunci
      sel.forEach(v=>{ if(!lockedSet.has(v)||isSuperCaller) sel.delete(v); });
      $$('.rm-p').forEach(c=>{ if(!c.dataset.locked) c.checked=false; }); refresh(); });
    $$('.rm-grp').forEach(b=>b.addEventListener('click', ()=>{
      const boxes = [...b.closest('.pm-group').querySelectorAll('.rm-p')].filter(c=>!c.dataset.locked);
      const on = boxes.every(c=>c.checked);
      boxes.forEach(c=>{ c.checked=!on; c.checked ? sel.add(c.value) : sel.delete(c.value); });
      refresh();
    }));
    $('#rmSave').addEventListener('click', async ()=>{
      const name = $('#rmName').value.trim(), desc = $('#rmDesc').value.trim();
      if(!name){ Swal.fire('Nama peran wajib diisi.'); return; }
      if(name.toLowerCase()===SUPER_ROLE){ Swal.fire("Nama peran 'super_admin' dicadangkan sistem."); return; }
      const clash = roleList().find(r=>r.id!==(item&&item.id) && r.name.toLowerCase()===name.toLowerCase());
      if(clash){ Swal.fire(`Nama peran "${name}" sudah digunakan.`); return; }
      if(!sel.size && !confirm('Peran ini belum memiliki izin apa pun.\nPengguna dengan peran ini tidak akan bisa mengakses menu apa pun. Lanjutkan?')) return;
      const active = $('#rmActive').checked;
      // Integritas: peran yang masih dipakai pengguna tidak boleh dinonaktifkan
      if(item && !active && roleUserCount(item.name)){
        Swal.fire(`Peran "${item.name}" masih dipakai oleh ${roleUserCount(item.name)} pengguna dan tidak dapat dinonaktifkan.`); return; }
      const prevPerms = item ? [...(item.permissions||[])] : [];
      const rec = {name, description:desc||null, is_active:active, permissions:[...sel], caller_role:(S.auth&&S.auth.role)||''};
      const btn = $('#rmSave'); btn.disabled = true;
      const now = new Date().toISOString();
      try{
        if(isNew){
          const r = await apiRoleAdd(rec);
          rec.id = (r&&r.role_id) || (Math.max(0,...roleList().map(x=>x.id||0))+1);
          rec.is_system = false; rec.created_at=(r&&r.created_at)||now; rec.updated_at=(r&&r.updated_at)||now;
          roleList().push(rec);
        } else {
          rec.id = item.id;
          if(item.is_system) rec.name = item.name;    // peran bawaan: nama terkunci
          const r = await apiRoleSave(rec);
          Object.assign(item, rec, {updated_at:(r&&r.updated_at)||now});
        }
        logAudit({table:'roles', module:'Role Management', activity:isNew?'CREATE':'UPDATE',
          record_id:rec.id, label:rec.name,
          changes: isNew ? [{field:'permissions', before:'—', after:`${rec.permissions.length} izin`}]
            : auditDiff({name:item.name, description:item.description, is_active:item.is_active,
                         permissions:(prevPerms||[]).length + ' izin'},
                        {name:rec.name, description:rec.description, is_active:rec.is_active,
                         permissions:rec.permissions.length + ' izin'},
                        ['name','description','is_active','permissions'])});
        toast(isNew?`Peran "${rec.name}" ditambahkan`:'Hak akses peran tersimpan');
        st.view='list'; st.editing=null; renderRoleManagement();
      }catch(err){ btn.disabled=false; Swal.fire(err.message); }
    });
  }
  $('#rmBack').addEventListener('click', ()=>{ st.view='list'; st.editing=null; renderRoleManagement(); });
}

/* ============================================================
   PERMISSION MANAGEMENT (read-only, global)
   ============================================================ */
function renderPermissionManagement(){
  S.pm = S.pm || {q:'', per:10, page:1, sort:'name', dir:1};
  const st = S.pm;
  $('#content').innerHTML = `
    <div class="card table-card">
      <div style="display:flex; align-items:flex-start; padding:18px 18px 4px">
        <div>
          <h3 style="margin:0 0 5px; font-size:15px; color:var(--navy)">Daftar Izin</h3>
          <div class="pm-note">${IC.info||'ⓘ'} Permissions bersifat read-only dan dikelola secara global</div>
        </div>
        <span style="flex:1"></span>
        <button class="btn btn-sm" id="pmXls" style="background:#22A565; color:#fff">${IC.download} Export Excel</button>
        <button class="btn btn-sm" id="pmPdf" style="background:#22A565; color:#fff; margin-left:8px">${IC.download} Export PDF</button>
      </div>
      <div class="table-bar">
        <span class="muted" style="font-size:12.5px">Tampilkan
          <select class="mini" id="pmPer">${[10,25,50].map(n=>`<option ${st.per===n?'selected':''}>${n}</option>`).join('')}</select> entri</span>
        <span class="bar-spacer"></span>
        <span class="muted" style="font-size:12.5px; margin-right:8px">Cari:</span>
        <input id="pmQ" class="search" placeholder="kata kunci pencarian" value="${esc(st.q)}">
      </div>
      <div class="table-wrap">
        <table class="data">
          <thead><tr>
            ${[['name','Nama Izin'],['guard_name','Nama Guard'],['description','Deskripsi'],
               ['roles','Jumlah Peran'],['created_at','Dibuat']]
              .map(([k,l])=>`<th class="pm-sort" data-k="${k}" style="cursor:pointer; white-space:nowrap">${l} <span class="muted">⇅</span></th>`).join('')}
          </tr></thead>
          <tbody id="pmBody"></tbody>
        </table>
      </div>
      <div class="table-foot"><span id="pmInfo"></span><span id="pmPag" class="pager"></span></div>
    </div>`;
  $('#pmPer').addEventListener('change', e=>{ st.per=+e.target.value; st.page=1; drawPermTable(); });
  $('#pmQ').addEventListener('input', e=>{ st.q=e.target.value; st.page=1; drawPermTable(); });
  $('#pmXls').addEventListener('click', exportPermsExcel);
  $('#pmPdf').addEventListener('click', exportPermsPdf);
  $$('.pm-sort').forEach(h=>h.addEventListener('click', ()=>{
    const k=h.dataset.k;
    if(st.sort===k) st.dir*=-1; else { st.sort=k; st.dir=1; }
    drawPermTable();
  }));
  drawPermTable();
}
function pmRows(){
  const st = S.pm, q = st.q.trim().toLowerCase();
  const key = p => st.sort==='roles' ? permRoleCount(p.name) : (p[st.sort]||'');
  return permList()
    .filter(p=>!q || `${p.name} ${p.guard_name} ${p.description||''}`.toLowerCase().includes(q))
    .sort((a,b)=>{ const x=key(a), y=key(b);
      return (typeof x==='number' ? x-y : String(x).localeCompare(String(y))) * st.dir; });
}
function drawPermTable(){
  const st = S.pm, rows = pmRows();
  const start = (st.page-1)*st.per, page = rows.slice(start, start+st.per);
  $('#pmBody').innerHTML = page.length ? page.map(p=>{
    const n = permRoleCount(p.name);
    return `<tr>
      <td style="font-weight:600"><code>${esc(p.name)}</code></td>
      <td class="muted">${esc(p.guard_name||'web')}</td>
      <td class="muted" style="font-size:12.5px">${esc(p.description||'—')}</td>
      <td class="pm-count" data-p="${esc(p.name)}" style="cursor:pointer" title="Lihat peran yang memiliki izin ini">
        <span style="font-weight:700; color:${n?'var(--blue-600)':'var(--muted)'}">${n}</span></td>
      <td class="muted" style="white-space:nowrap; font-size:12px">${fmtTS(p.created_at)}</td>
    </tr>`;}).join('') : `<tr><td colspan="5" style="text-align:center;padding:30px;color:var(--muted)">Tidak ada izin.</td></tr>`;
  $('#pmInfo').textContent = rows.length
    ? `Menampilkan ${start+1} sampai ${Math.min(start+st.per, rows.length)} dari ${rows.length} entri` : 'Tidak ada entri';
  const pages = Math.max(1, Math.ceil(rows.length/st.per));
  const win = [];
  for(let i=1;i<=pages;i++) if(i===1||i===pages||Math.abs(i-st.page)<=2) win.push(i);
  $('#pmPag').innerHTML = `
    <button class="pg" ${st.page<=1?'disabled':''} data-p="${st.page-1}">Sebelumnya</button>
    ${win.map(i=>`<button class="pg ${st.page===i?'on':''}" data-p="${i}">${i}</button>`).join('')}
    <button class="pg" ${st.page>=pages?'disabled':''} data-p="${st.page+1}">Selanjutnya</button>`;
  $$('#pmPag .pg').forEach(b=>b.addEventListener('click', ()=>{ if(!b.disabled){ st.page=+b.dataset.p; drawPermTable(); } }));
  // Integrasi: klik Jumlah Peran → tampilkan peran pemilik izin (tautan ke Role Management)
  $$('.pm-count').forEach(td=>td.addEventListener('click', ()=>openPermRoles(td.dataset.p)));
}
function openPermRoles(name){
  const p = permList().find(x=>x.name===name) || {};
  const owners = roleList().filter(r=>!isSuperRole(r) && (r.permissions||[]).includes(name));
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Peran pemilik izin">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">IZIN</div>
        <div><h2>${esc(name)}</h2><div class="mh-sub">${esc(p.description||'')} · guard ${esc(p.guard_name||'web')}</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="pm-note" style="margin-bottom:12px">${IC.info||'ⓘ'} Izin ini read-only. Penetapannya diatur di <b>Role Management</b>.</div>
        <div class="table-wrap"><table class="data mini-table">
          <thead><tr><th>Peran</th><th>Deskripsi</th><th style="text-align:center">Jumlah Pengguna</th></tr></thead>
          <tbody>${owners.length ? owners.map(r=>`<tr>
            <td style="font-weight:700">${esc(r.name)}</td>
            <td class="muted">${esc(r.description||'—')}</td>
            <td style="text-align:center">${roleUserCount(r.name)}</td>
          </tr>`).join('') : `<tr><td colspan="3" style="text-align:center;color:var(--muted);padding:16px">Belum ada peran yang memiliki izin ini.</td></tr>`}</tbody>
        </table></div>
        <div class="muted" style="font-size:12px; margin-top:10px">Catatan: peran <b>super_admin</b> memiliki akses penuh (bypass) sehingga tidak dihitung di kolom Jumlah Peran.</div>
      </div>
      <div class="modal-foot">
        <span style="flex:1"></span>
        <button class="btn btn-blue" id="pmGoRole">Buka Role Management</button>
        <button class="btn btn-ghost" id="pmClose">Tutup</button>
      </div>
    </div>`);
  box.el.querySelector('#pmClose').addEventListener('click', box.close);
  box.el.querySelector('#pmGoRole').addEventListener('click', ()=>{ box.close(); location.hash='#/role-management'; });
}

/* ---------- Export ---------- */
function exportRolesExcel(){
  if(!libsReady('xlsx')) return;
  const rows = rmRows();
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.map((r,i)=>({
    'No':i+1, 'Nama Peran':r.name, 'Deskripsi':r.description||'-',
    'Bawaan Sistem':r.is_system?'Ya':'Tidak',
    'Jumlah Izin':isSuperRole(r)?`Semua (${permList().length})`:rolePerms(r).length,
    'Jumlah Pengguna':roleUserCount(r.name), 'Status':r.is_active?'Active':'Inactive'
  }))), 'Daftar Peran');
  const matrix = [];
  permList().forEach(p=>{ const row = {'Nama Izin':p.name, 'Deskripsi':p.description||'-'};
    roleList().forEach(r=>{ row[r.name] = rolePerms(r).includes(p.name) ? '✓' : ''; });
    matrix.push(row); });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(matrix), 'Matriks Izin');
  XLSX.writeFile(wb, `ecclivion-role-management-${today8()}.xlsx`);
  toast(`Excel role management (${rows.length} peran) berhasil diunduh`);
}
function exportRolesPdf(){
  if(!libsReady('pdf')) return;
  const rows = rmRows();
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Role Management — Daftar Peran',
    `${rows.length} peran · ${permList().length} izin global · ${TODAY.toLocaleDateString('id-ID')}`);
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['Nama Peran','Deskripsi','Bawaan','Jumlah Izin','Jumlah Pengguna','Status']],
    body: rows.map(r=>[r.name, r.description||'—', r.is_system?'Ya':'Tidak',
      isSuperRole(r)?`Semua (${permList().length})`:String(rolePerms(r).length),
      String(roleUserCount(r.name)), r.is_active?'Active':'Inactive']),
    columnStyles:{0:{cellWidth:100, fontStyle:'bold'}, 1:{cellWidth:260},
      2:{cellWidth:50, halign:'center'}, 3:{cellWidth:80, halign:'center'},
      4:{cellWidth:90, halign:'center'}, 5:{cellWidth:60, halign:'center'}}
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-role-management-${today8()}.pdf`);
  toast(`PDF role management (${rows.length} peran) berhasil diunduh`);
}
function exportPermsExcel(){
  if(!libsReady('xlsx')) return;
  const rows = pmRows();
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.map((p,i)=>({
    'No':i+1, 'Nama Izin':p.name, 'Nama Guard':p.guard_name||'web',
    'Deskripsi':p.description||'-', 'Jumlah Peran':permRoleCount(p.name),
    'Peran Pemilik':roleList().filter(r=>!isSuperRole(r)&&(r.permissions||[]).includes(p.name)).map(r=>r.name).join(', ')||'-',
    'Dibuat':fmtTS(p.created_at)
  }))), 'Daftar Izin');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Info':'Total Izin','Nilai':permList().length},
    {'Info':'Sifat','Nilai':'Read-only, dikelola secara global'},
    {'Info':'Guard','Nilai':'web'},
    {'Info':'Total Peran','Nilai':roleList().length},
    {'Info':'Catatan','Nilai':'Peran super_admin bypass seluruh izin sehingga tidak dihitung pada Jumlah Peran'},
    {'Info':'Filter Aktif','Nilai':S.pm.q.trim()?`Cari: "${S.pm.q.trim()}"`:'Tidak ada'},
    {'Info':'Tanggal Export','Nilai':TODAY.toLocaleDateString('id-ID')}
  ]), 'Info');
  XLSX.writeFile(wb, `ecclivion-permission-management-${today8()}.xlsx`);
  toast(`Excel permission management (${rows.length} izin) berhasil diunduh`);
}
function exportPermsPdf(){
  if(!libsReady('pdf')) return;
  const rows = pmRows();
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Permission Management — Daftar Izin',
    `${rows.length} izin · read-only & dikelola global · ${TODAY.toLocaleDateString('id-ID')}`);
  if(S.pm.q.trim()){ doc.setFont('helvetica','italic'); doc.setFontSize(8.5); doc.setTextColor(122,82,0);
    doc.text(`Filter aktif — Cari: "${S.pm.q.trim()}"`, 28, y); y += 14; }
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['Nama Izin','Nama Guard','Deskripsi','Jumlah Peran','Dibuat']],
    body: rows.map(p=>[p.name, p.guard_name||'web', p.description||'—',
      String(permRoleCount(p.name)), fmtTS(p.created_at)]),
    columnStyles:{0:{cellWidth:150, fontStyle:'bold'}, 1:{cellWidth:60},
      3:{cellWidth:70, halign:'center'}, 4:{cellWidth:100}}
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-permission-management-${today8()}.pdf`);
  toast(`PDF permission management (${rows.length} izin) berhasil diunduh`);
}

/* ============================================================
   PENGATURAN — AUDIT LOGS (Users Activity Log)
   Jejak audit bersifat APPEND-ONLY: hanya bisa dicatat dan dibaca,
   tidak bisa diubah maupun dihapus dari dalam aplikasi.
   ============================================================ */
const AL_ACTS = ['CREATE','UPDATE','DELETE','LOGIN','LOGOUT','APPROVE','POST','EXPORT','BACKUP','RESTORE'];
const AL_ACT_COLOR = {
  CREATE :['#DCFCE7','#166534'], UPDATE :['#DBEAFE','#1E40AF'], DELETE :['#FEE2E2','#991B1B'],
  LOGIN  :['#E0E7FF','#3730A3'], LOGOUT :['#EDE9FE','#5B21B6'], APPROVE:['#D1FAE5','#065F46'],
  POST   :['#FEF3C7','#92400E'], EXPORT :['#E2E8F0','#334155'],
  BACKUP :['#CCFBF1','#0F766E'], RESTORE:['#FFE4D5','#9A3412'],
};
const auditList = () => S.data.audit_logs || (S.data.audit_logs = []);

/* Perekam jejak — dipanggil dari modul lain setiap terjadi perubahan */
async function logAudit(o){
  const rec = {
    id: Math.max(0, ...auditList().map(a=>a.id||0)) + 1,
    occurred_at: new Date().toISOString(),
    user_id: null, user_name: o.user || CURRENT_USER,
    table_name: o.table, module: o.module || null, activity: o.activity,
    record_id: o.record_id != null ? String(o.record_id) : null,
    record_label: o.label || null,
    changes: o.changes || [],
    ip_address: '127.0.0.1',            // di produksi diisi server dari header/socket
    user_agent: navigator.userAgent,
    status: o.status || 'Berhasil',
  };
  auditList().unshift(rec);             // terbaru di atas
  try{ await apiCall('/api/audit-logs','POST',rec); }catch(e){ /* jangan ganggu alur utama */ }
  return rec;
}
/* Bandingkan dua objek → daftar perubahan {field, before, after} */
function auditDiff(before, after, fields){
  const out = [];
  (fields || Object.keys(after || {})).forEach(f=>{
    const b = before ? before[f] : undefined, a = after ? after[f] : undefined;
    const norm = v => (v===undefined||v===null||v==='') ? '—'
      : Array.isArray(v) ? `${v.length} item` : (typeof v==='boolean' ? (v?'Ya':'Tidak') : String(v));
    if(norm(b) !== norm(a)) out.push({field:f, before:norm(b), after:norm(a)});
  });
  return out;
}
const alDT = v => { if(!v) return '—'; const d=new Date(v); if(isNaN(d)) return String(v);
  const p=n=>String(n).padStart(2,'0');
  const M=['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
  return `${p(d.getDate())}-${M[d.getMonth()]}-${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`; };
const alDate = v => (v||'').slice(0,10);

function renderAuditLogs(){
  S.al = S.al || {q:'', act:'', tbl:'', user:'', from:'', to:'', per:10, page:1, sort:'occurred_at', dir:-1};
  const st = S.al;
  const tables = [...new Set(auditList().map(a=>a.table_name))].sort();
  const users  = [...new Set(auditList().map(a=>a.user_name))].sort();
  $('#content').innerHTML = `
    <div class="card table-card">
      <div style="display:flex; align-items:flex-start; padding:18px 18px 4px">
        <div>
          <h3 style="margin:0 0 5px; font-size:15px; color:var(--navy)">Users Activity Log</h3>
          <div class="pm-note">${IC.info||'ⓘ'} Jejak audit bersifat append-only — tidak dapat diubah atau dihapus</div>
        </div>
        <span style="flex:1"></span>
        <button class="btn btn-sm" id="alXls" style="background:#22A565; color:#fff">${IC.download} Export Excel</button>
        <button class="btn btn-sm" id="alPdf" style="background:#22A565; color:#fff; margin-left:8px">${IC.download} Export PDF</button>
      </div>

      <div class="al-filters">
        <div class="f-item"><label class="set-lbl">Aktivitas</label>
          <select id="alAct"><option value="">Semua Aktivitas</option>
            ${AL_ACTS.map(a=>`<option ${st.act===a?'selected':''}>${a}</option>`).join('')}</select></div>
        <div class="f-item"><label class="set-lbl">Tabel</label>
          <select id="alTbl"><option value="">Semua Tabel</option>
            ${tables.map(t=>`<option ${st.tbl===t?'selected':''}>${esc(t)}</option>`).join('')}</select></div>
        <div class="f-item"><label class="set-lbl">Pengguna</label>
          <select id="alUser"><option value="">Semua Pengguna</option>
            ${users.map(u=>`<option ${st.user===u?'selected':''}>${esc(u)}</option>`).join('')}</select></div>
        <div class="f-item"><label class="set-lbl">Tanggal Mulai</label>
          <input type="date" id="alFrom" value="${esc(st.from)}"></div>
        <div class="f-item"><label class="set-lbl">Tanggal Akhir</label>
          <input type="date" id="alTo" value="${esc(st.to)}"></div>
        <div class="f-item" style="align-self:end">
          <button class="btn btn-ghost btn-sm" id="alReset">Reset Filter</button></div>
      </div>

      <div class="table-bar">
        <span class="muted" style="font-size:12.5px">Tampilkan
          <select class="mini" id="alPer">${[10,25,50,100].map(n=>`<option ${st.per===n?'selected':''}>${n}</option>`).join('')}</select> entri</span>
        <span class="bar-spacer"></span>
        <span class="muted" style="font-size:12.5px; margin-right:8px">Cari:</span>
        <input id="alQ" class="search" placeholder="kata kunci pencarian" value="${esc(st.q)}">
      </div>

      <div class="table-wrap">
        <table class="data">
          <thead><tr>
            ${[['user_name','Pengguna'],['table_name','Tabel'],['activity','Aktivitas'],['occurred_at','Tanggal']]
              .map(([k,l])=>`<th class="al-sort" data-k="${k}" style="cursor:pointer; white-space:nowrap">${l} <span class="muted">⇅</span></th>`).join('')}
            <th style="width:100px; text-align:center">Aksi</th>
          </tr></thead>
          <tbody id="alBody"></tbody>
        </table>
      </div>
      <div class="table-foot"><span id="alInfo"></span><span id="alPag" class="pager"></span></div>
    </div>`;
  const rerender = ()=>{ st.page=1; drawAuditTable(); };
  $('#alAct').addEventListener('change', e=>{ st.act=e.target.value; rerender(); });
  $('#alTbl').addEventListener('change', e=>{ st.tbl=e.target.value; rerender(); });
  $('#alUser').addEventListener('change', e=>{ st.user=e.target.value; rerender(); });
  $('#alFrom').addEventListener('change', e=>{ st.from=e.target.value; rerender(); });
  $('#alTo').addEventListener('change', e=>{ st.to=e.target.value; rerender(); });
  $('#alReset').addEventListener('click', ()=>{ S.al={q:'',act:'',tbl:'',user:'',from:'',to:'',per:st.per,page:1,sort:'occurred_at',dir:-1}; renderAuditLogs(); });
  $('#alPer').addEventListener('change', e=>{ st.per=+e.target.value; rerender(); });
  $('#alQ').addEventListener('input', e=>{ st.q=e.target.value; rerender(); });
  $('#alXls').addEventListener('click', exportAuditExcel);
  $('#alPdf').addEventListener('click', exportAuditPdf);
  $$('.al-sort').forEach(h=>h.addEventListener('click', ()=>{
    const k=h.dataset.k;
    if(st.sort===k) st.dir*=-1; else { st.sort=k; st.dir = k==='occurred_at' ? -1 : 1; }
    drawAuditTable();
  }));
  drawAuditTable();
}

function alRows(){
  const st = S.al, q = st.q.trim().toLowerCase();
  return auditList().filter(a=>{
    if(st.act && a.activity!==st.act) return false;
    if(st.tbl && a.table_name!==st.tbl) return false;
    if(st.user && a.user_name!==st.user) return false;
    const d = alDate(a.occurred_at);
    if(st.from && d < st.from) return false;
    if(st.to && d > st.to) return false;
    if(q && !`${a.user_name} ${a.table_name} ${a.module||''} ${a.activity} ${a.record_label||''}`.toLowerCase().includes(q)) return false;
    return true;
  }).sort((x,y)=>{
    const k=st.sort, a=x[k]||'', b=y[k]||'';
    return String(a).localeCompare(String(b)) * st.dir;
  });
}
function drawAuditTable(){
  const st = S.al, rows = alRows();
  const start = (st.page-1)*st.per, page = rows.slice(start, start+st.per);
  $('#alBody').innerHTML = page.length ? page.map(a=>{
    const [bg,fg] = AL_ACT_COLOR[a.activity] || ['#E2E8F0','#334155'];
    return `<tr>
      <td style="font-weight:600">${esc(a.user_name)}</td>
      <td class="muted"><code style="font-size:12px">${esc(a.table_name)}</code>
        ${a.module?`<span class="muted" style="display:block; font-size:11px">${esc(a.module)}</span>`:''}</td>
      <td><span class="chip" style="background:${bg}; color:${fg}; font-weight:700">${esc(a.activity)}</span></td>
      <td class="muted" style="white-space:nowrap; font-size:12.5px">${alDT(a.occurred_at)}</td>
      <td style="text-align:center">
        <button class="icon-btn al-view" data-id="${a.id}" title="Lihat detail">${IC.eye}</button></td>
    </tr>`;}).join('') : `<tr><td colspan="5" style="text-align:center;padding:30px;color:var(--muted)">Tidak ada aktivitas yang cocok dengan filter.</td></tr>`;
  $('#alInfo').textContent = rows.length
    ? `Menampilkan ${start+1} sampai ${Math.min(start+st.per, rows.length)} dari ${rows.length} entri`
    : 'Tidak ada entri';
  const pages = Math.max(1, Math.ceil(rows.length/st.per));
  const win = [];
  for(let i=1;i<=pages;i++) if(i===1||i===pages||Math.abs(i-st.page)<=2) win.push(i);
  let last=0;
  $('#alPag').innerHTML = `
    <button class="pg" ${st.page<=1?'disabled':''} data-p="${st.page-1}">Sebelumnya</button>
    ${win.map(i=>{ const gap = i-last>1 ? '<span class="pg-gap">…</span>' : ''; last=i;
      return `${gap}<button class="pg ${st.page===i?'on':''}" data-p="${i}">${i}</button>`; }).join('')}
    <button class="pg" ${st.page>=pages?'disabled':''} data-p="${st.page+1}">Selanjutnya</button>`;
  $$('#alPag .pg').forEach(b=>b.addEventListener('click', ()=>{ if(!b.disabled){ st.page=+b.dataset.p; drawAuditTable(); } }));
  $$('.al-view').forEach(b=>b.addEventListener('click', ()=>openAuditDetail(+b.dataset.id)));
}

/* Detail jejak — menampilkan seluruh field, termasuk nilai sebelum → sesudah */
function openAuditDetail(id){
  const a = auditList().find(x=>x.id===id);
  if(!a) return;
  const [bg,fg] = AL_ACT_COLOR[a.activity] || ['#E2E8F0','#334155'];
  const ch = a.changes || [];
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Detail jejak audit">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">LOG</div>
        <div><h2>Detail Aktivitas</h2>
          <div class="mh-sub">${esc(a.user_name)} · ${alDT(a.occurred_at)}</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="al-detail">
          <div><span>Pengguna</span><b>${esc(a.user_name)}</b></div>
          <div><span>Aktivitas</span><b><span class="chip" style="background:${bg};color:${fg};font-weight:700">${esc(a.activity)}</span></b></div>
          <div><span>Tabel</span><b><code>${esc(a.table_name)}</code></b></div>
          <div><span>Modul</span><b>${esc(a.module||'—')}</b></div>
          <div><span>ID Record</span><b>${esc(a.record_id||'—')}</b></div>
          <div><span>Data</span><b>${esc(a.record_label||'—')}</b></div>
          <div><span>Waktu</span><b>${alDT(a.occurred_at)}</b></div>
          <div><span>Status</span><b style="color:${a.status==='Gagal'?'#B91C1C':'#166534'}">${esc(a.status||'Berhasil')}</b></div>
          <div><span>Alamat IP</span><b><code>${esc(a.ip_address||'—')}</code></b></div>
          <div style="grid-column:1/-1"><span>Perangkat</span>
            <b style="font-weight:500; font-size:11.5px; color:var(--muted)">${esc((a.user_agent||'—').slice(0,120))}</b></div>
        </div>
        <div class="set-sect" style="margin-top:18px; font-size:13px">${IC.edit} Rincian Perubahan</div>
        ${ch.length ? `<div class="table-wrap"><table class="data mini-table">
            <thead><tr><th>Field</th><th>Nilai Sebelum</th><th>Nilai Sesudah</th></tr></thead>
            <tbody>${ch.map(c=>`<tr>
              <td style="font-weight:600"><code>${esc(c.field)}</code></td>
              <td style="color:#B91C1C">${esc(String(c.before))}</td>
              <td style="color:#166534">${esc(String(c.after))}</td>
            </tr>`).join('')}</tbody></table></div>`
          : `<div class="muted" style="font-size:12.5px; padding:8px 0">Tidak ada rincian perubahan field untuk aktivitas ini.</div>`}
      </div>
      <div class="modal-foot">
        <span class="muted" style="flex:1; font-size:11.5px">Entri jejak audit tidak dapat diubah maupun dihapus.</span>
        <button class="btn btn-ghost" id="alClose">Tutup</button>
      </div>
    </div>`);
  box.el.querySelector('#alClose').addEventListener('click', box.close);
}

/* ---------- Export ---------- */
function alFilterNote(){
  const st = S.al, f = [];
  if(st.act) f.push(`Aktivitas: ${st.act}`);
  if(st.tbl) f.push(`Tabel: ${st.tbl}`);
  if(st.user) f.push(`Pengguna: ${st.user}`);
  if(st.from) f.push(`Dari: ${fmtD(st.from)}`);
  if(st.to) f.push(`Sampai: ${fmtD(st.to)}`);
  if(st.q.trim()) f.push(`Cari: "${st.q.trim()}"`);
  return f.length ? f.join(' · ') : 'Tidak ada';
}
function exportAuditExcel(){
  if(!libsReady('xlsx')) return;
  const rows = alRows();
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.map((a,i)=>({
    'No':i+1, 'Waktu':alDT(a.occurred_at), 'Pengguna':a.user_name, 'Tabel':a.table_name,
    'Modul':a.module||'-', 'Aktivitas':a.activity, 'ID Record':a.record_id||'-',
    'Data':a.record_label||'-', 'Status':a.status||'Berhasil', 'Alamat IP':a.ip_address||'-',
    'Jumlah Perubahan':(a.changes||[]).length,
    'Rincian Perubahan':(a.changes||[]).map(c=>`${c.field}: ${c.before} → ${c.after}`).join('; ')||'-'
  }))), 'Users Activity Log');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Info':'Total Entri (terfilter)','Nilai':rows.length},
    {'Info':'Total Entri (keseluruhan)','Nilai':auditList().length},
    ...AL_ACTS.map(a=>({'Info':`Aktivitas ${a}`,'Nilai':auditList().filter(x=>x.activity===a).length})),
    {'Info':'Filter Aktif','Nilai':alFilterNote()},
    {'Info':'Sifat Data','Nilai':'Append-only — tidak dapat diubah atau dihapus'},
    {'Info':'Tanggal Export','Nilai':TODAY.toLocaleDateString('id-ID')},
    {'Info':'Diekspor Oleh','Nilai':CURRENT_USER},
  ]), 'Info');
  XLSX.writeFile(wb, `ecclivion-audit-logs-${today8()}.xlsx`);
  logAudit({table:'audit_logs', module:'Audit Logs', activity:'EXPORT',
    label:`Export Excel — ${rows.length} entri`});
  toast(`Excel audit logs (${rows.length} entri) berhasil diunduh`);
}
function exportAuditPdf(){
  if(!libsReady('pdf')) return;
  const rows = alRows();
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Users Activity Log — Jejak Audit',
    `${rows.length} entri · append-only · ${TODAY.toLocaleDateString('id-ID')}`);
  doc.setFont('helvetica','italic'); doc.setFontSize(8.5); doc.setTextColor(122,82,0);
  doc.text(`Filter aktif — ${alFilterNote()}`, 28, y); y += 14;
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['Waktu','Pengguna','Tabel','Modul','Aktivitas','Data','IP','Status']],
    body: rows.map(a=>[alDT(a.occurred_at), a.user_name, a.table_name, a.module||'—',
      a.activity, a.record_label||'—', a.ip_address||'—', a.status||'Berhasil']),
    columnStyles:{0:{cellWidth:96}, 1:{cellWidth:110, fontStyle:'bold'}, 2:{cellWidth:70},
      4:{cellWidth:62, halign:'center'}, 6:{cellWidth:70}, 7:{cellWidth:52, halign:'center'}}
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-audit-logs-${today8()}.pdf`);
  logAudit({table:'audit_logs', module:'Audit Logs', activity:'EXPORT',
    label:`Export PDF — ${rows.length} entri`});
  toast(`PDF audit logs (${rows.length} entri) berhasil diunduh`);
}

/* ============================================================
   PENGATURAN — BACKUP & RESTORE
   Enkripsi dilakukan di SISI KLIEN: AES-256-GCM (mode terautentikasi),
   kunci diturunkan dari frasa sandi dengan PBKDF2-SHA256 210.000 iterasi.
   Frasa sandi tidak pernah dikirim ke server dan tidak pernah disimpan.
   ============================================================ */
const BR_MAGIC   = 'ECCLIVION-BACKUP';
const BR_FMT     = 2;                 // versi format amplop backup
const BR_SCHEMA  = '1.4.0';           // versi skema database
const BR_APP     = '1.4.0';
const BR_KDF_IT  = 210000;
const BR_MIN_PASS = 12;
const backupList  = () => S.data.backups || (S.data.backups = []);
const restoreList = () => S.data.restore_history || (S.data.restore_history = []);

/* Tabel yang ikut disalin.
   PENTING: daftar diturunkan OTOMATIS dari data yang hidup, bukan diketik manual —
   daftar manual terbukti mudah ketinggalan saat tabel baru ditambahkan, dan backup
   yang tidak lengkap justru MENGHILANGKAN data ketika di-restore.
   Riwayat backup & restore sengaja dikecualikan agar tidak ikut tertimpa. */
const BR_EXCLUDE = ['backups','restore_history'];
const brTables = () => Object.keys(S.data).filter(k=>!BR_EXCLUDE.includes(k)).sort();
/* Tabel inti yang WAJIB ada di dalam backup — dipakai memvalidasi berkas saat restore */
const BR_CORE = ['accounts','members','settings','app_users','roles','permissions',
  'opening_balance','general_journals','cash_receipts','cash_expenses','assets'];

const brBytes = n => n<1024 ? `${n} B` : n<1048576 ? `${(n/1024).toFixed(1)} KB` : `${(n/1048576).toFixed(2)} MB`;
const brDT = v => { if(!v) return '—'; const d=new Date(v); if(isNaN(d)) return String(v);
  const p=x=>String(x).padStart(2,'0');
  return `${p(d.getDate())}-${['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'][d.getMonth()]}-${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`; };
/* Base64 per potongan — menyebar ratusan ribu byte sekaligus akan meluapkan call stack */
function b64enc(buf){
  const bytes = new Uint8Array(buf), CH = 0x8000;
  let s = '';
  for(let i=0; i<bytes.length; i+=CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i+CH));
  return btoa(s);
}
const b64dec = s => Uint8Array.from(atob(s), c=>c.charCodeAt(0));

async function brSha256(text){
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(h)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
async function brKey(pass, salt){
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    {name:'PBKDF2', salt, iterations:BR_KDF_IT, hash:'SHA-256'},
    base, {name:'AES-GCM', length:256}, false, ['encrypt','decrypt']);
}
/* Kekuatan frasa sandi — dicek sebelum dipakai, bukan sesudah data bocor */
function brPassIssues(p){
  const bad = [];
  if(p.length < BR_MIN_PASS) bad.push(`minimal ${BR_MIN_PASS} karakter`);
  if(!/[A-Z]/.test(p)) bad.push('satu huruf besar');
  if(!/[a-z]/.test(p)) bad.push('satu huruf kecil');
  if(!/[0-9]/.test(p)) bad.push('satu angka');
  return bad;
}
/* Kumpulkan seluruh data menjadi satu salinan */
function brSnapshot(){
  const data = {}; let rows = 0;
  brTables().forEach(t=>{
    const v = S.data[t];
    if(v === undefined) return;
    data[t] = v;
    rows += Array.isArray(v) ? v.length : 1;
  });
  return {data, tables:Object.keys(data).length, rows};
}

function renderBackupRestore(){
  S.br = S.br || {busy:false};
  const bl = backupList();
  const canManageBackup = hasPerm('manage_backup');
  const brDis = canManageBackup ? '' : 'disabled';
  $('#content').innerHTML = `
    ${!canManageBackup ? `<div class="pm-note" style="margin:0 0 14px">${IC.info||'\u24d8'} Anda hanya memiliki izin <b>view_backup</b>. Pembuatan backup dan restore tidak tersedia.</div>` : ''}
    <div class="br-grid">
      <div class="card br-card">
        <div class="br-ico" style="color:#22A565">${IC.download}</div>
        <h3>Buat Backup</h3>
        <p>Buat salinan lengkap database yang terenkripsi dengan <b>AES-256-GCM</b>. Berkas backup akan otomatis diunduh dan metadatanya disimpan di server.</p>
        <div class="f-item" style="text-align:left; margin-top:6px">
          <label class="set-lbl">Frasa Sandi Enkripsi <span class="req">*</span></label>
          <input type="password" id="brPass" autocomplete="new-password" placeholder="Minimal ${BR_MIN_PASS} karakter" ${brDis}>
        </div>
        <div class="f-item" style="text-align:left">
          <label class="set-lbl">Konfirmasi Frasa Sandi <span class="req">*</span></label>
          <input type="password" id="brPass2" autocomplete="new-password" placeholder="Ulangi frasa sandi" ${brDis}>
        </div>
        <div class="f-item" style="text-align:left">
          <label class="set-lbl">Catatan (opsional)</label>
          <input id="brNote" placeholder="mis. Sebelum tutup buku Juni" ${brDis}>
        </div>
        <button class="btn btn-lg" id="brCreate" style="background:#22A565; color:#fff; width:100%" ${brDis}>
          ${IC.download} Buat Backup Sekarang</button>
        <div class="br-warn" style="background:#FEF6E7; color:#8A6100; margin-top:12px">
          ${IC.info||'ⓘ'} Frasa sandi <b>tidak disimpan di mana pun</b>. Bila hilang, backup tidak dapat dipulihkan oleh siapa pun — termasuk Super Admin.
        </div>
      </div>

      <div class="card br-card">
        <div class="br-ico" style="color:#F0871E">${IC.upload||IC.download}</div>
        <h3>Restore Database</h3>
        <p>Unggah berkas backup terenkripsi (<code>.enc</code>) untuk mengembalikan database ke kondisi sebelumnya.
          <b style="color:#C23333">Peringatan: data saat ini akan ditimpa!</b></p>
        <div class="f-item" style="text-align:left; margin-top:6px">
          <label class="set-lbl">Berkas Backup (.enc) <span class="req">*</span></label>
          <input type="file" id="brFile" accept=".enc" ${brDis}>
        </div>
        <div class="f-item" style="text-align:left">
          <label class="set-lbl">Frasa Sandi Berkas <span class="req">*</span></label>
          <input type="password" id="brRPass" autocomplete="off" placeholder="Frasa sandi saat backup dibuat" ${brDis}>
        </div>
        <button class="btn btn-lg" id="brRestore" style="background:#F0871E; color:#fff; width:100%" ${brDis}>
          ${IC.upload||IC.download} Restore Dari File</button>
        <div class="br-warn" style="background:#FDECEC; color:#A32222; margin-top:12px">
          ${IC.info||'ⓘ'} Sebelum menimpa, Ecclivion otomatis membuat <b>backup pengaman</b> dari data saat ini, dan meminta Anda mengetik ulang konfirmasi.
        </div>
      </div>
    </div>

    <div class="card" style="margin-top:18px; padding:0">
      <div style="display:flex; align-items:center; padding:16px 18px 12px; border-bottom:1px solid var(--line)">
        <h3 style="margin:0; font-size:15px; color:var(--navy); display:flex; align-items:center; gap:8px">
          ${IC.eye} Riwayat Backup</h3>
        <span style="flex:1"></span>
        <span class="chip flat">${bl.length} file</span>
      </div>
      <div id="brHist"></div>
    </div>

    <div class="card" style="margin-top:18px; padding:0">
      <div style="display:flex; align-items:center; padding:16px 18px 12px; border-bottom:1px solid var(--line)">
        <h3 style="margin:0; font-size:15px; color:var(--navy)">Riwayat Restore</h3>
        <span style="flex:1"></span>
        <span class="chip flat">${restoreList().length} kali</span>
      </div>
      <div id="brRHist"></div>
    </div>`;
  $('#brCreate').addEventListener('click', createBackup);
  $('#brRestore').addEventListener('click', restoreBackup);
  drawBackupHistory();
  drawRestoreHistory();
}

function drawBackupHistory(){
  const bl = backupList();
  $('#brHist').innerHTML = bl.length ? `
    <div class="table-wrap"><table class="data">
      <thead><tr>
        <th>Nama File</th><th>Dibuat</th><th>Oleh</th><th>Jenis</th>
        <th style="text-align:right">Ukuran</th><th style="text-align:center">Tabel / Baris</th>
        <th>Skema</th><th>Checksum</th><th>Enkripsi</th><th>Status</th>
        <th style="width:90px; text-align:center">Aksi</th>
      </tr></thead>
      <tbody>${bl.map(b=>`<tr>
        <td style="font-weight:600"><code style="font-size:11.5px">${esc(b.file_name)}</code>
          ${b.note?`<span class="muted" style="display:block; font-size:11px">${esc(b.note)}</span>`:''}</td>
        <td class="muted" style="white-space:nowrap; font-size:12px">${brDT(b.created_at)}</td>
        <td class="muted" style="font-size:12px">${esc(b.created_by)}</td>
        <td><span class="chip flat" style="font-size:10px">${esc(b.kind)}</span></td>
        <td style="text-align:right; font-size:12px">${brBytes(b.size_bytes)}</td>
        <td style="text-align:center; font-size:12px">${b.table_count} / ${b.row_count}</td>
        <td class="muted" style="font-size:12px">${esc(b.schema_version)}</td>
        <td><code style="font-size:11px" title="SHA-256: ${esc(b.checksum)}">${esc((b.checksum||'').slice(0,10))}…</code></td>
        <td class="muted" style="font-size:11px">${esc(b.cipher)}</td>
        <td><span class="chip" style="${b.status==='Tersedia'?'background:#22C55E;color:#fff':'background:#FEE2E2;color:#991B1B'}">${esc(b.status)}</span></td>
        <td style="text-align:center; white-space:nowrap">
          <button class="icon-btn br-info" data-id="${b.id}" title="Detail">${IC.eye}</button>
          <button class="icon-btn danger br-del" data-id="${b.id}" title="Hapus" ${canManageBackup?'':'disabled'}>${IC.trash}</button>
        </td>
      </tr>`).join('')}</tbody>
    </table></div>`
    : `<div style="text-align:center; padding:44px; color:var(--muted)">
        <div style="opacity:.35; margin-bottom:8px">${IC.eye}</div>
        Belum ada backup yang tersimpan di server.</div>`;
  $$('.br-del').forEach(b=>b.addEventListener('click', async ()=>{
    const bk = backupList().find(x=>x.id===+b.dataset.id);
    if(!confirm(`Hapus catatan backup "${bk.file_name}"?\nBerkas .enc yang sudah Anda unduh tidak ikut terhapus.`)) return;
    try{ await apiCall(`/api/backups/${bk.id}`,'DELETE'); }catch(e){}
    S.data.backups = backupList().filter(x=>x.id!==bk.id);
    logAudit({table:'backups', module:'Backup & Restore', activity:'DELETE',
      record_id:bk.id, label:bk.file_name,
      changes:[{field:'status', before:'Tersedia', after:'Dihapus'}]});
    toast('Catatan backup dihapus'); renderBackupRestore();
  }));
  $$('.br-info').forEach(b=>b.addEventListener('click', ()=>openBackupInfo(+b.dataset.id)));
}
function drawRestoreHistory(){
  const rl = restoreList();
  $('#brRHist').innerHTML = rl.length ? `
    <div class="table-wrap"><table class="data">
      <thead><tr><th>Waktu</th><th>Oleh</th><th>Berkas Sumber</th><th>Backup Pengaman</th>
        <th style="text-align:center">Tabel / Baris</th><th>Status</th><th>Keterangan</th></tr></thead>
      <tbody>${rl.map(r=>`<tr>
        <td class="muted" style="white-space:nowrap; font-size:12px">${brDT(r.restored_at)}</td>
        <td style="font-size:12px">${esc(r.restored_by)}</td>
        <td><code style="font-size:11.5px">${esc(r.source_file)}</code></td>
        <td><code style="font-size:11px; color:var(--muted)">${esc(r.backup_taken||'—')}</code></td>
        <td style="text-align:center; font-size:12px">${r.table_count??'—'} / ${r.row_count??'—'}</td>
        <td><span class="chip" style="${r.status==='Berhasil'?'background:#22C55E;color:#fff':r.status==='Gagal'?'background:#FEE2E2;color:#991B1B':'background:#E2E8F0;color:#475569'}">${esc(r.status)}</span></td>
        <td class="muted" style="font-size:11.5px">${esc(r.failure_reason||'—')}</td>
      </tr>`).join('')}</tbody></table></div>`
    : `<div style="text-align:center; padding:32px; color:var(--muted); font-size:13px">Belum pernah dilakukan restore.</div>`;
}
function openBackupInfo(id){
  const b = backupList().find(x=>x.id===id); if(!b) return;
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Detail backup">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:10px">BAK</div>
        <div><h2>Detail Backup</h2><div class="mh-sub">${esc(b.file_name)}</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="al-detail">
          <div><span>Dibuat</span><b>${brDT(b.created_at)}</b></div>
          <div><span>Oleh</span><b>${esc(b.created_by)}</b></div>
          <div><span>Jenis</span><b>${esc(b.kind)}</b></div>
          <div><span>Ukuran</span><b>${brBytes(b.size_bytes)}</b></div>
          <div><span>Jumlah Tabel</span><b>${b.table_count}</b></div>
          <div><span>Jumlah Baris</span><b>${b.row_count}</b></div>
          <div><span>Versi Skema</span><b>${esc(b.schema_version)}</b></div>
          <div><span>Versi Aplikasi</span><b>${esc(b.app_version||'—')}</b></div>
          <div><span>Algoritma</span><b>${esc(b.cipher)}</b></div>
          <div><span>Turunan Kunci</span><b style="font-size:11.5px">${esc(b.kdf)}</b></div>
          <div style="grid-column:1/-1"><span>Checksum SHA-256 (data asli)</span>
            <b><code style="font-size:11px; word-break:break-all">${esc(b.checksum)}</code></b></div>
          ${b.note?`<div style="grid-column:1/-1"><span>Catatan</span><b>${esc(b.note)}</b></div>`:''}
        </div>
        <div class="br-warn" style="background:#EAF1FB; color:#1257A6; margin-top:14px">
          ${IC.info||'ⓘ'} Checksum dihitung dari data <b>sebelum</b> dienkripsi. Saat restore, Ecclivion menghitung ulang checksum berkas dan menolak bila tidak cocok.
        </div>
      </div>
      <div class="modal-foot"><span style="flex:1"></span>
        <button class="btn btn-ghost" id="brClose">Tutup</button></div>
    </div>`);
  box.el.querySelector('#brClose').addEventListener('click', box.close);
}

/* ---------- BUAT BACKUP ---------- */
async function createBackup(){
  const pass = $('#brPass').value, pass2 = $('#brPass2').value, note = $('#brNote').value.trim();
  const issues = brPassIssues(pass);
  if(issues.length){ Swal.fire('Frasa sandi belum memenuhi syarat:\n• ' + issues.join('\n• ')); return; }
  if(pass !== pass2){ Swal.fire('Konfirmasi frasa sandi tidak cocok.'); return; }
  const btn = $('#brCreate'); btn.disabled = true; btn.textContent = 'Mengenkripsi…';
  try{
    const snap = brSnapshot();
    const payload = JSON.stringify(snap.data);
    const checksum = await brSha256(payload);                 // checksum data ASLI
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv   = crypto.getRandomValues(new Uint8Array(12));
    const key  = await brKey(pass, salt);
    const ct   = await crypto.subtle.encrypt({name:'AES-GCM', iv}, key, new TextEncoder().encode(payload));

    const stamp = new Date();
    const p = n=>String(n).padStart(2,'0');
    const fname = `ecclivion-backup-${stamp.getFullYear()}${p(stamp.getMonth()+1)}${p(stamp.getDate())}-${p(stamp.getHours())}${p(stamp.getMinutes())}${p(stamp.getSeconds())}.enc`;

    // Amplop: metadata terbuka + data terenkripsi
    const envelope = {
      magic: BR_MAGIC, format: BR_FMT,
      created_at: stamp.toISOString(), created_by: CURRENT_USER,
      app_version: BR_APP, schema_version: BR_SCHEMA,
      tables: snap.tables, rows: snap.rows,
      checksum,                                               // SHA-256 data asli
      cipher: 'AES-256-GCM', kdf: `PBKDF2-SHA256-${BR_KDF_IT}`,
      salt: b64enc(salt), iv: b64enc(iv), ciphertext: b64enc(ct),
      note: note || null,
    };
    const blob = new Blob([JSON.stringify(envelope)], {type:'application/octet-stream'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href=url; a.download=fname; a.click();
    URL.revokeObjectURL(url);

    const meta = {id: Math.max(0,...backupList().map(x=>x.id||0))+1, file_name:fname,
      created_at: envelope.created_at, created_by: CURRENT_USER, size_bytes: blob.size,
      table_count: snap.tables, row_count: snap.rows, schema_version: BR_SCHEMA,
      app_version: BR_APP, checksum, cipher:'AES-256-GCM', kdf:`PBKDF2-SHA256-${BR_KDF_IT}`,
      kind:'Manual', status:'Tersedia', note: note||null};
    backupList().unshift(meta);
    try{ await apiCall('/api/backups','POST',meta); }catch(e){}
    logAudit({table:'backups', module:'Backup & Restore', activity:'BACKUP',
      record_id:meta.id, label:fname,
      changes:[{field:'cakupan', before:'—', after:`${snap.tables} tabel · ${snap.rows} baris`}]});
    toast(`Backup dibuat — ${snap.tables} tabel, ${snap.rows} baris (${brBytes(blob.size)})`);
    renderBackupRestore();
  }catch(err){
    console.error(err);
    logAudit({table:'backups', module:'Backup & Restore', activity:'BACKUP',
      label:'Backup gagal', status:'Gagal'});
    Swal.fire('Backup gagal dibuat: ' + err.message);
    btn.disabled=false; btn.textContent='Buat Backup Sekarang';
  }
}

/* ---------- RESTORE ---------- */
async function restoreBackup(){
  const f = $('#brFile').files[0], pass = $('#brRPass').value;
  if(!f){ Swal.fire('Pilih berkas backup (.enc) terlebih dahulu.'); return; }
  if(!/\.enc$/i.test(f.name)){ Swal.fire('Berkas harus berekstensi .enc'); return; }
  if(!pass){ Swal.fire('Frasa sandi wajib diisi.'); return; }

  const fail = (reason) => {
    restoreList().unshift({id:Math.max(0,...restoreList().map(x=>x.id||0))+1,
      restored_at:new Date().toISOString(), restored_by:CURRENT_USER, source_file:f.name,
      backup_taken:null, table_count:null, row_count:null, status:'Gagal', failure_reason:reason});
    logAudit({table:'restore_history', module:'Backup & Restore', activity:'RESTORE',
      label:f.name, status:'Gagal', changes:[{field:'alasan', before:'—', after:reason}]});
    Swal.fire('Restore dibatalkan.\n\n' + reason);
    renderBackupRestore();
  };

  let env;
  try{ env = JSON.parse(await f.text()); }
  catch(e){ return fail('Berkas tidak dapat dibaca — kemungkinan rusak atau bukan backup Ecclivion.'); }

  // Pemeriksaan berlapis SEBELUM data disentuh
  if(env.magic !== BR_MAGIC) return fail('Berkas ini bukan backup Ecclivion.');
  if(env.format > BR_FMT) return fail(`Format backup (v${env.format}) lebih baru daripada yang dikenali aplikasi (v${BR_FMT}). Perbarui Ecclivion terlebih dahulu.`);
  if(env.schema_version !== BR_SCHEMA)
    return fail(`Versi skema tidak cocok. Berkas: ${env.schema_version}, aplikasi: ${BR_SCHEMA}.`);
  if(!env.salt || !env.iv || !env.ciphertext) return fail('Berkas tidak lengkap — bagian terenkripsi hilang.');

  let plain;
  try{
    const key = await brKey(pass, b64dec(env.salt));
    const pt  = await crypto.subtle.decrypt({name:'AES-GCM', iv:b64dec(env.iv)}, key, b64dec(env.ciphertext));
    plain = new TextDecoder().decode(pt);
  }catch(e){
    // AES-GCM gagal bila frasa sandi salah ATAU berkas diutak-atik — keduanya harus ditolak
    return fail('Frasa sandi salah, atau berkas telah diubah/rusak sehingga gagal diautentikasi (AES-GCM).');
  }

  // Verifikasi integritas: checksum harus cocok
  const sum = await brSha256(plain);
  if(sum !== env.checksum)
    return fail(`Checksum tidak cocok — isi backup tidak utuh.\nDiharapkan: ${env.checksum.slice(0,16)}…\nDitemukan:  ${sum.slice(0,16)}…`);

  let parsed;
  try{ parsed = JSON.parse(plain); }catch(e){ return fail('Isi backup tidak dapat diurai.'); }
  const tbls = Object.keys(parsed);
  // Tolak backup yang tidak lengkap — me-restore-nya justru akan menghilangkan data
  const missing = BR_CORE.filter(t=>!(t in parsed));
  if(missing.length)
    return fail(`Backup tidak lengkap — tabel inti berikut tidak ada:\n• ${missing.join('\n• ')}\n\nMe-restore berkas ini akan menghilangkan data tersebut.`);
  const rows = tbls.reduce((s,t)=>s + (Array.isArray(parsed[t]) ? parsed[t].length : 1), 0);

  // Konfirmasi bertingkat — tindakan ini merusak, jadi tidak boleh sekali klik
  const ok = confirm(
    `PERIKSA SEBELUM MENIMPA\n\n` +
    `Berkas    : ${f.name}\n` +
    `Dibuat    : ${brDT(env.created_at)} oleh ${env.created_by || '—'}\n` +
    `Cakupan   : ${env.tables} tabel · ${env.rows} baris\n` +
    `Skema     : ${env.schema_version} (cocok)\n` +
    `Checksum  : cocok ✓\n` +
    `Enkripsi  : ${env.cipher} — berhasil diautentikasi ✓\n\n` +
    `SELURUH DATA SAAT INI AKAN DITIMPA.\nSebuah backup pengaman akan dibuat lebih dulu.\n\nLanjutkan?`);
  if(!ok){
    restoreList().unshift({id:Math.max(0,...restoreList().map(x=>x.id||0))+1,
      restored_at:new Date().toISOString(), restored_by:CURRENT_USER, source_file:f.name,
      backup_taken:null, table_count:env.tables, row_count:env.rows,
      status:'Dibatalkan', failure_reason:'Dibatalkan oleh pengguna'});
    renderBackupRestore();
    return;
  }
  const typed = prompt('Ketik RESTORE (huruf besar) untuk menegaskan penimpaan data:');
  if(typed !== 'RESTORE'){ return fail('Konfirmasi ketik ulang tidak sesuai.'); }

  // Backup pengaman otomatis SEBELUM menimpa — supaya restore yang keliru masih bisa dibalikkan
  const snap = brSnapshot();
  const stamp = new Date(); const p = n=>String(n).padStart(2,'0');
  const safeName = `ecclivion-prerestore-${stamp.getFullYear()}${p(stamp.getMonth()+1)}${p(stamp.getDate())}-${p(stamp.getHours())}${p(stamp.getMinutes())}${p(stamp.getSeconds())}.enc`;
  const safeSum = await brSha256(JSON.stringify(snap.data));
  const safeMeta = {id: Math.max(0,...backupList().map(x=>x.id||0))+1, file_name:safeName,
    created_at:stamp.toISOString(), created_by:CURRENT_USER,
    size_bytes: JSON.stringify(snap.data).length, table_count:snap.tables, row_count:snap.rows,
    schema_version:BR_SCHEMA, app_version:BR_APP, checksum:safeSum,
    cipher:'AES-256-GCM', kdf:`PBKDF2-SHA256-${BR_KDF_IT}`, kind:'Pra-Restore',
    status:'Tersedia', note:`Dibuat otomatis sebelum restore dari ${f.name}`};
  backupList().unshift(safeMeta);
  try{ await apiCall('/api/backups','POST',safeMeta); }catch(e){}

  // Timpa data
  Object.keys(parsed).forEach(t=>{ S.data[t] = parsed[t]; });

  restoreList().unshift({id:Math.max(0,...restoreList().map(x=>x.id||0))+1,
    restored_at:new Date().toISOString(), restored_by:CURRENT_USER, source_file:f.name,
    backup_taken:safeName, table_count:tbls.length, row_count:rows,
    status:'Berhasil', failure_reason:null});
  try{ await apiCall('/api/restores','POST',{restored_by:CURRENT_USER, source_file:f.name,
    backup_taken:safeName, table_count:tbls.length, row_count:rows, status:'Berhasil'}); }catch(e){}
  logAudit({table:'restore_history', module:'Backup & Restore', activity:'RESTORE',
    label:f.name, changes:[
      {field:'sumber', before:'—', after:f.name},
      {field:'cakupan', before:'—', after:`${tbls.length} tabel · ${rows} baris`},
      {field:'backup_pengaman', before:'—', after:safeName}]});
  toast(`Restore berhasil — ${tbls.length} tabel, ${rows} baris dipulihkan`);
  renderBackupRestore();
}
