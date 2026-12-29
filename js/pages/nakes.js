// BERSAHAJA — halaman Nakes: filter kab/kec/desa/puskesmas(asal_pk)/tahun/bulan + tab Statistik + Detail + Observasi
window.BersahajaPages = window.BersahajaPages || {};

(function () {
  let chart = null;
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
    if (exceptField !== 'pk' && f.pk && !f.pk.has(norm(row.asal_pk))) return false;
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
      else if (field === 'pk') val = r.asal_pk;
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
            ${FIELD_LABELS[f]} <span class="filter-count">${selectedCount}/${options.length}</span>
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

  function countVisitsPerMonth(rows) {
    const { normBulan, bulanLabel } = BersahajaUtils;
    const counts = new Map();
    rows.forEach((r) => {
      const m = normBulan(r.bulan);
      if (!m) return;
      const n = r.tgl_kunjungan ? 1 : 0;
      counts.set(m, (counts.get(m) || 0) + n);
    });
    const months = Array.from(counts.keys()).sort();
    return { labels: months.map(bulanLabel), data: months.map((m) => counts.get(m)) };
  }

  function renderStatistik(rows) {
    document.getElementById('nakes-tab-content').innerHTML = `
      <div class="chart-grid">
        <div class="chart-card">
          <h3>Jumlah Kunjungan per Bulan</h3>
          <canvas id="chart-nakes-kunjungan"></canvas>
        </div>
      </div>
    `;
    if (chart) chart.destroy();
    const { labels, data } = countVisitsPerMonth(rows);
    const ctx = document.getElementById('chart-nakes-kunjungan').getContext('2d');
    chart = new Chart(ctx, {
      type: 'bar',
      data: { labels, datasets: [{ label: 'Jumlah Kunjungan', data, backgroundColor: '#dc2626' }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, datalabels: { align: 'top', anchor: 'end', color: '#1e293b', font: { size: 11, weight: '600' }, formatter: (v) => v == null ? '' : v } } },
    });
  }

  function uniquePeople(rows, nameField) {
    const { norm } = BersahajaUtils;
    const map = new Map();
    rows.forEach((r) => {
      const key = [norm(r[nameField]), norm(r.kab), norm(r.kec), norm(r.desa), norm(r.asal_pk)].join('|');
      const existing = map.get(key);
      if (!existing || BersahajaUtils.normBulan(r.bulan) > BersahajaUtils.normBulan(existing.bulan)) map.set(key, r);
    });
    return Array.from(map.values()).sort((a, b) => norm(a[nameField]).localeCompare(norm(b[nameField])));
  }

  function renderDetail(rows) {
    const { norm } = BersahajaUtils;
    const people = uniquePeople(rows, 'nama_nakes');

    document.getElementById('nakes-tab-content').innerHTML = `
      <div class="list-detail">
        <div class="entity-list">
          <input type="search" id="nakes-search" placeholder="Cari nama nakes..." />
          <ul id="nakes-list">
            ${people.map((p, i) => `<li data-idx="${i}">${p.nama_nakes}</li>`).join('')}
          </ul>
        </div>
        <div class="detail-panel" id="nakes-detail">
          <div class="empty-state">Pilih nakes dari daftar untuk melihat detail.</div>
        </div>
      </div>
    `;

    function showDetail(p) {
      const fields = [
        ['Jenis Kelamin', p.jk], ['Umur', p.umur], ['Jabatan', p.jabatan], ['Kontak', p.kontak],
        ['Asal Puskesmas', p.asal_pk], ['Kabupaten', p.kab], ['Kecamatan', p.kec], ['Desa', p.desa],
        ['Bulan data', p.bulan], ['ODDP didampingi', p.nama_oddp], ['Tgl Kunjungan', p.tgl_kunjungan],
        ['Kunjungan', p.kunjungan], ['Catatan', p.catatan], ['Staf Lapangan', p.co],
      ];
      document.getElementById('nakes-detail').innerHTML = `
        <h3>${p.nama_nakes}</h3>
        <dl>${fields.map(([k, v]) => `<dt>${k}</dt><dd>${v == null || v === '' ? '-' : v}</dd>`).join('')}</dl>
      `;
    }

    document.getElementById('nakes-list').addEventListener('click', (e) => {
      const li = e.target.closest('li');
      if (!li) return;
      document.querySelectorAll('#nakes-list li').forEach((el) => el.classList.remove('active'));
      li.classList.add('active');
      showDetail(people[Number(li.dataset.idx)]);
    });

    document.getElementById('nakes-search').addEventListener('input', (e) => {
      const q = norm(e.target.value);
      document.querySelectorAll('#nakes-list li').forEach((li, i) => {
        li.style.display = norm(people[i].nama_nakes).includes(q) ? '' : 'none';
      });
    });
  }

  function renderObservasi(rows) {
    const withObs = rows.filter((r) => r.hasil_observasi || r.tantangan || r.rtl);
    if (withObs.length === 0) {
      document.getElementById('nakes-tab-content').innerHTML =
        '<div class="empty-state">Belum ada data hasil observasi/tantangan/RTL.</div>';
      return;
    }
    const { bulanLabel } = BersahajaUtils;
    document.getElementById('nakes-tab-content').innerHTML = `
      <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr><th>Nakes</th><th>ODDP</th><th>Bulan</th><th>Hasil Observasi</th><th>Tantangan</th><th>RTL</th></tr>
          </thead>
          <tbody>
            ${withObs.map((r) => `
              <tr>
                <td>${r.nama_nakes || '-'}</td>
                <td>${r.nama_oddp || '-'}</td>
                <td>${bulanLabel(r.bulan)}</td>
                <td>${r.hasil_observasi || '-'}</td>
                <td>${r.tantangan || '-'}</td>
                <td>${r.rtl || '-'}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderActiveTab() {
    const rows = getFilteredRows();
    if (activeTab === 'statistik') renderStatistik(rows);
    else if (activeTab === 'detail') renderDetail(rows);
    else renderObservasi(rows);
  }

  function onFilterChange() {
    renderActiveTab();
  }

  window.BersahajaPages.renderNakes = async function (setMainContent) {
    setMainContent('<div class="empty-state">Memuat data Nakes...</div>');
    try {
      allRows = await BersahajaAPI.getNakes();
    } catch (err) {
      setMainContent(`<div class="empty-state">Gagal memuat data: ${err.message}</div>`);
      return;
    }

    filter = { kab: null, kec: null, desa: null, pk: null, tahun: null, bulan: null };
    activeTab = 'statistik';

    setMainContent(`
      <h1 class="page-title">Nakes</h1>
      <div class="filter-bar" id="filter-bar"></div>
      <div class="tabs">
        <button data-tab="statistik" class="active">Statistik</button>
        <button data-tab="detail">Detail Nakes</button>
        <button data-tab="observasi">Hasil Observasi</button>
      </div>
      <div id="nakes-tab-content"></div>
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
