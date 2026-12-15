// Helpers de DOM, diálogos y toasts.
// Todo texto se asigna con textContent: nunca innerHTML.

export const $ = (sel) => document.querySelector(sel);

/**
 * Crea un elemento. `props` admite class, text, dataset, attrs y on<Evento>.
 */
export function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else if (k === 'attrs') for (const [a, av] of Object.entries(v)) node.setAttribute(a, av);
    else if (k.startsWith('on')) node.addEventListener(k.slice(2).toLowerCase(), v);
    else node[k] = v;
  }
  for (const c of [].concat(children)) {
    if (c == null) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return node;
}

let dialogQueue = Promise.resolve();

/**
 * Muestra un diálogo propio. Devuelve una promesa con el `value` del botón
 * elegido, o null si se cancela (Escape / botón atrás).
 * Enter dentro de un campo elige el botón marcado como `primary`.
 */
export function showDialog({ title, message, body, buttons }) {
  const run = () =>
    new Promise((resolve) => {
      const dlg = $('#dlg');
      const form = el('form', { class: 'dlg-form', attrs: { method: 'dialog' } });
      if (title) form.append(el('h2', { text: title }));
      if (message) form.append(el('p', { class: 'dlg-msg', text: message }));
      if (body) form.append(body);

      let done = false;
      const finish = (value) => {
        if (done) return;
        done = true;
        if (dlg.open) dlg.close();
        dlg.textContent = '';
        resolve(value);
      };

      const row = el('div', { class: 'dlg-buttons' });
      for (const b of buttons) {
        row.append(
          el('button', {
            type: 'button',
            class: 'btn ' + (b.variant || ''),
            text: b.label,
            onClick: () => finish(b.value),
          })
        );
      }
      form.append(row);

      // Botones dentro del cuerpo con data-value cierran el diálogo con ese valor.
      form.addEventListener('click', (e) => {
        const b = e.target.closest('[data-value]');
        if (b && form.contains(b)) finish(b.dataset.value);
      });

      const primary = buttons.find((b) => b.primary) || buttons[0];
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        finish(primary.value);
      });
      dlg.oncancel = () => finish(null);
      // El evento "close" llega asíncrono: si ya se abrió otro diálogo, es del anterior.
      dlg.onclose = () => {
        if (!dlg.open) finish(null);
      };

      dlg.textContent = '';
      dlg.append(form);
      dlg.showModal();
      const focusable = form.querySelector('input, textarea, select');
      if (focusable) focusable.focus();
    });
  const p = dialogQueue.then(run);
  dialogQueue = p.catch(() => {});
  return p;
}

/** Confirmación simple: resuelve true o false. */
export async function confirmDialog(message, okLabel = 'Aceptar', variant = 'primary') {
  const value = await showDialog({
    message,
    buttons: [
      { label: 'Cancelar', value: false },
      { label: okLabel, value: true, variant, primary: true },
    ],
  });
  return value === true;
}

/** Mensaje informativo con un solo botón. */
export function alertDialog(message, title) {
  return showDialog({ title, message, buttons: [{ label: 'Entendido', value: true, variant: 'primary', primary: true }] });
}

let toastTimer;
export function toast(message) {
  const t = $('#toast');
  t.textContent = message;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 3500);
}
