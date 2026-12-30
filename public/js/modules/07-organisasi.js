/* Ecclivion — 07-organisasi.js
   Kegiatan, Sinode, Klasis, Gereja, Pendeta
   Bagian dari app.js yang dipecah per modul. Urutan pemuatan
   ditentukan di index.html dan tidak boleh diubah. */
"use strict";
/* ============================================================
   KEGIATAN
   ============================================================ */
const ACT_TYPES = ['Pengeluaran', 'Penerimaan'];
const apiActAdd = a => apiCall('/api/activities', 'POST', a);
const apiActSave = a => apiCall(`/api/activities/${encodeURIComponent(a.code)}`, 'PUT', a);
const apiActDelete = c => apiCall(`/api/activities/${encodeURIComponent(c)}`, 'DELETE');

function renderActivities() {
  S.keg = S.keg || { q: '', dept: '', type: '' };
  const canManageDept = hasPerm('manage_department');
  const depts = (S.data.departments || []).map(d => d.name || d).filter(Boolean).sort();
  $('#content').innerHTML = `
    <div class="toolbar">
      <div class="search-wrap">${IC.search}
        <input class="search-input" id="kgQ" type="search" placeholder="Cari kode, nama kegiatan, atau deskripsi…" value="${esc(S.keg.q)}" aria-label="Cari kegiatan">
      </div>
      <select class="mini" id="kgDept" aria-label="Filter departemen">
        <option value="">Semua Departemen</option>
        ${fOptionTags(depts, (S.data.activities||[]).map(a=>a.department), S.keg.dept)}
      </select>
      <select class="mini" id="kgType" aria-label="Filter tipe">
        <option value="">Semua Tipe</option>
        ${fOptionTags(ACT_TYPES, (S.data.activities||[]).map(a=>a.type), S.keg.type)}
      </select>
      ${fResetBtn('kgReset', ['q','dept','type'].filter(k=>String(S.keg[k]||'').trim()).length)}
      <button class="btn btn-ghost" id="kgPdf" style="margin-left:auto" title="Unduh daftar kegiatan sebagai PDF (sesuai filter aktif)">${IC.download} PDF</button>
      <button class="btn btn-ghost" id="kgXls" title="Unduh daftar kegiatan sebagai Excel (sesuai filter aktif)">${IC.download} Excel</button>
      <button class="btn btn-gold" id="kgAdd" ${canManageDept?'':'disabled'}>${IC.plus} Tambah Kegiatan</button>
    </div>
    <div class="card table-card">
      <div class="table-wrap">
        <table class="data">
          <thead><tr>
            <th style="width:56px">Nomor</th><th style="width:110px">Kode</th><th>Nama Kegiatan</th>
            <th>Departemen</th><th>Tipe</th><th>Deskripsi</th><th>Status</th><th style="width:90px"></th>
          </tr></thead>
          <tbody id="kgBody"></tbody>
        </table>
      </div>
      <div class="table-foot"><span id="kgInfo"></span></div>
    </div>`;
  $('#kgReset')?.addEventListener('click', ()=>{
    Object.assign(S.keg, { q:'', dept:'', type:'', page:1 }); renderActivities(); });
  $('#kgQ').addEventListener('input', e => { S.keg.q = e.target.value; drawActivityTable(); });
  $('#kgDept').addEventListener('change', e => { S.keg.dept = e.target.value; drawActivityTable(); });
  $('#kgType').addEventListener('change', e => { S.keg.type = e.target.value; drawActivityTable(); });
  $('#kgAdd').addEventListener('click', (e) => { if (!canManageDept || e.currentTarget.disabled) return; openActivityForm(null); });
  $('#kgPdf').addEventListener('click', exportActivitiesPdf);
  $('#kgXls').addEventListener('click', exportActivitiesExcel);
  drawActivityTable();
}

function activityRows() {
  const q = S.keg.q.trim().toLowerCase();
  return (S.data.activities || []).filter(a => {
    if (!fEq(a.department, S.keg.dept)) return false;
    if (!fEq(a.type, S.keg.type)) return false;
    if (q && ![a.code, a.name, a.description, a.department].some(v => (v || '').toLowerCase().includes(q))) return false;
    return true;
  }).sort((a, b) => a.code.localeCompare(b.code));
}

function drawActivityTable() {
  const rows = activityRows();
  const canManageDept = hasPerm('manage_department');
  $('#kgBody').innerHTML = rows.length ? rows.map((a, i) => `
    <tr>
      <td class="muted">${i + 1}</td>
      <td class="coa-code">${esc(a.code)}</td>
      <td><div class="nm">${esc(a.name)}</div></td>
      <td>${esc(a.department || '—')}</td>
      <td><span class="badge ${a.type === 'Penerimaan' ? 'aktif' : 'rel'}">${esc(a.type)}</span></td>
      <td class="muted">${esc(a.description || '—')}</td>
      <td><span class="badge ${a.status === 'Aktif' ? 'aktif' : 'meninggal'}">${esc(a.status)}</span></td>
      <td class="row-act" style="text-align:right">
        <button class="icon-btn kg-edit" data-code="${esc(a.code)}" title="Ubah" aria-label="Ubah kegiatan" ${canManageDept?'':'disabled'}>${IC.edit}</button>
        <button class="icon-btn danger kg-del" data-code="${esc(a.code)}" title="Hapus" aria-label="Hapus kegiatan" ${canManageDept?'':'disabled'}>✕</button>
      </td>
    </tr>`).join('') : `<tr><td colspan="8" style="text-align:center;padding:34px;color:var(--muted)">Tidak ada kegiatan yang cocok.</td></tr>`;
  $('#kgInfo').textContent = `${fmtN(rows.length)} dari ${fmtN((S.data.activities || []).length)} kegiatan`;
  const find = code => S.data.activities.find(a => a.code === code);
  $$('.kg-edit').forEach(b => b.addEventListener('click', () => openActivityForm(find(b.dataset.code))));
  $$('.kg-del').forEach(b => b.addEventListener('click', async () => {
    const a = find(b.dataset.code);
    if (!confirm(`Hapus kegiatan ${a.code} — ${a.name}?`)) return;
    try {
      await apiActDelete(a.code);
      S.data.activities = S.data.activities.filter(x => x.code !== a.code);
      toast('Kegiatan dihapus'); drawActivityTable();
    } catch (err) { Swal.fire(err.message); }
  }));
}

function openActivityForm(item) {
  const isNew = !item;
  const canManage = hasPerm('manage_department');
  if (isNew && !canManage) {
    Swal.fire('Anda tidak memiliki izin untuk menambah kegiatan.');
    return;
  }
  const v = item || { code: '', name: '', department: '', type: 'Pengeluaran', description: '', status: 'Aktif' };
  const depts = (S.data.departments || []).map(d => d.name || d).filter(Boolean).sort();
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="${isNew ? 'Tambah' : 'Ubah'} kegiatan">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">${isNew ? '+' : 'KGT'}</div>
        <div><h2>${isNew ? 'Tambah Kegiatan' : (canManage ? 'Ubah Kegiatan' : 'Detail Kegiatan')}</h2>
        <div class="mh-sub">Kegiatan · Aktivitas penerimaan &amp; pengeluaran</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="form-grid">
          ${fInput('code', 'Kode *', v.code)}
          ${fInput('name', 'Nama Kegiatan *', v.name)}
          <div class="f-item"><label for="f_department">Departemen</label>
            <select id="f_department" name="department">
              <option value="">-- Pilih Departemen --</option>
              ${depts.map(d => `<option value="${esc(d)}" ${v.department === d ? 'selected' : ''}>${esc(d)}</option>`).join('')}
            </select>
          </div>
          ${fSelect('type', 'Tipe *', v.type, ACT_TYPES)}
          ${fSelect('status', 'Status *', v.status, ['Aktif', 'Nonaktif'])}
          ${fInput('description', 'Deskripsi', v.description || '', 'text', true)}
        </div>
        <div class="empty-note" style="margin-top:12px">Kode mengikuti pola bertingkat seperti <b>01.00.01.01</b>.
          Kegiatan bertipe <b>Penerimaan</b>/<b>Pengeluaran</b> akan menjadi pilihan aktivitas pada modul Keuangan.</div>
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" id="cancelBtn">${canManage ? 'Batal' : 'Tutup'}</button>
        ${canManage ? `<button class="btn btn-gold" id="saveBtn">${isNew ? 'Simpan Kegiatan' : 'Simpan Perubahan'}</button>` : ''}
      </div>
    </div>`);
  if (!isNew) box.el.querySelector('[name="code"]').disabled = true;
  if (!canManage) box.el.querySelectorAll('input, select, textarea').forEach(el => el.disabled = true);
  const f = n => box.el.querySelector(`[name="${n}"]`);
  box.el.querySelector('#cancelBtn').addEventListener('click', box.close);
  box.el.querySelector('#saveBtn')?.addEventListener('click', async e => {
    const code = f('code').value.trim(), name = f('name').value.trim();
    if (!code || !name) { Swal.fire('Kode dan Nama Kegiatan wajib diisi.'); return; }
    if (isNew && (S.data.activities || []).some(a => a.code === code)) { Swal.fire(`Kode ${code} sudah dipakai.`); return; }
    const rec = {
      code, name, department: f('department').value.trim() || null,
      type: f('type').value, description: f('description').value.trim() || null, status: f('status').value
    };
    e.target.disabled = true;
    try {
      if (isNew) { await apiActAdd(rec); (S.data.activities ||= []).push(rec); }
      else { await apiActSave(rec); Object.assign(item, rec); }
      toast(isNew ? 'Kegiatan tersimpan' : 'Perubahan tersimpan');
      box.close(); drawActivityTable();
    } catch (err) { e.target.disabled = false; Swal.fire(err.message); }
  });
}

/* ---------- Export Kegiatan ---------- */
function kegFilterText() {
  const parts = [];
  if (S.keg.q.trim()) parts.push(`Kata kunci: "${S.keg.q.trim()}"`);
  if (S.keg.dept) parts.push(`Departemen: ${S.keg.dept}`);
  if (S.keg.type) parts.push(`Tipe: ${S.keg.type}`);
  return parts.join('  ·  ');
}

function exportActivitiesExcel() {
  if (!libsReady('xlsx')) return;
  const rows = activityRows(), filt = kegFilterText();
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.map((a, i) => ({
    'Nomor': i + 1, 'Kode': a.code, 'Nama Kegiatan': a.name, 'Departemen': a.department || '-',
    'Tipe': a.type, 'Deskripsi': a.description || '-', 'Status': a.status
  }))), 'Kegiatan');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    { 'Info': 'Tanggal Export', 'Nilai': TODAY.toLocaleDateString('id-ID') },
    { 'Info': 'Filter Aktif', 'Nilai': filt || 'Tidak ada (seluruh kegiatan)' },
    { 'Info': 'Jumlah Kegiatan', 'Nilai': `${rows.length} dari ${(S.data.activities || []).length}` }
  ]), 'Info Export');
  XLSX.writeFile(wb, `ecclivion-kegiatan-${today8()}.xlsx`);
  toast(`Excel berisi ${rows.length} kegiatan berhasil diunduh`);
}

function exportActivitiesPdf() {
  if (!libsReady('pdf')) return;
  const rows = activityRows(), filt = kegFilterText();
  const doc = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  let y = pdfHeader(doc, 'Daftar Kegiatan',
    `${rows.length} kegiatan${filt ? ' (sesuai filter aktif)' : ''} · ${TODAY.toLocaleDateString('id-ID')}`);
  if (filt) {
    doc.setFont('helvetica', 'italic'); doc.setFontSize(8.5); doc.setTextColor(122, 82, 0);
    doc.text(`Filter aktif — ${filt}`, 28, y); y += 14;
  }
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['Nomor', 'Kode', 'Nama Kegiatan', 'Departemen', 'Tipe', 'Deskripsi', 'Status']],
    body: rows.map((a, i) => [i + 1, a.code, a.name, a.department || '—', a.type, a.description || '—', a.status]),
    columnStyles: {
      0: { cellWidth: 40, halign: 'center' }, 1: { cellWidth: 72, fontStyle: 'bold' },
      2: { cellWidth: 190 }, 4: { cellWidth: 66 }, 6: { cellWidth: 44 }
    },
    didParseCell: d => {
      if (d.section === 'body' && d.column.index === 4) {
        d.cell.styles.textColor = d.cell.raw === 'Penerimaan' ? [21, 199, 138] : [122, 82, 0];
        d.cell.styles.fontStyle = 'bold';
      }
    }
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-kegiatan-${today8()}.pdf`);
  toast(`PDF berisi ${rows.length} kegiatan berhasil diunduh`);
}

/* ============================================================
   SINODE WILAYAH
   ============================================================ */
const apiSynodAdd = s => apiCall('/api/synods', 'POST', s);
const apiSynodSave = s => apiCall(`/api/synods/${s.id}`, 'PUT', s);
const apiSynodDelete = id => apiCall(`/api/synods/${id}`, 'DELETE');

function renderSynods() {
  S.sinode = S.sinode || { q: '' };
  $('#content').innerHTML = `
    <div class="toolbar">
      <div class="search-wrap">${IC.search}
        <input class="search-input" id="snQ" type="search" placeholder="Cari nama, alamat, telepon, atau email…" value="${esc(S.sinode.q)}" aria-label="Cari sinode wilayah">
      </div>
      <button class="btn btn-ghost" id="snPdf" style="margin-left:auto" title="Unduh daftar sinode wilayah sebagai PDF">${IC.download} PDF</button>
      <button class="btn btn-ghost" id="snXls" title="Unduh daftar sinode wilayah sebagai Excel">${IC.download} Excel</button>
      <button class="btn btn-gold" id="snAdd" ${hasPerm('manage_synod')?'':'disabled'}>${IC.plus} Tambah Sinode Wilayah</button>
    </div>
    <div class="card table-card">
      <div style="padding:18px 18px 0">
        <h3>Daftar Sinode Wilayah</h3>
        <div class="card-sub">Kantor sinode wilayah GKI — klik baris untuk melihat &amp; mengubah data</div>
      </div>
      <div class="table-wrap">
        <table class="data">
          <thead><tr>
            <th style="width:56px">No</th><th>Nama</th><th>Alamat</th>
            <th>Telepon</th><th>Faks</th><th>Email</th><th style="width:90px"></th>
          </tr></thead>
          <tbody id="snBody"></tbody>
        </table>
      </div>
      <div class="table-foot"><span id="snInfo"></span></div>
    </div>`;
  $('#snQ').addEventListener('input', e => { S.sinode.q = e.target.value; drawSynodTable(); });
  $('#snAdd').addEventListener('click', (e) => { if (!hasPerm('manage_synod') || e.currentTarget.disabled) return; openSynodForm(null); });
  $('#snPdf').addEventListener('click', exportSynodsPdf);
  $('#snXls').addEventListener('click', exportSynodsExcel);
  drawSynodTable();
}

function synodRows() {
  const q = S.sinode.q.trim().toLowerCase();
  return (S.data.synods || []).filter(s => {
    if (!q) return true;
    return [s.name, s.address, s.phone, s.fax, s.email].some(v => (v || '').toLowerCase().includes(q));
  }).sort((a, b) => a.id - b.id);
}

/* Pita konteks: menunjukkan posisi dalam rantai Sinode → Klasis → Gereja
   ketika halaman dibuka lewat tautan berjenjang, lengkap dengan cara kembali. */
function drawHierCrumb(kind) {
  const bar = document.querySelector('.toolbar'); if (!bar) return;
  document.querySelector('.hier-crumb')?.remove();
  let html = '';
  if (kind === 'kl' && S.klasis && S.klasis.synod) {
    const n = klasisOfSynod(S.klasis.synod).length;
    html = `<a href="#" class="hc-up" data-to="sinode">Sinode Wilayah</a>
      <span class="hc-sep">›</span><b>${esc(S.klasis.synod)}</b>
      <span class="muted">— menampilkan ${fmtN(n)} klasis</span>
      <button class="btn-mini hc-clear" type="button">Tampilkan semua klasis</button>`;
  }
  if (kind === 'gj' && S.gereja && S.gereja.klasis) {
    const k = (S.data.klasis || []).find(x => x.name === S.gereja.klasis);
    const n = churchesOfKlasis(S.gereja.klasis).length;
    html = `<a href="#" class="hc-up" data-to="sinode">Sinode Wilayah</a>
      ${k && k.synod ? `<span class="hc-sep">›</span><a href="#" class="hc-syn" data-synod="${esc(k.synod)}">${esc(k.synod)}</a>` : ''}
      <span class="hc-sep">›</span><a href="#" class="hc-kl" data-synod="${k ? esc(k.synod || '') : ''}">Klasis</a>
      <span class="hc-sep">›</span><b>${esc(S.gereja.klasis)}</b>
      <span class="muted">— menampilkan ${fmtN(n)} gereja</span>
      <button class="btn-mini hc-clear" type="button">Tampilkan semua gereja</button>`;
  }
  if (!html) return;
  const div = document.createElement('div');
  div.className = 'hier-crumb';
  div.innerHTML = html;
  bar.insertAdjacentElement('afterend', div);
  div.querySelector('.hc-up')?.addEventListener('click', e => { e.preventDefault(); location.hash = '#/sinode'; });
  div.querySelector('.hc-syn')?.addEventListener('click', e => { e.preventDefault(); gotoKlasisBySynod(e.target.dataset.synod); });
  div.querySelector('.hc-kl')?.addEventListener('click', e => {
    e.preventDefault();
    const s = e.target.dataset.synod; S.klasis = S.klasis || { q: '', synod: '' }; S.klasis.synod = s || ''; location.hash = '#/klasis';
  });
  div.querySelector('.hc-clear')?.addEventListener('click', () => {
    if (kind === 'kl') { S.klasis.synod = ''; renderKlasis(); } else { S.gereja.klasis = ''; renderChurches(); }
  });
}
/* ---- Tautan berjenjang: Sinode Wilayah → Klasis → Database Gereja ---- */
const klasisOfSynod = name => (S.data.klasis || []).filter(k => k.synod === name);
const churchesOfKlasis = name => (S.data.churches || []).filter(c => c.klasis === name);
/* Jumlah gereja di bawah sebuah sinode = seluruh gereja pada klasis-klasisnya */
const churchesOfSynod = name => {
  const ks = new Set(klasisOfSynod(name).map(k => k.name));
  return (S.data.churches || []).filter(c => ks.has(c.klasis));
};
function gotoKlasisBySynod(synodName) {
  S.klasis = S.klasis || { q: '', synod: '' };
  S.klasis.q = ''; S.klasis.synod = synodName;
  // Bila sudah berada di halaman Klasis, hashchange tidak terpicu — render ulang manual
  if (location.hash === '#/klasis') renderKlasis();
  else location.hash = '#/klasis';
}
function gotoChurchesByKlasis(klasisName) {
  S.gereja = S.gereja || { q: '', klasis: '' };
  S.gereja.q = ''; S.gereja.klasis = klasisName;
  if (location.hash === '#/gereja') renderChurches();
  else location.hash = '#/gereja';
}

