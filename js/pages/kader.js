// BERSAHAJA — halaman Kader: tab Statistik (jumlah kunjungan/bulan) + Detail + Observasi
window.BersahajaPages = window.BersahajaPages || {};

(function () {
  let chart = null;

  function countVisitsPerMonth(rows) {
    const { normBulan, bulanLabel } = BersahajaUtils;
    const counts = new Map();
    rows.forEach((r) => {
      const m = normBulan(r.bulan);
      if (!m) return;
      let n = 0;
      if (r.tgl_kunjungan1) n++;
      if (r.tgl_kunjungan2) n++;
      counts.set(m, (counts.get(m) || 0) + n);
    });
    const months = Array.from(counts.keys()).sort();
    return { labels: months.map(bulanLabel), data: months.map((m) => counts.get(m)) };
  }

  function renderStatistik(rows) {
    document.getElementById('kader-tab-content').innerHTML = `
      <div class="chart-grid">
        <div class="chart-card">
          <h3>Jumlah Kunjungan per Bulan</h3>
          <canvas id="chart-kader-kunjungan"></canvas>
        </div>
      </div>
    `;
    if (chart) chart.destroy();
    const { labels, data } = countVisitsPerMonth(rows);
    const ctx = document.getElementById('chart-kader-kunjungan').getContext('2d');
    chart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [{ label: 'Jumlah Kunjungan', data, backgroundColor: '#d97706' }],
      },
      options: { responsive: true, plugins: { legend: { display: false } } },
    });
  }

  function uniquePeople(rows, nameField) {
    const { norm } = BersahajaUtils;
    const map = new Map();
    rows.forEach((r) => {
      const key = [norm(r[nameField]), norm(r.kab), norm(r.kec), norm(r.desa), norm(r.pk)].join('|');
      const existing = map.get(key);
      if (!existing || String(r.bulan) > String(existing.bulan)) map.set(key, r);
    });
    return Array.from(map.values()).sort((a, b) => a[nameField].localeCompare(b[nameField]));
  }

  function renderDetail(rows) {
    const { norm } = BersahajaUtils;
    const people = uniquePeople(rows, 'nama_kader');

    document.getElementById('kader-tab-content').innerHTML = `
      <div class="list-detail">
        <div class="entity-list">
          <input type="search" id="kader-search" placeholder="Cari nama kader..." />
          <ul id="kader-list">
            ${people.map((p, i) => `<li data-idx="${i}">${p.nama_kader}</li>`).join('')}
          </ul>
        </div>
        <div class="detail-panel" id="kader-detail">
          <div class="empty-state">Pilih kader dari daftar untuk melihat detail.</div>
        </div>
      </div>
    `;

    function showDetail(p) {
      const fields = [
        ['Jenis Kelamin', p.jk], ['Umur', p.umur], ['Kontak', p.kontak],
        ['Kabupaten', p.kab], ['Kecamatan', p.kec], ['Desa', p.desa], ['Puskesmas', p.pk],
        ['Bulan data', p.bulan], ['ODDP didampingi', p.nama_oddp],
        ['Tgl Kunjungan 1', p.tgl_kunjungan1], ['Tgl Kunjungan 2', p.tgl_kunjungan2],
        ['Catatan', p.catatan], ['Staf Lapangan', p.co],
      ];
      document.getElementById('kader-detail').innerHTML = `
        <h3>${p.nama_kader}</h3>
        <dl>
          ${fields.map(([k, v]) => `<dt>${k}</dt><dd>${v == null || v === '' ? '-' : v}</dd>`).join('')}
        </dl>
      `;
    }

    document.getElementById('kader-list').addEventListener('click', (e) => {
      const li = e.target.closest('li');
      if (!li) return;
      document.querySelectorAll('#kader-list li').forEach((el) => el.classList.remove('active'));
      li.classList.add('active');
      showDetail(people[Number(li.dataset.idx)]);
    });

    document.getElementById('kader-search').addEventListener('input', (e) => {
      const q = norm(e.target.value);
      document.querySelectorAll('#kader-list li').forEach((li, i) => {
        li.style.display = norm(people[i].nama_kader).includes(q) ? '' : 'none';
      });
    });
  }

  function renderObservasi(rows) {
    const withObs = rows.filter((r) => r.hasil_observasi || r.tantangan || r.rtl);
    if (withObs.length === 0) {
      document.getElementById('kader-tab-content').innerHTML =
        '<div class="empty-state">Belum ada data hasil observasi/tantangan/RTL.</div>';
      return;
    }
    const { bulanLabel } = BersahajaUtils;
    document.getElementById('kader-tab-content').innerHTML = `
      <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr><th>Kader</th><th>ODDP</th><th>Bulan</th><th>Hasil Observasi</th><th>Tantangan</th><th>RTL</th></tr>
          </thead>
          <tbody>
            ${withObs.map((r) => `
              <tr>
                <td>${r.nama_kader || '-'}</td>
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

  window.BersahajaPages.renderKader = async function (setMainContent) {
    setMainContent('<div class="empty-state">Memuat data Kader...</div>');
    let rows;
    try {
      rows = await BersahajaAPI.getKader();
    } catch (err) {
      setMainContent(`<div class="empty-state">Gagal memuat data: ${err.message}</div>`);
      return;
    }

    setMainContent(`
      <h1 class="page-title">Kader</h1>
      <div class="tabs">
        <button data-tab="statistik" class="active">Statistik</button>
        <button data-tab="detail">Detail Kader</button>
        <button data-tab="observasi">Hasil Observasi</button>
      </div>
      <div id="kader-tab-content"></div>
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
