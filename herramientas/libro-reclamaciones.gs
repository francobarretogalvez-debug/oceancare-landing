/**
 * OceanCare — Libro de Reclamaciones y pedidos (Google Apps Script, gratis)
 *
 * Reclamos: recibe la hoja desde la web, le pone número correlativo, fecha y hora, la guarda en
 * una hoja de cálculo privada y envía la copia al consumidor y a la empresa.
 * Pedidos: recibe cada compra ya cobrada, la guarda en la pestaña "Pedidos" y avisa por correo.
 * Los pasos para instalarlo están en herramientas/LEEME.md
 */
var EMPRESA = {
  razonSocial: 'MAREA BRANDS S.A.C.',
  ruc: '20615716261',
  direccion: 'Av. Monterrico Chico 464, Urb. Santa Teresa, Santiago de Surco, Lima', // igual que en config.js
  correo: 'oceancareperu@gmail.com' // recibe cada reclamo y es a donde responde el consumidor
};
var CODIGO = 'WEB-01';           // código de identificación de este libro
var ZONA = 'America/Lima';
var MAX_POR_DIA = 40;            // topes para que nadie use el formulario para mandar spam
var MAX_POR_CORREO = 3;
var COLUMNAS = ['Número', 'Fecha y hora', 'Responder hasta', 'Tipo', 'Nombre', 'Documento', 'Correo', 'Teléfono',
  'Domicilio', 'Menor de edad', 'Representante', 'Bien', 'Monto S/', 'Descripción', 'Detalle', 'Pedido',
  'Responder por', 'Copia enviada', 'Observaciones y acciones del proveedor', 'Fecha de respuesta', 'Id de envío'];
var COLUMNAS_PEDIDO = ['Pedido', 'Fecha y hora', 'Despachar hasta', 'Nombre', 'Celular', 'Correo', 'Dirección', 'Distrito', 'Ciudad',
  'Referencia', 'Productos', 'Total S/', 'Medio de pago', 'Cargo de Culqi', 'Comprobante emitido', 'Fecha de despacho', 'Notas'];
var PIE = 'Destinatario: consumidor. La formulación del reclamo no impide acudir a otras vías de solución de controversias ' +
  'ni es requisito previo para interponer una denuncia ante el INDECOPI. El proveedor debe dar respuesta en un plazo ' +
  'no mayor de quince (15) días hábiles, improrrogables.';

function doPost(e) {
  var salida;
  try {
    var x = JSON.parse(e.postData.contents);
    salida = x.accion === 'pedido' ? registrarPedido(x) : registrar(x);
  }
  catch (err) {
    console.error(err);
    salida = { ok: false, error: err.publico ? err.message : 'No pudimos registrar tus datos.' };
  }
  return ContentService.createTextOutput(JSON.stringify(salida)).setMimeType(ContentService.MimeType.JSON);
}

