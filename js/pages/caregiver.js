// BERSAHAJA — halaman Caregiver: tab Statistik (5 chart tren domain) + tab Detail
window.BersahajaPages = window.BersahajaPages || {};

(function () {
  const DOMAINS = [
    { key: 'fisik', label: 'Fisik' },
    { key: 'ppdprk', label: 'Pengetahuan Disabilitas Psikososial & Rehabilitasi' },
    { key: 'pp', label: 'Pendampingan Pengobatan' },
    { key: 'adl', label: 'ADL (dari sisi Caregiver)' },
    { key: 'advokasi', label: 'Advokasi' },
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
            <canvas id="chart-cg-${d.key}"></canvas>
          </div>
        `).join('')}
      </div>
    `;
    document.getElementById('cg-tab-content').innerHTML = html;

    destroyCharts();
    DOMAINS.forEach((d) => {
      const data = months.map((m) => {
        const vals = rows.filter((r) => normBulan(r.bulan) === m).map((r) => Number(r[d.key]));
        return avg(vals);
      });
      const ctx = document.getElementById(`chart-cg-${d.key}`).getContext('2d');
      charts.push(new Chart(ctx, {
        type: 'line',
        data: {
          labels: months.map(bulanLabel),
          datasets: [{
            label: d.label,
            data,
            borderColor: '#059669',
            backgroundColor: 'rgba(5,150,105,0.1)',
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
          <input type="search" id="cg-search" placeholder="Cari nama caregiver..." />
          <ul id="cg-list">
            ${people.map((p, i) => `<li data-idx="${i}">${p.nama}</li>`).join('')}
          </ul>
        </div>
        <div class="detail-panel" id="cg-detail">
          <div class="empty-state">Pilih caregiver dari daftar untuk melihat detail.</div>
        </div>
      </div>
    `;
    document.getElementById('cg-tab-content').innerHTML = html;

    function showDetail(p) {
      const fields = [
        ['ODDP yang didampingi', p.nama_pendampingan],
        ['Jenis Kelamin', p.jk], ['Umur', p.umur], ['Profesi', p.profesi],
        ['Kabupaten', p.kab], ['Kecamatan', p.kec], ['Desa', p.desa], ['Puskesmas', p.pk],
        ['Bulan data', p.bulan], ['Kode IR', p.kode_ir], ['Kader', p.kader],
        ['Fisik', p.fisik], ['Pengetahuan Disabilitas Psikososial & Rehabilitasi', p.ppdprk],
        ['Pendampingan Pengobatan', p.pp], ['ADL', p.adl], ['Advokasi', p.advokasi],
        ['Ket. Fisik', p.ket_fisik], ['Ket. PPDPRK', p.ket_ppdprk],
        ['Ket. Pendampingan Pengobatan', p.ket_pp], ['Ket. ADL', p.ket_adl], ['Ket. Advokasi', p.ket_advokasi],
        ['Catatan', p.catatan], ['Staf Lapangan', p.co],
      ];
      document.getElementById('cg-detail').innerHTML = `
        <h3>${p.nama}</h3>
        <dl>
          ${fields.map(([k, v]) => `<dt>${k}</dt><dd>${v == null || v === '' ? '-' : v}</dd>`).join('')}
        </dl>
      `;
    }

    document.getElementById('cg-list').addEventListener('click', (e) => {
      const li = e.target.closest('li');
      if (!li) return;
      document.querySelectorAll('#cg-list li').forEach((el) => el.classList.remove('active'));
      li.classList.add('active');
      showDetail(people[Number(li.dataset.idx)]);
    });

    document.getElementById('cg-search').addEventListener('input', (e) => {
      const q = norm(e.target.value);
      document.querySelectorAll('#cg-list li').forEach((li, i) => {
        li.style.display = norm(people[i].nama).includes(q) ? '' : 'none';
      });
    });
  }

  window.BersahajaPages.renderCaregiver = async function (setMainContent) {
    setMainContent('<div class="empty-state">Memuat data Caregiver...</div>');
    let rows;
    try {
      rows = await BersahajaAPI.getCaregiver();
    } catch (err) {
      setMainContent(`<div class="empty-state">Gagal memuat data: ${err.message}</div>`);
      return;
    }

    setMainContent(`
      <h1 class="page-title">Caregiver</h1>
      <div class="tabs">
        <button data-tab="statistik" class="active">Statistik</button>
        <button data-tab="detail">Detail Caregiver</button>
      </div>
      <div id="cg-tab-content"></div>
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
