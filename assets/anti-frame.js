// Painel: não funciona dentro de uma página de outro site (proteção contra clickjacking; o GitHub Pages não manda X-Frame-Options).
(function () {
  if (window.top === window.self) return;
  document.documentElement.style.display = 'none';
  try { window.stop(); } catch (_) {}
  try { document.documentElement.replaceChildren(); } catch (_) {}
})();
