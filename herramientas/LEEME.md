# Activar el Libro de Reclamaciones

El formulario de la web envía cada hoja a un script de Google. El script le pone número, la guarda en una
hoja de cálculo privada y manda la copia al consumidor y a la empresa. No cuesta nada.

1. Entra a <https://script.google.com> con la cuenta de Google que recibirá los reclamos y crea un proyecto nuevo.
2. Pega todo el contenido de `libro-reclamaciones.gs` y completa `direccion` y `correo` arriba.
3. Elige la función `instalar` y pulsa **Ejecutar**. Google pide permiso para crear la hoja de cálculo y enviar correos.
4. **Implementar > Nueva implementación > Aplicación web**. Ejecutar como: **Yo**. Quién tiene acceso: **Cualquier usuario**.
5. Copia la URL que termina en `/exec` y ponla en `config.js`, en `libroEndpoint`, junto con `direccion` y `correo`.
6. Envía una hoja de prueba y revisa que llegue la copia al correo y la fila a la hoja de cálculo.

## Cada vez que llegue un reclamo

- Responde por escrito antes de la fecha de la columna **Responder hasta** (15 días hábiles, sin prórroga).
- Anota la respuesta y su fecha en las dos columnas del proveedor.
- Conserva la hoja y la respuesta al menos 2 años. No borres filas.
