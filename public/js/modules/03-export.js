/* Ecclivion — 03-export.js
   Export PDF & Excel (kop, ExcelJS, tangkap isi modal)
   Bagian dari app.js yang dipecah per modul. Urutan pemuatan
   ditentukan di index.html dan tidak boleh diubah. */
"use strict";
/* ============================================================
   EXPORT PDF & EXCEL
   ============================================================ */
const today8 = () => `${TODAY.getFullYear()}${String(TODAY.getMonth()+1).padStart(2,'0')}${String(TODAY.getDate()).padStart(2,'0')}`;
const slug = s => (s||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'').slice(0,40);
const NAVY=[10,53,104], GOLD=[240,162,2], ROWALT=[242,245,250];

function libsReady(kind){
  if(kind==='xlsx' && typeof XLSX==='undefined'){ Swal.fire('Pustaka Excel (SheetJS) belum termuat. Periksa koneksi internet lalu muat ulang halaman.'); return false; }
  if(kind==='xlsx') installXlsxKop();   // pasang kop identitas pada semua export Excel
  if(kind==='pdf' && !(window.jspdf && window.jspdf.jsPDF)){ Swal.fire('Pustaka PDF (jsPDF) belum termuat. Periksa koneksi internet lalu muat ulang halaman.'); return false; }
  return true;
}

function memberRowExport(m){
  return {
    'ID':m.id, 'No. Anggota':m.member_number||'', 'Nama':m.name||'', 'Gender':m.gender||'',
    'Tgl Lahir':m.birthday||'', 'Usia':m.age??'', 'Kota Kelahiran':m.birth_city||'',
    'Suku':m.ethnic||'', 'Gol. Darah':m.blood||'', 'Pendidikan':m.edu||'', 'Pekerjaan':m.occ||'',
    'Alamat':m.address||'', 'No. HP':m.mobile||'', 'Email':m.email||'',
    'Anggota Sejak':m.joined||'', 'Tgl Baptis':m.baptism||'', 'Tgl Sidi':m.sidi||'',
    'Pasangan':m.spouse||'', 'Status':m.status||'',
    'Tgl Pindah':m.leaving||'', 'Gereja Tujuan':m.dest_church||'', 'Tgl Wafat':m.death||'',
    'Catatan':m.notes||''
  };
}
function familyRowsExport(list){
  const rows=[];
  list.forEach(m=>collectFamilyRows(m).forEach(r=>{
    if(r.rel==='Kepala Keluarga') return; // hindari duplikasi arah balik
    rows.push({'ID Anggota':m.id, 'Nama Anggota':m.name, 'Relasi':r.rel,
      'Nama Keluarga':r.name, 'ID Terkait':r.id||'', 'Tgl Lahir':r.birthday||'', 'Keterangan':r.extra||''});
  }));
  return rows;
}
function ministryRowsExport(list){
  const rows=[];
  list.forEach(m=>collectMinistryRows(m).forEach(x=>rows.push({
    'ID Anggota':m.id, 'Nama Anggota':m.name, 'Bidang / Departemen':depName(x.department_id),
    'Jabatan':titName(x.title_id), 'Awal Periode':x.period_start||'', 'Akhir Periode':x.period_end||'',
    'No. SK':x.doc_number||'', 'Tgl SK':x.doc_date||'', 'Keterangan':x.remarks||''})));
  return rows;
}

/* ---------- Excel: daftar keseluruhan ---------- */
function exportMembersExcel(rows){
  if(!libsReady('xlsx')) return;
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.map(memberRowExport)), 'Data Anggota');
  const fam = familyRowsExport(rows), min = ministryRowsExport(rows);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(fam.length?fam:[{'Info':'Tidak ada data keluarga'}]), 'Data Keluarga');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(min.length?min:[{'Info':'Tidak ada data pelayanan'}]), 'Data Pelayanan');
  XLSX.writeFile(wb, `ecclivion-data-anggota-${today8()}.xlsx`);
  toast(`Excel berisi ${fmtN(rows.length)} anggota berhasil diunduh`);
}

/* ---------- Excel: satu anggota ---------- */
function exportMemberExcel(m){
  if(!libsReady('xlsx')) return;
  const wb = XLSX.utils.book_new();
  const prof = Object.entries(memberRowExport(m)).map(([k,v])=>({'Field':k,'Nilai':v}));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(prof), 'Data Pribadi');
  const fam = familyRowsExport([m]).map(({['ID Anggota']:_a,['Nama Anggota']:_b,...r})=>r);
  const min = ministryRowsExport([m]).map(({['ID Anggota']:_a,['Nama Anggota']:_b,...r})=>r);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(fam.length?fam:[{'Info':'Tidak ada data keluarga'}]), 'Data Keluarga');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(min.length?min:[{'Info':'Tidak ada data pelayanan'}]), 'Data Pelayanan');
  XLSX.writeFile(wb, `${m.id}-${slug(m.name)}.xlsx`);
  toast('Excel data anggota berhasil diunduh');
}

/* ---------- PDF helpers ---------- */
/* Logo organisasi: utamakan yang diunggah di Setting Pengguna */
const orgLogo = () => (SET().logo || window.ECCLIVION_LOGO || '');
/* Nama organisasi dari Setting Pengguna */
const orgName = () => (SET().org_name || '').trim() || 'Ecclivion';
function pdfHeader(doc, title, subtitle){
  const W = doc.internal.pageSize.getWidth();
  doc.setFillColor(...NAVY); doc.rect(0, 0, W, 64, 'F');
  doc.setFillColor(...GOLD); doc.rect(0, 64, W, 3, 'F');
  let x = 28;
  const logo = orgLogo();
  if(logo){
    try{ doc.addImage(logo, logo.includes('image/jpeg')?'JPEG':'PNG', 28, 10, 44, 44); x = 84; }catch(e){ x = 28; }
  }
  doc.setTextColor(255,255,255); doc.setFont('helvetica','bold');
  /* Nama organisasi diambil dari Setting Pengguna; ukuran huruf menyesuaikan
     panjang nama agar tidak terpotong oleh kolom subjudul di kanan. */
  const nama = orgName();
  const ruang = W - x - 190;
  let fs = 15;
  doc.setFontSize(fs);
  while(fs > 9 && doc.getTextWidth(nama) > ruang){ fs -= 0.5; doc.setFontSize(fs); }
  doc.text(nama, x, 28);
  doc.setFont('helvetica','normal'); doc.setFontSize(10); doc.setTextColor(255,214,130);
  doc.text(String(title||''), x, 44);
  doc.setFontSize(8.5); doc.setTextColor(210,222,240);
  doc.text(String(subtitle||''), W-28, 44, {align:'right'});
  return 84;
}
/* ============================================================
   KOP IDENTITAS PADA SETIAP BERKAS EXCEL
   Seluruh export Excel di aplikasi memanggil XLSX.writeFile(). Alih-alih
   menyunting 58 pemanggilan satu per satu, pembungkus di bawah menyisipkan
   baris identitas organisasi (dari Setting Pengguna) ke setiap lembar kerja
   tepat sebelum berkas ditulis — sehingga tidak ada export yang terlewat.

   Catatan jujur: pustaka Excel yang dipaketkan (SheetJS Community Edition)
   tidak mendukung penyisipan gambar ke dalam berkas .xlsx, sehingga LOGO
   tidak dapat ditanam pada Excel. Yang disertakan adalah identitas lengkap
   organisasi (nama, alamat, kontak). Logo tetap tampil pada seluruh export PDF.
   ============================================================ */
/* ============================================================
   EXPORT EXCEL DENGAN LOGO — ExcelJS
   SheetJS Community Edition tidak dapat menanam gambar ke dalam .xlsx.
   Untuk kelima laporan keuangan pokok (empat di Sentral Laporan dan empat
   tab Laporan Keuangan pada modul Akuntansi) dipakai ExcelJS agar LOGO dari
   Setting Pengguna benar-benar tampil di bagian atas berkas.
   Menu lain tetap memakai SheetJS yang sudah teruji.
   ============================================================ */
function excelJsSiap(){
  if(typeof ExcelJS === 'undefined'){
    Swal.fire('Pustaka ExcelJS belum termuat. Periksa koneksi lalu muat ulang halaman.');
    return false;
  }
  return true;
}
/* Ukuran asli gambar dari data URL — agar logo tidak gepeng */
function logoDimensi(dataUrl){
  return new Promise(res=>{
    try{
      const im = new Image();
      im.onload = () => res({w:im.naturalWidth||120, h:im.naturalHeight||120});
      im.onerror = () => res(null);
      im.src = dataUrl;
    }catch(e){ res(null); }
  });
}
/* Bangun & unduh berkas Excel berlogo.
   opt = {filename, sheetName, title, subtitle, headers[], rows[][], colWidths[], info[[k,v]]} */
async function excelJsUnduh(opt){
  const s = SET();
  const wb = new ExcelJS.Workbook();
  wb.creator = orgName(); wb.created = new Date();
  const ws = wb.addWorksheet(String(opt.sheetName||'Laporan').replace(/[:\\/?*\[\]]/g,'-').slice(0,28));
  const nCol = Math.max(2, (opt.headers||[]).length);

  /* --- Kop: logo di kiri, identitas di kanan --- */
  const logo = orgLogo();
  let barisKop = 0;
  if(logo){
    try{
      const dim = await logoDimensi(logo);
      const ext = /image\/jpe?g/.test(logo) ? 'jpeg' : /image\/gif/.test(logo) ? 'gif' : 'png';
      const id = wb.addImage({base64: logo.split(',')[1] || logo, extension: ext});
      const tinggi = 64;
      const lebar = dim && dim.h ? Math.max(24, Math.round(tinggi * (dim.w/dim.h))) : 64;
      ws.addImage(id, {tl:{col:0, row:0}, ext:{width:lebar, height:tinggi}, editAs:'oneCell'});
      ws.getColumn(1).width = Math.max(12, Math.round(lebar/7) + 2);
      for(let r=1; r<=4; r++) ws.getRow(r).height = 17;
      barisKop = 4;
    }catch(e){ console.warn('Logo Excel dilewati:', e); }
  }
  const idc = logo ? 2 : 1;                    // kolom teks identitas
  const tulis = (row, col, val, style) => {
    const c = ws.getCell(row, col); c.value = val;
    if(style) Object.assign(c, style);
    return c;
  };
  tulis(1, idc, orgName(), {font:{bold:true, size:14, color:{argb:'FF0A3568'}}});
  if((s.address||'').trim()) tulis(2, idc, s.address.trim(), {font:{size:9, color:{argb:'FF5E7189'}}});
  const kontak = [s.phone, s.mobile, s.email].map(v=>(v||'').trim()).filter(Boolean).join(' · ');
  if(kontak) tulis(3, idc, kontak, {font:{size:9, color:{argb:'FF5E7189'}}});

  let r = Math.max(barisKop, 3) + 2;
  tulis(r, 1, String(opt.title||'').toUpperCase(), {font:{bold:true, size:12, color:{argb:'FF0A3568'}}});
  ws.mergeCells(r, 1, r, nCol); ws.getCell(r,1).alignment = {horizontal:'center'};
  r++;
  if(opt.subtitle){
    tulis(r, 1, opt.subtitle, {font:{size:10, color:{argb:'FF5E7189'}}});
    ws.mergeCells(r, 1, r, nCol); ws.getCell(r,1).alignment = {horizontal:'center'};
    r++;
  }
  r++;

  /* --- Header tabel --- */
  const adaHeader = (opt.headers||[]).length > 0;
  const hRow = ws.getRow(r);
  (opt.headers||[]).forEach((h,i)=>{
    const c = hRow.getCell(i+1);
    c.value = h;
    c.font = {bold:true, color:{argb:'FFFFFFFF'}, size:10};
    c.fill = {type:'pattern', pattern:'solid', fgColor:{argb:'FF0A3568'}};
    c.alignment = {horizontal: i===0 || i===1 ? 'left' : 'right', vertical:'middle'};
    c.border = {bottom:{style:'thin', color:{argb:'FFCBD5E1'}}};
  });
  if(adaHeader) hRow.height = 20;
  const headRow = adaHeader ? r : 0;
  if(adaHeader) r++;

  /* --- Isi --- */
  const heads = (opt.headers||[]).map(h=>String(h||''));
  (opt.rows||[]).forEach(baris=>{
    const row = ws.getRow(r);
    baris.forEach((v,i)=>{
      const c = row.getCell(i+1);
      xlSetCell(c, v, heads[i]);                    // Tanggal -> DATE, Nominal -> Number(2 desimal)
      if(!c.numFmt) c.alignment = {horizontal: i<=1 ? 'left' : 'right', vertical:'middle'};
      c.font = {size:9.5};
      if(typeof c.value === 'string' && /^[A-Z0-9 ()\/&.,-]{6,}$/.test(c.value) && c.value === c.value.toUpperCase() && /[A-Z]/.test(c.value))
        c.font = {size:9.5, bold:true};
    });
    r++;
  });
  if(headRow){
    ws.autoFilter = {from:{row:headRow, column:1}, to:{row:headRow, column:nCol}};
    ws.views = [{state:'frozen', ySplit:headRow}];
  }
  (opt.colWidths||[]).forEach((w,i)=>{
    if(i===0 && logo) ws.getColumn(1).width = Math.max(ws.getColumn(1).width||0, w);
    else ws.getColumn(i+1).width = w;
  });

  /* --- Lembar Info --- */
  if(opt.info && opt.info.length){
    const wi = wb.addWorksheet('Info');
    wi.columns = [{header:'Info', key:'k', width:26}, {header:'Nilai', key:'v', width:62}];
    wi.getRow(1).font = {bold:true, color:{argb:'FFFFFFFF'}};
    wi.getRow(1).fill = {type:'pattern', pattern:'solid', fgColor:{argb:'FF0A3568'}};
    opt.info.forEach(([k,v])=>wi.addRow({k, v}));
  }

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = opt.filename; document.body.appendChild(a); a.click();
  setTimeout(()=>{ URL.revokeObjectURL(url); a.remove(); }, 1500);
}

