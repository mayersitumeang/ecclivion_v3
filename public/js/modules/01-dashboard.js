/* Ecclivion — 01-dashboard.js
   Dashboard
   Bagian dari app.js yang dipecah per modul. Urutan pemuatan
   ditentukan di index.html dan tidak boleh diubah. */
"use strict";
/* ============================================================
   DASHBOARD
   ============================================================ */
const SLICERS = [
  {key:'status', label:'Status',        get:m=>m.status,   opts:m=>memberStatusOptions()},
  {key:'gender', label:'Gender',        get:m=>m.gender,   opts:null},
  {key:'age',    label:'Kelompok Usia', get:m=>m.ageGroup, opts:()=>AGE_GROUPS},
  {key:'edu',    label:'Pendidikan',    get:m=>m.eduGroup, opts:()=>EDU_ORDER.filter(e=>S.members.some(m=>m.eduGroup===e))},
  {key:'ethnic', label:'Suku',          get:m=>m.ethnic,   opts:null}
];

function slicerOptions(sl){
  if (sl.opts){ const o = sl.opts(); if(o) return o; }
  const cnt = new Map();
  S.members.forEach(m=>{ const v=sl.get(m); if(v) cnt.set(v,(cnt.get(v)||0)+1); });
  return [...cnt.keys()].sort((a,b)=> (cnt.get(b)-cnt.get(a)) || a.localeCompare(b));
}

function filteredMembers(){
  return S.members.filter(m=>{
    for(const sl of SLICERS){
      const sel = S.filters[sl.key];
      if(sel.size && !sel.has(sl.get(m))) return false;
    }
    return true;
  });
}

function renderDashboard(){
  const canViewAnalytics = hasPerm('synod_stats') || hasPerm('classist_stats');
  if (canViewAnalytics) {
    renderAnalyticsDashboard();
  } else {
    renderMemberDashboard();
  }
}

function renderMemberDashboard(){
  const el = $('#content');
  el.innerHTML = `
    <div class="slicer-bar" id="slicerBar" role="group" aria-label="Filter dashboard"></div>
    <div class="kpi-grid" id="kpiGrid"></div>
    <div class="chart-grid">
      <div class="card span-8">
        <h3>Pertumbuhan Anggota</h3>
        <div class="card-sub">Anggota baru per tahun dan total kumulatif berdasarkan tanggal menjadi anggota</div>
        <div class="chart-box tall"><canvas id="chGrowth" aria-label="Grafik pertumbuhan anggota"></canvas></div>
      </div>
      <div class="card span-4">
        <h3>Komposisi Gender</h3>
        <div class="card-sub">Proporsi pria dan wanita</div>
        <div class="chart-box tall"><canvas id="chGender" aria-label="Grafik komposisi gender"></canvas></div>
      </div>
      <div class="card span-4">
        <h3>Kelompok Usia</h3>
        <div class="card-sub">Distribusi usia per gender (anggota hidup)</div>
        <div class="chart-box"><canvas id="chAge" aria-label="Grafik kelompok usia"></canvas></div>
      </div>
      <div class="card span-4">
        <h3>Tingkat Pendidikan</h3>
        <div class="card-sub">Pendidikan terakhir anggota</div>
        <div class="chart-box"><canvas id="chEdu" aria-label="Grafik tingkat pendidikan"></canvas></div>
      </div>
      <div class="card span-4">
        <h3>Latar Belakang Suku</h3>
        <div class="card-sub">8 kelompok suku terbesar</div>
        <div class="chart-box"><canvas id="chEthnic" aria-label="Grafik latar belakang suku"></canvas></div>
      </div>
    </div>`;
  renderSlicerBar();
  refreshDashboard();
}

function getFilteredAnalyticsMembers(synodName, klasisName, churchName) {
  let churches = S.data.churches || [];

  /* Sinode → filter klasis dulu, lalu filter gereja dari klasis tsb */
  if (synodName) {
    const validKlasisNames = new Set(
      (S.data.klasis || []).filter(k => k.synod === synodName).map(k => k.name)
    );
    churches = churches.filter(c => validKlasisNames.has(c.klasis));
  }

  /* Klasis → filter gereja dari klasis terpilih */
  if (klasisName) {
    churches = churches.filter(c => c.klasis === klasisName);
  }

  /* Gereja spesifik */
  if (churchName) {
    churches = churches.filter(c => c.name === churchName);
  }

  /* Members: m.church adalah string nama gereja (dari name_of_church) */
  const validChurchNames = new Set(churches.map(c => c.name));

  const filteredMembers = (synodName || klasisName || churchName)
    ? S.members.filter(m => m.church && validChurchNames.has(m.church))
    : S.members.slice(); // no filter → all members

  return { members: filteredMembers, churches };
}

