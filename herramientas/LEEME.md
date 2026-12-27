# Activar el Libro de Reclamaciones

El formulario de la web envía cada hoja a un script de Google. El script le pone número, la guarda en una
hoja de cálculo privada y manda la copia al consumidor y a la empresa. No cuesta nada.

1. Entra a <https://script.google.com> con la cuenta oceancareperu@gmail.com y crea un proyecto nuevo.
2. Borra lo que aparezca, pega todo el contenido de `libro-reclamaciones.gs` y guarda.
3. Elige la función `instalar` y pulsa **Ejecutar**. Google pide permiso para crear la hoja de cálculo y enviar correos.
   Avisa que no verificó la app porque es un script propio: entra a **Configuración avanzada** para continuar.
4. **Implementar > Nueva implementación > Aplicación web**. Ejecutar como: **Yo**. Quién tiene acceso: **Cualquier usuario**.
5. Copia la URL que termina en `/exec` y ponla en `config.js`, en `libroEndpoint`.
6. Envía una hoja de prueba y revisa que llegue la copia al correo y la fila a la hoja de cálculo.

## Cada vez que llegue un reclamo

- Responde por escrito antes de la fecha de la columna **Responder hasta** (15 días hábiles, sin prórroga).
- Anota la respuesta y su fecha en las dos columnas del proveedor.
- Conserva la hoja y la respuesta al menos 2 años. No borres filas.
