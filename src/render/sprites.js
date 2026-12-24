import { hash, TAU } from '../core/math.js';
import { shade } from '../core/color.js';
import { camera, project, toScreen } from './camera.js';
import { ctx, disc, ellipse, inFrame, roundRect, screen } from './canvas.js';
import { daylight } from './daylight.js';
import { makeCanvas } from './textures.js';

const TROUSERS = '#2b3550';

// ---- pre-rendered sprites --------------------------------------------------
const DETAIL = 4; // sprite pixels per world pixel
const sprites = new Map();

/** A sprite painted once, on a w×h (world px) canvas with the origin in the middle. */
function sprite(key, w, h, paint) {
  if (!sprites.has(key))
    sprites.set(key, {
      w,
      h,
      image: makeCanvas(w * DETAIL, h * DETAIL, (g) => {
        g.scale(DETAIL, DETAIL);
        g.translate(w / 2, h / 2);
        paint(g);
      }),
    });
  return sprites.get(key);
}
const drawSprite = ({ image, w, h }) => ctx.drawImage(image, -w / 2, -h / 2, w, h);

function box(g, x, y, w, h, r, fill) {
  g.fillStyle = fill;
  g.beginPath();
  if (g.roundRect) g.roundRect(x, y, w, h, r);
  else g.rect(x, y, w, h);
  g.fill();
}

function blend(g, x0, y0, x1, y1, stops) {
  const grad = g.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((c, k) => grad.addColorStop(k / (stops.length - 1), c));
  return grad;
}

/** The shadow of something on the ground: it falls away from the sun whatever way the thing is facing. */
function groundShadow(sx, sy, angle, height, draw) {
  const z = camera.zoom;
  const { x, y, alpha } = daylight.shadow;
  const k = alpha > 0 ? height : 0;
  inFrame(sx + x * k * z, sy + (y * k + (k ? 0 : 1.5)) * z, angle, z, () => {
    ctx.fillStyle = 'rgba(10,8,20,.32)';
    draw();
  });
}

/** A person seen from above. `phase` animates the stride. */
export function drawPerson(sx, sy, angle, { shirt, hair, skin, trousers = TROUSERS }, phase = 0, moving = false) {
  groundShadow(sx, sy, angle, 0.45, () => ellipse(0, 0, 5, 7));
  inFrame(sx, sy, angle, camera.zoom, () => {
    const stride = moving ? Math.sin(phase) * 4 : 0;
    ctx.fillStyle = trousers;
    ctx.fillRect(-2 + stride, -4.6, 5, 3.2);
    ctx.fillRect(-2 - stride, 1.4, 5, 3.2);
    ctx.fillStyle = skin;
    disc(-stride * 0.6, -6.6, 1.9);
    disc(stride * 0.6, 6.6, 1.9);
    ctx.fillStyle = 'rgba(0,0,0,.35)'; // outline
    ellipse(0, 0, 4.8, 7.2);
    ctx.fillStyle = shirt;
    ellipse(0, 0, 4.2, 6.6);
    ctx.fillStyle = 'rgba(255,255,255,.18)'; // shoulders
    ellipse(-0.6, -3.4, 2.2, 2.4);
    ellipse(-0.6, 3.4, 2.2, 2.4);
    ctx.fillStyle = skin; // nose and forehead
    disc(2, 0, 2.9);
    ctx.fillStyle = hair;
    disc(0.3, 0, 3.6);
    ctx.fillStyle = 'rgba(255,255,255,.16)';
    disc(-0.6, -1, 1.5);
  });
}

/** Someone knocked flat by a Vespa. */
export function drawFallenPerson(sx, sy, angle, { shirt, hair, skin }) {
  inFrame(sx, sy, angle, camera.zoom, () => {
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ellipse(0, 1, 11, 5);
    ctx.fillStyle = TROUSERS;
    ctx.fillRect(-12, -3.5, 8, 3);
    ctx.fillRect(-12, 0.5, 8, 3);
    ctx.fillStyle = shirt;
    ellipse(-1, 0, 6, 4.8);
    ctx.fillStyle = skin;
    disc(-1, -6, 1.8);
    disc(-1, 6, 1.8);
    ctx.fillStyle = hair;
    disc(7, 0, 3.6);
  });
}

