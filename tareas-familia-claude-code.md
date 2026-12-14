# Proyecto: Tareas Familia (PWA + WhatsApp)

> **Instrucciones para Claude Code:** este documento es la especificación completa del proyecto. Construilo de cero hasta dejarlo publicado en GitHub Pages, siguiendo las fases del final **en orden**. Hacé un commit al terminar cada fase con el mensaje indicado. Antes de crear el repositorio remoto en GitHub, confirmá conmigo el nombre del repo y la cuenta. Si algo de esta especificación no se puede hacer como está escrito, avisame y proponé la alternativa más simple. No agregues funcionalidades que no estén acá.

---

## 1. Qué es

Una lista de tareas para la familia que funciona en el celular, sin servidor y sin cuentas de usuario.

- Cada persona (padre, madre, hijo) tiene la app instalada en su celular y su propia lista.
- Cualquiera puede **enviar** su lista a otro por WhatsApp.
- El que la recibe la **importa**, y su lista se actualiza.
- No hay roles: la app no sabe quién es padre ni quién es hijo. Simplemente envía y recibe.

**Ejemplo de uso:**
1. A la mañana el padre carga "Tender la cama (alta)" y "Ordenar el cuarto (media)", y se lo envía al hijo por WhatsApp.
2. El hijo abre el link, las tareas aparecen en su app y las va marcando a medida que las hace.
3. A la noche el hijo envía su lista al padre. El padre la importa y ve qué tareas están hechas.
4. Al otro día el padre vuelve a enviar las tareas sin marcar, y al hijo le quedan pendientes otra vez.

## 2. Requisitos funcionales

### Lista
- Cada tarea tiene **título** (texto, máximo 100 caracteres), **prioridad** (alta, media o baja) y **hecha** (sí/no).
- Orden de la lista:
  1. Primero las pendientes, después las hechas.
  2. Dentro de cada grupo, por prioridad: alta, media, baja.
  3. A igual prioridad, alfabético por título.
- Las tareas hechas se ven tachadas y con un color más apagado.
- La prioridad se muestra con un color o etiqueta: alta en rojo, media en amarillo/naranja, baja en verde o gris.
- Tocar el check marca o desmarca la tarea, y la lista se reordena sola.

### Edición
- **Agregar tarea:** un campo de texto, un selector de prioridad (por defecto media) y un botón "Agregar". También se agrega con Enter.
- **Editar tarea:** tocando el título se puede cambiar el título y la prioridad.
- **Borrar tarea:** con un botón o ícono de papelera y una confirmación simple. Usá un diálogo propio, no `confirm()`.
- **Título repetido:** no se permiten dos tareas con el mismo título normalizado (ver sección 3). Si se intenta agregar una repetida, se avisa y se ofrece actualizar la que ya existe.

### Acciones generales
Van en un menú o barra:
- **Enviar por WhatsApp** (sección 4).
- **Recibir / Pegar tareas** (sección 5).
- **Desmarcar todas:** todas las tareas vuelven a pendiente.
- **Borrar hechas:** elimina las tareas marcadas como hechas.
- **Mi nombre:** un campo opcional (ej. "Papá", "Mamá", "Juan") que se incluye en el mensaje enviado. Se guarda en el celular.

### Datos
- Se guardan en `localStorage` con la clave `tareas-familia:v1`.
- Si el contenido guardado está corrupto, la app arranca con la lista vacía y no se rompe.

## 3. Regla de sincronización (simple, a propósito)

- **La clave de una tarea es su título normalizado:** sin espacios al inicio ni al final, espacios repetidos convertidos en uno, en minúsculas y sin tildes (`normalize('NFD')` y quitar los diacríticos).
- **Al importar, lo recibido manda:**
  - Si la tarea **no existe** en el celular, se agrega tal como viene.
  - Si la tarea **existe**, se reemplazan la prioridad, el estado hecha/pendiente y el título (con las mayúsculas tal como vienen).
  - Las tareas locales que **no vienen** en el mensaje quedan como están. La importación nunca borra.