function xlsxKopRows(){
  const s = SET();
  const rows = [[orgName()]];
  const alamat = (s.address||'').trim();
  const kontak = [s.phone, s.mobile, s.email].map(v=>(v||'').trim()).filter(Boolean).join(' · ');
  if(alamat) rows.push([alamat]);
  if(kontak) rows.push([kontak]);
  rows.push([`Dicetak ${TODAY.toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric'})} · oleh ${CURRENT_USER}`]);
  rows.push([]);
  return rows;
}
/* Sisipkan baris kop di atas isi sebuah lembar kerja */
function xlsxPrependKop(ws, kop){
  if(!ws || !ws['!ref']) return ws;
  /* Sebagian laporan sudah memuat kop sendiri — jangan digandakan. */
  const a1 = ws['A1'];
  if(a1 && typeof a1.v === 'string' && a1.v.trim() === orgName()) return ws;
  const R = XLSX.utils.decode_range(ws['!ref']);
  const n = kop.length;
  const baru = {};
  Object.keys(ws).forEach(k=>{
    if(k[0]==='!') return;
    const a = XLSX.utils.decode_cell(k);
    baru[XLSX.utils.encode_cell({r:a.r+n, c:a.c})] = ws[k];
  });
  Object.keys(ws).forEach(k=>{ if(k[0]!=='!') delete ws[k]; });
  Object.assign(ws, baru);
  kop.forEach((baris,i)=>baris.forEach((v,c)=>{
    if(v==null || v==='') return;
    ws[XLSX.utils.encode_cell({r:i, c})] = {t:'s', v:String(v)};
  }));
  ws['!ref'] = XLSX.utils.encode_range({s:{r:0, c:0}, e:{r:R.e.r+n, c:Math.max(R.e.c, 0)}});
  ws['!merges'] = (ws['!merges']||[]).map(m=>({s:{r:m.s.r+n, c:m.s.c}, e:{r:m.e.r+n, c:m.e.c}}));
  return ws;
}
/* ============================================================
   JEMBATAN EXPORT EXCEL — SELURUH MENU MEMAKAI ExcelJS
   Seluruh export memanggil XLSX.writeFile(). Pemanggilan itu dialihkan
   ke ExcelJS agar berkas .xlsx dibuat oleh satu pustaka yang sama,
   lengkap dengan kop organisasi, header berwarna, dan — yang terpenting —
   penulisan tipe sel yang benar:
     · Tanggal  -> tipe DATE (numFmt dd/mm/yyyy)
     · Nominal  -> tipe NUMBER dengan 2 angka desimal (#,##0.00)
   ============================================================ */
const XL_BULAN = {jan:0,feb:1,mar:2,apr:3,mei:4,may:4,jun:5,jul:6,agu:7,aug:7,agt:7,sep:8,okt:9,oct:9,nov:10,des:11,dec:11};

/* Kenali teks tanggal yang dihasilkan aplikasi (ISO, dd/mm/yyyy, "12 Jan 2026",
   "12 Januari 2026") dan ubah menjadi objek Date. */
function xlParseDate(v){
  if(v instanceof Date && !isNaN(v)) return v;
  if(typeof v !== 'string') return null;
  const t = v.trim();
  if(!t || t === '—' || t === '-') return null;
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if(m) return new Date(+m[1], +m[2]-1, +m[3]);
  m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if(m) return new Date(+m[3], +m[2]-1, +m[1]);
  m = t.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
  if(m){
    const b = XL_BULAN[m[2].slice(0,3).toLowerCase()];
    if(b !== undefined) return new Date(+m[3], b, +m[1]);
  }
  m = t.match(/^[A-Za-z]+,\s*(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);   // "Senin, 12 Januari 2026"
  if(m){
    const b = XL_BULAN[m[2].slice(0,3).toLowerCase()];
    if(b !== undefined) return new Date(+m[3], b, +m[1]);
  }
  return null;
}

/* Kenali teks nominal rupiah / angka berformat Indonesia -> Number.
   Contoh: "Rp 1.500.000", "(Rp 250.000)", "1.234.567,89", "-1.000" */
function xlParseNum(v){
  if(typeof v === 'number') return isFinite(v) ? v : null;
  if(typeof v !== 'string') return null;
  let t = v.trim();
  if(!t || t === '—' || t === '-') return null;
  if(!/\d/.test(t)) return null;
  let neg = false;
  if(/^\(.*\)$/.test(t)){ neg = true; t = t.slice(1,-1).trim(); }
  t = t.replace(/^Rp\.?\s*/i, '').trim();
  if(/^-/.test(t)){ neg = true; t = t.slice(1).trim(); }
  if(!/^[\d.,]+$/.test(t)) return null;                 // sisakan hanya angka/pemisah
  if(!/^\d{1,3}(\.\d{3})*(,\d+)?$/.test(t) && !/^\d+(,\d+)?$/.test(t)) return null;
  const n = parseFloat(t.replace(/\./g,'').replace(',', '.'));
  if(!isFinite(n)) return null;
  return neg ? -n : n;
}
const XL_HEAD_DATE = /(tanggal|tgl|periode|jatuh tempo|due|date)/i;
/* Kolom identitas: tetap teks walau namanya memuat kata debit/kredit/jumlah */
const XL_HEAD_TEXT = /(kode|nomor|no\.|no\b|voucher|rekening|npwp|telp|telepon|hp|id\b|nik|akun)/i;
const XL_HEAD_NUM  = /(nominal|jumlah|nilai|total|debit|debet|kredit|credit|saldo|anggaran|realisasi|harga|biaya|beban|pendapatan|penyusutan|akumulasi|\brp\b|amount|qty|unit)/i;

/* ------------------------------------------------------------
   NILAI TANGGAL UNTUK SEL EXCEL
   ExcelJS mengubah objek Date menjadi angka seri Excel memakai
   getTime() yang berbasis UTC. Objek Date waktu lokal di zona
   WIB/WITA/WIT karena itu tersimpan mundur satu hari — tanggal
   2 Januari terbaca 1 Januari di berkas hasil export. Komponen
   tanggal disusun ulang sebagai UTC agar angka seri Excel tepat
   sama dengan tanggal yang diinput pengguna.
   ------------------------------------------------------------ */
function xlDateValue(d){
  if(!(d instanceof Date) || isNaN(d)) return null;
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(),
                           d.getHours(), d.getMinutes(), d.getSeconds()));
}