const vespaSprite = (color) =>
  sprite(`vespa${color}`, 40, 24, (g) => {
    const metal = (h) => blend(g, 0, -h, 0, h, [shade(color, -0.3), shade(color, 0.3), color, shade(color, -0.35)]);
    box(g, -16, -1.7, 6, 3.4, 1.2, '#161616'); // tyres
    box(g, 12, -1.7, 6, 3.4, 1.2, '#161616');
    box(g, -15.5, -7, 18, 14, 6, shade(color, -0.45)); // outline
    box(g, -15, -6.5, 17, 13, 5.5, metal(6.5)); // rear body with its two cheeks
    g.strokeStyle = shade(color, -0.4);
    g.lineWidth = 0.5;
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(-13, side * 4.6);
      g.lineTo(-1, side * 4.6);
      g.stroke();
    }
    box(g, 1, -3.8, 8, 7.6, 1, '#34353a'); // footboard
    for (const y of [-2, 0, 2]) box(g, 1.8, y - 0.3, 6.4, 0.6, 0.3, '#6b6d73');
    box(g, 8, -5.4, 6, 10.8, 3, metal(5.4)); // leg shield
    box(g, 12.6, -2.6, 5.2, 5.2, 2.4, metal(2.6)); // mudguard
    box(g, -12.8, -3.7, 12, 7.4, 3, '#1c1b1d'); // seat
    box(g, -11.8, -2.6, 9.6, 2.2, 1.1, 'rgba(255,255,255,.14)');
    box(g, 9, -8.6, 2.2, 17.2, 1, '#d5d8db'); // handlebar, grips and mirrors
    box(g, 8.8, -9.8, 2.6, 3.4, 1, '#1b1b1b');
    box(g, 8.8, 6.4, 2.6, 3.4, 1, '#1b1b1b');
    box(g, 10.6, -9.4, 2, 2.2, 1, '#aeb9c2');
    box(g, 10.6, 7.2, 2, 2.2, 1, '#aeb9c2');
    box(g, 10.6, -2, 3.2, 4, 2, '#fff6c0'); // headlight
    box(g, -16.6, -1.8, 1.8, 3.6, 0.8, '#e33');
  });

/** The Vespa; with `rider` it also draws Gennaro (and his pizza box when `cargo`). */
export function drawVespa(v, rider = null, cargo = 0) {
  const [sx, sy] = toScreen(v.x, v.y);
  groundShadow(sx, sy, v.a, rider ? 0.6 : 0.4, () => {
    roundRect(-15, -6, 32, 12, 5);
    if (rider) ellipse(-5, 0, 5, 7.5);
  });
  inFrame(sx, sy, v.a, camera.zoom, () => {
    drawSprite(vespaSprite(v.color));
    if (cargo) drawPizzaBox(-21, 0, cargo);
    if (rider) {
      ctx.fillStyle = rider.shirt; // arms
      ctx.fillRect(-4, -7.2, 12.5, 2.8);
      ctx.fillRect(-4, 4.4, 12.5, 2.8);
      ctx.fillStyle = '#e8b994';
      disc(9.6, -5.8, 1.9);
      disc(9.6, 5.8, 1.9);
      ctx.fillStyle = 'rgba(0,0,0,.35)';
      ellipse(-5, 0, 5.1, 7.4);
      ctx.fillStyle = rider.shirt;
      ellipse(-5, 0, 4.6, 6.9);
      ctx.fillStyle = 'rgba(255,255,255,.18)';
      ellipse(-5.6, -3.4, 2.3, 2.5);
      ellipse(-5.6, 3.4, 2.3, 2.5);
      ctx.fillStyle = rider.hair;
      disc(-4.3, 0, 3.9);
      ctx.fillStyle = 'rgba(255,255,255,.16)';
      disc(-5.2, -1, 1.6);
    }
  });
}

/** The red thermal delivery box strapped behind the seat. */
function drawPizzaBox(x, y, stack) {
  const h = 12 + Math.min(stack, 3) * 1.2;
  ctx.fillStyle = 'rgba(0,0,0,.25)';
  ctx.fillRect(x - 4, y - h / 2 + 2, 12, h);
  ctx.fillStyle = '#c8262b';
  ctx.fillRect(x - 6, y - h / 2, 12, h);
  ctx.fillStyle = '#f4efe2';
  ctx.fillRect(x - 4, y - 3, 8, 6);
  ctx.fillStyle = '#c8262b';
  disc(x, y, 2);
}