function updateKlasisOptions(synodName) {
  const klasisSel = $('#anKlasis');
  if (!klasisSel) return;
  let list = S.data.klasis || [];
  if (synodName) list = list.filter(k => k.synod === synodName);
  const cur = klasisSel.value;
  klasisSel.innerHTML = '<option value="">Semua Klasis</option>' +
    list.map(k => `<option value="${esc(k.name)}" ${cur===k.name?'selected':''}>${esc(k.name)}</option>`).join('');
}

function updateChurchOptions(synodName, klasisName) {
  const churchSel = $('#anChurch');
  if (!churchSel) return;
  let list = S.data.churches || [];
  if (synodName) {
    const validKlasisNames = new Set((S.data.klasis || []).filter(k => k.synod === synodName).map(k => k.name));
    list = list.filter(c => validKlasisNames.has(c.klasis));
  }
  if (klasisName) list = list.filter(c => c.klasis === klasisName);
  const cur = churchSel.value;
  churchSel.innerHTML = '<option value="">Semua Gereja</option>' +
    list.map(c => `<option value="${esc(c.name)}" ${cur===c.name?'selected':''}>${esc(c.name)}</option>`).join('');
}

function renderAnalyticsDashboard() {
  const el = $('#content');
  const synods = S.data.synods || [];
  const klasis = S.data.klasis || [];
  const churches = S.data.churches || [];
  const userName = authName();

  el.innerHTML = `
    <!-- Banner Header -->
    <div class="card analytics-banner" style="background:#fff; border-radius:12px; padding:24px; margin-bottom:20px; border:1px solid #E2E8F0; box-shadow:0 1px 3px rgba(0,0,0,0.04);">
      <div style="font-size:13px; color:#64748B; font-weight:600; margin-bottom:8px;">Dashboard - Analytics</div>
      <h1 style="font-size:24px; font-weight:800; color:#0F172A; margin:0 0 4px 0;">Selamat Datang ${esc(userName)}!!</h1>
      <p style="color:#64748B; margin:0 0 16px 0; font-size:14px;">Ecclivion, Church Finance &amp; Management</p>
      <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center">
        <button class="btn btn-ghost" id="bannerReportBtn" style="border:1px solid #CBD5E1; color:#0284C7; font-weight:600; padding:8px 18px; border-radius:6px;">Lihat Laporan</button>
        <span style="flex:1"></span>
        <button class="btn btn-ghost btn-sm" id="anPdf" title="Unduh dashboard analytics sebagai PDF (KPI + seluruh grafik)">${IC.download} PDF</button>
        <button class="btn btn-ghost btn-sm" id="anXls" title="Unduh data dashboard analytics sebagai Excel">${IC.download} Excel</button>
      </div>
    </div>

    <!-- Filter Bar (1 Row) -->
    <div class="card analytics-filter" style="background:#fff; border-radius:12px; padding:18px 24px; margin-bottom:20px; border:1px solid #E2E8F0; box-shadow:0 1px 3px rgba(0,0,0,0.04);">
      <div style="display:flex; flex-direction:row; align-items:flex-end; gap:16px; flex-wrap:nowrap; width:100%;">
        <div class="f-item" style="flex:1; min-width:0;">
          <label for="anSynod" style="font-size:12px; font-weight:600; color:#475569; margin-bottom:6px; display:block; white-space:nowrap;">Sinode</label>
          <select id="anSynod" style="width:100%; padding:9px 12px; border:1px solid #CBD5E1; border-radius:8px; font-size:14px; background:#fff; height:40px;">
            <option value="">Semua Sinode</option>
            ${synods.map(s => `<option value="${esc(s.name)}">${esc(s.name)}</option>`).join('')}
          </select>
        </div>
        <div class="f-item" style="flex:1; min-width:0;">
          <label for="anKlasis" style="font-size:12px; font-weight:600; color:#475569; margin-bottom:6px; display:block; white-space:nowrap;">Klasis</label>
          <select id="anKlasis" style="width:100%; padding:9px 12px; border:1px solid #CBD5E1; border-radius:8px; font-size:14px; background:#fff; height:40px;">
            <option value="">Semua Klasis</option>
            ${klasis.map(k => `<option value="${esc(k.name)}">${esc(k.name)}</option>`).join('')}
          </select>
        </div>
        <div class="f-item" style="flex:1; min-width:0;">
          <label for="anChurch" style="font-size:12px; font-weight:600; color:#475569; margin-bottom:6px; display:block; white-space:nowrap;">Gereja</label>
          <select id="anChurch" style="width:100%; padding:9px 12px; border:1px solid #CBD5E1; border-radius:8px; font-size:14px; background:#fff; height:40px;">
            <option value="">Semua Gereja</option>
            ${churches.map(c => `<option value="${esc(c.name)}">${esc(c.name)}</option>`).join('')}
          </select>
        </div>
        <button class="btn btn-primary" id="anFilterBtn" style="background:#0284C7; color:#fff; padding:0 24px; font-weight:600; border-radius:8px; border:none; height:40px; cursor:pointer; white-space:nowrap;">Filter</button>
        <button class="btn btn-ghost" id="anResetBtn" style="border:1px solid #CBD5E1; padding:0 18px; border-radius:8px; height:40px; cursor:pointer; white-space:nowrap;">Reset</button>
      </div>
    </div>

    <!-- Charts Container -->
    <div class="analytics-charts" style="display:flex; flex-direction:column; gap:20px;">
      <!-- Chart 1: Tren History Anggota Gereja -->
      <div class="card" style="background:#fff; border-radius:12px; padding:24px; border:2px solid #38BDF8; box-shadow:0 2px 4px rgba(0,0,0,0.04);">
        <h3 style="margin:0 0 16px 0; font-size:16px; font-weight:700; color:#0F172A; display:flex; align-items:center; gap:8px;">
          <span style="color:#0284C7;">📈</span> Tren History Anggota Gereja
        </h3>
        <div class="chart-box" style="height:360px; position:relative;">
          <canvas id="chHistory" aria-label="Grafik Tren History Anggota Gereja"></canvas>
        </div>
      </div>

      <!-- Grid for Chart 2, 3, 4 -->
      <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap:20px;">
        <div class="card" style="background:#fff; border-radius:12px; padding:20px; border:1px solid #E2E8F0;">
          <h3 style="margin:0 0 14px 0; font-size:15px; font-weight:700; color:#0F172A;">🏛️ Rekapitulasi Jemaat per Klasis &amp; Gereja</h3>
          <div class="chart-box" style="height:280px; position:relative;">
            <canvas id="chKlasisDist" aria-label="Grafik rekapitulasi jemaat per klasis"></canvas>
          </div>
        </div>

        <div class="card" style="background:#fff; border-radius:12px; padding:20px; border:1px solid #E2E8F0;">
          <h3 style="margin:0 0 14px 0; font-size:15px; font-weight:700; color:#0F172A;">📊 Distribusi Status Jemaat</h3>
          <div class="chart-box" style="height:280px; position:relative;">
            <canvas id="chStatusDist" aria-label="Grafik distribusi status jemaat"></canvas>
          </div>
        </div>

        <div class="card" style="background:#fff; border-radius:12px; padding:20px; border:1px solid #E2E8F0;">
          <h3 style="margin:0 0 4px 0; font-size:15px; font-weight:700; color:#0F172A;">👥 Komposisi Pria &amp; Wanita Anggota Gereja</h3>
          <div id="chGenderInfo" style="font-size:12px; color:#475569; margin-bottom:10px"></div>
          <div class="chart-box" style="height:280px; position:relative;">
            <canvas id="chDemoGender" aria-label="Grafik komposisi pria dan wanita anggota gereja"></canvas>
          </div>
        </div>
      </div>
    </div>
  `;

  $('#bannerReportBtn')?.addEventListener('click', () => { location.hash = '#/sentral-laporan'; });
  $('#anPdf')?.addEventListener('click', exportAnalyticsPdf);
  $('#anXls')?.addEventListener('click', exportAnalyticsExcel);

  const synodSel = $('#anSynod');
  const klasisSel = $('#anKlasis');
  const churchSel = $('#anChurch');

  synodSel?.addEventListener('change', () => {
    const sName = synodSel.value;
    updateKlasisOptions(sName);
    klasisSel.value = '';
    updateChurchOptions(sName, '');
    churchSel.value = '';
    refreshAnalyticsCharts(synodSel.value, klasisSel.value, churchSel.value);
  });

  klasisSel?.addEventListener('change', () => {
    updateChurchOptions(synodSel.value, klasisSel.value);
    churchSel.value = '';
    refreshAnalyticsCharts(synodSel.value, klasisSel.value, churchSel.value);
  });

  churchSel?.addEventListener('change', () => {
    refreshAnalyticsCharts(synodSel.value, klasisSel.value, churchSel.value);
  });

  $('#anFilterBtn')?.addEventListener('click', () => {
    refreshAnalyticsCharts(synodSel.value, klasisSel.value, churchSel.value);
  });

  $('#anResetBtn')?.addEventListener('click', () => {
    synodSel.value = '';
    updateKlasisOptions('');
    klasisSel.value = '';
    updateChurchOptions('', '');
    churchSel.value = '';
    refreshAnalyticsCharts('', '', '');
  });

  refreshAnalyticsCharts('', '', '');
}