- **No hay fechas ni resolución de conflictos.** Esto es intencional: las tareas son diarias y se reenvían todos los días.
- Al terminar de importar se muestra un resumen, por ejemplo: "Recibido de Papá: 2 nuevas, 3 actualizadas".

Toda esta lógica va en un módulo puro, `js/sync.js`, sin acceso al DOM ni a `localStorage`, para poder probarlo con tests (sección 8).

## 4. Enviar por WhatsApp

### El mensaje
El botón **Enviar** arma un texto que se entiende aunque el que lo recibe no tenga la app, y al final agrega el link de importación:

```
📋 Tareas de Papá (2/5 hechas)
✅ Tender la cama
✅ Lavarse los dientes
⬜ 🔴 Ordenar el cuarto
⬜ 🟡 Hacer los deberes
⬜ 🟢 Regar las plantas

Abrir en la app 👇
https://<usuario>.github.io/tareas-familia/#i=<payload>
```

Si no hay nombre configurado, el encabezado dice "📋 Tareas (2/5 hechas)".

### El payload
- JSON compacto: `{"v":1,"de":"Papá","t":[["Tender la cama",0,1],["Ordenar el cuarto",1,0]]}`
  - Cada tarea es `[titulo, prioridad, hecha]`, con prioridad `0` = alta, `1` = media, `2` = baja, y hecha `1`/`0`.
  - La `v` es la versión del formato, para poder cambiarlo en el futuro.
- Se comprime con `LZString.compressToEncodedURIComponent` y se pone en el **hash** de la URL (`#i=...`). Así no viaja a ningún servidor.
- La URL base se calcula sola a partir de `location.origin + location.pathname`, para que funcione en GitHub Pages, en local o en cualquier dominio.

### El envío
1. Si existe `navigator.share`, se usa `navigator.share({ text })`. Android abre el menú de compartir y el usuario elige WhatsApp o lo que quiera.
2. Si no existe, se abre `https://wa.me/?text=<texto codificado>`.
3. Como tercera alternativa, un botón "Copiar texto" que usa `navigator.clipboard.writeText`, o un textarea seleccionado si eso falla.
4. Si el usuario cancela el menú de compartir (error `AbortError`), no se muestra ningún error.

## 5. Recibir tareas

Hay tres formas de recibir, y las tres terminan en la misma función de importación.

1. **Tocar el link en WhatsApp.** Se abre la app (o el navegador) con `#i=...`. Al cargar:
   - Se detecta el hash.
   - Se muestra una vista previa: "Papá te envió 5 tareas. ¿Importar?", con los botones Importar y Cancelar.
   - Si se importa, se aplica la regla de la sección 3.
   - Después se limpia el hash con `history.replaceState` para que recargar la página no vuelva a importar.
2. **Compartir a la app (Web Share Target).** El manifest declara `share_target`. Así, desde WhatsApp, al mantener apretado un mensaje y elegir "Compartir", aparece "Tareas Familia". La app recibe el texto por parámetros GET (`?text=...&url=...`), busca adentro un link con `#i=` y sigue el mismo flujo de vista previa. Esto solo funciona con la app instalada.
3. **Pegar.** El botón "Recibir / Pegar" abre un textarea donde se pega el mensaje completo (o solo el link). La app busca el `#i=` y sigue el mismo flujo. Usá un textarea normal, no `navigator.clipboard.readText`, porque pide permisos y falla en algunos celulares.

**Validación:** si el payload no se puede descomprimir o parsear, o la versión no es `1`, se muestra "El mensaje no es válido o está incompleto" y no se toca la lista. Al importar, los títulos vacíos se descartan y los de más de 100 caracteres se recortan.

## 6. Stack y restricciones técnicas

