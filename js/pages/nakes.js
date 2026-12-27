// BERSAHAJA — halaman Nakes: tab Statistik (jumlah kunjungan/bulan) + Detail + Observasi
window.BersahajaPages = window.BersahajaPages || {};

(function () {
  let chart = null;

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
      data: {
        labels,
        datasets: [{ label: 'Jumlah Kunjungan', data, backgroundColor: '#7c3aed' }],
      },
      options: { responsive: true, plugins: { legend: { display: false } } },
    });
  }

  function uniquePeople(rows, nameField) {
    const { norm } = BersahajaUtils;
    const map = new Map();
    rows.forEach((r) => {
      const key = [norm(r[nameField]), norm(r.kab), norm(r.kec), norm(r.desa), norm(r.asal_pk)].join('|');
      const existing = map.get(key);
      if (!existing || String(r.bulan) > String(existing.bulan)) map.set(key, r);
    });
    return Array.from(map.values()).sort((a, b) => a[nameField].localeCompare(b[nameField]));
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
        <dl>
          ${fields.map(([k, v]) => `<dt>${k}</dt><dd>${v == null || v === '' ? '-' : v}</dd>`).join('')}
        </dl>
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
        '<div class="empty-state">Belum ada data hasil observasi/tantangan/RTL untuk Nakes.</div>';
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

  window.BersahajaPages.renderNakes = async function (setMainContent) {
    setMainContent('<div class="empty-state">Memuat data Nakes...</div>');
    let rows;
    try {
      rows = await BersahajaAPI.getNakes();
    } catch (err) {
      setMainContent(`<div class="empty-state">Gagal memuat data: ${err.message}</div>`);
      return;
    }

    setMainContent(`
      <h1 class="page-title">Nakes</h1>
      <div class="tabs">
        <button data-tab="statistik" class="active">Statistik</button>
        <button data-tab="detail">Detail Nakes</button>
        <button data-tab="observasi">Hasil Observasi</button>
      </div>
      <div id="nakes-tab-content"></div>
    `);

    renderStatistik(rows);

    document.querySelectorAll('.tabs button').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tabs button').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        if (btn.dataset.tab === 'statistik') renderStatistik(rows);
        else if (btn.dataset.tab === 'detail') renderDetail(rows);
        else renderObservasi(rows);
      });
    });
  };
})();
