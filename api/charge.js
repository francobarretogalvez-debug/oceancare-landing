// OceanCare — Función de cobro seguro (Vercel Serverless)
// Recibe el token de Culqi Checkout + carrito + datos de envío,
// recalcula el total SERVER-SIDE (anti-manipulación) y ejecuta el cargo.
//
// Producción: configurar CULQI_SECRET_KEY en Vercel → Settings → Environment Variables.
// Sin esa variable corre en MODO PRUEBA con la llave pública de la doc de Culqi.

const catalog = require('../productos.json');

const CULQI_SECRET_KEY = process.env.CULQI_SECRET_KEY || 'sk_test_UTCQSGcXW8bCyU59'; // fallback: llave sandbox de la documentación oficial de Culqi
const IS_TEST_MODE = !process.env.CULQI_SECRET_KEY;

function clean(str, max = 120) {
  return String(str || '').replace(/[<>]/g, '').trim().slice(0, max);
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Método no permitido' });
  }

  try {
    const { token, email, items, customer, deviceId } = req.body || {};

    // ── Validaciones básicas ──────────────────────────────
    if (!token || typeof token !== 'string' || !token.startsWith('tkn_')) {
      return res.status(400).json({ ok: false, error: 'Token de pago inválido.' });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ ok: false, error: 'Correo inválido.' });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ ok: false, error: 'El carrito está vacío.' });
    }
    if (!customer || !clean(customer.nombre) || !clean(customer.telefono) || !clean(customer.direccion) || !clean(customer.distrito)) {
      return res.status(400).json({ ok: false, error: 'Faltan datos de envío.' });
    }

    // ── Recalcular total SERVER-SIDE desde el catálogo ────
    let amount = 0;
    const lineas = [];
    for (const item of items) {
      const product = catalog.products.find(p => p.id === item.id && p.active);
      if (!product) {
        return res.status(400).json({ ok: false, error: `Producto no disponible: ${clean(item.id, 40)}` });
      }
      const qty = Math.floor(Number(item.qty));
      if (!Number.isFinite(qty) || qty < 1 || qty > (product.maxQty || 10)) {
        return res.status(400).json({ ok: false, error: 'Cantidad inválida.' });
      }
      amount += product.price * qty;
      lineas.push(`${qty}x ${product.shortName} (S/${(product.price / 100).toFixed(2)} c/u)`);
    }
    amount += catalog.shipping.cost;

    if (amount < 300) { // mínimo Culqi: S/3.00
      return res.status(400).json({ ok: false, error: 'Monto mínimo no alcanzado.' });
    }

    // ── Separar nombre para antifraude ────────────────────
    const nombreCompleto = clean(customer.nombre);
    const partes = nombreCompleto.split(/\s+/);
    const firstName = partes[0] || 'Cliente';
    const lastName = partes.slice(1).join(' ') || 'OceanCare';

    // ── Crear el cargo en Culqi ───────────────────────────
    const chargeBody = {
      amount,
      currency_code: 'PEN',
      email: clean(email, 100),
      source_id: token,
      capture: true,
      description: clean(`OceanCare web: ${lineas.join(' + ')}`, 80),
      antifraud_details: {
        first_name: clean(firstName, 50),
        last_name: clean(lastName, 50),
        phone_number: clean(customer.telefono, 15),
        address: clean(customer.direccion, 100),
        address_city: clean(customer.distrito, 50),
        country_code: 'PE'
      },
      metadata: {
        pedido: clean(lineas.join(' | '), 250),
        envio_nombre: clean(customer.nombre, 100),
        envio_telefono: clean(customer.telefono, 20),
        envio_direccion: clean(customer.direccion, 150),
        envio_distrito: clean(customer.distrito, 60),
        envio_ciudad: clean(customer.ciudad || 'Lima', 60),
        envio_referencia: clean(customer.referencia || '-', 150),
        device_id: clean(deviceId || '-', 60),
        canal: 'web-carrito'
      }
    };

    const culqiRes = await fetch('https://api.culqi.com/v2/charges', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${CULQI_SECRET_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(chargeBody)
    });

    const data = await culqiRes.json();

    // ── Respuesta ─────────────────────────────────────────
    if (culqiRes.ok && data.id) {
      return res.status(200).json({
        ok: true,
        chargeId: data.id,
        amount: (amount / 100).toFixed(2),
        testMode: IS_TEST_MODE,
        message: data.outcome && data.outcome.user_message ? data.outcome.user_message : 'Pago exitoso'
      });
    }

    // Error devuelto por Culqi (tarjeta rechazada, 3DS requerido, etc.)
    const userMsg = data.user_message || 'No pudimos procesar el pago. Intenta con otra tarjeta o Yape.';
    const needs3DS = /3DS|autenticaci/i.test(JSON.stringify(data));
    return res.status(402).json({
      ok: false,
      error: userMsg,
      needs3DS,
      testMode: IS_TEST_MODE
    });

  } catch (err) {
    console.error('[charge] error:', err);
    return res.status(500).json({ ok: false, error: 'Error interno. Inténtalo de nuevo en un momento.' });
  }
};
