// Carrito de OceanCare. Si el cobro no está configurado, los botones siguen llevando al link de pago de siempre.
(function () {
  var $ = function (i) { return document.getElementById(i); }, E = window.OCEANCARE || {};
  var AJ = null, CAT = null, cart = [], paso = 'items', ocupado = false, espera3DS = null, antes = null, escuchando = false;
  var soles = function (c) { return 'S/' + (c / 100).toFixed(2).replace(/\.00$/, ''); };
  var producto = function (id) { return CAT.products.find(function (p) { return p.id === id && p.active; }); };
  var lee = function (u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(u); return r.json(); }); };

  Promise.all([lee('/api/ajustes'), lee('/productos.json')]).then(function (r) {
    if (!r[0].activo) return;
    AJ = r[0]; CAT = r[1];
    try { cart = JSON.parse(localStorage.getItem('oc_cart')) || []; } catch (_) {}
    if (!Array.isArray(cart)) cart = [];
    cart = cart.filter(function (i, n) {
      return i && producto(i.id) && cart.findIndex(function (j) { return j && j.id === i.id; }) === n;
    }).map(function (i) { return { id: i.id, qty: tope(i.id, i.qty) }; });
    encender();
  }).catch(function () { /* se queda el link de pago */ });

  function tope(id, n) { return Math.max(1, Math.min(Math.floor(Number(n)) || 1, producto(id).maxQty || 10)); }
  function total() { return cart.reduce(function (s, i) { return s + producto(i.id).price * i.qty; }, cart.length ? CAT.shipping.cost : 0); }

  function encender() {
    document.querySelectorAll('[data-carrito="agregar"]').forEach(function (b) {
      b.textContent = 'Agregar al carrito — ' + soles(CAT.products[0].price); b.setAttribute('role', 'button');
      b.addEventListener('click', function (e) { e.preventDefault(); agregar(CAT.products[0].id); abrir(); });
    });
    document.querySelectorAll('[data-carrito="abrir"]').forEach(function (b) {
      b.innerHTML = 'Carrito <span class="cart-badge" id="cartBadge">0</span>'; b.setAttribute('role', 'button');
      b.addEventListener('click', function (e) { e.preventDefault(); abrir(); });
    });
    $('cartPrueba').hidden = !AJ.prueba;
    $('cartOverlay').addEventListener('click', cerrar);
    $('cartClose').addEventListener('click', cerrar);
    $('shipBack').addEventListener('click', function () { if (!ocupado) irA('items'); });
    $('okCerrar').addEventListener('click', function () { $('successOverlay').hidden = true; if (antes) antes.focus(); });
    $('cartCta').addEventListener('click', function () { if (paso === 'items') irA('envio'); else pagar(); });
    $('shipForm').addEventListener('submit', function (e) { e.preventDefault(); pagar(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && $('cartDrawer').classList.contains('open')) cerrar(); });
    $('cartItems').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-id]'); if (!b) return;
      var id = b.dataset.id, i = cart.find(function (x) { return x.id === id; });
      if (b.dataset.a === 'quitar') cart = cart.filter(function (x) { return x.id !== id; });
      else i.qty = tope(id, i.qty + Number(b.dataset.a));
      guardar();
      var otra = $('cartItems').querySelector('button[data-a="' + b.dataset.a + '"]'); (otra || $('cartTitle')).focus();
    });
    guardar();
  }

  function agregar(id) {
    var i = cart.find(function (x) { return x.id === id; });
    if (i) i.qty = tope(id, i.qty + 1); else cart.push({ id: id, qty: 1 });
    guardar();
  }
  function guardar() { try { localStorage.setItem('oc_cart', JSON.stringify(cart)); } catch (_) {} pintar(); }

  function pintar() {
    var n = cart.reduce(function (s, i) { return s + i.qty; }, 0);
    $('cartBadge').textContent = n;
    $('cartItems').innerHTML = !n ? '<p class="cart-empty">Tu carrito está vacío.</p>' : cart.map(function (i) {
      var p = producto(i.id), b = function (a, txt, et) { return '<button type="button" class="qty-btn" data-a="' + a + '" data-id="' + p.id + '" aria-label="' + et + '">' + txt + '</button>'; };
      return '<div class="cart-item"><img src="' + p.image + '" alt="" /><div class="ci-info"><div class="ci-name">' + p.shortName + '</div><div class="ci-price">' + soles(p.price) +
        ' cada uno</div><div class="ci-controls">' + b(-1, '−', 'Quitar uno') + '<span class="qty-num" aria-live="polite">' + i.qty + '</span>' + b(1, '+', 'Agregar uno') +
        '<button type="button" class="ci-remove" data-a="quitar" data-id="' + p.id + '">Quitar</button></div></div></div>';
    }).join('');
    $('cartSubtotal').textContent = soles(n ? total() - CAT.shipping.cost : 0);
    $('cartShipping').textContent = CAT.shipping.cost ? soles(CAT.shipping.cost) : 'Gratis';
    $('cartTotal').textContent = soles(total());
    $('cartFoot').hidden = !n;
    boton();
  }
  function boton(txt) {
    $('cartCta').disabled = ocupado; $('shipBack').disabled = ocupado;
    $('cartCta').textContent = txt || (paso === 'items' ? 'Continuar' : 'Pagar ' + soles(total()));
  }
  function irA(p) {
    paso = p; error('');
    $('stepItems').hidden = p !== 'items'; $('shipForm').hidden = p !== 'envio';
    $('cartTitle').textContent = p === 'items' ? 'Tu carrito' : 'Datos de entrega';
    boton(); $('cartTitle').focus();
    if (p === 'envio') cargarCulqi().catch(function () {});          // se adelanta la carga mientras llena sus datos
  }
  function abrir() {
    antes = document.activeElement;
    $('cartDrawer').inert = false; $('cartDrawer').classList.add('open'); $('cartOverlay').classList.add('open');
    if (!ocupado) irA('items');
  }
  function cerrar() {
    if (ocupado) return;                                             // no se cierra a mitad de un cobro
    $('cartDrawer').classList.remove('open'); $('cartOverlay').classList.remove('open'); $('cartDrawer').inert = true;
    if (antes) antes.focus();
  }
  function error(t, campo) { $('cartError').textContent = t; $('cartError').hidden = !t; if (t) $('cartError').scrollIntoView({ block: 'nearest' }); if (campo) campo.focus(); }
  function contacto() { return ' Escríbenos a ' + E.correo + ' o por Instagram a @' + E.instagram + '.'; }

  // ── Culqi: https://docs.culqi.com/es/documentacion/checkout/checkout-custom y /culqi-3ds ──
  var cargas = {}, dispositivo = null;
  function script(u, listo) {
    if (listo()) return Promise.resolve();
    return cargas[u] || (cargas[u] = new Promise(function (ok, mal) {
      var s = document.createElement('script'), falla = function () { delete cargas[u]; s.remove(); mal(new Error('carga')); };
      s.src = u; s.onerror = falla; s.onload = function () { if (listo()) ok(); else falla(); };
      document.head.appendChild(s);
    }));
  }
  function cargarCulqi() {
    return Promise.all([
      script('https://js.culqi.com/checkout-js', function () { return window.CulqiCheckout; }),
      script('https://3ds.culqi.com', function () { return window.Culqi3DS; })
    ]).then(function () {
      if (escuchando) return;
      escuchando = true;
      window.Culqi3DS.publicKey = AJ.llave;
      window.Culqi3DS.options = { showModal: true, showLoading: true, showIcon: true, closeModalAction: function () { fin3DS('No se completó la verificación de tu banco. No se te cobró nada.'); },
        style: { btnColor: '#A8512B', btnTextColor: '#FFFFFF' } };
      window.addEventListener('message', function (e) {
        if (e.origin !== window.location.origin || !espera3DS || !e.data) return;
        if (e.data.parameters3DS) { var d = espera3DS; espera3DS = null; d.verificacion = e.data.parameters3DS; cobrar(d); }
        else if (e.data.error) fin3DS('Tu banco no pudo verificar el pago. No se te cobró nada. Intenta con otra tarjeta o con Yape.');
      });
    });
  }
  function fin3DS(t) { if (!espera3DS) return; espera3DS = null; soltar(t); }
  function soltar(t) { ocupado = false; boton(); if (window.Culqi3DS) window.Culqi3DS.reset(); error(t); }

  async function pagar() {
    if (ocupado || !cart.length) return;
    error('');
    var f = $('shipForm'), cel = $('shTelefono').value.replace(/\D/g, '').replace(/^51(?=9\d{8}$)/, '');
    var malo = Array.prototype.find.call(f.elements, function (x) { return x.willValidate && (!x.checkValidity() || (x.required && !x.value.trim())); });
    if (malo) return error(malo.id === 'shEmail' && malo.value.trim() ? 'Revisa tu correo, parece incompleto.' : 'Falta completar: ' + f.querySelector('label[for="' + malo.id + '"]').firstChild.textContent.trim().toLowerCase() + '.', malo);
    if (!/^9\d{8}$/.test(cel)) return error('Revisa tu celular: son 9 dígitos y empieza con 9.', $('shTelefono'));

    var cliente = {}; new FormData(f).forEach(function (v, k) { cliente[k] = String(v).trim(); });
    cliente.telefono = cel;
    var d = { items: cart.map(function (i) { return { id: i.id, qty: i.qty }; }), total: total(), cliente: cliente };

    ocupado = true; boton('Abriendo el pago…');
    try { await cargarCulqi(); } catch (_) { ocupado = false; boton(); return error('No se pudo abrir el pago. Revisa tu conexión e inténtalo de nuevo.'); }
    try { if (!dispositivo) dispositivo = await Promise.race([window.Culqi3DS.generateDevice(), new Promise(function (r) { setTimeout(r, 5000); })]); } catch (_) {}
    d.dispositivo = dispositivo || undefined;

    var partes = cliente.nombre.split(/\s+/), medios = { tarjeta: true, yape: true, billetera: false, bancaMovil: false, agente: false, cuotealo: false };
    try {
      var culqi = new window.CulqiCheckout(AJ.llave, {
        settings: { title: 'OceanCare', currency: 'PEN', amount: d.total },
        client: { email: cliente.correo, firstName: partes[0], lastName: partes.slice(1).join(' ') },
        options: { lang: 'es', installments: false, modal: true, paymentMethods: medios, paymentMethodsSort: ['tarjeta', 'yape'] },
        appearance: { theme: 'default', menuType: 'sidebar', buttonCardPayText: 'Pagar ' + soles(d.total),
          defaultStyle: { bannerColor: '#A8512B', buttonBackground: '#A8512B', menuColor: '#A8512B', linksColor: '#A8512B', buttonTextColor: '#FFFFFF', priceColor: '#A8512B' } }
      });
      culqi.culqi = function () {
        if (culqi.token) { d.token = culqi.token.id; d.correoPago = culqi.token.email || cliente.correo; culqi.close(); cobrar(d); }
        else if (culqi.error) { culqi.close(); error(culqi.error.user_message || 'No se pudo procesar el pago. Inténtalo de nuevo.'); }
      };
      culqi.open();
      ocupado = false; boton();                                      // si cierra la ventana de Culqi, puede volver a intentar
    } catch (_) { ocupado = false; boton(); error('No se pudo abrir el pago. Inténtalo de nuevo.'); }
  }

  async function cobrar(d) {
    ocupado = true; error(''); boton('Procesando el pago…');
    var r;
    try { r = await (await fetch('/api/charge', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) })).json(); }
    catch (_) { return soltar('Se cortó la conexión y no sabemos si el pago entró. No pagues de nuevo todavía.' + contacto()); }
    if (r.verificar && !d.verificacion) {
      espera3DS = d; boton('Verificando con tu banco…');
      window.Culqi3DS.settings = { charge: { totalAmount: d.total, currency: 'PEN', returnUrl: window.location.href.split('#')[0] }, card: { email: d.correoPago } };
      try { await window.Culqi3DS.initAuthentication(d.token); } catch (_) { fin3DS('No se pudo abrir la verificación de tu banco. No se te cobró nada. Inténtalo de nuevo.'); }
      return;
    }
    if (!r.ok) return soltar((r.error || 'No pudimos procesar el pago.') + (r.duda ? contacto() : ''));

    if (window.Culqi3DS) window.Culqi3DS.reset();
    cart = []; ocupado = false; $('shipForm').reset(); paso = 'items'; guardar(); cerrar();
    $('okTexto').textContent = r.pedido ? 'Gracias por tu compra. Te enviamos el detalle a ' + (r.prueba ? E.correo : d.cliente.correo) + '.'
      : 'Gracias por tu compra. Tu pago entró, pero no pudimos enviarte el correo. Guarda este número.' + contacto();
    $('orderId').textContent = (r.pedido ? 'Pedido ' + r.pedido : 'Operación ' + r.cargo) + (r.prueba ? ' (prueba, no se cobró de verdad)' : '');
    $('successOverlay').hidden = false; $('okTitulo').focus();
  }
})();
