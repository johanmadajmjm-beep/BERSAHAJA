// BERSAHAJA — bootstrap aplikasi: landing (placeholder login) + routing + render halaman

document.getElementById('landing-login-form').addEventListener('submit', function (e) {
  e.preventDefault();
  // Login belum fungsional (placeholder) — langsung masuk ke dashboard.
  document.getElementById('landing').style.display = 'none';
  document.getElementById('app').style.display = 'flex';
  window.location.hash = '#/beranda';
  Router.start();
});

function setMainContent(html) {
  document.getElementById('main-content').innerHTML = html;
}

Router
  .on('beranda', () => BersahajaPages.renderBeranda(setMainContent))
  .on('oddp', () => BersahajaPages.renderOddp(setMainContent))
  .on('caregiver', () => BersahajaPages.renderCaregiver(setMainContent))
  .on('kader', () => BersahajaPages.renderKader(setMainContent))
  .on('nakes', () => BersahajaPages.renderNakes(setMainContent))
  .on('tabel', () => BersahajaPages.renderTabel(setMainContent))
  .on('notfound', () => setMainContent('<div class="empty-state">Halaman tidak ditemukan.</div>'));