function drawSynodTable() {
  const rows = synodRows();
  $('#snBody').innerHTML = rows.length ? rows.map((s, i) => `
    <tr data-id="${s.id}" tabindex="0">
      <td class="muted">${i + 1}</td>
      <td>
        <div class="nm"><a href="#" class="sn-link" data-synod="${esc(s.name)}"
          title="Lihat klasis di bawah ${esc(s.name)}"
          style="color:var(--blue-600); text-decoration:none">${esc(s.name)}</a></div>
        <div style="margin-top:4px; display:flex; gap:6px; flex-wrap:wrap">
          <span class="chip flat" style="font-size:10px">${fmtN(klasisOfSynod(s.name).length)} klasis</span>
          <span class="chip flat" style="font-size:10px">${fmtN(churchesOfSynod(s.name).length)} gereja</span>
        </div>
      </td>
      <td class="muted">${esc(s.address || '—')}</td>
      <td style="white-space:nowrap">${esc(s.phone || '—')}</td>
      <td style="white-space:nowrap">${esc(s.fax || '—')}</td>
      <td>${esc(s.email || '—')}</td>
      <td class="row-act" style="text-align:right">
        <button class="icon-btn sn-edit" data-id="${s.id}" title="Ubah" aria-label="Ubah" ${hasPerm('manage_synod')?'':'disabled'}>${IC.edit}</button>
        <button class="icon-btn danger sn-del" data-id="${s.id}" title="Hapus" aria-label="Hapus" ${hasPerm('manage_synod')?'':'disabled'}>✕</button>
      </td>
    </tr>`).join('') : `<tr><td colspan="7" style="text-align:center;padding:34px;color:var(--muted)">Belum ada data sinode wilayah. Klik "Tambah Sinode Wilayah" untuk memulai.</td></tr>`;
  $('#snInfo').textContent = `${fmtN(rows.length)} dari ${fmtN((S.data.synods || []).length)} sinode wilayah`;
  const find = id => S.data.synods.find(s => s.id === +id);
  $$('.sn-link').forEach(a => a.addEventListener('click', e => {
    e.preventDefault(); e.stopPropagation(); gotoKlasisBySynod(a.dataset.synod);
  }));
  $$('.sn-edit').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); openSynodForm(find(b.dataset.id)); }));
  $$('.sn-del').forEach(b => b.addEventListener('click', async e => {
    e.stopPropagation();
    const s = find(b.dataset.id);
    if (!confirm(`Hapus "${s.name}"?`)) return;
    try {
      await apiSynodDelete(s.id);
      S.data.synods = S.data.synods.filter(x => x.id !== s.id);
      toast('Sinode wilayah dihapus'); drawSynodTable();
    } catch (err) { Swal.fire(err.message); }
  }));
  $$('#snBody tr[data-id]').forEach(tr => tr.addEventListener('click', () => openSynodForm(find(tr.dataset.id))));
}

function openSynodForm(item) {
  const isNew = !item;
  const canManage = hasPerm('manage_synod');
  if (isNew && !canManage) {
    Swal.fire('Anda tidak memiliki izin untuk menambah sinode wilayah.');
    return;
  }
  const v = item || { name: '', address: '', phone: '', fax: '', email: '' };
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="${isNew ? 'Tambah' : 'Ubah'} sinode wilayah">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">SW</div>
        <div><h2>${isNew ? 'Tambah Sinode Wilayah' : (canManage ? 'Ubah Sinode Wilayah' : 'Detail Sinode Wilayah')}</h2>
        <div class="mh-sub">Daftar sinode wilayah GKI</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="form-grid">
          ${fInput('name', 'Nama *', v.name, 'text', true)}
          ${fInput('address', 'Alamat', v.address || '', 'text', true)}
          ${fInput('phone', 'Telepon', v.phone || '')}
          ${fInput('fax', 'Faks', v.fax || '')}
          ${fInput('email', 'Email', v.email || '', 'email', true)}
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" id="cancelBtn">${canManage ? 'Batal' : 'Tutup'}</button>
        ${canManage ? `<button class="btn btn-gold" id="saveBtn">${isNew ? 'Simpan' : 'Simpan Perubahan'}</button>` : ''}
      </div>
    </div>`);
  if (!isNew && !canManage) box.el.querySelectorAll('input, select, textarea').forEach(el => el.disabled = true);
  const f = n => box.el.querySelector(`[name="${n}"]`);
  box.el.querySelector('#cancelBtn').addEventListener('click', box.close);
  box.el.querySelector('#saveBtn')?.addEventListener('click', async e => {
    const name = f('name').value.trim();
    if (!name) { Swal.fire('Nama wajib diisi.'); return; }
    const em = f('email').value.trim();
    if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { Swal.fire('Format email tidak valid.'); return; }
    const rec = {
      name, address: f('address').value.trim() || null, phone: f('phone').value.trim() || null,
      fax: f('fax').value.trim() || null, email: em || null
    };
    e.target.disabled = true;
    try {
      if (isNew) {
        const r = await apiSynodAdd(rec);
        rec.id = r.id || (Math.max(0, ...(S.data.synods || []).map(x => x.id || 0)) + 1);
        (S.data.synods ||= []).push(rec);
      } else { rec.id = item.id; await apiSynodSave(rec); Object.assign(item, rec); }
      toast(isNew ? 'Sinode wilayah tersimpan' : 'Perubahan tersimpan');
      box.close(); drawSynodTable();
    } catch (err) { e.target.disabled = false; Swal.fire(err.message); }
  });
}

/* ---------- Export Sinode Wilayah ---------- */
function exportSynodsExcel() {
  if (!libsReady('xlsx')) return;
  const rows = synodRows(), q = S.sinode.q.trim();
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.map(s => ({
    'Nama': s.name, 'Alamat': s.address || '-', 'Telepon': s.phone || '-', 'Faks': s.fax || '-', 'Email': s.email || '-'
  }))), 'Daftar Sinode Wilayah');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    { 'Info': 'Tanggal Export', 'Nilai': TODAY.toLocaleDateString('id-ID') },
    { 'Info': 'Filter Aktif', 'Nilai': q ? `Kata kunci: "${q}"` : 'Tidak ada (seluruh data)' },
    { 'Info': 'Jumlah Sinode Wilayah', 'Nilai': `${rows.length} dari ${(S.data.synods || []).length}` }
  ]), 'Info Export');
  XLSX.writeFile(wb, `ecclivion-sinode-wilayah-${today8()}.xlsx`);
  toast(`Excel berisi ${rows.length} sinode wilayah berhasil diunduh`);
}

function exportSynodsPdf() {
  if (!libsReady('pdf')) return;
  const rows = synodRows(), q = S.sinode.q.trim();
  const doc = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  let y = pdfHeader(doc, 'Daftar Sinode Wilayah',
    `${rows.length} sinode wilayah${q ? ' (sesuai pencarian)' : ''} · ${TODAY.toLocaleDateString('id-ID')}`);
  if (q) {
    doc.setFont('helvetica', 'italic'); doc.setFontSize(8.5); doc.setTextColor(122, 82, 0);
    doc.text(`Pencarian aktif — "${q}"`, 28, y); y += 14;
  }
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['No', 'Nama', 'Alamat', 'Telepon', 'Faks', 'Email']],
    body: rows.map((s, i) => [i + 1, s.name, s.address || '—', s.phone || '—', s.fax || '—', s.email || '—']),
    styles: { fontSize: 8.5, cellPadding: 6, textColor: [20, 39, 63] },
    columnStyles: {
      0: { cellWidth: 30, halign: 'center' }, 1: { cellWidth: 170, fontStyle: 'bold' },
      2: { cellWidth: 300 }, 3: { cellWidth: 80 }, 4: { cellWidth: 80 }
    }
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-sinode-wilayah-${today8()}.pdf`);
  toast(`PDF berisi ${rows.length} sinode wilayah berhasil diunduh`);
}

/* ============================================================
   KLASIS
   ============================================================ */
const apiKlasisAdd = k => apiCall('/api/klasis', 'POST', k);
const apiKlasisSave = k => apiCall(`/api/klasis/${k.id}`, 'PUT', k);
const apiKlasisDelete = id => apiCall(`/api/klasis/${id}`, 'DELETE');

function renderKlasis() {
  S.klasis = S.klasis || { q: '', synod: '' };
  const synodNames = [...new Set([
    ...((S.data.synods || []).map(s => s.name)),
    ...((S.data.klasis || []).map(k => k.synod).filter(Boolean))
  ])].sort();
  $('#content').innerHTML = `
    <div class="toolbar">
      <div class="search-wrap">${IC.search}
        <input class="search-input" id="klQ" type="search" placeholder="Cari nama klasis, alamat, telepon, atau email…" value="${esc(S.klasis.q)}" aria-label="Cari klasis">
      </div>
      <select class="mini" id="klSynod" aria-label="Filter sinode induk">
        <option value="">Semua Sinode Induk</option>
        ${synodNames.map(s => `<option ${S.klasis.synod === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}
      </select>
      <button class="btn btn-ghost" id="klPdf" style="margin-left:auto" title="Unduh daftar klasis sebagai PDF (sesuai filter aktif)">${IC.download} PDF</button>
      <button class="btn btn-ghost" id="klXls" title="Unduh daftar klasis sebagai Excel (sesuai filter aktif)">${IC.download} Excel</button>
      <button class="btn btn-gold" id="klAdd" ${hasPerm('manage_classis')?'':'disabled'}>${IC.plus} Tambah Klasis</button>
    </div>
    <div class="card table-card">
      <div style="padding:18px 18px 0">
        <h3>Daftar Klasis</h3>
        <div class="card-sub">Klasis GKI per sinode wilayah — klik baris untuk melihat &amp; mengubah data</div>
      </div>
      <div class="table-wrap">
        <table class="data">
          <thead><tr>
            <th style="width:56px">No</th><th>Sinode Induk</th><th>Nama</th><th>Alamat</th>
            <th>Telepon</th><th>Faks</th><th>Email</th><th style="width:90px"></th>
          </tr></thead>
          <tbody id="klBody"></tbody>
        </table>
      </div>
      <div class="table-foot"><span id="klInfo"></span></div>
    </div>`;
  drawHierCrumb('kl');
  $('#klQ').addEventListener('input', e => { S.klasis.q = e.target.value; drawKlasisTable(); });
  $('#klSynod').addEventListener('change', e => { S.klasis.synod = e.target.value; drawKlasisTable(); });
  $('#klAdd').addEventListener('click', (e) => { if (!hasPerm('manage_classis') || e.currentTarget.disabled) return; openKlasisForm(null); });
  $('#klPdf').addEventListener('click', exportKlasisPdf);
  $('#klXls').addEventListener('click', exportKlasisExcel);
  drawKlasisTable();
}

function klasisRows() {
  const q = S.klasis.q.trim().toLowerCase();
  return (S.data.klasis || []).filter(k => {
    if (S.klasis.synod && k.synod !== S.klasis.synod) return false;
    if (q && ![k.name, k.address, k.phone, k.fax, k.email, k.synod].some(v => (v || '').toLowerCase().includes(q))) return false;
    return true;
  }).sort((a, b) => a.id - b.id);
}

function drawKlasisTable() {
  const rows = klasisRows();
  $('#klBody').innerHTML = rows.length ? rows.map((k, i) => `
    <tr data-id="${k.id}" tabindex="0">
      <td class="muted">${i + 1}</td>
      <td style="font-size:12px">${k.synod
      ? `<a href="#" class="kl-syn" data-synod="${esc(k.synod)}" title="Lihat semua klasis di ${esc(k.synod)}"
             style="color:var(--blue-600); text-decoration:none">${esc(k.synod)}</a>`
      : '<span class="muted">—</span>'}</td>
      <td>
        <div class="nm"><a href="#" class="kl-link" data-klasis="${esc(k.name)}"
          title="Lihat gereja di bawah ${esc(k.name)}"
          style="color:var(--blue-600); text-decoration:none">${esc(k.name)}</a></div>
        <div style="margin-top:4px"><span class="chip flat" style="font-size:10px">${fmtN(churchesOfKlasis(k.name).length)} gereja</span></div>
      </td>
      <td class="muted">${esc(k.address || '—')}</td>
      <td style="white-space:nowrap">${esc(k.phone || '—')}</td>
      <td style="white-space:nowrap">${esc(k.fax || '—')}</td>
      <td>${esc(k.email || '—')}</td>
      <td class="row-act" style="text-align:right">
        <button class="icon-btn kl-edit" data-id="${k.id}" title="Ubah" aria-label="Ubah" ${hasPerm('manage_classis')?'':'disabled'}>${IC.edit}</button>
        <button class="icon-btn danger kl-del" data-id="${k.id}" title="Hapus" aria-label="Hapus" ${hasPerm('manage_classis')?'':'disabled'}>✕</button>
      </td>
    </tr>`).join('') : `<tr><td colspan="8" style="text-align:center;padding:34px;color:var(--muted)">Belum ada data klasis. Klik "Tambah Klasis" untuk memulai.</td></tr>`;
  $('#klInfo').textContent = `${fmtN(rows.length)} dari ${fmtN((S.data.klasis || []).length)} klasis`;
  const find = id => S.data.klasis.find(k => k.id === +id);
  $$('.kl-link').forEach(a => a.addEventListener('click', e => {
    e.preventDefault(); e.stopPropagation(); gotoChurchesByKlasis(a.dataset.klasis);
  }));
  $$('.kl-syn').forEach(a => a.addEventListener('click', e => {
    e.preventDefault(); e.stopPropagation(); gotoKlasisBySynod(a.dataset.synod);
  }));
  $$('.kl-edit').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); openKlasisForm(find(b.dataset.id)); }));
  $$('.kl-del').forEach(b => b.addEventListener('click', async e => {
    e.stopPropagation();
    const k = find(b.dataset.id);
    if (!confirm(`Hapus "${k.name}"?`)) return;
    try {
      await apiKlasisDelete(k.id);
      S.data.klasis = S.data.klasis.filter(x => x.id !== k.id);
      toast('Klasis dihapus'); drawKlasisTable();
    } catch (err) { Swal.fire(err.message); }
  }));
  $$('#klBody tr[data-id]').forEach(tr => tr.addEventListener('click', () => openKlasisForm(find(tr.dataset.id))));
}

function openKlasisForm(item) {
  const isNew = !item;
  const canManage = hasPerm('manage_classis');
  if (isNew && !canManage) {
    Swal.fire('Anda tidak memiliki izin untuk menambah klasis.');
    return;
  }
  const v = item || { synod: '', name: '', address: '', phone: '', fax: '', email: '' };
  const synodNames = [...new Set([
    ...((S.data.synods || []).map(s => s.name)),
    ...((S.data.klasis || []).map(k => k.synod).filter(Boolean))
  ])].sort();
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="${isNew ? 'Tambah' : 'Ubah'} klasis">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">KL</div>
        <div><h2>${isNew ? 'Tambah Klasis' : (canManage ? 'Ubah Klasis' : 'Detail Klasis')}</h2>
        <div class="mh-sub">Daftar klasis GKI per sinode wilayah</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="form-grid">
          <div class="f-item wide"><label for="f_synod">Sinode Induk</label>
            <input id="f_synod" name="synod" value="${esc(v.synod || '')}" list="klSynodList" placeholder="Pilih atau ketik sinode wilayah…" autocomplete="off">
            <datalist id="klSynodList">${synodNames.map(s => `<option value="${esc(s)}"></option>`).join('')}</datalist>
            <div class="f-hint">Diambil dari menu Sinode Wilayah — tambahkan di sana bila belum tersedia.</div>
          </div>
          ${fInput('name', 'Nama *', v.name, 'text', true)}
          ${fInput('address', 'Alamat', v.address || '', 'text', true)}
          ${fInput('phone', 'Telepon', v.phone || '')}
          ${fInput('fax', 'Faks', v.fax || '')}
          ${fInput('email', 'Email', v.email || '', 'email', true)}
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" id="cancelBtn">${canManage ? 'Batal' : 'Tutup'}</button>
        ${canManage ? `<button class="btn btn-gold" id="saveBtn">${isNew ? 'Simpan' : 'Simpan Perubahan'}</button>` : ''}
      </div>
    </div>`);
  if (!isNew && !canManage) box.el.querySelectorAll('input, select, textarea').forEach(el => el.disabled = true);
  const f = n => box.el.querySelector(`[name="${n}"]`);
  box.el.querySelector('#cancelBtn').addEventListener('click', box.close);
  box.el.querySelector('#saveBtn')?.addEventListener('click', async e => {
    const name = f('name').value.trim();
    if (!name) { Swal.fire('Nama wajib diisi.'); return; }
    const em = f('email').value.trim();
    if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { Swal.fire('Format email tidak valid.'); return; }
    const rec = {
      synod: f('synod').value.trim() || null, name,
      address: f('address').value.trim() || null, phone: f('phone').value.trim() || null,
      fax: f('fax').value.trim() || null, email: em || null
    };
    e.target.disabled = true;
    try {
      if (isNew) {
        const r = await apiKlasisAdd(rec);
        rec.id = r.id || (Math.max(0, ...(S.data.klasis || []).map(x => x.id || 0)) + 1);
        (S.data.klasis ||= []).push(rec);
      } else { rec.id = item.id; await apiKlasisSave(rec); Object.assign(item, rec); }
      toast(isNew ? 'Klasis tersimpan' : 'Perubahan tersimpan');
      box.close(); drawKlasisTable();
    } catch (err) { e.target.disabled = false; Swal.fire(err.message); }
  });
}

