'use strict';

// ── Canvas setup ─────────────────────────────────────────────────────────────
const canvas = document.getElementById('canvas');
const ctx    = canvas.getContext('2d');

let W, H, cx;
function resize() {
  W = canvas.width  = window.innerWidth;
  H = canvas.height = window.innerHeight;
  cx = W / 2;
}
resize();
window.addEventListener('resize', resize);

// ── Constants ─────────────────────────────────────────────────────────────────
const MAX_PARTICLES = 150;
const SENSORY_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789?!@#%&*+-=÷×↑↓→←αβγδΔΩΨπ∞≠∑√';
const PERCEPT_WORDS = [
  'FACE','TREE','BLUE','WARM','SHARP','DOOR','HAND','LIGHT',
  'SOUND','DEEP','SOFT','RED','COLD','FAST','NEAR','HOME',
  'BIRD','FIRE','RAIN','WIND','DARK','LOUD','SWEET','HARD',
];

// ── State ─────────────────────────────────────────────────────────────────────
let attentionLevel = 0.5;   // 0–1
let particles = [];
let frameCount = 0;

// ── Dynamic geometry helpers ──────────────────────────────────────────────────
// Boundaries between the three cognitive zones
const sensY  = () => H * 0.33;   // sensation → funnel top
const neckY  = () => H * 0.60;   // narrow neck / attention bottleneck
const percY  = () => H * 0.64;   // perception zone starts

// Low attention is a loose gate; high attention is a narrow bottleneck.
const funnelTopHW = () => W * (0.44 - attentionLevel * 0.1);
const funnelNeckHW = () => W * (0.28 - attentionLevel * 0.24);

// Linear-smoothstep interpolation inside funnel at a given y
function funnelBoundsAtY(y) {
  const t  = Math.max(0, Math.min(1, (y - sensY()) / (neckY() - sensY())));
  const ts = t * t * (3 - 2 * t);   // smoothstep
  const hw = funnelTopHW() + (funnelNeckHW() - funnelTopHW()) * ts;
  return { left: cx - hw, right: cx + hw };
}

// ── UI wiring ─────────────────────────────────────────────────────────────────
const slider  = document.getElementById('attention-slider');
const attnVal = document.getElementById('attn-val');
const attentionMode = document.getElementById('attention-mode');
const attentionEffect = document.getElementById('attention-effect');

slider.addEventListener('input', () => {
  attentionLevel = Number(slider.value) / 100;
  attnVal.textContent = slider.value + '%';
  updateAttentionReadout();
});

document.getElementById('btn-distract').addEventListener('click', () => {
  for (let i = 0; i < 52; i++) spawnParticle(true);
});

document.getElementById('btn-focus').addEventListener('click', () => {
  slider.value = 100;
  attentionLevel = 1;
  attnVal.textContent = '100%';
  updateAttentionReadout();
});

document.getElementById('btn-reset').addEventListener('click', () => {
  slider.value = 50;
  attentionLevel = 0.5;
  attnVal.textContent = '50%';
  particles = [];
  updateAttentionReadout();
});

function updateAttentionReadout() {
  if (attentionLevel < 0.34) {
    attentionMode.textContent = 'low attention';
    attentionEffect.textContent = 'weak filtering: lots gets through, but perception is noisy';
  } else if (attentionLevel < 0.68) {
    attentionMode.textContent = 'split attention';
    attentionEffect.textContent = 'some selection: perception is half clear, half cluttered';
  } else {
    attentionMode.textContent = 'focused attention';
    attentionEffect.textContent = 'strong filtering: fewer inputs survive, but they become clearer';
  }
}

updateAttentionReadout();

// ── Particle class ────────────────────────────────────────────────────────────
class Particle {
  constructor(forced = false) {
    // Spawn at top edge; 'forced' means scatter across sensation zone immediately
    this.x    = forced ? Math.random() * W : cx + (Math.random() - 0.5) * W * 0.9;
    this.y    = forced ? Math.random() * sensY() * 0.85 : -16;
    this.vx   = (Math.random() - 0.5) * 2.4;
    this.vy   = Math.random() * 0.9 + 0.5;
    this.char = pick(SENSORY_CHARS);
    this.word = pick(PERCEPT_WORDS);
    this.displayWord = this.word;
    this.clarity = 0;
    this.size = Math.random() * 15 + 13;
    this.hue  = Math.random() * 30 + 10;    // warm muted orange for sensation
    this.blur = forced ? 0.4 : 1.2;
    this.opacity   = forced ? 0.95 : 0.72 + Math.random() * 0.28;
    this.rotation  = Math.random() * Math.PI * 2;
    this.rotSpeed  = (Math.random() - 0.5) * 0.09;
    this.phase     = 'sensation';            // sensation | funneling | perception | dying
    this.resolveT  = 0;                      // 0→1 progress through funnel neck
    this.glowAlpha = 0;
    this.age       = 0;
    this.alive     = true;
  }
}

