// Cobra un pedido con Culqi y lo registra en la hoja de Google, que avisa por correo.
// El total se calcula aquí con productos.json: lo que mande el navegador solo sirve para comparar.
const catalogo = require('../productos.json');
const ajustes = require('./_ajustes.js');

const CAMPOS_3DS = ['eci', 'xid', 'cavv', 'protocolVersion', 'directoryServerTransactionId'];
const DUDA = 'No pudimos confirmar si el pago entró. No pagues de nuevo todavía: escríbenos y lo revisamos.';
const esCorreo = (v) => /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(v);
const limpio = (v, max) => String(v == null ? '' : v).replace(/[<>\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

function leerPedido(x) {
  const mal = (error) => ({ error });
  const c = x.cliente || {};
  const cliente = {
    nombre: limpio(c.nombre, 80), correo: limpio(c.correo, 100), telefono: limpio(c.telefono, 20).replace(/\D/g, '').replace(/^51(?=9\d{8}$)/, ''),
    direccion: limpio(c.direccion, 100), distrito: limpio(c.distrito, 60), ciudad: limpio(c.ciudad, 30), referencia: limpio(c.referencia, 150)
  };
  if (cliente.nombre.length < 2) return mal('Falta tu nombre.');
  if (!esCorreo(cliente.correo)) return mal('Revisa tu correo, parece incompleto.');
  if (!/^9\d{8}$/.test(cliente.telefono)) return mal('Revisa tu celular: son 9 dígitos y empieza con 9.');
  if (cliente.direccion.length < 5) return mal('Falta tu dirección de entrega.');
  if (cliente.distrito.length < 2 || cliente.ciudad.length < 2) return mal('Falta tu distrito o tu ciudad.');

  if (!Array.isArray(x.items) || !x.items.length || x.items.length > catalogo.products.length) return mal('Tu carrito está vacío.');
  let total = catalogo.shipping.cost;
  const detalle = [], vistos = new Set();
  for (const i of x.items) {
    const p = catalogo.products.find((q) => q.active && i && q.id === i.id);
    if (!p || vistos.has(p.id)) return mal('Ese producto no está disponible.');
    if (!Number.isInteger(i.qty) || i.qty < 1 || i.qty > (p.maxQty || 10)) return mal('Revisa la cantidad.');
    vistos.add(p.id);
    total += p.price * i.qty;
    detalle.push(`${i.qty} x ${p.shortName}`);
  }
  if (x.total !== total) return mal('El precio cambió. Actualiza la página y revisa tu carrito.');
  return { cliente, total, detalle: detalle.join(', ') };
}

async function avisar(a, pedido) {
  for (let intento = 0; intento < 2; intento++) {
    try {
      const r = await fetch(a.pedidos, { method: 'POST', body: JSON.stringify({ accion: 'pedido', clave: a.clave, ...pedido }), signal: AbortSignal.timeout(12000) });
      const d = await r.json();
      if (d.ok) return d;
      console.error('[charge] la hoja de pedidos respondió:', d.error);
      return null;                                   // rechazo claro: reintentar no cambia nada
    } catch (e) { console.error('[charge] aviso de pedido, intento', intento + 1, e.name); }
  }
  return null;                                       // el script reconoce el cargo repetido, no duplica el pedido
}

module.exports = async (req, res) => {
  const responder = (estado, cuerpo) => res.status(estado).json(cuerpo);
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return responder(405, { ok: false, error: 'Método no permitido.' });

  const a = ajustes();
  if (!a.activo) {
    console.error('[charge] cobro apagado, revisar:', a.faltan.join(', '));
    return responder(503, { ok: false, error: 'El pago en la web no está disponible ahora. No se te cobró nada. Escríbenos y te ayudamos.' });
  }

  const x = req.body && typeof req.body === 'object' ? req.body : {};
  if (typeof x.token !== 'string' || !/^(tkn|ype)_(test|live)_\w{8,40}$/.test(x.token)) return responder(400, { ok: false, error: 'No recibimos los datos del pago. Inténtalo de nuevo.' });
  const p = leerPedido(x);
  if (p.error) return responder(400, { ok: false, error: p.error });

  const yape = x.token.startsWith('ype_'), c = p.cliente;
  const correoPago = esCorreo(limpio(x.correoPago, 100)) ? limpio(x.correoPago, 100) : c.correo;
  const [nombre, ...apellidos] = c.nombre.split(' ');
  const cargo = {
    amount: p.total, currency_code: 'PEN', email: correoPago, source_id: x.token, capture: true,
    description: limpio('OceanCare web: ' + p.detalle, 80),
    antifraud_details: {
      first_name: limpio(nombre, 50), last_name: limpio(apellidos.join(' ') || nombre, 50), phone_number: c.telefono,
      address: c.direccion, address_city: c.ciudad, country_code: 'PE'
    },
    // Respaldo: si el aviso falla, los datos de entrega también están en CulqiPanel.
    metadata: {
      pedido: limpio(p.detalle, 200), envio_nombre: c.nombre, envio_telefono: c.telefono, envio_correo: c.correo,
      envio_direccion: c.direccion, envio_distrito: `${c.distrito}, ${c.ciudad}`, envio_referencia: c.referencia || '-', canal: 'web-carrito'
    }
  };
  if (/^[\w-]{8,64}$/.test(x.dispositivo || '')) cargo.antifraud_details.device_finger_print_id = x.dispositivo;
  const verificado = x.verificacion && typeof x.verificacion === 'object';
  if (verificado) {
    cargo.authentication_3DS = {};
    for (const k of CAMPOS_3DS) if (x.verificacion[k] != null) cargo.authentication_3DS[k] = String(x.verificacion[k]).slice(0, 200);
  }

  let r, d;
  try {
    r = await fetch('https://api.culqi.com/v2/charges', {
      method: 'POST', headers: { Authorization: `Bearer ${a.secreta}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(cargo), signal: AbortSignal.timeout(25000)
    });
    d = await r.json();
  } catch (e) {
    console.error('[charge] sin respuesta clara de Culqi:', e.name);
    return responder(502, { ok: false, duda: true, error: DUDA });
  }

  // La documentación de Culqi se contradice sobre qué código (200 o 201) significa "cobrado",
  // así que manda el contenido de la respuesta: un cargo trae un id que empieza con chr_.
  if (r.ok && d && d.object !== 'error' && /^chr_/.test(d.id || '')) {
    const aviso = await avisar(a, {
      cargo: d.id, prueba: a.prueba, medio: yape ? 'Yape' : 'Tarjeta', total: (p.total / 100).toFixed(2), detalle: p.detalle, ...c
    });
    if (!aviso) console.error('[charge] COBRADO SIN AVISO, ver el pedido en CulqiPanel:', d.id);
    return responder(200, { ok: true, prueba: a.prueba, pedido: aviso ? aviso.numero : null, cargo: d.id });
  }
  if (r.ok && d && d.action_code === 'REVIEW') {
    if (!verificado && !yape) return responder(200, { ok: false, verificar: true });
    return responder(402, { ok: false, error: 'Tu banco no confirmó el pago. No se te cobró nada. Intenta con otra tarjeta o con Yape.' });
  }
  if (r.ok || r.status >= 500) {
    console.error('[charge] respuesta inesperada de Culqi:', r.status, d && d.action_code, d && d.type);
    return responder(502, { ok: false, duda: true, error: DUDA });
  }
  console.warn('[charge] pago rechazado:', r.status, d && d.type, d && (d.decline_code || d.code));
  return responder(402, { ok: false, error: limpio((r.status !== 401 && d && d.user_message) || 'No pudimos procesar el pago. No se te cobró nada. Intenta con otra tarjeta o con Yape.', 300) });
};
