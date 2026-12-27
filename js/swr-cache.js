/* ============================================================
   swr-cache.js — Stale-While-Revalidate cache untuk fetch GAS
   BERSAHAJA dashboard

   Pola: tampilkan data lama (dari localStorage) secepatnya kalau
   ada, lalu selalu fetch ulang ke server di background dan
   perbarui tampilan + cache begitu data baru datang.

   Tidak mengubah logic render yang sudah ada di tiap halaman —
   cukup panggil gasFetchSWR() menggantikan fetch(GAS_URL+...)
   langsung, dengan callback yang sama seperti .then(d=>{...}).
   ============================================================ */
(function (global) {
  'use strict';

  var PREFIX = 'bersahaja_swr_';

  function cacheKey(action, token) {
    // token disertakan supaya cache tidak bocor/bercampur antar user/login
    var t = String(token || '');
    var short = t.length > 12 ? t.slice(0, 6) + t.slice(-6) : t;
    return PREFIX + action + '_' + short;
  }

  function readCache(key) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || !parsed.data) return null;
      return parsed;
    } catch (e) {
      return null;
    }
  }

  function writeCache(key, data) {
    try {
      localStorage.setItem(key, JSON.stringify({ t: Date.now(), data: data }));
    } catch (e) {
      try {
        for (var i = localStorage.length - 1; i >= 0; i--) {
          var k = localStorage.key(i);
          if (k && k.indexOf(PREFIX) === 0 && k !== key) localStorage.removeItem(k);
        }
        localStorage.setItem(key, JSON.stringify({ t: Date.now(), data: data }));
      } catch (e2) { /* tetap abaikan */ }
    }
  }

  function gasFetchSWR(action, token, onData, opts) {
    opts = opts || {};
    var gasUrl = opts.gasUrl || global.GAS_URL;
    var key = cacheKey(action, token);
    var cached = readCache(key);
    var shownJSON = null;

    if (cached) {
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
          if (freshJSON === shownJSON) {
            return;
          }
        }
        writeCache(key, fresh);
        onData(fresh, { fromCache: false });
      })
      .catch(function (err) {
        if (!cached && opts.onError) opts.onError(err);
      });
  }

  global.gasFetchSWR = gasFetchSWR;
})(window);
