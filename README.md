# Tareas Familia

Lista de tareas para la familia que funciona en el celular, **sin servidor y sin cuentas**. Cada uno tiene su lista y se la envía a otro por WhatsApp; el que la recibe la importa y su lista se actualiza.

👉 **App:** https://nestorlesna.github.io/TareasFamilia/

## Cómo se usa

1. Cargá tus tareas con su prioridad (🔴 alta, 🟡 media, 🟢 baja). Tocá el cuadradito para marcarlas como hechas; tocá el título para editarlas.
2. En el menú ☰ poné **Mi nombre** (ej. "Papá"). Va en el encabezado del mensaje.
3. Tocá **📤 Enviar** y elegí WhatsApp. El mensaje se lee aunque el otro no tenga la app, y al final trae un link.
4. El que lo recibe tiene tres formas de importarlo:
   - **Tocar el link** del mensaje.
   - **Mantener apretado el mensaje → Compartir → Tareas Familia** (con la app instalada).
   - **📥 Recibir / Pegar**: pegar el mensaje completo o solo el link.
5. Antes de importar se ve una vista previa. Al terminar aparece un resumen: "Recibido de Papá: 2 nuevas, 3 actualizadas".

### Regla de sincronización

- Una tarea se identifica por su título, sin importar mayúsculas, tildes ni espacios de más.
- **Lo recibido manda:** si la tarea no existe se agrega; si existe se reemplazan título, prioridad y estado (también se puede desmarcar).
- La importación **nunca borra**: las tareas locales que no vienen en el mensaje quedan como están.
- No hay fechas ni resolución de conflictos, a propósito: las tareas se reenvían todos los días.

Otras opciones del menú: **Copiar texto**, **Desmarcar todas** y **Borrar hechas**.

## Instalarla en Android

1. Abrí la app en **Chrome**.
2. Menú ⋮ → **Instalar app** (o **Agregar a pantalla principal**).
3. Listo: se abre como una app, funciona sin conexión y aparece como destino en el menú **Compartir**.

## Desarrollo

Sin build ni framework: HTML, CSS y JavaScript con módulos ES. La única dependencia es [`lz-string`](https://github.com/pieroxy/lz-string), copiada en `vendor/` para que funcione offline. Los datos viven en `localStorage` (`tareas-familia:v1`) y las tareas viajan comprimidas en el hash del link (`#i=...`), que no llega a ningún servidor.

```
index.html, manifest.webmanifest, sw.js
css/styles.css
js/app.js      arranque, eventos, render
js/store.js    leer y guardar en localStorage
js/sync.js     normalizar, payload, merge (puro, con tests)
js/share.js    enviar (navigator.share / wa.me / copiar)
js/ui.js       helpers de DOM, diálogos y toasts
vendor/lz-string.min.js
icons/
tests/sync.test.mjs
```

### Correr en local

Hace falta servirla por HTTP (los módulos ES y el service worker no funcionan con `file://`):

```bash
python -m http.server 8000
# abrir http://localhost:8000/
```

### Tests

Requiere Node 20 o superior.

```bash
npm install   # solo instala lz-string para los tests de compresión
npm test
```

### Publicar

La app se publica tal cual con GitHub Pages desde la rama `main`, carpeta raíz (Settings → Pages → *Deploy from a branch*). Cada `git push` a `main` publica una versión nueva.

**Importante:** cada vez que cambies un archivo de la app, subí la versión de la caché en `sw.js` (`tareas-v1` → `tareas-v2`, …). Si no, los celulares que ya la tienen instalada siguen usando la versión vieja.
