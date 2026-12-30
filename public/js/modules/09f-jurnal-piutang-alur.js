/* ============================================================
   ALUR JURNAL PIUTANG (Draft -> Ajukan Approval -> Posted)
   Dibuat dari invoice penagihan berstatus Approved.
   Debit = akun Piutang/Bank, Kredit = akun Pendapatan (dari CoA).
   CATATAN: posting Jurnal Piutang TIDAK menambah realisasi anggaran,
   karena ini baru penagihan — uang belum diterima. Realisasi anggaran
   baru bertambah pada saat pelunasan (Terima Pelunasan).
   ============================================================ */
const pjList        = () => S.data.receivable_journals || (S.data.receivable_journals = []);
const pjById        = id => pjList().find(j=>j.id===+id);
const pjByInvoice   = id => pjList().find(j=>j.invoice_id===+id && j.status!=='Ditolak');
const invoiceById   = id => (S.data.ar_invoices||[]).find(r=>r.id===+id);
const deptOfInvoice = inv => (inv ? (inv.department || (inv.code?actDept(inv.code):null)) : null) || null;
const pjNo          = inv => 'AR-'+(inv.number||inv.id);

/* ---------- Buat Draft Jurnal Piutang (modal) ---------- */
function openReceivableJournalForm(inv){
  if(!inv) return;
  if(!hasPerm('manage_receipt') && !hasPerm('post_receipt_journal') && !hasPerm('manage_journal')){ Swal.fire('Anda tidak memiliki izin untuk membuat draft jurnal piutang.'); return; }
  if(inv.status!=='Approved'){ toast('Draft jurnal piutang dibuat dari invoice yang sudah disetujui (Approved)'); return; }
  const lama = pjByInvoice(inv.id);                       // draft yang sudah ada (bila ada)
  if(lama && lama.status!=='Draft'){
    toast('Jurnal piutang untuk invoice ini sudah diajukan/diposting'); location.hash='#/jurnal-piutang'; return; }
  const ubah = !!lama;                                    // mode ubah draft
  const no = lama ? lama.no : pjNo(inv), amt = +inv.amount;
  let debitCode = lama ? lama.debit : (inv.receivable_acc || inv.bank);
  let debitName = (coaByCode(debitCode)||{}).name||'';
  const acctOpts = coaPickList().map(a=>`<option value="${esc(a.code+' - '+a.name)}"></option>`).join('');
  /* Tanggal jurnal mengikuti Tanggal Disetujui invoice, tetap dapat diubah */
  const tglAwal = lama ? lama.date : (inv.approved_date || inv.date);
  let creditRows = lama && lama.lines
    ? lama.lines.filter(l=>l.side==='K').map(l=>({code:l.code, amount:+l.amount}))
    : [{code: inv.budget_acc||'', amount: amt}];
  if(!creditRows.length) creditRows = [{code:'', amount:amt}];
  const box = modal(`
    <div class="modal" role="dialog" aria-modal="true" aria-label="Buat draft jurnal piutang" style="max-width:880px">
      <div class="modal-head">
        <div class="avatar-l" style="font-size:11px">JP</div>
        <div><h2>${ubah?'Ubah Draft Jurnal Piutang':'Buat Draft Jurnal Piutang'}</h2></div>
        <button class="modal-x" aria-label="Tutup">✕</button>
      </div>
      <div class="modal-body">
        <div class="form-grid" style="grid-template-columns:1fr 1fr; gap:14px 18px">
          <div class="f-item"><label>No. Jurnal</label><input value="${esc(no)}" readonly style="background:#F3F5F9"></div>
          <div class="f-item"><label>Tanggal Jurnal</label>
            <input type="date" id="pjDate" value="${esc(jrClamp(tglAwal, inv.approved_date))}" ${jrMin(inv.approved_date)}>
            ${jrHint(inv.approved_date)}</div>
          <div class="f-item"><label>Akun Debit (Piutang)</label>
            <input id="pjDebit" list="pjCoaList" value="${esc(debitCode?debitCode+' - '+debitName:'')}" placeholder="Cari akun debit (piutang/bank)…" autocomplete="off">
            <div class="f-hint">Dapat dipilih / di-search dari Chart of Accounts.</div></div>
          <div class="f-item"><label>Nominal Penagihan</label><input value="${esc(fmtRp(amt))}" readonly style="background:#F3F5F9"></div>
        </div>
        <div style="font-size:11px;letter-spacing:.06em;color:var(--muted);text-transform:uppercase;margin:18px 0 6px">Entri Jurnal</div>
        <div class="table-wrap"><table class="data"><thead><tr>
          <th>Kode Akun</th><th>Nama Akun</th><th style="text-align:center">Posisi</th>
          <th style="text-align:right">Debet (Rp)</th><th style="text-align:right">Kredit (Rp)</th><th style="width:44px;text-align:center">Aksi</th>
        </tr></thead><tbody id="pjLines"></tbody>
        <tfoot><tr class="bud-total"><td colspan="2"></td><td style="text-align:right;font-weight:800">TOTAL</td>
          <td style="text-align:right;font-weight:800;color:var(--blue-600)" id="pjTotD"></td>
          <td style="text-align:right;font-weight:800" id="pjTotK"></td><td></td></tr></tfoot>
        </table></div>
        <datalist id="pjCoaList">${acctOpts}</datalist>
        <button class="btn btn-ghost btn-sm" id="pjAddK" style="margin-top:12px">+ Tambah Baris Kredit</button>
        <div class="f-item" style="margin-top:16px"><label>Keterangan Jurnal</label>
          <textarea id="pjDesc" rows="2">${esc((lama&&lama.desc) || inv.desc || ('Piutang penagihan invoice '+inv.number))}</textarea></div>
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" id="pjXls" title="Export draft jurnal ke Excel (ExcelJS, dengan logo)">${IC.download} Excel</button>
        <button class="btn btn-ghost" id="pjPdf" title="Export draft jurnal ke PDF">${IC.download} PDF</button>
        <span style="flex:1"></span>
        <button class="btn btn-ghost" id="pjCancel">Batal</button>
        <button class="btn btn-blue" id="pjSave" ${(!hasPerm('manage_receipt')&&!hasPerm('post_receipt_journal')&&!hasPerm('manage_journal'))?'disabled':''}>${ubah?'Simpan Perubahan':'Buat Draft Jurnal'}</button>
      </div>
    </div>`);
  function refreshTot(){
    const totK = creditRows.reduce((s,c)=>s+(+c.amount||0),0);
    box.el.querySelector('#pjTotD').textContent = fmtRp(amt);
    const k = box.el.querySelector('#pjTotK');
    k.textContent = fmtRp(totK); k.style.color = totK===amt ? '#0E8A60' : '#C82C2C';
  }
  function draw(){
    const body = box.el.querySelector('#pjLines');
    body.innerHTML = `
      <tr>
        <td style="font-weight:700;color:var(--blue-600)">${esc(debitCode)}</td>
        <td>${esc(debitName)}</td>
        <td style="text-align:center"><span class="chip" style="background:#E7E9FB;color:#3F51C0">Debit</span></td>
        <td style="text-align:right;font-weight:700;color:var(--blue-600)">${fmtRp(amt)}</td>
        <td style="text-align:right;color:var(--muted)">-</td><td></td>
      </tr>` + creditRows.map((cr,i)=>`
      <tr>
        <td style="font-weight:700;color:#0E8A60">${cr.code?esc(cr.code):'-'}</td>
        <td><input class="pjK-acc" data-i="${i}" list="pjCoaList" placeholder="Cari akun kredit…" value="${esc(cr.code?cr.code+' - '+((coaByCode(cr.code)||{}).name||''):'')}" autocomplete="off" style="width:100%"></td>
        <td style="text-align:center"><span class="chip up">Kredit</span></td>
        <td style="text-align:right;color:var(--muted)">-</td>
        <td style="text-align:right"><input class="pjK-amt" data-i="${i}" type="text" inputmode="numeric" value="${fmtN(cr.amount||0)}" style="width:130px;text-align:right"></td>
        <td style="text-align:center">${creditRows.length>1?`<button class="icon-btn danger pjK-del" data-i="${i}" title="Hapus baris">${IC.trash}</button>`:''}</td>
      </tr>`).join('');
    box.el.querySelectorAll('.pjK-acc').forEach(inp=>inp.addEventListener('change', e=>{
      const i=+e.target.dataset.i, code=parseCoa(e.target.value);
      creditRows[i].code = code || ''; draw();
    }));
    box.el.querySelectorAll('.pjK-amt').forEach(inp=>inp.addEventListener('input', e=>{
      const i=+e.target.dataset.i; creditRows[i].amount = +String(e.target.value).replace(/[^0-9]/g,'')||0; refreshTot();
    }));
    box.el.querySelectorAll('.pjK-del').forEach(b=>b.addEventListener('click', ()=>{ creditRows.splice(+b.dataset.i,1); draw(); }));
    refreshTot();
  }
  draw();
  box.el.querySelector('#pjDebit').addEventListener('change', e=>{
    const code = parseCoa(e.target.value);
    if(code && coaByCode(code)){ debitCode = code; debitName = (coaByCode(code)||{}).name||''; }
    e.target.value = debitCode ? debitCode+' - '+debitName : '';
    draw();   // baris debit di Entri Jurnal ikut ter-update
  });
  const draftObj = () => {
    const date = box.el.querySelector('#pjDate').value || inv.date;
    const desc = box.el.querySelector('#pjDesc').value.trim();
    const credits = creditRows.filter(c=>c.code && coaByCode(c.code));
    return { no, date, amount:amt, desc, kind:'Piutang', invoice_id:inv.id,
      debit:debitCode, credit:credits[0]&&credits[0].code,
      lines:[{code:debitCode, side:'D', amount:amt}, ...credits.map(c=>({code:c.code, side:'K', amount:+c.amount}))] };
  };
  box.el.querySelector('#pjPdf').addEventListener('click', ()=>exportReceivableJournalDetailPdf(draftObj()));
  box.el.querySelector('#pjXls').addEventListener('click', ()=>exportReceivableJournalXlsEJ(draftObj()));
  box.el.querySelector('#pjAddK').addEventListener('click', ()=>{ creditRows.push({code:'',amount:0}); draw(); });
  box.el.querySelector('#pjCancel').addEventListener('click', box.close);
  box.el.querySelector('#pjSave').addEventListener('click', ()=>{
    const date = box.el.querySelector('#pjDate').value || inv.date;
    if(!guardJournalAfterApproval(date, inv.approved_date, 'jurnal piutang')) return;
    const desc = box.el.querySelector('#pjDesc').value.trim();
    if(!debitCode || !coaByCode(debitCode)){ Swal.fire('Pilih Akun Debit (Piutang) dari Chart of Accounts.'); return; }
    const credits = creditRows.filter(c=>c.code && coaByCode(c.code));
    if(!credits.length){ Swal.fire('Pilih minimal satu akun kredit (pendapatan) dari Chart of Accounts.'); return; }
    const totK = credits.reduce((s,c)=>s+(+c.amount||0),0);
    if(totK!==amt){ Swal.fire(`Total Kredit (${fmtRp(totK)}) harus sama dengan Nominal Penagihan (${fmtRp(amt)}).`); return; }
    const baris = [{code:debitCode, side:'D', amount:amt}, ...credits.map(c=>({code:c.code, side:'K', amount:+c.amount}))];
    if(ubah){
      Object.assign(lama, {date, debit:debitCode, credit:credits[0].code, amount:amt, desc,
        lines:baris, status:'Draft', approvers:[]});
    } else {
      pjList().push({ id: Math.max(0,...pjList().map(j=>j.id||0))+1, no, invoice_id:inv.id, kind:'Piutang',
        date, debit:debitCode, credit:credits[0].code, amount:amt, desc,
        lines:baris, status:'Draft', approvers:[], created:isoToday() });
    }
    box.close(); toast(ubah?'Draft jurnal piutang diperbarui':'Draft jurnal piutang dibuat — masuk ke menu Jurnal Piutang');
    if($('#invBody')) drawArInvoices();
    location.hash='#/jurnal-piutang';
  });
}
