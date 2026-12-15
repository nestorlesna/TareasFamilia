// Enviar el mensaje: navigator.share → wa.me → copiar.
import { encodePayload } from './sync.js';

/** URL base de la app, sin hash ni parámetros (sirve en GitHub Pages, local o cualquier dominio). */
export function baseUrl() {
  return location.origin + location.pathname;
}

/** Link de importación con el payload comprimido en el hash. `extra`: campos opcionales (saldo, premios, canje). */
export function importLink(name, tasks, extra = {}) {
  return `${baseUrl()}#i=${encodePayload(name, tasks, LZString.compressToEncodedURIComponent, extra)}`;
}

/**
 * Comparte el texto. Devuelve 'shared', 'cancelled' o 'whatsapp'.
 * Si el usuario cierra el menú de compartir (AbortError) no es un error.
 */
export async function shareText(text) {
  if (navigator.share) {
    try {
      await navigator.share({ text });
      return 'shared';
    } catch (err) {
      if (err && err.name === 'AbortError') return 'cancelled';
      // Cualquier otro error: probamos con wa.me.
    }
  }
  const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
  const win = window.open(url, '_blank');
  if (win) win.opener = null;
  else location.href = url;
  return 'whatsapp';
}

/** Copia al portapapeles. Devuelve true si pudo. */
export async function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Sigue con la alternativa.
    }
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.append(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}