/* ---------- Export Klasis ---------- */
function klasisFilterText() {
  const parts = [];
  if (S.klasis.q.trim()) parts.push(`Kata kunci: "${S.klasis.q.trim()}"`);
  if (S.klasis.synod) parts.push(`Sinode Induk: ${S.klasis.synod}`);
  return parts.join('  ·  ');
}

function exportKlasisExcel() {
  if (!libsReady('xlsx')) return;
  const rows = klasisRows(), filt = klasisFilterText();
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.map(k => ({
    'Sinode Induk': k.synod || '-', 'Nama': k.name, 'Alamat': k.address || '-',
    'Telepon': k.phone || '-', 'Faks': k.fax || '-', 'Email': k.email || '-'
  }))), 'Daftar Klasis');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    { 'Info': 'Tanggal Export', 'Nilai': TODAY.toLocaleDateString('id-ID') },
    { 'Info': 'Filter Aktif', 'Nilai': filt || 'Tidak ada (seluruh data)' },
    { 'Info': 'Jumlah Klasis', 'Nilai': `${rows.length} dari ${(S.data.klasis || []).length}` }
  ]), 'Info Export');
  XLSX.writeFile(wb, `ecclivion-klasis-${today8()}.xlsx`);
  toast(`Excel berisi ${rows.length} klasis berhasil diunduh`);
}