function refreshAnalyticsCharts(synodName, klasisName, churchName) {
  if (typeof Chart === 'undefined') return;

  const { members: ms, churches: chs } = getFilteredAnalyticsMembers(synodName, klasisName, churchName);

  /* ── Chart 1: Tren History ──
     Sumber data utama: S.members (filtered) yang punya tanggal baptism / sidi.
     Fallback ke churches aggregat (bapt_m/f, sidi_m/f) hanya jika TIDAK ADA member sama sekali. */
  const hasMemberData = ms.length > 0;
  const years = [2022, 2023, 2024, 2025, 2026];

  const historyData = years.map(y => {
    const yStr = String(y);
    if (hasMemberData) {
      return {
        year: y,
        bPria:   ms.filter(m => m.gender === 'Pria'   && m.baptism && String(m.baptism) <= `${yStr}-12-31`).length,
        bWanita: ms.filter(m => m.gender === 'Wanita' && m.baptism && String(m.baptism) <= `${yStr}-12-31`).length,
        sPria:   ms.filter(m => m.gender === 'Pria'   && m.sidi    && String(m.sidi) <= `${yStr}-12-31`).length,
        sWanita: ms.filter(m => m.gender === 'Wanita' && m.sidi    && String(m.sidi) <= `${yStr}-12-31`).length,
        tot:     ms.filter(m => !m.joined || String(m.joined) <= `${yStr}-12-31`).length,
      };
    }
    /* Fallback: no member records → use church aggregate for that year from stats_yearly, or fallback to flat if current year */
    const isCurrent = y === new Date().getFullYear();
    let bp=0, bw=0, sp=0, sw=0;
    chs.forEach(c => {
      const sy = (c.stats_yearly || []).find(s => parseInt(s.year, 10) === y);
      if (sy) {
        bp += +sy.bapt_m || 0; bw += +sy.bapt_f || 0;
        sp += +sy.sidi_m || 0; sw += +sy.sidi_f || 0;
      } else if (isCurrent) {
        bp += +c.bapt_m || 0; bw += +c.bapt_f || 0;
        sp += +c.sidi_m || 0; sw += +c.sidi_f || 0;
      }
    });
    return {
      year: y,
      bPria: bp, bWanita: bw, sPria: sp, sWanita: sw,
      tot: bp + bw + sp + sw,
    };
  });

  /* Garis lebih tepat untuk tren antarwaktu daripada batang */
  const garis = (label, data, warna) => ({
    label, data, borderColor: warna, backgroundColor: warna,
    borderWidth: 2.4, tension: 0.32, fill: false,
    pointRadius: 3.5, pointHoverRadius: 5.5,
    pointBackgroundColor: '#fff', pointBorderColor: warna, pointBorderWidth: 2
  });
  mk('chHistory', {
    type: 'line',
    data: {
      labels: years.map(String),
      datasets: [
        garis('Baptisan Pria',   historyData.map(d => d.bPria),   '#60A5FA'),
        garis('Baptisan Wanita', historyData.map(d => d.bWanita), '#C084FC'),
        garis('Sidi Pria',       historyData.map(d => d.sPria),   '#2DD4BF'),
        garis('Sidi Wanita',     historyData.map(d => d.sWanita), '#FB923C'),
        Object.assign(garis('Total Anggota', historyData.map(d => d.tot), '#64748B'),
          { borderWidth: 3, borderDash: [] })
      ]
    },
    options: baseOpts({
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { position: 'bottom', labels: { boxWidth: 12, usePointStyle: true, pointStyle: 'line',
          font: { size: 12, weight: '600' } } },
        tooltip: { mode: 'index', intersect: false }
      },
      scales: {
        x: { grid: { display: false } },
        y: { beginAtZero: true, grid: { color: C.line } }
      }
    })
  });

  /* ── Chart 2: Rekapitulasi Jemaat per Klasis & Gereja ──
     Jika klasis terpilih → breakdown per gereja dalam klasis itu.
     Jika sinode terpilih → breakdown per klasis dalam sinode itu.
     Default → breakdown per klasis. */
  let labels2 = [], counts2 = [];

  // helper: hitung jemaat terdaftar per gereja name, fallback ke aggregate di churches table
  const countForChurch = (cName, churchObj) => {
    const mCount = ms.filter(m => m.church === cName).length;
    if (mCount > 0) return mCount;
    if (churchObj) return (churchObj.bapt_m||0) + (churchObj.bapt_f||0) + (churchObj.sidi_m||0) + (churchObj.sidi_f||0);
    return 0;
  };

  if (klasisName || churchName) {
    /* breakdown per gereja */
    labels2 = chs.map(c => c.name);
    counts2 = chs.map(c => countForChurch(c.name, c));
  } else if (synodName) {
    /* breakdown per klasis dalam sinode */
    const listKlasis = (S.data.klasis || []).filter(k => k.synod === synodName);
    labels2 = listKlasis.map(k => k.name);
    counts2 = listKlasis.map(k => {
      const kChurches = (S.data.churches || []).filter(c => c.klasis === k.name);
      const kChurchNames = new Set(kChurches.map(c => c.name));
      const mCount = ms.filter(m => m.church && kChurchNames.has(m.church)).length;
      if (mCount > 0) return mCount;
      return kChurches.reduce((s, c) => s + (c.bapt_m||0) + (c.bapt_f||0) + (c.sidi_m||0) + (c.sidi_f||0), 0);
    });
  } else {
    /* breakdown per klasis (semua) */
    const allKlasis = S.data.klasis || [];
    labels2 = allKlasis.map(k => k.name);
    counts2 = allKlasis.map(k => {
      const kChurches = (S.data.churches || []).filter(c => c.klasis === k.name);
      const kChurchNames = new Set(kChurches.map(c => c.name));
      const mCount = ms.filter(m => m.church && kChurchNames.has(m.church)).length;
      if (mCount > 0) return mCount;
      return kChurches.reduce((s, c) => s + (c.bapt_m||0) + (c.bapt_f||0) + (c.sidi_m||0) + (c.sidi_f||0), 0);
    });
  }

  mk('chKlasisDist', {
    type: 'bar',
    data: {
      labels: labels2.length ? labels2 : ['Belum ada data'],
      datasets: [{
        label: 'Jumlah Jemaat',
        data: counts2.length ? counts2 : [0],
        backgroundColor: '#0284C7',
        borderRadius: 6
      }]
    },
    options: baseOpts({
      plugins: { legend: { display: false } },
      scales: { x: { grid: { display: false } }, y: { beginAtZero: true } }
    })
  });

  /* ── Chart 3: Distribusi Status Jemaat ──
     Sumber: m.status dari member yang sudah difilter */
  const statusMap = new Map();
  if (ms.length > 0) {
    ms.forEach(m => {
      const st = m.status || 'Aktif';
      statusMap.set(st, (statusMap.get(st) || 0) + 1);
    });
  } else if (chs.length > 0) {
    /* Fallback ke aggregate gereja: sidi vs baptis */
    const totalSidi = chs.reduce((s, c) => s + (c.sidi_m || 0) + (c.sidi_f || 0), 0);
    const totalBapt = chs.reduce((s, c) => s + (c.bapt_m || 0) + (c.bapt_f || 0), 0);
    if (totalSidi) statusMap.set('Anggota Sidi', totalSidi);
    if (totalBapt) statusMap.set('Anggota Baptis', totalBapt);
  }
  const stLabels = [...statusMap.keys()];
  const stCounts = stLabels.map(l => statusMap.get(l));

  mk('chStatusDist', {
    type: 'doughnut',
    data: {
      labels: stLabels.length ? stLabels : ['Belum ada data'],
      datasets: [{
        data: stCounts.length ? stCounts : [1],
        backgroundColor: ['#0284C7', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#64748B'],
        borderWidth: 2,
        borderColor: '#ffffff'
      }]
    },
    options: baseOpts({
      cutout: '60%',
      plugins: { legend: { position: 'bottom' } }
    })
  });

  /* ── Chart 4: Komposisi Pria & Wanita Anggota Gereja ──
     Menu Database Gereja tidak menyimpan usia jemaat, sehingga komposisi
     kelompok usia sebelumnya hanya berupa taksiran persentase yang tidak
     berdasar. Digantikan komposisi jenis kelamin yang datanya memang ada:
     dari data anggota bila tersedia, selain itu dari rekap gereja
     (baptis + sidi, pria dan wanita). */
  let priaCount = ms.filter(m => m.gender === 'Pria').length;
  let wanitaCount = ms.filter(m => m.gender === 'Wanita').length;
  let sumberGender = 'Data Anggota';
  if (priaCount + wanitaCount === 0) {
    chs.forEach(c => {
      priaCount   += (+c.bapt_m || 0) + (+c.sidi_m || 0);
      wanitaCount += (+c.bapt_f || 0) + (+c.sidi_f || 0);
    });
    sumberGender = 'Rekap Gereja';
  }
  const totalGender = priaCount + wanitaCount;
  const pctG = n => totalGender ? Math.round(n / totalGender * 100) : 0;

  const infoGender = document.querySelector('#chGenderInfo');
  if (infoGender) {
    infoGender.innerHTML = totalGender
      ? `Total <b>${fmtN(totalGender)}</b> jemaat · Pria <b>${fmtN(priaCount)}</b> (${pctG(priaCount)}%)
         · Wanita <b>${fmtN(wanitaCount)}</b> (${pctG(wanitaCount)}%)
         <span class="muted">· sumber: ${sumberGender}</span>`
      : '<span class="muted">Belum ada data jemaat pada filter ini.</span>';
  }

  mk('chDemoGender', {
    type: 'bar',
    data: {
      labels: ['Pria', 'Wanita'],
      datasets: [{
        label: 'Jumlah Jemaat',
        data: [priaCount, wanitaCount],
        backgroundColor: ['#2563EB', '#EC4899'],
        borderRadius: 6,
        maxBarThickness: 64
      }]
    },
    options: baseOpts({
      indexAxis: 'y',
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: c => ` ${fmtN(c.parsed.x)} jemaat (${pctG(c.parsed.x)}%)` } }
      },
      scales: { x: { beginAtZero: true }, y: { grid: { display: false } } }
    })
  });
}

