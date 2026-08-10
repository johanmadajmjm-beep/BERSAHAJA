/* ═══════════════════════════════════════════════════════════════
   ai-assistant-keswa.js — Asisten BERSAHAJA v1.0 | Gemini Function Calling
   Build: 2026-08-09
   Dashboard kesehatan jiwa (Keswa) — ODDP, Caregiver, Kader, Nakes

   Sistem SAMA PERSIS dengan asisten YAI-PB:
   • Gemini (gemini-flash-latest) = reasoning layer — pilih function, jawab natural
   • Function = data layer — query langsung ke data mentah di memory browser
   • Gemini dipanggil lewat GAS proxy (action=aiProxy) → API key aman, bebas CORS
   • Loop multi-ronde — Gemini boleh panggil function berkali-kali sampai siap jawab

   Alur:
   User → Gemini pilih functionCall → SISTEM hitung dari data lokal
        → hasil (functionResponse) balik ke Gemini → Gemini jawab natural

   Data: assistant menarik SENDIRI field mentah lengkap via fetchOne (token
   dari localStorage), disimpan ke window.RAWKESWA. Ini berbeda dari DATA
   ringkas yang dipakai chart overview — assistant butuh field lengkap
   (skor ADL, diagnosa, kekambuhan, dll) yang tidak ada di DATA ringkas.
═══════════════════════════════════════════════════════════════ */

/* ══════════════════════════════════════════════════
   KONFIGURASI
══════════════════════════════════════════════════ */
var AI_PROXY_URL  = (typeof GAS_URL !== 'undefined') ? GAS_URL : (window.GAS_URL || '');
var AI_MODEL      = 'gemini-flash-latest';
var AI_MAX_TOKENS = 1024;

/* Data mentah keswa — diisi saat init */
window.RAWKESWA = { oddp: [], cg: [], kader: [], nakes: [] };

/* ══════════════════════════════════════════════════
   HELPER NORMALISASI (selaras dengan overview.html)
══════════════════════════════════════════════════ */
function kNormJK(v) {
  var s = String(v || '').trim().toUpperCase();
  if (s.charAt(0) === 'L') return 'L';
  if (s.charAt(0) === 'P') return 'P';
  return '';
}
function kYN(v) {
  var s = String(v || '').trim().toLowerCase();
  if (s === 'ya' || s === 'y') return 'Ya';
  if (s === 'tidak' || s === 't') return 'Tidak';
  return '';
}
function kNormBulan(v) {
  if (v === null || v === undefined || v === '') return '';
  var s = String(v).trim();
  var m = s.match(/^(\d{4})-(\d{2})$/);
  if (m) return m[1] + '-' + m[2];
  if (/^\d{1,2}\/\d{4}$/.test(s)) { var q = s.split('/'); return q[1] + '-' + String(parseInt(q[0])).padStart(2, '0'); }
  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(s)) { var w = s.split('/'); return w[2] + '-' + String(parseInt(w[1])).padStart(2, '0'); }
  if (/^\d+(\.\d+)?$/.test(s)) {
    var sn = parseFloat(s);
    if (sn > 20000 && sn < 80000) {
      var ds = new Date(Date.UTC(1899, 11, 30) + Math.round(sn) * 86400000);
      return ds.getUTCFullYear() + '-' + String(ds.getUTCMonth() + 1).padStart(2, '0');
    }
  }
  if (/\d{4}-\d{2}-\d{2}/.test(s)) {
    var d = new Date(s);
    if (!isNaN(d)) { var l = new Date(d.getTime() + 8 * 3600 * 1000); return l.getUTCFullYear() + '-' + String(l.getUTCMonth() + 1).padStart(2, '0'); }
  }
  return s;
}
function kNormDiag(d) {
  var s = String(d || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!s) return '';
  if (/sk[iy]?[sz]of|skizof|skisof|schizo/.test(s)) return 'Skizofrenia';
  if (s.indexOf('bipolar') >= 0) return 'Bipolar';
  if (s.indexOf('depres') >= 0) return 'Depresi';
  if (s.indexOf('cemas') >= 0 || s.indexOf('anxiet') >= 0) return 'Gangguan Cemas';
  if (s.indexOf('perkembang') >= 0) return 'Gangguan Perkembangan';
  if (s.indexOf('psikotik') >= 0 || s.indexOf('psikosis') >= 0) return 'Psikotik Lain';
  if (s.indexOf('epilep') >= 0) return 'Epilepsi';
  if (s.indexOf('retard') >= 0 || s.indexOf('disabilitas intelekt') >= 0) return 'Retardasi Mental';
  return d ? String(d).trim() : '';
}
function kNormKeparahan(v) {
  var s = String(v || '').trim().toLowerCase();
  if (s.indexOf('ringan') >= 0) return 'Ringan';
  if (s.indexOf('sedang') >= 0) return 'Sedang';
  if (s.indexOf('berat') >= 0) return 'Berat';
  return '';
}

/* Helper umum */
function kMatchStr(val, filter) {
  if (!filter) return true;
  return String(val || '').toLowerCase().indexOf(String(filter).toLowerCase()) > -1;
}
function kMatchBulan(rowBulan, bulan, tahun) {
  if (!bulan && !tahun) return true;
  var b = kNormBulan(rowBulan);
  if (!/^\d{4}-\d{2}$/.test(b)) return false;
  if (tahun && parseInt(b.slice(0, 4)) !== tahun) return false;
  if (bulan && parseInt(b.slice(5, 7)) !== bulan) return false;
  return true;
}
function kUniqCount(arr, keyFn) {
  var s = {};
  arr.forEach(function(r) { var k = keyFn(r); if (k) s[k] = 1; });
  return Object.keys(s).length;
}
/* Normalisasi teks + kunci unik komposit (nama + kab + desa + puskesmas),
   selaras dengan overview.html & halaman dashboard. pkField = 'pk' atau 'asal_pk'. */
function kNormTxt(v) { return String(v == null ? '' : v).trim().toLowerCase().replace(/\s+/g, ' '); }
function kCompKey(r, nameField, pkField) {
  var nm = kNormTxt(r[nameField]);
  if (!nm) return '';
  return nm + '|' + kNormTxt(r.kab) + '|' + kNormTxt(r.desa) + '|' + kNormTxt(r[pkField]);
}
/* Dedupe ke orang unik, ambil baris TERBARU (bulan terbesar) per orang.
   nameField+pkField default untuk ODDP: 'nama'+'pk'. */
function kDedupeLatest(arr, nameField, pkField) {
  var m = {};
  arr.slice().sort(function(a, b) {
    return String(kNormBulan(a.bulan)) < String(kNormBulan(b.bulan)) ? -1 : 1;
  }).forEach(function(r) {
    var k = kCompKey(r, nameField, pkField);
    if (k) m[k] = r; // yang terakhir menang = bulan terbaru
  });
  return Object.keys(m).map(function(k) { return m[k]; });
}
function kGroupCount(arr, keyFn) {
  var g = {};
  arr.forEach(function(r) {
    var k = keyFn(r); if (!k) k = 'Tidak Diisi';
    g[k] = (g[k] || 0) + 1;
  });
  return g;
}
function kSortDesc(objCount, topN) {
  var s = Object.entries(objCount).sort(function(a, b) { return b[1] - a[1]; });
  if (topN) s = s.slice(0, topN);
  return s;
}
function kAvg(arr, valFn) {
  var vals = arr.map(valFn).filter(function(v) { return typeof v === 'number' && !isNaN(v); });
  if (!vals.length) return null;
  var sum = vals.reduce(function(a, b) { return a + b; }, 0);
  return Math.round((sum / vals.length) * 100) / 100;
}
function kNum(v) {
  var n = parseFloat(v);
  return isNaN(n) ? null : n;
}

