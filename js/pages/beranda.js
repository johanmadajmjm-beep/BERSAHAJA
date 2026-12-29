// BERSAHAJA — halaman Beranda: ringkasan angka unik lintas 4 sheet + filter kab/kec/desa/pk/tahun/bulan
window.BersahajaPages = window.BersahajaPages || {};

(function () {
  // state filter: null berarti "semua" (belum dipersempit)
  let filter = { kab: null, kec: null, desa: null, pk: null, tahun: null, bulan: null };
  let allRows = { oddp: [], cg: [], kader: [], nakes: [] };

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

  // cocokkan satu baris terhadap filter yang SUDAH terkunci (tidak termasuk field 'exceptField' sendiri, untuk hitung opsi cascading)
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

  function applyFilters(rows, sheetKey) {
    return rows.filter((r) => rowMatches(r, sheetKey, filter, null));
  }

  function applyFiltersAll() {
    return {
      oddp: applyFilters(allRows.oddp, 'oddp'),
      cg: applyFilters(allRows.cg, 'cg'),
      kader: applyFilters(allRows.kader, 'kader'),
      nakes: applyFilters(allRows.nakes, 'nakes'),
    };
  }

  // kumpulkan opsi unik untuk satu field, dari gabungan 4 sheet, dengan cascading terhadap field lain yang sudah dipilih
  function getOptions(field) {
    const { norm } = BersahajaUtils;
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
    addFrom(allRows.oddp, 'oddp');
    addFrom(allRows.cg, 'cg');
    addFrom(allRows.kader, 'kader');
    addFrom(allRows.nakes, 'nakes');
    return Array.from(set).sort();
  }

  const FIELD_LABELS = {
    kab: 'Kabupaten', kec: 'Kecamatan', desa: 'Desa', pk: 'Puskesmas', tahun: 'Tahun', bulan: 'Bulan',
  };
  const BULAN_NAMES = ['01','02','03','04','05','06','07','08','09','10','11','12'];
  const BULAN_LABELS = { '01':'Jan','02':'Feb','03':'Mar','04':'Apr','05':'Mei','06':'Jun','07':'Jul','08':'Agu','09':'Sep','10':'Okt','11':'Nov','12':'Des' };

  function optionLabel(field, val) {
    return field === 'bulan' ? (BULAN_LABELS[val] || val) : val;
  }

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

    // toggle buka/tutup panel
    bar.querySelectorAll('.filter-toggle').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const panel = btn.nextElementSibling;
        const wasOpen = panel.classList.contains('open');
        bar.querySelectorAll('.filter-panel.open').forEach((p) => p.classList.remove('open'));
        if (!wasOpen) panel.classList.add('open');
      });
    });

    // checkbox per opsi
    bar.querySelectorAll('.filter-dropdown').forEach((dd) => {
      const field = dd.dataset.field;
      const panel = dd.querySelector('.filter-panel');

      panel.querySelectorAll('input[type=checkbox]').forEach((cb) => {
        cb.addEventListener('change', () => {
          const allOptions = getOptions(field);
        const checkedVals = Array.from(panel.querySelectorAll('input[type=checkbox]:checked')).map((c) => BersahajaUtils.norm(c.value));        filter[field] = checkedVals.length === allOptions.length ? null : new Set(checkedVals);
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

  function renderStats() {
    const { norm } = BersahajaUtils;
    const filtered = applyFiltersAll();
    const { oddp, cg, kader, nakes } = filtered;

    const kabSet = new Set();
    const kecSet = new Set();
    const desaSet = new Set();
    const pkSet = new Set();

    function collectLoc(rows, pkField) {
      rows.forEach((r) => {
        if (r.kab) kabSet.add(norm(r.kab));
        if (r.kec) kecSet.add(norm(r.kec));
        if (r.desa) desaSet.add(norm(r.desa));
        const pkVal = r[pkField];
        if (pkVal) pkSet.add(norm(pkVal));
      });
    }
    collectLoc(oddp, 'pk');
    collectLoc(cg, 'pk');
    collectLoc(kader, 'pk');
    collectLoc(nakes, 'asal_pk');

    function countUniquePeople(rows, nameField, pkField) {
      const set = new Set();
      rows.forEach((r) => {
        const key = [norm(r[nameField]), norm(r.kab), norm(r.kec), norm(r.desa), norm(r[pkField])].join('|');
        if (r[nameField]) set.add(key);
      });
      return set.size;
    }

    const jumlahOddp = countUniquePeople(oddp, 'nama', 'pk');
    const jumlahCaregiver = countUniquePeople(cg, 'nama', 'pk');
    const jumlahKader = countUniquePeople(kader, 'nama_kader', 'pk');
    const jumlahNakes = countUniquePeople(nakes, 'nama_nakes', 'asal_pk');

    const stats = [
      { label: 'Kabupaten', value: kabSet.size },
      { label: 'Kecamatan', value: kecSet.size },
      { label: 'Desa', value: desaSet.size },
      { label: 'Puskesmas', value: pkSet.size },
      { label: 'ODDP', value: jumlahOddp },
      { label: 'Caregiver', value: jumlahCaregiver },
      { label: 'Kader', value: jumlahKader },
      { label: 'Nakes', value: jumlahNakes },
    ];

    document.getElementById('beranda-stats').innerHTML = `
      <div class="stat-grid">
        ${stats.map((s) => `
          <div class="stat-card">
            <div class="label">${s.label}</div>
            <div class="value">${s.value}</div>
          </div>
        `).join('')}
      </div>
    `;
  }

  window.BersahajaPages.renderBeranda = async function (setMainContent) {
    setMainContent('<div class="empty-state">Memuat data beranda...</div>');

    try {
      allRows = await BersahajaAPI.getAll();
    } catch (err) {
      setMainContent(`<div class="empty-state">Gagal memuat data: ${err.message}</div>`);
      return;
    }

    filter = { kab: null, kec: null, desa: null, pk: null, tahun: null, bulan: null };

    setMainContent(`
      <h1 class="page-title">Beranda</h1>
      <div class="filter-bar" id="filter-bar"></div>
      <div id="beranda-stats"></div>
    `);

    renderFilterBar(renderStats);
    renderStats();
  };
})();
