// Le dice a la web si el carrito puede cobrar. Si falta algo, la web sigue usando el link de pago.
const ajustes = require('./_ajustes.js');

module.exports = (req, res) => {
  const a = ajustes();
  if (!a.activo) console.warn('[ajustes] carrito apagado, revisar:', a.faltan.join(', '));
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json(a.activo ? { activo: true, prueba: a.prueba, llave: a.publica } : { activo: false });
};