/* Tulis satu sel dengan tipe yang tepat */
function xlSetCell(cell, v, headText){
  const head = String(headText||'');
  if(XL_HEAD_TEXT.test(head) && !XL_HEAD_DATE.test(head)){   // kode akun/nomor -> biarkan apa adanya
    if(v==null || v==='') return;
    cell.value = (typeof v === 'number') ? v : String(v);     // angka asli tetap angka
    return;
  }
  if(v == null || v === ''){ cell.value = null; return; }
  if(v instanceof Date){
    cell.value = xlDateValue(v); cell.numFmt = 'dd/mm/yyyy'; cell.alignment = {horizontal:'center'};
    return;
  }
  if(typeof v === 'boolean' || typeof v === 'number'){
    cell.value = v;
    if(typeof v === 'number' && XL_HEAD_NUM.test(head)) cell.numFmt = '#,##0.00';
    return;
  }
  const s = String(v);
  const d = xlParseDate(s);
  if(d && (XL_HEAD_DATE.test(head) || /^\d{4}-\d{2}-\d{2}$/.test(s.trim()))){
    cell.value = xlDateValue(d); cell.numFmt = 'dd/mm/yyyy'; cell.alignment = {horizontal:'center'};
    return;
  }
  const n = xlParseNum(s);
  const bolehAngka = /^Rp/i.test(s.trim()) || /^\(Rp/i.test(s.trim()) || XL_HEAD_NUM.test(head);
  if(n !== null && bolehAngka && !/^0\d/.test(s.trim())){
    cell.value = n; cell.numFmt = '#,##0.00'; cell.alignment = {horizontal:'right'};
    return;
  }
  cell.value = s;
}

/* Ubah satu worksheet SheetJS menjadi lembar ExcelJS.
   Tata letak dipertahankan persis seperti sebelumnya — hanya ditambahkan
   logo di kiri kop, serta tipe sel Tanggal (DATE) dan Nominal (NUMBER 2 desimal). */
function xlSheetFromAoa(wb, name, aoa, kop, cols, merges, logoId, logoDim){
  const ws = wb.addWorksheet(String(name||'Sheet1').replace(/[:\\\/?*\[\]]/g,'-').slice(0,28));
  const nonEmpty = r => (r||[]).filter(v=>v!=null && String(v).trim()!=='').length;
  const sudahAdaKop = aoa.length && String((aoa[0]||[])[0]||'').trim() === orgName();

  /* --- Kop: logo di kolom A, identitas di kolom B (di sebelah kanan logo) --- */
  let r = 1, kopBaris = 0;
  const adaLogo = (logoId !== null && logoId !== undefined);
  const kolTeks = adaLogo ? 2 : 1;
  if(!sudahAdaKop && kop && kop.length){
    kop.forEach((baris,i)=>{
      if(baris.length){
        const c = ws.getCell(r, kolTeks);
        c.value = String(baris[0]);
        c.font = i===0 ? {bold:true} : {};
      }
      r++;
    });
    kopBaris = kop.length;
  }else if(sudahAdaKop && adaLogo){
    /* Lembar sudah punya kopnya sendiri: geser isinya ke kanan agar logo muat */
  }

  /* --- Isi tabel: disalin apa adanya --- */
  const geser = (sudahAdaKop && adaLogo) ? 1 : 0;      // pergeseran kolom bila logo dipasang
  let headRow = 0, heads = [];
  const headIdx = aoa.findIndex(x=>nonEmpty(x) >= 2);   // baris header = baris pertama dengan >=2 sel terisi
  aoa.forEach((baris, i)=>{
    const row = ws.getRow(r);
    if(i === headIdx){ heads = (baris||[]).map(x=>String(x==null?'':x)); headRow = r; }
    (baris||[]).forEach((v, j)=>{
      if(v==null || v==='') return;
      const cell = row.getCell(j+1+geser);
      if(i === headIdx || i < headIdx){ cell.value = (typeof v==='number') ? v : String(v); }
      else xlSetCell(cell, v, heads[j]);
      if(i === headIdx) cell.font = {bold:true};
    });
    r++;
  });

  /* --- Logo di pojok kiri atas, sejajar nama organisasi --- */
  if(adaLogo){
    const tinggi = 52;
    const lebar = (logoDim && logoDim.h) ? Math.max(24, Math.round(tinggi*(logoDim.w/logoDim.h))) : 52;
    ws.addImage(logoId, {tl:{col:0, row:0}, ext:{width:lebar, height:tinggi}, editAs:'oneCell'});
    ws.getColumn(1).width = Math.max(10, Math.round(lebar/7)+2);
    for(let i=1; i<=Math.max(3, kopBaris); i++) ws.getRow(i).height = 15;
  }

  /* --- Lebar kolom mengikuti pengaturan asli (!cols) --- */
  (cols||[]).forEach((c,i)=>{
    const idx = i+1+(adaLogo?1:0);
    const w = c && (c.wch || c.width);
    if(w) ws.getColumn(idx).width = w;
  });
  if(!cols || !cols.length){
    const maxCol = ws.columnCount;
    for(let c=1+(adaLogo?1:0); c<=maxCol; c++){
      let w = 10;
      ws.getColumn(c).eachCell({includeEmpty:false}, cell=>{
        const t = (cell.value instanceof Date) ? 11 : String(cell.text==null?'':cell.text).length;
        if(t+2 > w) w = Math.min(46, t+2);
      });
      ws.getColumn(c).width = w;
    }
  }
  /* --- Gabungan sel mengikuti berkas asal --- */
  (merges||[]).forEach(m=>{
    try{ ws.mergeCells(m.s.r+1+kopBaris, m.s.c+1+geser, m.e.r+1+kopBaris, m.e.c+1+geser); }catch(e){}
  });
  return ws;
}

/* Alihkan XLSX.writeFile -> ExcelJS (dipasang sekali saat aplikasi dimuat) */
function installXlsxKop(){
  if(!window.XLSX || XLSX.__kopTerpasang) return;
  const asli = XLSX.writeFile.bind(XLSX);
  XLSX.writeFile = function(wb, filename, opts){
    if(!window.ExcelJS){                       // cadangan bila ExcelJS belum termuat
      try{
        const kop = xlsxKopRows();
        (wb.SheetNames||[]).forEach(nm=>{
          const ws = wb.Sheets[nm];
          if(ws && !ws.__kop){ xlsxPrependKop(ws, kop); ws.__kop = true; }
        });
      }catch(e){ console.warn('Kop Excel dilewati:', e); }
      return asli(wb, filename, opts);
    }
    (async ()=>{
      try{
        const kop = xlsxKopRows();
        const out = new ExcelJS.Workbook();
        out.creator = orgName(); out.created = new Date();
        /* Logo dipasang sekali untuk seluruh lembar */
        let logoId = null, logoDim = null;
        const logo = orgLogo();
        if(logo){
          try{
            logoDim = await logoDimensi(logo);
            const ext = /image\/jpe?g/.test(logo) ? 'jpeg' : /image\/gif/.test(logo) ? 'gif' : 'png';
            logoId = out.addImage({base64: logo.split(',')[1] || logo, extension: ext});
          }catch(e){ console.warn('Logo Excel dilewati:', e); }
        }
        (wb.SheetNames||[]).forEach(nm=>{
          const ws = wb.Sheets[nm];
          const aoa = XLSX.utils.sheet_to_json(ws, {header:1, raw:true, defval:''});
          xlSheetFromAoa(out, nm, aoa, kop, ws['!cols'], ws['!merges'], logoId, logoDim);
        });
        const buf = await out.xlsx.writeBuffer();
        const blob = new Blob([buf], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = filename; document.body.appendChild(a); a.click();
        setTimeout(()=>{ URL.revokeObjectURL(url); a.remove(); }, 1500);
      }catch(e){
        console.warn('ExcelJS gagal, memakai penulis cadangan:', e);
        try{ asli(wb, filename, opts); }catch(_){ Swal.fire('Gagal membuat berkas Excel.'); }
      }
    })();
  };
  XLSX.__kopTerpasang = true;
}

/* ============================================================
   KOP LAPORAN KEUANGAN PADA PDF — disamakan dengan berkas Excel
   Tata letak: logo di kiri atas, lalu nama organisasi (navy tebal),
   alamat, dan kontak; di bawahnya judul laporan dan periode di tengah.
   Dipakai oleh lima laporan keuangan pokok agar PDF dan Excel seragam.
   ============================================================ */
function pdfKopLaporan(doc, title, subtitle){
  const W = doc.internal.pageSize.getWidth();
  const s = SET();
  const M = 34;                       // margin kiri/kanan
  let xTeks = M, yLogo = 30;
  const logo = orgLogo();
  let bawahLogo = yLogo;
  if(logo){
    try{
      const pr = doc.getImageProperties(logo);
      const tinggi = 52;
      const lebar = pr && pr.height ? Math.max(20, tinggi * (pr.width / pr.height)) : 52;
      doc.addImage(logo, (pr && pr.fileType) || 'PNG', M, yLogo, lebar, tinggi);
      xTeks = M + lebar + 14;
      bawahLogo = yLogo + tinggi;
    }catch(e){ xTeks = M; }
  }
  /* Identitas organisasi */
  let y = yLogo + 14;
  doc.setTextColor(10, 53, 104); doc.setFont('helvetica','bold');
  const nama = orgName();
  let fs = 15; doc.setFontSize(fs);
  const ruang = W - xTeks - M;
  while(fs > 9 && doc.getTextWidth(nama) > ruang){ fs -= 0.5; doc.setFontSize(fs); }
  doc.text(nama, xTeks, y);
  doc.setFont('helvetica','normal'); doc.setFontSize(8.5); doc.setTextColor(94, 113, 137);
  const alamat = (s.address||'').trim();
  if(alamat){
    y += 14;
    doc.splitTextToSize(alamat, ruang).slice(0,2).forEach((baris,i)=>doc.text(baris, xTeks, y + i*11));
    y += (Math.min(2, doc.splitTextToSize(alamat, ruang).length) - 1) * 11;
  }
  const kontak = [s.phone, s.mobile, s.email].map(v=>(v||'').trim()).filter(Boolean).join(' · ');
  if(kontak){ y += 13; doc.text(kontak, xTeks, y); }

  /* Garis pemisah */
  y = Math.max(y, bawahLogo) + 16;
  doc.setDrawColor(203, 213, 225); doc.setLineWidth(0.8);
  doc.line(M, y, W - M, y);

  /* Judul laporan & periode — rata tengah */
  y += 22;
  doc.setFont('helvetica','bold'); doc.setFontSize(12); doc.setTextColor(10, 53, 104);
  doc.text(String(title||'').toUpperCase(), W/2, y, {align:'center'});
  if(subtitle){
    y += 15;
    doc.setFont('helvetica','normal'); doc.setFontSize(9.5); doc.setTextColor(94, 113, 137);
    doc.text(String(subtitle), W/2, y, {align:'center'});
  }
  return y + 16;
}

function pdfFooter(doc){
  const n = doc.getNumberOfPages(), W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  for(let i=1;i<=n;i++){
    doc.setPage(i); doc.setFontSize(8); doc.setTextColor(120,132,150);
    doc.text(`Dicetak ${TODAY.toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric'})} · Ecclivion v1.0`, 28, H-16);
    doc.text(`Hal. ${i} / ${n}`, W-28, H-16, {align:'right'});
  }
}
const AT = { headStyles:{fillColor:NAVY, textColor:255, fontSize:8, fontStyle:'bold'},
  alternateRowStyles:{fillColor:ROWALT}, styles:{fontSize:7.5, cellPadding:4, textColor:[20,39,63]},
  margin:{left:28, right:28} };

/* ---------- PDF: daftar keseluruhan ---------- */
function exportMembersPdf(rows){
  if(!libsReady('pdf')) return;
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  const filtered = rows.length !== S.members.length;
  let y = pdfHeader(doc, 'Daftar Anggota Jemaat',
    `${fmtN(rows.length)} anggota${filtered?' (sesuai filter aktif)':''} · ${TODAY.toLocaleDateString('id-ID')}`);
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['ID','No. Anggota','Nama','Gender','Usia','Suku','Pendidikan','Pekerjaan','No. HP','Anggota Sejak','Status']],
    body: rows.map(m=>[m.id, m.member_number||'—', m.name, m.gender||'—', m.age??'—', m.ethnic||'—',
      m.edu||'—', m.occ||'—', m.mobile||'—', fmtD(m.joined), m.status])
  }));
  const fam = familyRowsExport(rows);
  if(fam.length){
    doc.addPage('a4','landscape');
    y = pdfHeader(doc, 'Data Keluarga', `${fmtN(fam.length)} relasi keluarga`);
    doc.autoTable(Object.assign({}, AT, { startY:y,
      head: [['ID Anggota','Nama Anggota','Relasi','Nama Keluarga','ID Terkait','Tgl Lahir','Keterangan']],
      body: fam.map(r=>[r['ID Anggota'],r['Nama Anggota'],r['Relasi'],r['Nama Keluarga'],r['ID Terkait']||'—',fmtD(r['Tgl Lahir']),r['Keterangan']||'—'])
    }));
  }
  const min = ministryRowsExport(rows);
  if(min.length){
    doc.addPage('a4','landscape');
    y = pdfHeader(doc, 'Data Pelayanan', `${fmtN(min.length)} penempatan pelayanan`);
    doc.autoTable(Object.assign({}, AT, { startY:y,
      head: [['ID Anggota','Nama Anggota','Bidang / Departemen','Jabatan','Periode','No. SK','Keterangan']],
      body: min.map(r=>[r['ID Anggota'],r['Nama Anggota'],r['Bidang / Departemen'],r['Jabatan'],
        `${fmtD(r['Awal Periode'])} — ${fmtD(r['Akhir Periode'])}`, r['No. SK']||'—', r['Keterangan']||'—'])
    }));
  }
  pdfFooter(doc);
  doc.save(`ecclivion-data-anggota-${today8()}.pdf`);
  toast(`PDF berisi ${fmtN(rows.length)} anggota berhasil diunduh`);
}

/* ---------- PDF: profil satu anggota ---------- */
function exportMemberPdf(m){
  if(!libsReady('pdf')) return;
  const doc = new window.jspdf.jsPDF({orientation:'portrait', unit:'pt', format:'a4'});
  let y = pdfHeader(doc, 'Profil Anggota Jemaat', `${m.id} · ${TODAY.toLocaleDateString('id-ID')}`);
  // foto + nama
  if(m.photo){
    try{
      const fmt = m.photo.startsWith('data:image/png') ? 'PNG' : 'JPEG';
      doc.setFillColor(...ROWALT); doc.roundedRect(28, y, 74, 74, 6, 6, 'F');
      doc.addImage(m.photo, fmt, 31, y+3, 68, 68);
    }catch(e){}
  }
  const nx = m.photo ? 116 : 28;
  doc.setTextColor(...NAVY); doc.setFont('helvetica','bold'); doc.setFontSize(16);
  doc.text(m.name||'', nx, y+22);
  doc.setFont('helvetica','normal'); doc.setFontSize(10); doc.setTextColor(90,104,124);
  doc.text(`No. Anggota ${m.member_number||'—'} · Status: ${m.status}`, nx, y+40);
  doc.text(`${m.church||orgName()}`, nx, y+56);
  y += (m.photo?90:70);

  const sect = (title)=>{
    if(y > doc.internal.pageSize.getHeight() - 130){ doc.addPage(); y = 46; }
    doc.setFillColor(...GOLD); doc.rect(28, y, 3, 12, 'F');
    doc.setTextColor(...NAVY); doc.setFont('helvetica','bold'); doc.setFontSize(11);
    doc.text(title, 38, y+10); y += 20; };
  const kv = (pairs)=>{
    doc.autoTable(Object.assign({}, AT, { startY:y, theme:'plain',
      styles:{fontSize:8.5, cellPadding:3.5, textColor:[20,39,63]},
      columnStyles:{0:{fontStyle:'bold', textColor:[90,104,124], cellWidth:150}},
      body: pairs.filter(p=>p[1]!=null && p[1]!=='') }));
    y = doc.lastAutoTable.finalY + 14;
  };

  sect('Data Pribadi');
  kv([['Gender',m.gender],['Tanggal Lahir', m.birthday?`${fmtD(m.birthday)} (${m.age} thn)`:null],
      ['Kota Kelahiran',m.birth_city],['Suku',m.ethnic],['Golongan Darah',m.blood],
      ['Pendidikan Terakhir',m.edu],['Pekerjaan',m.occ],['No. HP',m.mobile],['Email',m.email],['Alamat',m.address]]);
  sect('Keanggotaan & Gerejawi');
  kv([['Menjadi Anggota',fmtD(m.joined)],['Tanggal Baptis',fmtD(m.baptism)],['Tanggal Sidi',fmtD(m.sidi)],
      ['Pasangan',m.spouse],['Tanggal Pindah',m.leaving?fmtD(m.leaving):null],
      ['Gereja Tujuan',m.dest_church],['Tanggal Wafat',m.death?fmtD(m.death):null],['Catatan',m.notes]]);

  const fam = collectFamilyRows(m);
  sect('Data Keluarga');
  if(fam.length){
    doc.autoTable(Object.assign({}, AT, { startY:y,
      head:[['Relasi','Nama','ID Terkait','Tgl Lahir','Keterangan']],
      body: fam.map(r=>[r.rel, r.name, r.id||'—', fmtD(r.birthday), r.extra||'—']) }));
    y = doc.lastAutoTable.finalY + 14;
  } else { doc.setFontSize(8.5); doc.setTextColor(120,132,150); doc.setFont('helvetica','italic');
    doc.text('Belum ada relasi keluarga yang tercatat.', 28, y); y += 22; }

  const min = collectMinistryRows(m);
  sect('Data Pelayanan');
  if(min.length){
    doc.autoTable(Object.assign({}, AT, { startY:y,
      head:[['Bidang / Departemen','Jabatan','Periode','No. SK','Keterangan']],
      body: min.map(x=>[depName(x.department_id), titName(x.title_id),
        `${fmtD(x.period_start)} — ${fmtD(x.period_end)}`, x.doc_number||'—', x.remarks||'—']) }));
  } else { doc.setFontSize(8.5); doc.setTextColor(120,132,150); doc.setFont('helvetica','italic');
    doc.text('Belum ada riwayat pelayanan yang tercatat.', 28, y); }

  pdfFooter(doc);
  doc.save(`${m.id}-${slug(m.name)}.pdf`);
  toast('PDF profil anggota berhasil diunduh');
}

/* ---------- Export Dashboard ---------- */
function activeFilterText(){
  const parts = SLICERS.filter(sl=>S.filters[sl.key].size)
    .map(sl=>`${sl.label}: ${[...S.filters[sl.key]].join(', ')}`);
  return parts.join('  ·  ');
}

