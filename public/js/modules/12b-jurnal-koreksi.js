/* ============================================================
   JURNAL KOREKSI — REVERSAL & CORRECTING ENTRY
   ------------------------------------------------------------
   Jurnal yang sudah diposting tidak pernah dihapus atau dibatalkan
   postingnya. Pembetulan dilakukan dengan menerbitkan sepasang
   jurnal baru:
     1. Jurnal Balik (Reversal)  — membalik seluruh baris jurnal asal
     2. Jurnal Pembetulan (Correcting) — entri yang seharusnya
   Keduanya melewati alur: Draft → Diajukan → Disetujui, dan baru
   masuk Buku Besar setelah disetujui. Jurnal asal tetap utuh
   sehingga jejak audit terjaga.
   ============================================================ */

const KOR_TIPE = { REV: 'Jurnal Balik', KOR: 'Jurnal Pembetulan' };

/* Nomor jurnal koreksi berikutnya: JRN-KOR-0001 */
function nextKoreksiNo(prefix){
  const n = (S.data.general_journals || []).reduce((m, g) => {
    const s = String(g.no || '');
    if(!s.startsWith(prefix)) return m;
    const x = +s.replace(/\D/g, '');
    return x > m ? x : m;
  }, 0);
  return `${prefix}${String(n + 1).padStart(4, '0')}`;
}

/* Pasangan koreksi milik satu jurnal asal */
const koreksiOf = (refAsal) =>
  (S.data.general_journals || []).filter(g => g.origin_ref === refAsal);

/* Apakah jurnal asal sudah pernah dikoreksi dan koreksinya disetujui */
const sudahDikoreksi = (refAsal) =>
  koreksiOf(refAsal).some(g => g.status === 'Posted');

/* Apakah ada usulan koreksi yang masih berjalan */
const koreksiBerjalan = (refAsal) =>
  koreksiOf(refAsal).some(g => g.status === 'Draft' || g.status === 'Diajukan');

/* Balik sisi debit & kredit seluruh baris */
const balikBaris = (lines) => (lines || []).map((l, i) => ({
  account: l.account, debit: +l.credit || 0, credit: +l.debit || 0,
  memo: l.memo || null, line: i + 1
}));

const totalBaris = (lines) => (lines || []).reduce((s, l) => s + (+l.debit || 0), 0);

/* ------------------------------------------------------------
   Modal: Buat / Ubah Draft Jurnal Koreksi
   asal = { no, date, desc, modul, lines }
   ------------------------------------------------------------ */
