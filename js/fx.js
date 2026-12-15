// Efectos: monedas que vuelan, confeti y sonido.
// Usan la Web Animations API; si el usuario pidió menos movimiento, no se anima nada.

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function layer() {
  let l = document.getElementById('fx-layer');
  if (!l) {
    l = document.createElement('div');
    l.id = 'fx-layer';
    l.setAttribute('aria-hidden', 'true');
    document.body.append(l);
  }
  return l;
}

const center = (rect) => ({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });

/**
 * Monedas que salen de `fromRect` y vuelan hacia `toEl` (o hacia arriba si no hay destino).
 * `label` es el texto que sube (ej.: "+🪙20").
 */
export function flyCoins(fromRect, toEl, label) {
  if (reducedMotion() || !fromRect || !Element.prototype.animate) return;
  const from = center(fromRect);
  const target = toEl && !toEl.hidden ? center(toEl.getBoundingClientRect()) : { x: from.x, y: from.y - 160 };
  const coins = 5;
  for (let i = 0; i < coins; i++) {
    const c = document.createElement('span');
    c.className = 'fx-coin';
    c.textContent = '🪙';
    c.style.left = `${from.x}px`;
    c.style.top = `${from.y}px`;
    layer().append(c);
    const dx = target.x - from.x;
    const dy = target.y - from.y;
    const spread = (i - (coins - 1) / 2) * 18;
    c.animate(
      [
        { transform: 'translate(-50%, -50%) scale(0.6)', opacity: 0 },
        { transform: `translate(calc(-50% + ${spread}px), calc(-50% - 40px)) scale(1.1)`, opacity: 1, offset: 0.3 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.5)`, opacity: 0.2 },
      ],
      { duration: 750, delay: i * 60, easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'forwards' }
    ).onfinish = () => c.remove();
  }
  if (label) {
    const t = document.createElement('span');
    t.className = 'fx-label';
    t.textContent = label;
    t.style.left = `${from.x}px`;
    t.style.top = `${from.y}px`;
    layer().append(t);
    t.animate(
      [
        { transform: 'translate(-50%, -50%)', opacity: 1 },
        { transform: 'translate(-50%, calc(-50% - 70px))', opacity: 0 },
      ],
      { duration: 1000, easing: 'ease-out', fill: 'forwards' }
    ).onfinish = () => t.remove();
  }
}

const CONFETTI = ['🎉', '⭐', '🪙', '✨', '🎊'];
const COLORS = ['#e03131', '#f08c00', '#ffd43b', '#2f9e44', '#3b5bdb', '#ae3ec9'];

/** Lluvia de confeti. `emoji` agrega uno especial a la mezcla (ej.: 🎁). */
export function confetti(emoji) {
  if (reducedMotion() || !Element.prototype.animate) return;
  const w = window.innerWidth;
  const h = window.innerHeight;
  const pieces = 70;
  for (let i = 0; i < pieces; i++) {
    const p = document.createElement('span');
    p.className = 'fx-confetti';
    if (i % 3 === 0) {
      p.textContent = emoji && i % 2 === 0 ? emoji : CONFETTI[i % CONFETTI.length];
    } else {
      p.classList.add('fx-paper');
      p.style.background = COLORS[i % COLORS.length];
    }
    const x = Math.random() * w;
    p.style.left = `${x}px`;
    p.style.top = '-30px';
    layer().append(p);
    const drift = (Math.random() - 0.5) * 200;
    const spin = (Math.random() - 0.5) * 900;
    p.animate(
      [
        { transform: 'translate(0, 0) rotate(0deg)', opacity: 1 },
        { transform: `translate(${drift}px, ${h + 60}px) rotate(${spin}deg)`, opacity: 0.9 },
      ],
      { duration: 1800 + Math.random() * 1400, delay: Math.random() * 400, easing: 'cubic-bezier(.2,.6,.4,1)', fill: 'forwards' }
    ).onfinish = () => p.remove();
  }
}

let audio;
/** Sonido corto. kind: 'coin' (al marcar) o 'win' (festejo). */
export function ding(kind = 'coin') {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audio = audio || new Ctx();
    if (audio.state === 'suspended') audio.resume();
    const notes = kind === 'win' ? [523, 659, 784, 1047] : [988, 1319];
    const now = audio.currentTime;
    notes.forEach((freq, i) => {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const t = now + i * (kind === 'win' ? 0.12 : 0.08);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.25, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      osc.connect(gain).connect(audio.destination);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  } catch {
    // Sin audio: no pasa nada.
  }
}