function renderSlicerBar(){
  const bar = $('#slicerBar');
  const activeCnt = SLICERS.reduce((n,sl)=>n+S.filters[sl.key].size,0);
  bar.innerHTML = `
    <span class="slicer-title">${IC.filter} Slicer</span>
    ${SLICERS.map(sl=>{
      const n = S.filters[sl.key].size;
      return `<div class="slicer" data-key="${sl.key}">
        <button class="slicer-btn ${n?'on':''}" aria-haspopup="listbox" aria-expanded="${S.openSlicer===sl.key}">
          ${esc(sl.label)} ${n?`<span class="cnt">${n}</span>`:''} ${IC.chev}
        </button>
      </div>`;
    }).join('')}
    <button class="slicer-reset" id="resetFilters" ${activeCnt?'':'disabled style="opacity:.45;cursor:default"'}>${IC.reset} Reset filter</button>
    <span class="bar-spacer"></span>
    <button class="btn btn-ghost btn-sm" id="dashPdf" title="Unduh dashboard sebagai PDF (KPI + seluruh grafik)">${IC.download} PDF</button>
    <button class="btn btn-ghost btn-sm" id="dashXls" title="Unduh data dashboard sebagai Excel (KPI + tabel tiap grafik)">${IC.download} Excel</button>
    ${activeCnt?`<div class="filter-note">Menampilkan <b>${fmtN(filteredMembers().length)}</b> dari ${fmtN(S.members.length)} anggota sesuai filter aktif.</div>`:''}
  `;
  $('#dashPdf').addEventListener('click', exportDashboardPdf);
  $('#dashXls').addEventListener('click', exportDashboardExcel);
  $$('#slicerBar .slicer-btn').forEach(btn=>{
    btn.addEventListener('click', e=>{
      e.stopPropagation();
      const key = btn.closest('.slicer').dataset.key;
      const was = S.openSlicer===key;
      $$('.slicer-menu').forEach(m=>m.remove());
      S.openSlicer = was ? null : key;
      if(!was) openSlicerMenu(btn.closest('.slicer'), SLICERS.find(s=>s.key===key));
    });
  });
  $('#resetFilters')?.addEventListener('click', ()=>{
    SLICERS.forEach(sl=>S.filters[sl.key].clear());
    renderSlicerBar(); refreshDashboard();
  });
}