const carSprite = (color, taxi) =>
  sprite(`car${color}${taxi}`, 46, 26, (g) => {
    const paintwork = blend(g, 0, -9, 0, 9, [shade(color, -0.32), shade(color, 0.18), color, shade(color, -0.38)]);
    for (const [x, y] of [
      [-14, -9.8],
      [8, -9.8],
      [-14, 7.6],
      [8, 7.6],
    ])
      box(g, x, y, 6.5, 2.2, 0.8, '#121214'); // wheels
    box(g, -19.6, -9.6, 39.2, 19.2, 6, shade(color, -0.55)); // outline
    box(g, -19, -9, 38, 18, 5.5, paintwork);
    box(g, 3.6, -10.8, 2.4, 2.2, 0.8, shade(color, -0.3)); // mirrors
    box(g, 3.6, 8.6, 2.4, 2.2, 0.8, shade(color, -0.3));
    g.strokeStyle = shade(color, -0.35); // bonnet and boot lines
    g.lineWidth = 0.5;
    g.beginPath();
    g.moveTo(11, -6.5);
    g.quadraticCurveTo(17.4, 0, 11, 6.5);
    g.moveTo(-14.4, -7);
    g.lineTo(-14.4, 7);
    g.stroke();
    // Glass all around the cabin, then the roof on top.
    const glass = blend(g, -13, -8, 11, 8, ['#111a22', '#3b5468', '#141e27', '#52708a']);
    g.fillStyle = glass;
    g.beginPath();
    g.moveTo(-13, -5.8);
    g.quadraticCurveTo(-12, -7.9, -9, -7.9);
    g.lineTo(5, -7.9);
    g.quadraticCurveTo(11.4, -5, 11.4, 0);
    g.quadraticCurveTo(11.4, 5, 5, 7.9);
    g.lineTo(-9, 7.9);
    g.quadraticCurveTo(-12, 7.9, -13, 5.8);
    g.fill();
    box(g, -9.4, -6.4, 13.4, 12.8, 2.8, paintwork);
    box(g, -8.2, -5.2, 11, 3.4, 1.6, 'rgba(255,255,255,.2)');
    box(g, -3.4, -8, 0.9, 16, 0, shade(color, -0.4)); // pillars
    box(g, -8.6, -5.6, 11.8, 11.2, 2.2, paintwork);
    box(g, -7.6, -4.8, 9.6, 2.6, 1.3, 'rgba(255,255,255,.22)');
    box(g, 16.4, -8, 2.6, 4, 1.2, '#fff6cf'); // headlights
    box(g, 16.4, 4, 2.6, 4, 1.2, '#fff6cf');
    box(g, 18.2, -2.4, 1, 4.8, 0.4, '#1c1c1e');
    if (taxi) {
      box(g, -4.6, -4, 5.2, 8, 1, '#26221a');
      box(g, -4, -3.4, 4, 6.8, 0.8, '#ffd23f');
    }
  });

export function drawCar(c) {
  const [sx, sy] = toScreen(c.x, c.y);
  groundShadow(sx, sy, c.a, 0.6, () => roundRect(-19.5, -9.5, 39, 19, 5));
  inFrame(sx, sy, c.a, camera.zoom, () => {
    drawSprite(carSprite(c.color, !!c.taxi));
    ctx.fillStyle = c.v < 15 && c.blocked > 0 ? '#ff3b30' : '#9b1d1d'; // brake lights
    ctx.fillRect(-19.4, -7.8, 1.8, 4);
    ctx.fillRect(-19.4, 3.8, 1.8, 4);
  });
}

const TREE_KINDS = 5;
const GREENS = ['#2f6a2b', '#3c7a30', '#45802f', '#2b6338', '#567f33'];