function exportDashboardExcel(){
  if(!libsReady('xlsx')) return;
  const ms = filteredMembers(), D = computeDashboard(ms), k = D.kpi;
  const wb = XLSX.utils.book_new();
  const filt = activeFilterText();

  const ringkasan = [
    {'Indikator':'Total Anggota','Nilai':k.total,'Keterangan':'Terdaftar dalam database jemaat'},
    {'Indikator':'Anggota Aktif','Nilai':k.aktif,'Keterangan':`${pct(k.aktif,k.total)}% dari total anggota`},
    {'Indikator':'Rata-rata Usia','Nilai':k.avgAge,'Keterangan':`${k.senior} jemaat senior (60+)`},
    {'Indikator':'Anggota Baru (12 bulan)','Nilai':k.baru,'Keterangan':'Bergabung 12 bulan terakhir'},
    {'Indikator':'Sudah Baptis','Nilai':k.baptis,'Keterangan':`${pct(k.baptis,k.total)}% dari total anggota`},
    {},
    {'Indikator':'Tanggal Export','Nilai':TODAY.toLocaleDateString('id-ID')},
    {'Indikator':'Filter Aktif','Nilai':filt || 'Tidak ada (seluruh anggota)'},
    {'Indikator':'Jumlah Anggota Tercakup','Nilai':`${ms.length} dari ${S.members.length}`}
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(ringkasan), 'Ringkasan KPI');

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(
    D.growth.years.map((y,i)=>({'Tahun':y,'Anggota Baru':D.growth.baru[i],'Total Kumulatif':D.growth.cum[i]}))
  ), 'Pertumbuhan Anggota');

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Gender':'Pria','Jumlah':D.gender.Pria,'Persentase':pct(D.gender.Pria, D.gender.Pria+D.gender.Wanita)+'%'},
    {'Gender':'Wanita','Jumlah':D.gender.Wanita,'Persentase':pct(D.gender.Wanita, D.gender.Pria+D.gender.Wanita)+'%'}
  ]), 'Komposisi Gender');

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(
    AGE_GROUPS.map((gLbl,i)=>({'Kelompok Usia':gLbl,'Pria':D.age.Pria[i],'Wanita':D.age.Wanita[i],
      'Total':D.age.Pria[i]+D.age.Wanita[i]}))
  ), 'Kelompok Usia');

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(
    D.edu.labels.map((e,i)=>({'Pendidikan':e,'Jumlah':D.edu.counts[i]}))
  ), 'Tingkat Pendidikan');

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(
    D.ethnicAll.map(([nm,n])=>({'Suku':nm,'Jumlah':n}))
  ), 'Latar Belakang Suku');

  XLSX.writeFile(wb, `ecclivion-dashboard-${today8()}.xlsx`);
  toast('Excel dashboard berhasil diunduh');
}

function pdfChart(doc, id, x, y, w, maxH, title){
  const ch = S.charts[id];
  if(!ch) return 0;
  doc.setFont('helvetica','bold'); doc.setFontSize(10); doc.setTextColor(...NAVY);
  doc.text(title, x, y);
  y += 8;
  try{
    const aspect = ch.canvas.height / ch.canvas.width;
    let cw = w, chh = w * aspect;
    if(maxH && chh > maxH){ chh = maxH; cw = chh / aspect; }
    const img = ch.toBase64Image('image/png', 1);
    doc.addImage(img, 'PNG', x, y, cw, chh);
    return chh + 26;
  }catch(e){ return 20; }
}

function exportDashboardPdf(){
  if(!libsReady('pdf')) return;
  if(typeof Chart==='undefined' || !S.charts.chGrowth){
    Swal.fire('Grafik belum termuat — buka halaman Dashboard terlebih dahulu.'); return;
  }
  const ms = filteredMembers(), D = computeDashboard(ms), k = D.kpi;
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  const W = doc.internal.pageSize.getWidth(), M = 28, cw = W - M*2;
  const filt = activeFilterText();
  let y = pdfHeader(doc, 'Dashboard Jemaat',
    `${fmtN(ms.length)} anggota${filt?' (sesuai filter aktif)':''} · ${TODAY.toLocaleDateString('id-ID')}`);
  if(filt){
    doc.setFont('helvetica','italic'); doc.setFontSize(8.5); doc.setTextColor(122,82,0);
    doc.text(`Filter aktif — ${filt}`, M, y); y += 14;
  }
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['Total Anggota','Anggota Aktif','Rata-rata Usia','Anggota Baru (12 bln)','Sudah Baptis']],
    body: [[ fmtN(k.total),
      `${fmtN(k.aktif)}  (${pct(k.aktif,k.total)}%)`,
      `${k.avgAge} thn  ·  ${fmtN(k.senior)} senior 60+`,
      fmtN(k.baru),
      `${pct(k.baptis,k.total)}%  (${fmtN(k.baptis)} anggota)` ]],
    styles:{fontSize:10, cellPadding:8, halign:'center', textColor:[20,39,63], fontStyle:'bold'},
    headStyles:{fillColor:NAVY, textColor:255, fontSize:8.5, halign:'center'}
  }));
  y = doc.lastAutoTable.finalY + 24;
  const growthMaxH = doc.internal.pageSize.getHeight() - y - 44;
  pdfChart(doc, 'chGrowth', M, y, cw, growthMaxH, 'Pertumbuhan Anggota — anggota baru per tahun & total kumulatif');

  doc.addPage('a4','landscape');
  y = pdfHeader(doc, 'Dashboard Jemaat — Grafik', `${fmtN(ms.length)} anggota · ${TODAY.toLocaleDateString('id-ID')}`);
  const H = doc.internal.pageSize.getHeight();
  const colW  = (cw - 24) / 2;
  const rowH  = (H - y - 40 - 26) / 2 - 8;     // dua baris grafik + judul
  const y2    = y + 8 + rowH + 26;
  pdfChart(doc, 'chGender', M, y, colW, rowH, 'Komposisi Gender');
  pdfChart(doc, 'chAge', M + colW + 24, y, colW, rowH, 'Kelompok Usia per Gender');
  pdfChart(doc, 'chEdu', M, y2, colW, rowH, 'Tingkat Pendidikan');
  pdfChart(doc, 'chEthnic', M + colW + 24, y2, colW, rowH, 'Latar Belakang Suku (8 terbesar)');

  pdfFooter(doc);
  doc.save(`ecclivion-dashboard-${today8()}.pdf`);
  toast('PDF dashboard berhasil diunduh');
}

/* ---------- Detail anggota ---------- */
function modal(html, onClose){
  const back=document.createElement('div'); back.className='modal-back';
  back.innerHTML=html;
  back.addEventListener('click', e=>{ if(e.target===back) close(); });
  function close(){ back.remove(); document.removeEventListener('keydown', esc); onClose?.(); }
  function esc(e){ if(e.key==='Escape') close(); }
  document.addEventListener('keydown', esc);
  document.body.appendChild(back);
  back.querySelector('.modal-x')?.addEventListener('click', close);
  return {el:back, close};
}

/* ============================================================
   EXPORT ISI MODAL — PDF & EXCEL
   Seluruh export detail mengambil isinya langsung dari modal yang
   bersangkutan, sehingga label dan urutannya persis sama dengan yang
   dilihat pengguna di layar. Tidak ada field yang tertinggal.
   ============================================================ */

/* Render modal secara tersembunyi lalu baca strukturnya. */
function captureModal(openFn, ...args){
  const asli = window.modal;
  let root = null;
  window.modal = function(html){
    const back = document.createElement('div');
    back.className = 'modal-back';
    back.innerHTML = html;
    root = back;
    return { el: back, close(){} };            // tidak ditempel ke halaman
  };
  try{ openFn(...args); }
  catch(e){ console.warn('captureModal:', e); }
  finally{ window.modal = asli; }
  return root ? readModalBlocks(root) : null;
}

/* Ubah isi modal menjadi urutan blok: judul, pasangan label-nilai, dan tabel. */
function readModalBlocks(root){
  const teks = el => (el ? el.textContent.replace(/\s+/g,' ').trim() : '');
  const judul = teks(root.querySelector('.modal-head h2'));
  const subjudul = teks(root.querySelector('.modal-head .mh-sub'));
  const body = root.querySelector('.modal-body') || root;
  const blocks = [];
  let seksi = null;
  const pushPair = (label, val)=>{
    if(!label) return;
    if(!seksi || seksi.type!=='pairs'){ seksi = {type:'pairs', title:seksi&&seksi.pendingTitle||'', rows:[]}; blocks.push(seksi); }
    seksi.rows.push([label, val==null?'—':val]);
  };
  const walk = node=>{
    for(const el of node.children){
      const cls = el.classList;
      if(cls.contains('detail-sect') || (cls.contains('fsect-title'))){
        seksi = {type:'pairs', title: teks(el), rows:[]}; blocks.push(seksi); continue;
      }
      if(cls.contains('stl-cards')){
        el.querySelectorAll('.stl-card').forEach(c=>
          pushPair(teks(c.querySelector('span')), teks(c.querySelector('b'))));
        continue;
      }
      if(cls.contains('detail-grid')){
        el.querySelectorAll('.d-item').forEach(d=>
          pushPair(teks(d.querySelector('.d-label')), teks(d.querySelector('.d-val'))));
        continue;
      }
      if(el.tagName === 'TABLE'){
        const head = [...el.querySelectorAll('thead th')].map(teks);
        /* Sel dengan colspan diratakan agar nilainya jatuh pada kolom yang benar
           (mis. baris TOTAL: nilainya harus berada di kolom Debit dan Kredit). */
        const bacaBaris = tr=>{
          const out = [];
          [...tr.children].forEach(td=>{
            out.push(teks(td));
            const span = +(td.getAttribute('colspan')||1);
            for(let k=1;k<span;k++) out.push('');
          });
          return out;
        };
        /* Kolom kode akun kerap memuat "11102 — Bank di BCA"; namanya sudah ada
           di kolom Nama Akun, jadi sisakan kodenya saja. */
        const idxKode = head.findIndex(h=>/^(kode akun|akun|kode)$/i.test(h));
        const idxNama = head.findIndex(h=>/nama akun/i.test(h));
        const rapikan = r=>{
          if(idxKode>=0 && idxNama>=0 && r[idxKode]){
            const m = String(r[idxKode]).match(/^\s*([0-9][0-9.]*)\s*[—–-]\s*.+$/);
            if(m) r[idxKode] = m[1];
          }
          return r;
        };
        const rows = [...el.querySelectorAll('tbody tr')].map(tr=>rapikan(bacaBaris(tr)))
          .filter(r=>r.some(c=>c));
        const foot = [...el.querySelectorAll('tfoot tr')].map(tr=>rapikan(bacaBaris(tr)))
          .filter(r=>r.some(c=>c));
        if(head.length || rows.length){
          blocks.push({type:'table', title:(seksi&&seksi.rows.length===0?seksi.title:''), head, rows, foot});
          seksi = null;
        }
        continue;
      }
      if(cls.contains('f-item')){
        const lab = teks(el.querySelector('label')).replace(/\s*\*$/,'');
        const inp = el.querySelector('input, select, textarea');
        let val = '';
        if(inp){
          if(inp.tagName==='SELECT'){ const o=inp.selectedOptions[0]; val = o?o.textContent.trim():''; }
          else val = inp.value || '';
        } else val = teks(el.querySelector('.d-val'));
        pushPair(lab, val);
        continue;
      }
      if(cls.contains('appr-chain') || el.id==='apRows'){
        const baris = [...el.children].map(teks).filter(Boolean);
        if(baris.length) blocks.push({type:'list', title:'Rantai Approval', rows:baris});
        continue;
      }
      /* Pola umum lain: <div><span>Label</span><b>Nilai</b></div> */
      if(el.tagName==='DIV' && el.children.length===2
         && el.children[0].tagName==='SPAN' && el.children[1].tagName==='B'){
        pushPair(teks(el.children[0]), teks(el.children[1])); continue;
      }
      if(el.children.length) walk(el);
      else if(cls.contains('f-hint') && teks(el)) { /* keterangan bantu diabaikan */ }
    }
  };
  walk(body);
  return {judul, subjudul, blocks: blocks.filter(b=>(b.rows&&b.rows.length)||(b.head&&b.head.length))};
}

/* Cetak hasil tangkapan modal ke PDF. */
/* ------------------------------------------------------------
   PERATAAN KOLOM NOMINAL PADA TABEL PDF
   Angka pada kolom Debit/Kredit dan sejenisnya harus rata kanan.
   Kolom dikenali dari judulnya; bila judul tidak menyebut apa pun,
   isinya diperiksa — kolom yang seluruhnya berupa angka/rupiah
   ikut dirata-kanankan.
   ------------------------------------------------------------ */
const KOL_NOMINAL = /\b(debit|debet|kredit|credit|nominal|jumlah|saldo|total|anggaran|realisasi|nilai|harga|biaya|beban|penyusutan|akumulasi|sisa|selisih|mutasi|rp)\b/i;
const KOL_BUKAN_ANGKA = /\b(akun|account|kode|nama|tanggal|periode|status|keterangan|catatan|uraian|deskripsi)\b/i;
const SEL_ANGKA = /^\s*(?:\(?\s*)?(?:rp\.?\s*)?-?[\d.,]+\s*\)?\s*$/i;

function gayaKolomNominal(head, rows){
  const gaya = {};
  const kolom = (head && head.length) ? head.length
    : (rows && rows.length ? Math.max(...rows.map(r=>r.length)) : 0);
  for(let i=0; i<kolom; i++){
    const judul = String((head && head[i]) || '').trim();
    let kanan;
    if(judul){
      /* Judul menentukan: kolom nominal rata kanan, kolom kode/nama tetap kiri */
      kanan = KOL_NOMINAL.test(judul) && !KOL_BUKAN_ANGKA.test(judul);
    } else if(rows && rows.length){
      /* Tanpa judul: kolom dianggap nominal hanya bila seluruh selnya berupa
         nilai rupiah — angka polos seperti kode akun sengaja dikecualikan. */
      const isi = rows.map(r=>String(r[i] == null ? '' : r[i]).trim()).filter(Boolean);
      kanan = isi.length > 0 && isi.every(v => SEL_ANGKA.test(v) && /rp|[.,]/i.test(v));
    } else kanan = false;
    if(kanan) gaya[i] = { halign:'right' };
  }
  return gaya;
}