function openSlicerMenu(wrap, sl){
  const menu = document.createElement('div');
  menu.className='slicer-menu'; menu.setAttribute('role','listbox');
  const counts = new Map();
  S.members.forEach(m=>{ const v=sl.get(m); if(v) counts.set(v,(counts.get(v)||0)+1); });
  menu.innerHTML = slicerOptions(sl).map(opt=>`
    <label class="slicer-opt">
      <input type="checkbox" value="${esc(opt)}" ${S.filters[sl.key].has(opt)?'checked':''}>
      <span>${esc(opt)}</span><span class="n">${fmtN(counts.get(opt)||0)}</span>
    </label>`).join('');
  menu.addEventListener('click', e=>e.stopPropagation());
  menu.addEventListener('change', e=>{
    const v=e.target.value;
    e.target.checked ? S.filters[sl.key].add(v) : S.filters[sl.key].delete(v);
    const open = S.openSlicer;
    renderSlicerBar(); refreshDashboard();
    S.openSlicer = open;
    const nw = $(`#slicerBar .slicer[data-key="${open}"]`);
    if(nw) openSlicerMenu(nw, SLICERS.find(s=>s.key===open));
  });
  wrap.appendChild(menu);
}

function refreshDashboard(){
  const ms = filteredMembers();
  renderKPIs(ms);
  renderCharts(ms);
}

