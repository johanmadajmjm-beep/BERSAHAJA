// BERSAHAJA — halaman Tabel: 4 tab terpisah (ODDP, Caregiver, Kader, Nakes)
window.BersahajaPages = window.BersahajaPages || {};

(function () {
  function buildTable(rows) {
    if (!rows || rows.length === 0) {
      return '<div class="empty-state">Tidak ada data.</div>';
    }
    const cols = Object.keys(rows[0]);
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

  window.BersahajaPages.renderTabel = async function (setMainContent) {
    setMainContent('<div class="empty-state">Memuat semua data...</div>');
    let data;
    try {
      data = await BersahajaAPI.getAll();
    } catch (err) {
      setMainContent(`<div class="empty-state">Gagal memuat data: ${err.message}</div>`);
      return;
    }

    const { oddp, cg, kader, nakes } = data;

    setMainContent(`
      <h1 class="page-title">Tabel</h1>
      <div class="tabs">
        <button data-tab="oddp" class="active">Tabel ODDP</button>
        <button data-tab="caregiver">Tabel Caregiver</button>
        <button data-tab="kader">Tabel Kader</button>
        <button data-tab="nakes">Tabel Nakes</button>
      </div>
      <div id="tabel-tab-content"></div>
    `);

    const render = {
      oddp: () => buildTable(oddp),
      caregiver: () => buildTable(cg),
      kader: () => buildTable(kader),
      nakes: () => buildTable(nakes),
    };

    document.getElementById('tabel-tab-content').innerHTML = render.oddp();

    document.querySelectorAll('.tabs button').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tabs button').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById('tabel-tab-content').innerHTML = render[btn.dataset.tab]();
      });
    });
  };
})();
