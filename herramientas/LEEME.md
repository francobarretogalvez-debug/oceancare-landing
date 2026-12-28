# Libro de Reclamaciones y pedidos

La web envía cada reclamo y cada compra cobrada a un script de Google. El script le pone número, la guarda en una
hoja de cálculo privada (los pedidos van en la pestaña **Pedidos**) y manda los correos. No cuesta nada.

## Instalar por primera vez

1. Entra a <https://script.google.com> con la cuenta oceancareperu@gmail.com y crea un proyecto nuevo.
2. Borra lo que aparezca, pega todo el contenido de `libro-reclamaciones.gs` y guarda.
3. Elige la función `instalar` y pulsa **Ejecutar**. Google pide permiso para crear la hoja de cálculo y enviar correos.
   Avisa que no verificó la app porque es un script propio: entra a **Configuración avanzada** para continuar.
4. **Implementar > Nueva implementación > Aplicación web**. Ejecutar como: **Yo**. Quién tiene acceso: **Cualquier usuario**.
5. Copia la URL que termina en `/exec` y ponla en `config.js`, en `libroEndpoint`.
6. Envía una hoja de prueba y revisa que llegue la copia al correo y la fila a la hoja de cálculo.

## Actualizar el código sin cambiar el link

1. Pega el código nuevo encima del anterior y guarda.
2. Ejecuta `instalar`. El registro muestra la clave de pedidos.
3. **Implementar > Administrar implementaciones**, lápiz, Versión: **Nueva versión**, **Implementar**.
   Con "Nueva implementación" saldría otro link y la web seguiría usando el anterior.

## Encender el carrito

En Vercel, **Settings > Environment Variables**. Hace falta volver a desplegar para que tomen efecto.

| Variable | Preview (pruebas) | Production (web en vivo) |
| --- | --- | --- |
| `CULQI_PUBLIC_KEY` | `pk_test_…` | `pk_live_…` |
| `CULQI_SECRET_KEY` | `sk_test_…` | `sk_live_…` |
| `PEDIDOS_CLAVE` | la clave que muestra `instalar` | la misma |

Si falta una o es del ambiente equivocado, el carrito no se enciende y los botones siguen llevando al link de pago.
Ninguna llave se escribe en este repositorio.

## Cada vez que llegue un pedido

- Emite el comprobante y despacha antes de la fecha de **Despachar hasta**. Anota ambas cosas en sus columnas.
- Si un cobro aparece en CulqiPanel y no en la hoja, los datos de entrega están en los metadatos de ese cargo.

## Cada vez que llegue un reclamo

- Responde por escrito antes de la fecha de la columna **Responder hasta** (15 días hábiles, sin prórroga).
- Anota la respuesta y su fecha en las dos columnas del proveedor.
- Conserva la hoja y la respuesta al menos 2 años. No borres filas ni cambies el orden de las pestañas.