/* ---------- Agregat dashboard (dipakai KPI, grafik, dan export) ---------- */
function computeDashboard(ms){
  const total   = ms.length;
  const aktif   = ms.filter(m=>m.status==='Aktif').length;
  const alive   = ms.filter(m=>m.status!=='Meninggal' && m.age!=null);
  const avgAge  = alive.length ? Math.round(alive.reduce((s,m)=>s+m.age,0)/alive.length) : 0;
  const yearAgo = new Date(TODAY); yearAgo.setFullYear(yearAgo.getFullYear()-1);
  const baru    = ms.filter(m=>m.joined && new Date(m.joined)>=yearAgo).length;
  const baptis  = ms.filter(m=>m.baptism).length;
  const senior  = ms.filter(m=>m.ageGroup===AGE_GROUPS[4]).length;

  const byYear = new Map();
  ms.forEach(m=>{ if(m.joinYear) byYear.set(m.joinYear,(byYear.get(m.joinYear)||0)+1); });
  const years = [...byYear.keys()].sort((a,b)=>a-b);
  let c=0; const cum = years.map(y=>c+=byYear.get(y));

  const gender = {Pria:0, Wanita:0};
  ms.forEach(m=>{ if(gender[m.gender]!=null) gender[m.gender]++; });

  const age = {Pria:AGE_GROUPS.map(()=>0), Wanita:AGE_GROUPS.map(()=>0)};
  ms.forEach(m=>{ if(m.ageGroup && age[m.gender]) age[m.gender][AGE_GROUPS.indexOf(m.ageGroup)]++; });

  const eduMap = new Map();
  ms.forEach(m=>{ if(m.eduGroup) eduMap.set(m.eduGroup,(eduMap.get(m.eduGroup)||0)+1); });
  const eduLabels = EDU_ORDER.filter(e=>eduMap.has(e));

  const ethMap = new Map();
  ms.forEach(m=>{ if(m.ethnic) ethMap.set(m.ethnic,(ethMap.get(m.ethnic)||0)+1); });
  const ethnicAll = [...ethMap.entries()].sort((a,b)=>b[1]-a[1]);

  return { kpi:{total, aktif, avgAge, baru, baptis, senior},
    growth:{years, baru:years.map(y=>byYear.get(y)), cum},
    gender, age, edu:{labels:eduLabels, counts:eduLabels.map(e=>eduMap.get(e))},
    ethnicAll, ethnicTop: ethnicAll.slice(0,8) };
}