function registrar(x) {
  if (x.web) throw fallo('No pudimos registrar tu hoja.');            // campo trampa: solo lo llena un robot
  if (!EMPRESA.direccion || !EMPRESA.correo) throw fallo('El libro todavía no está activo.');
  var d = {
    tipo: x.tipo === 'Queja' ? 'Queja' : 'Reclamo',
    nombre: t(x.nombre, 120), doc: t(x.tipoDoc, 25) + ' ' + t(x.numDoc, 20), correo: t(x.correo, 120),
    telefono: t(x.telefono, 20), domicilio: t(x.domicilio, 200), menor: x.menor === 'Sí' ? 'Sí' : 'No',
    apoderado: t(x.apoderado, 300), bien: x.bien === 'Servicio' ? 'Servicio' : 'Producto', monto: t(x.monto, 12),
    descripcion: t(x.descripcion, 300), detalle: t(x.detalle, 3000), pedido: t(x.pedido, 1500),
    respuesta: x.respuesta === 'Carta' ? 'Carta' : 'Correo'
  };
  if (!d.nombre || !t(x.numDoc, 20) || !d.descripcion || !d.detalle || !d.pedido) throw fallo('Faltan datos obligatorios.');
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(d.correo)) throw fallo('Revisa el correo, parece incompleto.');
  if (d.respuesta === 'Carta' && !d.domicilio) throw fallo('Falta el domicilio para enviarte la carta.');
  if (d.menor === 'Sí' && !d.apoderado) throw fallo('Faltan los datos de la madre, el padre o el representante.');

  var candado = LockService.getScriptLock();
  candado.waitLock(20000);
  var hoja, fila, numero, fecha, limite;
  try {
    hoja = abrirHoja();
    var id = t(x.envioId, 40), previa = buscarEnvio(hoja, id);
    if (previa) return respuesta(d, previa.numero, previa.fecha, previa.limite, previa.copia === 'Sí');
    topes(d.correo);
    var p = PropertiesService.getScriptProperties(), n = Number(p.getProperty('correlativo') || 0) + 1, ahora = new Date();
    numero = ('00000000' + n).slice(-9) + '-' + Utilities.formatDate(ahora, ZONA, 'yyyy');
    fecha = Utilities.formatDate(ahora, ZONA, 'dd/MM/yyyy HH:mm');
    limite = sumarHabiles(ahora, 15);
    hoja.appendRow([numero, fecha, limite, d.tipo, d.nombre, d.doc, d.correo, d.telefono, d.domicilio, d.menor, d.apoderado,
      d.bien, d.monto, d.descripcion, d.detalle, d.pedido, d.respuesta, 'No', '', '', id].map(celda));
    fila = hoja.getLastRow();
    p.setProperty('correlativo', String(n));
    SpreadsheetApp.flush();
  } finally { candado.releaseLock(); }

  // El reclamo ya quedó guardado: si falla el correo, igual se le da su número.
  var html = hojaHtml(d, numero, fecha), enviado = false;
  try {
    var pdf = Utilities.newBlob(html, 'text/html', 'hoja.html').getAs('application/pdf').setName('Hoja-de-reclamacion-' + numero + '.pdf');
    MailApp.sendEmail({ to: d.correo, replyTo: EMPRESA.correo, name: 'OceanCare', attachments: [pdf],
      subject: 'Tu hoja de reclamación N.° ' + numero, htmlBody: html });
    enviado = true;
    hoja.getRange(fila, COLUMNAS.indexOf('Copia enviada') + 1).setValue('Sí');
  } catch (err) { console.error('copia al consumidor', err); }
  try {
    MailApp.sendEmail({ to: EMPRESA.correo, replyTo: d.correo, name: 'Libro de Reclamaciones OceanCare',
      subject: d.tipo + ' N.° ' + numero + ': responder hasta el ' + limite, htmlBody: html +
      (enviado ? '' : '<p><b>Ojo: la copia al consumidor no salió. Envíasela tú.</b></p>') });
  } catch (err) { console.error('aviso a la empresa', err); }
  return respuesta(d, numero, fecha, limite, enviado);
}