function pick(str) {
  return str[Math.floor(Math.random() * str.length)];
}

function scrambleWord(word, clarity) {
  return word
    .split('')
    .map(letter => Math.random() < clarity ? letter : pick(SENSORY_CHARS))
    .join('');
}

function spawnParticle(forced = false) {
  if (particles.length < MAX_PARTICLES) particles.push(new Particle(forced));
}

// ── Particle update ───────────────────────────────────────────────────────────
function updateParticle(p) {
  p.age++;

  switch (p.phase) {

    case 'sensation': {
      // Chaotic drift downward
      const looseAttention = 1 - attentionLevel;
      p.vx += (Math.random() - 0.5) * (0.25 + looseAttention * 0.55);
      p.vx *= 0.9 + attentionLevel * 0.06;
      p.x  += p.vx;
      p.y  += p.vy;
      p.rotation += p.rotSpeed;
      p.blur = Math.max(0, 0.6 + (1 - attentionLevel) * 1.4 + Math.sin(p.age * 0.06) * 0.45);

      // Wrap horizontally so particles don't disappear off screen
      if (p.x < -20)  p.x = W + 20;
      if (p.x > W + 20) p.x = -20;

      if (p.y > sensY()) {
        const b = funnelBoundsAtY(p.y);
        p.phase = (p.x > b.left && p.x < b.right) ? 'funneling' : 'dying';
        if (p.phase === 'dying') p.opacity = Math.min(p.opacity, 0.45);
      }
      break;
    }

    case 'funneling': {
      // Pull toward funnel center-line
      p.vx += (cx - p.x) * (0.007 + attentionLevel * 0.018);
      p.vx *= 0.82 + attentionLevel * 0.08;
      p.x  += p.vx;
      p.vy  = Math.min(p.vy + 0.05 + attentionLevel * 0.05, 4.9);
      p.y  += p.vy;

      // Progress through funnel → clear
      p.resolveT = Math.max(0, Math.min(1, (p.y - sensY()) / (neckY() - sensY())));
      p.blur     = Math.max(0, 8 * (1 - p.resolveT));

      // Eject if pushed outside wall
      const b = funnelBoundsAtY(p.y);
      if (p.x < b.left || p.x > b.right) {
        p.phase = 'dying';
        break;
      }

      if (p.y > neckY()) {
        p.phase    = 'perception';
        p.vy      *= 0.45;
        p.vx       = (Math.random() - 0.5) * (3.8 - attentionLevel * 2.4);
        p.clarity  = Math.max(0.1, Math.min(1, attentionLevel + (Math.random() - 0.35) * 0.45));
        p.displayWord = scrambleWord(p.word, p.clarity);
        p.blur     = (1 - p.clarity) * 4.5;
        p.size    *= 1.15 + p.clarity * 0.45;
        p.rotation = 0;
        p.rotSpeed = 0;
      }
      break;
    }

    case 'perception': {
      p.vx      *= 0.93 + p.clarity * 0.04;
      p.x       += p.vx + (Math.random() - 0.5) * (1 - p.clarity) * 1.1;
      p.y       += p.vy;
      p.glowAlpha = Math.min(p.glowAlpha + 0.035 + p.clarity * 0.04, 1.0);

      if (p.y > H + 40) p.alive = false;
      break;
    }

    case 'dying': {
      p.opacity -= 0.035;
      p.vy      *= 0.9;
      p.y       += p.vy * 0.6;
      if (p.opacity <= 0) p.alive = false;
      break;
    }
  }
}