/* ---------- 5 KPI ---------- */
function renderKPIs(ms){
  const {total, aktif, avgAge, baru, baptis, senior} = computeDashboard(ms).kpi;

  const swoosh = `<svg class="swoosh" viewBox="0 0 100 100" fill="none" aria-hidden="true">
    <path d="M-6 74 C 26 96, 76 88, 108 40" stroke="url(#gld)" stroke-width="7" stroke-linecap="round" opacity=".28"/>
    <path d="M-6 86 C 30 106, 84 94, 112 52" stroke="#1257A6" stroke-width="5" stroke-linecap="round" opacity=".12"/>
    <defs><linearGradient id="gld" x1="0" y1="1" x2="1" y2="0">
      <stop stop-color="#F0A202"/><stop offset="1" stop-color="#FFC94D"/></linearGradient></defs>
  </svg>`;
  const kpis = [
    {ic:IC.users,  label:'Total Anggota',        val:fmtN(total),   sub:`Terdaftar dalam database jemaat`},
    {ic:IC.heart,  label:'Anggota Aktif',        val:fmtN(aktif),   sub:`<b>${pct(aktif,total)}%</b> dari total anggota`},
    {ic:IC.cake,   label:'Rata-rata Usia',       val:`${avgAge} <small>thn</small>`, sub:`${fmtN(senior)} jemaat senior (60+)`},
    {ic:IC.sparkle,label:'Anggota Baru',         val:fmtN(baru),    sub:`Bergabung 12 bulan terakhir`},
    {ic:IC.drop,   label:'Sudah Baptis',         val:`${pct(baptis,total)}<small>%</small>`, sub:`${fmtN(baptis)} anggota tercatat baptis`}
  ];
  $('#kpiGrid').innerHTML = kpis.map(k=>`
    <div class="kpi">${swoosh}
      <div class="kpi-head"><div class="kpi-icon">${k.ic}</div><div class="kpi-label">${k.label}</div></div>
      <div class="kpi-value">${k.val}</div>
      <div class="kpi-sub">${k.sub}</div>
    </div>`).join('');
}

/* ---------- 5 Chart ---------- */
function baseOpts(extra={}){
  return Object.assign({
    responsive:true, maintainAspectRatio:false,
    plugins:{ legend:{labels:{font:{family:"'Plus Jakarta Sans', sans-serif", size:11, weight:'600'}, color:C.ink, boxWidth:12, boxHeight:12, borderRadius:3, useBorderRadius:true}} }
  }, extra);
}
function mk(id, cfg){
  const ctx = document.getElementById(id);
  if(!ctx) return;
  if(S.charts[id]) S.charts[id].destroy();
  S.charts[id] = new Chart(ctx, cfg);
}