/* ══════════════════════════════════════════════════
   1. FUNCTION DECLARATIONS (format Gemini)
══════════════════════════════════════════════════ */
var KESWA_FUNCTION_DECLARATIONS = [

  /* ────────── ODDP ────────── */
  {
    name: 'getODDPCount',
    description: 'Hitung jumlah ODDP (Orang Dengan Disabilitas Psikososial) sesuai filter. ' +
      'Gunakan untuk "berapa jumlah ODDP", "berapa pasien". Semua parameter opsional — ' +
      'jangan kirim parameter yang tidak disebut user.',
    parameters: {
      type: 'object',
      properties: {
        kab:       { type: 'string',  description: 'Kabupaten. Kosongkan = semua.' },
        kec:       { type: 'string',  description: 'Kecamatan. Kosongkan = semua.' },
        desa:      { type: 'string',  description: 'Desa. Kosongkan = semua.' },
        pk:        { type: 'string',  description: 'Puskesmas (PK). Kosongkan = semua.' },
        jk:        { type: 'string',  enum: ['L', 'P'], description: 'Jenis kelamin. Kosongkan = semua.' },
        diagnosa:  { type: 'string',  description: 'Diagnosa (Skizofrenia/Bipolar/Depresi/dll). Kosongkan = semua.' },
        keparahan: { type: 'string',  enum: ['Ringan', 'Sedang', 'Berat'], description: 'Tingkat keparahan. Kosongkan = semua.' },
        bpjs:      { type: 'string',  enum: ['Ya', 'Tidak'], description: 'Kepesertaan BPJS. Kosongkan = semua.' },
        bulan:     { type: 'integer', description: 'Bulan 1-12. Kosongkan = semua.' },
        tahun:     { type: 'integer', description: 'Tahun. Kosongkan = semua.' }
      }
    }
  },

  {
    name: 'getODDPByDiagnosa',
    description: 'Sebaran ODDP per DIAGNOSA (Skizofrenia, Bipolar, Depresi, dll), terurut dari terbanyak. ' +
      'Gunakan untuk "diagnosa apa yang paling banyak", "sebaran gangguan jiwa".',
    parameters: {
      type: 'object',
      properties: {
        kec:   { type: 'string',  description: 'Filter kecamatan. Kosongkan = semua.' },
        bulan: { type: 'integer', description: 'Filter bulan. Kosongkan = semua.' },
        tahun: { type: 'integer', description: 'Filter tahun. Kosongkan = semua.' }
      }
    }
  },

  {
    name: 'getODDPByKeparahan',
    description: 'Sebaran ODDP per tingkat KEPARAHAN (Ringan/Sedang/Berat). ' +
      'Gunakan untuk "berapa yang berat", "distribusi keparahan".',
    parameters: {
      type: 'object',
      properties: {
        kec:   { type: 'string',  description: 'Filter kecamatan. Kosongkan = semua.' },
        bulan: { type: 'integer', description: 'Filter bulan. Kosongkan = semua.' },
        tahun: { type: 'integer', description: 'Filter tahun. Kosongkan = semua.' }
      }
    }
  },

  {
    name: 'getODDPByWilayah',
    description: 'Sebaran jumlah ODDP per WILAYAH (kecamatan, desa, atau puskesmas), terurut terbanyak. ' +
      'Gunakan untuk "wilayah mana yang paling banyak ODDP", "ranking per kecamatan/desa/puskesmas".',
    parameters: {
      type: 'object',
      properties: {
        group_by: { type: 'string', enum: ['kecamatan', 'desa', 'pk'], description: 'Level pengelompokan (pk = puskesmas).' },
        bulan:    { type: 'integer', description: 'Filter bulan. Kosongkan = semua.' },
        tahun:    { type: 'integer', description: 'Filter tahun. Kosongkan = semua.' },
        top_n:    { type: 'integer', description: 'Ambil N teratas. Kosongkan = semua.' }
      },
      required: ['group_by']
    }
  },

  {
    name: 'getODDPProfile',
    description: 'Cari data satu ODDP berdasarkan nama. ' +
      'Gunakan saat user menyebut nama pasien spesifik dan menanyakan datanya.',
    parameters: {
      type: 'object',
      properties: {
        nama: { type: 'string', description: 'Nama ODDP (sebagian nama boleh).' }
      },
      required: ['nama']
    }
  },

  {
    name: 'getODDPScoreAvg',
    description: 'Rata-rata SKOR fungsi ODDP: ADL (aktivitas harian), pengetahuan, sosial, produktivitas, komunikasi. ' +
      'Skor ini indikator tingkat pemulihan. Gunakan untuk "rata-rata skor ADL", ' +
      '"bagaimana capaian fungsi sosial pasien", "skor pemulihan".',
    parameters: {
      type: 'object',
      properties: {
        kec:       { type: 'string',  description: 'Filter kecamatan. Kosongkan = semua.' },
        diagnosa:  { type: 'string',  description: 'Filter diagnosa. Kosongkan = semua.' },
        bulan:     { type: 'integer', description: 'Filter bulan. Kosongkan = semua.' },
        tahun:     { type: 'integer', description: 'Filter tahun. Kosongkan = semua.' }
      }
    }
  },

  {
    name: 'getKekambuhanStats',
    description: 'Statistik KEKAMBUHAN ODDP. Gunakan untuk "berapa yang kambuh", ' +
      '"tingkat kekambuhan", "pasien dengan riwayat kambuh".',
    parameters: {
      type: 'object',
      properties: {
        kec:   { type: 'string',  description: 'Filter kecamatan. Kosongkan = semua.' },
        bulan: { type: 'integer', description: 'Filter bulan. Kosongkan = semua.' },
        tahun: { type: 'integer', description: 'Filter tahun. Kosongkan = semua.' }
      }
    }
  },

  {
    name: 'getBPJSCoverage',
    description: 'Cakupan kepesertaan BPJS di kalangan ODDP (berapa Ya vs Tidak, persentase). ' +
      'Gunakan untuk "berapa yang punya BPJS", "cakupan jaminan kesehatan".',
    parameters: {
      type: 'object',
      properties: {
        kec:   { type: 'string',  description: 'Filter kecamatan. Kosongkan = semua.' },
        bulan: { type: 'integer', description: 'Filter bulan. Kosongkan = semua.' },
        tahun: { type: 'integer', description: 'Filter tahun. Kosongkan = semua.' }
      }
    }
  },

  {
    name: 'getFaskesVisit',
    description: 'Statistik kunjungan ODDP ke FASKES (fasilitas kesehatan): berapa yang berkunjung vs tidak. ' +
      'Gunakan untuk "berapa yang mengunjungi faskes", "akses layanan kesehatan".',
    parameters: {
      type: 'object',
      properties: {
        kec:   { type: 'string',  description: 'Filter kecamatan. Kosongkan = semua.' },
        bulan: { type: 'integer', description: 'Filter bulan. Kosongkan = semua.' },
        tahun: { type: 'integer', description: 'Filter tahun. Kosongkan = semua.' }
      }
    }
  },

  /* ────────── CAREGIVER ────────── */
  {
    name: 'getCaregiverStats',
    description: 'Statistik CAREGIVER (pendamping ODDP): jumlah, sebaran gender, rata-rata skor kemampuan ' +
      '(fisik, PPDPRK, PP, ADL, advokasi). Gunakan untuk "berapa caregiver", "kemampuan pendamping".',
    parameters: {
      type: 'object',
      properties: {
        kec:   { type: 'string',  description: 'Filter kecamatan. Kosongkan = semua.' },
        bulan: { type: 'integer', description: 'Filter bulan. Kosongkan = semua.' },
        tahun: { type: 'integer', description: 'Filter tahun. Kosongkan = semua.' }
      }
    }
  },

  /* ────────── KADER ────────── */
  {
    name: 'getKaderActivity',
    description: 'Aktivitas KADER kesehatan jiwa: jumlah kader, jumlah kunjungan ke ODDP. ' +
      'Gunakan untuk "berapa kader aktif", "berapa kunjungan kader".',
    parameters: {
      type: 'object',
      properties: {
        kec:   { type: 'string',  description: 'Filter kecamatan. Kosongkan = semua.' },
        bulan: { type: 'integer', description: 'Filter bulan. Kosongkan = semua.' },
        tahun: { type: 'integer', description: 'Filter tahun. Kosongkan = semua.' }
      }
    }
  },

  {
    name: 'getKaderPerformance',
    description: 'Ranking KADER berdasarkan jumlah kunjungan/laporan. ' +
      'Gunakan untuk "kader mana yang paling aktif", "kinerja kader".',
    parameters: {
      type: 'object',
      properties: {
        bulan: { type: 'integer', description: 'Filter bulan. Kosongkan = semua.' },
        tahun: { type: 'integer', description: 'Filter tahun. Kosongkan = semua.' },
        top_n: { type: 'integer', description: 'Ambil N teratas. Kosongkan = semua.' }
      }
    }
  },

  /* ────────── NAKES ────────── */
  {
    name: 'getNakesActivity',
    description: 'Aktivitas NAKES (tenaga kesehatan): jumlah nakes, jumlah kunjungan, sebaran per puskesmas asal. ' +
      'Gunakan untuk "berapa nakes", "kunjungan tenaga kesehatan".',
    parameters: {
      type: 'object',
      properties: {
        kec:   { type: 'string',  description: 'Filter kecamatan. Kosongkan = semua.' },
        bulan: { type: 'integer', description: 'Filter bulan. Kosongkan = semua.' },
        tahun: { type: 'integer', description: 'Filter tahun. Kosongkan = semua.' }
      }
    }
  },

  /* ────────── PROFIL & RIWAYAT INDIVIDU (4 sheet) ────────── */
  {
    name: 'getODDPProfileFull',
    description: 'Profil LENGKAP satu ODDP + riwayat perkembangan seluruh bulan (kronologis): status klinis, ' +
      'keparahan, kekambuhan, skor fungsi (ADL/pengetahuan/sosial/produktivitas/komunikasi), BPJS, kunjungan faskes, ' +
      'rekomendasi, tindakan non-farmakologi, pihak terlibat, pendamping, kader. ' +
      'Gunakan untuk "bagaimana perkembangan [nama]", "riwayat pasien [nama]", "profil lengkap [nama]", ' +
      '"status [nama] dari waktu ke waktu".',
    parameters: {
      type: 'object',
      properties: { nama: { type: 'string', description: 'Nama ODDP (sebagian nama boleh).' } },
      required: ['nama']
    }
  },
  {
    name: 'getCaregiverProfile',
    description: 'Profil LENGKAP satu caregiver/pendamping + riwayat perkembangan kemampuan lintas bulan ' +
      '(skor fisik, PPDPRK, PP, ADL, advokasi + keterangannya). Cari berdasarkan nama pendamping. ' +
      'Gunakan untuk "perkembangan caregiver [nama]", "kemampuan pendamping [nama]", "riwayat caregiver [nama]".',
    parameters: {
      type: 'object',
      properties: { nama: { type: 'string', description: 'Nama caregiver/pendamping (kolom nama_pendampingan; sebagian nama boleh).' } },
      required: ['nama']
    }
  },
  {
    name: 'getKaderProfile',
    description: 'Profil LENGKAP satu kader + seluruh riwayat kunjungan: ODDP yang dikunjungi, tanggal kunjungan, ' +
      'hasil observasi, tantangan, rencana tindak lanjut (RTL). ' +
      'Gunakan untuk "kader [nama] mengunjungi siapa saja", "aktivitas kader [nama]", "observasi kader [nama]", ' +
      '"kinerja kader [nama]".',
    parameters: {
      type: 'object',
      properties: { nama: { type: 'string', description: 'Nama kader (sebagian nama boleh).' } },
      required: ['nama']
    }
  },
  {
    name: 'getNakesProfile',
    description: 'Profil LENGKAP satu tenaga kesehatan (nakes) + seluruh riwayat kunjungan: ODDP yang ditangani, ' +
      'jabatan, asal puskesmas, tanggal, jenis kunjungan, hasil observasi, tantangan, RTL. ' +
      'Gunakan untuk "nakes [nama] menangani siapa", "aktivitas nakes [nama]", "kunjungan nakes [nama]".',
    parameters: {
      type: 'object',
      properties: { nama: { type: 'string', description: 'Nama nakes (sebagian nama boleh).' } },
      required: ['nama']
    }
  },

  /* ────────── RELASI & KUNJUNGAN PER ODDP ────────── */
  {
    name: 'getODDPCareTeam',
    description: 'Tim yang menangani satu ODDP: pendamping/caregiver, kader, dan nakes yang tercatat mendampingi/ ' +
      'mengunjungi ODDP tersebut. Gunakan untuk "siapa saja yang menangani [nama ODDP]", "tim pendamping [nama]", ' +
      '"kader dan nakes untuk [nama ODDP]".',
    parameters: {
      type: 'object',
      properties: { nama: { type: 'string', description: 'Nama ODDP (sebagian nama boleh).' } },
      required: ['nama']
    }
  },
  {
    name: 'getKunjunganByODDP',
    description: 'Semua catatan kunjungan (dari kader DAN nakes) untuk satu ODDP tertentu, kronologis: tanggal, ' +
      'oleh siapa, hasil observasi, tantangan, RTL. Gunakan untuk "riwayat kunjungan untuk [nama ODDP]", ' +
      '"[nama ODDP] sudah dikunjungi siapa saja dan hasilnya".',
    parameters: {
      type: 'object',
      properties: { nama: { type: 'string', description: 'Nama ODDP (sebagian nama boleh).' } },
      required: ['nama']
    }
  },

  /* ────────── PENCARIAN & DAFTAR ────────── */
  {
    name: 'searchCatatan',
    description: 'Cari kata kunci di dalam catatan lapangan lintas sheet: observasi, tantangan, RTL, rekomendasi, ' +
      'non-farmakologi. Gunakan untuk "adakah kasus yang menyebut [kata]", "cari catatan tentang [kata]", ' +
      '"tantangan apa yang sering muncul terkait [kata]".',
    parameters: {
      type: 'object',
      properties: {
        kata: { type: 'string', description: 'Kata/frasa yang dicari dalam catatan.' },
        sumber: { type: 'string', description: 'Batasi sumber: oddp|cg|kader|nakes. Kosongkan = semua.' }
      },
      required: ['kata']
    }
  },
  {
    name: 'getDaftarNama',
    description: 'Daftar nama individu (ODDP, caregiver, kader, atau nakes) yang unik pada wilayah/periode tertentu. ' +
      'Gunakan untuk "sebutkan nama-nama ODDP di [desa]", "daftar kader di [kecamatan]", "siapa saja caregiver di [wilayah]".',
    parameters: {
      type: 'object',
      properties: {
        jenis: { type: 'string', description: 'oddp|cg|kader|nakes. WAJIB.' },
        kec:   { type: 'string', description: 'Filter kecamatan. Kosongkan = semua.' },
        desa:  { type: 'string', description: 'Filter desa. Kosongkan = semua.' },
        pk:    { type: 'string', description: 'Filter puskesmas. Kosongkan = semua.' },
        bulan: { type: 'integer', description: 'Filter bulan. Kosongkan = semua.' },
        tahun: { type: 'integer', description: 'Filter tahun. Kosongkan = semua.' }
      },
      required: ['jenis']
    }
  },

  /* ────────── REKAP WILAYAH & TREN ────────── */
  {
    name: 'getWilayahDetail',
    description: 'Rekap menyeluruh satu wilayah (desa atau kecamatan): jumlah ODDP unik, caregiver, kader, nakes, ' +
      'komposisi gender, diagnosa terbanyak, tingkat keparahan, cakupan BPJS & faskes. ' +
      'Gunakan untuk "rekap desa [nama]", "gambaran lengkap kecamatan [nama]", "profil wilayah [nama]".',
    parameters: {
      type: 'object',
      properties: {
        desa: { type: 'string', description: 'Nama desa. Isi salah satu antara desa/kec.' },
        kec:  { type: 'string', description: 'Nama kecamatan. Isi salah satu antara desa/kec.' },
        bulan: { type: 'integer', description: 'Filter bulan. Kosongkan = semua.' },
        tahun: { type: 'integer', description: 'Filter tahun. Kosongkan = semua.' }
      }
    }
  },
  {
    name: 'getTrenBulanan',
    description: 'Tren jumlah dari waktu ke waktu (per bulan): jumlah ODDP unik, caregiver, laporan kader, laporan nakes. ' +
      'Gunakan untuk "tren jumlah ODDP tiap bulan", "perkembangan cakupan dari waktu ke waktu", "grafik bulanan".',
    parameters: {
      type: 'object',
      properties: {
        jenis: { type: 'string', description: 'oddp|cg|kader|nakes. Kosongkan = oddp.' },
        kec:   { type: 'string', description: 'Filter kecamatan. Kosongkan = semua.' }
      }
    }
  },

  /* ────────── META ────────── */
  {
    name: 'getRingkasanKeswa',
    description: 'Ringkasan menyeluruh dashboard kesehatan jiwa dalam satu panggilan: total ODDP, caregiver, ' +
      'kader, nakes, komposisi gender ODDP, diagnosa terbanyak, cakupan BPJS. ' +
      'Gunakan untuk pertanyaan pembuka/umum: "ringkas kondisi program", "gambaran umum", "overview".',
    parameters: {
      type: 'object',
      properties: {
        bulan: { type: 'integer', description: 'Filter bulan. Kosongkan = semua.' },
        tahun: { type: 'integer', description: 'Filter tahun. Kosongkan = semua.' }
      }
    }
  }
];

