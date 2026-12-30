/* Ecclivion — 06-kontak.js
   Customer / Vendor / Donor
   Bagian dari app.js yang dipecah per modul. Urutan pemuatan
   ditentukan di index.html dan tidak boleh diubah. */
"use strict";
/* ============================================================
   CUSTOMER / VENDOR / DONOR
   ============================================================ */
const CONTACT_KINDS = {
  customer: {label:'Customer',  one:'Customer', prefix:'CUST', sub:'Pelanggan / penyewa fasilitas gereja'},
  vendor:   {label:'Vendor',    one:'Vendor',   prefix:'VEND', sub:'Pemasok barang & jasa serta rekanan'},
  donor:    {label:'Donor',     one:'Donor',    prefix:'DONR', sub:'Donatur perorangan maupun lembaga'},
};
const apiContactAdd    = c => apiCall('/api/contacts','POST',c);
const apiContactSave   = c => apiCall(`/api/contacts/${c.type}/${encodeURIComponent(c.code)}`,'PUT',c);
const apiContactDelete = c => apiCall(`/api/contacts/${c.type}/${encodeURIComponent(c.code)}`,'DELETE');

const contactsOf = kind => (S.data.contacts||[]).filter(c=>c.type===kind);
function nextContactCode(kind){
  const pre = CONTACT_KINDS[kind].prefix;
  const n = contactsOf(kind).map(c=>+((c.code.match(/(\d+)$/)||[])[1]||0)).reduce((a,b)=>Math.max(a,b),0)+1;
  return `${pre}-${String(n).padStart(3,'0')}`;
}

function renderContacts(kind){
  const K = CONTACT_KINDS[kind];
  const canManage = hasPerm(`manage_${kind}`);
  S.kontak = S.kontak || {}; S.kontak[kind] = S.kontak[kind] || {q:''};
  const st = S.kontak[kind];
  $('#content').innerHTML = `
    <div class="toolbar">
      <div class="search-wrap">${IC.search}
        <input class="search-input" id="ctQ" type="search" placeholder="Cari kode, nama, kota, PIC, NPWP, atau email…" value="${esc(st.q)}" aria-label="Cari ${K.label}">
      </div>
      <button class="btn btn-ghost" id="ctPdf" style="margin-left:auto" title="Unduh daftar ${K.label} sebagai PDF">${IC.download} PDF</button>
      <button class="btn btn-ghost" id="ctXls" title="Unduh daftar ${K.label} sebagai Excel">${IC.download} Excel</button>
      <button class="btn btn-gold" id="ctAdd" ${canManage?'':'disabled'}>${IC.plus} Tambah ${K.one}</button>
    </div>
    <div class="card table-card">
      <div style="padding:18px 18px 0">
        <h3>Daftar ${K.label}</h3>
        <div class="card-sub">${K.sub} — klik baris untuk melihat & mengubah data lengkap</div>
      </div>
      <div class="table-wrap">
        <table class="data">
          <thead><tr>
            <th style="width:92px">Kode</th><th>Nama</th><th>Kota / Provinsi</th><th>Telepon</th>
            <th>Email</th><th>NPWP</th><th>PIC</th><th style="width:90px"></th>
          </tr></thead>
          <tbody id="ctBody"></tbody>
        </table>
      </div>
      <div class="table-foot"><span id="ctInfo"></span></div>
    </div>`;
  $('#ctQ').addEventListener('input', e=>{ st.q=e.target.value; drawContactTable(kind); });
  $('#ctAdd').addEventListener('click', (e)=>{ if(!canManage || e.currentTarget.disabled) return; openContactForm(kind, null); });
  $('#ctPdf').addEventListener('click', ()=>exportContactsPdf(kind));
  $('#ctXls').addEventListener('click', ()=>exportContactsExcel(kind));
  drawContactTable(kind);
}

function contactRows(kind){
  const q = (S.kontak[kind].q||'').trim().toLowerCase();
  return contactsOf(kind).filter(c=>{
    if(!q) return true;
    return [c.code,c.name,c.city,c.province,c.pic_name,c.npwp,c.email,c.phone,c.mobile_phone]
      .some(v=>(v||'').toLowerCase().includes(q));
  }).sort((a,b)=>a.code.localeCompare(b.code));
}

