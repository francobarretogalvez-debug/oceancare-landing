# OceanCare

Web de venta: `index.html`, imágenes y páginas legales, más dos funciones en `api/` para el carrito. Se despliega en Vercel.

- `config.js`: datos de la empresa. `productos.json`: precio, cantidad máxima y envío.
- `carrito.js`: carrito y pago con Culqi (tarjeta y Yape, con verificación 3DS).
- `api/ajustes.js`: dice si el carrito puede cobrar. `api/charge.js`: cobra y registra el pedido.
- `herramientas/LEEME.md`: script de Google y llaves que van en Vercel.