function exportModalPdf(cap, namaBerkas){
  if(!cap) { toast('Tidak ada data untuk dicetak'); return; }
  if(!libsReady('pdf')) return;
  const doc = new window.jspdf.jsPDF({orientation:'portrait', unit:'pt', format:'a4'});
  const L = 28, R = doc.internal.pageSize.getWidth()-28;
  let y = pdfHeader(doc, cap.judul || 'Detail', cap.subjudul || '');
  const ruang = (butuh)=>{ if(y > doc.internal.pageSize.getHeight()-butuh){ doc.addPage(); y = 60; } };
  cap.blocks.forEach(b=>{
    if(b.title){
      ruang(90);
      doc.setFont('helvetica','bold'); doc.setFontSize(10); doc.setTextColor(10,53,104);
      doc.text(b.title, L, y);
      doc.setDrawColor(240,162,2); doc.setLineWidth(1.4);
      doc.line(L, y+4, L+doc.getTextWidth(b.title), y+4); doc.setLineWidth(0.5);
      y += 14;
    }
    if(b.type==='pairs'){
      doc.autoTable(Object.assign({}, AT, { startY:y, theme:'plain',
        body: b.rows.map(r=>[r[0], r[1]]),
        styles:{fontSize:9, cellPadding:{top:3,bottom:3,left:0,right:6}, textColor:[35,45,60]},
        columnStyles:{0:{cellWidth:170, textColor:[110,122,138]}, 1:{fontStyle:'bold'}} }));
      y = doc.lastAutoTable.finalY + 12;
    } else if(b.type==='table'){
      ruang(120);
      /* Kolom nominal (Debit, Kredit, Nominal, Saldo, dsb.) dirata-kanankan
         mengikuti kelaziman penyajian angka pada tabel akuntansi. Kolom yang
         judulnya menyebut akun/kode tetap rata kiri karena isinya bukan angka. */
      doc.autoTable(Object.assign({}, AT, { startY:y,
        head: b.head.length?[b.head]:undefined, body: b.rows,
        columnStyles: gayaKolomNominal(b.head, b.rows),
        foot: b.foot && b.foot.length ? b.foot : undefined,
        footStyles:{fillColor:[226,236,248], textColor:NAVY, fontStyle:'bold', halign:'right'} }));
      y = doc.lastAutoTable.finalY + 14;
    } else if(b.type==='list'){
      doc.autoTable(Object.assign({}, AT, { startY:y, theme:'grid',
        body: b.rows.map(t=>[t]), styles:{fontSize:9} }));
      y = doc.lastAutoTable.finalY + 14;
    }
  });
  pdfFooter(doc);
  doc.save(`${namaBerkas||'ecclivion-detail'}-${today8()}.pdf`);
  toast('PDF berhasil diunduh');
}

/* Cetak hasil tangkapan modal ke Excel (ExcelJS, lengkap dengan logo & kop). */
async function exportModalXls(cap, namaBerkas, namaSheet){
  if(!cap) { toast('Tidak ada data untuk diexport'); return; }
  if(!libsReady('xlsx')) return;
  const rows = [];
  cap.blocks.forEach(b=>{
    if(b.title) rows.push([b.title, '']);
    if(b.type==='pairs') b.rows.forEach(r=>rows.push([r[0], r[1]]));
    else if(b.type==='table'){
      if(b.head.length) rows.push(b.head);
      b.rows.forEach(r=>rows.push(r));
      (b.foot||[]).forEach(r=>rows.push(r));
    } else if(b.type==='list') b.rows.forEach(t=>rows.push([t, '']));
    rows.push(['','']);
  });
  const lebar = Math.max(2, ...rows.map(r=>r.length));
  await excelJsUnduh({
    filename: `${namaBerkas||'ecclivion-detail'}-${today8()}.xlsx`,
    sheetName: (namaSheet||'Detail').slice(0,28),
    title: cap.judul || 'Detail',
    subtitle: cap.subjudul || '',
    headers: [],                                   // tanpa baris header tambahan
    rows: rows.map(r=>{ const c=[...r]; while(c.length<lebar) c.push(''); return c; })
  });
}

function dItem(label, val, wide){
  return `<div class="d-item ${wide?'wide':''}"><div class="d-label">${label}</div><div class="d-val">${val ?? '—'}</div></div>`;
}

function memberLink(id, name, withId){
  const exists = id && S.members.some(x=>x.id===id);
  if(!exists) return esc(name||'—');
  const idBadge = withId ? ` <span class="muted" style="font-size:12px;font-weight:400">(${esc(id)})</span>` : '';
  return `<a href="#" class="mem-link" data-open="${esc(id)}">${esc(name)}${idBadge}</a>`;
}

function findSpouseMember(m){
  if(!m) return null;
  const spText = String(m.spouse || '').replace(/\s+/g, ' ').trim();
  const norm = s => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();

  if(spText){
    const mt = spText.match(/\((.*?)\)\s*$/);
    if(mt){
      const byId = S.members.find(x => x.id === mt[1]);
      if(byId) return byId;
    }
    const byIdDirect = S.members.find(x => x.id === spText);
    if(byIdDirect) return byIdDirect;

    const normSp = norm(spText);
    const matches = S.members.filter(x => x.id !== m.id && norm(x.name) === normSp);
    if(matches.length === 1) return matches[0];
    if(matches.length > 1){
      const normM = norm(m.name);
      const mutual = matches.find(x => norm(x.spouse) === normM);
      if(mutual) return mutual;
      if(m.spouse_bday){
        const bdayM = matches.find(x => String(x.birthday || '').slice(0,10) === String(m.spouse_bday).slice(0,10));
        if(bdayM) return bdayM;
      }
      if(m.gender){
        const opp = m.gender === 'Pria' ? 'Wanita' : (m.gender === 'Wanita' ? 'Pria' : null);
        if(opp){
          const gen = matches.find(x => x.gender === opp);
          if(gen) return gen;
        }
      }
      return matches[0];
    }
  }

  // Reverse lookup: jika anggota lain mencantumkan m sebagai pasangannya
  if(m.name || m.id){
    const normM = norm(m.name);
    const rev = S.members.filter(x => {
      if(x.id === m.id) return false;
      const xSp = String(x.spouse || '').replace(/\s+/g, ' ').trim();
      if(!xSp) return false;
      if(m.id && (xSp === m.id || xSp.includes(`(${m.id})`))) return true;
      return normM && norm(xSp) === normM;
    });
    if(rev.length === 1) return rev[0];
    if(rev.length > 1){
      if(m.gender){
        const opp = m.gender === 'Pria' ? 'Wanita' : (m.gender === 'Wanita' ? 'Pria' : null);
        if(opp){
          const gen = rev.find(x => x.gender === opp);
          if(gen) return gen;
        }
      }
      return rev[0];
    }
  }

  return null;
}

function collectFamilyRows(m){
  const fams = S.data.families || [];
  const rows = [];
  fams.filter(f=>f.head_id===m.id || (f.family_id && f.family_id.startsWith(m.id+'-'))).forEach(f=>{
    rows.push({rel:'Anak / Tanggungan', id:f.member_id, name:f.child_name, birthday:f.birthday, extra:f.occ||f.edu, fid:f.family_id});
  });
  fams.filter(f=>f.member_id===m.id).forEach(f=>{
    const headId = f.head_id || (f.family_id ? f.family_id.split('-').slice(0,2).join('-') : null);
    const head = headId && S.members.find(x=>x.id===headId);
    if(head && !rows.some(r=>r.id===head.id))
      rows.push({rel:'Kepala Keluarga', id:head.id, name:head.name, birthday:head.birthday, extra:head.occ, fid:null});
  });
  const spMem = findSpouseMember(m);
  if(m.spouse || spMem){
    rows.unshift({
      rel:'Pasangan',
      id: spMem ? spMem.id : null,
      name: m.spouse || (spMem ? spMem.name : ''),
      birthday: m.spouse_bday || (spMem ? spMem.birthday : null),
      extra: spMem ? (spMem.occ || spMem.edu || null) : null,
      fid:'__spouse__'
    });
  }
  return rows;
}
function collectMinistryRows(m){
  return (S.data.ministry||[]).filter(x=>x.member_id===m.id)
    .slice().sort((a,b)=>(b.period_start||'').localeCompare(a.period_start||''));
}
const depName = id => (S.data.departments.find(d=>d.id===id)||{}).name || String(id??'—');
const titName = id => (S.data.titles.find(t=>t.id===id)||{}).name || '—';

function familySection(m){
  const canManage = hasPerm('manage_member') || hasPerm('edit_member');
  const rows = collectFamilyRows(m);
  return `<div class="detail-sect with-btn"><span>Data Keluarga</span>
      <button class="btn-mini" id="famAdd" ${canManage?'':'disabled'}>${IC.plus} Tambah Keluarga</button></div>
    ${rows.length ? `<div class="table-wrap mini"><table class="data mini-table">
      <thead><tr><th>Relasi</th><th>Nama</th><th>Tgl Lahir</th><th>Keterangan</th><th></th></tr></thead>
      <tbody>${rows.map(r=>`<tr>
        <td><span class="badge rel">${esc(r.rel)}</span></td>
        <td>${memberLink(r.id, r.name)}${r.id?`<div class="no"><a href="#" class="mem-link muted" data-open="${esc(r.id)}" style="text-decoration:none">${esc(r.id)}</a></div>`:''}</td>
        <td style="white-space:nowrap">${fmtD(r.birthday)}</td>
        <td class="muted">${esc(r.extra||'—')}</td>
        <td class="row-act">${r.fid?`<button class="icon-btn danger fam-del" data-fid="${esc(r.fid)}" title="Hapus relasi" aria-label="Hapus relasi" ${canManage?'':'disabled'}>✕</button>`:''}</td>
      </tr>`).join('')}</tbody></table></div>`
    : `<div class="empty-note">Belum ada relasi keluarga yang tercatat untuk anggota ini.</div>`}`;
}

function ministrySection(m){
  const canManage = hasPerm('manage_member') || hasPerm('edit_member');
  const mins = collectMinistryRows(m);
  const dep = depName, tit = titName;
  return `<div class="detail-sect with-btn"><span>Data Pelayanan</span>
      <button class="btn-mini" id="minAdd" ${canManage?'':'disabled'}>${IC.plus} Tambah Pelayanan</button></div>
    ${mins.length ? `<div class="table-wrap mini"><table class="data mini-table">
      <thead><tr><th>Badan Pelayanan</th><th>Jabatan</th><th>Periode</th><th>Keterangan</th><th></th></tr></thead>
      <tbody>${mins.map(x=>`<tr>
        <td>${esc(dep(x.department_id))}</td>
        <td><span class="badge aktif" style="background:var(--sky-100);color:var(--blue-600)">${esc(tit(x.title_id))}</span></td>
        <td style="white-space:nowrap">${fmtD(x.period_start)} — ${fmtD(x.period_end)}</td>
        <td class="muted">${esc(x.remarks||'—')}</td>
        <td class="row-act">
          <button class="icon-btn min-edit" data-mid="${x.id}" title="Ubah" aria-label="Ubah pelayanan" ${canManage?'':'disabled'}>${IC.edit}</button>
          <button class="icon-btn danger min-del" data-mid="${x.id}" title="Hapus" aria-label="Hapus pelayanan" ${canManage?'':'disabled'}>✕</button>
        </td>
      </tr>`).join('')}</tbody></table></div>`
    : `<div class="empty-note">Belum ada riwayat pelayanan yang tercatat untuk anggota ini.</div>`}`;
}

function wireMemberLinks(box){
  box.el.querySelectorAll('.mem-link[data-open]').forEach(a=>{
    a.addEventListener('click', e=>{
      e.preventDefault();
      const id = a.dataset.open;
      box.close();
      openDetail(id);
    });
  });
}

/* ---------- Form: tambah keluarga (pasangan / anak) ---------- */
function memberDatalist(id, excludeId){
  const list = S.members || (S.data && S.data.members) || [];
  return `<datalist id="${id}">${list.filter(x=>String(x.id)!==String(excludeId))
    .map(x=>`<option value="${esc(x.name)} (${esc(x.id)})"></option>`).join('')}</datalist>`;
}
function parseLinked(val){
  if (!val) return null;
  const s = String(val).trim();
  const mt = s.match(/\(([^()]+)\)\s*$/);
  const candId = mt ? mt[1].trim() : s;
  const list = S.members || (S.data && S.data.members) || [];
  return list.find(x => String(x.id).trim() === candId)
      || list.find(x => String(x.id).trim() === s)
      || list.find(x => (x.name || '').trim().toLowerCase() === s.toLowerCase())
      || null;
}

