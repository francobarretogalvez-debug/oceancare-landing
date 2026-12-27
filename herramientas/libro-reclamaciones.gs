/**
 * OceanCare — Libro de Reclamaciones (Google Apps Script, gratis)
 *
 * Recibe la hoja desde la web, le pone número correlativo, fecha y hora, la guarda en
 * una hoja de cálculo privada y envía la copia al consumidor y a la empresa.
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
var PIE = 'Destinatario: consumidor. La formulación del reclamo no impide acudir a otras vías de solución de controversias ' +
  'ni es requisito previo para interponer una denuncia ante el INDECOPI. El proveedor debe dar respuesta en un plazo ' +
  'no mayor de quince (15) días hábiles, improrrogables.';

function doPost(e) {
  var salida;
  try { salida = registrar(JSON.parse(e.postData.contents)); }
  catch (err) {
    console.error(err);
    salida = { ok: false, error: err.publico ? err.message : 'No pudimos registrar tu hoja.' };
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
  var s = libro.getSheets()[0];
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

/** Ejecútala una vez desde el editor: pide los permisos y crea la hoja de cálculo. */
function instalar() { console.log('Hoja lista: ' + abrirHoja().getParent().getUrl()); }
