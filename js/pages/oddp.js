// BERSAHAJA — halaman ODDP: tab Statistik (5 chart tren domain) + tab Detail
window.BersahajaPages = window.BersahajaPages || {};

(function () {
  const DOMAINS = [
    { key: 'adl', label: 'ADL (Activity Daily Living)' },
    { key: 'peng', label: 'Pengobatan' },
    { key: 'sosial', label: 'Aktivitas Sosial' },
    { key: 'prod', label: 'Aktivitas Produktif' },
    { key: 'kom', label: 'Komunikasi' },
  ];

  let charts = [];
  function destroyCharts() {
    charts.forEach((c) => c.destroy());
    charts = [];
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

    destroyCharts();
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
          datasets: [{
            label: d.label,
            data,
            borderColor: '#2563eb',
            backgroundColor: 'rgba(37,99,235,0.1)',
            tension: 0.3,
            fill: true,
          }],
        },
        options: {
          responsive: true,
          scales: { y: { min: 0, max: 3 } },
          plugins: { legend: { display: false } },
        },
      }));
    });
  }

  function renderDetail(rows) {
    const { norm } = BersahajaUtils;
    // daftar ODDP unik (nama + lokasi), ambil data terbaru (bulan terbesar) sebagai representasi
    const map = new Map();
    rows.forEach((r) => {
      const key = [norm(r.nama), norm(r.kab), norm(r.kec), norm(r.desa), norm(r.pk)].join('|');
      const existing = map.get(key);
      if (!existing || String(r.bulan) > String(existing.bulan)) map.set(key, r);
    });
    const people = Array.from(map.values()).sort((a, b) => a.nama.localeCompare(b.nama));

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
      document.getElementById('oddp-detail').innerHTML = `
        <h3>${p.nama}</h3>
        <dl>
          ${fields.map(([k, v]) => `<dt>${k}</dt><dd>${v == null || v === '' ? '-' : v}</dd>`).join('')}
        </dl>
      `;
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

  window.BersahajaPages.renderOddp = async function (setMainContent) {
    setMainContent('<div class="empty-state">Memuat data ODDP...</div>');
    let rows;
    try {
      rows = await BersahajaAPI.getOddp();
    } catch (err) {
      setMainContent(`<div class="empty-state">Gagal memuat data: ${err.message}</div>`);
      return;
    }

    setMainContent(`
      <h1 class="page-title">ODDP</h1>
      <div class="tabs">
        <button data-tab="statistik" class="active">Statistik</button>
        <button data-tab="detail">Detail ODDP</button>
      </div>
      <div id="oddp-tab-content"></div>
    `);

    renderStatistik(rows);

    document.querySelectorAll('.tabs button').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tabs button').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        if (btn.dataset.tab === 'statistik') renderStatistik(rows);
        else renderDetail(rows);
      });
    });
  };
})();