function openKoreksiForm(asal, grup){
  if(!hasPerm('manage_journal') && !hasPerm('create_general_journal')){
    Swal.fire('Anda tidak memiliki izin untuk membuat usulan jurnal koreksi.'); return;
  }
  if(!asal || !(asal.lines || []).length){
    Swal.fire('Jurnal asal tidak memiliki baris yang dapat dikoreksi.'); return; }
  if(sudahDikoreksi(asal.no)){
    Swal.fire({icon:'info', title:'Sudah Dikoreksi',
      html:`Jurnal <b>${esc(asal.no)}</b> sudah pernah dikoreksi dan koreksinya telah disetujui.<br><br>`
         + `Bila masih perlu dibetulkan lagi, koreksi jurnal pembetulannya, bukan jurnal ini.`});
    return; }

  const lama = grup ? (S.data.general_journals || []).filter(g => g.correction_group === grup) : [];
  const revLama = lama.find(g => g.type === 'REV');
  const korLama = lama.find(g => g.type === 'KOR');
  const isEdit = !!(revLama || korLama);

  const tgl = obClamp(isEdit ? (revLama || korLama).date : isoToday());
  const alasan = isEdit ? ((revLama || korLama).correction_reason || '') : '';
  /* Baris pembetulan: bila belum ada, awali dengan salinan baris asal
     agar pengguna tinggal membetulkan angka atau akunnya. */
  let baris = korLama && (korLama.lines || []).length
    ? korLama.lines.map(l => ({ account:l.account, debit:+l.debit||0, credit:+l.credit||0, memo:l.memo||'' }))
    : (asal.lines || []).map(l => ({ account:l.account, debit:+l.debit||0, credit:+l.credit||0, memo:l.memo||'' }));

  const nmOf = c => (coaByCode(c) || {}).name || '';
  const acctOpts = coaPickList().map(x => `<option value="${esc(x.code + ' - ' + x.name)}"></option>`).join('');
  const revBaris = balikBaris(asal.lines);

  const box = modal(`
    <div class="modal lg" role="dialog" aria-modal="true" aria-label="Buat jurnal koreksi">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">KO</div>
        <div><h2>${isEdit ? 'Ubah Draft Jurnal Koreksi' : 'Buat Jurnal Koreksi'}</h2>
        <div class="mh-sub">Koreksi atas ${esc(asal.modul || 'jurnal')} <b>${esc(asal.no)}</b> · ${fmtD(asal.date)}</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="ob-banner" style="margin-bottom:12px">
          Jurnal yang sudah diposting tidak dihapus. Koreksi diterbitkan sebagai
          <b>Jurnal Balik</b> (membatalkan pengaruh jurnal asal) ditambah
          <b>Jurnal Pembetulan</b> (entri yang seharusnya). Keduanya baru masuk Buku Besar
          setelah disetujui.
        </div>

        <div class="form-grid" style="grid-template-columns:200px 1fr; gap:14px 18px">
          <div class="f-item"><label for="korDate">Tanggal Koreksi <span class="req">*</span></label>
            <input type="date" id="korDate" value="${esc(tgl)}" ${obMin()}>
            ${obHint()}</div>
          <div class="f-item"><label for="korAlasan">Alasan Koreksi <span class="req">*</span></label>
            <input id="korAlasan" value="${esc(alasan)}" placeholder="mis. salah akun beban, nominal tidak sesuai bukti">
            <div class="f-hint">Tercatat permanen sebagai bagian jejak audit.</div></div>
        </div>

        <div class="detail-sect">1 · Jurnal Asal (tetap utuh, tidak diubah)</div>
        <div class="table-wrap"><table class="data mini-table">
          <thead><tr><th style="width:150px">Akun</th><th>Nama Akun</th>
            <th style="text-align:right">Debit</th><th style="text-align:right">Kredit</th></tr></thead>
          <tbody>${(asal.lines||[]).map(l=>`<tr>
            <td>${esc(l.account)}</td><td class="muted">${esc(nmOf(l.account))}</td>
            <td style="text-align:right">${l.debit?fmtRp(l.debit):''}</td>
            <td style="text-align:right">${l.credit?fmtRp(l.credit):''}</td></tr>`).join('')}
          </tbody></table></div>

        <div class="detail-sect">2 · Jurnal Balik — dibuat otomatis</div>
        <div class="table-wrap"><table class="data mini-table">
          <thead><tr><th style="width:150px">Akun</th><th>Nama Akun</th>
            <th style="text-align:right">Debit</th><th style="text-align:right">Kredit</th></tr></thead>
          <tbody>${revBaris.map(l=>`<tr>
            <td>${esc(l.account)}</td><td class="muted">${esc(nmOf(l.account))}</td>
            <td style="text-align:right; color:#1257A6">${l.debit?fmtRp(l.debit):''}</td>
            <td style="text-align:right; color:#0E8A60">${l.credit?fmtRp(l.credit):''}</td></tr>`).join('')}
          </tbody></table></div>

        <div class="detail-sect with-btn"><span>3 · Jurnal Pembetulan — entri yang seharusnya</span>
          <button class="btn btn-ghost btn-sm" id="korAdd">${IC.plus} Tambah Baris</button></div>
        <div class="table-wrap"><table class="data mini-table">
          <thead><tr><th style="width:230px">Akun</th>
            <th style="text-align:right; width:150px">Debit</th>
            <th style="text-align:right; width:150px">Kredit</th>
            <th>Memo</th><th style="width:44px"></th></tr></thead>
          <tbody id="korBody"></tbody>
          <tfoot><tr class="bud-total">
            <td style="text-align:right; font-weight:800">TOTAL</td>
            <td style="text-align:right; font-weight:800" id="korTotD">Rp 0</td>
            <td style="text-align:right; font-weight:800" id="korTotK">Rp 0</td>
            <td colspan="2" id="korSeimbang"></td>
          </tr></tfoot>
        </table></div>
        <datalist id="korAcctList">${acctOpts}</datalist>
      </div>
      <div class="modal-foot"><span style="flex:1"></span>
        <button class="btn btn-ghost" id="korBatal">Batal</button>
        <button class="btn btn-blue" id="korSimpan">Simpan Draft Koreksi</button>
      </div>
    </div>`);

  const body = box.el.querySelector('#korBody');
  function draw(){
    body.innerHTML = baris.map((l, i) => `
      <tr>
        <td><input name="ka_${i}" list="korAcctList" value="${esc(l.account ? l.account + ' - ' + nmOf(l.account) : '')}"
              placeholder="Cari akun…" autocomplete="off" style="width:100%"></td>
        <td><input name="kd_${i}" type="number" step="any" value="${+l.debit || ''}" style="width:100%; text-align:right"></td>
        <td><input name="kk_${i}" type="number" step="any" value="${+l.credit || ''}" style="width:100%; text-align:right"></td>
        <td><input name="km_${i}" value="${esc(l.memo || '')}" placeholder="opsional" style="width:100%"></td>
        <td style="text-align:center"><button class="icon-btn danger kor-del" data-i="${i}" title="Hapus baris">${IC.trash}</button></td>
      </tr>`).join('');
    hitung();
    baris.forEach((l, i) => {
      const q = n => box.el.querySelector(`[name="k${n}_${i}"]`);
      q('a')?.addEventListener('change', e => {
        const kode = (e.target.value.trim().match(/^(\d{4,6})/) || [])[1];
        l.account = (kode && coaByCode(kode)) ? kode : '';
        if(l.account) e.target.value = l.account + ' - ' + nmOf(l.account);
      });
      q('d')?.addEventListener('input', e => { l.debit = +e.target.value || 0; if(l.debit) { l.credit = 0; const k=q('k'); if(k) k.value=''; } hitung(); });
      q('k')?.addEventListener('input', e => { l.credit = +e.target.value || 0; if(l.credit) { l.debit = 0; const d=q('d'); if(d) d.value=''; } hitung(); });
      q('m')?.addEventListener('input', e => { l.memo = e.target.value; });
    });
    box.el.querySelectorAll('.kor-del').forEach(b => b.addEventListener('click', () => {
      if(baris.length <= 1) return Swal.fire('Jurnal pembetulan harus memiliki minimal satu baris.');
      baris.splice(+b.dataset.i, 1); draw();
    }));
  }
  function hitung(){
    const d = baris.reduce((s, l) => s + (+l.debit || 0), 0);
    const k = baris.reduce((s, l) => s + (+l.credit || 0), 0);
    box.el.querySelector('#korTotD').textContent = fmtRp(d);
    box.el.querySelector('#korTotK').textContent = fmtRp(k);
    const ok = Math.abs(d - k) < 0.5 && d > 0;
    box.el.querySelector('#korSeimbang').innerHTML = ok
      ? '<span class="chip up" style="font-size:10px">✓ Seimbang</span>'
      : `<span class="chip" style="background:#FFE9C7;color:#B07800;font-size:10px">Selisih ${fmtRp(Math.abs(d - k))}</span>`;
  }
  draw();

  box.el.querySelector('#korAdd').addEventListener('click', () => {
    baris.push({ account:'', debit:0, credit:0, memo:'' }); draw(); });
  box.el.querySelector('#korBatal').addEventListener('click', box.close);

  box.el.querySelector('#korSimpan').addEventListener('click', async ev => {
    const date = box.el.querySelector('#korDate').value;
    const reason = box.el.querySelector('#korAlasan').value.trim();
    if(!date) return Swal.fire('Tanggal Koreksi wajib diisi.');
    if(!guardJournalDate(date, 'jurnal koreksi')) return;
    if(!reason) return Swal.fire('Alasan Koreksi wajib diisi — menjadi bagian jejak audit.');
    const bersih = baris.filter(l => l.account && ((+l.debit || 0) > 0 || (+l.credit || 0) > 0));
    if(!bersih.length) return Swal.fire('Jurnal pembetulan belum memiliki baris yang sah.');
    if(bersih.some(l => !coaByCode(l.account)))
      return Swal.fire('Ada baris dengan akun yang tidak dikenali — pilih akun dari daftar saran.');
    const d = bersih.reduce((s, l) => s + (+l.debit || 0), 0);
    const k = bersih.reduce((s, l) => s + (+l.credit || 0), 0);
    if(Math.abs(d - k) > 0.5)
      return Swal.fire(`Jurnal pembetulan belum seimbang — debit ${fmtRp(d)} vs kredit ${fmtRp(k)}.`);

    ev.target.disabled = true;
    const grupId = grup || `KOR-${asal.no}-${Date.now()}`;
    const dasar = {
      status:'Draft', origin_ref: asal.no, origin_module: asal.modul || null,
      correction_group: grupId, correction_reason: reason, date,
    };
    const recRev = Object.assign({}, dasar, {
      id: revLama ? revLama.id : undefined,
      no: revLama ? revLama.no : nextKoreksiNo('JRN-REV-'), type:'REV',
      ref: asal.no,
      desc: `Jurnal balik atas ${asal.no} — ${reason}`,
      lines: balikBaris(asal.lines),
    });
    const recKor = Object.assign({}, dasar, {
      id: korLama ? korLama.id : undefined,
      no: korLama ? korLama.no : nextKoreksiNo('JRN-KOR-'), type:'KOR',
      ref: asal.no,
      desc: `Jurnal pembetulan atas ${asal.no} — ${reason}`,
      lines: bersih.map((l, i) => ({ account:l.account, debit:+l.debit || 0, credit:+l.credit || 0,
        memo:l.memo || null, line:i + 1 })),
    });
    try{
      for(const rec of [recRev, recKor]){
        if(rec.id){
          await apiGjSave(rec);
          const arr = S.data.general_journals;
          const idx = arr.findIndex(x => x.id === rec.id);
          if(idx >= 0) arr[idx] = rec;
        } else {
          const res = await apiGjAdd(rec);
          if(res && res.id) rec.id = res.id;
          (S.data.general_journals ||= []).push(rec);
        }
      }
      box.close();
      toast(`Draft jurnal koreksi tersimpan — ${recRev.no} & ${recKor.no}`);
      openKoreksiSubmit(grupId);
    }catch(err){ ev.target.disabled = false; Swal.fire(err.message); }
  });
}