function drawContactTable(kind){
  const K = CONTACT_KINDS[kind], rows = contactRows(kind);
  const canManage = hasPerm(`manage_${kind}`);
  $('#ctBody').innerHTML = rows.length ? rows.map(c=>`
    <tr data-code="${esc(c.code)}" tabindex="0">
      <td class="coa-code">${esc(c.code)}</td>
      <td><div class="nm">${esc(c.name)}</div>${c.website?`<div class="no">${esc(c.website)}</div>`:''}</td>
      <td>${esc(c.city||'—')}${c.province?`<div class="no">${esc(c.province)}</div>`:''}</td>
      <td style="white-space:nowrap">${esc(c.phone||'—')}${c.mobile_phone?`<div class="no">${esc(c.mobile_phone)}</div>`:''}</td>
      <td>${esc(c.email||'—')}</td>
      <td class="muted" style="white-space:nowrap">${esc(c.npwp||'—')}</td>
      <td>${esc(c.pic_name||'—')}</td>
      <td class="row-act" style="text-align:right">
        <button class="icon-btn ct-edit" data-code="${esc(c.code)}" title="Ubah" aria-label="Ubah" ${canManage?'':'disabled'}>${IC.edit}</button>
        <button class="icon-btn danger ct-del" data-code="${esc(c.code)}" title="Hapus" aria-label="Hapus" ${canManage?'':'disabled'}>✕</button>
      </td>
    </tr>`).join('') : `<tr><td colspan="8" style="text-align:center;padding:34px;color:var(--muted)">Belum ada data ${K.label}. Klik "Tambah ${K.one}" untuk memulai.</td></tr>`;
  $('#ctInfo').textContent = `${fmtN(rows.length)} dari ${fmtN(contactsOf(kind).length)} ${K.label.toLowerCase()}`;
  const find = code => contactsOf(kind).find(c=>c.code===code);
  $$('.ct-edit').forEach(b=>b.addEventListener('click', e=>{ e.stopPropagation(); openContactForm(kind, find(b.dataset.code)); }));
  $$('.ct-del').forEach(b=>b.addEventListener('click', async e=>{
    e.stopPropagation();
    if (!canManage || b.disabled) return;
    const item = find(b.dataset.code);
    if(!item || !confirm(`Hapus ${K.one} "${item.name}" (${item.code})?`)) return;
    try{
      await apiContactDelete(item);
      S.data.contacts = S.data.contacts.filter(c=>!(c.type===kind && c.code===item.code));
      toast(`${K.one} dihapus`); drawContactTable(kind);
    }catch(err){ Swal.fire(err.message); }
  }));
  $$('#ctBody tr[data-code]').forEach(tr=>tr.addEventListener('click', ()=>openContactForm(kind, find(tr.dataset.code))));
}

