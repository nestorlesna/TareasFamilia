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

Otras opciones del menú: **Copiar texto**, **Desmarcar todas**, **Borrar hechas** y **Sonido**.

## TareaCash 🪙

Cada tarea vale TareaCash (🪙). Las monedas se juntan haciendo tareas y se canjean por premios: horas de TV, de Play, un alfajor…

### Preparar el banco (una sola vez, en el celular de papá o mamá)

1. Menú ☰ → **🏦 Modo banco** → elegí un PIN de 4 números.
2. Opcional: menú ☰ → **⚙️ Valores de TareaCash** para cambiar los valores por defecto (alta 🪙30, media 🪙20, baja 🪙10) y el bonus por día completo (🪙10).
3. Menú ☰ → **🎁 Premios y TareaCash** para armar la tabla de premios con su precio.

**Solo el banco suma y resta monedas.** El celular del hijo muestra el saldo que le manda el banco.

### El día a día

1. El banco carga las tareas (cada una con su valor) y se las envía al hijo. El mensaje lleva su saldo y la tabla de premios.
2. El hijo las va marcando, y cada tarea hecha suelta monedas 🪙. Cuando termina, se las manda al banco.
3. El banco importa el mensaje y ve cuánto se acredita antes de aceptar. **Suma una tarea solo si en el banco estaba pendiente y llega hecha**, así:
   - importar dos veces el mismo mensaje no suma dos veces;
   - una tarea que agrega el hijo no suma (se agrega con el valor por defecto y el banco decide);
   - el valor que cuenta es el del banco, aunque el hijo lo cambie.
4. Si llegan **todas** hechas: ⭐ bonus del día. Con días seguidos se arma una 🔥 racha, y cada 7 días hay 🪙50 extra.
5. Al otro día el banco toca **Desmarcar todas** y vuelve a enviar.

### Canjes

- El hijo abre **🎁 Premios**, marca uno como ⭐ meta (ve la barra de progreso en su tarjeta) y, cuando le alcanza, toca **Pedir**. Eso arma un mensaje para el banco.
- El banco lo importa y lo **aprueba o rechaza**. Si lo aprueba se descuenta y puede avisarle con el saldo actualizado.
- El banco también puede canjear directamente, o hacer un **± Ajuste** (premio extra o descuento) con un motivo. Todo queda en **📜 Movimientos**.

> **¿Olvidaste el PIN?** No se puede recuperar. La única forma es borrar los datos de la app (Ajustes de Chrome → Configuración de sitios → borrar datos de este sitio), y se pierden las tareas y los saldos.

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
js/wallet.js   TareaCash: cuentas, acreditaciones, bonus, rachas, canjes (puro, con tests)
js/fx.js       monedas que vuelan, confeti y sonido
vendor/lz-string.min.js
icons/
tests/sync.test.mjs, tests/wallet.test.mjs
```

Los mensajes nuevos agregan campos opcionales al payload (`s`: saldo, `p`: premios, `c`: pedido de canje, y el valor como 4.º elemento de cada tarea) sin cambiar la versión `v: 1`. Un celular con la app vieja sigue pudiendo importar las tareas.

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

**Importante:** cada vez que cambies un archivo de la app, subí la versión de la caché en `sw.js` (`tareas-v7` → `tareas-v8`, …). Si no, los celulares que ya la tienen instalada siguen usando la versión vieja. Con la versión nueva, la app instalada muestra el aviso **"Hay una versión nueva — Actualizar"**.