function exportKlasisPdf() {
  if (!libsReady('pdf')) return;
  const rows = klasisRows(), filt = klasisFilterText();
  const doc = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  let y = pdfHeader(doc, 'Daftar Klasis',
    `${rows.length} klasis${filt ? ' (sesuai filter aktif)' : ''} · ${TODAY.toLocaleDateString('id-ID')}`);
  if (filt) {
    doc.setFont('helvetica', 'italic'); doc.setFontSize(8.5); doc.setTextColor(122, 82, 0);
    doc.text(`Filter aktif — ${filt}`, 28, y); y += 14;
  }
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['No', 'Sinode Induk', 'Nama', 'Alamat', 'Telepon', 'Faks', 'Email']],
    body: rows.map((k, i) => [i + 1, k.synod || '—', k.name, k.address || '—', k.phone || '—', k.fax || '—', k.email || '—']),
    columnStyles: {
      0: { cellWidth: 28, halign: 'center' }, 1: { cellWidth: 120 }, 2: { cellWidth: 110, fontStyle: 'bold' },
      3: { cellWidth: 250 }, 4: { cellWidth: 70 }, 5: { cellWidth: 70 }
    }
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-klasis-${today8()}.pdf`);
  toast(`PDF berisi ${rows.length} klasis berhasil diunduh`);
}

/* ============================================================
   DATABASE GEREJA
   ============================================================ */
const apiChurchAdd = c => apiCall('/api/churches', 'POST', c);
const apiChurchSave = c => apiCall(`/api/churches/${c.id}`, 'PUT', c);
const apiChurchDelete = id => apiCall(`/api/churches/${id}`, 'DELETE');
/* stats_yearly helpers — backward compat: jika ada stats_yearly pakai tahun terbaru, fallback flat fields */
const chLatestStats = c => {
  const sy = c.stats_yearly || [];
  if (!sy.length) return { sidi_m: +c.sidi_m || 0, sidi_f: +c.sidi_f || 0, bapt_m: +c.bapt_m || 0, bapt_f: +c.bapt_f || 0 };
  const latest = sy.reduce((a, b) => (+b.year > +a.year ? b : a), sy[0]);
  return { sidi_m: +latest.sidi_m || 0, sidi_f: +latest.sidi_f || 0, bapt_m: +latest.bapt_m || 0, bapt_f: +latest.bapt_f || 0 };
};
const chTotSidi = c => { const s = chLatestStats(c); return s.sidi_m + s.sidi_f; };
const chTotBapt = c => { const s = chLatestStats(c); return s.bapt_m + s.bapt_f; };
const chTotAll = c => chTotSidi(c) + chTotBapt(c);

function renderChurches() {
  S.gereja = S.gereja || { q: '', klasis: '' };
  const klasisNames = [...new Set([
    ...((S.data.klasis || []).map(k => k.name)),
    ...((S.data.churches || []).map(c => c.klasis).filter(Boolean))
  ])].sort();
  $('#content').innerHTML = `
    <div class="toolbar">
      <div class="search-wrap">${IC.search}
        <input class="search-input" id="gjQ" type="search" placeholder="Cari nama gereja, alamat, telepon, atau email…" value="${esc(S.gereja.q)}" aria-label="Cari gereja">
      </div>
      <select class="mini" id="gjKlasis" aria-label="Filter klasis">
        <option value="">Semua Klasis</option>
        ${klasisNames.map(k => `<option ${S.gereja.klasis === k ? 'selected' : ''}>${esc(k)}</option>`).join('')}
      </select>
      <button class="btn btn-ghost" id="gjPdf" style="margin-left:auto" title="Unduh database gereja sebagai PDF (sesuai filter aktif)">${IC.download} PDF</button>
      <button class="btn btn-ghost" id="gjXls" title="Unduh database gereja sebagai Excel (sesuai filter aktif)">${IC.download} Excel</button>
      <button class="btn btn-ghost" id="gjImpXls" title="Import data gereja dari berkas Excel / CSV" ${hasPerm('manage_church')?'':'disabled'}>${IC.upload} Import Excel</button>
      <button class="btn btn-gold" id="gjAdd" ${hasPerm('manage_church')?'':'disabled'}>${IC.plus} Tambah Gereja</button>
    </div>
    <div class="card table-card">
      <div class="table-wrap">
        <table class="data">
          <thead><tr>
            <th style="width:46px">No</th><th>Klasis</th><th>Nama</th><th>Alamat</th>
            <th>Telepon</th><th>Email</th><th title="Tanggal Institusi">Tgl Institusi</th>
            <th style="text-align:right" title="Total Sidi (Pria + Wanita)">Sidi</th>
            <th style="text-align:right" title="Total Baptisan (Pria + Wanita)">Baptisan</th>
            <th style="text-align:right">Total Anggota</th><th style="width:90px"></th>
          </tr></thead>
          <tbody id="gjBody"></tbody>
        </table>
      </div>
      <div class="table-foot"><span id="gjInfo"></span></div>
    </div>`;
  drawHierCrumb('gj');
  $('#gjQ').addEventListener('input', e => { S.gereja.q = e.target.value; drawChurchTable(); });
  $('#gjKlasis').addEventListener('change', e => { S.gereja.klasis = e.target.value; drawChurchTable(); });
  $('#gjAdd').addEventListener('click', (e) => { if (!hasPerm('manage_church') || e.currentTarget.disabled) return; openChurchForm(null); });
  $('#gjImpXls')?.addEventListener('click', (e) => { if (!hasPerm('manage_church') || e.currentTarget.disabled) return; openImportChurches(); });
  $('#gjPdf').addEventListener('click', exportChurchesPdf);
  $('#gjXls').addEventListener('click', exportChurchesExcel);
  drawChurchTable();
}

function churchRows() {
  const q = S.gereja.q.trim().toLowerCase();
  return (S.data.churches || []).filter(c => {
    if (S.gereja.klasis && c.klasis !== S.gereja.klasis) return false;
    if (q && ![c.name, c.address, c.phone, c.fax, c.email, c.klasis].some(v => (v || '').toLowerCase().includes(q))) return false;
    return true;
  }).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
}

function drawChurchTable() {
  const rows = churchRows();
  $('#gjBody').innerHTML = rows.length ? rows.map((c, i) => `
    <tr data-id="${c.id}" tabindex="0">
      <td class="muted">${i + 1}</td>
      <td style="font-size:12px">${c.klasis
      ? `<a href="#" class="gj-kl" data-klasis="${esc(c.klasis)}" title="Lihat semua gereja di ${esc(c.klasis)}"
             style="color:var(--blue-600); text-decoration:none">${esc(c.klasis)}</a>`
      : '<span class="muted">—</span>'}</td>
      <td><div class="cell-name">${avatar(c)}<div class="nm">${esc(c.name)}</div></div></td>
      <td class="muted" style="max-width:260px">${esc((c.address || '—').length > 80 ? (c.address.slice(0, 80) + '…') : (c.address || '—'))}</td>
      <td style="white-space:nowrap">${esc(c.phone || '—')}</td>
      <td>${esc(c.email || '—')}</td>
      <td style="white-space:nowrap">${c.inst_date ? fmtD(c.inst_date) : '—'}</td>
      <td style="text-align:right">${fmtN(chTotSidi(c))}</td>
      <td style="text-align:right">${fmtN(chTotBapt(c))}</td>
      <td style="text-align:right"><b>${fmtN(chTotAll(c))}</b></td>
      <td class="row-act" style="text-align:right">
        <button class="icon-btn gj-edit" data-id="${c.id}" title="Ubah" aria-label="Ubah" ${hasPerm('manage_church')?'':'disabled'}>${IC.edit}</button>
        <button class="icon-btn danger gj-del" data-id="${c.id}" title="Hapus" aria-label="Hapus" ${hasPerm('manage_church')?'':'disabled'}>✕</button>
      </td>
    </tr>`).join('') : `<tr><td colspan="11" style="text-align:center;padding:34px;color:var(--muted)">Belum ada data gereja. Klik "Tambah Gereja" untuk memulai.</td></tr>`;
  const totAll = rows.reduce((s, c) => s + chTotAll(c), 0);
  $('#gjInfo').textContent = `${fmtN(rows.length)} dari ${fmtN((S.data.churches || []).length)} gereja · Total anggota tercatat ${fmtN(totAll)}`;
  const find = id => S.data.churches.find(c => c.id === +id);
  $$('.gj-kl').forEach(a => a.addEventListener('click', e => {
    e.preventDefault(); e.stopPropagation(); gotoChurchesByKlasis(a.dataset.klasis);
  }));
  $$('.gj-edit').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); openChurchForm(find(b.dataset.id)); }));
  $$('.gj-del').forEach(b => b.addEventListener('click', async e => {
    e.stopPropagation();
    const c = find(b.dataset.id);
    if (!confirm(`Hapus "${c.name}"?`)) return;
    try {
      await apiChurchDelete(c.id);
      S.data.churches = S.data.churches.filter(x => x.id !== c.id);
      toast('Gereja dihapus'); drawChurchTable();
    } catch (err) { Swal.fire(err.message); }
  }));
  $$('#gjBody tr[data-id]').forEach(tr => tr.addEventListener('click', () => openChurchForm(find(tr.dataset.id))));
}

function openChurchForm(item) {
  const isNew = !item;
  const canManage = hasPerm('manage_church');
  if (isNew && !canManage) {
    Swal.fire('Anda tidak memiliki izin untuk menambah database gereja.');
    return;
  }
  const v = item || {
    klasis: '', name: '', address: '', phone: '', fax: '', email: '', latitude: '', longitude: '', inst_date: '',
    sidi_m: 0, sidi_f: 0, bapt_m: 0, bapt_f: 0, stats_yearly: [], photo: null
  };
  /* Migrasi data lama: kalau belum punya stats_yearly tapi punya data flat, buat satu entry tahun ini */
  let initStats = (v.stats_yearly && v.stats_yearly.length) ? v.stats_yearly.slice()
    : ((!isNew && ((+v.sidi_m || 0) + (+v.sidi_f || 0) + (+v.bapt_m || 0) + (+v.bapt_f || 0)) > 0)
      ? [{ year: new Date().getFullYear(), sidi_m: +v.sidi_m || 0, sidi_f: +v.sidi_f || 0, bapt_m: +v.bapt_m || 0, bapt_f: +v.bapt_f || 0 }]
      : []);
  if (isNew && !initStats.length) initStats = [{ year: new Date().getFullYear(), sidi_m: 0, sidi_f: 0, bapt_m: 0, bapt_f: 0 }];
  const klasisNames = [...new Set([
    ...((S.data.klasis || []).map(k => k.name)),
    ...((S.data.churches || []).map(c => c.klasis).filter(Boolean))
  ])].sort();
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="${isNew ? 'Tambah' : 'Ubah'} database gereja" style="max-width:920px">
      <div class="modal-head">
        <div class="photo-up">
          <div class="avatar-l ${v.photo ? 'has-photo' : ''}" id="gjPhPrev">${v.photo ? `<img src="${esc(v.photo)}" alt="Foto gereja">` : (isNew ? '+' : esc(initials(v.name)))}</div>
          <input type="file" id="gjPhFile" accept="image/*" hidden>
          ${canManage ? `<div class="photo-btns">
            <button class="btn btn-ghost btn-sm" id="gjPhBtn">${v.photo ? 'Ganti Foto' : 'Unggah Foto'}</button>
            <button class="btn btn-ghost btn-sm" id="gjPhDel" ${v.photo ? '' : 'hidden'} style="color:#C23333">Hapus</button>
          </div>` : ''}
        </div>
        <div><h2>${isNew ? 'Tambah Database Gereja' : (canManage ? 'Ubah Database Gereja' : 'Detail Database Gereja')}</h2>
        <div class="mh-sub">Profil gereja · lokasi, statistik keanggotaan &amp; kontak</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="form-grid">
          <div class="f-item"><label for="f_klasis">Klasis *</label>
            <input id="f_klasis" name="klasis" value="${esc(v.klasis || '')}" list="gjKlasisList" placeholder="Pilih klasis…" autocomplete="off">
            <datalist id="gjKlasisList">${klasisNames.map(k => `<option value="${esc(k)}"></option>`).join('')}</datalist>
            <div class="f-hint">Diambil dari menu Klasis.</div>
          </div>
          ${fInput('name', 'Nama Gereja *', v.name, 'text', true)}
          ${fInput('inst_date', 'Tanggal Pelembagaan', v.inst_date || '', 'date')}
          ${fInput('address', 'Alamat', v.address || '', 'text', true)}
          ${fInput('phone', 'Telepon', v.phone || '')}
          ${fInput('fax', 'Faks', v.fax || '')}
          ${fInput('email', 'Email', v.email || '', 'email', true)}
          ${fInput('latitude', 'Latitude (GPS)', v.latitude || '')}
          ${fInput('longitude', 'Longitude (GPS)', v.longitude || '')}
        </div>
        <div style="display:flex; align-items:center; justify-content:space-between; margin-top:20px; margin-bottom:8px">
          <div>
            <div style="font-size:13px; font-weight:700; color:var(--navy)">Statistik Jemaat per Tahun</div>
            <div class="f-hint">Histori jumlah anggota sidi dan baptisan tahunan gereja.</div>
          </div>
          ${canManage ? `<button class="btn btn-ghost btn-sm" id="gjAddYear" style="color:var(--blue-600); border-color:var(--blue-200)">${IC.plus} Tambah Tahun</button>` : ''}
        </div>
        <div class="table-wrap" style="max-height:260px; overflow-y:auto; border:1px solid var(--line); border-radius:8px">
          <table class="data mini-table" style="margin:0">
            <thead><tr>
              <th style="width:90px">Tahun</th>
              <th style="text-align:right">Sidi Pria</th>
              <th style="text-align:right">Sidi Wanita</th>
              <th style="text-align:right">Total Sidi</th>
              <th style="text-align:right">Baptisan Pria</th>
              <th style="text-align:right">Baptisan Wanita</th>
              <th style="text-align:right">Total Baptisan</th>
              <th style="text-align:right; font-weight:700">Total</th>
              <th style="width:44px${canManage ? '' : ';display:none'}"></th>
            </tr></thead>
            <tbody id="gjStatsBody"></tbody>
            <tfoot><tr style="background:#F0F4F8; font-weight:700">
              <td>Grand Total</td>
              <td style="text-align:right" id="gjGtSm">0</td>
              <td style="text-align:right" id="gjGtSf">0</td>
              <td style="text-align:right" id="gjGtSt">0</td>
              <td style="text-align:right" id="gjGtBm">0</td>
              <td style="text-align:right" id="gjGtBf">0</td>
              <td style="text-align:right" id="gjGtBt">0</td>
              <td style="text-align:right" id="gjGtAll">0</td>
              <td${canManage ? '' : ' style="display:none"'}></td>
            </tr></tfoot>
          </table>
        </div>
      </div>
      <div class="modal-foot">
        ${isNew ? '' : `<button class="btn btn-ghost" id="expGjPdf" title="Unduh data gereja ini (PDF)">${IC.download} PDF</button>
        <button class="btn btn-ghost" id="expGjXls" title="Unduh data gereja ini (Excel)">${IC.download} Excel</button>
        <span style="flex:1"></span>`}
        <button class="btn btn-ghost" id="cancelBtn">${canManage ? 'Batal' : 'Tutup'}</button>
        ${canManage ? `<button class="btn btn-gold" id="saveBtn">${isNew ? 'Simpan' : 'Simpan Perubahan'}</button>` : ''}
      </div>
    </div>`);
  if (!isNew && !canManage) box.el.querySelectorAll('input, select, textarea').forEach(el => el.disabled = true);
  if (!isNew) {
    box.el.querySelector('#expGjPdf').addEventListener('click', () => exportChurchPdf(item));
    box.el.querySelector('#expGjXls').addEventListener('click', () => exportChurchExcel(item));
  }
  const f = n => box.el.querySelector(`[name="${n}"]`);
  /* --- foto gereja --- */
  let photoData = v.photo || null;
  const phPrev = box.el.querySelector('#gjPhPrev'), phFile = box.el.querySelector('#gjPhFile'),
    phBtn = box.el.querySelector('#gjPhBtn'), phDel = box.el.querySelector('#gjPhDel');
  const setPreview = () => {
    if (photoData) {
      phPrev.classList.add('has-photo'); phPrev.innerHTML = `<img src="${photoData}" alt="Foto gereja">`;
      phBtn.textContent = 'Ganti Foto'; phDel.hidden = false;
    }
    else {
      phPrev.classList.remove('has-photo'); phPrev.textContent = isNew ? '+' : initials(v.name);
      phBtn.textContent = 'Unggah Foto'; phDel.hidden = true;
    }
  };
  phBtn.addEventListener('click', () => phFile.click());
  phPrev.addEventListener('click', () => phFile.click());
  phDel.addEventListener('click', () => { photoData = null; phFile.value = ''; setPreview(); });
  phFile.addEventListener('change', () => {
    const file = phFile.files[0]; if (!file) return;
    if (!file.type.startsWith('image/')) { Swal.fire('Berkas harus berupa gambar (JPG/PNG).'); return; }
    const img = new Image();
    img.onload = () => {
      const MAX = 560, sc = Math.min(1, MAX / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      photoData = c.toDataURL('image/jpeg', 0.85);
      URL.revokeObjectURL(img.src); setPreview();
    };
    img.onerror = () => Swal.fire('Gambar tidak dapat dibaca.');
    img.src = URL.createObjectURL(file);
  });

  /* --- dynamic yearly stats table --- */
  const statsBody = box.el.querySelector('#gjStatsBody');
  let rowIdx = 0;

  const refreshGrandTotals = () => {
    let gSm = 0, gSf = 0, gBm = 0, gBf = 0;
    statsBody.querySelectorAll('tr').forEach(tr => {
      const sm = +tr.querySelector('.st-sm')?.value || 0, sf = +tr.querySelector('.st-sf')?.value || 0;
      const bm = +tr.querySelector('.st-bm')?.value || 0, bf = +tr.querySelector('.st-bf')?.value || 0;
      const tSidi = sm + sf, tBapt = bm + bf;
      const tdTotS = tr.querySelector('.st-ts'); if (tdTotS) tdTotS.textContent = fmtN(tSidi);
      const tdTotB = tr.querySelector('.st-tb'); if (tdTotB) tdTotB.textContent = fmtN(tBapt);
      const tdTot = tr.querySelector('.st-ta'); if (tdTot) tdTot.textContent = fmtN(tSidi + tBapt);
      gSm += sm; gSf += sf; gBm += bm; gBf += bf;
    });
    box.el.querySelector('#gjGtSm').textContent = fmtN(gSm);
    box.el.querySelector('#gjGtSf').textContent = fmtN(gSf);
    box.el.querySelector('#gjGtSt').textContent = fmtN(gSm + gSf);
    box.el.querySelector('#gjGtBm').textContent = fmtN(gBm);
    box.el.querySelector('#gjGtBf').textContent = fmtN(gBf);
    box.el.querySelector('#gjGtBt').textContent = fmtN(gBm + gBf);
    box.el.querySelector('#gjGtAll').textContent = fmtN(gSm + gSf + gBm + gBf);
  };

  const addStatsRow = (s, atTop = false) => {
    const ri = rowIdx++;
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><input type="number" class="st-year" value="${s.year || new Date().getFullYear()}" min="1900" max="2099" style="width:80px; text-align:center; padding:5px 6px; border:1px solid #CBD5E1; border-radius:6px; font-size:13px"></td>
      <td style="text-align:right"><input type="number" class="st-sm" value="${+s.sidi_m || 0}" min="0" style="width:72px; text-align:right; padding:5px 6px; border:1px solid #CBD5E1; border-radius:6px; font-size:13px"></td>
      <td style="text-align:right"><input type="number" class="st-sf" value="${+s.sidi_f || 0}" min="0" style="width:72px; text-align:right; padding:5px 6px; border:1px solid #CBD5E1; border-radius:6px; font-size:13px"></td>
      <td style="text-align:right; font-weight:600" class="st-ts">${fmtN((+s.sidi_m || 0) + (+s.sidi_f || 0))}</td>
      <td style="text-align:right"><input type="number" class="st-bm" value="${+s.bapt_m || 0}" min="0" style="width:72px; text-align:right; padding:5px 6px; border:1px solid #CBD5E1; border-radius:6px; font-size:13px"></td>
      <td style="text-align:right"><input type="number" class="st-bf" value="${+s.bapt_f || 0}" min="0" style="width:72px; text-align:right; padding:5px 6px; border:1px solid #CBD5E1; border-radius:6px; font-size:13px"></td>
      <td style="text-align:right; font-weight:600" class="st-tb">${fmtN((+s.bapt_m || 0) + (+s.bapt_f || 0))}</td>
      <td style="text-align:right; font-weight:700" class="st-ta">${fmtN((+s.sidi_m || 0) + (+s.sidi_f || 0) + (+s.bapt_m || 0) + (+s.bapt_f || 0))}</td>
      <td style="text-align:center"><button type="button" class="icon-btn danger st-del" title="Hapus tahun ini" aria-label="Hapus" style="font-size:14px">✕</button></td>`;
    if (atTop) statsBody.prepend(tr);
    else statsBody.appendChild(tr);
    tr.querySelectorAll('input[type="number"]').forEach(inp => inp.addEventListener('input', refreshGrandTotals));
    tr.querySelector('.st-del').addEventListener('click', () => { tr.remove(); refreshGrandTotals(); });
  };

  /* Init rows */
  initStats.sort((a, b) => (+b.year) - (+a.year)).forEach(s => addStatsRow(s));
  refreshGrandTotals();

  /* Tambah Tahun button */
  box.el.querySelector('#gjAddYear').addEventListener('click', () => {
    /* default tahun: tahun terbaru +1, atau tahun ini */
    const existing = [...statsBody.querySelectorAll('.st-year')].map(i => +i.value).filter(Boolean);
    const nextYear = existing.length ? Math.max(...existing) + 1 : new Date().getFullYear();
    addStatsRow({ year: nextYear, sidi_m: 0, sidi_f: 0, bapt_m: 0, bapt_f: 0 }, true);
    refreshGrandTotals();
    /* scroll to new row */
    statsBody.firstElementChild?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });

  box.el.querySelector('#cancelBtn').addEventListener('click', box.close);
  box.el.querySelector('#saveBtn').addEventListener('click', async e => {
    const name = f('name').value.trim();
    if (!name) { Swal.fire('Nama wajib diisi.'); return; }
    const em = f('email').value.trim();
    if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { Swal.fire('Format email tidak valid.'); return; }
    /* Kumpulkan stats_yearly */
    const statsYearly = [];
    const yearsSeen = new Set();
    let hasError = false;
    statsBody.querySelectorAll('tr').forEach(tr => {
      const yr = +tr.querySelector('.st-year')?.value;
      if (!yr || yr < 1900 || yr > 2099) { hasError = true; return; }
      if (yearsSeen.has(yr)) { Swal.fire(`Tahun ${yr} duplikat — setiap tahun hanya boleh satu baris.`); hasError = true; return; }
      yearsSeen.add(yr);
      statsYearly.push({
        year: yr,
        sidi_m: +tr.querySelector('.st-sm')?.value || 0,
        sidi_f: +tr.querySelector('.st-sf')?.value || 0,
        bapt_m: +tr.querySelector('.st-bm')?.value || 0,
        bapt_f: +tr.querySelector('.st-bf')?.value || 0
      });
    });
    if (hasError) return;
    statsYearly.sort((a, b) => a.year - b.year);
    /* Flat fields dari tahun terbaru */
    const latest = statsYearly.length ? statsYearly[statsYearly.length - 1] : { sidi_m: 0, sidi_f: 0, bapt_m: 0, bapt_f: 0 };
    const rec = {
      klasis: f('klasis').value.trim() || null, photo: photoData, name,
      address: f('address').value.trim() || null, phone: f('phone').value.trim() || null,
      fax: f('fax').value.trim() || null, email: em || null,
      latitude: f('latitude').value.trim() || null, longitude: f('longitude').value.trim() || null,
      inst_date: f('inst_date').value || null,
      sidi_m: latest.sidi_m, sidi_f: latest.sidi_f,
      bapt_m: latest.bapt_m, bapt_f: latest.bapt_f,
      stats_yearly: statsYearly
    };
    e.target.disabled = true;
    try {
      if (isNew) {
        const r = await apiChurchAdd(rec);
        rec.id = r.id || (Math.max(0, ...(S.data.churches || []).map(x => x.id || 0)) + 1);
        (S.data.churches ||= []).push(rec);
      } else { rec.id = item.id; await apiChurchSave(rec); Object.assign(item, rec); }
      toast(isNew ? 'Gereja tersimpan' : 'Perubahan tersimpan');
      box.close(); drawChurchTable();
    } catch (err) { e.target.disabled = false; Swal.fire(err.message); }
  });
}

/* ---------- Export data satu gereja ---------- */
function exportChurchExcel(c) {
  if (!libsReady('xlsx')) return;
  const wb = XLSX.utils.book_new();
  const ls = chLatestStats(c);
  const pairs = [
    ['Klasis', c.klasis || '-'], ['Foto', c.photo ? 'Ada' : '-'], ['Nama', c.name],
    ['Alamat', c.address || '-'], ['Telepon', c.phone || '-'], ['Faks', c.fax || '-'],
    ['Email', c.email || '-'], ['Tanggal Institusi', c.inst_date || '-'],
    ['Sidi Pria (terbaru)', ls.sidi_m], ['Sidi Wanita (terbaru)', ls.sidi_f], ['Total Sidi', ls.sidi_m + ls.sidi_f],
    ['Baptisan Pria (terbaru)', ls.bapt_m], ['Baptisan Wanita (terbaru)', ls.bapt_f], ['Total Baptisan', ls.bapt_m + ls.bapt_f],
    ['Total Anggota (terbaru)', ls.sidi_m + ls.sidi_f + ls.bapt_m + ls.bapt_f]
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(
    pairs.map(([k, v]) => ({ 'Field': k, 'Nilai': v }))), 'Data Gereja');
  /* Sheet statistik per tahun */
  const sy = (c.stats_yearly || []).slice().sort((a, b) => a.year - b.year);
  if (sy.length) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sy.map(s => ({
      'Tahun': s.year, 'Sidi Pria': +s.sidi_m || 0, 'Sidi Wanita': +s.sidi_f || 0,
      'Total Sidi': (+s.sidi_m || 0) + (+s.sidi_f || 0),
      'Baptisan Pria': +s.bapt_m || 0, 'Baptisan Wanita': +s.bapt_f || 0,
      'Total Baptisan': (+s.bapt_m || 0) + (+s.bapt_f || 0),
      'Total Anggota': (+s.sidi_m || 0) + (+s.sidi_f || 0) + (+s.bapt_m || 0) + (+s.bapt_f || 0)
    }))), 'Statistik Per Tahun');
  }
  XLSX.writeFile(wb, `gereja-${c.id}-${slug(c.name)}.xlsx`);
  toast('Excel data gereja berhasil diunduh');
}

function exportChurchPdf(c) {
  if (!libsReady('pdf')) return;
  const doc = new window.jspdf.jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  let y = pdfHeader(doc, 'Data Gereja', `${c.klasis || '—'} · ${TODAY.toLocaleDateString('id-ID')}`);
  if (c.photo) {
    try {
      const fmt = c.photo.startsWith('data:image/png') ? 'PNG' : 'JPEG';
      doc.setFillColor(...ROWALT); doc.roundedRect(28, y, 74, 74, 6, 6, 'F');
      doc.addImage(c.photo, fmt, 31, y + 3, 68, 68);
    } catch (e) { }
  }
  const nx = c.photo ? 116 : 28;
  doc.setTextColor(...NAVY); doc.setFont('helvetica', 'bold'); doc.setFontSize(16);
  doc.text(c.name || '', nx, y + 22);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(90, 104, 124);
  doc.text(`${c.klasis || '—'}`, nx, y + 40);
  y += (c.photo ? 90 : 60);

  const sect = (title) => {
    doc.setFillColor(...GOLD); doc.rect(28, y, 3, 12, 'F');
    doc.setTextColor(...NAVY); doc.setFont('helvetica', 'bold'); doc.setFontSize(11);
    doc.text(title, 38, y + 10); y += 20;
  };
  const kv = (pairs) => {
    doc.autoTable(Object.assign({}, AT, {
      startY: y, theme: 'plain',
      styles: { fontSize: 8.5, cellPadding: 3.5, textColor: [20, 39, 63] },
      columnStyles: { 0: { fontStyle: 'bold', textColor: [90, 104, 124], cellWidth: 160 } },
      body: pairs.filter(x => x[1] != null && x[1] !== '')
    }));
    y = doc.lastAutoTable.finalY + 14;
  };

  sect('Data Gereja');
  kv([['Klasis', c.klasis], ['Alamat', c.address], ['Telepon', c.phone], ['Faks', c.fax],
  ['Email', c.email], ['Tanggal Institusi', c.inst_date ? fmtD(c.inst_date) : null]]);
  sect('Statistik Keanggotaan Per Tahun');
  const sy = (c.stats_yearly || []).slice().sort((a, b) => a.year - b.year);
  if (sy.length) {
    doc.autoTable(Object.assign({}, AT, {
      startY: y,
      head: [['Tahun', 'Sidi Pria', 'Sidi Wanita', 'Total Sidi', 'Baptisan Pria', 'Baptisan Wanita', 'Total Baptisan', 'Total']],
      body: sy.map(s => {
        const sm = +s.sidi_m || 0, sf = +s.sidi_f || 0, bm = +s.bapt_m || 0, bf = +s.bapt_f || 0;
        return [s.year, fmtN(sm), fmtN(sf), fmtN(sm + sf), fmtN(bm), fmtN(bf), fmtN(bm + bf), fmtN(sm + sf + bm + bf)];
      }),
      foot: [(() => {
        let tSm = 0, tSf = 0, tBm = 0, tBf = 0;
        sy.forEach(s => { tSm += +s.sidi_m || 0; tSf += +s.sidi_f || 0; tBm += +s.bapt_m || 0; tBf += +s.bapt_f || 0; });
        return ['Grand Total', fmtN(tSm), fmtN(tSf), fmtN(tSm + tSf), fmtN(tBm), fmtN(tBf), fmtN(tBm + tBf), fmtN(tSm + tSf + tBm + tBf)];
      })()],
      columnStyles: {
        0: { fontStyle: 'bold' }, 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right', fontStyle: 'bold' },
        4: { halign: 'right' }, 5: { halign: 'right' }, 6: { halign: 'right', fontStyle: 'bold' }, 7: { halign: 'right', fontStyle: 'bold' }
      },
      footStyles: { fillColor: [222, 232, 244], textColor: NAVY, fontStyle: 'bold', fontSize: 8, halign: 'right' }
    }));
  } else {
    /* Fallback: data flat lama */
    doc.autoTable(Object.assign({}, AT, {
      startY: y,
      head: [['', 'Pria', 'Wanita', 'Total']],
      body: [
        ['Sidi', fmtN(+c.sidi_m || 0), fmtN(+c.sidi_f || 0), fmtN(chTotSidi(c))],
        ['Baptisan', fmtN(+c.bapt_m || 0), fmtN(+c.bapt_f || 0), fmtN(chTotBapt(c))],
        ['Total Anggota', '', '', fmtN(chTotAll(c))]
      ],
      columnStyles: { 0: { fontStyle: 'bold' }, 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right', fontStyle: 'bold' } },
      didParseCell: d => {
        if (d.section === 'body' && d.row.index === 2) {
          d.cell.styles.fillColor = [222, 232, 244]; d.cell.styles.textColor = NAVY; d.cell.styles.fontStyle = 'bold';
        }
      }
    }));
  }
  pdfFooter(doc);
  doc.save(`gereja-${c.id}-${slug(c.name)}.pdf`);
  toast('PDF data gereja berhasil diunduh');
}

/* ---------- Export Database Gereja ---------- */
function gerejaFilterText() {
  const parts = [];
  if (S.gereja.q.trim()) parts.push(`Kata kunci: "${S.gereja.q.trim()}"`);
  if (S.gereja.klasis) parts.push(`Klasis: ${S.gereja.klasis}`);
  return parts.join('  ·  ');
}

function exportChurchesExcel() {
  if (!libsReady('xlsx')) return;
  const rows = churchRows(), filt = gerejaFilterText();
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.map(c => {
    const ls = chLatestStats(c);
    return {
      'Klasis': c.klasis || '-', 'Foto': c.photo ? 'Ada' : '-', 'Nama': c.name, 'Alamat': c.address || '-', 'Telepon': c.phone || '-',
      'Faks': c.fax || '-', 'Email': c.email || '-', 'Tanggal Institusi': c.inst_date || '-',
      'Sidi Pria': ls.sidi_m, 'Sidi Wanita': ls.sidi_f, 'Total Sidi': ls.sidi_m + ls.sidi_f,
      'Baptisan Pria': ls.bapt_m, 'Baptisan Wanita': ls.bapt_f, 'Total Baptisan': ls.bapt_m + ls.bapt_f,
      'Total Anggota': ls.sidi_m + ls.sidi_f + ls.bapt_m + ls.bapt_f
    }
  })), 'Gereja');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    { 'Info': 'Tanggal Export', 'Nilai': TODAY.toLocaleDateString('id-ID') },
    { 'Info': 'Filter Aktif', 'Nilai': filt || 'Tidak ada (seluruh gereja)' },
    { 'Info': 'Jumlah Gereja', 'Nilai': `${rows.length} dari ${(S.data.churches || []).length}` },
    { 'Info': 'Total Anggota Tercatat', 'Nilai': rows.reduce((s, c) => s + chTotAll(c), 0) }
  ]), 'Info Export');
  XLSX.writeFile(wb, `ecclivion-database-gereja-${today8()}.xlsx`);
  toast(`Excel berisi ${rows.length} gereja berhasil diunduh`);
}

function exportChurchesPdf() {
  if (!libsReady('pdf')) return;
  const rows = churchRows(), filt = gerejaFilterText();
  const doc = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  let y = pdfHeader(doc, 'Database Gereja',
    `${rows.length} gereja${filt ? ' (sesuai filter aktif)' : ''} · ${TODAY.toLocaleDateString('id-ID')}`);
  if (filt) {
    doc.setFont('helvetica', 'italic'); doc.setFontSize(8.5); doc.setTextColor(122, 82, 0);
    doc.text(`Filter aktif — ${filt}`, 28, y); y += 14;
  }
  const tS = rows.reduce((s, c) => s + chTotSidi(c), 0), tB = rows.reduce((s, c) => s + chTotBapt(c), 0);
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['No', 'Klasis', 'Nama', 'Alamat', 'Telepon', 'Email', 'Tgl Institusi', 'Sidi', 'Baptisan', 'Total Anggota']],
    body: rows.map((c, i) => [i + 1, c.klasis || '—', c.name, c.address || '—', c.phone || '—', c.email || '—',
    c.inst_date ? fmtD(c.inst_date) : '—', fmtN(chTotSidi(c)), fmtN(chTotBapt(c)), fmtN(chTotAll(c))]),
    columnStyles: {
      0: { cellWidth: 26, halign: 'center' }, 1: { cellWidth: 92 }, 2: { cellWidth: 92, fontStyle: 'bold' },
      3: { cellWidth: 200 }, 6: { cellWidth: 58 },
      7: { halign: 'right', cellWidth: 40 }, 8: { halign: 'right', cellWidth: 48 }, 9: { halign: 'right', cellWidth: 56 }
    },
    foot: [['', '', '', '', '', '', 'Total', fmtN(tS), fmtN(tB), fmtN(tS + tB)]],
    footStyles: { fillColor: [222, 232, 244], textColor: NAVY, fontStyle: 'bold', fontSize: 8, halign: 'right' }
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-database-gereja-${today8()}.pdf`);
  toast(`PDF berisi ${rows.length} gereja berhasil diunduh`);
}

