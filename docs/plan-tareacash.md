# Plan: TareaCash 🪙

> Ampliación de Tareas Familia. Mantiene las mismas reglas de base: sin servidor, sin cuentas, todo viaja por WhatsApp y se guarda en el celular.

## Decisiones (confirmadas)

- El celular del padre es el banco, con PIN.
- Un solo hijo por ahora (el diseño igual soporta varias cuentas).
- Valores por defecto: alta 🪙30, media 🪙20, baja 🪙10.
- El hijo pide los canjes desde su app y el padre los aprueba.
- Se incluye la fase de animaciones, bonus y rachas.

## 1. La idea

- Cada tarea vale una cantidad de **TareaCash** (🪙).
- Cuando el hijo termina tareas y se las envía al padre, el padre las importa y las monedas se **acreditan** en la cuenta del hijo.
- Hay una **tabla de premios** (1 h de TV, 1 h de Play, un alfajor…), cada uno con su precio en 🪙.
- Cuando el hijo canjea un premio, se **descuenta** del saldo.
- El hijo ve en su app su saldo, los premios y cuánto le falta para el que quiere.

## 2. El problema a resolver: ¿quién lleva la cuenta?

Sin servidor, cada celular tiene su copia. Si cada uno sumara monedas por su lado, el hijo podría marcar tareas, borrar y volver a marcar, y sumarse monedas infinitas.

**Propuesta: el celular del padre es el "banco".**

- En el menú hay una opción **Modo banco**, protegida con un PIN de 4 dígitos para que el hijo no la active.
- **Solo el celular en modo banco suma y resta monedas.** Su saldo es el que vale.
- El celular del hijo solo **muestra** el saldo que le manda el banco. Aunque lo toque, en el próximo mensaje del padre se pisa (es la misma regla de siempre: "lo recibido manda").

No es un sistema de roles completo: cualquier celular puede ser banco. Es una opción que se activa en un solo celular.

## 3. Cómo se acreditan las monedas (sin duplicar)

Se aprovecha la sincronización que ya existe. Al importar en el celular banco:

> Una tarea suma sus 🪙 cuando en el banco estaba **pendiente** y llega **hecha**.

Eso ya resuelve los casos difíciles sin agregar fechas:

| Situación | Resultado |
|---|---|
| El hijo hace "Tender la cama" (🪙20) y la envía | En el banco pasa de pendiente a hecha: **+20** |
| El padre importa el mismo mensaje dos veces | La segunda vez ya estaba hecha: **+0** |
| Al otro día el padre desmarca todo y lo reenvía | Vuelve a estar pendiente, y puede sumar otra vez cuando la haga |
| El hijo inventa una tarea "Respirar 🪙1000" y la marca | No existía en el banco: se agrega pero **no suma** |
| El hijo cambia el valor de una tarea en su celular | El banco usa **su** valor, no el que llega |
| El hijo desmarca una tarea que ya cobró | No se descuenta nada (las monedas ya ganadas no se pierden) |

- Antes de importar, la vista previa muestra cuánto se va a acreditar: *"Juan te envió 5 tareas (3 hechas). Se acreditan 🪙60. ¿Importar?"*. El padre puede rechazarlo.
- La cuenta se identifica por el **nombre** que viene en el mensaje ("Juan"). Si el mensaje no trae nombre, la app pregunta a quién acreditar.
- Se puede tener **más de un hijo**: el banco guarda una cuenta por nombre.

## 4. Valor de cada tarea

- Campo nuevo **valor** (🪙), editable al crear y al editar la tarea.
- Si no se cambia, se usa un valor por defecto según la prioridad: **alta 30, media 20, baja 10**. Los tres valores se pueden configurar en el banco.
- En la lista se ve como una etiqueta `🪙20` al lado de la prioridad.
- En el mensaje de WhatsApp: `⬜ 🔴 Ordenar el cuarto (🪙30)`.

## 5. Premios y canjes

**Tabla de premios** (se edita en el banco, en el menú "Premios"):

| Premio | Precio |
|---|---|
| 📺 1 hora de TV | 🪙50 |
| 🎮 1 hora de Play | 🪙80 |
| 🍫 Un alfajor | 🪙30 |
| 🍕 Elegir la cena del sábado | 🪙150 |

Cada premio tiene emoji, nombre y precio. La app trae estos ejemplos para arrancar, y se pueden agregar, editar y borrar.

**Canjear:**
1. El hijo, desde su app, toca un premio y elige **"Pedir"**. Se le arma un mensaje para mandarle al padre: *"🎁 Juan quiere canjear: 🎮 1 hora de Play (🪙80)"* con el link.
2. El padre lo importa: *"Juan quiere canjear 1 hora de Play por 🪙80. Saldo: 🪙120 → 🪙40. ¿Aprobar?"*.
3. Si aprueba, se descuenta. El padre también puede registrar un canje directamente en su app, sin que el hijo lo pida (por ejemplo, si se lo pidió en persona).
4. No se puede canjear con saldo insuficiente.

**Movimientos:** el banco guarda un historial por cuenta (+20 Tender la cama, −80 Play, +10 bonus…) para ver de dónde salió cada moneda. También permite un **ajuste manual** (premio extra o descuento) con un motivo.

## 6. Qué ve el hijo

Cuando el padre le envía las tareas, el mensaje incluye también:
- su **saldo** actual,
- la **tabla de premios**,
- los últimos movimientos (los 5 más recientes).