// ── Particle draw ─────────────────────────────────────────────────────────────
function drawParticle(p) {
  ctx.save();

  ctx.filter     = p.blur > 0.4 ? `blur(${p.blur.toFixed(1)}px)` : 'none';
  ctx.globalAlpha = Math.max(0, p.opacity);
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rotation);
  ctx.textAlign    = 'center';
  ctx.textBaseline = 'middle';

  if (p.phase === 'perception') {
    // Clear attention makes a real word; low attention makes an almost-word.
    ctx.font      = `600 ${p.size}px 'Courier New', monospace`;
    const red = Math.round(165 - p.clarity * 115);
    const green = Math.round(80 + p.clarity * 70);
    const blue = Math.round(55 + p.clarity * 35);
    ctx.fillStyle = `rgba(${red}, ${green}, ${blue}, ${p.glowAlpha})`;
    ctx.fillText(p.displayWord, 0, 0);

  } else if (p.phase === 'funneling') {
    // Transition: muted warm → muted blue
    const r = p.resolveT;
    const col = `rgba(${Math.round(160 - r*90)}, ${Math.round(90 + r*60)}, ${Math.round(60 + r*140)}, 0.75)`;
    ctx.font      = `400 ${p.size}px 'Courier New', monospace`;
    ctx.fillStyle = col;
    ctx.fillText(p.char, 0, 0);

  } else {
    // Raw sensation should look noisy, not like a blurred background texture.
    ctx.font      = `500 ${p.size}px 'Courier New', monospace`;
    ctx.fillStyle = `rgba(150, 78, 45, 0.86)`;
    ctx.fillText(p.char, 0, 0);
  }

  ctx.restore();
}

// ── Draw funnel shape ─────────────────────────────────────────────────────────
function drawFunnel() {
  const sy  = sensY(), ny = neckY();
  const thw = funnelTopHW(), nhw = funnelNeckHW();

  ctx.save();
  ctx.filter = 'none';

  // Funnel body
  ctx.beginPath();
  ctx.moveTo(cx - thw, sy);
  ctx.bezierCurveTo(cx - thw * 0.82, sy + (ny - sy) * 0.62,
                    cx - nhw * 1.4,  ny - 14,
                    cx - nhw,        ny);
  ctx.lineTo(cx + nhw, ny);
  ctx.bezierCurveTo(cx + nhw * 1.4,  ny - 14,
                    cx + thw * 0.82, sy + (ny - sy) * 0.62,
                    cx + thw,        sy);
  ctx.closePath();

  ctx.fillStyle   = `rgba(100, 130, 180, ${0.04 + attentionLevel * 0.06})`;
  ctx.fill();
  ctx.strokeStyle = `rgba(70, 105, 165, ${0.25 + attentionLevel * 0.45})`;
  ctx.lineWidth   = 1.2 + attentionLevel * 1.4;
  ctx.stroke();

  // Neck line
  ctx.beginPath();
  ctx.moveTo(cx - nhw - 4, ny);
  ctx.lineTo(cx + nhw + 4, ny);
  ctx.strokeStyle = `rgba(45, 95, 170, ${0.45 + attentionLevel * 0.45})`;
  ctx.lineWidth   = 1.4 + attentionLevel * 2.2;
  ctx.stroke();

  // Top dashed entry line
  ctx.beginPath();
  ctx.moveTo(cx - thw, sy);
  ctx.lineTo(cx + thw, sy);
  ctx.strokeStyle = 'rgba(180, 120, 80, 0.25)';
  ctx.lineWidth   = 1;
  ctx.setLineDash([4, 10]);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.restore();
}

// ── Draw zone dividers + ambient gradients ────────────────────────────────────
function drawBackground() {
  ctx.save();
  ctx.filter    = 'none';
  ctx.fillStyle = '#f7f5ed';
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

// ── Main animation loop ───────────────────────────────────────────────────────
function loop() {
  frameCount++;

  drawBackground();
  drawFunnel();

  // Low attention means the system is flooded with sensory input.
  const spawnRate = 1.1 + (1 - attentionLevel) * 7.2; // particles per second at 60fps
  if (Math.random() < spawnRate / 60) spawnParticle();

  // Update then draw all particles
  for (let i = particles.length - 1; i >= 0; i--) {
    updateParticle(particles[i]);
    if (!particles[i].alive) {
      particles.splice(i, 1);
    } else {
      drawParticle(particles[i]);
    }
  }

  // Small status overlay (informational)
  ctx.save();
  ctx.filter     = 'none';
  ctx.font       = '11px monospace';
  ctx.fillStyle  = 'rgba(150, 150, 150, 0.6)';
  const perceived = particles.filter(p => p.phase === 'perception').length;
  const filtered = particles.filter(p => p.phase === 'dying').length;
  const avgClarity = particles
    .filter(p => p.phase === 'perception')
    .reduce((sum, p, _, arr) => sum + p.clarity / arr.length, 0);
  ctx.fillText(
    `sensory input: ${particles.length}  /  filtered out: ${filtered}  /  perceived: ${perceived}  /  clarity: ${Math.round(avgClarity * 100)}%`,
    18, H - 12
  );
  ctx.restore();

  requestAnimationFrame(loop);
}

loop();