/** Solo entra lo que manda nuestro servidor, que conoce la clave. La web nunca la ve. */
function registrarPedido(x) {
  var p = PropertiesService.getScriptProperties(), clave = p.getProperty('clavePedidos');
  if (!clave || x.clave !== clave) throw fallo('Clave de pedidos incorrecta.');
  var cargo = t(x.cargo, 60), prueba = x.prueba !== false;
  if (!/^chr_/.test(cargo)) throw fallo('Falta el cargo.');
  var d = {
    nombre: t(x.nombre, 80), telefono: t(x.telefono, 15), correo: t(x.correo, 100), direccion: t(x.direccion, 100), distrito: t(x.distrito, 60),
    ciudad: t(x.ciudad, 30), referencia: t(x.referencia, 150), detalle: t(x.detalle, 300), total: t(x.total, 12), medio: t(x.medio, 20)
  };
  var candado = LockService.getScriptLock(), numero, fecha, limite;
  candado.waitLock(10000);
  try {
    var hoja = abrirPedidos(), previo = buscarCargo(hoja, cargo);
    if (previo) return { ok: true, numero: previo };
    var cuenta = prueba ? 'pedidoPrueba' : 'pedidoReal', n = Number(p.getProperty(cuenta) || 0) + 1, ahora = new Date();
    numero = (prueba ? 'PRUEBA-' : 'P-') + ('0000' + n).slice(-Math.max(4, String(n).length));
    fecha = Utilities.formatDate(ahora, ZONA, 'dd/MM/yyyy HH:mm');
    limite = Utilities.formatDate(new Date(ahora.getTime() + 72 * 3600000), ZONA, 'dd/MM/yyyy HH:mm');
    hoja.appendRow([numero, fecha, limite, d.nombre, d.telefono, d.correo, d.direccion, d.distrito, d.ciudad, d.referencia,
      d.detalle, d.total, d.medio, cargo, '', '', ''].map(celda));
    p.setProperty(cuenta, String(n));
    SpreadsheetApp.flush();
  } finally { candado.releaseLock(); }

  // El pedido ya quedó guardado: si falla un correo, el otro igual sale.
  var datos = [['Pedido', numero], ['Fecha y hora', fecha + ' (hora de Lima)'], ['Productos', d.detalle], ['Total pagado', 'S/ ' + d.total], ['Medio de pago', d.medio],
    ['Nombre', d.nombre], ['Celular', d.telefono], ['Correo', d.correo], ['Dirección', d.direccion + ', ' + d.distrito + ', ' + d.ciudad], ['Referencia', d.referencia]];
  var marca = prueba ? '[PRUEBA] ' : '';
  try {
    MailApp.sendEmail({ to: EMPRESA.correo, replyTo: d.correo, name: 'Pedidos OceanCare', subject: marca + 'Nuevo pedido ' + numero + ': ' + d.distrito + ', S/ ' + d.total,
      htmlBody: carta('Nuevo pedido ' + numero, '<p><b>Falta:</b> emitir el comprobante y despachar antes del ' + h(limite) + '.</p>', datos.concat([['Cargo de Culqi', cargo]])) });
  } catch (err) { console.error('aviso de pedido', err); }
  try {
    // En modo de prueba la copia del cliente llega a la empresa, nunca al correo que se escribió en el formulario.
    MailApp.sendEmail({ to: prueba ? EMPRESA.correo : d.correo, replyTo: EMPRESA.correo, name: 'OceanCare', subject: marca + 'Recibimos tu pedido ' + numero,
      htmlBody: carta('Gracias por tu compra', '<p>Recibimos tu pago. Despachamos en 24 a 72 horas y luego llega en 1 a 2 días en Lima y en 3 a 6 días en provincias.</p>' +
        '<p>Si algún dato está mal, responde este correo apenas puedas.</p>', datos) });
  } catch (err) { console.error('copia del pedido', err); }
  return { ok: true, numero: numero };
}

function carta(titulo, intro, datos) {
  return '<div style="font-family:Arial,sans-serif;font-size:14px;color:#1a1a1a"><h2>' + h(titulo) + '</h2>' + intro + '<table cellpadding="7" style="border-collapse:collapse;width:100%">' +
    datos.map(function (f) {
      return '<tr><td style="border:1px solid #bbb;width:32%;vertical-align:top"><b>' + h(f[0]) + '</b></td><td style="border:1px solid #bbb">' + (h(f[1]) || '-') + '</td></tr>';
    }).join('') + '</table><p style="font-size:12px">' + h(EMPRESA.razonSocial) + ' · RUC ' + h(EMPRESA.ruc) + ' · ' + h(EMPRESA.correo) + '</p></div>';
}

function abrirPedidos() {
  var libro = abrirHoja().getParent(), s = libro.getSheetByName('Pedidos') || libro.insertSheet('Pedidos', libro.getSheets().length);
  if (s.getLastRow() === 0) { s.appendRow(COLUMNAS_PEDIDO); s.setFrozenRows(1); }
  return s;
}

function buscarCargo(s, cargo) {
  if (s.getLastRow() < 2) return null;
  var c = COLUMNAS_PEDIDO.indexOf('Cargo de Culqi'), v = s.getRange(2, 1, s.getLastRow() - 1, COLUMNAS_PEDIDO.length).getDisplayValues();
  for (var i = v.length - 1; i >= 0; i--) if (v[i][c] === cargo) return v[i][0];
  return null;
}

function respuesta(d, numero, fecha, limite, enviado) {
  return { ok: true, numero: numero, correoEnviado: enviado, hoja: filas(d, fecha), pie: PIE };
}

function filas(d, fecha) {
  return [['Fecha y hora', fecha + ' (hora de Lima)'], ['Código del libro', CODIGO], ['Tipo', d.tipo],
    ['Consumidor', d.nombre], ['Documento', d.doc], ['Correo', d.correo], ['Teléfono', d.telefono], ['Domicilio', d.domicilio]]
    .concat(d.menor === 'Sí' ? [['Madre, padre o representante', d.apoderado]] : [])
    .concat([['Bien contratado', d.bien + ': ' + d.descripcion], ['Monto reclamado', d.monto ? 'S/ ' + d.monto : ''],
      ['Detalle', d.detalle], ['Pedido del consumidor', d.pedido], ['Responder por', d.respuesta],
      ['Conformidad del consumidor', 'Confirmada en la web'], ['Observaciones y acciones adoptadas por el proveedor', '']]);
}