function openFamilyForm(headM){
  if (!hasPerm('manage_member') && !hasPerm('edit_member')) {
    Swal.fire('Anda tidak memiliki izin untuk mengelola data keluarga.');
    return;
  }
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Tambah anggota keluarga">
      <div class="modal-head">
        ${avatar(headM,'avatar-l')}
        <div><h2>Tambah Anggota Keluarga</h2>
        <div class="mh-sub">Keluarga dari <b>${esc(headM.name)}</b> · ${esc(headM.id)}</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="form-grid">
          ${fSelect('rel','Relasi *','Anak / Tanggungan',['Anak / Tanggungan','Pasangan'])}
          <div class="f-item"><label for="f_link">Tautkan Anggota Terdaftar <span class="lbl-opt">(opsional)</span></label>
            <input id="f_link" name="link" list="famList" placeholder="Ketik nama untuk mencari…" autocomplete="off">
            ${memberDatalist('famList', headM.id)}
          </div>
          ${fInput('name','Nama Lengkap *','')}
          ${fSelect('gender','Gender','Pria',['Pria','Wanita'])}
          ${fInput('birthday','Tanggal Lahir','','date')}
          ${fSelect('edu','Pendidikan','',['','SD','SLTP','SMU','Kejuruan','Diploma','S1','S2','S3','Lain-Lain'])}
          <div class="f-item">
              <label for="f_occ">Pekerjaan</label>
              <select id="f_occ" name="occ">
                <option value="">— Pilih Pekerjaan —</option>
                ${[...new Set([...occOptions(), ...(''?['']:[])])].map(s=>`<option ${((''||'')===s)?'selected':''}>${esc(s)}</option>`).join('')}
              </select>
            </div>
          ${fInput('mobile','No. HP','')}
        </div>
        <div class="empty-note" style="margin-top:12px">Jika anggota keluarga sudah terdaftar pada Database Anggota, pilih dari kolom
          <b>Tautkan Anggota Terdaftar</b> agar detailnya saling terhubung dan bisa diklik. Jika belum, cukup isi datanya secara manual.</div>
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" id="cancelBtn">Batal</button>
        <button class="btn btn-gold" id="saveBtn">Simpan Keluarga</button>
      </div>
    </div>`);
  const f = n => box.el.querySelector(`[name="${n}"]`);
  // auto-isi saat memilih anggota terdaftar
  const onLinkSelect = () => {
    const lm = parseLinked(f('link').value);
    if(!lm) return;
    if(lm.name) f('name').value = lm.name;

    let g = lm.gender || '';
    if (/^(wanita|perempuan|p|w|f)/i.test(g)) g = 'Wanita';
    else if (/^(pria|laki|l|m)/i.test(g)) g = 'Pria';
    if (g) f('gender').value = g;

    if (lm.birthday) {
      f('birthday').value = String(lm.birthday).slice(0, 10);
    } else {
      f('birthday').value = '';
    }

    if (lm.edu) {
      const eduMap = {
        'D-1': 'Diploma', 'D-2': 'Diploma', 'D-3': 'Diploma', 'D-4': 'Diploma', 'Diploma': 'Diploma',
        'S-1': 'S1', 'S1': 'S1',
        'S-2': 'S2', 'S2': 'S2',
        'S-3': 'S3', 'S3': 'S3',
        'SMP': 'SLTP', 'SLTP': 'SLTP',
        'SMA': 'SMU', 'SMU': 'SMU', 'SMK': 'Kejuruan', 'Kejuruan': 'Kejuruan',
        'SD': 'SD'
      };
      const mappedEdu = eduMap[lm.edu] || lm.edu;
      const eduSel = f('edu');
      if (eduSel && !Array.from(eduSel.options).some(o => o.value === mappedEdu)) {
        const opt = document.createElement('option');
        opt.value = mappedEdu;
        opt.textContent = mappedEdu;
        eduSel.appendChild(opt);
      }
      if (eduSel) eduSel.value = mappedEdu;
    } else {
      f('edu').value = '';
    }

    if (lm.occ) {
      const occSel = f('occ');
      if (occSel && !Array.from(occSel.options).some(o => o.value === lm.occ)) {
        const opt = document.createElement('option');
        opt.value = lm.occ;
        opt.textContent = lm.occ;
        occSel.appendChild(opt);
      }
      if (occSel) occSel.value = lm.occ;
    } else {
      f('occ').value = '';
    }

    f('mobile').value = lm.mobile || lm.phone || '';
  };

  f('link').addEventListener('input', onLinkSelect);
  f('link').addEventListener('change', onLinkSelect);
  box.el.querySelector('#cancelBtn').addEventListener('click', ()=>{ box.close(); openDetail(headM.id); });
  box.el.querySelector('#saveBtn').addEventListener('click', async e=>{
    const name = f('name').value.trim();
    if(!name){ Swal.fire('Nama lengkap wajib diisi.'); return; }
    const linked = parseLinked(f('link').value);
    e.target.disabled = true;
    try{
      if(f('rel').value === 'Pasangan'){
        headM.spouse = name;
        headM.spouse_bday = f('birthday').value || null;
        await apiSave(headM, false);
        if(linked){ linked.spouse = headM.name; linked.spouse_bday = headM.birthday||null; await apiSave(linked, false); }
        toast('Data pasangan tersimpan');
      }else{
        const n = (S.data.families||[]).filter(x=>x.head_id===headM.id || (x.family_id||'').startsWith(headM.id+'-')).length + 1;
        const row = {
          family_id: `${headM.id}-${n}`, head_id: headM.id,
          member_id: linked ? linked.id : null,
          child_name: name, gender: f('gender').value || null,
          birthday: f('birthday').value || null, edu: f('edu').value || null,
          occ: f('occ').value.trim() || null, mobile: f('mobile').value.trim() || null,
          /* Status anggota tidak dikirim: kolom lama member_status_id tidak
             dipakai untuk menentukan status yang tampil, dan memaksakan id
             tertentu membuat penyimpanan gagal bila id itu tidak ada. */
          status_id: null
        };
        await apiFamilyAdd(row);
        (S.data.families ||= []).push(row);
        toast('Anggota keluarga tersimpan');
      }
      box.close(); openDetail(headM.id);
    }catch(err){ e.target.disabled=false; Swal.fire(err.message); }
  });
}

/* ---------- Form: tambah / ubah pelayanan ---------- */
function openMinistryForm(m, row){
  if (!hasPerm('manage_member') && !hasPerm('edit_member')) {
    Swal.fire('Anda tidak memiliki izin untuk mengelola data pelayanan.');
    return;
  }
  const isNew = !row;
  const curDept = row ? (S.data.departments||[]).find(d => d.id === row.department_id) : null;
  const isCurDeptInList = !row || !!curDept;
  const depOpts = (S.data.departments||[]).map(d=>`<option value="${d.id}" ${row&&row.department_id===d.id?'selected':''}>${esc(d.name)}</option>`).join('');
  const titOpts = (S.data.titles||[]).map(t=>`<option value="${t.id}" ${row&&row.title_id===t.id?'selected':''}>${esc(t.name)}</option>`).join('');
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="${isNew?'Tambah':'Ubah'} pelayanan">
      <div class="modal-head">
        ${avatar(m,'avatar-l')}
        <div><h2>${isNew?'Tambah Data Pelayanan':'Ubah Data Pelayanan'}</h2>
        <div class="mh-sub">Pelayanan <b>${esc(m.name)}</b> · ${esc(m.id)}</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="form-grid">
          <div class="f-item" id="deptContainer" style="grid-column:span 1">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px">
              <label for="f_dept" style="margin:0">Bidang / Departemen *</label>
              <button type="button" id="btnToggleDept" style="background:none; border:none; color:var(--blue-600); font-size:12px; font-weight:600; cursor:pointer; padding:0; text-decoration:underline">
                ${isCurDeptInList ? '✏️ Ketik Manual' : '📋 Pilih Dropdown'}
              </button>
            </div>
            <div id="deptSelectWrap" style="${isCurDeptInList ? '' : 'display:none'}">
              <select id="f_dept" name="dept">
                <option value="">— Pilih Bidang / Departemen —</option>
                ${depOpts}
                <option value="__custom__">✏️ Ketik Manual (Free Text)...</option>
              </select>
            </div>
            <div id="deptCustomWrap" style="${isCurDeptInList ? 'display:none' : ''}">
              <div style="display:flex; gap:6px">
                <input id="f_dept_custom" name="dept_custom" list="deptDatalist" placeholder="Ketik nama Bidang / Departemen…" autocomplete="off" value="${esc(curDept ? curDept.name : (row?.department_name || ''))}" style="flex:1">
                <button type="button" class="btn btn-ghost btn-sm" id="btnCancelCustom" title="Pilih dari dropdown" style="padding:4px 8px; font-size:12px">✕ Batal</button>
              </div>
              <datalist id="deptDatalist">
                ${(S.data.departments||[]).map(d=>`<option value="${esc(d.name)}"></option>`).join('')}
              </datalist>
            </div>
          </div>
          <div class="f-item"><label for="f_title">Jabatan *</label>
            <select id="f_title" name="title">${titOpts}</select></div>
          ${fInput('period_start','Awal Periode', row?.period_start||'','date')}
          ${fInput('period_end','Akhir Periode', row?.period_end||'','date')}
          ${fInput('doc_number','Nomor SK / Dokumen', row?.doc_number||'')}
          ${fInput('doc_date','Tanggal SK', row?.doc_date||'','date')}
          ${fInput('remarks','Keterangan', row?.remarks||'','text',true)}
        </div>
        <div class="empty-note" style="margin-top:12px">Pilihan Bidang/Departemen dapat dipilih dari dropdown atau diketik manual (free text). Jabatan diambil dari master data Jabatan.</div>
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" id="cancelBtn">Batal</button>
        <button class="btn btn-gold" id="saveBtn">${isNew?'Simpan Pelayanan':'Simpan Perubahan'}</button>
      </div>
    </div>`);
  const f = n => box.el.querySelector(`[name="${n}"]`);
  const selWrap = box.el.querySelector('#deptSelectWrap');
  const cusWrap = box.el.querySelector('#deptCustomWrap');
  const btnToggle = box.el.querySelector('#btnToggleDept');
  const btnCancel = box.el.querySelector('#btnCancelCustom');

  const setDeptMode = (customMode) => {
    if(customMode){
      selWrap.style.display = 'none';
      cusWrap.style.display = '';
      btnToggle.textContent = '📋 Pilih Dropdown';
      const curVal = f('dept').value;
      if(curVal && curVal !== '__custom__'){
        const found = (S.data.departments||[]).find(d => String(d.id) === String(curVal));
        if(found && !f('dept_custom').value) f('dept_custom').value = found.name;
      }
      setTimeout(() => f('dept_custom')?.focus(), 50);
    } else {
      selWrap.style.display = '';
      cusWrap.style.display = 'none';
      btnToggle.textContent = '✏️ Ketik Manual';
      if(f('dept').value === '__custom__') f('dept').value = '';
    }
  };

  btnToggle.addEventListener('click', () => {
    const isCustom = cusWrap.style.display !== 'none';
    setDeptMode(!isCustom);
  });
  btnCancel.addEventListener('click', () => setDeptMode(false));

  f('dept').addEventListener('change', () => {
    if(f('dept').value === '__custom__'){
      setDeptMode(true);
    }
  });

  box.el.querySelector('#cancelBtn').addEventListener('click', ()=>{ box.close(); openDetail(m.id); });
  box.el.querySelector('#saveBtn').addEventListener('click', async e=>{
    let deptId = null;
    let deptName = '';
    const isCustom = cusWrap.style.display !== 'none' || f('dept').value === '__custom__';
    if(isCustom){
      deptName = (f('dept_custom').value || '').trim();
      if(!deptName){ Swal.fire('Nama Bidang / Departemen wajib diisi.'); return; }
      const found = (S.data.departments||[]).find(d => (d.name||'').trim().toLowerCase() === deptName.toLowerCase());
      if(found){
        deptId = found.id;
        deptName = found.name;
      }
    } else {
      deptId = +f('dept').value || null;
      if(deptId){
        const found = (S.data.departments||[]).find(d => d.id === deptId);
        if(found) deptName = found.name;
      }
    }

    if(!deptId && !deptName){
      Swal.fire('Pilih atau ketik Bidang/Departemen terlebih dahulu.');
      return;
    }

    // Jika user mengetik departemen baru yang belum ada di master data, buatkan ID baru & simpan ke departments
    if(!deptId && deptName){
      const nextId = Math.max(0, ...(S.data.departments||[]).map(d=>d.id||0)) + 1;
      const newDept = { id: nextId, name: deptName, level: 'bidang', status: 'Aktif' };
      try {
        await apiLookupAdd('departments', newDept);
        (S.data.departments ||= []).push(newDept);
        deptId = newDept.id;
      } catch(_err){
        // Jika gagal simpan lookup di frontend, backend resolveDepartmentId akan menanganinya
      }
    }

    const rec = {
      member_id: m.id,
      department_id: deptId,
      department_name: deptName || null,
      title_id: +f('title').value || null,
      period_start: f('period_start').value || null, period_end: f('period_end').value || null,
      doc_number: f('doc_number').value.trim() || null, doc_date: f('doc_date').value || null,
      remarks: f('remarks').value.trim() || null
    };

    e.target.disabled = true;
    try{
      if(isNew){
        const r = await apiMinistryAdd(rec);
        rec.id = r.id || (Math.max(0, ...(S.data.ministry||[]).map(x=>x.id||0)) + 1);
        if(r.department_id) rec.department_id = r.department_id;
        (S.data.ministry ||= []).push(rec);
        // Pastikan nama departemen baru ada di cache lokal
        if(!S.data.departments.some(d => d.id === rec.department_id) && deptName){
          S.data.departments.push({ id: rec.department_id, name: deptName, level: 'bidang', status: 'Aktif' });
        }
        toast('Data pelayanan tersimpan');
      }else{
        rec.id = row.id;
        const r = await apiMinistrySave(row.id, rec);
        if(r && r.department_id) rec.department_id = r.department_id;
        Object.assign(row, rec);
        if(!S.data.departments.some(d => d.id === rec.department_id) && deptName){
          S.data.departments.push({ id: rec.department_id, name: deptName, level: 'bidang', status: 'Aktif' });
        }
        toast('Data pelayanan diperbarui');
      }
      box.close(); openDetail(m.id);
    }catch(err){ e.target.disabled=false; Swal.fire(err.message); }
  });
}

