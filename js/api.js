// BERSAHAJA — lapisan akses data ke GAS endpoint (doGet, read-only, tanpa token)
(function () {
  const BASE = window.BERSAHAJA_CONFIG.GAS_ENDPOINT;

  // cache in-memory per sesi (tidak localStorage — data sensitif, tidak perlu persist)
  const cache = {};

  async function fetchSheet(action) {
    if (cache[action]) return cache[action];
    const res = await fetch(`${BASE}?action=${action}`);
    if (!res.ok) throw new Error(`HTTP ${res.status} saat mengambil data ${action}`);
    const json = await res.json();
    if (!json.success) throw new Error(json.error || `Gagal mengambil data ${action}`);
    cache[action] = json.rows || [];
    return cache[action];
  }

  window.BersahajaAPI = {
    getOddp: () => fetchSheet('oddp'),
    getCaregiver: () => fetchSheet('cg'),
    getKader: () => fetchSheet('kader'),
    getNakes: () => fetchSheet('nakes'),
    async getAll() {
      const [oddp, cg, kader, nakes] = await Promise.all([
        fetchSheet('oddp'),
        fetchSheet('cg'),
        fetchSheet('kader'),
        fetchSheet('nakes'),
      ]);
      return { oddp, cg, kader, nakes };
    },
    clearCache() {
      Object.keys(cache).forEach((k) => delete cache[k]);
    },
  };
})();