En su app aparece arriba una tarjeta:

```
🪙 120 TareaCash
Meta: 🎮 1 hora de Play  ████████░░  te faltan 🪙20
```

- El hijo elige su **meta** (un premio) y ve la barra de progreso.
- Tocando la tarjeta ve la tabla de premios y los movimientos.

Y en el texto de WhatsApp, para que se lea aunque no abra la app:
```
💰 Saldo de Juan: 🪙120
```

## 7. Hacerlo más divertido (opcional, fase aparte)

- **Monedas que vuelan:** al marcar una tarea, una animación corta de 🪙 sube hacia el saldo (en el celular del hijo es solo visual, porque el saldo real lo da el banco).
- **Día completo:** si llegan todas las tareas hechas, bonus de 🪙10 (configurable) y confeti al importar.
- **Racha:** días seguidos con todo hecho (🔥 3 días). Puede dar un bonus a los 7 días.
- **Sonido** corto al completar (con opción para apagarlo).

## 8. Cambios técnicos

### Datos (`localStorage`, misma clave `tareas-familia:v1`)
Los campos nuevos son opcionales, así que los datos actuales siguen sirviendo:

```js
{
  name: "Papá",
  tasks: [{ title, priority, done, value }],          // value nuevo
  bank: { enabled: true, pinHash: "...", defaults: [30, 20, 10] },
  accounts: { "juan": { name: "Juan", balance: 120,
              history: [{ at, delta, reason }] } },    // solo en el banco
  rewards: [{ emoji: "🎮", name: "1 hora de Play", cost: 80 }],
  myBalance: { amount: 120, at, history: [...] },      // lo que recibió el hijo
  goal: "1 hora de Play"
}
```

### Payload (sigue siendo `v: 1`, con campos opcionales)
Los campos nuevos se **agregan** y el parser actual los ignora. Así un celular que todavía no se actualizó puede seguir importando las tareas sin errores.

```json
{"v":1,"de":"Papá",
 "t":[["Tender la cama",0,1,30]],          // 4.º elemento: valor
 "s":{"para":"Juan","saldo":120,"mov":[["Tender la cama",30]]},
 "p":[["🎮","1 hora de Play",80]],
 "c":["1 hora de Play",80]}                // pedido de canje (del hijo)
```

- Si el celular que envía es banco y tiene más de una cuenta, al tocar Enviar pregunta **"¿Para quién?"** e incluye el saldo de esa persona.

### Módulos
- `js/sync.js` (puro, con tests): `computeCredits(local, incoming)`, `applyRedeem(account, reward)`, merge con valor (si el que importa es banco, el valor local manda).
- `js/wallet.js` (nuevo, puro): cuentas, movimientos, canjes, bonus. Con tests.
- `js/app.js` / `ui.js`: tarjeta de saldo, pantalla de premios, modo banco con PIN, vista previa con monedas.
- `sw.js`: subir la caché a `tareas-v2` y agregar `wallet.js`.
- Aviso **"Hay una versión nueva — Actualizar"** cuando el service worker se renueva, para que los celulares instalados tomen los cambios sin tener que cerrar la app.

### Seguridad y validación
- Nombres de premios y motivos se muestran con `textContent`, igual que los títulos.
- Valores y precios: enteros entre 0 y 9999. Si llega cualquier otra cosa, se ignora.
- El PIN se guarda como hash, no en texto plano. No es seguridad fuerte, alcanza para que un chico no lo active por accidente.

## 9. Fases (un commit por fase)

| Fase | Qué incluye | Commit |
|---|---|---|
| 1 | Valor por tarea: modelo, edición, etiqueta 🪙, valores por defecto, payload y mensaje | `feat: valor en TareaCash por tarea` |
| 2 | Modo banco con PIN, cuentas por nombre, acreditación al importar, vista previa con monedas, tests | `feat: modo banco y acreditacion de TareaCash` |
| 3 | Tabla de premios, canje desde el banco, pedido de canje desde el hijo, movimientos y ajuste manual, tests | `feat: premios y canjes` |
| 4 | Saldo, premios y movimientos en el mensaje; tarjeta de saldo y meta en el celular del hijo | `feat: saldo y metas en el celular del hijo` |
| 5 | Lo divertido: animación de monedas, bonus de día completo, racha, confeti | `feat: animaciones, bonus y rachas` |
| 6 | Aviso de versión nueva, caché `tareas-v2`, README, publicación y prueba en dos celulares | `docs: TareaCash en README y publicacion` |

## 10. Prueba manual (resumen)

- [ ] Activar modo banco en el celular del padre con PIN; el hijo no lo puede activar sin el PIN.
- [ ] El padre envía tareas con valores; el hijo ve los 🪙 y su saldo.
- [ ] El hijo marca 3 tareas y envía; el padre ve "Se acreditan 🪙X" e importa; el saldo sube.
- [ ] Importar el mismo mensaje otra vez: no suma de nuevo.
- [ ] El hijo agrega una tarea propia hecha: se importa pero no suma.
- [ ] El hijo pide un canje; el padre lo aprueba; el saldo baja; con saldo insuficiente no deja.
- [ ] El padre reenvía las tareas desmarcadas: al hijo le llega el saldo nuevo y las tareas pendientes.
- [ ] Un celular sin actualizar recibe un mensaje nuevo y lo importa sin errores (ignora las monedas).