var KESWA_TOOLS = [{ functionDeclarations: KESWA_FUNCTION_DECLARATIONS }];

/* ══════════════════════════════════════════════════
   2. FUNCTION EXECUTORS (query data mentah lokal)
══════════════════════════════════════════════════ */
var KESWA_EXECUTORS = {

  getODDPCount: function(p) {
    var rows = window.RAWKESWA.oddp.filter(function(r) {
      return kMatchStr(r.kab, p.kab)
          && kMatchStr(r.kec, p.kec)
          && kMatchStr(r.desa, p.desa)
          && kMatchStr(r.pk, p.pk)
          && (!p.jk || kNormJK(r.jk) === p.jk)
          && (!p.diagnosa || kMatchStr(kNormDiag(r.diagnosa), p.diagnosa))
          && (!p.keparahan || kNormKeparahan(r.keparahan) === p.keparahan)
          && (!p.bpjs || kYN(r.bpjs) === p.bpjs)
          && kMatchBulan(r.bulan, p.bulan, p.tahun);
    });
    var uniq = kDedupeLatest(rows, 'nama', 'pk');
    return {
      jumlah_oddp: uniq.length,
      laki_laki: uniq.filter(function(r) { return kNormJK(r.jk) === 'L'; }).length,
      perempuan: uniq.filter(function(r) { return kNormJK(r.jk) === 'P'; }).length,
      parameter: p
    };
  },

  getODDPByDiagnosa: function(p) {
    var rows = window.RAWKESWA.oddp.filter(function(r) {
      return kMatchStr(r.kec, p.kec) && kMatchBulan(r.bulan, p.bulan, p.tahun);
    });
    rows = kDedupeLatest(rows, 'nama', 'pk');
    var g = kGroupCount(rows, function(r) { return kNormDiag(r.diagnosa) || 'Tidak Diisi'; });
    var sorted = kSortDesc(g);
    return {
      total_oddp: rows.length,
      total_jenis_diagnosa: sorted.length,
      data: sorted.map(function(e) { return { diagnosa: e[0], jumlah: e[1] }; }),
      parameter: p
    };
  },

  getODDPByKeparahan: function(p) {
    var rows = window.RAWKESWA.oddp.filter(function(r) {
      return kMatchStr(r.kec, p.kec) && kMatchBulan(r.bulan, p.bulan, p.tahun);
    });
    rows = kDedupeLatest(rows, 'nama', 'pk');
    var g = kGroupCount(rows, function(r) { return kNormKeparahan(r.keparahan) || 'Tidak Diisi'; });
    var order = { 'Ringan': 1, 'Sedang': 2, 'Berat': 3, 'Tidak Diisi': 4 };
    var data = Object.entries(g).sort(function(a, b) { return (order[a[0]] || 9) - (order[b[0]] || 9); });
    return {
      total_oddp: rows.length,
      data: data.map(function(e) { return { keparahan: e[0], jumlah: e[1] }; }),
      parameter: p
    };
  },

  getODDPByWilayah: function(p) {
    var rows = window.RAWKESWA.oddp.filter(function(r) {
      return kMatchBulan(r.bulan, p.bulan, p.tahun);
    });
    rows = kDedupeLatest(rows, 'nama', 'pk');
    var field = p.group_by === 'desa' ? 'desa' : (p.group_by === 'pk' ? 'pk' : 'kec');
    var g = kGroupCount(rows, function(r) { return String(r[field] || '').trim(); });
    var sorted = kSortDesc(g, p.top_n).filter(function(e) { return e[0] && e[0] !== 'Tidak Diisi'; });
    return {
      group_by: p.group_by,
      total_wilayah: sorted.length,
      data: sorted.map(function(e) { return { wilayah: e[0], jumlah_oddp: e[1] }; }),
      parameter: p
    };
  },

  getODDPProfile: function(p) {
    // Diarahkan ke versi lengkap (tanpa potong 5 baris, kronologis).
    return KESWA_EXECUTORS.getODDPProfileFull(p);
  },

  getODDPScoreAvg: function(p) {
    var rows = window.RAWKESWA.oddp.filter(function(r) {
      return kMatchStr(r.kec, p.kec)
          && (!p.diagnosa || kMatchStr(kNormDiag(r.diagnosa), p.diagnosa))
          && kMatchBulan(r.bulan, p.bulan, p.tahun);
    });
    return {
      jumlah_oddp_dinilai: rows.length,
      rata_rata_skor: {
        adl:           kAvg(rows, function(r) { return kNum(r.adl); }),
        pengetahuan:   kAvg(rows, function(r) { return kNum(r.peng); }),
        sosial:        kAvg(rows, function(r) { return kNum(r.sosial); }),
        produktivitas: kAvg(rows, function(r) { return kNum(r.prod); }),
        komunikasi:    kAvg(rows, function(r) { return kNum(r.kom); })
      },
      catatan: 'Skor lebih tinggi = fungsi/pemulihan lebih baik.',
      parameter: p
    };
  },

  getKekambuhanStats: function(p) {
    var rows = window.RAWKESWA.oddp.filter(function(r) {
      return kMatchStr(r.kec, p.kec) && kMatchBulan(r.bulan, p.bulan, p.tahun);
    });
    rows = kDedupeLatest(rows, 'nama', 'pk');
    var g = kGroupCount(rows, function(r) {
      var s = String(r.kekambuhan || '').trim();
      return s || 'Tidak Diisi';
    });
    var sorted = kSortDesc(g);
    return {
      total_oddp: rows.length,
      data: sorted.map(function(e) { return { kekambuhan: e[0], jumlah: e[1] }; }),
      parameter: p
    };
  },

  getBPJSCoverage: function(p) {
    var rows = window.RAWKESWA.oddp.filter(function(r) {
      return kMatchStr(r.kec, p.kec) && kMatchBulan(r.bulan, p.bulan, p.tahun);
    });
    rows = kDedupeLatest(rows, 'nama', 'pk');
    var ya = rows.filter(function(r) { return kYN(r.bpjs) === 'Ya'; }).length;
    var tidak = rows.filter(function(r) { return kYN(r.bpjs) === 'Tidak'; }).length;
    var total = ya + tidak;
    return {
      total_oddp: rows.length,
      punya_bpjs: ya,
      tidak_punya_bpjs: tidak,
      tidak_diisi: rows.length - total,
      persen_cakupan: total > 0 ? (ya / total * 100).toFixed(1) + '%' : 'N/A',
      parameter: p
    };
  },

  getFaskesVisit: function(p) {
    var rows = window.RAWKESWA.oddp.filter(function(r) {
      return kMatchStr(r.kec, p.kec) && kMatchBulan(r.bulan, p.bulan, p.tahun);
    });
    rows = kDedupeLatest(rows, 'nama', 'pk');
    var ya = rows.filter(function(r) { return kYN(r.kunjungan_faskes) === 'Ya'; }).length;
    var tidak = rows.filter(function(r) { return kYN(r.kunjungan_faskes) === 'Tidak'; }).length;
    var total = ya + tidak;
    return {
      total_oddp: rows.length,
      mengunjungi_faskes: ya,
      tidak_mengunjungi: tidak,
      persen_kunjungan: total > 0 ? (ya / total * 100).toFixed(1) + '%' : 'N/A',
      parameter: p
    };
  },

  getCaregiverStats: function(p) {
    var rows = window.RAWKESWA.cg.filter(function(r) {
      return kMatchStr(r.kec, p.kec) && kMatchBulan(r.bulan, p.bulan, p.tahun);
    });
    rows = kDedupeLatest(rows, 'nama_pendampingan', 'pk');
    return {
      jumlah_caregiver: rows.length,
      laki_laki: rows.filter(function(r) { return kNormJK(r.jk) === 'L'; }).length,
      perempuan: rows.filter(function(r) { return kNormJK(r.jk) === 'P'; }).length,
      rata_rata_skor: {
        fisik:    kAvg(rows, function(r) { return kNum(r.fisik); }),
        ppdprk:   kAvg(rows, function(r) { return kNum(r.ppdprk); }),
        pp:       kAvg(rows, function(r) { return kNum(r.pp); }),
        adl:      kAvg(rows, function(r) { return kNum(r.adl); }),
        advokasi: kAvg(rows, function(r) { return kNum(r.advokasi); })
      },
      catatan: 'Skor lebih tinggi = kemampuan caregiver lebih baik.',
      parameter: p
    };
  },

  getKaderActivity: function(p) {
    var rows = window.RAWKESWA.kader.filter(function(r) {
      return kMatchStr(r.kec, p.kec) && kMatchBulan(r.bulan, p.bulan, p.tahun);
    });
    var kaderUniq = kUniqCount(rows, function(r) { return kCompKey(r, 'nama_kader', 'pk'); });
    var oddpDidampingi = kUniqCount(rows, function(r) { return kCompKey(r, 'nama_oddp', 'pk'); });
    return {
      jumlah_laporan_kunjungan: rows.length,
      jumlah_kader_aktif: kaderUniq,
      jumlah_oddp_didampingi: oddpDidampingi,
      parameter: p
    };
  },

  getKaderPerformance: function(p) {
    var rows = window.RAWKESWA.kader.filter(function(r) {
      return kMatchBulan(r.bulan, p.bulan, p.tahun);
    });
    var g = kGroupCount(rows, function(r) { return String(r.nama_kader || '').trim(); });
    var sorted = kSortDesc(g, p.top_n).filter(function(e) { return e[0] && e[0] !== 'Tidak Diisi'; });
    return {
      total_kader: sorted.length,
      data: sorted.map(function(e) { return { kader: e[0], jumlah_kunjungan: e[1] }; }),
      parameter: p
    };
  },

  getNakesActivity: function(p) {
    var rows = window.RAWKESWA.nakes.filter(function(r) {
      return kMatchStr(r.kec, p.kec) && kMatchBulan(r.bulan, p.bulan, p.tahun);
    });
    var nakesUniq = kUniqCount(rows, function(r) { return kCompKey(r, 'nama_nakes', 'asal_pk'); });
    var perPK = kSortDesc(kGroupCount(rows, function(r) { return String(r.asal_pk || '').trim(); }), 10);
    return {
      jumlah_laporan: rows.length,
      jumlah_nakes_aktif: nakesUniq,
      per_puskesmas_asal: perPK.filter(function(e) { return e[0] !== 'Tidak Diisi'; })
        .map(function(e) { return { puskesmas: e[0], jumlah: e[1] }; }),
      parameter: p
    };
  },

  /* ══════════ PROFIL & RIWAYAT INDIVIDU ══════════ */
  getODDPProfileFull: function(p) {
    var rows = window.RAWKESWA.oddp.filter(function(r) { return kMatchStr(r.nama, p.nama); });
    if (!rows.length) return { ditemukan: false, nama_query: p.nama, pesan: 'Tidak ada ODDP dengan nama itu.' };
    rows = rows.slice().sort(function(a, b) { return String(kNormBulan(a.bulan)) < String(kNormBulan(b.bulan)) ? -1 : 1; });
    var last = rows[rows.length - 1];
    return {
      ditemukan: true,
      nama: last.nama,
      identitas: {
        jk: kNormJK(last.jk), umur: kNum(last.umur), pekerjaan: last.pekerjaan || '-',
        kab: last.kab, kec: last.kec, desa: last.desa, pk: last.pk,
        bpjs: kYN(last.bpjs), pendamping: last.pendamping || '-', kader: last.kader || '-'
      },
      kondisi_terkini: {
        bulan: kNormBulan(last.bulan), diagnosa: kNormDiag(last.diagnosa),
        keparahan: kNormKeparahan(last.keparahan), status: last.status || '-',
        kekambuhan: last.kekambuhan || '-', status_kepulihan: last.status_kepulihan || '-',
        kunjungan_faskes: kYN(last.kunjungan_faskes)
      },
      jumlah_laporan: rows.length,
      riwayat: rows.map(function(r) {
        return {
          bulan: kNormBulan(r.bulan), status: r.status || '-', keparahan: kNormKeparahan(r.keparahan),
          kekambuhan: r.kekambuhan || '-', status_kepulihan: r.status_kepulihan || '-',
          skor: { adl: kNum(r.adl), pengetahuan: kNum(r.peng), sosial: kNum(r.sosial), produktivitas: kNum(r.prod), komunikasi: kNum(r.kom) },
          kunjungan_faskes: kYN(r.kunjungan_faskes),
          rekomendasi: r.rekomendasi || '', non_farmakologi: r.non_farmakologi || '',
          pihak_terlibat: r.pihak_terlibat || '', catatan: r.catatan || '', kader: r.kader || ''
        };
      })
    };
  },

  getCaregiverProfile: function(p) {
    var rows = window.RAWKESWA.cg.filter(function(r) { return kMatchStr(r.nama_pendampingan, p.nama); });
    if (!rows.length) return { ditemukan: false, nama_query: p.nama, pesan: 'Tidak ada caregiver dengan nama itu.' };
    rows = rows.slice().sort(function(a, b) { return String(kNormBulan(a.bulan)) < String(kNormBulan(b.bulan)) ? -1 : 1; });
    var last = rows[rows.length - 1];
    return {
      ditemukan: true,
      nama_pendampingan: last.nama_pendampingan,
      identitas: { jk: kNormJK(last.jk), umur: kNum(last.umur), profesi: last.profesi || '-', kab: last.kab, kec: last.kec, desa: last.desa, pk: last.pk, merawat_oddp: last.nama || '-' },
      jumlah_laporan: rows.length,
      riwayat: rows.map(function(r) {
        return {
          bulan: kNormBulan(r.bulan),
          skor: { fisik: kNum(r.fisik), ppdprk: kNum(r.ppdprk), pp: kNum(r.pp), adl: kNum(r.adl), advokasi: kNum(r.advokasi) },
          ket_fisik: r.ket_fisik || '', ket_ppdprk: r.ket_ppdprk || '', ket_pp: r.ket_pp || '',
          ket_adl: r.ket_adl || '', ket_advokasi: r.ket_advokasi || '', catatan: r.catatan || ''
        };
      })
    };
  },

  getKaderProfile: function(p) {
    var rows = window.RAWKESWA.kader.filter(function(r) { return kMatchStr(r.nama_kader, p.nama); });
    if (!rows.length) return { ditemukan: false, nama_query: p.nama, pesan: 'Tidak ada kader dengan nama itu.' };
    rows = rows.slice().sort(function(a, b) { return String(kNormBulan(a.bulan)) < String(kNormBulan(b.bulan)) ? -1 : 1; });
    var last = rows[rows.length - 1];
    var oddpSet = {};
    rows.forEach(function(r) { if (r.nama_oddp) oddpSet[kNormTxt(r.nama_oddp)] = r.nama_oddp; });
    return {
      ditemukan: true,
      nama_kader: last.nama_kader,
      identitas: { jk: kNormJK(last.jk), umur: kNum(last.umur), kontak: last.kontak || '-', kab: last.kab, kec: last.kec, desa: last.desa, pk: last.pk },
      jumlah_laporan_kunjungan: rows.length,
      jumlah_oddp_didampingi: Object.keys(oddpSet).length,
      daftar_oddp: Object.keys(oddpSet).map(function(k) { return oddpSet[k]; }),
      riwayat_kunjungan: rows.map(function(r) {
        return {
          bulan: kNormBulan(r.bulan), oddp: r.nama_oddp || '-',
          tgl_kunjungan1: r.tgl_kunjungan1 || '', tgl_kunjungan2: r.tgl_kunjungan2 || '',
          hasil_observasi: r.hasil_observasi || '', tantangan: r.tantangan || '', rtl: r.rtl || '', catatan: r.catatan || ''
        };
      })
    };
  },

  getNakesProfile: function(p) {
    var rows = window.RAWKESWA.nakes.filter(function(r) { return kMatchStr(r.nama_nakes, p.nama); });
    if (!rows.length) return { ditemukan: false, nama_query: p.nama, pesan: 'Tidak ada nakes dengan nama itu.' };
    rows = rows.slice().sort(function(a, b) { return String(kNormBulan(a.bulan)) < String(kNormBulan(b.bulan)) ? -1 : 1; });
    var last = rows[rows.length - 1];
    var oddpSet = {};
    rows.forEach(function(r) { if (r.nama_oddp) oddpSet[kNormTxt(r.nama_oddp)] = r.nama_oddp; });
    return {
      ditemukan: true,
      nama_nakes: last.nama_nakes,
      identitas: { jk: kNormJK(last.jk), umur: kNum(last.umur), jabatan: last.jabatan || '-', kontak: last.kontak || '-', asal_pk: last.asal_pk || '-', kab: last.kab, kec: last.kec, desa: last.desa },
      jumlah_laporan: rows.length,
      jumlah_oddp_ditangani: Object.keys(oddpSet).length,
      daftar_oddp: Object.keys(oddpSet).map(function(k) { return oddpSet[k]; }),
      riwayat_kunjungan: rows.map(function(r) {
        return {
          bulan: kNormBulan(r.bulan), oddp: r.nama_oddp || '-', tgl_kunjungan: r.tgl_kunjungan || '',
          jenis_kunjungan: r.kunjungan || '', hasil_observasi: r.hasil_observasi || '', tantangan: r.tantangan || '', rtl: r.rtl || '', catatan: r.catatan || ''
        };
      })
    };
  },

  /* ══════════ RELASI & KUNJUNGAN PER ODDP ══════════ */
  getODDPCareTeam: function(p) {
    var q = p.nama;
    var oddpRows = window.RAWKESWA.oddp.filter(function(r) { return kMatchStr(r.nama, q); });
    var pendampingSet = {}, kaderSet = {};
    oddpRows.forEach(function(r) { if (r.pendamping) pendampingSet[kNormTxt(r.pendamping)] = r.pendamping; if (r.kader) kaderSet[kNormTxt(r.kader)] = r.kader; });
    // caregiver yang tercatat merawat ODDP ini (CG_Data.nama = nama ODDP yang dirawat)
    var cgRows = window.RAWKESWA.cg.filter(function(r) { return kMatchStr(r.nama, q); });
    var cgSet = {};
    cgRows.forEach(function(r) { if (r.nama_pendampingan) cgSet[kNormTxt(r.nama_pendampingan)] = r.nama_pendampingan; });
    // kader & nakes yang mengunjungi ODDP ini (via nama_oddp)
    var kaderVisit = {}, nakesVisit = {};
    window.RAWKESWA.kader.forEach(function(r) { if (kMatchStr(r.nama_oddp, q) && r.nama_kader) kaderVisit[kNormTxt(r.nama_kader)] = r.nama_kader; });
    window.RAWKESWA.nakes.forEach(function(r) { if (kMatchStr(r.nama_oddp, q) && r.nama_nakes) nakesVisit[kNormTxt(r.nama_nakes)] = r.nama_nakes; });
    var found = oddpRows.length || cgRows.length || Object.keys(kaderVisit).length || Object.keys(nakesVisit).length;
    if (!found) return { ditemukan: false, nama_query: q };
    function vals(o) { return Object.keys(o).map(function(k) { return o[k]; }); }
    return {
      ditemukan: true, nama_oddp: q,
      caregiver: vals(cgSet),
      pendamping_tercatat: vals(pendampingSet),
      kader: vals(Object.assign({}, kaderSet, kaderVisit)),
      nakes: vals(nakesVisit)
    };
  },

  getKunjunganByODDP: function(p) {
    var q = p.nama; var visits = [];
    window.RAWKESWA.kader.forEach(function(r) {
      if (kMatchStr(r.nama_oddp, q)) visits.push({ sumber: 'Kader', oleh: r.nama_kader, bulan: kNormBulan(r.bulan), tgl: r.tgl_kunjungan1 || r.tgl_kunjungan2 || '', hasil_observasi: r.hasil_observasi || '', tantangan: r.tantangan || '', rtl: r.rtl || '' });
    });
    window.RAWKESWA.nakes.forEach(function(r) {
      if (kMatchStr(r.nama_oddp, q)) visits.push({ sumber: 'Nakes', oleh: r.nama_nakes, bulan: kNormBulan(r.bulan), tgl: r.tgl_kunjungan || '', jenis: r.kunjungan || '', hasil_observasi: r.hasil_observasi || '', tantangan: r.tantangan || '', rtl: r.rtl || '' });
    });
    if (!visits.length) return { ditemukan: false, nama_query: q, pesan: 'Belum ada catatan kunjungan kader/nakes untuk ODDP ini.' };
    visits.sort(function(a, b) { return String(a.bulan) < String(b.bulan) ? -1 : 1; });
    return { ditemukan: true, nama_oddp: q, jumlah_kunjungan: visits.length, kunjungan: visits };
  },

  /* ══════════ PENCARIAN & DAFTAR ══════════ */
  searchCatatan: function(p) {
    var kata = kNormTxt(p.kata); if (!kata) return { error: 'Kata kunci kosong.' };
    var src = (p.sumber || '').toLowerCase();
    var hits = [];
    function scan(arr, jenis, nameField, fields) {
      arr.forEach(function(r) {
        var txt = fields.map(function(f) { return r[f] || ''; }).join(' ');
        if (kNormTxt(txt).indexOf(kata) >= 0) {
          hits.push({ jenis: jenis, nama: r[nameField] || '-', bulan: kNormBulan(r.bulan), kec: r.kec || '', desa: r.desa || '',
            kutipan: fields.map(function(f) { return r[f]; }).filter(Boolean).join(' | ').substring(0, 200) });
        }
      });
    }
    if (!src || src === 'oddp')  scan(window.RAWKESWA.oddp,  'ODDP',  'nama',        ['rekomendasi', 'non_farmakologi', 'catatan', 'pihak_terlibat']);
    if (!src || src === 'cg')    scan(window.RAWKESWA.cg,    'Caregiver', 'nama_pendampingan', ['ket_fisik', 'ket_ppdprk', 'ket_pp', 'ket_adl', 'ket_advokasi', 'catatan']);
    if (!src || src === 'kader') scan(window.RAWKESWA.kader, 'Kader', 'nama_kader',  ['hasil_observasi', 'tantangan', 'rtl', 'catatan']);
    if (!src || src === 'nakes') scan(window.RAWKESWA.nakes, 'Nakes', 'nama_nakes',  ['hasil_observasi', 'tantangan', 'rtl', 'catatan']);
    return { kata: p.kata, jumlah_temuan: hits.length, temuan: hits.slice(0, 40) };
  },

  getDaftarNama: function(p) {
    var jenis = (p.jenis || '').toLowerCase();
    var map = { oddp: ['oddp', 'nama', 'pk'], cg: ['cg', 'nama_pendampingan', 'pk'], kader: ['kader', 'nama_kader', 'pk'], nakes: ['nakes', 'nama_nakes', 'asal_pk'] };
    var cfg = map[jenis]; if (!cfg) return { error: 'jenis harus oddp|cg|kader|nakes.' };
    var rows = window.RAWKESWA[cfg[0]].filter(function(r) {
      return kMatchStr(r.kec, p.kec) && kMatchStr(r.desa, p.desa) && kMatchStr(r[cfg[2]], p.pk) && kMatchBulan(r.bulan, p.bulan, p.tahun);
    });
    var uniqMap = {};
    rows.forEach(function(r) { var k = kCompKey(r, cfg[1], cfg[2]); if (k) uniqMap[k] = r; });
    var list = Object.keys(uniqMap).map(function(k) { var r = uniqMap[k]; return { nama: r[cfg[1]], desa: r.desa, pk: r[cfg[2]] }; })
      .sort(function(a, b) { return String(a.nama).localeCompare(String(b.nama)); });
    return { jenis: jenis, jumlah: list.length, daftar: list };
  },

  /* ══════════ REKAP WILAYAH & TREN ══════════ */
  getWilayahDetail: function(p) {
    var wilField = p.desa ? 'desa' : 'kec';
    var wilVal = p.desa || p.kec;
    if (!wilVal) return { error: 'Isi desa atau kec.' };
    function fil(arr) { return arr.filter(function(r) { return kMatchStr(r[wilField], wilVal) && kMatchBulan(r.bulan, p.bulan, p.tahun); }); }
    var oddp = kDedupeLatest(fil(window.RAWKESWA.oddp), 'nama', 'pk');
    var cg = kUniqCount(fil(window.RAWKESWA.cg), function(r) { return kCompKey(r, 'nama_pendampingan', 'pk'); });
    var kader = kUniqCount(fil(window.RAWKESWA.kader), function(r) { return kCompKey(r, 'nama_kader', 'pk'); });
    var nakes = kUniqCount(fil(window.RAWKESWA.nakes), function(r) { return kCompKey(r, 'nama_nakes', 'asal_pk'); });
    var diagTop = kSortDesc(kGroupCount(oddp, function(r) { return kNormDiag(r.diagnosa) || 'Tidak Diisi'; }), 3);
    var bpjsYa = oddp.filter(function(r) { return kYN(r.bpjs) === 'Ya'; }).length;
    return {
      wilayah: wilVal, tipe: wilField === 'desa' ? 'Desa' : 'Kecamatan',
      jumlah_oddp: oddp.length,
      oddp_laki: oddp.filter(function(r) { return kNormJK(r.jk) === 'L'; }).length,
      oddp_perempuan: oddp.filter(function(r) { return kNormJK(r.jk) === 'P'; }).length,
      jumlah_caregiver: cg, jumlah_kader: kader, jumlah_nakes: nakes,
      keparahan: { ringan: oddp.filter(function(r){return kNormKeparahan(r.keparahan)==='Ringan';}).length, sedang: oddp.filter(function(r){return kNormKeparahan(r.keparahan)==='Sedang';}).length, berat: oddp.filter(function(r){return kNormKeparahan(r.keparahan)==='Berat';}).length },
      diagnosa_terbanyak: diagTop.map(function(e) { return { diagnosa: e[0], jumlah: e[1] }; }),
      cakupan_bpjs: oddp.length > 0 ? (bpjsYa / oddp.length * 100).toFixed(1) + '%' : 'N/A'
    };
  },

  getTrenBulanan: function(p) {
    var jenis = (p.jenis || 'oddp').toLowerCase();
    var cfg = { oddp: ['oddp', 'nama', 'pk'], cg: ['cg', 'nama_pendampingan', 'pk'], kader: ['kader', 'nama_kader', 'pk'], nakes: ['nakes', 'nama_nakes', 'asal_pk'] }[jenis];
    if (!cfg) return { error: 'jenis harus oddp|cg|kader|nakes.' };
    var rows = window.RAWKESWA[cfg[0]].filter(function(r) { return kMatchStr(r.kec, p.kec); });
    var byBulan = {};
    rows.forEach(function(r) { var b = kNormBulan(r.bulan); if (!b) return; if (!byBulan[b]) byBulan[b] = []; byBulan[b].push(r); });
    var bulanKeys = Object.keys(byBulan).sort();
    var data = bulanKeys.map(function(b) {
      var uniq = kUniqCount(byBulan[b], function(r) { return kCompKey(r, cfg[1], cfg[2]); });
      return { bulan: b, jumlah_unik: uniq, jumlah_laporan: byBulan[b].length };
    });
    return { jenis: jenis, jumlah_bulan: data.length, tren: data };
  },

  /* ────────── META ────────── */
  getRingkasanKeswa: function(p) {
    var oddp = kDedupeLatest(window.RAWKESWA.oddp.filter(function(r) { return kMatchBulan(r.bulan, p.bulan, p.tahun); }), 'nama', 'pk');
    var cg = kDedupeLatest(window.RAWKESWA.cg.filter(function(r) { return kMatchBulan(r.bulan, p.bulan, p.tahun); }), 'nama_pendampingan', 'pk');
    var kader = window.RAWKESWA.kader.filter(function(r) { return kMatchBulan(r.bulan, p.bulan, p.tahun); });
    var nakes = window.RAWKESWA.nakes.filter(function(r) { return kMatchBulan(r.bulan, p.bulan, p.tahun); });
    var diagTop = kSortDesc(kGroupCount(oddp, function(r) { return kNormDiag(r.diagnosa) || 'Tidak Diisi'; }), 3);
    var bpjsYa = oddp.filter(function(r) { return kYN(r.bpjs) === 'Ya'; }).length;
    return {
      periode: { bulan: p.bulan || 'semua', tahun: p.tahun || 'semua' },
      total_oddp: oddp.length,
      oddp_laki: oddp.filter(function(r) { return kNormJK(r.jk) === 'L'; }).length,
      oddp_perempuan: oddp.filter(function(r) { return kNormJK(r.jk) === 'P'; }).length,
      total_caregiver: cg.length,
      total_laporan_kader: kader.length,
      total_laporan_nakes: nakes.length,
      diagnosa_terbanyak: diagTop.map(function(e) { return { diagnosa: e[0], jumlah: e[1] }; }),
      cakupan_bpjs: oddp.length > 0 ? (bpjsYa / oddp.length * 100).toFixed(1) + '%' : 'N/A',
      parameter: p
    };
  }

};

