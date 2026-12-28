// Ajustes del cobro. Las llaves viven solo en Vercel (Settings > Environment Variables), nunca en este repositorio.
//   CULQI_PUBLIC_KEY, CULQI_SECRET_KEY: las dos del mismo ambiente, prueba (test) o reales (live).
//   PEDIDOS_CLAVE: la que muestra la función "instalar" del script de Google.
// En producción solo se aceptan llaves reales y fuera de producción solo de prueba. Así nunca se simula una venta
// en la web en vivo ni se cobra de verdad en una vista previa.
const empresa = require('../config.js');

module.exports = function ajustes(env = process.env) {
  const publica = (env.CULQI_PUBLIC_KEY || '').trim(), secreta = (env.CULQI_SECRET_KEY || '').trim();
  const clave = (env.PEDIDOS_CLAVE || '').trim(), modo = env.VERCEL_ENV === 'production' ? 'live' : 'test';
  const faltan = [];
  if (!publica.startsWith(`pk_${modo}_`)) faltan.push('CULQI_PUBLIC_KEY');
  if (!secreta.startsWith(`sk_${modo}_`)) faltan.push('CULQI_SECRET_KEY');
  if (clave.length < 32) faltan.push('PEDIDOS_CLAVE');
  if (!empresa.libroEndpoint) faltan.push('libroEndpoint');
  return { activo: faltan.length === 0, faltan, prueba: modo === 'test', publica, secreta, clave, pedidos: empresa.libroEndpoint };
};