- **Sin build ni framework:** HTML, CSS y JavaScript con módulos ES (`<script type="module">`). Se publica tal cual en GitHub Pages.
- **Única dependencia:** `lz-string`, copiada en `vendor/lz-string.min.js` (no desde un CDN, para que funcione offline). Se carga con un `<script>` clásico antes de los módulos y se usa la global `LZString`.
- **Compatibilidad:** Chrome en Android 9 en adelante (el celular más viejo es un Redmi Note 7). No uses APIs experimentales salvo las de la sección 4 y 5, siempre con su alternativa.
- **Seguridad:** todo texto que venga de una tarea o de un mensaje importado se muestra con `textContent`, **nunca** con `innerHTML`. Un título puede traer cualquier cosa.
- **Rutas relativas en todo** (`./`), porque la app va a vivir en `/tareas-familia/` y no en la raíz del dominio.
- **PWA instalable:**
  - `manifest.webmanifest` con `name`, `short_name`, `start_url: "./"`, `scope: "./"`, `display: "standalone"`, `theme_color`, `background_color`, íconos y `share_target`.
  - Íconos PNG de 192 y 512, más uno maskable de 512.
  - Service worker (`sw.js`) que guarda en caché el "app shell" (cache-first) con un nombre de caché versionado (`tareas-v1`). Al activarse borra las cachés viejas. Cada vez que se cambie un archivo hay que subir la versión.
- **Diseño:** mobile-first, con botones grandes y fáciles de tocar (mínimo 44 px), y legible para un chico. Modo oscuro con `prefers-color-scheme`. Sin librerías de CSS.
- **Idioma de la interfaz:** español rioplatense.

### Ejemplo de `share_target` en el manifest
```json
"share_target": {
  "action": "./",
  "method": "GET",
  "params": { "title": "title", "text": "text", "url": "url" }
}
```

## 7. Estructura de archivos

```
tareas-familia/
├── index.html
├── manifest.webmanifest
├── sw.js
├── css/
│   └── styles.css
├── js/
│   ├── app.js        # arranque, eventos, render
│   ├── store.js      # leer y guardar en localStorage
│   ├── sync.js       # normalizar, armar payload, parsear, merge (puro, testeable)
│   ├── share.js      # enviar (navigator.share / wa.me / copiar)
│   └── ui.js         # helpers de DOM, diálogos y toasts
├── vendor/
│   └── lz-string.min.js
├── icons/
│   ├── icon.svg
│   ├── icon-192.png
│   ├── icon-512.png
│   └── icon-maskable-512.png
├── tests/
│   └── sync.test.mjs
├── .gitignore
├── package.json      # solo para correr tests con node --test, sin dependencias de runtime
└── README.md
```

## 8. Tests

- Se escriben con `node:test` y `node:assert`, sin librerías de testing.
- `sync.js` no debe depender de la global `LZString`: la función de compresión se le pasa como parámetro, o se exponen por separado `buildPayloadObject` y `mergeTasks`, para poder testearlos en Node. Los tests de compresión pueden importar `lz-string` desde npm como `devDependency`.
- Casos mínimos:
  - La normalización trata como iguales "Tender la cama", "  tender  la CAMA " y "Tendér la cama".
  - El merge agrega las tareas nuevas.
  - El merge actualiza prioridad y estado de las existentes, incluido desmarcar una tarea hecha.
  - El merge no borra las tareas locales que no vienen en el mensaje.
  - El conteo de nuevas y actualizadas es correcto.
  - Un payload inválido devuelve un error y no lanza una excepción sin manejar.
  - Ida y vuelta: armar payload → comprimir → descomprimir → parsear da las mismas tareas.
  - El orden de la lista es pendientes primero, después por prioridad, después alfabético.
- Script en `package.json`: `"test": "node --test tests/"`.

## 9. Fases (un commit por fase)

### Fase 0: preparar el proyecto
- Crear la carpeta `tareas-familia`, `git init` con rama `main`, `.gitignore` (`node_modules/`, `.DS_Store`) y un README inicial.
- Commit: `chore: estructura inicial del proyecto`