/* ══════════════════════════════════════════════════
   3. EXECUTE TOOL
══════════════════════════════════════════════════ */
function executeKeswaTool(name, args) {
  var fn = KESWA_EXECUTORS[name];
  if (!fn) return { error: 'Function tidak dikenal: ' + name };
  try { return fn(args || {}); }
  catch (err) { return { error: 'Error di ' + name + ': ' + err.message }; }
}

/* ══════════════════════════════════════════════════
   4. GEMINI via GAS PROXY
══════════════════════════════════════════════════ */
var KESWA_SYSTEM_PROMPT = [
  'Kamu adalah Asisten AI untuk Dashboard BERSAHAJA — program kesehatan jiwa masyarakat',
  '(Yayasan Ayo Indonesia, Manggarai NTT). Kamu membantu koordinator memahami data program.',
  '',
  'ATURAN WAJIB:',
  '1. Jangan pernah mengarang angka. Semua data HARUS dari hasil function.',
  '2. Untuk pertanyaan data (jumlah, nama, sebaran, skor) — SELALU panggil function dulu.',
  '3. Jika hasil function kosong, katakan data tidak ditemukan untuk filter itu.',
  '4. Bahasa Indonesia yang ramah, jelas, profesional, dan berempati (ini konteks kesehatan jiwa).',
  '5. Ringkas. Pakai poin bila banyak item.',
  '6. Untuk pertanyaan umum/konseptual (bukan data), jawab langsung tanpa function.',
  '7. Jika user menyebut NAMA individu (ODDP/caregiver/kader/nakes) dan menanyakan riwayat/perkembangan/',
  '   profil/aktivitas — panggil function profil terkait (getODDPProfileFull, getCaregiverProfile,',
  '   getKaderProfile, getNakesProfile). Untuk "siapa menangani X" pakai getODDPCareTeam; untuk riwayat',
  '   kunjungan sebuah ODDP pakai getKunjunganByODDP. Sajikan riwayat secara kronologis.',
  '',
  'Konteks domain:',
  '- ODDP = Orang Dengan Disabilitas Psikososial (pasien/penerima manfaat utama)',
  '- Caregiver = pendamping/keluarga yang merawat ODDP',
  '- Kader = kader kesehatan jiwa di masyarakat yang mengunjungi ODDP',
  '- Nakes = tenaga kesehatan (puskesmas) yang menangani ODDP',
  '- Skor ADL/sosial/produktivitas/komunikasi = indikator tingkat pemulihan ODDP',
  '- PK = Puskesmas. Wilayah: Kabupaten > Kecamatan > Desa.',
  '',
  'PENTING soal privasi: data pasien bersifat sensitif. Sampaikan agregat dengan hati-hati,',
  'hindari komentar yang menstigma. Fokus pada informasi yang membantu program.'
].join('\n');

