// Libro de Reclamaciones: valida, envía a Google Apps Script y muestra la hoja para imprimir.
(function () {
  var E = window.OCEANCARE || {}, $ = function (i) { return document.getElementById(i); };
  var f = $('libro'), listo = !!(E.libroEndpoint && E.direccion && E.correo);
  if (!listo) { $('sin-servicio').hidden = false; $('enviar').disabled = true; }

  $('menor').addEventListener('change', function () {
    $('caja-apoderado').hidden = !this.checked; $('apoderado').required = this.checked;
  });
  $('respuesta').addEventListener('change', function () {
    var c = this.value === 'Carta'; $('domicilio').required = c;
    $('dom-nota').textContent = c ? '(para enviarte la carta)' : '(opcional)';
  });

  function error(t, campo) { $('error').textContent = t; $('error').hidden = !t; if (campo) campo.focus(); }

  // Un número por hoja: si se corta la conexión y la persona reintenta, no se duplica el registro.
  var envioId = Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

  f.addEventListener('submit', async function (ev) {
    ev.preventDefault(); error('');
    if (!listo) return;
    var malo = Array.prototype.find.call(f.elements, function (x) { return x.willValidate && !x.checkValidity(); });
    if (malo) {
      var et = malo.type === 'radio' ? 'si es reclamo o queja' : malo.id === 'conforme' ? 'tu conformidad'
        : (f.querySelector('label[for="' + malo.id + '"]').firstChild.textContent.trim());
      return error(malo.validity.typeMismatch ? 'Revisa el correo, parece incompleto.' : 'Falta completar: ' + et, malo);
    }
    var d = {}; new FormData(f).forEach(function (v, k) { d[k] = String(v).trim(); });
    d.menor = $('menor').checked ? 'Sí' : 'No'; d.envioId = envioId;
    if (d.menor === 'No') d.apoderado = '';
    var b = $('enviar'); b.disabled = true; b.textContent = 'Enviando…';
    try {
      // Sin encabezado JSON a propósito: Apps Script no responde a la verificación previa de CORS.
      var r = await (await fetch(E.libroEndpoint, { method: 'POST', body: JSON.stringify(d) })).json();
      if (!r.ok) throw new Error(r.error || '');
      mostrar(d, r);
    } catch (e) {
      error((e.message && !/fetch|JSON|network|token/i.test(e.message) ? e.message : 'No pudimos registrar tu hoja.')
        + ' Lo que escribiste sigue aquí: vuelve a intentarlo o escríbenos a ' + E.correo + '.');
      b.disabled = false; b.textContent = 'Enviar hoja de reclamación';
    }
  });

  function mostrar(d, r) {
    var h = $('hoja'); h.textContent = '';
    var cab = document.createElement('div'); cab.className = 'cab';
    var t = document.createElement('b'); t.textContent = 'Hoja de Reclamación N.° ' + r.numero; cab.append(t);
    cab.append(E.razonSocial + ' · RUC ' + E.ruc, document.createElement('br'), E.direccion);
    var dl = document.createElement('dl');
    r.hoja.forEach(function (p) {
      var a = document.createElement('dt'), c = document.createElement('dd');
      a.textContent = p[0]; c.textContent = p[1] || '-'; dl.append(a, c);
    });
    var pie = document.createElement('div'); pie.className = 'pie'; pie.textContent = r.pie;
    h.append(cab, dl, pie);
    $('msg-correo').textContent = r.correoEnviado
      ? 'Enviamos una copia a ' + d.correo + '. Si no la ves, revisa spam. Tu número es ' + r.numero + '.'
      : 'Tu hoja quedó registrada con el número ' + r.numero + ', pero no pudimos enviarte el correo. Guarda esta copia.';
    $('paso-form').hidden = true; $('paso-listo').hidden = false; $('paso-listo').focus(); window.scrollTo(0, 0);
  }
  $('imprimir').addEventListener('click', function () { window.print(); });
})();