function openContactForm(kind, item){
  const K = CONTACT_KINDS[kind], isNew = !item;
  const canManage = hasPerm(`manage_${kind}`);
  if (isNew && !canManage) {
    Swal.fire(`Anda tidak memiliki izin untuk menambah ${K.one}.`);
    return;
  }
  const v = item || {code:nextContactCode(kind), name:'', address:'', village:'', district:'',
    city:'', province:'', country:'Indonesia', postal_code:'', phone:'', email:'', website:'',
    npwp:'', pic_name:'', mobile_phone:'', remarks:''};
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="${isNew?'Tambah':'Ubah'} ${esc(K.one)}">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">${esc(K.prefix)}</div>
        <div><h2>${isNew?`Tambah ${K.one}`:(canManage?`Ubah ${K.one}`:`Detail ${K.one}`)}</h2>
        <div class="mh-sub">${esc(K.sub)}</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="form-grid">
          ${fInput('code','Kode *', v.code)}
          ${fInput('name','Nama *', v.name)}
          ${fInput('address','Alamat', v.address||'', 'text', true)}
          ${fInput('village','Kelurahan', v.village||'')}
          ${fInput('district','Kecamatan', v.district||'')}
          ${fInput('city','Kota', v.city||'')}
          ${fInput('province','Provinsi', v.province||'')}
          ${fInput('country','Negara', v.country||'Indonesia')}
          ${fInput('postal_code','Kode Pos', v.postal_code||'')}
          ${fInput('phone','Nomor Telepon', v.phone||'')}
          ${fInput('email','Email', v.email||'', 'email')}
          ${fInput('website','Website', v.website||'')}
          ${fInput('npwp','NPWP', v.npwp||'')}
          ${fInput('pic_name','Nama PIC', v.pic_name||'')}
          ${fInput('mobile_phone','Mobile Phone', v.mobile_phone||'')}
          ${fInput('remarks','Keterangan', v.remarks||'', 'text', true)}
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" id="cancelBtn">${canManage ? 'Batal' : 'Tutup'}</button>
        ${canManage ? `<button class="btn btn-gold" id="saveBtn">${isNew?'Simpan':'Simpan Perubahan'}</button>` : ''}
      </div>
    </div>`);
  if(!isNew) box.el.querySelector('[name="code"]').disabled = true;
  if(!canManage) box.el.querySelectorAll('input, select, textarea').forEach(el => el.disabled = true);
  const f = n => box.el.querySelector(`[name="${n}"]`);
  box.el.querySelector('#cancelBtn').addEventListener('click', box.close);
  box.el.querySelector('#saveBtn')?.addEventListener('click', async e=>{
    const code = f('code').value.trim(), name = f('name').value.trim();
    if(!code || !name){ Swal.fire('Kode dan Nama wajib diisi.'); return; }
    if(isNew && contactsOf(kind).some(c=>c.code===code)){ Swal.fire(`Kode ${code} sudah dipakai.`); return; }
    const em = f('email').value.trim();
    if(em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)){ Swal.fire('Format email tidak valid.'); return; }
    const rec = { type:kind, code, name };
    ['address','village','district','city','province','country','postal_code','phone',
     'email','website','npwp','pic_name','mobile_phone','remarks']
      .forEach(n=>rec[n]=f(n).value.trim()||null);
    e.target.disabled = true;
    try{
      if(isNew){ await apiContactAdd(rec); (S.data.contacts ||= []).push(rec); }
      else { await apiContactSave(rec); Object.assign(item, rec); }
      toast(isNew ? `${K.one} tersimpan` : 'Perubahan tersimpan');
      box.close(); drawContactTable(kind);
    }catch(err){ e.target.disabled=false; Swal.fire(err.message); }
  });
}

/* ---------- Export Customer / Vendor / Donor ---------- */
function contactExportRows(kind){
  return contactRows(kind).map(c=>({
    'Kode':c.code, 'Nama':c.name, 'Alamat':c.address||'-', 'Kelurahan':c.village||'-',
    'Kecamatan':c.district||'-', 'Kota':c.city||'-', 'Provinsi':c.province||'-',
    'Negara':c.country||'-', 'Kode Pos':c.postal_code||'-', 'Nomor Telepon':c.phone||'-',
    'Email':c.email||'-', 'Website':c.website||'-', 'NPWP':c.npwp||'-',
    'Nama PIC':c.pic_name||'-', 'Mobile Phone':c.mobile_phone||'-', 'Keterangan':c.remarks||'-'
  }));
}
function exportContactsExcel(kind){
  if(!libsReady('xlsx')) return;
  const K = CONTACT_KINDS[kind], rows = contactExportRows(kind);
  const q = (S.kontak[kind].q||'').trim();
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), `Daftar ${K.label}`);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Info':'Tanggal Export','Nilai':TODAY.toLocaleDateString('id-ID')},
    {'Info':'Filter Aktif','Nilai':q?`Kata kunci: "${q}"`:'Tidak ada (seluruh data)'},
    {'Info':`Jumlah ${K.label}`,'Nilai':`${rows.length} dari ${contactsOf(kind).length}`}
  ]), 'Info Export');
  XLSX.writeFile(wb, `ecclivion-${kind}-${today8()}.xlsx`);
  toast(`Excel ${K.label} (${rows.length} data) berhasil diunduh`);
}
function exportContactsPdf(kind){
  if(!libsReady('pdf')) return;
  const K = CONTACT_KINDS[kind], list = contactRows(kind);
  const q = (S.kontak[kind].q||'').trim();
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  let y = pdfHeader(doc, `Daftar ${K.label}`,
    `${list.length} ${K.label.toLowerCase()}${q?' (sesuai pencarian)':''} · ${TODAY.toLocaleDateString('id-ID')}`);
  if(q){
    doc.setFont('helvetica','italic'); doc.setFontSize(8.5); doc.setTextColor(122,82,0);
    doc.text(`Pencarian aktif — "${q}"`, 28, y); y += 14;
  }
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['Kode','Nama','Alamat','Kota / Provinsi','Telepon / HP','Email · Website','NPWP','PIC','Keterangan']],
    body: list.map(c=>[c.code, c.name,
      [c.address, [c.village,c.district].filter(Boolean).join(', '), c.postal_code].filter(Boolean).join('\n'),
      [c.city,c.province,c.country].filter(Boolean).join('\n'),
      [c.phone,c.mobile_phone].filter(Boolean).join('\n'),
      [c.email,c.website].filter(Boolean).join('\n'),
      c.npwp||'—', c.pic_name||'—', c.remarks||'—']),
    columnStyles:{0:{fontStyle:'bold', cellWidth:56}, 1:{cellWidth:110}, 2:{cellWidth:140}, 8:{cellWidth:120}}
  }));
  pdfFooter(doc);
  doc.save(`ecclivion-${kind}-${today8()}.pdf`);
  toast(`PDF ${K.label} (${list.length} data) berhasil diunduh`);
}
