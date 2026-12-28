// Pinta los datos de config.js donde haya data-e="campo".
(function () {
  var E = window.OCEANCARE || {};
  document.querySelectorAll('[data-e]').forEach(function (n) {
    var k = n.getAttribute('data-e'), v = E[k];
    if (!v) { n.textContent = 'Por completar'; n.classList.add('falta'); return; }
    if (k === 'correo') n.innerHTML = '<a></a>', n.firstChild.href = 'mailto:' + v, n.firstChild.textContent = v;
    else n.textContent = v;
  });
})();
