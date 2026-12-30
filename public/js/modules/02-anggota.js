/* Ecclivion — 02-anggota.js
   Database Anggota
   Bagian dari app.js yang dipecah per modul. Urutan pemuatan
   ditentukan di index.html dan tidak boleh diubah. */
"use strict";
/* ============================================================
   DATABASE ANGGOTA
   ============================================================ */
function renderMembers(){
  const canManageMember = hasPerm('manage_member') || hasPerm('create_member');
  $('#content').innerHTML = `
    <div class="toolbar">
      <div class="search-wrap">${IC.search}
        <input class="search-input" id="mq" type="search" placeholder="Cari nama, nomor anggota, atau alamat…" value="${esc(S.tbl.q)}" aria-label="Cari anggota">
      </div>
      <select class="mini" id="mStatus" aria-label="Filter status">
        <option value="">Semua Status</option>
        ${fOptionTags(memberStatusOptions(), S.members.map(m=>m.status), S.tbl.status)}
      </select>
      <select class="mini" id="mGender" aria-label="Filter gender">
        <option value="">Semua Gender</option>
        <option ${S.tbl.gender==='Pria'?'selected':''}>Pria</option>
        <option ${S.tbl.gender==='Wanita'?'selected':''}>Wanita</option>
      </select>
      <select class="mini" id="mRegion" aria-label="Filter wilayah">
        <option value="">Semua Wilayah</option>
        ${fOptionTags(regionList().map(r=>r.name), S.members.map(m=>m.region), S.tbl.region)}
      </select>
      <select class="mini" id="mEthnic" aria-label="Filter suku">
        <option value="">Semua Suku</option>
        ${fOptionTags(ethnicOptions(), S.members.map(m=>m.ethnic), S.tbl.ethnic)}
      </select>
      <select class="mini" id="mBlood" aria-label="Filter golongan darah">
        <option value="">Semua Gol. Darah</option>
        ${fOptionTags(bloodOptions(), S.members.map(m=>m.blood), S.tbl.blood)}
      </select>
      <select class="mini" id="mOcc" aria-label="Filter pekerjaan">
        <option value="">Semua Pekerjaan</option>
        ${fOptionTags(occOptions(), S.members.map(m=>m.occ), S.tbl.occ)}
      </select>
      ${fResetBtn('mReset', memberFilterCount())}
      <button class="btn btn-ghost" id="impXls" style="margin-left:auto" title="Import data anggota dari berkas Excel / CSV" ${canManageMember?'':'disabled'}>${IC.upload} Import Excel</button>
      <button class="btn btn-ghost" id="expPdf" title="Unduh PDF daftar anggota beserta data keluarga & pelayanan">${IC.download} PDF</button>
      <button class="btn btn-ghost" id="expXls" title="Unduh Excel daftar anggota beserta data keluarga & pelayanan">${IC.download} Excel</button>
      <button class="btn btn-gold" id="addBtn" ${canManageMember?'':'disabled'}>${IC.plus} Tambah Anggota</button>
    </div>
    <div class="card table-card">
      <div class="table-wrap">
        <table class="data">
          <thead><tr>
            <th data-sort="name">Nama Anggota <span class="arrow" id="ar-name"></span></th>
            <th data-sort="gender">Gender <span class="arrow" id="ar-gender"></span></th>
            <th data-sort="age">Usia <span class="arrow" id="ar-age"></span></th>
            <th data-sort="edu">Pendidikan <span class="arrow" id="ar-edu"></span></th>
            <th data-sort="occ">Pekerjaan <span class="arrow" id="ar-occ"></span></th>
            <th data-sort="region">Wilayah <span class="arrow" id="ar-region"></span></th>
            <th data-sort="joined">Anggota Sejak <span class="arrow" id="ar-joined"></span></th>
            <th data-sort="status">Status <span class="arrow" id="ar-status"></span></th>
          </tr></thead>
          <tbody id="mBody"></tbody>
        </table>
      </div>
      <div class="table-foot" id="mFoot"></div>
    </div>`;
  $('#mReset')?.addEventListener('click', ()=>{
    Object.assign(S.tbl, { q:'', status:'', gender:'', region:'', ethnic:'', blood:'', occ:'', page:1, sort:'name', dir:1 });
    renderMembers();
  });
  $('#mq').addEventListener('input', e=>{ S.tbl.q=e.target.value; S.tbl.page=1; drawTable(); });
  $('#mStatus').addEventListener('change', e=>{ S.tbl.status=e.target.value; S.tbl.page=1; drawTable(); });
  if($('#mEthnic')) $('#mEthnic').addEventListener('change', e=>{ S.tbl.ethnic=e.target.value; S.tbl.page=1; drawTable(); });
  if($('#mBlood')) $('#mBlood').addEventListener('change', e=>{ S.tbl.blood=e.target.value; S.tbl.page=1; drawTable(); });
  if($('#mOcc')) $('#mOcc').addEventListener('change', e=>{ S.tbl.occ=e.target.value; S.tbl.page=1; drawTable(); });
  $('#mGender').addEventListener('change', e=>{ S.tbl.gender=e.target.value; S.tbl.page=1; drawTable(); });
  if($('#mRegion')) $('#mRegion').addEventListener('change', e=>{ S.tbl.region=e.target.value; S.tbl.page=1; drawTable(); });
  if($('#impXls')) $('#impXls').addEventListener('click', (e)=>{ if(!canManageMember || e.currentTarget.disabled) return; openImportMembers(); });
  $('#addBtn').addEventListener('click', (e)=>{ if(!canManageMember || e.currentTarget.disabled) return; openForm(null); });
  $('#expPdf').addEventListener('click', ()=>exportMembersPdf(tableRows()));
  $('#expXls').addEventListener('click', ()=>exportMembersExcel(tableRows()));
  $$('th[data-sort]').forEach(th=>th.addEventListener('click', ()=>{
    const k=th.dataset.sort;
    if(S.tbl.sort===k) S.tbl.dir*=-1; else { S.tbl.sort=k; S.tbl.dir=1; }
    drawTable();
  }));
  drawTable();
}