function renderCharts(ms){
  if (typeof Chart === 'undefined'){
    $$('.chart-box').forEach(b=>b.innerHTML =
      '<div style="display:flex;height:100%;align-items:center;justify-content:center;color:var(--muted);font-size:.84rem;text-align:center;padding:20px">Grafik memerlukan koneksi internet untuk memuat pustaka Chart.js.</div>');
    return;
  }
  Chart.defaults.font.family = "'Plus Jakarta Sans', sans-serif";
  Chart.defaults.color = C.muted;

  const D = computeDashboard(ms);

  /* 1 — Pertumbuhan: bar (baru/tahun) + line (kumulatif) */
  const years = D.growth.years, cumArr = D.growth.cum;
  mk('chGrowth', { type:'bar',
    data:{ labels:years, datasets:[
      { type:'line', label:'Total kumulatif', data:cumArr, yAxisID:'y1',
        borderColor:C.gold, backgroundColor:C.gold, pointRadius:2.5, pointHoverRadius:5,
        borderWidth:2.5, tension:.35 },
      { label:'Anggota baru', data:D.growth.baru,
        backgroundColor:C.blue, hoverBackgroundColor:C.sky, borderRadius:5, maxBarThickness:26 }
    ]},
    options: baseOpts({
      scales:{
        x:{grid:{display:false}},
        y:{beginAtZero:true, grid:{color:C.line}, title:{display:true,text:'Baru / tahun',font:{size:10}}},
        y1:{beginAtZero:true, position:'right', grid:{drawOnChartArea:false}, title:{display:true,text:'Kumulatif',font:{size:10}}}
      }, interaction:{mode:'index',intersect:false}
    })
  });

  /* 2 — Gender doughnut */
  const g = D.gender;
  mk('chGender', { type:'doughnut',
    data:{ labels:['Pria','Wanita'], datasets:[{ data:[g.Pria,g.Wanita],
      backgroundColor:[C.blue, C.gold], hoverBackgroundColor:[C.sky, C.goldL],
      borderWidth:3, borderColor:'#fff' }]},
    options: baseOpts({ cutout:'62%', plugins:{ legend:{position:'bottom', labels:{font:{size:12,weight:'700'},color:C.ink, boxWidth:12,boxHeight:12,borderRadius:3,useBorderRadius:true}},
      tooltip:{callbacks:{label:c=>` ${c.label}: ${fmtN(c.parsed)} (${pct(c.parsed, g.Pria+g.Wanita)}%)`}} } })
  });

  /* 3 — Kelompok usia per gender */
  const ag = D.age;
  mk('chAge', { type:'bar',
    data:{ labels:AGE_GROUPS.map(a=>a.split(' ')[0]), datasets:[
      {label:'Pria',   data:ag.Pria,   backgroundColor:C.blue, borderRadius:5, maxBarThickness:22},
      {label:'Wanita', data:ag.Wanita, backgroundColor:C.gold, borderRadius:5, maxBarThickness:22}
    ]},
    options: baseOpts({ scales:{ x:{grid:{display:false}}, y:{beginAtZero:true, grid:{color:C.line}} } })
  });

  /* 4 — Pendidikan (horizontal) */
  const eduLabels = D.edu.labels;
  mk('chEdu', { type:'bar',
    data:{ labels:eduLabels, datasets:[{ data:D.edu.counts,
      backgroundColor:eduLabels.map((_,i)=> i%2 ? C.sky : C.blue),
      hoverBackgroundColor:C.gold, borderRadius:5, maxBarThickness:18 }]},
    options: baseOpts({ indexAxis:'y', plugins:{legend:{display:false}},
      scales:{ x:{beginAtZero:true, grid:{color:C.line}}, y:{grid:{display:false}} } })
  });

  /* 5 — Suku (horizontal, top 8) */
  const top = D.ethnicTop;
  mk('chEthnic', { type:'bar',
    data:{ labels:top.map(t=>t[0]), datasets:[{ data:top.map(t=>t[1]),
      backgroundColor:top.map((_,i)=>[C.navy,C.blue,C.sky,C.skyL,C.gold,C.goldL,'#9DBEE4','#CBDDF2'][i]),
      borderRadius:5, maxBarThickness:18 }]},
    options: baseOpts({ indexAxis:'y', plugins:{legend:{display:false}},
      scales:{ x:{beginAtZero:true, grid:{color:C.line}}, y:{grid:{display:false}} } })
  });
}