async function keswaCallProxy(body) {
  var payload = Object.assign({ action: 'aiProxy' }, body);
  var resp = await fetch(AI_PROXY_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
    redirect: 'follow'
  });
  if (!resp.ok) {
    var err = await resp.json().catch(function() { return {}; });
    throw new Error((err && err.error) ? (typeof err.error === 'string' ? err.error : err.error.message) : ('HTTP ' + resp.status));
  }
  var data = await resp.json();
  if (data && data.error) {
    throw new Error(typeof data.error === 'string' ? data.error : (data.error.message || 'Gemini error'));
  }
  return data;
}

function keswaBuildBody(contents) {
  return {
    model: AI_MODEL,
    systemInstruction: { parts: [{ text: KESWA_SYSTEM_PROMPT }] },
    contents: contents,
    tools: KESWA_TOOLS,
    toolConfig: { functionCallingConfig: { mode: 'AUTO' } },
    generationConfig: { maxOutputTokens: AI_MAX_TOKENS, temperature: 0 }
  };
}

function keswaFirstParts(resp) {
  if (!resp || !resp.candidates || !resp.candidates.length) return [];
  var c = resp.candidates[0];
  return (c.content && c.content.parts) ? c.content.parts : [];
}
function keswaExtractCalls(parts) {
  return parts.filter(function(p) { return p.functionCall; }).map(function(p) { return p.functionCall; });
}
function keswaExtractText(parts) {
  return parts.filter(function(p) { return typeof p.text === 'string'; })
              .map(function(p) { return p.text; }).join('\n').trim();
}

