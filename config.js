// OceanCare — datos de la empresa que usan todas las páginas.
// Lo que esté vacío ('') se muestra como "Por completar" y NO debe publicarse así.
// Este archivo es público: aquí nunca van llaves ni contraseñas.
var OCEANCARE = {
  razonSocial: 'MAREA BRANDS S.A.C.',
  ruc: '20615716261',
  marca: 'OceanCare',
  direccion: 'Av. Monterrico Chico 464, Urb. Santa Teresa, Santiago de Surco, Lima', // domicilio fiscal
  correo: 'oceancareperu@gmail.com', // correo de atención de la marca
  instagram: 'oceancare.pe',
  // URL que da Google Apps Script al publicar herramientas/libro-reclamaciones.gs
  // (termina en /exec). Recibe el libro de reclamaciones y los pedidos del carrito.
  libroEndpoint: 'https://script.google.com/macros/s/AKfycbx1ohim_x13PaOC5yDBoqJtyjzsgaDcjIeDx6UpiPZiqKHXDKbK-lMrLnt0a0UMU2XK/exec'
};
if (typeof window !== 'undefined') window.OCEANCARE = OCEANCARE;
if (typeof module !== 'undefined') module.exports = OCEANCARE; // lo lee api/