/* ---------- IMPORT ANGGOTA DARI EXCEL / CSV ---------- */
function mapExcelRowToMember(row, nextIdStr) {
  /* Nilai asli dipertahankan apa adanya. Mengubahnya lebih dulu dengan
     String() merusak sel tanggal Excel: objek Date berubah menjadi teks
     seperti "Tue Oct 26 1965 00:00:00 GMT+0000" yang tidak dapat dipulihkan
     lagi menjadi tanggal, sehingga setiap baris ditolak basis data. */
  const norm = {};
  for (const [k, v] of Object.entries(row)) {
    norm[k.trim().toLowerCase().replace(/[^a-z0-9]/g, '')] = v;
  }

  /* Ambil nilai mentah (bisa berupa Date, angka, atau teks) */
  const getRaw = (...keys) => {
    for (const key of keys) {
      const v = norm[key];
      if (v !== undefined && v !== null && String(v).trim() !== '') return v;
    }
    return null;
  };
  /* Ambil sebagai teks yang sudah dirapikan */
  const getVal = (...keys) => {
    const v = getRaw(...keys);
    return v === null ? '' : String(v).trim();
  };

  const name = getVal('namalengkap', 'nama', 'namaanggota', 'membername', 'name');
  if (!name) return null;

  let id = getVal('id', 'noanggota', 'nomoranggota', 'nomoranggota', 'membernumber', 'idanggota');
  if (!id) id = nextIdStr;

  let gender = getVal('gender', 'jeniskelamin', 'jk', 'sex');
  const g = gender.toLowerCase();
  if (g.startsWith('pria') || g.startsWith('laki') || g === 'l' || g === 'm') gender = 'Pria';
  else if (g.startsWith('wanita') || g.startsWith('perempuan') || g === 'p' || g === 'f') gender = 'Wanita';
  else gender = 'Pria';

  /* Ubah berbagai bentuk tanggal menjadi YYYY-MM-DD, termasuk objek Date
     dari Excel, nomor seri Excel, dan teks berformat Indonesia. */
  const fmtDate = (val) => {
    if (val === null || val === undefined || val === '') return null;
    if (val instanceof Date && !isNaN(val)) return isoDate(val);
    if (typeof val === 'number' && val > 0) {
      /* nomor seri Excel: hari sejak 30 Desember 1899 */
      const ms = Math.round((val - 25569) * 86400000);
      const d = new Date(ms);
      return isNaN(d) ? null : isoDate(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    }
    let str = String(val).trim();
    if (!str) return null;
    str = str.split(/[ T]/)[0];                       // buang bagian jam bila ada
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
    const p = str.split(/[\/.\-]/);
    if (p.length === 3) {
      if (p[0].length === 4) return `${p[0]}-${p[1].padStart(2,'0')}-${p[2].padStart(2,'0')}`;
      if (p[2].length === 4) return `${p[2]}-${p[1].padStart(2,'0')}-${p[0].padStart(2,'0')}`;
    }
    const d = new Date(str);
    return isNaN(d) ? null : isoDate(d);              // biarkan gagal menjadi null, bukan teks mentah
  };
  const tgl = (...keys) => fmtDate(getRaw(...keys));
  const teks = (...keys) => getVal(...keys) || null;

  return {
    id: id,
    member_number: getVal('nomoranggota', 'noanggota', 'nomoranggota', 'membernumber') || id,
    name: name,
    church: teks('namagereja', 'gereja', 'church'),
    gender: gender,
    birthday: tgl('tanggallahir', 'tgllahir', 'birthday', 'bday'),
    birth_city: teks('kotalahir', 'kotakelahiran', 'tempatlahir', 'birthcity'),
    ethnic: teks('suku', 'ethnic'),
    blood: teks('golongandarah', 'goldarah', 'blood'),
    edu: teks('pendidikan', 'pendidikanterakhir', 'edu'),
    occ: teks('pekerjaan', 'occ', 'occupation'),
    idcard: teks('noidentitas', 'nomoridentitas', 'ktp', 'noktp', 'nik', 'idcard'),
    mobile: teks('nomortelepon', 'notelepon', 'nohp', 'nomorhp', 'hp', 'telepon', 'telp', 'phone', 'mobile'),
    email: teks('email', 'surel'),
    address: teks('alamat', 'address'),
    region: teks('wilayah', 'region'),
    joined: tgl('sejakmenjadianggota', 'tanggalmenjadianggota', 'tanggalmasuk', 'tglmasuk', 'joined')
            || isoToday(),
    baptism: tgl('tanggalbaptis', 'tglbaptis', 'baptism'),
    sidi: tgl('tanggalsidi', 'tglsidi', 'sidi'),
    spouse: teks('namapasangan', 'pasangan', 'spouse'),
    spouse_bday: tgl('tanggallahirpasangan', 'tgllahirpasangan', 'tglpasangan', 'spousebday'),
    leaving: tgl('tanggalkeluar', 'tglkeluar', 'leaving'),
    dest_church: teks('gerejatujuan', 'destchurch'),
    death: tgl('tanggalmeninggal', 'tglmeninggal', 'death'),
    notes: teks('catatan', 'keterangan', 'notes'),
    status: getVal('statusanggota', 'status') || 'Aktif'
  };
}

function downloadImportTemplate(){
  if(typeof XLSX === 'undefined'){
    Swal.fire('Pustaka Excel belum termuat.'); return;
  }
  /* Susunan kolom mengikuti berkas ekspor data anggota, sehingga berkas
     hasil unduhan dapat langsung diisi dan diimpor kembali. */
  const headers = [
    'Nama Anggota', 'No Anggota', 'Nama Gereja', 'Jenis Kelamin', 'Tanggal Lahir',
    'Kota Lahir', 'Suku', 'Golongan Darah', 'Pendidikan', 'Pekerjaan',
    'No Identitas', 'Alamat', 'Wilayah', 'Sejak Menjadi Anggota', 'Email',
    'Nomor Telepon', 'Tanggal Baptis', 'Tanggal Sidi', 'Nama Pasangan',
    'Tanggal Lahir Pasangan', 'Tanggal Keluar', 'Gereja Tujuan', 'Tanggal Meninggal',
    'Catatan', 'Status Anggota'
  ];
  const sample1 = [
    'Budi Santoso', 'GKIKP-0090', 'GKI Kemang Pratama', 'Pria', '1985-05-15',
    'Jakarta', 'Jawa', 'O+', 'S-1', 'Karyawan Swasta',
    '3171011505850001', 'Jl. Merdeka No. 10', 'Wilayah 1', '2020-01-10', 'budi@example.com',
    '081234567890', '1985-08-20', '2002-04-12', 'Siti Aminah',
    '1988-03-22', '', '', '', '', 'Aktif'
  ];
  const sample2 = [
    'Maria Wijaya', 'GKIKP-0091', 'GKI Kemang Pratama', 'Wanita', '1990-11-20',
    'Bandung', 'Sunda', 'A+', 'S-1', 'Guru',
    '3273026011900002', 'Jl. Sudirman No. 25', 'Wilayah 2', '2021-03-15', 'maria@example.com',
    '081987654321', '1991-01-05', '2007-06-18', '',
    '', '', '', '', '', 'Aktif'
  ];
  const ws = XLSX.utils.aoa_to_sheet([headers, sample1, sample2]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template Import Anggota');
  XLSX.writeFile(wb, 'Template_Import_Anggota.xlsx');
}

function openImportMembers(){
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Import Data Anggota" style="max-width:760px">
      <div class="modal-head">
        <div>
          <h2>Import Data Anggota</h2>
          <div class="mh-sub">Unggah berkas Excel (.xlsx, .xls) atau .csv berisi data anggota</div>
        </div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px; background:#F8FAFC; padding:12px 16px; border-radius:8px; border:1px solid #E2E8F0;">
          <div>
            <strong style="color:#1E293B; font-size:14px;">Belum punya format file?</strong>
            <div style="color:#64748B; font-size:12px;">Unduh template Excel resmi untuk melihat susunan kolom data.</div>
          </div>
          <button class="btn btn-ghost" id="dlTemplateBtn" style="white-space:nowrap">${IC.download} Unduh Template Excel</button>
        </div>

        <div class="f-item" style="margin-bottom:16px;">
          <label for="impFile">Pilih Berkas Excel / CSV *</label>
          <input type="file" id="impFile" accept=".xlsx, .xls, .csv">
        </div>

        <div id="impPreview" style="margin-top:16px; display:none;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <h4 style="margin:0; font-size:14px; color:#1E293B">Pratinjau Data Impor</h4>
            <span id="impSummary" style="font-size:12px; color:#64748B"></span>
          </div>
          <div class="table-wrap" style="max-height:260px; overflow-y:auto; border:1px solid #E2E8F0; border-radius:6px;">
            <table class="data" style="font-size:12px;">
              <thead>
                <tr>
                  <th>No</th>
                  <th>ID / No. Anggota</th>
                  <th>Nama Lengkap</th>
                  <th>Gender</th>
                  <th>Wilayah</th>
                  <th>Status</th>
                  <th>Keterangan</th>
                </tr>
              </thead>
              <tbody id="impPrevBody"></tbody>
            </table>
          </div>
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" id="impCancel">Batal</button>
        <button class="btn btn-gold" id="impSaveBtn" disabled>${IC.upload} Impor Data</button>
      </div>
    </div>
  `);

  box.el.querySelector('#dlTemplateBtn').addEventListener('click', downloadImportTemplate);
  box.el.querySelector('#impCancel').addEventListener('click', box.close);

  const fileInput = box.el.querySelector('#impFile');
  const impPreview = box.el.querySelector('#impPreview');
  const prevBody = box.el.querySelector('#impPrevBody');
  const impSummary = box.el.querySelector('#impSummary');
  const impSaveBtn = box.el.querySelector('#impSaveBtn');

  let parsedMembers = [];

  fileInput.addEventListener('change', () => {
    const file = fileInput.files[0];
    if (!file) {
      impPreview.style.display = 'none';
      impSaveBtn.disabled = true;
      parsedMembers = [];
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

        let maxIdx = Math.max(0, ...S.members.map(x => +(x.id?.split('-')[1] || 0)));
        parsedMembers = [];

        rawRows.forEach((row, idx) => {
          maxIdx++;
          const autoId = 'GKIKP-' + String(maxIdx).padStart(4, '0');
          const m = mapExcelRowToMember(row, autoId);
          parsedMembers.push({ rowIdx: idx + 1, data: m, raw: row });
        });

        const validCount = parsedMembers.filter(p => p.data).length;
        const invalidCount = parsedMembers.length - validCount;

        impSummary.innerHTML = `Total <b>${parsedMembers.length}</b> baris (<b>${validCount}</b> valid, <span style="color:${invalidCount?'#DC2626':'#64748B'}"><b>${invalidCount}</b> lewati/tanpa nama</span>)`;

        prevBody.innerHTML = parsedMembers.map(p => {
          if (!p.data) {
            return `<tr style="background:#FEF2F2">
              <td>${p.rowIdx}</td>
              <td colspan="5" style="color:#DC2626">Baris ini dilewati (Nama Lengkap kosong)</td>
              <td><span class="badge" style="background:#FEE2E2;color:#991B1B">Dilewati</span></td>
            </tr>`;
          }
          const m = p.data;
          return `<tr>
            <td>${p.rowIdx}</td>
            <td><code>${esc(m.id)}</code></td>
            <td><b>${esc(m.name)}</b></td>
            <td>${esc(m.gender)}</td>
            <td>${esc(m.region || '—')}</td>
            <td><span class="badge ${m.status.toLowerCase()}">${esc(m.status)}</span></td>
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
    const validList = parsedMembers.filter(p => p.data).map(p => p.data);
    if (!validList.length) return;

    impSaveBtn.disabled = true;
    impSaveBtn.textContent = 'Menyimpan...';

    let successCount = 0;
    const gagal = [];

    for (let idx = 0; idx < validList.length; idx++) {
      const m = validList[idx];
      impSaveBtn.textContent = `Menyimpan ${idx + 1}/${validList.length}…`;
      try {
        await apiSave(m, true);
        enrich(m);
        S.members.unshift(m);
        successCount++;
      } catch (err) {
        gagal.push({ baris: idx + 1, id: m.id, nama: m.name, sebab: err.message || 'Gagal disimpan' });
      }
    }

    box.close();
    drawTable();

    if (!gagal.length) {
      toast(`Impor selesai: ${successCount} anggota tersimpan`);
      return;
    }
    /* Kegagalan dilaporkan lengkap dengan sebabnya, bukan sekadar dihitung —
       tanpa ini pengguna tidak punya petunjuk apa pun untuk memperbaikinya. */
    const kelompok = {};
    gagal.forEach(g => { kelompok[g.sebab] = (kelompok[g.sebab] || 0) + 1; });
    const ringkas = Object.entries(kelompok)
      .sort((a, b) => b[1] - a[1])
      .map(([sebab, n]) => `<b>${n} baris</b> — ${esc(sebab)}`).join('<br>');
    const contoh = gagal.slice(0, 8)
      .map(g => `baris ${g.baris} · ${esc(g.id || '-')} · ${esc(g.nama || '-')}`).join('<br>');
    Swal.fire({ icon: successCount ? 'warning' : 'error',
      title: successCount ? 'Sebagian Data Gagal Diimpor' : 'Impor Gagal',
      html: `<div style="text-align:left">`
          + `${successCount} baris tersimpan, <b>${gagal.length} baris gagal</b>.<br><br>`
          + `<b>Sebab:</b><br>${ringkas}<br><br>`
          + `<b>Contoh baris yang gagal:</b><br>`
          + `<span style="font-size:12px">${contoh}`
          + `${gagal.length > 8 ? `<br>…dan ${gagal.length - 8} baris lainnya` : ''}</span></div>` });
  });
}