function openDetail(id){
  const m = S.members.find(x=>x.id===id); if(!m) return;
  const spMem = findSpouseMember(m);
  const spouseHtml = spMem
    ? memberLink(spMem.id, m.spouse || spMem.name, true)
    : esc(m.spouse || '—');
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Detail anggota">
      <div class="modal-head">
        ${avatar(m,'avatar-l')}
        <div>
          <h2>${esc(m.name)}</h2>
          <div class="mh-sub">${esc(m.id)} · No. Anggota ${esc(m.member_number||'—')} · <b>${esc(m.status)}</b></div>
        </div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="detail-sect">Data Pribadi</div>
        <div class="detail-grid">
          ${dItem('Gender', esc(m.gender))}
          ${dItem('Tanggal Lahir', `${fmtD(m.birthday)}${m.age!=null?` <span class="muted">(${m.age} thn)</span>`:''}`)}
          ${dItem('Kota Kelahiran', esc(m.birth_city))}
          ${dItem('Suku', esc(m.ethnic))}
          ${dItem('Golongan Darah', esc(m.blood))}
          ${dItem('Pendidikan Terakhir', esc(m.edu))}
          ${dItem('Pekerjaan', esc(m.occ))}
          ${dItem('No. HP', esc(m.mobile))}
          ${dItem('Email', esc(m.email))}
          ${dItem('Alamat', esc(m.address), true)}
        </div>
        <div class="detail-sect">Keanggotaan &amp; Gerejawi</div>
        <div class="detail-grid">
          ${dItem('Gereja', esc(m.church))}
          ${dItem('Menjadi Anggota', fmtD(m.joined))}
          ${dItem('Status', `<span class="badge ${m.status.toLowerCase()}">${esc(m.status)}</span>`)}
          ${dItem('Tanggal Baptis', fmtD(m.baptism))}
          ${dItem('Tanggal Sidi', fmtD(m.sidi))}
          ${dItem('Pasangan', spouseHtml)}
          ${m.leaving?dItem('Pindah Tanggal', fmtD(m.leaving)):''}
          ${m.dest_church?dItem('Gereja Tujuan', esc(m.dest_church)):''}
          ${m.death?dItem('Tanggal Wafat', fmtD(m.death)):''}
          ${m.notes?dItem('Catatan', esc(m.notes), true):''}
        </div>
        ${familySection(m)}
        ${ministrySection(m)}
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" id="expMemPdf" title="Unduh profil lengkap anggota (PDF)">${IC.download} PDF</button>
        <button class="btn btn-ghost" id="expMemXls" title="Unduh profil lengkap anggota (Excel)">${IC.download} Excel</button>
        <span style="flex:1"></span>
        <button class="btn btn-danger" id="delBtn" ${(hasPerm('manage_member')||hasPerm('delete_member'))?'':'disabled'}>${IC.trash} Hapus</button>
        <button class="btn btn-blue" id="editBtn" ${(hasPerm('manage_member')||hasPerm('edit_member'))?'':'disabled'}>${IC.edit} Ubah Data</button>
      </div>
    </div>`);
  wireMemberLinks(box);
  box.el.querySelector('#expMemPdf').addEventListener('click', ()=>exportMemberPdf(m));
  box.el.querySelector('#expMemXls').addEventListener('click', ()=>exportMemberExcel(m));
  box.el.querySelector('#famAdd').addEventListener('click', ()=>{ if(!hasPerm('manage_member') && !hasPerm('edit_member')){ Swal.fire('Anda tidak memiliki izin untuk menambah relasi keluarga.'); return; } box.close(); openFamilyForm(m); });
  box.el.querySelector('#minAdd').addEventListener('click', ()=>{ if(!hasPerm('manage_member') && !hasPerm('edit_member')){ Swal.fire('Anda tidak memiliki izin untuk menambah pelayanan.'); return; } box.close(); openMinistryForm(m); });
  box.el.querySelectorAll('.fam-del').forEach(b=>b.addEventListener('click', async ()=>{
    if(!hasPerm('manage_member') && !hasPerm('delete_member')){ Swal.fire('Anda tidak memiliki izin untuk menghapus relasi keluarga.'); return; }
    const fid = b.dataset.fid;
    if(fid==='__spouse__'){
      const spTitle = m.spouse || (spMem ? spMem.name : '');
      if(!confirm(`Hapus data pasangan "${spTitle}"?`)) return;
      m.spouse = null; m.spouse_bday = null;
      try{
        await apiSave(m,false);
        if(spMem && (spMem.spouse === m.name || spMem.spouse === m.id)){
          spMem.spouse = null; spMem.spouse_bday = null;
          try{ await apiSave(spMem, false); }catch(_e){}
        }
        box.close(); openDetail(m.id); toast('Data pasangan dihapus');
      }
      catch(err){ Swal.fire(err.message); }
      return;
    }
    if(!confirm('Hapus relasi keluarga ini?')) return;
    try{
      await apiFamilyDelete(fid);
      S.data.families = S.data.families.filter(f=>f.family_id!==fid);
      box.close(); openDetail(m.id); toast('Relasi keluarga dihapus');
    }catch(err){ Swal.fire(err.message); }
  }));
  box.el.querySelectorAll('.min-del').forEach(b=>b.addEventListener('click', async ()=>{
    if(!hasPerm('manage_member') && !hasPerm('delete_member')){ Swal.fire('Anda tidak memiliki izin untuk menghapus pelayanan.'); return; }
    if(!confirm('Hapus riwayat pelayanan ini?')) return;
    const mid = +b.dataset.mid;
    try{
      await apiMinistryDelete(mid);
      S.data.ministry = S.data.ministry.filter(x=>x.id!==mid);
      box.close(); openDetail(m.id); toast('Data pelayanan dihapus');
    }catch(err){ Swal.fire(err.message); }
  }));
  box.el.querySelectorAll('.min-edit').forEach(b=>b.addEventListener('click', ()=>{
    if(!hasPerm('manage_member') && !hasPerm('edit_member')){ Swal.fire('Anda tidak memiliki izin untuk mengubah pelayanan.'); return; }
    const row = S.data.ministry.find(x=>x.id===+b.dataset.mid);
    box.close(); openMinistryForm(m, row);
  }));
  box.el.querySelector('#editBtn').addEventListener('click', ()=>{ if(!hasPerm('manage_member') && !hasPerm('edit_member')){ Swal.fire('Anda tidak memiliki izin untuk mengubah data anggota.'); return; } box.close(); openForm(m); });
  box.el.querySelector('#delBtn').addEventListener('click', async ()=>{
    if(!hasPerm('manage_member') && !hasPerm('delete_member')){ Swal.fire('Anda tidak memiliki izin untuk menghapus data anggota.'); return; }
    if(!confirm(`Hapus data anggota "${m.name}"? Tindakan ini tidak dapat dibatalkan.`)) return;
    try{
      await apiDelete(m.id);
      S.members = S.members.filter(x=>x.id!==m.id);
      box.close(); drawTable(); toast('Data anggota dihapus');
    }catch(err){ Swal.fire(err.message); }
  });
}

/* ---------- Form tambah / ubah ---------- */
function fInput(name, label, value='', type='text', wide=false){
  return `<div class="f-item ${wide?'wide':''}"><label for="f_${name}">${label}</label>
    <input id="f_${name}" name="${name}" type="${type}" value="${esc(value??'')}"></div>`;
}
function fSelect(name, label, value, opts){
  return `<div class="f-item"><label for="f_${name}">${label}</label>
    <select id="f_${name}" name="${name}">${opts.map(o=>`<option ${o===value?'selected':''}>${esc(o)}</option>`).join('')}</select></div>`;
}

function openForm(m){
  const isNew = !m;
  if (isNew && !hasPerm('manage_member') && !hasPerm('create_member')) {
    Swal.fire('Anda tidak memiliki izin untuk menambah data anggota.');
    return;
  }
  if (!isNew && !hasPerm('manage_member') && !hasPerm('edit_member')) {
    Swal.fire('Anda tidak memiliki izin untuk mengubah data anggota.');
    return;
  }
  const nextId = ()=> {
    const mx = Math.max(0, ...S.members.map(x=>+(x.id?.split('-')[1]||0)));
    return 'GKIKP-' + String(mx+1).padStart(4,'0');
  };
  const v = m || {id:nextId(), church:orgName(), gender:'Pria'};
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="${isNew?'Tambah':'Ubah'} anggota">
      <div class="modal-head">
        <div class="photo-up">
          <div class="avatar-l ${v.photo?'has-photo':''}" id="phPrev">${v.photo?`<img src="${esc(v.photo)}" alt="Foto anggota">`:(isNew?'+':esc(initials(v.name)))}</div>
          <input type="file" id="phFile" accept="image/*" hidden>
          <div class="photo-btns">
            <button type="button" class="ph-btn" id="phBtn">${v.photo?'Ganti Foto':'Unggah Foto'}</button>
            <button type="button" class="ph-btn danger" id="phDel" ${v.photo?'':'hidden'}>Hapus</button>
          </div>
        </div>
        <div><h2>${isNew?'Tambah Anggota Baru':'Ubah Data Anggota'}</h2>
        <div class="mh-sub">${esc(v.id)} · ${esc(v.church||'')}</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <form id="mForm">
          <div class="detail-sect" style="margin-top:0">Data Pribadi</div>
          <div class="form-grid">
            ${fInput('name','Nama Lengkap *', v.name)}
            ${fSelect('gender','Gender', v.gender, ['Pria','Wanita'])}
            ${fInput('birthday','Tanggal Lahir', v.birthday,'date')}
            ${fInput('birth_city','Kota Kelahiran', v.birth_city)}
            <div class="f-item">
              <label for="f_ethnic">Suku</label>
              <select id="f_ethnic" name="ethnic">
                <option value="">— Pilih Suku —</option>
                ${[...new Set([...ethnicOptions(), ...(v.ethnic?[v.ethnic]:[])])].map(s=>`<option ${((v.ethnic||'')===s)?'selected':''}>${esc(s)}</option>`).join('')}
              </select>
            </div>
            <div class="f-item">
              <label for="f_blood">Golongan Darah</label>
              <select id="f_blood" name="blood">
                <option value="">— Pilih Golongan Darah —</option>
                ${[...new Set([...bloodOptions(), ...(v.blood?[v.blood]:[])])].map(s=>`<option ${((v.blood||'')===s)?'selected':''}>${esc(s)}</option>`).join('')}
              </select>
            </div>
            ${fSelect('edu','Pendidikan Terakhir', v.edu||'', ['','SD','SLTP','SMU','Kejuruan','D-1','D-2','D-3','S-1','S-2','S-3','Lain-Lain'])}
            <div class="f-item">
              <label for="f_occ">Pekerjaan</label>
              <select id="f_occ" name="occ">
                <option value="">— Pilih Pekerjaan —</option>
                ${[...new Set([...occOptions(), ...(v.occ?[v.occ]:[])])].map(s=>`<option ${((v.occ||'')===s)?'selected':''}>${esc(s)}</option>`).join('')}
              </select>
            </div>
            ${fInput('idcard','No. Identitas (KTP)', v.idcard)}
            ${fInput('mobile','No. HP', v.mobile)}
            ${fInput('email','Email', v.email,'email')}
            ${fInput('address','Alamat', v.address,'text',true)}
            <div class="f-item">
              <label for="f_region">Wilayah</label>
              <select id="f_region" name="region">
                <option value="">— Pilih Wilayah —</option>
                ${regionList().map(r=>`<option ${((v.region||'')===r.name)?'selected':''}>${esc(r.name)}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="detail-sect">Keanggotaan &amp; Gerejawi</div>
          <div class="form-grid">
            ${fInput('member_number','Nomor Anggota', v.member_number)}
            ${fInput('joined','Tanggal Menjadi Anggota', v.joined,'date')}
            ${fInput('baptism','Tanggal Baptis', v.baptism,'date')}
            ${fInput('sidi','Tanggal Sidi', v.sidi,'date')}
            ${fInput('spouse','Nama Pasangan', v.spouse)}
            ${fInput('spouse_bday','Tanggal Lahir Pasangan', v.spouse_bday,'date')}
            <div class="f-item">
              <label for="f_status">Status Anggota</label>
              <select id="f_status" name="status">
                ${[...new Set([...memberStatusOptions(), ...(v.status?[v.status]:[])])].map(s=>`<option ${((v.status||'Aktif')===s)?'selected':''}>${esc(s)}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="detail-sect">Atestasi Keluar / Meninggal</div>
          <div class="form-grid">
            ${fInput('leaving','Tanggal Keluar', v.leaving,'date')}
            ${fInput('dest_church','Gereja Tujuan', v.dest_church)}
            ${fInput('death','Tanggal Meninggal', v.death,'date')}
            ${fInput('notes','Catatan', v.notes,'text',true)}
          </div>
        </form>
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" id="cancelBtn">Batal</button>
        <button class="btn btn-gold" id="saveBtn">${isNew?'Simpan Anggota':'Simpan Perubahan'}</button>
      </div>
    </div>`);
  /* --- foto anggota --- */
  let photoData = v.photo || null;
  const phPrev = box.el.querySelector('#phPrev'),
        phFile = box.el.querySelector('#phFile'),
        phBtn  = box.el.querySelector('#phBtn'),
        phDel  = box.el.querySelector('#phDel');
  const setPreview = ()=>{
    if(photoData){
      phPrev.classList.add('has-photo');
      phPrev.innerHTML = `<img src="${photoData}" alt="Foto anggota">`;
      phBtn.textContent = 'Ganti Foto'; phDel.hidden = false;
    }else{
      phPrev.classList.remove('has-photo');
      phPrev.textContent = isNew ? '+' : initials(v.name);
      phBtn.textContent = 'Unggah Foto'; phDel.hidden = true;
    }
  };
  phBtn.addEventListener('click', ()=>phFile.click());
  phPrev.addEventListener('click', ()=>phFile.click());
  phDel.addEventListener('click', ()=>{ photoData=null; phFile.value=''; setPreview(); });
  phFile.addEventListener('change', ()=>{
    const file = phFile.files[0]; if(!file) return;
    if(!file.type.startsWith('image/')){ Swal.fire('Berkas harus berupa gambar (JPG/PNG).'); return; }
    const img = new Image();
    img.onload = ()=>{
      const MAX = 480, sc = Math.min(1, MAX/Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width*sc); c.height = Math.round(img.height*sc);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      photoData = c.toDataURL('image/jpeg', 0.85);
      URL.revokeObjectURL(img.src);
      setPreview();
    };
    img.onerror = ()=>Swal.fire('Gambar tidak dapat dibaca.');
    img.src = URL.createObjectURL(file);
  });

  box.el.querySelector('#cancelBtn').addEventListener('click', box.close);
  box.el.querySelector('#saveBtn').addEventListener('click', async e=>{
    const f = box.el.querySelector('#mForm');
    const get = n => { const x=f.querySelector(`[name="${n}"]`).value.trim(); return x||null; };
    if(!get('name')){ Swal.fire('Nama lengkap wajib diisi.'); return; }
    e.target.disabled = true;
    const rec = Object.assign({}, m||{}, {
      id:v.id, church:v.church||orgName(),
      name:get('name'), gender:get('gender'), birthday:get('birthday'), birth_city:get('birth_city'),
      ethnic:get('ethnic'), blood:get('blood'), edu:get('edu'), occ:get('occ'),
      mobile:get('mobile'), email:get('email'), address:get('address'), region:get('region'),
      idcard:get('idcard'), member_number:get('member_number'), joined:get('joined'),
      baptism:get('baptism'), sidi:get('sidi'), spouse:get('spouse'), spouse_bday:get('spouse_bday'),
      leaving:get('leaving'), dest_church:get('dest_church'), death:get('death'),
      status:get('status'), notes:get('notes'),
      photo: photoData
    });
    // Status diisi manual dari master data. Bila kosong, simpulkan dari tanggal keluar/meninggal.
    if(!rec.status) rec.status = rec.death ? 'Meninggal' : rec.leaving ? 'Pindah' : 'Aktif';
    try{
      await apiSave(rec, isNew);
      enrich(rec);
      if(isNew) S.members.unshift(rec);
      else Object.assign(S.members.find(x=>x.id===rec.id), rec);
      box.close(); drawTable();
      toast(isNew ? 'Anggota baru berhasil disimpan' : 'Perubahan berhasil disimpan');
    }catch(err){ e.target.disabled=false; Swal.fire(err.message); }
  });
}

/* ============================================================
   EXPORT DASHBOARD ANALYTICS (Manajemen)
   Mengikuti filter Sinode / Klasis / Gereja yang sedang aktif.
   Excel dibuat lewat ExcelJS (jembatan XLSX.writeFile) sehingga
   kop surat dan logo gereja ikut tercetak.
   ============================================================ */
function analyticsFilterAktif(){
  const s = document.querySelector('#anSynod')?.value || '';
  const k = document.querySelector('#anKlasis')?.value || '';
  const g = document.querySelector('#anChurch')?.value || '';
  return { synod:s, klasis:k, church:g,
    teks: [s && `Sinode: ${s}`, k && `Klasis: ${k}`, g && `Gereja: ${g}`].filter(Boolean).join(' · ') };
}

function analyticsRingkas(){
  const f = analyticsFilterAktif();
  const { members: ms, churches: chs } = getFilteredAnalyticsMembers(f.synod, f.klasis, f.church);
  let pria   = ms.filter(m => m.gender === 'Pria').length;
  let wanita = ms.filter(m => m.gender === 'Wanita').length;
  let baptis = ms.filter(m => m.baptism).length;
  let sidi   = ms.filter(m => m.sidi).length;
  let total  = ms.length;
  let sumber = 'Data Anggota';
  /* Bila belum ada data anggota per orang, pakai rekap jumlah pada Database
     Gereja agar export tidak keluar kosong seluruhnya. */
  if(total === 0 && chs.length){
    chs.forEach(c => {
      const bm = +c.bapt_m || 0, bf = +c.bapt_f || 0, sm = +c.sidi_m || 0, sf = +c.sidi_f || 0;
      pria += bm + sm; wanita += bf + sf;
      baptis += bm + bf; sidi += sm + sf;
    });
    total = pria + wanita;
    sumber = 'Rekap Database Gereja';
  }
  return { f, ms, chs, pria, wanita, baptis, sidi, total, sumber };
}

/* Jumlah jemaat sebuah gereja: dari data anggota bila ada, selain itu rekap */
function analyticsJemaatGereja(c, ms){
  const n = ms.filter(m => m.church === c.name).length;
  if(n) return n;
  return (+c.bapt_m || 0) + (+c.bapt_f || 0) + (+c.sidi_m || 0) + (+c.sidi_f || 0);
}

function exportAnalyticsExcel(){
  if(!libsReady('xlsx')) return;
  const { f, ms, chs, pria, wanita, baptis, sidi, total, sumber } = analyticsRingkas();
  const wb = XLSX.utils.book_new();

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Indikator':'Total Jemaat','Nilai':total},
    {'Indikator':'Jemaat Pria','Nilai':pria,'Keterangan':`${pct(pria, total)}% dari total`},
    {'Indikator':'Jemaat Wanita','Nilai':wanita,'Keterangan':`${pct(wanita, total)}% dari total`},
    {'Indikator':'Sudah Baptis','Nilai':baptis,'Keterangan':`${pct(baptis, total)}% dari total`},
    {'Indikator':'Sudah Sidi','Nilai':sidi,'Keterangan':`${pct(sidi, total)}% dari total`},
    {'Indikator':'Jumlah Gereja','Nilai':chs.length},
    {},
    {'Indikator':'Sumber Angka','Nilai':sumber},
    {'Indikator':'Filter Aktif','Nilai':f.teks || 'Tidak ada (seluruh data)'},
    {'Indikator':'Tanggal Export','Nilai':TODAY.toLocaleDateString('id-ID')}
  ]), 'Ringkasan');

  /* Rekapitulasi per klasis & gereja */
  const perKlasis = {};
  chs.forEach(c => {
    const kl = c.klasis || '(Tanpa klasis)';
    perKlasis[kl] = (perKlasis[kl] || 0) + analyticsJemaatGereja(c, ms);
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(
    Object.entries(perKlasis).map(([k, n]) => ({'Klasis':k, 'Jumlah Jemaat':n}))
      .sort((a,b) => b['Jumlah Jemaat'] - a['Jumlah Jemaat'])
  ), 'Per Klasis');

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(
    chs.map(c => ({'Gereja':c.name, 'Klasis':c.klasis||'-', 'Kota':c.city||'-',
      'Baptis Pria':+c.bapt_m||0, 'Baptis Wanita':+c.bapt_f||0,
      'Sidi Pria':+c.sidi_m||0, 'Sidi Wanita':+c.sidi_f||0,
      'Jumlah Jemaat': analyticsJemaatGereja(c, ms)}))
      .sort((a,b) => b['Jumlah Jemaat'] - a['Jumlah Jemaat'])
  ), 'Per Gereja');

  /* Distribusi status & kelompok usia */
  const status = {};
  ms.forEach(m => { const st = m.status || '(Tanpa status)'; status[st] = (status[st]||0)+1; });
  if(!Object.keys(status).length){
    status['Anggota Sidi'] = sidi; status['Anggota Baptis'] = baptis;
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(
    Object.entries(status).map(([k,n]) => ({'Status Jemaat':k, 'Jumlah':n, 'Persen':`${pct(n, total)}%`}))
  ), 'Status Jemaat');

  /* Komposisi jenis kelamin — sejalan dengan grafik di dashboard.
     Data usia tidak tersedia di Database Gereja, jadi tidak diekspor. */
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    {'Jenis Kelamin':'Pria',   'Jumlah':pria,   'Persen':`${pct(pria, total)}%`},
    {'Jenis Kelamin':'Wanita', 'Jumlah':wanita, 'Persen':`${pct(wanita, total)}%`},
    {'Jenis Kelamin':'TOTAL',  'Jumlah':total,  'Persen':'100%'}
  ]), 'Komposisi Gender');

  XLSX.writeFile(wb, `ecclivion-dashboard-analytics-${today8()}.xlsx`);
  toast('Excel dashboard analytics berhasil diunduh');
}