/* ---------- IMPORT GEREJA DARI EXCEL / CSV ---------- */
function mapExcelRowToChurch(row) {
  const norm = {};
  for (const [k, v] of Object.entries(row)) {
    norm[k.trim().toLowerCase().replace(/[^a-z0-9]/g, '')] = v;
  }

  const getRaw = (...keys) => {
    for (const key of keys) {
      const v = norm[key];
      if (v !== undefined && v !== null && String(v).trim() !== '') return v;
    }
    return null;
  };
  const getVal = (...keys) => {
    const v = getRaw(...keys);
    return v === null ? '' : String(v).trim();
  };

  const name = getVal('namagereja', 'nama', 'gereja', 'churchname', 'name', 'church');
  if (!name) return null;

  const fmtDate = (val) => {
    if (val === null || val === undefined || val === '') return null;
    if (val instanceof Date && !isNaN(val)) return isoDate(val);
    if (typeof val === 'number' && val > 0) {
      const ms = Math.round((val - 25569) * 86400000);
      const d = new Date(ms);
      return isNaN(d) ? null : isoDate(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    }
    let str = String(val).trim();
    if (!str) return null;
    str = str.split(/[ T]/)[0];
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
    const p = str.split(/[\/.\-]/);
    if (p.length === 3) {
      if (p[0].length === 4) return `${p[0]}-${p[1].padStart(2, '0')}-${p[2].padStart(2, '0')}`;
      if (p[2].length === 4) return `${p[2]}-${p[1].padStart(2, '0')}-${p[0].padStart(2, '0')}`;
    }
    const d = new Date(str);
    return isNaN(d) ? null : isoDate(d);
  };

  const getNum = (...keys) => {
    const v = getRaw(...keys);
    if (v === null || v === undefined || v === '') return 0;
    const n = Number(String(v).replace(/[^0-9.-]/g, ''));
    return isNaN(n) ? 0 : Math.max(0, Math.round(n));
  };

  const tgl = (...keys) => fmtDate(getRaw(...keys));
  const teks = (...keys) => getVal(...keys) || null;

  const inst_date = tgl('tanggalpelembagaan', 'tglpelembagaan', 'tanggalinstitusi', 'tglinstitusi', 'institutiondate', 'instdate', 'tanggalberdiri', 'tglberdiri', 'tglresmi');
  const sidi_m = getNum('sidipria', 'sidilakilaki', 'sidimale', 'sidim');
  const sidi_f = getNum('sidiwanita', 'sidiperempuan', 'sidifemale', 'sidif');
  const bapt_m = getNum('baptisanpria', 'baptpria', 'baptmale', 'baptisanmale', 'baptm');
  const bapt_f = getNum('baptisanwanita', 'baptwanita', 'baptfemale', 'baptisanperempuan', 'baptf');

  let klasis = teks('klasis', 'namaklasis');
  if (klasis && S.data && Array.isArray(S.data.klasis)) {
    const matched = S.data.klasis.find(k => k.name && k.name.toLowerCase() === klasis.toLowerCase());
    if (matched) klasis = matched.name;
  }

  const stats_yearly = (sidi_m || sidi_f || bapt_m || bapt_f) ? [{
    year: new Date().getFullYear(),
    sidi_m,
    sidi_f,
    bapt_m,
    bapt_f
  }] : [];

  return {
    photo: null,
    name,
    klasis,
    address: teks('alamat', 'alamatgereja', 'address'),
    phone: teks('telepon', 'telp', 'phone', 'notelp', 'nomortelepon', 'notelepon', 'kontak'),
    fax: teks('faks', 'fax', 'faksimili', 'nofaks'),
    email: teks('email', 'surel', 'mail'),
    latitude: teks('latitude', 'lat', 'garislintang'),
    longitude: teks('longitude', 'long', 'lng', 'garisbujur'),
    inst_date,
    sidi_m,
    sidi_f,
    bapt_m,
    bapt_f,
    stats_yearly
  };
}

function downloadChurchImportTemplate() {
  if (typeof XLSX === 'undefined') {
    Swal.fire('Pustaka Excel belum termuat.');
    return;
  }
  const headers = [
    'Nama Gereja *', 'Klasis', 'Tanggal Institusi / Pelembagaan', 'Alamat', 'Nomor Telepon',
    'Faks', 'Email', 'Latitude', 'Longitude',
    'Sidi Pria', 'Sidi Wanita', 'Baptisan Pria', 'Baptisan Wanita'
  ];
  const sample1 = [
    'GKI Kemang Pratama', 'Klasis Jakarta Timur', '1995-10-28',
    'Jl. Kemang Pratama Raya Blok MM No. 1, Bekasi',
    '021-82412345', '021-82412346', 'sekretariat@gkikp.org',
    '-6.271829', '106.983941',
    350, 420, 110, 130
  ];
  const sample2 = [
    'GKI Menteng', 'Klasis Jakarta Pusat', '1960-04-12',
    'Jl. H. Agus Salim No. 78, Menteng, Jakarta Pusat',
    '021-3145678', '', 'info@gkimenteng.org',
    '-6.189211', '106.828455',
    520, 580, 140, 160
  ];
  const ws = XLSX.utils.aoa_to_sheet([headers, sample1, sample2]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template Import Gereja');
  XLSX.writeFile(wb, 'Template_Import_Gereja.xlsx');
}

function openImportChurches() {
  if (!hasPerm('manage_church')) {
    Swal.fire('Anda tidak memiliki izin untuk mengimpor data gereja.');
    return;
  }
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Import Data Gereja" style="max-width:820px">
      <div class="modal-head">
        <div>
          <h2>Import Data Gereja</h2>
          <div class="mh-sub">Unggah berkas Excel (.xlsx, .xls) atau .csv berisi data gereja</div>
        </div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px; background:#F8FAFC; padding:12px 16px; border-radius:8px; border:1px solid #E2E8F0;">
          <div>
            <strong style="color:#1E293B; font-size:14px;">Belum punya format file?</strong>
            <div style="color:#64748B; font-size:12px;">Unduh template Excel resmi untuk melihat susunan kolom data gereja.</div>
          </div>
          <button class="btn btn-ghost" id="dlChurchTemplateBtn" style="white-space:nowrap">${IC.download} Unduh Template Excel</button>
        </div>

        <div class="f-item" style="margin-bottom:16px;">
          <label for="impChurchFile">Pilih Berkas Excel / CSV *</label>
          <input type="file" id="impChurchFile" accept=".xlsx, .xls, .csv">
        </div>

        <div id="impChurchPreview" style="margin-top:16px; display:none;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <h4 style="margin:0; font-size:14px; color:#1E293B">Pratinjau Data Impor</h4>
            <span id="impChurchSummary" style="font-size:12px; color:#64748B"></span>
          </div>
          <div class="table-wrap" style="max-height:260px; overflow-y:auto; border:1px solid #E2E8F0; border-radius:6px;">
            <table class="data" style="font-size:12px;">
              <thead>
                <tr>
                  <th style="width:40px">No</th>
                  <th>Nama Gereja</th>
                  <th>Klasis</th>
                  <th>Telepon</th>
                  <th>Tgl Institusi</th>
                  <th style="text-align:right">Sidi</th>
                  <th style="text-align:right">Baptisan</th>
                  <th style="text-align:right">Total</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody id="impChurchPrevBody"></tbody>
            </table>
          </div>
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" id="impChurchCancel">Batal</button>
        <button class="btn btn-gold" id="impChurchSaveBtn" disabled>${IC.upload} Impor Data</button>
      </div>
    </div>
  `);

  box.el.querySelector('#dlChurchTemplateBtn').addEventListener('click', downloadChurchImportTemplate);
  box.el.querySelector('#impChurchCancel').addEventListener('click', box.close);

  const fileInput = box.el.querySelector('#impChurchFile');
  const impPreview = box.el.querySelector('#impChurchPreview');
  const prevBody = box.el.querySelector('#impChurchPrevBody');
  const impSummary = box.el.querySelector('#impChurchSummary');
  const impSaveBtn = box.el.querySelector('#impChurchSaveBtn');

  let parsedChurches = [];

  fileInput.addEventListener('change', () => {
    const file = fileInput.files[0];
    if (!file) {
      impPreview.style.display = 'none';
      impSaveBtn.disabled = true;
      parsedChurches = [];
      return;
    }

    if (typeof XLSX === 'undefined') {
      Swal.fire('Pustaka Excel belum termuat. Silakan muat ulang halaman.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: 'array', cellDates: true });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const rawRows = XLSX.utils.sheet_to_json(sheet, { defval: '' });

        if (!rawRows.length) {
          Swal.fire('Berkas kosong atau format tidak sesuai.');
          impPreview.style.display = 'none';
          impSaveBtn.disabled = true;
          return;
        }

        parsedChurches = [];
        rawRows.forEach((row, idx) => {
          const c = mapExcelRowToChurch(row);
          parsedChurches.push({ rowIdx: idx + 1, data: c, raw: row });
        });

        const validCount = parsedChurches.filter(c => c.data).length;
        const invalidCount = parsedChurches.length - validCount;

        impSummary.innerHTML = `Total <b>${parsedChurches.length}</b> baris (<b>${validCount}</b> valid, <span style="color:${invalidCount ? '#DC2626' : '#64748B'}"><b>${invalidCount}</b> lewati/tanpa nama</span>)`;

        prevBody.innerHTML = parsedChurches.map(c => {
          if (!c.data) {
            return `<tr style="background:#FEF2F2">
              <td>${c.rowIdx}</td>
              <td colspan="7" style="color:#DC2626">Baris ini dilewati (Nama Gereja kosong)</td>
              <td><span class="badge" style="background:#FEE2E2;color:#991B1B">Dilewati</span></td>
            </tr>`;
          }
          const item = c.data;
          const totSidi = (item.sidi_m || 0) + (item.sidi_f || 0);
          const totBapt = (item.bapt_m || 0) + (item.bapt_f || 0);
          const totAll = totSidi + totBapt;
          return `<tr>
            <td>${c.rowIdx}</td>
            <td><b>${esc(item.name)}</b></td>
            <td>${esc(item.klasis || '—')}</td>
            <td>${esc(item.phone || '—')}</td>
            <td>${item.inst_date ? fmtD(item.inst_date) : '—'}</td>
            <td style="text-align:right">${fmtN(totSidi)}</td>
            <td style="text-align:right">${fmtN(totBapt)}</td>
            <td style="text-align:right"><b>${fmtN(totAll)}</b></td>
            <td><span style="color:#16A34A">✓ Valid</span></td>
          </tr>`;
        }).join('');

        impPreview.style.display = 'block';
        impSaveBtn.disabled = validCount === 0;
      } catch (err) {
        console.error(err);
        Swal.fire('Gagal membaca berkas Excel/CSV: ' + err.message);
      }
    };
    reader.readAsArrayBuffer(file);
  });

  impSaveBtn.addEventListener('click', async () => {
    const validList = parsedChurches.filter(c => c.data).map(c => c.data);
    if (!validList.length) return;

    impSaveBtn.disabled = true;
    impSaveBtn.textContent = 'Menyimpan...';

    let successCount = 0;
    const gagal = [];

    for (let idx = 0; idx < validList.length; idx++) {
      const c = validList[idx];
      impSaveBtn.textContent = `Menyimpan ${idx + 1}/${validList.length}…`;
      try {
        const r = await apiChurchAdd(c);
        c.id = r.id || (Math.max(0, ...(S.data.churches || []).map(x => x.id || 0)) + 1);
        (S.data.churches ||= []).push(c);
        successCount++;
      } catch (err) {
        gagal.push({ baris: idx + 1, nama: c.name, sebab: err.message || 'Gagal disimpan' });
      }
    }

    box.close();
    drawChurchTable();

    if (!gagal.length) {
      toast(`Impor selesai: ${successCount} data gereja tersimpan`);
      return;
    }

    const kelompok = {};
    gagal.forEach(g => { kelompok[g.sebab] = (kelompok[g.sebab] || 0) + 1; });
    const ringkas = Object.entries(kelompok)
      .sort((a, b) => b[1] - a[1])
      .map(([sebab, n]) => `<b>${n} baris</b> — ${esc(sebab)}`).join('<br>');
    const contoh = gagal.slice(0, 8)
      .map(g => `baris ${g.baris} · ${esc(g.nama || '-')}`).join('<br>');
    Swal.fire({
      icon: successCount ? 'warning' : 'error',
      title: successCount ? 'Sebagian Data Gagal Diimpor' : 'Impor Gagal',
      html: `<div style="text-align:left">`
        + `${successCount} baris tersimpan, <b>${gagal.length} baris gagal</b>.<br><br>`
        + `<b>Sebab:</b><br>${ringkas}<br><br>`
        + `<b>Contoh baris yang gagal:</b><br>${contoh}`
        + (gagal.length > 8 ? `<br>…dan ${gagal.length - 8} baris lainnya.` : '')
        + `</div>`
    });
  });
}


/* ============================================================
   DATABASE PENDETA
   ============================================================ */
/* Pilihan Pendidikan Terakhir pada Database Pendeta */
const PASTOR_EDU = ['S-1', 'S-2', 'S-3', 'Lainnya'];
const PASTOR_STATUS_DEFAULT = ['Aktif', 'Emeritus', 'Ditanggalkan', 'Meninggal Dunia'];
Object.defineProperty(window, 'PASTOR_STATUSES', {
  get() {
    const m = (S.data && S.data.pastor_statuses) ? S.data.pastor_statuses.map(s => s.name) : [];
    return m.length ? m : PASTOR_STATUS_DEFAULT;
  }
});
const apiPastorAdd = p => apiCall('/api/pastors', 'POST', p);
const apiPastorSave = p => apiCall(`/api/pastors/${p.id}`, 'PUT', p);
const apiPastorDelete = id => apiCall(`/api/pastors/${id}`, 'DELETE');
const apiPFamAdd = f => apiCall('/api/pastor-families', 'POST', f);
const apiPFamDelete = id => apiCall(`/api/pastor-families/${id}`, 'DELETE');
const apiPAsgAdd = a => apiCall('/api/pastor-assignments', 'POST', a);
const apiPAsgDelete = id => apiCall(`/api/pastor-assignments/${id}`, 'DELETE');

const pastorStatusBadge = st => {
  const cls = st === 'Aktif' ? 'aktif' : st === 'Meninggal Dunia' ? 'meninggal' : 'rel';
  return `<span class="badge ${cls}">${esc(st)}</span>`;
};
const churchDatalist = (id) => {
  const names = [...new Set([
    ...((S.data.churches || []).map(c => c.name)),
    ...((S.data.pastors || []).flatMap(p => [p.church, p.elder_church, p.pastor_church]).filter(Boolean))
  ])].sort();
  return `<datalist id="${id}">${names.map(n => `<option value="${esc(n)}"></option>`).join('')}</datalist>`;
};

/* ---------- IMPORT PENDETA DARI EXCEL / CSV ---------- */
function mapExcelRowToPastor(row) {
  const norm = {};
  for (const [k, v] of Object.entries(row)) {
    norm[k.trim().toLowerCase().replace(/[^a-z0-9]/g, '')] = v;
  }

  const getRaw = (...keys) => {
    for (const key of keys) {
      const v = norm[key];
      if (v !== undefined && v !== null && String(v).trim() !== '') return v;
    }
    return null;
  };
  const getVal = (...keys) => {
    const v = getRaw(...keys);
    return v === null ? '' : String(v).trim();
  };

  const name = getVal('namalengkap', 'nama', 'namapendeta', 'pastorname', 'name');
  if (!name) return null;

  let gender = getVal('jeniskelamin', 'gender', 'jk', 'sex');
  const g = gender.toLowerCase();
  if (g.startsWith('perempuan') || g.startsWith('wanita') || g === 'p' || g === 'w' || g === 'f') {
    gender = 'Perempuan';
  } else {
    gender = 'Laki-laki';
  }

  const fmtDate = (val) => {
    if (val === null || val === undefined || val === '') return null;
    if (val instanceof Date && !isNaN(val)) return isoDate(val);
    if (typeof val === 'number' && val > 0) {
      const ms = Math.round((val - 25569) * 86400000);
      const d = new Date(ms);
      return isNaN(d) ? null : isoDate(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    }
    let str = String(val).trim();
    if (!str) return null;
    str = str.split(/[ T]/)[0];
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
    const p = str.split(/[\/.\-]/);
    if (p.length === 3) {
      if (p[0].length === 4) return `${p[0]}-${p[1].padStart(2, '0')}-${p[2].padStart(2, '0')}`;
      if (p[2].length === 4) return `${p[2]}-${p[1].padStart(2, '0')}-${p[0].padStart(2, '0')}`;
    }
    const d = new Date(str);
    return isNaN(d) ? null : isoDate(d);
  };
  const tgl = (...keys) => fmtDate(getRaw(...keys));
  const teks = (...keys) => getVal(...keys) || null;

  let blood = teks('golongandarah', 'goldarah', 'blood', 'bloodtype');
  if (blood) {
    const ub = blood.toUpperCase();
    if (['A', 'B', 'AB', 'O'].includes(ub)) blood = ub;
    else blood = null;
  }

  let status = getVal('statuspendeta', 'status');
  if (!status) status = 'Aktif';

  return {
    photo: null,
    name: name,
    gender: gender,
    birthday: tgl('tanggallahir', 'tgllahir', 'birthday', 'bday'),
    birth_city: teks('tempatlahir', 'kotalahir', 'kotakelahiran', 'birthcity'),
    blood: blood || null,
    ethnic: teks('suku', 'etnis', 'ethnic'),
    ktp: teks('nomorktp', 'noktp', 'ktp', 'nik', 'noidentitas'),
    email: teks('email', 'surel'),
    phone: teks('nomortelepon', 'notelepon', 'telepon', 'telp', 'phone', 'hp', 'nohp'),
    address: teks('alamattinggal', 'alamat', 'address'),
    university: teks('perguruantinggi', 'universitas', 'univ', 'university'),
    edu: teks('pendidikanterakhir', 'pendidikan', 'edu', 'lasteducation'),
    church: teks('gerejamelayani', 'gereja', 'church'),
    elder_date: tgl('tanggalsebagaipenatua', 'tglpenatua', 'elderdate'),
    elder_church: teks('gerejasebagaipenatua', 'gerejapenatua', 'elderchurch'),
    pastor_date: tgl('tanggalsebagaipendeta', 'tglmenjadipendeta', 'tglpendeta', 'pastordate'),
    pastor_church: teks('gerejasebagaipendeta', 'gerejapendeta', 'pastorchurch'),
    emeritus_date: tgl('tanggalemeritus', 'tglemeritus', 'emeritusdate'),
    termination_date: tgl('tanggalpemberhentian', 'tglpemberhentian', 'terminationdate'),
    death_date: tgl('tanggalmeninggal', 'tglmeninggal', 'deathdate'),
    status: status,
    notes: teks('catatan', 'keterangan', 'notes')
  };
}

function downloadPastorImportTemplate() {
  if (typeof XLSX === 'undefined') {
    Swal.fire('Pustaka Excel belum termuat.');
    return;
  }
  const headers = [
    'Nama Lengkap *', 'Jenis Kelamin', 'Tanggal Lahir', 'Tempat Lahir',
    'Golongan Darah', 'Suku / Etnis', 'Nomor KTP', 'Email', 'Nomor Telepon',
    'Alamat Tinggal', 'Perguruan Tinggi', 'Pendidikan Terakhir', 'Gereja Melayani',
    'Tanggal sebagai Penatua', 'Gereja sebagai Penatua',
    'Tanggal sebagai Pendeta', 'Gereja sebagai Pendeta',
    'Tanggal Emeritus', 'Tanggal Pemberhentian', 'Tanggal Meninggal',
    'Status Pendeta', 'Catatan'
  ];
  const sample1 = [
    'Pdt. Dr. Yohanes Sutanto, M.Th.', 'Laki-laki', '1970-03-12', 'Yogyakarta',
    'O', 'Jawa', '3275011203700001', 'yohanes.sutanto@example.com', '081234567890',
    'Jl. Cempaka Putih No. 15, Jakarta Pusat', 'STFT Jakarta', 'S-3', 'GKI Kemang Pratama',
    '1996-05-10', 'GKI Gejayan',
    '2000-08-20', 'GKI Kemang Pratama',
    '', '', '',
    'Aktif', 'Melayani penuh waktu'
  ];
  const sample2 = [
    'Pdt. Deborah Simanjuntak, S.Si.Teol.', 'Perempuan', '1982-08-25', 'Medan',
    'A', 'Batak', '3171022508820002', 'deborah.simanjuntak@example.com', '081398765432',
    'Jl. Boulevard Barat Raya Blok A No. 8', 'Universitas Kristen Duta Wacana', 'S-1', 'GKI Menteng',
    '2008-04-14', 'GKI Medan',
    '2012-10-18', 'GKI Menteng',
    '', '', '',
    'Aktif', ''
  ];
  const ws = XLSX.utils.aoa_to_sheet([headers, sample1, sample2]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template Import Pendeta');
  XLSX.writeFile(wb, 'Template_Import_Pendeta.xlsx');
}

function openImportPastors() {
  if (!hasPerm('manage_pastor')) {
    Swal.fire('Anda tidak memiliki izin untuk mengimpor data pendeta.');
    return;
  }
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Import Data Pendeta" style="max-width:780px">
      <div class="modal-head">
        <div>
          <h2>Import Data Pendeta</h2>
          <div class="mh-sub">Unggah berkas Excel (.xlsx, .xls) atau .csv berisi data pendeta</div>
        </div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px; background:#F8FAFC; padding:12px 16px; border-radius:8px; border:1px solid #E2E8F0;">
          <div>
            <strong style="color:#1E293B; font-size:14px;">Belum punya format file?</strong>
            <div style="color:#64748B; font-size:12px;">Unduh template Excel resmi untuk melihat susunan kolom data pendeta.</div>
          </div>
          <button class="btn btn-ghost" id="dlPastorTemplateBtn" style="white-space:nowrap">${IC.download} Unduh Template Excel</button>
        </div>

        <div class="f-item" style="margin-bottom:16px;">
          <label for="impPastorFile">Pilih Berkas Excel / CSV *</label>
          <input type="file" id="impPastorFile" accept=".xlsx, .xls, .csv">
        </div>

        <div id="impPastorPreview" style="margin-top:16px; display:none;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <h4 style="margin:0; font-size:14px; color:#1E293B">Pratinjau Data Impor</h4>
            <span id="impPastorSummary" style="font-size:12px; color:#64748B"></span>
          </div>
          <div class="table-wrap" style="max-height:260px; overflow-y:auto; border:1px solid #E2E8F0; border-radius:6px;">
            <table class="data" style="font-size:12px;">
              <thead>
                <tr>
                  <th>No</th>
                  <th>Nama Lengkap</th>
                  <th>Jenis Kelamin</th>
                  <th>Gereja Melayani</th>
                  <th>Nomor Telepon</th>
                  <th>Status</th>
                  <th>Keterangan</th>
                </tr>
              </thead>
              <tbody id="impPastorPrevBody"></tbody>
            </table>
          </div>
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" id="impPastorCancel">Batal</button>
        <button class="btn btn-gold" id="impPastorSaveBtn" disabled>${IC.upload} Impor Data</button>
      </div>
    </div>
  `);

  box.el.querySelector('#dlPastorTemplateBtn').addEventListener('click', downloadPastorImportTemplate);
  box.el.querySelector('#impPastorCancel').addEventListener('click', box.close);

  const fileInput = box.el.querySelector('#impPastorFile');
  const impPreview = box.el.querySelector('#impPastorPreview');
  const prevBody = box.el.querySelector('#impPastorPrevBody');
  const impSummary = box.el.querySelector('#impPastorSummary');
  const impSaveBtn = box.el.querySelector('#impPastorSaveBtn');

  let parsedPastors = [];

  fileInput.addEventListener('change', () => {
    const file = fileInput.files[0];
    if (!file) {
      impPreview.style.display = 'none';
      impSaveBtn.disabled = true;
      parsedPastors = [];
      return;
    }

    if (typeof XLSX === 'undefined') {
      Swal.fire('Pustaka Excel belum termuat. Silakan muat ulang halaman.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: 'array', cellDates: true });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const rawRows = XLSX.utils.sheet_to_json(sheet, { defval: '' });

        if (!rawRows.length) {
          Swal.fire('Berkas kosong atau format tidak sesuai.');
          impPreview.style.display = 'none';
          impSaveBtn.disabled = true;
          return;
        }

        parsedPastors = [];
        rawRows.forEach((row, idx) => {
          const p = mapExcelRowToPastor(row);
          parsedPastors.push({ rowIdx: idx + 1, data: p, raw: row });
        });

        const validCount = parsedPastors.filter(p => p.data).length;
        const invalidCount = parsedPastors.length - validCount;

        impSummary.innerHTML = `Total <b>${parsedPastors.length}</b> baris (<b>${validCount}</b> valid, <span style="color:${invalidCount ? '#DC2626' : '#64748B'}"><b>${invalidCount}</b> lewati/tanpa nama</span>)`;

        prevBody.innerHTML = parsedPastors.map(p => {
          if (!p.data) {
            return `<tr style="background:#FEF2F2">
              <td>${p.rowIdx}</td>
              <td colspan="5" style="color:#DC2626">Baris ini dilewati (Nama Lengkap kosong)</td>
              <td><span class="badge" style="background:#FEE2E2;color:#991B1B">Dilewati</span></td>
            </tr>`;
          }
          const item = p.data;
          return `<tr>
            <td>${p.rowIdx}</td>
            <td><b>${esc(item.name)}</b></td>
            <td>${esc(item.gender)}</td>
            <td>${esc(item.church || '—')}</td>
            <td>${esc(item.phone || '—')}</td>
            <td>${pastorStatusBadge(item.status)}</td>
            <td><span style="color:#16A34A">✓ Valid</span></td>
          </tr>`;
        }).join('');

        impPreview.style.display = 'block';
        impSaveBtn.disabled = validCount === 0;
      } catch (err) {
        console.error(err);
        Swal.fire('Gagal membaca berkas Excel/CSV: ' + err.message);
      }
    };
    reader.readAsArrayBuffer(file);
  });

  impSaveBtn.addEventListener('click', async () => {
    const validList = parsedPastors.filter(p => p.data).map(p => p.data);
    if (!validList.length) return;

    impSaveBtn.disabled = true;
    impSaveBtn.textContent = 'Menyimpan...';

    let successCount = 0;
    const gagal = [];

    for (let idx = 0; idx < validList.length; idx++) {
      const p = validList[idx];
      impSaveBtn.textContent = `Menyimpan ${idx + 1}/${validList.length}…`;
      try {
        const r = await apiPastorAdd(p);
        p.id = r.id || (Math.max(0, ...(S.data.pastors || []).map(x => x.id || 0)) + 1);
        (S.data.pastors ||= []).push(p);
        successCount++;
      } catch (err) {
        gagal.push({ baris: idx + 1, nama: p.name, sebab: err.message || 'Gagal disimpan' });
      }
    }

    box.close();
    drawPastorTable();

    if (!gagal.length) {
      toast(`Impor selesai: ${successCount} data pendeta tersimpan`);
      return;
    }

    const kelompok = {};
    gagal.forEach(g => { kelompok[g.sebab] = (kelompok[g.sebab] || 0) + 1; });
    const ringkas = Object.entries(kelompok)
      .sort((a, b) => b[1] - a[1])
      .map(([sebab, n]) => `<b>${n} baris</b> — ${esc(sebab)}`).join('<br>');
    const contoh = gagal.slice(0, 8)
      .map(g => `baris ${g.baris} · ${esc(g.nama || '-')}`).join('<br>');
    Swal.fire({
      icon: successCount ? 'warning' : 'error',
      title: successCount ? 'Sebagian Data Gagal Diimpor' : 'Impor Gagal',
      html: `<div style="text-align:left">`
        + `${successCount} baris tersimpan, <b>${gagal.length} baris gagal</b>.<br><br>`
        + `<b>Sebab:</b><br>${ringkas}<br><br>`
        + `<b>Contoh baris yang gagal:</b><br>`
        + `<span style="font-size:12px">${contoh}</span></div>`
    });
  });
}

function renderPastors() {
  S.pendeta = S.pendeta || { q: '', status: '' };
  const canManage = hasPerm('manage_pastor');
  $('#content').innerHTML = `
    <div class="toolbar">
      <div class="search-wrap">${IC.search}
        <input class="search-input" id="pdQ" type="search" placeholder="Cari nama, gereja, kota lahir, atau telepon…" value="${esc(S.pendeta.q)}" aria-label="Cari pendeta">
      </div>
      <select class="mini" id="pdStatus" aria-label="Filter status">
        <option value="">Semua Status</option>
        ${PASTOR_STATUSES.map(s => `<option ${S.pendeta.status === s ? 'selected' : ''}>${s}</option>`).join('')}
      </select>
      <button class="btn btn-ghost" id="pdPdf" style="margin-left:auto" title="Unduh database pendeta sebagai PDF (sesuai filter aktif)">${IC.download} PDF</button>
      <button class="btn btn-ghost" id="pdXls" title="Unduh database pendeta sebagai Excel (sesuai filter aktif)">${IC.download} Excel</button>
      <button class="btn btn-ghost" id="pdImpXls" title="Import data pendeta dari berkas Excel / CSV" ${canManage?'':'disabled'}>${IC.upload} Import Excel</button>
      <button class="btn btn-gold" id="pdAdd" ${canManage?'':'disabled'}>${IC.plus} Tambah Pendeta</button>
    </div>
    <div class="card table-card">
      <div style="padding:18px 18px 0">
        <h3>Daftar Pendeta</h3>
        <div class="card-sub">Klik baris untuk membuka data pendeta lengkap dengan hubungan keluarga &amp; penugasan pelayanan</div>
      </div>
      <div class="table-wrap">
        <table class="data">
          <thead><tr>
            <th>Nama</th><th>Jenis Kelamin</th><th>Gereja</th><th>Tgl Lahir</th>
            <th title="Tgl Menjadi Pendeta">Menjadi Pendeta</th><th>Telepon</th><th>Status</th><th style="width:90px"></th>
          </tr></thead>
          <tbody id="pdBody"></tbody>
        </table>
      </div>
      <div class="table-foot"><span id="pdInfo"></span></div>
    </div>`;
  $('#pdQ').addEventListener('input', e => { S.pendeta.q = e.target.value; drawPastorTable(); });
  $('#pdStatus').addEventListener('change', e => { S.pendeta.status = e.target.value; drawPastorTable(); });
  $('#pdAdd').addEventListener('click', (e) => { if (!hasPerm('manage_pastor') || e.currentTarget.disabled) return; openPastorForm(null); });
  $('#pdImpXls')?.addEventListener('click', (e) => { if (!hasPerm('manage_pastor') || e.currentTarget.disabled) return; openImportPastors(); });
  $('#pdPdf').addEventListener('click', exportPastorsPdf);
  $('#pdXls').addEventListener('click', exportPastorsExcel);
  drawPastorTable();
}

function pastorRows() {
  const q = S.pendeta.q.trim().toLowerCase();
  return (S.data.pastors || []).filter(p => {
    if (S.pendeta.status && p.status !== S.pendeta.status) return false;
    if (q && ![p.name, p.church, p.birth_city, p.phone, p.email, p.university].some(v => (v || '').toLowerCase().includes(q))) return false;
    return true;
  }).sort((a, b) => a.id - b.id);
}

function drawPastorTable() {
  const rows = pastorRows();
  $('#pdBody').innerHTML = rows.length ? rows.map(p => `
    <tr data-id="${p.id}" tabindex="0">
      <td><div class="cell-name">${avatar(p)}<div><div class="nm">${esc(p.name)}</div><div class="no">ID ${p.id}</div></div></div></td>
      <td>${esc(p.gender || '—')}</td>
      <td>${esc(p.church || '—')}</td>
      <td style="white-space:nowrap">${p.birthday ? fmtD(p.birthday) : '—'}</td>
      <td style="white-space:nowrap">${p.pastor_date ? fmtD(p.pastor_date) : '—'}</td>
      <td style="white-space:nowrap">${esc(p.phone || '—')}</td>
      <td>${pastorStatusBadge(p.status)}</td>
      <td class="row-act" style="text-align:right">
        <button class="icon-btn pd-edit" data-id="${p.id}" title="Ubah" aria-label="Ubah" ${hasPerm('manage_pastor')?'':'disabled'}>${IC.edit}</button>
        <button class="icon-btn danger pd-del" data-id="${p.id}" title="Hapus" aria-label="Hapus" ${hasPerm('manage_pastor')?'':'disabled'}>✕</button>
      </td>
    </tr>`).join('') : `<tr><td colspan="8" style="text-align:center;padding:34px;color:var(--muted)">Belum ada data pendeta. Klik "Tambah Pendeta" untuk memulai.</td></tr>`;
  $('#pdInfo').textContent = `${fmtN(rows.length)} dari ${fmtN((S.data.pastors || []).length)} pendeta`;
  const find = id => S.data.pastors.find(p => p.id === +id);
  $$('.pd-edit').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); openPastorForm(find(b.dataset.id)); }));
  $$('.pd-del').forEach(b => b.addEventListener('click', async e => {
    e.stopPropagation();
    const p = find(b.dataset.id);
    if (!confirm(`Hapus "${p.name}"? Hubungan keluarga & penugasannya ikut terhapus.`)) return;
    try {
      await apiPastorDelete(p.id);
      S.data.pastors = S.data.pastors.filter(x => x.id !== p.id);
      S.data.pastor_families = (S.data.pastor_families || []).filter(x => x.pastor_id !== p.id);
      S.data.pastor_assignments = (S.data.pastor_assignments || []).filter(x => x.pastor_id !== p.id);
      toast('Pendeta dihapus'); drawPastorTable();
    } catch (err) { Swal.fire(err.message); }
  }));
  $$('#pdBody tr[data-id]').forEach(tr => tr.addEventListener('click', () => openPastorDetail(+tr.dataset.id)));
}

