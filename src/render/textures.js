// Textures painted once at start-up. Ground materials cover 4×4 tiles and wrap around, so no grid shows.

import { hash, TAU } from '../core/math.js';

const TILE_PX = 64;
const SPAN = 4; // tiles per side
const SIZE = TILE_PX * SPAN;

export function makeCanvas(w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d'), w, h);
  return c;
}

/** Repeatable random numbers: the city looks the same at every visit. */
function randomizer(seed) {
  let n = 0;
  return () => hash(n++, seed * 57, seed);
}

const wraps = (v, reach) => (v < reach ? [0, SIZE] : v > SIZE - reach ? [0, -SIZE] : [0]);

/** Calls `draw` at a random spot, repeated across the edges it may cross. */
function scatter(g, rnd, count, reach, draw) {
  for (let k = 0; k < count; k++) {
    const x = rnd() * SIZE;
    const y = rnd() * SIZE;
    const [a, b, c] = [rnd(), rnd(), rnd()];
    for (const ox of wraps(x, reach))
      for (const oy of wraps(y, reach)) {
        g.save();
        g.translate(x + ox, y + oy);
        draw(g, a, b, c);
        g.restore();
      }
  }
}

const blob = (g, r, color) => {
  const grad = g.createRadialGradient(0, 0, 0, 0, 0, r);
  grad.addColorStop(0, color);
  grad.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
  g.fillStyle = grad;
  g.fillRect(-r, -r, 2 * r, 2 * r);
};

/** Large soft patches plus fine grain. */
function weather(g, rnd, { dark = 0.06, light = 0.05, patches = 14, grain = 2600, grainAlpha = 0.07 } = {}) {
  scatter(g, rnd, patches, 60, (c, a, b) =>
    blob(c, 26 + a * 34, b < 0.5 ? `rgba(0,0,0,${dark})` : `rgba(255,255,255,${light})`),
  );
  for (let k = 0; k < grain; k++) {
    g.fillStyle = rnd() < 0.5 ? `rgba(0,0,0,${grainAlpha})` : `rgba(255,255,255,${grainAlpha})`;
    const s = 1 + rnd() * 1.4;
    g.fillRect(rnd() * SIZE, rnd() * SIZE, s, s);
  }
}

/** Stone slabs with joints: `cols`×`rows` over the whole texture, alternate rows shifted by `stagger`. */
function slabs(g, rnd, { base, joint, cols, rows, stagger = 0, variation = 0.07, gap = 1.6 }) {
  g.fillStyle = joint;
  g.fillRect(0, 0, SIZE, SIZE);
  const w = SIZE / cols;
  const h = SIZE / rows;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const x = (c + (r % 2) * stagger) * w;
      const tone = (rnd() - 0.5) * 2 * variation;
      for (const ox of x + w > SIZE ? [0, -SIZE] : [0]) {
        g.fillStyle = base;
        g.fillRect(x + ox + gap / 2, r * h + gap / 2, w - gap, h - gap);
        g.fillStyle = tone < 0 ? `rgba(0,0,0,${-tone})` : `rgba(255,255,255,${tone})`;
        g.fillRect(x + ox + gap / 2, r * h + gap / 2, w - gap, h - gap);
        g.fillStyle = 'rgba(255,255,255,.1)'; // bevel
        g.fillRect(x + ox + gap / 2, r * h + gap / 2, w - gap, 1);
      }
    }
}

const flat = (g, color) => {
  g.fillStyle = color;
  g.fillRect(0, 0, SIZE, SIZE);
};

