// BERSAHAJA — halaman Tabel: filter kab/kec/desa/pk/tahun/bulan + 4 tab terpisah (ODDP, Caregiver, Kader, Nakes)
window.BersahajaPages = window.BersahajaPages || {};

(function () {
  let allData = { oddp: [], cg: [], kader: [], nakes: [] };
  let filter = { kab: null, kec: null, desa: null, pk: null, tahun: null, bulan: null };
  let activeTab = 'oddp';

  function rowPk(row, sheetKey) {
    return sheetKey === 'nakes' ? row.asal_pk : row.pk;
  }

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

  function rowMatches(row, sheetKey, f, exceptField) {
    const { norm } = BersahajaUtils;
    if (exceptField !== 'kab' && f.kab && !f.kab.has(norm(row.kab))) return false;
    if (exceptField !== 'kec' && f.kec && !f.kec.has(norm(row.kec))) return false;
    if (exceptField !== 'desa' && f.desa && !f.desa.has(norm(row.desa))) return false;
    if (exceptField !== 'pk' && f.pk && !f.pk.has(norm(rowPk(row, sheetKey)))) return false;
    if (exceptField !== 'tahun' && f.tahun && !f.tahun.has(rowTahun(row))) return false;
    if (exceptField !== 'bulan' && f.bulan && !f.bulan.has(rowBulanNum(row))) return false;
    return true;
  }

  function getFilteredRows(sheetKey) {
    return allData[sheetKey].filter((r) => rowMatches(r, sheetKey, filter, null));
  }

  function getOptions(field) {
    const set = new Set();
    const addFrom = (rows, sheetKey) => {
      rows.forEach((r) => {
        if (!rowMatches(r, sheetKey, filter, field)) return;
        let val;
        if (field === 'kab') val = r.kab;
        else if (field === 'kec') val = r.kec;
        else if (field === 'desa') val = r.desa;
        else if (field === 'pk') val = rowPk(r, sheetKey);
        else if (field === 'tahun') val = rowTahun(r);
        else if (field === 'bulan') val = rowBulanNum(r);
        if (val) set.add(val);
      });
    };
    addFrom(allData.oddp, 'oddp');
    addFrom(allData.cg, 'cg');
    addFrom(allData.kader, 'kader');
    addFrom(allData.nakes, 'nakes');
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

  function buildTable(rows) {
    if (!rows || rows.length === 0) {
      return '<div class="empty-state">Tidak ada data.</div>';
    }
    const colSet = new Set(); rows.forEach((r) => Object.keys(r).forEach((k) => colSet.add(k))); const cols = Array.from(colSet);
    return `
      <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr>${cols.map((c) => `<th>${c}</th>`).join('')}</tr>
          </thead>
          <tbody>
            ${rows.map((r) => `
              <tr>${cols.map((c) => `<td>${r[c] == null || r[c] === '' ? '-' : r[c]}</td>`).join('')}</tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  const SHEET_KEY_BY_TAB = { oddp: 'oddp', caregiver: 'cg', kader: 'kader', nakes: 'nakes' };

  function renderActiveTab() {
    const sheetKey = SHEET_KEY_BY_TAB[activeTab];
    const rows = getFilteredRows(sheetKey);
    document.getElementById('tabel-tab-content').innerHTML = buildTable(rows);
  }

  function onFilterChange() {
    renderActiveTab();
  }

  window.BersahajaPages.renderTabel = async function (setMainContent) {
    setMainContent('<div class="empty-state">Memuat semua data...</div>');
    try {
      const data = await BersahajaAPI.getAll();
      allData = data;
    } catch (err) {
      setMainContent(`<div class="empty-state">Gagal memuat data: ${err.message}</div>`);
      return;
    }

    filter = { kab: null, kec: null, desa: null, pk: null, tahun: null, bulan: null };
    activeTab = 'oddp';

    setMainContent(`
      <h1 class="page-title">Tabel</h1>
      <div class="filter-bar" id="filter-bar"></div>
      <div class="tabs">
        <button data-tab="oddp" class="active">Tabel ODDP</button>
        <button data-tab="caregiver">Tabel Caregiver</button>
        <button data-tab="kader">Tabel Kader</button>
        <button data-tab="nakes">Tabel Nakes</button>
      </div>
      <div id="tabel-tab-content"></div>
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