/* ---------- Detail pendeta (Data Pendeta) ---------- */
function pastorFams(id) { return (S.data.pastor_families || []).filter(f => f.pastor_id === id); }
function pastorAsgs(id) {
  return (S.data.pastor_assignments || []).filter(a => a.pastor_id === id)
    .slice().sort((a, b) => (a.period_start || '').localeCompare(b.period_start || ''));
}

function openPastorDetail(id) {
  const p = (S.data.pastors || []).find(x => x.id === id); if (!p) return;
  const fams = pastorFams(id), asgs = pastorAsgs(id);
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Data pendeta">
      <div class="modal-head">
        ${avatar(p, 'avatar-l')}
        <div>
          <h2>${esc(p.name)}</h2>
          <div class="mh-sub">${esc(p.church || '—')} · ${pastorStatusBadge(p.status)}</div>
        </div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="detail-sect">Informasi Pribadi</div>
        <div class="detail-grid">
          ${dItem('Nama Lengkap', esc(p.name))}
          ${dItem('Jenis Kelamin', esc(p.gender || '—'))}
          ${dItem('Golongan Darah', esc(p.blood || '—'))}
          ${dItem('Universitas/Lulusan', esc(p.university || '—'))}
          ${dItem('Pendidikan Terakhir', esc(p.edu || '—'))}
          ${dItem('KTP', esc(p.ktp || '—'))}
          ${dItem('Alamat', esc(p.address || '—'), true)}
          ${dItem('Gereja', esc(p.church || '—'))}
          ${dItem('Tanggal Lahir', p.birthday ? fmtD(p.birthday) : '—')}
          ${dItem('Tempat Lahir', esc(p.birth_city || '—'))}
          ${dItem('Suku', esc(p.ethnic || '—'))}
          ${dItem('Email', esc(p.email || '—'))}
          ${dItem('Telepon', esc(p.phone || '—'))}
        </div>
        <div class="detail-sect">Informasi Pentahbisan</div>
        <div class="detail-grid">
          ${dItem('Tanggal sebagai Penatua', p.elder_date ? fmtD(p.elder_date) : '—')}
          ${dItem('Gereja sebagai Penatua', esc(p.elder_church || '—'))}
          ${dItem('Tanggal sebagai Pendeta', p.pastor_date ? fmtD(p.pastor_date) : '—')}
          ${dItem('Gereja sebagai Pendeta', esc(p.pastor_church || '—'))}
          ${dItem('Tanggal Emeritus', p.emeritus_date ? fmtD(p.emeritus_date) : '—')}
          ${dItem('Tanggal Pemberhentian', p.termination_date ? fmtD(p.termination_date) : '—')}
          ${dItem('Tanggal Meninggal', p.death_date ? fmtD(p.death_date) : '—')}
          ${dItem('Status Pendeta', pastorStatusBadge(p.status))}
          ${dItem('Catatan', esc(p.notes || '—'), true)}
        </div>
        <div class="detail-sect with-btn"><span>Hubungan Keluarga</span>
          <button class="btn-mini" id="pfAdd" ${hasPerm('manage_pastor')?'':'disabled'}>${IC.plus} Tambah Hubungan</button></div>
        ${fams.length ? `<div class="table-wrap mini"><table class="data mini-table">
          <thead><tr><th>Nama</th><th>Relasi</th><th>Tgl Lahir</th><th>Pekerjaan</th><th></th></tr></thead>
          <tbody>${fams.map(f => `<tr>
            <td><b>${esc(f.name)}</b></td>
            <td><span class="badge rel">${esc(f.relation || '—')}</span></td>
            <td style="white-space:nowrap">${f.birthday ? fmtD(f.birthday) : '—'}</td>
            <td class="muted">${esc(f.occupation || '—')}</td>
            <td class="row-act"><button class="icon-btn danger pf-del" data-id="${f.id}" title="Hapus" aria-label="Hapus hubungan" ${hasPerm('manage_pastor')?'':'disabled'}>✕</button></td>
          </tr>`).join('')}</tbody></table></div>`
      : `<div class="empty-note">Belum ada hubungan keluarga yang tercatat.</div>`}
        <div class="detail-sect with-btn"><span>Penugasan Pelayanan</span>
          <button class="btn-mini" id="paAdd" ${hasPerm('manage_pastor')?'':'disabled'}>${IC.plus} Tambah Penugasan</button></div>
        ${asgs.length ? `<div class="table-wrap mini"><table class="data mini-table">
          <thead><tr><th>Gereja</th><th>Jabatan</th><th>Catatan</th><th>No Dokumen</th><th>Tgl Dokumen</th><th>Periode Mulai</th><th>Periode Berakhir</th><th></th></tr></thead>
          <tbody>${asgs.map(a => `<tr>
            <td>${esc(a.church || '—')}</td>
            <td><span class="badge aktif" style="background:var(--sky-100);color:var(--blue-600)">${esc(a.title || '—')}</span></td>
            <td class="muted">${esc(a.notes || '—')}</td>
            <td style="white-space:nowrap">${esc(a.doc_number || '—')}</td>
            <td style="white-space:nowrap">${a.doc_date ? fmtD(a.doc_date) : '—'}</td>
            <td style="white-space:nowrap">${a.period_start ? fmtD(a.period_start) : '—'}</td>
            <td style="white-space:nowrap">${a.period_end ? fmtD(a.period_end) : '—'}</td>
            <td class="row-act"><button class="icon-btn danger pa-del" data-id="${a.id}" title="Hapus" aria-label="Hapus penugasan" ${hasPerm('manage_pastor')?'':'disabled'}>✕</button></td>
          </tr>`).join('')}</tbody></table></div>`
      : `<div class="empty-note">Belum ada penugasan pelayanan yang tercatat.</div>`}
      </div>
      <div class="modal-foot">
        <button class="btn btn-sm" id="expPdXls" style="background:#22A565; color:#fff" title="Unduh data pendeta lengkap (Excel)">${IC.download} Export Excel</button>
        <button class="btn btn-sm" id="expPdPdf" style="background:#22A565; color:#fff; margin-left:8px" title="Unduh data pendeta lengkap (PDF)">${IC.download} Export PDF</button>
        <span style="flex:1"></span>
        <button class="btn btn-danger" id="delBtn" ${hasPerm('manage_pastor')?'':'disabled'}>${IC.trash} Hapus</button>
        <button class="btn btn-blue" id="editBtn" ${hasPerm('manage_pastor')?'':'disabled'}>${IC.edit} Ubah Data</button>
      </div>
    </div>`);
  box.el.querySelector('#expPdPdf').addEventListener('click', () => exportPastorPdf(p));
  box.el.querySelector('#expPdXls').addEventListener('click', () => exportPastorExcel(p));
  box.el.querySelector('#pfAdd').addEventListener('click', () => { box.close(); openPastorFamForm(p); });
  box.el.querySelector('#paAdd').addEventListener('click', () => { box.close(); openPastorAsgForm(p); });
  box.el.querySelectorAll('.pf-del').forEach(b => b.addEventListener('click', async () => {
    if (!confirm('Hapus hubungan keluarga ini?')) return;
    try {
      await apiPFamDelete(+b.dataset.id);
      S.data.pastor_families = S.data.pastor_families.filter(x => x.id !== +b.dataset.id);
      box.close(); openPastorDetail(id); toast('Hubungan keluarga dihapus');
    } catch (err) { Swal.fire(err.message); }
  }));
  box.el.querySelectorAll('.pa-del').forEach(b => b.addEventListener('click', async () => {
    if (!confirm('Hapus penugasan ini?')) return;
    try {
      await apiPAsgDelete(+b.dataset.id);
      S.data.pastor_assignments = S.data.pastor_assignments.filter(x => x.id !== +b.dataset.id);
      box.close(); openPastorDetail(id); toast('Penugasan dihapus');
    } catch (err) { Swal.fire(err.message); }
  }));
  box.el.querySelector('#editBtn').addEventListener('click', () => { box.close(); openPastorForm(p); });
  box.el.querySelector('#delBtn').addEventListener('click', async () => {
    if (!confirm(`Hapus "${p.name}"? Hubungan keluarga & penugasannya ikut terhapus.`)) return;
    try {
      await apiPastorDelete(p.id);
      S.data.pastors = S.data.pastors.filter(x => x.id !== p.id);
      S.data.pastor_families = (S.data.pastor_families || []).filter(x => x.pastor_id !== p.id);
      S.data.pastor_assignments = (S.data.pastor_assignments || []).filter(x => x.pastor_id !== p.id);
      box.close(); toast('Pendeta dihapus'); drawPastorTable();
    } catch (err) { Swal.fire(err.message); }
  });
}

/* ---------- Form pendeta (Foto sebelum Nama) ---------- */
function openPastorForm(item) {
  const isNew = !item;
  const canManage = hasPerm('manage_pastor');
  if (isNew && !canManage) {
    Swal.fire('Anda tidak memiliki izin untuk menambah database pendeta.');
    return;
  }
  const v = item || {
    name: '', gender: 'Laki-laki', blood: '', university: '', edu: '', ktp: '',
    address: '', church: '', birthday: '', birth_city: '', ethnic: '', email: '', phone: '',
    elder_date: '', elder_church: '', pastor_date: '', pastor_church: '',
    emeritus_date: '', termination_date: '', death_date: '', status: 'Aktif', notes: '', photo: null
  };
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="${isNew ? 'Tambah' : 'Ubah'} pendeta">
      <div class="modal-head">
        <div class="photo-up">
          <div class="avatar-l ${v.photo ? 'has-photo' : ''}" id="phPrev">${v.photo ? `<img src="${esc(v.photo)}" alt="Foto pendeta">` : (isNew ? '+' : esc(initials(v.name)))}</div>
          <input type="file" id="phFile" accept="image/*" hidden>
          ${canManage ? `<div class="photo-btns">
            <button type="button" class="ph-btn" id="phBtn">${v.photo ? 'Ganti Foto' : 'Unggah Foto'}</button>
            <button type="button" class="ph-btn danger" id="phDel" ${v.photo ? '' : 'hidden'}>Hapus</button>
          </div>` : ''}
        </div>
        <div><h2>${isNew ? 'Tambah Pendeta' : (canManage ? 'Ubah Pendeta' : 'Detail Pendeta')}</h2>
        <div class="mh-sub">Database dan riwayat pelayanan pendeta</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="form-grid">
          ${fInput('name', 'Nama Lengkap *', v.name)}
          ${fSelect('gender', 'Jenis Kelamin', v.gender, ['Laki-laki', 'Perempuan'])}
          ${fInput('birthday', 'Tanggal Lahir', v.birthday || '', 'date')}
          ${fInput('birth_city', 'Tempat Lahir', v.birth_city || '')}
          ${fSelect('blood', 'Golongan Darah', v.blood || '', ['- Pilih -', 'A', 'B', 'AB', 'O'])}
          ${fInput('ethnic', 'Suku / Etnis', v.ethnic || '')}
          ${fInput('ktp', 'Nomor KTP', v.ktp || '')}
          ${fInput('email', 'Email', v.email || '', 'email')}
          ${fInput('phone', 'Nomor Telepon', v.phone || '')}
          ${fInput('address', 'Alamat Tinggal', v.address || '', 'text', true)}
          ${fInput('university', 'Perguruan Tinggi', v.university || '')}
          ${fInput('edu', 'Pendidikan Terakhir', v.edu || '')}
          <div class="f-item"><label for="f_church">Gereja Melayani</label>
            <input id="f_church" name="church" value="${esc(v.church || '')}" list="pdChurchList" autocomplete="off">
            <datalist id="pdChurchList">${(S.data.churches || []).map(c => `<option value="${esc(c.name)}"></option>`).join('')}</datalist></div>
          ${fInput('elder_date', 'Tanggal sebagai Penatua', v.elder_date || '', 'date')}
          <div class="f-item"><label for="f_elder_church">Gereja sebagai Penatua</label>
            <input id="f_elder_church" name="elder_church" value="${esc(v.elder_church || '')}" list="pdChurchList" autocomplete="off"></div>
          ${fInput('pastor_date', 'Tanggal sebagai Pendeta', v.pastor_date || '', 'date')}
          <div class="f-item"><label for="f_pastor_church">Gereja sebagai Pendeta</label>
            <input id="f_pastor_church" name="pastor_church" value="${esc(v.pastor_church || '')}" list="pdChurchList" autocomplete="off"></div>
          ${fInput('emeritus_date', 'Tanggal Emeritus', v.emeritus_date || '', 'date')}
          ${fInput('termination_date', 'Tanggal Pemberhentian', v.termination_date || '', 'date')}
          ${fInput('death_date', 'Tanggal Meninggal', v.death_date || '', 'date')}
          ${fSelect('status', 'Status Pendeta *', v.status, PASTOR_STATUSES)}
          ${fInput('notes', 'Catatan', v.notes || '', 'text', true)}
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" id="cancelBtn">${canManage ? 'Batal' : 'Tutup'}</button>
        ${canManage ? `<button class="btn btn-gold" id="saveBtn">${isNew ? 'Simpan Pendeta' : 'Simpan Perubahan'}</button>` : ''}
      </div>
    </div>`);
  if (!isNew && !canManage) box.el.querySelectorAll('input, select, textarea').forEach(el => el.disabled = true);
  /* foto */
  let photoData = v.photo || null;
  const phPrev = box.el.querySelector('#phPrev'), phFile = box.el.querySelector('#phFile'),
    phBtn = box.el.querySelector('#phBtn'), phDel = box.el.querySelector('#phDel');
  const setPreview = () => {
    if (photoData) {
      phPrev.classList.add('has-photo'); phPrev.innerHTML = `<img src="${photoData}" alt="Foto pendeta">`;
      if (phBtn) phBtn.textContent = 'Ganti Foto'; if (phDel) phDel.hidden = false;
    }
    else {
      phPrev.classList.remove('has-photo'); phPrev.textContent = isNew ? '+' : initials(v.name);
      if (phBtn) phBtn.textContent = 'Unggah Foto'; if (phDel) phDel.hidden = true;
    }
  };
  if (canManage) {
    phBtn?.addEventListener('click', () => phFile.click());
    phPrev?.addEventListener('click', () => phFile.click());
    phDel?.addEventListener('click', () => { photoData = null; phFile.value = ''; setPreview(); });
    phFile?.addEventListener('change', () => {
      const file = phFile.files[0]; if (!file) return;
      if (!file.type.startsWith('image/')) { Swal.fire('Berkas harus berupa gambar (JPG/PNG).'); return; }
      const img = new Image();
      img.onload = () => {
        const MAX = 480, sc = Math.min(1, MAX / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        photoData = c.toDataURL('image/jpeg', 0.85);
        URL.revokeObjectURL(img.src); setPreview();
      };
      img.onerror = () => Swal.fire('Gambar tidak dapat dibaca.');
      img.src = URL.createObjectURL(file);
    });
  }
  const f = n => box.el.querySelector(`[name="${n}"]`);
  box.el.querySelector('#cancelBtn').addEventListener('click', box.close);
  box.el.querySelector('#saveBtn')?.addEventListener('click', async e => {
    const name = f('name').value.trim();
    if (!name) { Swal.fire('Nama wajib diisi.'); return; }
    const em = f('email').value.trim();
    if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { Swal.fire('Format email tidak valid.'); return; }
    const rec = { photo: photoData, name };
    ['gender', 'blood', 'university', 'edu', 'ktp', 'address', 'church', 'birthday', 'birth_city', 'ethnic',
      'email', 'phone', 'elder_date', 'elder_church', 'pastor_date', 'pastor_church',
      'emeritus_date', 'termination_date', 'death_date', 'status', 'notes']
      .forEach(n => rec[n] = f(n).value.trim() || null);
    rec.status = rec.status || 'Aktif';
    e.target.disabled = true;
    try {
      if (isNew) {
        const r = await apiPastorAdd(rec);
        rec.id = r.id || (Math.max(0, ...(S.data.pastors || []).map(x => x.id || 0)) + 1);
        (S.data.pastors ||= []).push(rec);
      } else { rec.id = item.id; await apiPastorSave(rec); Object.assign(item, rec); }
      toast(isNew ? 'Pendeta tersimpan' : 'Perubahan tersimpan');
      box.close(); drawPastorTable(); openPastorDetail(rec.id);
    } catch (err) { e.target.disabled = false; Swal.fire(err.message); }
  });
}