function hojaHtml(d, numero, fecha) {
  return '<div style="font-family:Arial,sans-serif;font-size:14px;color:#1a1a1a"><h2>Hoja de Reclamación N.° ' + numero + '</h2><p>' +
    h(EMPRESA.razonSocial) + ' · RUC ' + h(EMPRESA.ruc) + '<br>' + h(EMPRESA.direccion) + '</p><table cellpadding="7" style="border-collapse:collapse;width:100%">' +
    filas(d, fecha).map(function (p) {
      return '<tr><td style="border:1px solid #bbb;width:32%;vertical-align:top"><b>' + h(p[0]) + '</b></td><td style="border:1px solid #bbb">' +
        (h(p[1]).replace(/\n/g, '<br>') || '-') + '</td></tr>';
    }).join('') + '</table><p style="font-size:12px">' + h(PIE) + '</p></div>';
}

function abrirHoja() {
  var p = PropertiesService.getScriptProperties(), id = p.getProperty('hojaId'), libro;
  if (id) libro = SpreadsheetApp.openById(id);
  else {
    libro = SpreadsheetApp.create('OceanCare - Libro de Reclamaciones');
    p.setProperty('hojaId', libro.getId());
  }
  var s = libro.getSheets().filter(function (x) { return x.getName() !== 'Pedidos'; })[0]; // los pedidos tienen su propia pestaña
  if (s.getLastRow() === 0) { s.appendRow(COLUMNAS); s.setFrozenRows(1); }
  return s;
}

function buscarEnvio(s, id) {
  if (!id || s.getLastRow() < 2) return null;
  var v = s.getRange(2, 1, s.getLastRow() - 1, COLUMNAS.length).getDisplayValues();
  for (var i = v.length - 1; i >= 0; i--) {
    if (v[i][COLUMNAS.length - 1] === id) return { numero: v[i][0], fecha: v[i][1], limite: v[i][2], copia: v[i][COLUMNAS.indexOf('Copia enviada')] };
  }
  return null;
}

function topes(correo) {
  var c = CacheService.getScriptCache(), dia = Utilities.formatDate(new Date(), ZONA, 'yyyyMMdd');
  [['total' + dia, MAX_POR_DIA], [dia + correo.toLowerCase(), MAX_POR_CORREO]].forEach(function (k) {
    var n = Number(c.get(k[0]) || 0);
    if (n >= k[1]) throw fallo('Hoy ya recibimos muchas hojas por aquí. Escríbenos a ' + EMPRESA.correo + '.');
    c.put(k[0], String(n + 1), 21600);
  });
}

/** Cuenta lunes a viernes. No descuenta feriados: la fecha sale antes, nunca después, del límite real. */
function sumarHabiles(desde, dias) {
  var f = Utilities.formatDate(desde, ZONA, 'yyyy-MM-dd').split('-'), x = new Date(Date.UTC(+f[0], f[1] - 1, +f[2]));
  while (dias > 0) { x.setUTCDate(x.getUTCDate() + 1); if (x.getUTCDay() % 6 !== 0) dias--; }
  return ('0' + x.getUTCDate()).slice(-2) + '/' + ('0' + (x.getUTCMonth() + 1)).slice(-2) + '/' + x.getUTCFullYear();
}

function t(v, max) { return String(v == null ? '' : v).trim().slice(0, max); }
function h(v) { return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function celda(v) { v = String(v); return /^[=+\-@\t\r]/.test(v) || /^\d/.test(v) ? "'" + v : v; } // texto, nunca fórmula
function fallo(m) { var e = new Error(m); e.publico = true; return e; }

/** Ejecútala desde el editor: pide los permisos, crea las hojas y muestra la clave que va en Vercel (PEDIDOS_CLAVE). */
function instalar() {
  var p = PropertiesService.getScriptProperties(), clave = p.getProperty('clavePedidos');
  if (!clave) { clave = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); p.setProperty('clavePedidos', clave); }
  console.log('Hoja lista: ' + abrirPedidos().getParent().getUrl());
  console.log('Clave de pedidos (cópiala solo en Vercel, no la compartas): ' + clave);
}
