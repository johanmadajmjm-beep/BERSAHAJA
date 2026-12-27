// BERSAHAJA — utilitas normalisasi, dedup, dan router sederhana

// daftarkan plugin Chart.js untuk menampilkan label angka langsung pada grafik
if (typeof Chart !== 'undefined' && typeof ChartDataLabels !== 'undefined') {
  Chart.register(ChartDataLabels);
}

function norm(s) {
  return (s == null ? '' : String(s)).trim().toLowerCase();
}

function normBulan(b) {
  if (!b) return '';
  b = String(b).trim();
  let m = b.match(/^(\d{1,2})[\/\-](\d{4})$/);
  if (m) return m[2] + '-' + m[1].padStart(2, '0');
  m = b.match(/^(\d{4})[\/\-](\d{1,2})$/);
  if (m) return m[1] + '-' + m[2].padStart(2, '0');
  return b;
}

function bulanLabel(b) {
  const nb = normBulan(b);
  const m = nb.match(/^(\d{4})-(\d{2})$/);
  if (!m) return b || '';
  const names = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
  const idx = parseInt(m[2], 10) - 1;
  return (names[idx] || m[2]) + '-' + m[1].slice(2);
}

// hitung nilai unik berdasarkan satu atau lebih kolom (digabung sebagai kunci)
function countUnique(rows, keyFn) {
  const set = new Set();
  for (const r of rows) {
    const k = keyFn(r);
    if (k) set.add(k);
  }
  return set.size;
}

function uniqueLocationCount(rows, field) {
  return countUnique(rows, (r) => norm(r[field]));
}

// dedup baris individu (ODDP/Caregiver) berdasarkan nama+lokasi, ambil data terbaru per bulan
function uniquePeople(rows, nameField) {
  const map = new Map();
  for (const r of rows) {
    const key = [norm(r[nameField]), norm(r.kab), norm(r.kec), norm(r.desa), norm(r.pk)].join('|');
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(r);
  }
  return map;
}

// urutkan daftar bulan unik (YYYY-MM) secara kronologis
function sortedMonths(rows) {
  const set = new Set(rows.map((r) => normBulan(r.bulan)).filter(Boolean));
  return Array.from(set).sort();
}

function groupByMonth(rows) {
  const map = new Map();
  for (const r of rows) {
    const key = normBulan(r.bulan);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(r);
  }
  return map;
}

function avg(nums) {
  const valid = nums.filter((n) => typeof n === 'number' && !isNaN(n));
  if (!valid.length) return null;
  return Math.round((valid.reduce((a, b) => a + b, 0) / valid.length) * 10) / 10;
}

// --- router hash sederhana ---
const Router = {
  routes: {},
  on(path, handler) {
    this.routes[path] = handler;
    return this;
  },
  start() {
    window.addEventListener('hashchange', () => this.resolve());
    this.resolve();
  },
  resolve() {
    const hash = window.location.hash.replace(/^#\/?/, '') || 'beranda';
    const [path] = hash.split('?');
    const handler = this.routes[path] || this.routes['notfound'];
    if (handler) handler();
    document.querySelectorAll('.sidebar nav a').forEach((a) => {
      a.classList.toggle('active', a.getAttribute('href') === '#/' + path);
    });
  },
};

window.BersahajaUtils = {
  norm, normBulan, bulanLabel, countUnique, uniqueLocationCount,
  uniquePeople, sortedMonths, groupByMonth, avg,
};
window.Router = Router;
