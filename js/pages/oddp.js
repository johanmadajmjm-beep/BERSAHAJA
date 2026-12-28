// BERSAHAJA — halaman ODDP: filter kab/kec/desa/pk/tahun/bulan + tab Statistik (5 chart) + tab Detail
window.BersahajaPages = window.BersahajaPages || {};

(function () {
  const DOMAINS = [
    { key: 'adl', label: 'ADL (Activity Daily Living)' },
    { key: 'peng', label: 'Pengobatan' },
    { key: 'sosial', label: 'Aktivitas Sosial' },
    { key: 'prod', label: 'Aktivitas Produktif' },
    { key: 'kom', label: 'Komunikasi' },
  ];

  let charts = []; let detailCharts = [];
  let allRows = [];
  let filter = { kab: null, kec: null, desa: null, pk: null, tahun: null, bulan: null };
  let activeTab = 'statistik';

  function rowTahun(row) {
    const b = BersahajaUtils.normBulan(row.bulan);
    const m = b.match(/^(\d{4})-(\d{2})$/);
    return m ? m[1] : '';
  }
  function rowBulanNum(row) {
    const b = BersahajaUtils.normBulan(row.bulan);
    const m = b.match(/^(\d{4})-(\d{2})$/);
    return m ? m[2] : '';
  }

  function rowMatches(row, f, exceptField) {
    const { norm } = BersahajaUtils;
    if (exceptField !== 'kab' && f.kab && !f.kab.has(norm(row.kab))) return false;
    if (exceptField !== 'kec' && f.kec && !f.kec.has(norm(row.kec))) return false;
    if (exceptField !== 'desa' && f.desa && !f.desa.has(norm(row.desa))) return false;
    if (exceptField !== 'pk' && f.pk && !f.pk.has(norm(row.pk))) return false;
    if (exceptField !== 'tahun' && f.tahun && !f.tahun.has(rowTahun(row))) return false;
    if (exceptField !== 'bulan' && f.bulan && !f.bulan.has(rowBulanNum(row))) return false;
    return true;
  }

  function getFilteredRows() {
    return allRows.filter((r) => rowMatches(r, filter, null));
  }

  function getOptions(field) {
    const set = new Set();
    allRows.forEach((r) => {
      if (!rowMatches(r, filter, field)) return;
      let val;
      if (field === 'kab') val = r.kab;
      else if (field === 'kec') val = r.kec;
      else if (field === 'desa') val = r.desa;
      else if (field === 'pk') val = r.pk;
      else if (field === 'tahun') val = rowTahun(r);
      else if (field === 'bulan') val = rowBulanNum(r);
      if (val) set.add(val);
    });
    return Array.from(set).sort();
  }

  const FIELD_LABELS = { kab: 'Kabupaten', kec: 'Kecamatan', desa: 'Desa', pk: 'Puskesmas', tahun: 'Tahun', bulan: 'Bulan' };
  const BULAN_LABELS = { '01':'Jan','02':'Feb','03':'Mar','04':'Apr','05':'Mei','06':'Jun','07':'Jul','08':'Agu','09':'Sep','10':'Okt','11':'Nov','12':'Des' };
  function optionLabel(field, val) { return field === 'bulan' ? (BULAN_LABELS[val] || val) : val; }

  function renderFilterBar(onChange) {
    const fields = ['kab', 'kec', 'desa', 'pk', 'tahun', 'bulan'];
    const bar = document.getElementById('filter-bar');
    bar.innerHTML = fields.map((f) => {
      const options = getOptions(f);
      const selected = filter[f];
      const selectedCount = selected ? selected.size : options.length;
      return `
        <div class="filter-dropdown" data-field="${f}">
          <button type="button" class="filter-toggle">
            ${FIELD_LABELS[f]}
          </button>
          <div class="filter-panel">
            <div class="filter-panel-actions">
              <button type="button" data-action="all">Pilih Semua</button>
              <button type="button" data-action="none">Kosongkan</button>
            </div>
            ${options.length === 0 ? '<div class="filter-empty">Tidak ada opsi.</div>' : options.map((opt) => {
              const checked = !selected || selected.has(BersahajaUtils.norm(opt));
              return `
                <label class="filter-option">
                  <input type="checkbox" value="${opt}" ${checked ? 'checked' : ''} />
                  <span>${optionLabel(f, opt)}</span>
                </label>
              `;
            }).join('')}
          </div>
        </div>
      `;
    }).join('');

    bar.querySelectorAll('.filter-toggle').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const panel = btn.nextElementSibling;
        const wasOpen = panel.classList.contains('open');
        bar.querySelectorAll('.filter-panel.open').forEach((p) => p.classList.remove('open'));
        if (!wasOpen) panel.classList.add('open');
      });
    });

    bar.querySelectorAll('.filter-dropdown').forEach((dd) => {
      const field = dd.dataset.field;
      const panel = dd.querySelector('.filter-panel');
      panel.querySelectorAll('input[type=checkbox]').forEach((cb) => {
        cb.addEventListener('change', () => {
          const allOptions = getOptions(field);
          const checkedVals = Array.from(panel.querySelectorAll('input[type=checkbox]:checked')).map((c) => BersahajaUtils.norm(c.value));
          filter[field] = checkedVals.length === allOptions.length ? null : new Set(checkedVals);
          renderFilterBar(onChange);
          onChange();
        });
      });
      panel.querySelector('[data-action="all"]').addEventListener('click', () => {
        filter[field] = null;
        renderFilterBar(onChange);
        onChange();
      });
      panel.querySelector('[data-action="none"]').addEventListener('click', () => {
        filter[field] = new Set();
        renderFilterBar(onChange);
        onChange();
      });
    });

    document.addEventListener('click', () => {
      bar.querySelectorAll('.filter-panel.open').forEach((p) => p.classList.remove('open'));
    }, { once: true });
  }

  function renderStatistik(rows) {
    const { normBulan, bulanLabel, avg } = BersahajaUtils;
    const months = Array.from(new Set(rows.map((r) => normBulan(r.bulan)).filter(Boolean))).sort();

    const html = `
      <div class="chart-grid">
        ${DOMAINS.map((d) => `
          <div class="chart-card">
            <h3>${d.label}</h3>
            <canvas id="chart-oddp-${d.key}"></canvas>
          </div>
        `).join('')}
      </div>
    `;
    document.getElementById('oddp-tab-content').innerHTML = html;

    charts.forEach((c) => c.destroy());
    charts = [];
    DOMAINS.forEach((d) => {
      const data = months.map((m) => {
        const vals = rows.filter((r) => normBulan(r.bulan) === m).map((r) => Number(r[d.key]));
        return avg(vals);
      });
      const ctx = document.getElementById(`chart-oddp-${d.key}`).getContext('2d');
      charts.push(new Chart(ctx, {
        type: 'line',
        data: {
          labels: months.map(bulanLabel),
          datasets: [{ label: d.label, data, borderColor: '#2563eb', backgroundColor: 'rgba(37,99,235,0.1)', tension: 0.3, fill: true }],
        },
        options: { responsive: true, maintainAspectRatio: false, scales: { y: { min: 0, max: 3 } }, plugins: { legend: { display: false }, datalabels: { align: 'top', anchor: 'end', color: '#1e293b', font: { size: 10, weight: '600' }, formatter: (v) => v == null ? '' : v.toFixed(1) } } },
      }));
    });
  }

  function renderDetail(rows) {
    const { norm, normBulan, bulanLabel, avg } = BersahajaUtils;
    const map = new Map();
    const historyMap = new Map();
    rows.forEach((r) => {
      const key = [norm(r.nama), norm(r.kab), norm(r.kec), norm(r.desa), norm(r.pk)].join('|');
      const existing = map.get(key);
      if (!existing || normBulan(r.bulan) > normBulan(existing.bulan)) map.set(key, r);
      if (!historyMap.has(key)) historyMap.set(key, []);
      historyMap.get(key).push(r);
    });
    const people = Array.from(map.values()).sort((a, b) => norm(a.nama).localeCompare(norm(b.nama)));

    const html = `
      <div class="list-detail">
        <div class="entity-list">
          <input type="search" id="oddp-search" placeholder="Cari nama ODDP..." />
          <ul id="oddp-list">
            ${people.map((p, i) => `<li data-idx="${i}">${p.nama}</li>`).join('')}
          </ul>
        </div>
        <div class="detail-panel" id="oddp-detail">
          <div class="empty-state">Pilih ODDP dari daftar untuk melihat detail.</div>
        </div>
      </div>
    `;
    document.getElementById('oddp-tab-content').innerHTML = html;

    function showDetail(p) {
      const fields = [
        ['NIK', p.nik], ['Jenis Kelamin', p.jk], ['Umur', p.umur], ['Pekerjaan', p.pekerjaan],
        ['Kabupaten', p.kab], ['Kecamatan', p.kec], ['Desa', p.desa], ['Puskesmas', p.pk],
        ['Bulan data', p.bulan], ['Pendamping', p.pendamping], ['Kader', p.kader],
        ['Diagnosa', p.diagnosa], ['Kekambuhan', p.kekambuhan], ['Keparahan', p.keparahan],
        ['Status', p.status], ['BPJS', p.bpjs], ['Kode IR', p.kode_ir],
        ['ADL', p.adl], ['Pengobatan', p.peng], ['Sosial', p.sosial], ['Produktif', p.prod], ['Komunikasi', p.kom],
        ['Ket. ADL', p.ket_adl], ['Ket. Pengobatan', p.ket_peng], ['Ket. Sosial', p.ket_sosial],
        ['Ket. Produktif', p.ket_prod], ['Ket. Komunikasi', p.ket_kom],
        ['Status Kepulihan', p.status_kepulihan], ['Pihak Terlibat', p.pihak_terlibat],
        ['Kunjungan Faskes', p.kunjungan_faskes], ['Non-farmakologi', p.non_farmakologi],
        ['Rekomendasi', p.rekomendasi], ['Catatan', p.catatan], ['Staf Lapangan', p.co],
      ];
      const key = [norm(p.nama), norm(p.kab), norm(p.kec), norm(p.desa), norm(p.pk)].join('|');
      const history = (historyMap.get(key) || []).slice().sort((a, b) => normBulan(a.bulan).localeCompare(normBulan(b.bulan)));
      const months = history.map((r) => normBulan(r.bulan));
      document.getElementById('oddp-detail').innerHTML = `
        <h3>${p.nama}</h3>
        <dl>${fields.map(([k, v]) => `<dt>${k}</dt><dd>${v == null || v === '' ? '-' : v}</dd>`).join('')}</dl>
                <button type="button" class="chart-toggle-btn" id="oddp-chart-toggle">📊 Lihat Grafik Trend ▾</button>
        <div class="chart-collapse" id="oddp-chart-collapse">
          <div class="chart-grid">
            ${DOMAINS.map((d) => `
              <div class="chart-card">
                <h3>${d.label}</h3>
                <canvas id="chart-oddp-detail-${d.key}"></canvas>
              </div>
            `).join('')}
          </div>
        </div>
      `;
      let chartsBuilt = false;
      function buildDetailCharts() {
        if (chartsBuilt) return;
        chartsBuilt = true;
        detailCharts.forEach((c) => c.destroy());
        detailCharts = [];
        DOMAINS.forEach((d) => {
          const data = history.map((r) => (r[d.key] == null || r[d.key] === '' ? null : Number(r[d.key])));
          const ctx = document.getElementById(`chart-oddp-detail-${d.key}`).getContext('2d');
          detailCharts.push(new Chart(ctx, {
            type: 'line',
            data: {
              labels: months.map(bulanLabel),
              datasets: [{ label: d.label, data, borderColor: '#2563eb', backgroundColor: 'rgba(37,99,235,0.1)', tension: 0.3, fill: true }],
            },
            options: { responsive: true, maintainAspectRatio: false, scales: { y: { min: 0, max: 3 } }, plugins: { legend: { display: false }, datalabels: { align: 'top', anchor: 'end', color: '#1e293b', font: { size: 10, weight: '600' }, formatter: (v) => v == null ? '' : v.toFixed(1) } } },
          }));
        });
      }
      const toggleBtn = document.getElementById('oddp-chart-toggle');
      const collapseEl = document.getElementById('oddp-chart-collapse');
      toggleBtn.addEventListener('click', () => {
        const willOpen = !collapseEl.classList.contains('open');
        collapseEl.classList.toggle('open', willOpen);
        toggleBtn.textContent = willOpen ? '📊 Sembunyikan Grafik Trend ▴' : '📊 Lihat Grafik Trend ▾';
        if (willOpen) buildDetailCharts();
      });
    }

    document.getElementById('oddp-list').addEventListener('click', (e) => {
      const li = e.target.closest('li');
      if (!li) return;
      document.querySelectorAll('#oddp-list li').forEach((el) => el.classList.remove('active'));
      li.classList.add('active');
      showDetail(people[Number(li.dataset.idx)]);
    });

    document.getElementById('oddp-search').addEventListener('input', (e) => {
      const q = norm(e.target.value);
      document.querySelectorAll('#oddp-list li').forEach((li, i) => {
        li.style.display = norm(people[i].nama).includes(q) ? '' : 'none';
      });
    });
  }

  function renderActiveTab() {
    const rows = getFilteredRows();
    if (activeTab === 'statistik') renderStatistik(rows);
    else renderDetail(rows);
  }

  function onFilterChange() {
    renderActiveTab();
  }

  window.BersahajaPages.renderOddp = async function (setMainContent) {
    setMainContent('<div class="empty-state">Memuat data ODDP...</div>');
    try {
      allRows = await BersahajaAPI.getOddp();
    } catch (err) {
      setMainContent(`<div class="empty-state">Gagal memuat data: ${err.message}</div>`);
      return;
    }

    filter = { kab: null, kec: null, desa: null, pk: null, tahun: null, bulan: null };
    activeTab = 'statistik';

    setMainContent(`
      <h1 class="page-title">ODDP</h1>
      <div class="filter-bar" id="filter-bar"></div>
      <div class="tabs">
        <button data-tab="statistik" class="active">Statistik</button>
        <button data-tab="detail">Detail ODDP</button>
      </div>
      <div id="oddp-tab-content"></div>
    `);

    renderFilterBar(onFilterChange);
    renderActiveTab();

    document.querySelectorAll('.tabs button').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tabs button').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        activeTab = btn.dataset.tab;
        renderActiveTab();
      });
    });
  };
})();