/* Jumlah filter yang sedang aktif — dipakai label tombol Reset */
function memberFilterCount(){
  const t = S.tbl || {};
  return ['q','status','gender','region','ethnic','blood','occ']
    .filter(k => String(t[k] || '').trim()).length;
}

function tableRows(){
  const q = S.tbl.q.trim().toLowerCase();
  let rows = S.members.filter(m=>{
    if(!fEq(m.status, S.tbl.status)) return false;
    if(!fEq(m.ethnic, S.tbl.ethnic)) return false;
    if(!fEq(m.blood,  S.tbl.blood))  return false;
    if(!fEq(m.occ,    S.tbl.occ))    return false;
    if(!fEq(m.gender, S.tbl.gender)) return false;
    if(!fEq(m.region, S.tbl.region)) return false;
    if(q && !((m.name||'').toLowerCase().includes(q) || (m.member_number||'').includes(q)
        || (m.id||'').toLowerCase().includes(q) || (m.address||'').toLowerCase().includes(q))) return false;
    return true;
  });
  const k = S.tbl.sort || 'name', d = S.tbl.dir || 1;
  const cmpStr = (s1, s2) => (s1 || '').localeCompare(s2 || '', 'id');
  const cmpJoined = (jA, jB) => {
    if(!jA && jB) return 1;
    if(jA && !jB) return -1;
    return (jA || '').localeCompare(jB || '', 'id');
  };

  rows.sort((a,b)=>{
    if(k === 'name'){
      const c = cmpStr(a.name, b.name) * d;
      if(c !== 0) return c;
      return cmpJoined(a.joined, b.joined);
    }
    if(k === 'joined'){
      const c = cmpJoined(a.joined, b.joined) * d;
      if(c !== 0) return c;
      return cmpStr(a.name, b.name);
    }

    let x=a[k], y=b[k];
    if(x==null && y!=null) return 1;
    if(x!=null && y==null) return -1;
    let cmp = 0;
    if(x!=null && y!=null){
      cmp = (typeof x==='string') ? cmpStr(x, y) * d : (x-y)*d;
    }
    if(cmp !== 0) return cmp;

    const nc = cmpStr(a.name, b.name);
    if(nc !== 0) return nc;
    return cmpJoined(a.joined, b.joined);
  });
  return rows;
}