/* ------------------------------------------------------------
   Modal: Ajukan Usulan Jurnal Koreksi
   ------------------------------------------------------------ */
function openKoreksiSubmit(grup){
  if(!hasPerm('manage_journal') && !hasPerm('create_general_journal')){
    Swal.fire('Anda tidak memiliki izin untuk mengajukan jurnal koreksi.'); return;
  }
  const pasangan = (S.data.general_journals || []).filter(g => g.correction_group === grup);
  if(!pasangan.length) return;
  const rev = pasangan.find(g => g.type === 'REV'), kor = pasangan.find(g => g.type === 'KOR');
  const asalNo = (rev || kor).origin_ref;

  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Ajukan usulan jurnal koreksi" style="max-width:640px">
      <div class="modal-head"><div class="avatar-l" style="font-size:11px">KO</div>
        <div><h2>Ajukan Usulan Jurnal Koreksi</h2>
        <div class="mh-sub">Koreksi atas ${esc(asalNo)} · ${fmtRp(totalBaris(kor && kor.lines))}</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button></div>
      <div class="modal-body">
        <div class="detail-grid">
          ${dItem('Jurnal Balik', `<b>${esc(rev ? rev.no : '—')}</b>`)}
          ${dItem('Jurnal Pembetulan', `<b>${esc(kor ? kor.no : '—')}</b>`)}
          ${dItem('Tanggal Koreksi', fmtD((rev || kor).date))}
          ${dItem('Nilai', fmtRp(totalBaris(kor && kor.lines)))}
        </div>
        <div class="detail-sect">Alasan Koreksi</div>
        <div class="empty-note">${esc((rev || kor).correction_reason || '—')}</div>
        <div class="detail-sect">Diajukan Kepada</div>
        <div class="form-grid" style="grid-template-columns:1fr; gap:14px">
          <div class="f-item"><label for="korUser">User yang Akan Menyetujui <span class="req">*</span></label>
            <select id="korUser">${approverOptions((rev || kor).approver_id)}</select>
            <div class="f-hint">Usulan dikirim ke user ini untuk disetujui.</div></div>
        </div>
      </div>
      <div class="modal-foot"><span style="flex:1"></span>
        <button class="btn btn-ghost" id="korSubBatal">Batal</button>
        <button class="btn btn-gold" id="korSubOk">Ajukan Usulan Koreksi</button>
      </div>
    </div>`);
  box.el.querySelector('#korSubBatal').addEventListener('click', box.close);
  box.el.querySelector('#korSubOk').addEventListener('click', async ev => {
    const sel = box.el.querySelector('#korUser');
    const u = (S.data.app_users || []).find(x => String(x.id) === String(sel && sel.value));
    if(!u) return Swal.fire('Pilih user yang akan menyetujui.');
    ev.target.disabled = true;
    try{
      for(const g of pasangan){
        g.status = 'Diajukan';
        g.submitted_by = CURRENT_USER;
        g.submit_date = isoToday();
        g.approver_name = u.full_name || u.username;
        g.approver_id = u.id;
        await apiGjSave(g);
      }
      box.close();
      toast(`Usulan koreksi diajukan kepada ${u.full_name || u.username}`);
      if(document.querySelector('#gjBody')) drawGeneralJournal();
    }catch(err){ ev.target.disabled = false; Swal.fire(err.message); }
  });
}

/* ------------------------------------------------------------
   Modal: Approve Jurnal Koreksi
   ------------------------------------------------------------ */
function openKoreksiApprove(grup){
  if(!hasPerm('manage_journal') && !hasPerm('approve_journal')){
    Swal.fire('Anda tidak memiliki izin untuk menyetujui jurnal koreksi.'); return;
  }
  const pasangan = (S.data.general_journals || []).filter(g => g.correction_group === grup);
  if(!pasangan.length) return;
  const rev = pasangan.find(g => g.type === 'REV'), kor = pasangan.find(g => g.type === 'KOR');
  const asalNo = (rev || kor).origin_ref;
  const nmOf = c => (coaByCode(c) || {}).name || '';
  const tabel = (j) => !j ? '' : `
    <div class="detail-sect">${esc(KOR_TIPE[j.type] || j.type)} — ${esc(j.no)}</div>
    <div class="table-wrap"><table class="data mini-table">
      <thead><tr><th style="width:150px">Akun</th><th>Nama Akun</th>
        <th style="text-align:right">Debit</th><th style="text-align:right">Kredit</th></tr></thead>
      <tbody>${(j.lines||[]).map(l=>`<tr>
        <td>${esc(l.account)}</td><td class="muted">${esc(nmOf(l.account))}</td>
        <td style="text-align:right">${l.debit?fmtRp(l.debit):''}</td>
        <td style="text-align:right">${l.credit?fmtRp(l.credit):''}</td></tr>`).join('')}
      </tbody></table></div>`;

  const box = modal(`
    <div class="modal lg" role="dialog" aria-modal="true" aria-label="Approve jurnal koreksi">
      <div class="modal-head"><div class="avatar-l" style="font-size:11px">KO</div>
        <div><h2>Approve Jurnal Koreksi</h2>
        <div class="mh-sub">Koreksi atas ${esc(asalNo)} · diajukan ${esc((rev||kor).submitted_by || '—')}
          ${(rev||kor).submit_date ? `· ${fmtD((rev||kor).submit_date)}` : ''}</div></div>
        <button class="modal-x" aria-label="Tutup">✕</button></div>
      <div class="modal-body">
        <div class="detail-sect">Alasan Koreksi</div>
        <div class="empty-note">${esc((rev || kor).correction_reason || '—')}</div>
        ${tabel(rev)}
        ${tabel(kor)}
        ${approvalBlock('korApv', { date:(rev||kor).date, by:(rev||kor).approver_name,
          userId:(rev||kor).approver_id, konteks:'jurnal koreksi' })}
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" id="korTolak" style="color:#C23333; border-color:#F2C0C0">Tolak</button>
        <span style="flex:1"></span>
        <button class="btn btn-ghost" id="korApvBatal">Batal</button>
        <button class="btn btn-blue" id="korApvOk" style="background:#22C55E; border-color:#22C55E">Ya, Setujui Koreksi</button>
      </div>
    </div>`);
  box.el.querySelector('#korApvBatal').addEventListener('click', box.close);

  box.el.querySelector('#korTolak').addEventListener('click', async () => {
    const alasan = prompt('Alasan penolakan usulan koreksi (opsional):', '');
    if(alasan === null) return;
    try{
      for(const g of pasangan){ g.status = 'Draft'; g.reject_reason = alasan || null; await apiGjSave(g); }
      box.close(); toast('Usulan koreksi ditolak — kembali menjadi draft');
      if(document.querySelector('#gjBody')) drawGeneralJournal();
    }catch(err){ Swal.fire(err.message); }
  });

  box.el.querySelector('#korApvOk').addEventListener('click', async ev => {
    const apv = readApproval(box.el, 'korApv', { konteks:'jurnal koreksi' });
    if(!apv) return;
    ev.target.disabled = true;
    const semula = pasangan.map(g => ({ id:g.id, status:g.status, posted_date:g.posted_date }));
    try{
      for(const g of pasangan){
        g.status = 'Posted';
        g.date = apv.date;
        g.approved_date = apv.date;
        g.approver_name = apv.name;
        g.approver_id = apv.user.id;
        g.posted_date = apv.date;
        g.posted_by = apv.name;
        g.reject_reason = null;
        await apiGjSave(g);
      }
      box.close();
      toast(`Jurnal koreksi disetujui oleh ${apv.name} — masuk Buku Besar`);
      if(document.querySelector('#gjBody')) drawGeneralJournal();
    }catch(err){
      pasangan.forEach(g => { const s = semula.find(x => x.id === g.id); if(s) Object.assign(g, s); });
      ev.target.disabled = false; Swal.fire(err.message);
    }
  });
}

/* ------------------------------------------------------------
   Titik masuk tunggal dari seluruh menu jurnal.
   Menentukan langkah berikutnya menurut keadaan koreksi.
   ------------------------------------------------------------ */
function mulaiKoreksi(asal){
  if(!asal || !asal.no) return;
  const grupAktif = koreksiOf(asal.no)
    .filter(g => g.status === 'Draft' || g.status === 'Diajukan')
    .map(g => g.correction_group)[0];
  if(!grupAktif) return openKoreksiForm(asal, null);
  const contoh = (S.data.general_journals || []).find(g => g.correction_group === grupAktif);
  if(contoh.status === 'Diajukan') return openKoreksiApprove(grupAktif);
  /* Masih draft: tawarkan lanjut mengajukan atau membetulkan drafnya */
  Swal.fire({icon:'question', title:'Draft Koreksi Sudah Ada',
    html:`Jurnal <b>${esc(asal.no)}</b> sudah memiliki draft koreksi yang belum diajukan.`,
    showCancelButton:true, confirmButtonText:'Ajukan Usulan', cancelButtonText:'Ubah Draft'})
    .then(r => r.isConfirmed ? openKoreksiSubmit(grupAktif) : openKoreksiForm(asal, grupAktif));
}

/* Label status koreksi untuk ditampilkan pada baris jurnal asal */
function chipKoreksi(refAsal){
  if(sudahDikoreksi(refAsal)) return '<span class="chip" style="background:#EADCFB;color:#5B21B6;font-size:10px">Dikoreksi</span>';
  const g = koreksiOf(refAsal).find(x => x.status === 'Diajukan');
  if(g) return '<span class="chip" style="background:#FFE9C7;color:#B07800;font-size:10px">Usulan Koreksi</span>';
  const d = koreksiOf(refAsal).find(x => x.status === 'Draft');
  if(d) return '<span class="chip flat" style="font-size:10px">Draft Koreksi</span>';
  return '';
}