const MATERIALS = {
  asphalt(g, rnd) {
    flat(g, '#4a4b50');
    weather(g, rnd, { grain: 5200, grainAlpha: 0.08, dark: 0.1, patches: 16 });
    scatter(g, rnd, 3, 40, (c, a, b) => {
      c.strokeStyle = 'rgba(20,20,24,.35)'; // cracks
      c.lineWidth = 1.2;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(8 + a * 14, 6 - b * 12);
      c.lineTo(18 + b * 18, 10 + a * 8);
      c.stroke();
    });
  },
  basoli(g, rnd) {
    slabs(g, rnd, { base: '#665f58', joint: '#403b37', cols: 8, rows: 12, stagger: 0.5, variation: 0.1, gap: 2.4 });
    weather(g, rnd, { grain: 1600 });
  },
  sidewalk(g, rnd) {
    slabs(g, rnd, { base: '#aba395', joint: '#8d8578', cols: 8, rows: 8, variation: 0.05 });
    weather(g, rnd, { dark: 0.07 });
  },
  plaza(g, rnd) {
    slabs(g, rnd, { base: '#cfc1a0', joint: '#b3a585', cols: 8, rows: 8, stagger: 0.5, variation: 0.06 });
    weather(g, rnd);
  },
  basalt(g, rnd) {
    slabs(g, rnd, { base: '#c0baac', joint: '#a29c8f', cols: 12, rows: 12, stagger: 0.5, variation: 0.06 });
    g.fillStyle = 'rgba(92,86,80,.55)'; // the darker bands of the square
    g.fillRect(0, 0, SIZE, 7);
    g.fillRect(0, 0, 7, SIZE);
    weather(g, rnd);
  },
  quay(g, rnd) {
    slabs(g, rnd, { base: '#928c80', joint: '#736d63', cols: 4, rows: 8, stagger: 0.5, variation: 0.07, gap: 2 });
    weather(g, rnd, { dark: 0.1 });
  },
  grass(g, rnd) {
    flat(g, '#55893a');
    weather(g, rnd, { dark: 0.12, light: 0.07, patches: 22, grain: 0 });
    scatter(g, rnd, 1500, 6, (c, a, b, d) => {
      c.strokeStyle = b < 0.5 ? 'rgba(44,88,32,.55)' : 'rgba(138,182,88,.45)';
      c.lineWidth = 1.2;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo((a - 0.5) * 5, -3 - d * 3);
      c.stroke();
    });
    scatter(g, rnd, 22, 4, (c, a) => {
      c.fillStyle = a < 0.4 ? '#f2efe0' : a < 0.7 ? '#f0d358' : '#d98aa6';
      c.fillRect(-1, -1, 2.4, 2.4);
    });
  },
  sand(g, rnd) {
    flat(g, '#e2cd98');
    weather(g, rnd, { dark: 0.05, light: 0.1, grain: 4200 });
    for (let k = 0; k < 16; k++) {
      g.strokeStyle = 'rgba(170,138,84,.16)';
      g.lineWidth = 2;
      g.beginPath();
      for (let x = 0; x <= SIZE; x += 8) g.lineTo(x, k * 16 + 8 + Math.sin((x / SIZE) * TAU * 3 + k * 1.3) * 3);
      g.stroke();
    }
  },
  dirt(g, rnd) {
    flat(g, '#83654a');
    weather(g, rnd, { dark: 0.16, light: 0.08, patches: 26, grain: 3600, grainAlpha: 0.1 });
    scatter(g, rnd, 60, 8, (c, a, b) => {
      c.fillStyle = b < 0.5 ? '#5e4a38' : '#a08a6e';
      c.beginPath();
      c.ellipse(0, 0, 1.5 + a * 3, 1 + b * 2, a * 3, 0, TAU);
      c.fill();
    });
  },
  rock(g, rnd) {
    flat(g, '#4f5e34');
    weather(g, rnd, { dark: 0.14, patches: 24 });
  },
  // The ones below are transparent: light on the water, and what goes over a coloured roof.
  ripples(g, rnd) {
    g.lineCap = 'round';
    scatter(g, rnd, 80, 40, (c, a, b, d) => {
      const w = 8 + a * 18;
      c.strokeStyle = d < 0.6 ? `rgba(190,232,246,${0.06 + b * 0.16})` : 'rgba(8,48,86,.13)';
      c.lineWidth = 1.2 + b * 1.4;
      c.beginPath();
      c.moveTo(-w, 0);
      c.quadraticCurveTo(-w / 2, -4 - b * 3, 0, 0);
      c.quadraticCurveTo(w / 2, 4 + b * 3, w, 0);
      c.stroke();
    });
  },
  roof(g, rnd) {
    weather(g, rnd, { dark: 0.05, light: 0.07, patches: 18, grain: 2600, grainAlpha: 0.06 });
  },
  tegole(g, rnd) {
    const step = SIZE / 32;
    for (let r = 0; r < 32; r++)
      for (let c = 0; c < 32; c++) {
        const tone = rnd();
        g.fillStyle = tone < 0.5 ? `rgba(60,16,0,${tone * 0.26})` : `rgba(255,214,170,${(tone - 0.5) * 0.3})`;
        g.fillRect(c * step, r * step, step, step);
        g.fillStyle = 'rgba(50,16,4,.26)';
        g.fillRect(c * step, r * step + step - 1.8, step, 1.8);
        g.fillStyle = 'rgba(50,16,4,.16)';
        g.fillRect(c * step, r * step, 1.4, step);
      }
    weather(g, rnd, { grain: 0 });
  },
};

const cache = new Map();
export function texture(name) {
  if (!cache.has(name))
    cache.set(
      name,
      makeCanvas(SIZE, SIZE, (g) => MATERIALS[name](g, randomizer(cache.size + 1))),
    );
  return cache.get(name);
}

const patterns = new Map();
/**
 * Fills the current path with a material anchored to the map: (ox, oy) is where tile (0, 0) falls on
 * screen, `size` how big a tile is. One fill per material is far cheaper than one image per tile.
 */
export function fillTextured(ctx, name, ox, oy, size) {
  if (!patterns.has(name)) patterns.set(name, ctx.createPattern(texture(name), 'repeat'));
  const pattern = patterns.get(name);
  const k = size / TILE_PX;
  pattern.setTransform(new DOMMatrix([k, 0, 0, k, ox, oy]));
  ctx.fillStyle = pattern;
  ctx.fill();
}
