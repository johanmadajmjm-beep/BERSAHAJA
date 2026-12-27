// BERSAHAJA — halaman Beranda: ringkasan angka unik lintas 4 sheet
window.BersahajaPages = window.BersahajaPages || {};

window.BersahajaPages.renderBeranda = async function (setMainContent) {
  const { norm } = BersahajaUtils;
  setMainContent('<div class="empty-state">Memuat data beranda...</div>');

  let data;
  try {
    data = await BersahajaAPI.getAll();
  } catch (err) {
    setMainContent(`<div class="empty-state">Gagal memuat data: ${err.message}</div>`);
    return;
  }

  const { oddp, cg, kader, nakes } = data;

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

  const html = `
    <h1 class="page-title">Beranda</h1>
    <div class="stat-grid">
      ${stats.map((s) => `
        <div class="stat-card">
          <div class="label">${s.label}</div>
          <div class="value">${s.value}</div>
        </div>
      `).join('')}
    </div>
  `;
  setMainContent(html);
};
