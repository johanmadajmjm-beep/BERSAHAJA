/* ============================================================
   swr-cache.js — Stale-While-Revalidate cache untuk fetch GAS
   BERSAHAJA dashboard (v2 — IndexedDB + gzip)

   Pola: tampilkan data lama (dari IndexedDB, dikompresi gzip)
   secepatnya kalau ada, lalu selalu fetch ulang ke server di
   background dan perbarui tampilan + cache begitu data baru datang.

   Kenapa diubah dari localStorage ke IndexedDB:
   - Data mentah tiap dashboard (ODDP, Caregiver, dll) bisa 1-3 MB+
     per halaman. localStorage dibatasi browser ~5-10MB TOTAL per
     origin, dan BERSAHAJA punya banyak halaman yang berbagi origin
     yang sama -> gabungan cache gampang melebihi batas itu.
   - Begitu localStorage penuh, localStorage.setItem() gagal diam-
     diam (exception tertangkap, tidak ada tanda ke user) sehingga
     cache baru tidak pernah tersimpan dan setiap buka halaman harus
     fetch penuh dari server lagi (lambat).
   - IndexedDB tidak punya batas sekecil itu (biasanya ratusan MB+),
     dan dengan kompresi gzip, data jadi jauh lebih kecil juga.

   Tidak mengubah logic render yang sudah ada di tiap halaman —
   API gasFetchSWR(action, token, onData, opts) tetap sama persis,
   cukup panggil seperti sebelumnya.
   ============================================================ */
(function (global) {
  'use strict';

  var IDB_NAME    = 'bersahaja_swr_cache';
  var IDB_STORE   = 'swr';
  var IDB_VERSION = 1;

  /* ── kompresi gzip (CompressionStream), dengan fallback aman ── */
  var canCompress = typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';

  function gzToB64(str) {
    var cs = new Blob([str]).stream().pipeThrough(new CompressionStream('gzip'));
    return new Response(cs).arrayBuffer().then(function (buf) {
      var bytes = new Uint8Array(buf), bin = '', CH = 0x8000;
      for (var i = 0; i < bytes.length; i += CH) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
      return btoa(bin);
    });
  }
  function b64ToGunzipText(b64) {
    var bin = atob(b64), n = bin.length, bytes = new Uint8Array(n);
    for (var i = 0; i < n; i++) bytes[i] = bin.charCodeAt(i);
    var ds = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(ds).text();
  }

  /* ── IndexedDB plumbing ── */
  var _dbPromise = null;
  function idbOpen() {
    if (_dbPromise) return _dbPromise;
    _dbPromise = new Promise(function (resolve, reject) {
      if (!global.indexedDB) { reject(new Error('no-idb')); return; }
      var rq = indexedDB.open(IDB_NAME, IDB_VERSION);
      rq.onupgradeneeded = function () {
        if (!rq.result.objectStoreNames.contains(IDB_STORE)) rq.result.createObjectStore(IDB_STORE);
      };
      rq.onsuccess = function () { resolve(rq.result); };
      rq.onerror   = function () { reject(rq.error); };
    });
    return _dbPromise;
  }
  function idbOp(mode, fn) {
    return idbOpen().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(IDB_STORE, mode);
        var req = fn(tx.objectStore(IDB_STORE));
        tx.oncomplete = function () { resolve(req ? req.result : undefined); };
        tx.onerror = tx.onabort = function () { reject(tx.error); };
      });
    });
  }

  /* action saja sebagai key — cache dataset BERSAHAJA tidak bergantung
     pada token user (semua admin yang login melihat data yang sama),
     jadi tidak perlu dipecah per-token seperti versi lama (itu yang
     menyebabkan duplikasi key token-kosong vs token-terisi). */
  function cacheKey(action) {
    return String(action || 'default');
  }

  function readCache(action) {
    if (!global.indexedDB) return Promise.resolve(null);
    return idbOp('readonly', function (store) { return store.get(cacheKey(action)); })
      .then(function (rec) {
        if (!rec) return null;
        if (rec.gz) {
          if (!canCompress) return null; // tidak bisa dekompresi, anggap tidak ada cache
          return b64ToGunzipText(rec.z).then(function (jsonStr) {
            return { t: rec.t, data: JSON.parse(jsonStr) };
          }).catch(function () { return null; });
        }
        return { t: rec.t, data: rec.data };
      })
      .catch(function () { return null; });
  }

  function writeCache(action, data) {
    var key = cacheKey(action);
    var proceed = function (rec) {
      return idbOp('readwrite', function (store) { return store.put(rec, key); }).catch(function () { /* abaikan */ });
    };
    if (canCompress) {
      return gzToB64(JSON.stringify(data))
        .then(function (z) { return proceed({ t: Date.now(), gz: true, z: z }); })
        .catch(function () { return proceed({ t: Date.now(), gz: false, data: data }); });
    }
    return proceed({ t: Date.now(), gz: false, data: data });
  }

  /* ── migrasi/beres-beres sekali jalan: hapus cache lama di localStorage
     (versi sebelumnya menumpuk sampai ~12MB dengan key duplikat per
     token, memenuhi kuota localStorage origin ini). Aman dipanggil
     berkali-kali — begitu bersih, tidak akan menemukan apa-apa lagi. ── */
  function bersihkanCacheLama() {
    try {
      var toRemove = [];
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf('bersahaja_swr_') === 0) toRemove.push(k);
      }
      toRemove.forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} });
    } catch (e) { /* localStorage tidak tersedia; abaikan */ }
  }
  bersihkanCacheLama();

  function gasFetchSWR(action, token, onData, opts) {
    opts = opts || {};
    var gasUrl = opts.gasUrl || global.GAS_URL;
    var shownJSON = null;

    readCache(action).then(function (cached) {
      if (cached && cached.data) {
        shownJSON = JSON.stringify(cached.data);
        try { onData(cached.data, { fromCache: true }); } catch (e) { /* biar fetch jaringan tetap lanjut */ }
      }

      var url = gasUrl + '?action=' + action + '&token=' + encodeURIComponent(token);
      fetch(url)
        .then(function (r) { return r.json(); })
        .then(function (fresh) {
          var freshJSON;
          if (opts.skipIfSameJSON !== false && shownJSON !== null) {
            freshJSON = JSON.stringify(fresh);
            if (freshJSON === shownJSON) return;
          }
          writeCache(action, fresh);
          onData(fresh, { fromCache: false });
        })
        .catch(function (err) {
          if (!cached && opts.onError) opts.onError(err);
        });
    });
  }

  global.gasFetchSWR = gasFetchSWR;
})(window);