### Fase 1: lista local
- `index.html`, `styles.css`, `store.js`, `ui.js` y `app.js`.
- Agregar, editar, borrar, marcar, ordenar, guardar en localStorage, "Desmarcar todas", "Borrar hechas" y "Mi nombre".
- Commit: `feat: lista de tareas con prioridad y guardado local`

### Fase 2: lógica de sincronización y tests
- `sync.js` completo y `tests/sync.test.mjs`. Todos los tests en verde.
- Commit: `feat: modulo de sincronizacion con tests`

### Fase 3: enviar por WhatsApp
- `share.js` y `vendor/lz-string.min.js`. Armado del mensaje legible más el link, con las alternativas de la sección 4.
- Commit: `feat: enviar tareas por WhatsApp`

### Fase 4: recibir tareas
- Importar desde el hash, desde los parámetros de share target y desde texto pegado, con vista previa, resumen y limpieza del hash.
- Commit: `feat: recibir e importar tareas`

### Fase 5: PWA
- Manifest con `share_target`, íconos, service worker y registro del service worker en `app.js`.
- Para generar los PNG desde el SVG, usá la herramienta que tengas a mano (Python con Pillow/cairosvg, o `npx sharp-cli`). Los PNG se commitean y no queda ninguna dependencia en el proyecto.
- Verificar que Chrome la reconozca como instalable (Lighthouse o DevTools > Application).
- Commit: `feat: PWA instalable, offline y share target`

### Fase 6: publicar en GitHub Pages
- **Confirmar conmigo** el nombre del repo (propuesta: `tareas-familia`) y la cuenta de GitHub.
- `gh repo create <cuenta>/tareas-familia --public --source=. --remote=origin --push`
- Activar Pages desde `main` en la raíz: `gh api -X POST repos/<cuenta>/tareas-familia/pages -f "source[branch]=main" -f "source[path]=/"`. Si ya existe, usar `PUT`.
- Esperar a que publique y verificar que `https://<cuenta>.github.io/tareas-familia/` cargue.
- Completar el README con qué es, cómo se usa, cómo instalarla en Android, cómo correr los tests y cómo publicar.
- Commit: `docs: README y publicacion en GitHub Pages`

## 10. Prueba manual final (checklist)

Hacela con dos celulares Android reales, o con un celular y Chrome de escritorio en modo responsive:

- [ ] Abrir la URL en Chrome Android y elegir "Instalar app" / "Agregar a pantalla principal".
- [ ] Cargar 5 tareas con distintas prioridades y verificar el orden.
- [ ] Marcar 2 tareas: bajan al final y quedan tachadas.
- [ ] Cerrar y volver a abrir la app: los datos siguen ahí.
- [ ] Modo avión: la app abre y funciona igual.
- [ ] Enviar por WhatsApp a otro celular: el mensaje se lee bien.
- [ ] En el otro celular, tocar el link: aparece la vista previa, se importa y se muestra el resumen.
- [ ] Recargar la página después de importar: no vuelve a pedir importar.
- [ ] En el otro celular, mantener apretado el mensaje, elegir Compartir y luego "Tareas Familia": importa.
- [ ] Pegar el mensaje en "Recibir / Pegar": importa.
- [ ] Marcar tareas en el segundo celular, enviarlas de vuelta e importarlas en el primero: quedan marcadas.
- [ ] Reenviar las tareas desmarcadas: en el segundo celular vuelven a pendiente.
- [ ] Una tarea con título `<img src=x onerror=alert(1)>` se muestra como texto y no ejecuta nada.
- [ ] Pegar un texto cualquiera sin link: muestra "mensaje no válido" y no cambia la lista.

## 11. Criterios de aceptación

- Funciona en Chrome Android 9 o superior, instalada como app y offline.
- Enviar y recibir funciona por WhatsApp con las tres formas de recibir.
- La regla de sincronización es exactamente la de la sección 3.
- `npm test` pasa.
- Está publicada en GitHub Pages y el README explica cómo usarla.
- No hay servidor, cuentas, analytics ni dependencias externas en tiempo de ejecución salvo `lz-string` local.