/* ---------- Form hubungan keluarga & penugasan ---------- */
function openPastorFamForm(p) {
  if (!hasPerm('manage_pastor')) {
    Swal.fire('Anda tidak memiliki izin untuk mengelola data keluarga pendeta.');
    return;
  }
  const box = modal(`
    <div class="modal sm" role="dialog" aria-modal="true" aria-label="Tambah hubungan keluarga">
      <div class="modal-head">
        ${avatar(p, 'avatar-l')}
        <div><h2>Tambah Hubungan Keluarga</h2>
        <div class="mh-sub">Keluarga dari <b>${esc(p.name)}</b></div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="form-grid">
          ${fInput('name', 'Nama *', '')}
          ${fSelect('relation', 'Hubungan *', 'Istri', ['Istri', 'Suami', 'Anak', 'Orang Tua', 'Lainnya'])}
          ${fInput('birthday', 'Tanggal Lahir', '', 'date')}
          ${fInput('occupation', 'Pekerjaan', '')}
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" id="cancelBtn">Batal</button>
        <button class="btn btn-gold" id="saveBtn">Simpan Hubungan</button>
      </div>
    </div>`);
  const f = n => box.el.querySelector(`[name="${n}"]`);
  box.el.querySelector('#cancelBtn').addEventListener('click', () => { box.close(); openPastorDetail(p.id); });
  box.el.querySelector('#saveBtn').addEventListener('click', async e => {
    const name = f('name').value.trim();
    if (!name) { Swal.fire('Nama wajib diisi.'); return; }
    const rec = {
      pastor_id: p.id, name, relation: f('relation').value,
      birthday: f('birthday').value || null, occupation: f('occupation').value.trim() || null
    };
    e.target.disabled = true;
    try {
      const r = await apiPFamAdd(rec);
      rec.id = r.id || (Math.max(0, ...(S.data.pastor_families || []).map(x => x.id || 0)) + 1);
      (S.data.pastor_families ||= []).push(rec);
      toast('Hubungan keluarga tersimpan');
      box.close(); openPastorDetail(p.id);
    } catch (err) { e.target.disabled = false; Swal.fire(err.message); }
  });
}

/* Jabatan pelayanan diambil dari master data (menu Pengaturan › Jabatan)
   agar pilihannya selalu mengikuti data yang dikelola pengguna. */
function asgTitles() {
  return (S.data.titles || []).slice()
    .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
}