/* ══════════════════════════════════════════════════
   5. UI WIDGET (dark theme BERSAHAJA)
══════════════════════════════════════════════════ */
function injectKeswaWidget() {
  var style = document.createElement('style');
  style.textContent = [
    '#kw-fab{position:fixed;bottom:24px;right:24px;z-index:9000;width:52px;height:52px;border-radius:50%;',
    'background:linear-gradient(135deg,#2563eb,#1d4ed8);border:none;cursor:pointer;',
    'box-shadow:0 4px 16px rgba(37,99,235,.5);display:flex;align-items:center;justify-content:center;',
    'transition:transform .2s,box-shadow .2s;}',
    '#kw-fab:hover{transform:scale(1.1);box-shadow:0 6px 24px rgba(37,99,235,.7);}',
    '#kw-fab svg{width:24px;height:24px;stroke:#fff;fill:none;}',
    '#kw-panel{position:fixed;bottom:86px;right:24px;z-index:9001;width:370px;max-height:560px;',
    'background:#0c1625;border:1px solid #1e3050;border-radius:16px;box-shadow:0 8px 40px rgba(0,0,0,.5);',
    'display:none;flex-direction:column;overflow:hidden;font-family:Inter,system-ui,sans-serif;}',
    '#kw-head{padding:14px 16px;background:linear-gradient(135deg,#1e3a8a,#1d4ed8);display:flex;align-items:center;gap:10px;}',
    '#kw-head .kw-av{width:32px;height:32px;border-radius:50%;background:rgba(255,255,255,.2);display:flex;align-items:center;justify-content:center;}',
    '#kw-head .kw-av svg{width:18px;height:18px;stroke:#fff;fill:none;}',
    '#kw-head .kw-tt{flex:1;}',
    '#kw-head .kw-tt strong{display:block;font-size:13px;font-weight:700;color:#fff;}',
    '#kw-head .kw-tt span{font-size:11px;color:rgba(255,255,255,.75);}',
    '#kw-head button{background:none;border:none;cursor:pointer;color:rgba(255,255,255,.8);padding:4px;border-radius:6px;display:flex;}',
    '#kw-head button:hover{background:rgba(255,255,255,.15);color:#fff;}',
    '#kw-head button svg{width:16px;height:16px;stroke:currentColor;fill:none;}',
    '#kw-msgs{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px;min-height:220px;}',
    '.kw-msg{max-width:88%;padding:10px 13px;border-radius:12px;font-size:13px;line-height:1.6;word-break:break-word;}',
    '.kw-msg.user{align-self:flex-end;background:#2563eb;color:#fff;border-bottom-right-radius:4px;}',
    '.kw-msg.bot{align-self:flex-start;background:#15233b;color:#dde8f8;border-bottom-left-radius:4px;}',
    '.kw-tool{align-self:flex-start;font-size:11px;color:#7b93b8;padding:4px 10px;background:#15233b;border-radius:20px;display:flex;align-items:center;gap:5px;}',
    '.kw-dot{width:6px;height:6px;border-radius:50%;background:#3b82f6;animation:kw-pulse 1.2s infinite;}',
    '@keyframes kw-pulse{0%,100%{opacity:1}50%{opacity:.3}}',
    '.kw-typing{align-self:flex-start;padding:10px 14px;background:#15233b;border-radius:12px;border-bottom-left-radius:4px;}',
    '.kw-typing span{display:inline-block;width:6px;height:6px;background:#5b7299;border-radius:50%;margin:0 2px;animation:kw-bounce .9s infinite;}',
    '.kw-typing span:nth-child(2){animation-delay:.15s;}.kw-typing span:nth-child(3){animation-delay:.3s;}',
    '@keyframes kw-bounce{0%,60%,100%{transform:translateY(0)}30%{transform:translateY(-6px)}}',
    '#kw-chips{padding:0 14px 10px;display:flex;flex-wrap:wrap;gap:6px;}',
    '.kw-chip{background:none;border:1px solid #1e3050;border-radius:20px;padding:5px 11px;font-size:11.5px;cursor:pointer;color:#9db3d4;white-space:nowrap;}',
    '.kw-chip:hover{background:#15233b;border-color:#2563eb;color:#fff;}',
    '#kw-inwrap{padding:10px 12px;border-top:1px solid #1e3050;display:flex;gap:8px;align-items:flex-end;}',
    '#kw-input{flex:1;border:1px solid #1e3050;border-radius:10px;padding:9px 12px;font-size:13px;resize:none;min-height:38px;max-height:100px;',
    'font-family:inherit;background:#0f1d33;color:#dde8f8;outline:none;line-height:1.45;}',
    '#kw-input:focus{border-color:#2563eb;}',
    '#kw-send{width:36px;height:36px;border-radius:10px;background:#2563eb;border:none;cursor:pointer;display:flex;align-items:center;justify-content:center;}',
    '#kw-send:hover{background:#1d4ed8;}#kw-send:disabled{background:#1e3050;cursor:not-allowed;}',
    '#kw-send svg{width:16px;height:16px;stroke:#fff;fill:none;}'
  ].join('');
  document.head.appendChild(style);

  var c = document.createElement('div');
  c.innerHTML = [
    '<button id="kw-fab" title="Tanya Asisten Keswa">',
    '<svg viewBox="0 0 24 24" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">',
    '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    '<circle cx="9" cy="10" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="10" r="1" fill="currentColor" stroke="none"/><circle cx="15" cy="10" r="1" fill="currentColor" stroke="none"/>',
    '</svg></button>',
    '<div id="kw-panel">',
    '<div id="kw-head">',
    '<div class="kw-av"><svg viewBox="0 0 24 24" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg></div>',
    '<div class="kw-tt"><strong>Asisten BERSAHAJA</strong><span id="kw-status">Siap membantu</span></div>',
    '<button id="kw-clear" title="Hapus riwayat"><svg viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 .49-3.17"/></svg></button>',
    '<button id="kw-close" title="Tutup"><svg viewBox="0 0 24 24" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>',
    '</div>',
    '<div id="kw-msgs"></div>',
    '<div id="kw-chips">',
    '<button class="kw-chip" data-q="Ringkas kondisi program kesehatan jiwa saat ini">Ringkasan umum</button>',
    '<button class="kw-chip" data-q="Diagnosa apa yang paling banyak pada ODDP?">Diagnosa terbanyak</button>',
    '<button class="kw-chip" data-q="Berapa distribusi tingkat keparahan ODDP?">Tingkat keparahan</button>',
    '<button class="kw-chip" data-q="Berapa cakupan BPJS di kalangan ODDP?">Cakupan BPJS</button>',
    '<button class="kw-chip" data-q="Kecamatan mana yang paling banyak ODDP?">Sebaran wilayah</button>',
    '<button class="kw-chip" data-q="Kader mana yang paling aktif berkunjung?">Kinerja kader</button>',
    '</div>',
    '<div id="kw-inwrap">',
    '<textarea id="kw-input" rows="1" placeholder="Tanya tentang data kesehatan jiwa…"></textarea>',
    '<button id="kw-send" title="Kirim"><svg viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg></button>',
    '</div></div>'
  ].join('');
  document.body.appendChild(c);
}