function drawTable(){
  const rows = tableRows();
  const {page, per} = S.tbl;
  const totalPages = Math.max(1, Math.ceil(rows.length/per));
  S.tbl.page = Math.min(page, totalPages);
  const slice = rows.slice((S.tbl.page-1)*per, S.tbl.page*per);

  $$('.arrow').forEach(a=>a.textContent='');
  const ar = $('#ar-'+S.tbl.sort); if(ar) ar.textContent = S.tbl.dir>0 ? '▲' : '▼';

  $('#mBody').innerHTML = slice.length ? slice.map(m=>`
    <tr data-id="${esc(m.id)}" tabindex="0">
      <td><div class="cell-name">
        ${avatar(m)}
        <div><div class="nm">${esc(m.name)}</div><div class="no">${esc(m.member_number||m.id)}</div></div>
      </div></td>
      <td>${esc(m.gender||'—')}</td>
      <td>${m.age!=null?m.age+' thn':'—'}</td>
      <td>${esc(m.edu||'—')}</td>
      <td class="${m.occ?'':'muted'}">${esc(m.occ||'Tidak ada data')}</td>
      <td class="${m.region?'':'muted'}">${esc(m.region||'—')}</td>
      <td>${fmtD(m.joined)}</td>
      <td><span class="badge ${m.status.toLowerCase()}">${esc(m.status)}</span></td>
    </tr>`).join('')
    : `<tr><td colspan="7" style="text-align:center; padding:34px; color:var(--muted)">Tidak ada anggota yang cocok. Ubah kata kunci atau filter untuk melihat data.</td></tr>`;

  $$('#mBody tr[data-id]').forEach(tr=>{
    tr.addEventListener('click', ()=>openDetail(tr.dataset.id));
    tr.addEventListener('keydown', e=>{ if(e.key==='Enter') openDetail(tr.dataset.id); });
  });

  const from = rows.length ? (S.tbl.page-1)*per+1 : 0;
  const to   = Math.min(rows.length, S.tbl.page*per);
  let pages = [];
  const p = S.tbl.page;
  const push = n => { if(!pages.includes(n) && n>=1 && n<=totalPages) pages.push(n); };
  [1,2,p-1,p,p+1,totalPages-1,totalPages].forEach(push);
  pages.sort((a,b)=>a-b);
  let btns='', prev=0;
  pages.forEach(n=>{ if(n-prev>1) btns+=`<button disabled>…</button>`; btns+=`<button class="${n===p?'cur':''}" data-p="${n}">${n}</button>`; prev=n; });
  $('#mFoot').innerHTML = `
    <span>Menampilkan <b>${from}–${to}</b> dari <b>${fmtN(rows.length)}</b> anggota</span>
    <div class="pager">
      <button data-p="${p-1}" ${p<=1?'disabled':''} aria-label="Halaman sebelumnya">‹</button>
      ${btns}
      <button data-p="${p+1}" ${p>=totalPages?'disabled':''} aria-label="Halaman berikutnya">›</button>
    </div>`;
  $$('#mFoot .pager button[data-p]').forEach(b=>b.addEventListener('click', ()=>{
    const n=+b.dataset.p; if(n>=1 && n<=totalPages){ S.tbl.page=n; drawTable(); }
  }));
}