function openPastorAsgForm(p) {
  if (!hasPerm('manage_pastor')) {
    Swal.fire('Anda tidak memiliki izin untuk mengelola penugasan pendeta.');
    return;
  }
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Tambah penugasan pelayanan">
      <div class="modal-head">
        ${avatar(p, 'avatar-l')}
        <div><h2>Tambah Penugasan Pelayanan</h2>
        <div class="mh-sub">Penugasan <b>${esc(p.name)}</b></div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="form-grid">
          <div class="f-item"><label for="f_asg_church">Gereja *</label>
            <input id="f_asg_church" name="church" list="pdChurchList2" placeholder="Cari gereja…" autocomplete="off">
            ${churchDatalist('pdChurchList2')}
          </div>
          <div class="f-item"><label for="f_asg_title">Jabatan <span class="req">*</span></label>
            <input id="f_asg_title" name="title" list="pdTitleList" placeholder="Cari jabatan…"
                   value="${esc((asgTitles()[0]||{}).name||'')}" autocomplete="off">
            <datalist id="pdTitleList">${asgTitles().map(t=>`<option value="${esc(t.name)}"></option>`).join('')}</datalist>
            <div class="f-hint">Diambil dari menu
              <a href="#" class="asg-title-link" style="color:#1257A6; font-weight:700">Jabatan</a>
              di Master Data — ${asgTitles().length} jabatan terdaftar.</div>
          </div>
          ${fInput('doc_number', 'No Dokumen', '')}
          ${fInput('doc_date', 'Tanggal Dokumen', '', 'date')}
          ${fInput('period_start', 'Periode Mulai', '', 'date')}
          ${fInput('period_end', 'Periode Berakhir', '', 'date')}
          ${fInput('notes', 'Catatan', '', 'text', true)}
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" id="cancelBtn">Batal</button>
        <button class="btn btn-gold" id="saveBtn">Simpan Penugasan</button>
      </div>
    </div>`);
  const f = n => box.el.querySelector(`[name="${n}"]`);
  box.el.querySelector('#cancelBtn').addEventListener('click', () => { box.close(); openPastorDetail(p.id); });
  box.el.querySelectorAll('.asg-title-link').forEach(a => a.addEventListener('click', ev => {
    ev.preventDefault(); box.close(); location.hash = '#/jabatan';
  }));
  box.el.querySelector('#saveBtn').addEventListener('click', async e => {
    const church = f('church').value.trim();
    if (!church) { Swal.fire('Gereja wajib diisi.'); return; }
    const jab = f('title').value.trim();
    if (!jab) { Swal.fire('Jabatan wajib diisi — pilih dari daftar saran.'); return; }
    const daftar = asgTitles();
    if (daftar.length && !daftar.some(t => String(t.name).toLowerCase() === jab.toLowerCase())) {
      Swal.fire({ icon: 'warning', title: 'Jabatan Belum Terdaftar',
        html: `<b>${esc(jab)}</b> tidak ada di master Jabatan.<br><br>`
            + `Daftarkan dahulu di menu <b>Pengaturan › Jabatan</b>, lalu pilih dari daftar saran.` });
      return;
    }
    const rec = {
      pastor_id: p.id, church,
      title: (asgTitles().find(t => String(t.name).toLowerCase() === jab.toLowerCase()) || {}).name || jab,
      notes: f('notes').value.trim() || null, doc_number: f('doc_number').value.trim() || null,
      doc_date: f('doc_date').value || null, period_start: f('period_start').value || null,
      period_end: f('period_end').value || null
    };
    e.target.disabled = true;
    try {
      const r = await apiPAsgAdd(rec);
      rec.id = r.id || (Math.max(0, ...(S.data.pastor_assignments || []).map(x => x.id || 0)) + 1);
      (S.data.pastor_assignments ||= []).push(rec);
      toast('Penugasan tersimpan');
      box.close(); openPastorDetail(p.id);
    } catch (err) { e.target.disabled = false; Swal.fire(err.message); }
  });
}

/* ---------- Export data pribadi satu pendeta ---------- */
function pastorKV(p) {
  return [
    ['ID', p.id], ['Foto', p.photo ? 'Ada' : '-'], ['Nama', p.name],
    ['Jenis Kelamin', p.gender], ['Golongan Darah', p.blood],
    ['Universitas/Lulusan', p.university], ['Pendidikan Terakhir', p.edu], ['KTP', p.ktp],
    ['Alamat', p.address], ['Gereja', p.church],
    ['Tanggal Lahir', p.birthday], ['Tempat Lahir', p.birth_city], ['Suku', p.ethnic],
    ['Email', p.email], ['Telepon', p.phone],
    ['Tanggal sebagai Penatua', p.elder_date], ['Gereja sebagai Penatua', p.elder_church],
    ['Tanggal sebagai Pendeta', p.pastor_date], ['Gereja sebagai Pendeta', p.pastor_church],
    ['Tanggal Emeritus', p.emeritus_date], ['Tanggal Pemberhentian', p.termination_date],
    ['Tanggal Meninggal', p.death_date], ['Status Pendeta', p.status], ['Catatan', p.notes]
  ];
}

function exportPastorExcel(p) {
  if (!libsReady('xlsx')) return;
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(
    pastorKV(p).map(([k, v]) => ({ 'Field': k, 'Nilai': v ?? '-' }))), 'Data Pribadi');
  const fams = pastorFams(p.id).map(x => ({
    'Nama': x.name, 'Hubungan': x.relation || '-',
    'Tanggal Lahir': x.birthday || '-', 'Pekerjaan': x.occupation || '-'
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(
    fams.length ? fams : [{ 'Info': 'Tidak ada data hubungan keluarga' }]), 'Hubungan Keluarga');
  const asgs = pastorAsgs(p.id).map(x => ({
    'Gereja': x.church || '-', 'Jabatan': x.title || '-',
    'Catatan': x.notes || '-', 'No Dokumen': x.doc_number || '-', 'Tanggal Dokumen': x.doc_date || '-',
    'Periode Mulai': x.period_start || '-', 'Periode Berakhir': x.period_end || '-'
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(
    asgs.length ? asgs : [{ 'Info': 'Tidak ada data penugasan' }]), 'Penugasan Pelayanan');
  XLSX.writeFile(wb, `pendeta-${p.id}-${slug(p.name)}.xlsx`);
  toast('Excel data pendeta berhasil diunduh');
}

function exportPastorPdf(p) {
  if (!libsReady('pdf')) return;
  const doc = new window.jspdf.jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  let y = pdfHeader(doc, 'Data Pendeta', `ID ${p.id} · ${TODAY.toLocaleDateString('id-ID')}`);
  if (p.photo) {
    try {
      const fmt = p.photo.startsWith('data:image/png') ? 'PNG' : 'JPEG';
      doc.setFillColor(...ROWALT); doc.roundedRect(28, y, 74, 74, 6, 6, 'F');
      doc.addImage(p.photo, fmt, 31, y + 3, 68, 68);
    } catch (e) { }
  }
  const nx = p.photo ? 116 : 28;
  doc.setTextColor(...NAVY); doc.setFont('helvetica', 'bold'); doc.setFontSize(16);
  doc.text(p.name || '', nx, y + 22);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(90, 104, 124);
  doc.text(`${p.church || '—'} · Status: ${p.status}`, nx, y + 40);
  y += (p.photo ? 90 : 60);

  const sect = (title) => {
    if (y > doc.internal.pageSize.getHeight() - 130) { doc.addPage(); y = 46; }
    doc.setFillColor(...GOLD); doc.rect(28, y, 3, 12, 'F');
    doc.setTextColor(...NAVY); doc.setFont('helvetica', 'bold'); doc.setFontSize(11);
    doc.text(title, 38, y + 10); y += 20;
  };
  const kv = (pairs) => {
    doc.autoTable(Object.assign({}, AT, {
      startY: y, theme: 'plain',
      styles: { fontSize: 8.5, cellPadding: 3.5, textColor: [20, 39, 63] },
      columnStyles: { 0: { fontStyle: 'bold', textColor: [90, 104, 124], cellWidth: 170 } },
      body: pairs.filter(x => x[1] != null && x[1] !== '')
    }));
    y = doc.lastAutoTable.finalY + 14;
  };

  sect('Informasi Pribadi');
  kv([['Jenis Kelamin', p.gender], ['Golongan Darah', p.blood], ['Universitas/Lulusan', p.university],
  ['Pendidikan Terakhir', p.edu], ['KTP', p.ktp], ['Alamat', p.address], ['Gereja', p.church],
  ['Tanggal Lahir', p.birthday ? fmtD(p.birthday) : null], ['Tempat Lahir', p.birth_city],
  ['Suku', p.ethnic], ['Email', p.email], ['Telepon', p.phone]]);
  sect('Informasi Pentahbisan');
  kv([['Tanggal sebagai Penatua', p.elder_date ? fmtD(p.elder_date) : null],
  ['Gereja sebagai Penatua', p.elder_church],
  ['Tanggal sebagai Pendeta', p.pastor_date ? fmtD(p.pastor_date) : null],
  ['Gereja sebagai Pendeta', p.pastor_church],
  ['Tanggal Emeritus', p.emeritus_date ? fmtD(p.emeritus_date) : null],
  ['Tanggal Pemberhentian', p.termination_date ? fmtD(p.termination_date) : null],
  ['Tanggal Meninggal', p.death_date ? fmtD(p.death_date) : null],
  ['Status Pendeta', p.status], ['Catatan', p.notes]]);

  const fams = pastorFams(p.id);
  sect('Hubungan Keluarga');
  if (fams.length) {
    doc.autoTable(Object.assign({}, AT, {
      startY: y,
      head: [['Nama', 'Hubungan', 'Tanggal Lahir', 'Pekerjaan']],
      body: fams.map(x => [x.name, x.relation || '—', x.birthday ? fmtD(x.birthday) : '—', x.occupation || '—'])
    }));
    y = doc.lastAutoTable.finalY + 14;
  } else {
    doc.setFontSize(8.5); doc.setTextColor(120, 132, 150); doc.setFont('helvetica', 'italic');
    doc.text('Belum ada hubungan keluarga yang tercatat.', 28, y); y += 22;
  }

  const asgs = pastorAsgs(p.id);
  sect('Penugasan Pelayanan');
  if (asgs.length) {
    doc.autoTable(Object.assign({}, AT, {
      startY: y,
      head: [['Gereja', 'Jabatan', 'Catatan', 'No Dokumen', 'Tgl Dokumen', 'Mulai', 'Berakhir']],
      body: asgs.map(x => [x.church || '—', x.title || '—', x.notes || '—', x.doc_number || '—',
      x.doc_date ? fmtD(x.doc_date) : '—', x.period_start ? fmtD(x.period_start) : '—',
      x.period_end ? fmtD(x.period_end) : '—']),
      columnStyles: { 2: { cellWidth: 150 } }
    }));
  } else {
    doc.setFontSize(8.5); doc.setTextColor(120, 132, 150); doc.setFont('helvetica', 'italic');
    doc.text('Belum ada penugasan pelayanan yang tercatat.', 28, y);
  }

  pdfFooter(doc);
  doc.save(`pendeta-${p.id}-${slug(p.name)}.pdf`);
  toast('PDF data pendeta berhasil diunduh');
}

/* ---------- Export Database Pendeta ---------- */
function pendetaFilterText() {
  const parts = [];
  if (S.pendeta.q.trim()) parts.push(`Kata kunci: "${S.pendeta.q.trim()}"`);
  if (S.pendeta.status) parts.push(`Status: ${S.pendeta.status}`);
  return parts.join('  ·  ');
}

function exportPastorsExcel() {
  if (!libsReady('xlsx')) return;
  const rows = pastorRows(), filt = pendetaFilterText();
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.map(p => ({
    'ID': p.id, 'Foto': p.photo ? 'Ada' : '-', 'Nama': p.name, 'Jenis Kelamin': p.gender || '-',
    'Golongan Darah': p.blood || '-', 'Lulusan Universitas': p.university || '-',
    'Pendidikan Terakhir': p.edu || '-', 'KTP': p.ktp || '-', 'Alamat': p.address || '-',
    'Gereja': p.church || '-', 'Tanggal Lahir': p.birthday || '-', 'Kota Lahir': p.birth_city || '-',
    'Suku': p.ethnic || '-', 'Email': p.email || '-', 'Telepon': p.phone || '-',
    'Tgl Menjadi Penatua': p.elder_date || '-', 'Gereja Sebagai Penatua': p.elder_church || '-',
    'Tgl Menjadi Pendeta': p.pastor_date || '-', 'Gereja Sebagai Pendeta': p.pastor_church || '-',
    'Tanggal Emeritus': p.emeritus_date || '-', 'Tanggal Pemberhentian': p.termination_date || '-',
    'Tanggal Meninggal': p.death_date || '-', 'Status Pendeta': p.status
  }))), 'Daftar Pendeta');
  const fams = [];
  rows.forEach(p => pastorFams(p.id).forEach(x => fams.push({
    'ID Pendeta': p.id, 'Nama Pendeta': p.name, 'Nama': x.name, 'Hubungan': x.relation || '-',
    'Tanggal Lahir': x.birthday || '-', 'Pekerjaan': x.occupation || '-'
  })));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(fams.length ? fams : [{ 'Info': 'Tidak ada data' }]), 'Hubungan Keluarga');
  const asgs = [];
  rows.forEach(p => pastorAsgs(p.id).forEach(x => asgs.push({
    'ID Pendeta': p.id, 'Nama Pendeta': p.name, 'Gereja': x.church || '-', 'Jabatan': x.title || '-',
    'Catatan': x.notes || '-', 'No Dokumen': x.doc_number || '-', 'Tanggal Dokumen': x.doc_date || '-',
    'Periode Mulai': x.period_start || '-', 'Periode Berakhir': x.period_end || '-'
  })));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(asgs.length ? asgs : [{ 'Info': 'Tidak ada data' }]), 'Penugasan Pelayanan');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    { 'Info': 'Tanggal Export', 'Nilai': TODAY.toLocaleDateString('id-ID') },
    { 'Info': 'Filter Aktif', 'Nilai': filt || 'Tidak ada (seluruh pendeta)' },
    { 'Info': 'Jumlah Pendeta', 'Nilai': `${rows.length} dari ${(S.data.pastors || []).length}` }
  ]), 'Info Export');
  XLSX.writeFile(wb, `ecclivion-database-pendeta-${today8()}.xlsx`);
  toast(`Excel berisi ${rows.length} pendeta berhasil diunduh`);
}

function exportPastorsPdf() {
  if (!libsReady('pdf')) return;
  const rows = pastorRows(), filt = pendetaFilterText();
  const doc = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  let y = pdfHeader(doc, 'Database Pendeta',
    `${rows.length} pendeta${filt ? ' (sesuai filter aktif)' : ''} · ${TODAY.toLocaleDateString('id-ID')}`);
  if (filt) {
    doc.setFont('helvetica', 'italic'); doc.setFontSize(8.5); doc.setTextColor(122, 82, 0);
    doc.text(`Filter aktif — ${filt}`, 28, y); y += 14;
  }
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['ID', 'Nama', 'JK', 'Gereja', 'Tgl Lahir', 'Kota Lahir', 'Telepon', 'Menjadi Penatua', 'Menjadi Pendeta', 'Emeritus', 'Status']],
    body: rows.map(p => [p.id, p.name, p.gender === 'Perempuan' ? 'P' : 'L', p.church || '—',
    p.birthday ? fmtD(p.birthday) : '—', p.birth_city || '—', p.phone || '—',
    p.elder_date ? fmtD(p.elder_date) : '—', p.pastor_date ? fmtD(p.pastor_date) : '—',
    p.emeritus_date ? fmtD(p.emeritus_date) : '—', p.status]),
    columnStyles: { 0: { cellWidth: 24, halign: 'center' }, 1: { cellWidth: 130, fontStyle: 'bold' }, 2: { cellWidth: 22 } }
  }));
  const fams = []; rows.forEach(p => pastorFams(p.id).forEach(x => fams.push([p.name, x.name, x.relation || '—',
  x.birthday ? fmtD(x.birthday) : '—', x.occupation || '—'])));
  if (fams.length) {
    let sy = doc.lastAutoTable.finalY + 26;
    if (sy > doc.internal.pageSize.getHeight() - 130) {
      doc.addPage('a4', 'landscape');
      sy = pdfHeader(doc, 'Database Pendeta — Hubungan Keluarga', '');
    }
    doc.setFillColor(...GOLD); doc.rect(28, sy - 10, 3, 12, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(...NAVY);
    doc.text('Hubungan Keluarga', 38, sy);
    doc.autoTable(Object.assign({}, AT, {
      startY: sy + 8,
      head: [['Pendeta', 'Nama', 'Hubungan', 'Tanggal Lahir', 'Pekerjaan']],
      body: fams
    }));
  }
  const asgs = []; rows.forEach(p => pastorAsgs(p.id).forEach(x => asgs.push([p.name, x.church || '—', x.title || '—',
  x.notes || '—', x.doc_number || '—', x.doc_date ? fmtD(x.doc_date) : '—',
  x.period_start ? fmtD(x.period_start) : '—', x.period_end ? fmtD(x.period_end) : '—'])));
  if (asgs.length) {
    let sy = doc.lastAutoTable.finalY + 26;
    if (sy > doc.internal.pageSize.getHeight() - 130) {
      doc.addPage('a4', 'landscape');
      sy = pdfHeader(doc, 'Database Pendeta — Penugasan Pelayanan', '');
    }
    doc.setFillColor(...GOLD); doc.rect(28, sy - 10, 3, 12, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(...NAVY);
    doc.text('Penugasan Pelayanan', 38, sy);
    doc.autoTable(Object.assign({}, AT, {
      startY: sy + 8,
      head: [['Pendeta', 'Gereja', 'Jabatan', 'Catatan', 'No Dokumen', 'Tgl Dokumen', 'Periode Mulai', 'Periode Berakhir']],
      body: asgs, columnStyles: { 3: { cellWidth: 200 } }
    }));
  }
  pdfFooter(doc);
  doc.save(`ecclivion-database-pendeta-${today8()}.pdf`);
  toast(`PDF berisi ${rows.length} pendeta berhasil diunduh`);
}