/** A leafy crown: clumps of foliage, lit from the south-west. */
const crownSprite = (kind) =>
  sprite(`crown${kind}`, 30, 30, (g) => {
    const rnd = (k, seed) => hash(kind * 131 + k, seed, 77);
    const clumps = (count, spread, size, color, ox, oy) => {
      g.fillStyle = color;
      for (let k = 0; k < count; k++) {
        const an = (k / count) * TAU + rnd(k, 1);
        const d = spread * Math.sqrt(rnd(k, 2) * 0.7 + 0.3);
        g.beginPath();
        g.arc(ox + Math.cos(an) * d, oy + Math.sin(an) * d, size * (0.7 + rnd(k, 3) * 0.6), 0, TAU);
        g.fill();
      }
    };
    const base = GREENS[kind];
    clumps(13, 8.6, 4, shade(base, -0.42), 0.6, 0.6);
    clumps(12, 7.4, 4, shade(base, -0.12), 0, 0);
    clumps(10, 5, 3.6, base, -0.8, -0.6);
    clumps(12, 6.4, 1.7, shade(base, 0.16), -1.2, -1.2);
    clumps(9, 4, 1.3, shade(base, 0.32), -2, -2);
  });

const palmSprite = (kind) =>
  sprite(`palm${kind}`, 38, 38, (g) => {
    const fronds = 11;
    for (let layer = 0; layer < 2; layer++)
      for (let k = 0; k < fronds; k++) {
        const len = (layer ? 11.5 : 15.5) + hash(k, kind, 5 + layer) * 2.5;
        g.save();
        g.rotate(((k + layer * 0.5) / fronds) * TAU + kind);
        g.strokeStyle = layer ? '#4f9d43' : '#2c6e31';
        g.lineWidth = 1;
        g.beginPath();
        for (let d = 2; d < len; d += 1.1) {
          const w = 3.4 * Math.sin((d / len) * Math.PI * 0.86 + 0.3); // leaflets
          g.moveTo(d, 0);
          g.lineTo(d + 1.8, w);
          g.moveTo(d, 0);
          g.lineTo(d + 1.8, -w);
        }
        g.stroke();
        g.strokeStyle = layer ? '#8cc763' : '#3f8a3c';
        g.lineWidth = 0.7;
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(len, 0);
        g.stroke();
        g.restore();
      }
    g.fillStyle = '#7a5630';
    g.beginPath();
    g.arc(0, 0, 2.3, 0, TAU);
    g.fill();
    g.fillStyle = '#c98a35'; // dates
    for (let k = 0; k < 5; k++) g.fillRect(Math.cos(k * 1.3) * 2.6 - 0.5, Math.sin(k * 1.3) * 2.6 - 0.5, 1.2, 1.2);
  });

export function drawTree(t) {
  const [bx, by] = toScreen(t.x, t.y);
  if (bx < -60 || by < -60 || bx > screen.w + 60 || by > screen.h + 60) return;
  const [sx, sy, s] = project(t.x, t.y, t.palm ? 2.2 : 1.5);
  ctx.strokeStyle = t.palm ? '#7a5a38' : '#5a4028';
  ctx.lineWidth = (t.palm ? 3 : 4) * camera.zoom;
  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.lineTo(sx, sy);
  ctx.stroke();
  const kind = Math.floor(hash(t.x, t.y, 8) * TREE_KINDS);
  inFrame(sx, sy, 0, camera.zoom * s * t.scale, () => drawSprite(t.palm ? palmSprite(kind) : crownSprite(kind)));
}

/** Comic speech bubble above a world point. */
export function drawBubble(wx, wy, text, h = 0.5) {
  const [sx, sy] = project(wx, wy, h);
  ctx.font = '9px "Press Start 2P",monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Le frasi lunghe vanno a capo.
  const maxW = Math.min(240, screen.w * 0.6);
  const lines = [];
  for (const word of text.split(' ')) {
    const last = lines.at(-1);
    if (last !== undefined && ctx.measureText(`${last} ${word}`).width <= maxW)
      lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  const lineH = 13;
  const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 12;
  const hgt = 7 + lines.length * lineH;
  const bx = sx - w / 2;
  const by = sy - 16 - hgt;
  ctx.fillStyle = '#000';
  ctx.fillRect(bx + 2, by + 2, w, hgt);
  ctx.fillStyle = '#fff';
  ctx.fillRect(bx, by, w, hgt);
  ctx.beginPath();
  ctx.moveTo(sx - 4, by + hgt);
  ctx.lineTo(sx + 3, by + hgt);
  ctx.lineTo(sx - 2, by + hgt + 7);
  ctx.fill();
  ctx.fillStyle = '#111';
  lines.forEach((l, k) => ctx.fillText(l, sx, by + 4 + lineH / 2 + k * lineH));
}