function exportAnalyticsPdf(){
  if(!libsReady('pdf')) return;
  const { f, ms, chs, pria, wanita, baptis, sidi, total, sumber } = analyticsRingkas();
  const doc = new window.jspdf.jsPDF({orientation:'landscape', unit:'pt', format:'a4'});
  const W = doc.internal.pageSize.getWidth(), M = 28, cw = W - M*2;
  let y = pdfHeader(doc, 'Dashboard Analytics',
    `${fmtN(total)} jemaat · ${fmtN(chs.length)} gereja · sumber ${sumber} · ${TODAY.toLocaleDateString('id-ID')}`);
  if(f.teks){
    doc.setFont('helvetica','italic'); doc.setFontSize(8.5); doc.setTextColor(122,82,0);
    doc.text(`Filter aktif — ${f.teks}`, M, y); y += 14;
  }
  doc.autoTable(Object.assign({}, AT, {
    startY: y,
    head: [['Total Jemaat','Jemaat Pria','Jemaat Wanita','Sudah Baptis','Sudah Sidi','Jumlah Gereja']],
    body: [[ fmtN(total),
      `${fmtN(pria)} (${pct(pria, total)}%)`,
      `${fmtN(wanita)} (${pct(wanita, total)}%)`,
      `${fmtN(baptis)} (${pct(baptis, total)}%)`,
      `${fmtN(sidi)} (${pct(sidi, total)}%)`,
      fmtN(chs.length) ]],
    styles:{fontSize:10, cellPadding:8, halign:'center', textColor:[20,39,63], fontStyle:'bold'},
    headStyles:{fillColor:NAVY, textColor:255, fontSize:8.5, halign:'center'}
  }));
  y = doc.lastAutoTable.finalY + 20;

  const adaGrafik = (typeof Chart !== 'undefined') && S.charts && S.charts.chHistory;
  if(adaGrafik){
    const sisaH = doc.internal.pageSize.getHeight() - y - 44;
    pdfChart(doc, 'chHistory', M, y, cw, sisaH, 'Tren History Anggota Gereja');
    doc.addPage('a4','landscape');
    y = pdfHeader(doc, 'Dashboard Analytics — Grafik', f.teks || 'Seluruh data');
    const H = doc.internal.pageSize.getHeight();
    const colW = (cw - 24) / 2;
    const rowH = H - y - 60;
    pdfChart(doc, 'chKlasisDist', M, y, colW, rowH/1.05, 'Rekapitulasi Jemaat per Klasis & Gereja');
    pdfChart(doc, 'chStatusDist', M + colW + 24, y, colW, rowH/2.2, 'Distribusi Status Jemaat');
    pdfChart(doc, 'chDemoGender', M + colW + 24, y + rowH/2.2 + 26, colW, rowH/2.2, 'Komposisi Pria & Wanita Anggota Gereja');
  } else {
    /* Tanpa grafik: sajikan tabelnya agar isi laporan tetap lengkap */
    const perKlasis = {};
    chs.forEach(c => { const kl = c.klasis || '(Tanpa klasis)';
      perKlasis[kl] = (perKlasis[kl] || 0) + analyticsJemaatGereja(c, ms); });
    doc.autoTable(Object.assign({}, AT, {
      startY: y, head: [['Klasis','Jumlah Jemaat']],
      body: Object.entries(perKlasis).sort((a,b)=>b[1]-a[1]).map(([k,n]) => [k, fmtN(n)]),
      columnStyles:{1:{halign:'right', cellWidth:110}}
    }));
  }
  pdfFooter(doc);
  doc.save(`ecclivion-dashboard-analytics-${today8()}.pdf`);
  toast('PDF dashboard analytics berhasil diunduh');
}