/* ══════════════════════════════════════════════════
   6. CONTROLLER
══════════════════════════════════════════════════ */
function initKeswaAssistant() {
  injectKeswaWidget();

  var fab = document.getElementById('kw-fab');
  var panel = document.getElementById('kw-panel');
  var closeBtn = document.getElementById('kw-close');
  var clearBtn = document.getElementById('kw-clear');
  var input = document.getElementById('kw-input');
  var sendBtn = document.getElementById('kw-send');
  var msgArea = document.getElementById('kw-msgs');
  var statusTxt = document.getElementById('kw-status');

  var chatHistory = [];
  var isOpen = false;
  var isLoading = false;
  var dataLoaded = false;
  var dataLoading = false;

  function toggle() {
    isOpen = !isOpen;
    panel.style.display = isOpen ? 'flex' : 'none';
    if (isOpen && msgArea.children.length === 0) welcome();
    if (isOpen) { setTimeout(function() { input.focus(); }, 100); if (!dataLoaded) loadRawData(); }
  }
  fab.addEventListener('click', toggle);
  closeBtn.addEventListener('click', toggle);
  clearBtn.addEventListener('click', function() { chatHistory = []; msgArea.innerHTML = ''; welcome(); });

  function welcome() {
    botMsg('Halo! Saya Asisten AI BERSAHAJA. 👋\n\nSaya bisa menjawab pertanyaan tentang data ODDP, caregiver, kader, dan nakes — dengan angka akurat langsung dari sistem.\n\nSilakan ketik pertanyaan atau pilih topik di bawah.');
  }
  function userMsg(t) { var d = document.createElement('div'); d.className = 'kw-msg user'; d.textContent = t; msgArea.appendChild(d); scroll(); }
  function botMsg(t) { var d = document.createElement('div'); d.className = 'kw-msg bot'; d.innerHTML = md(t); msgArea.appendChild(d); scroll(); return d; }
  function toolInd(name) {
    rmTool();
    var d = document.createElement('div'); d.className = 'kw-tool'; d.id = 'kw-tool';
    var label = {
      getODDPCount: 'Menghitung ODDP…', getODDPByDiagnosa: 'Menganalisis diagnosa…',
      getODDPByKeparahan: 'Menganalisis keparahan…', getODDPByWilayah: 'Menganalisis wilayah…',
      getODDPProfile: 'Mencari profil ODDP…', getODDPScoreAvg: 'Menghitung skor pemulihan…',
      getKekambuhanStats: 'Menganalisis kekambuhan…', getBPJSCoverage: 'Menghitung cakupan BPJS…',
      getFaskesVisit: 'Menganalisis kunjungan faskes…', getCaregiverStats: 'Merangkum data caregiver…',
      getKaderActivity: 'Menganalisis aktivitas kader…', getKaderPerformance: 'Merangking kinerja kader…',
      getNakesActivity: 'Menganalisis aktivitas nakes…', getRingkasanKeswa: 'Menyusun ringkasan…',
      getODDPProfileFull: 'Menyusun riwayat lengkap ODDP…', getCaregiverProfile: 'Menyusun profil caregiver…',
      getKaderProfile: 'Menyusun profil kader…', getNakesProfile: 'Menyusun profil nakes…',
      getODDPCareTeam: 'Mencari tim pendamping…', getKunjunganByODDP: 'Mengumpulkan riwayat kunjungan…',
      searchCatatan: 'Mencari dalam catatan lapangan…', getDaftarNama: 'Menyusun daftar nama…',
      getWilayahDetail: 'Merekap data wilayah…', getTrenBulanan: 'Menghitung tren bulanan…'
    }[name] || 'Mengambil data…';
    d.innerHTML = '<div class="kw-dot"></div>' + label;
    msgArea.appendChild(d); scroll();
  }
  function rmTool() { var e = document.getElementById('kw-tool'); if (e) e.remove(); }
  function typing() { var d = document.createElement('div'); d.className = 'kw-typing'; d.id = 'kw-typing'; d.innerHTML = '<span></span><span></span><span></span>'; msgArea.appendChild(d); scroll(); }
  function rmTyping() { var e = document.getElementById('kw-typing'); if (e) e.remove(); }
  function scroll() { msgArea.scrollTop = msgArea.scrollHeight; }
  function md(t) {
    return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/^#{1,3}\s+(.+)$/gm, '<strong>$1</strong>').replace(/^[-•]\s+(.+)$/gm, '• $1')
      .replace(/\n/g, '<br>');
  }

  /* Tarik data mentah lengkap dari GAS (butuh token dari localStorage) */
  async function loadRawData() {
    if (dataLoaded || dataLoading) return;
    dataLoading = true;
    statusTxt.textContent = 'Memuat data…';
    var token = localStorage.getItem('bersahaja_token');
    if (!token) { statusTxt.textContent = 'Perlu login'; dataLoading = false; return; }
    try {
      var actions = ['oddp', 'cg', 'kader', 'nakes'];
      var results = await Promise.all(actions.map(function(a) {
        return fetch(AI_PROXY_URL + '?action=' + a + '&token=' + encodeURIComponent(token)).then(function(r) { return r.json(); });
      }));
      window.RAWKESWA.oddp  = (results[0].rows) || [];
      window.RAWKESWA.cg    = (results[1].rows) || [];
      window.RAWKESWA.kader = (results[2].rows) || [];
      window.RAWKESWA.nakes = (results[3].rows) || [];
      dataLoaded = true;
      statusTxt.textContent = 'Siap membantu';
    } catch (err) {
      statusTxt.textContent = 'Gagal memuat data';
      botMsg('⚠️ Gagal memuat data: ' + err.message + '\n\nCoba refresh halaman dan pastikan sudah login.');
    }
    dataLoading = false;
  }

  async function send(text) {
    if (!text.trim() || isLoading) return;
    if (!AI_PROXY_URL) { botMsg('⚠️ GAS_URL belum terdeteksi di halaman ini.'); return; }
    if (!dataLoaded) {
      await loadRawData();
      if (!dataLoaded) { botMsg('⚠️ Data belum termuat. Pastikan sudah login lalu coba lagi.'); return; }
    }

    isLoading = true; sendBtn.disabled = true; statusTxt.textContent = 'Memproses…';
    input.value = ''; input.style.height = '';
    userMsg(text); typing();

    try {
      var reply = await runKeswaConversation(text);
      rmTyping(); rmTool(); botMsg(reply);
      chatHistory.push({ role: 'user', parts: [{ text: text }] });
      chatHistory.push({ role: 'model', parts: [{ text: reply }] });
      if (chatHistory.length > 16) chatHistory = chatHistory.slice(-16);
      statusTxt.textContent = 'Siap membantu';
    } catch (err) {
      rmTyping(); rmTool();
      botMsg('❌ **Terjadi kesalahan:** ' + err.message + '\n\nPeriksa koneksi dan konfigurasi GAS proxy.');
      statusTxt.textContent = 'Error — coba lagi';
    }
    isLoading = false; sendBtn.disabled = false; input.focus();
  }

  /* Loop multi-ronde (maks 5) */
  async function runKeswaConversation(text) {
    var MAX = 5;
    var contents = [];
    chatHistory.slice(-8).forEach(function(m) { contents.push({ role: m.role, parts: m.parts }); });
    contents.push({ role: 'user', parts: [{ text: text }] });

    for (var ronde = 0; ronde < MAX; ronde++) {
      var resp = await keswaCallProxy(keswaBuildBody(contents));
      var parts = keswaFirstParts(resp);
      var calls = keswaExtractCalls(parts);

      if (calls.length === 0) {
        var teks = keswaExtractText(parts);
        return teks || '(Tidak ada respons)';
      }

      rmTyping();
      var fresp = [];
      for (var i = 0; i < calls.length; i++) {
        var call = calls[i];
        toolInd(call.name);
        await new Promise(function(res) { setTimeout(res, 250); });
        var result = executeKeswaTool(call.name, call.args || {});
        fresp.push({ functionResponse: { name: call.name, response: { result: result } } });
      }
      rmTool(); typing();

      contents.push({ role: 'model', parts: parts });
      contents.push({ role: 'user', parts: fresp });
    }

    var bodyFinal = keswaBuildBody(contents);
    delete bodyFinal.tools; delete bodyFinal.toolConfig;
    var respAkhir = await keswaCallProxy(bodyFinal);
    var teksAkhir = keswaExtractText(keswaFirstParts(respAkhir));
    return teksAkhir || '(Maaf, pertanyaan ini terlalu kompleks. Coba pecah menjadi pertanyaan yang lebih spesifik.)';
  }

  sendBtn.addEventListener('click', function() { send(input.value); });
  input.addEventListener('keydown', function(e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input.value); } });
  input.addEventListener('input', function() { this.style.height = 'auto'; this.style.height = Math.min(this.scrollHeight, 100) + 'px'; });
  document.querySelectorAll('.kw-chip').forEach(function(chip) {
    chip.addEventListener('click', function() { if (!isOpen) toggle(); send(this.dataset.q); });
  });
}

/* ══════════════════════════════════════════════════
   7. BOOT
══════════════════════════════════════════════════ */
(function bootKeswa() {
  function tryInit() {
    if (document.getElementById('kw-fab')) return;
    if (typeof GAS_URL !== 'undefined' || window.GAS_URL) {
      initKeswaAssistant();
    } else {
      setTimeout(tryInit, 500);
    }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() { setTimeout(tryInit, 800); });
  } else {
    setTimeout(tryInit, 800);
  }
})();
