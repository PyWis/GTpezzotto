import { hash, TAU } from '../core/math.js';
import { shade } from '../core/color.js';
import { time } from '../core/time.js';
import { LANDMARKS, METRO_LINES, PLAZAS, ROADS, TILE } from '../data/city.js';
import { grid, index, inBounds, isRaised, tileAt } from '../world/map.js';
import { crossing, MAX_SHORE, shoreDistance } from '../world/streetscape.js';
import { Tile } from '../world/tiles.js';
import { freightTrain } from '../entities/transit.js';
import { camera, toScreen } from './camera.js';
import { centeredLabel, ctx, disc, ellipse, inFrame, line, polyline, screen } from './canvas.js';
import { fillTextured, makeCanvas } from './textures.js';

const SHALLOW = [74, 172, 186];
const DEEP = [24, 88, 142];
const BEACH_UMBRELLAS = ['#e64b3c', '#3d7fd0', '#f5d142'];

const isWater = (x, y) => {
  const t = tileAt(x, y);
  return t === Tile.SEA || t === Tile.ROCK;
};

function drawBoulder(x, y, r, dark, light) {
  ctx.fillStyle = dark;
  ellipse(x, y, r, r * 0.8);
  ctx.fillStyle = light;
  ellipse(x - r * 0.22, y - r * 0.24, r * 0.66, r * 0.46);
}

function drawManhole(x, y, z) {
  ctx.fillStyle = '#35363a';
  disc(x, y, 5 * z);
  ctx.strokeStyle = '#64666b';
  ctx.lineWidth = 0.8 * z;
  ctx.beginPath();
  ctx.arc(x, y, 3.8 * z, 0, TAU);
  for (const o of [-1.5, 1.5]) {
    ctx.moveTo(x - 3 * z, y + o * z);
    ctx.lineTo(x + 3 * z, y + o * z);
  }
  ctx.stroke();
}

/** A beach umbrella from above, with its towel. */
function drawUmbrella(x, y, z, color) {
  ctx.fillStyle = '#f3efe4';
  ctx.fillRect(x + 4 * z, y + 2 * z, 5 * z, 11 * z);
  ctx.fillStyle = 'rgba(70,50,20,.25)';
  disc(x + 2.5 * z, y + 2.5 * z, 7 * z);
  for (let k = 0; k < 8; k++) {
    ctx.fillStyle = k % 2 ? '#f7f4ea' : color;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, 7 * z, (k * TAU) / 8, ((k + 1) * TAU) / 8);
    ctx.fill();
  }
}

/** Foam lapping at the edges of a water tile that touch land. */
function drawSurf(sx, sy, z, x, y, n) {
  const s = TILE * z;
  const w = (2.6 + 1.6 * Math.sin(time.t * 1.5 + (x + y) * 0.9)) * z;
  const sides = [
    [0, -1, sx, sy, s, w],
    [0, 1, sx, sy + s - w, s, w],
    [-1, 0, sx, sy, w, s],
    [1, 0, sx + s - w, sy, w, s],
  ];
  for (const [dx, dy, rx, ry, rw, rh] of sides) {
    if (isWater(x + dx, y + dy)) continue;
    ctx.fillStyle = 'rgba(226,246,250,.28)';
    ctx.fillRect(rx - (dx > 0 ? w : 0), ry - (dy > 0 ? w : 0), rw + (dx ? w : 0), rh + (dy ? w : 0));
    ctx.fillStyle = `rgba(255,255,255,${0.5 + n * 0.25})`;
    ctx.fillRect(rx, ry, rw, rh);
  }
}

// One pixel per tile, stretched with smoothing: the water fades from turquoise to deep blue.
const seaCanvas = makeCanvas(1, 1, () => {});
const seaCtx = seaCanvas.getContext('2d');

function drawSea({ x0, y0, x1, y1 }) {
  let any = false;
  for (let y = y0; y <= y1 && !any; y++) for (let x = x0; x <= x1 && !any; x++) any = isWater(x, y);
  if (!any) return;

  const cols = x1 - x0 + 3;
  const rows = y1 - y0 + 3;
  if (seaCanvas.width !== cols || seaCanvas.height !== rows) Object.assign(seaCanvas, { width: cols, height: rows });
  const image = seaCtx.createImageData(cols, rows);
  const T = time.t;
  for (let r = 0, o = 0; r < rows; r++)
    for (let c = 0; c < cols; c++, o += 4) {
      const x = x0 - 1 + c;
      const y = y0 - 1 + r;
      const depth = Math.sqrt((inBounds(x, y) ? shoreDistance[index(x, y)] : MAX_SHORE) / MAX_SHORE);
      const swell = 7 * (Math.sin(T * 0.9 + x * 0.55 + y * 0.35) + Math.sin(T * 0.6 - x * 0.21 + y * 0.5));
      for (let k = 0; k < 3; k++) image.data[o + k] = SHALLOW[k] + (DEEP[k] - SHALLOW[k]) * depth + swell;
      image.data[o + 3] = 255;
    }
  seaCtx.putImageData(image, 0, 0);

  const z = camera.zoom;
  const [sx, sy] = toScreen((x0 - 1) * TILE, (y0 - 1) * TILE);
  ctx.drawImage(seaCanvas, sx, sy, cols * TILE * z, rows * TILE * z);

  if (screen.lite) return;
  // Two layers of ripples drifting apart.
  ctx.beginPath();
  ctx.rect(0, 0, screen.w, screen.h);
  for (const [scale, vx, vy] of [
    [1, 5, 2],
    [1.6, -3, 3.5],
  ])
    fillTextured(ctx, 'ripples', ...toScreen(T * vx, T * vy), TILE * z * scale);
}

/** Soft darkening where the ground meets a building: it anchors the walls to the street. */
function drawContactShade({ x0, y0, x1, y1 }) {
  const s = TILE * camera.zoom;
  for (const [w, alpha] of [
    [0.2, 0.13],
    [0.09, 0.17],
  ]) {
    const d = s * w;
    ctx.fillStyle = `rgba(18,12,8,${alpha})`;
    ctx.beginPath();
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        if (isRaised(x, y) || isWater(x, y)) continue;
        const [sx, sy] = toScreen(x * TILE, y * TILE);
        if (isRaised(x, y - 1)) ctx.rect(sx, sy, s, d);
        if (isRaised(x, y + 1)) ctx.rect(sx, sy + s - d, s, d);
        if (isRaised(x - 1, y)) ctx.rect(sx, sy, d, s);
        if (isRaised(x + 1, y)) ctx.rect(sx + s - d, sy, d, s);
      }
    ctx.fill();
  }
}

const MATERIAL = {
  [Tile.SIDEWALK]: 'sidewalk',
  [Tile.PARK]: 'grass',
  [Tile.QUAY]: 'quay',
  [Tile.MOUNTAIN]: 'rock',
  [Tile.SAND]: 'sand',
  [Tile.BROWNFIELD]: 'dirt',
};

/** The texture under a tile (null = its painter covers it with a plain colour). */
function materialOf(t, i) {
  if (t === Tile.ROAD) {
    if (i < 0) return 'asphalt';
    if (ROADS[grid.road[i]].kind === 'vicolo') return 'basoli';
    return grid.tunnel[i] ? null : 'asphalt';
  }
  if (t === Tile.PLAZA) return PLAZAS[grid.plaza[i]]?.parking ? 'asphalt' : grid.plaza[i] === 0 ? 'basalt' : 'plaza';
  return MATERIAL[t] ?? null;
}

/** One fill per material; tiles of the same row are joined into strips. */
function drawMaterials({ x0, y0, x1, y1 }) {
  const size = TILE * camera.zoom;
  const [ox, oy] = toScreen(0, 0);
  const strips = new Map();
  for (let y = y0; y <= y1; y++) {
    let from = x0;
    let current = null;
    for (let x = x0; x <= x1 + 1; x++) {
      const m = x > x1 ? null : materialOf(tileAt(x, y), inBounds(x, y) ? index(x, y) : -1);
      if (m === current && x <= x1) continue;
      if (current) {
        if (!strips.has(current)) strips.set(current, []);
        strips.get(current).push([from, y, x - from]);
      }
      from = x;
      current = m;
    }
  }
  for (const [name, list] of strips) {
    ctx.beginPath();
    for (const [x, y, n] of list) ctx.rect(ox + x * size, oy + y * size, n * size + 0.6, size + 0.6);
    fillTextured(ctx, name, ox, oy, size);
  }
}

/** Each painter adds the details of one ground tile, over its texture. (sx, sy) is the top-left corner, s its size. */
const PAINTERS = {
  [Tile.ROAD](sx, sy, s, z, x, y, i, n) {
    if (i >= 0 && ROADS[grid.road[i]].kind === 'vicolo') {
    } else if (i >= 0 && grid.tunnel[i]) {
      ctx.fillStyle = '#2e2e33';
      ctx.fillRect(sx, sy, s, s);
      if ((x + y) % 3 === 0) {
        ctx.fillStyle = '#ffd77a';
        ctx.fillRect(sx + s / 2 - 2 * z, sy + s / 2 - 2 * z, 4 * z, 4 * z);
      }
    } else {
      const flag = i >= 0 ? crossing[i] : 0;
      if (flag) {
        ctx.fillStyle = 'rgba(236,234,224,.82)';
        for (let k = 0; k < 2; k++) {
          const o = (4 + k * 16) * z;
          if (flag === 1) ctx.fillRect(sx + 4 * z, sy + o, s - 8 * z, 8 * z);
          else ctx.fillRect(sx + o, sy + 4 * z, 8 * z, s - 8 * z);
        }
      } else if (n > 0.975) drawManhole(sx + s / 2, sy + s / 2, z);
    }
  },
  [Tile.PLAZA](sx, sy, s, z, x, y, i) {
    if (PLAZAS[grid.plaza[i]]?.parking) {
      // Parcheggio: asfalto con le strisce bianche degli stalli.
      ctx.fillStyle = 'rgba(240,240,232,.75)';
      ctx.fillRect(sx, sy, Math.max(1, 1.6 * z), s * 0.7);
      return;
    }
  },
  // The water itself is painted beforehand by `drawSea`; here only the surf and the rocks.
  [Tile.SEA](sx, sy, s, z, x, y, i, n, t) {
    drawSurf(sx, sy, z, x, y, n);
    if (t === Tile.ROCK) {
      const u = TILE * z;
      ctx.fillStyle = `rgba(255,255,255,${0.3 + 0.12 * Math.sin(time.t * 1.6 + x)})`;
      ellipse(sx + 0.47 * u, sy + 0.58 * u, 16 * z, 11 * z);
      drawBoulder(sx + (0.3 + n * 0.3) * u, sy + 0.45 * u, 9 * z, '#6a6d6f', '#8b8e8f');
      drawBoulder(sx + (0.62 - n * 0.2) * u, sy + 0.62 * u, 7 * z, '#7a7d7f', '#a0a3a3');
    }
  },
  [Tile.PITCH](sx, sy, s, z, x, y) {
    ctx.fillStyle = y % 2 ? '#4f9a3e' : '#5aa848';
    ctx.fillRect(sx, sy, s, s);
  },
  [Tile.TRACK](sx, sy, s) {
    ctx.fillStyle = '#6f8193';
    ctx.fillRect(sx, sy, s, s);
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    ctx.fillRect(sx, sy + s * 0.33, s, 1);
    ctx.fillRect(sx, sy + s * 0.66, s, 1);
  },
  [Tile.SAND](sx, sy, s, z, x, y, i, n) {
    if (n > 0.7) drawUmbrella(sx + (8 + n * 12) * z, sy + 14 * z, z, BEACH_UMBRELLAS[(x + y) % 3]);
  },
  [Tile.BROWNFIELD](sx, sy, s, z, x, y, i, n) {
    if (n < 0.08) {
      ctx.fillStyle = '#6f8f45';
      disc(sx + 16 * z, sy + 16 * z, 6 * z);
    }
  },
  [Tile.RAIL](sx, sy, s, z) {
    ctx.fillStyle = '#6b665e';
    ctx.fillRect(sx, sy, s, s);
    ctx.fillStyle = '#4a3a2c';
    for (let j = 0; j < 4; j++) ctx.fillRect(sx + (j * 8 + 2) * z, sy + 6 * z, 4 * z, 20 * z);
    ctx.fillStyle = '#b8b8b8';
    ctx.fillRect(sx, sy + 10 * z, s, 2 * z);
    ctx.fillRect(sx, sy + 20 * z, s, 2 * z);
  },
};
PAINTERS[Tile.ROCK] = PAINTERS[Tile.SEA];

function paintDefault(sx, sy, s) {
  ctx.fillStyle = '#2d2925';
  ctx.fillRect(sx, sy, s, s);
}

function paintCurb(sx, sy, z, mask) {
  const w = 2.2 * z;
  const s = TILE * z;
  // A dark gutter on the road side of the kerb gives it some height.
  const o = 1.6 * z;
  ctx.fillStyle = 'rgba(0,0,0,.28)';
  if (mask & 1) ctx.fillRect(sx, sy - o, s, o);
  if (mask & 2) ctx.fillRect(sx + s, sy, o, s);
  if (mask & 4) ctx.fillRect(sx, sy + s, s, o);
  if (mask & 8) ctx.fillRect(sx - o, sy, o, s);
  ctx.fillStyle = '#d9d2c1';
  if (mask & 1) ctx.fillRect(sx, sy, s, w);
  if (mask & 2) ctx.fillRect(sx + s - w, sy, w, s);
  if (mask & 4) ctx.fillRect(sx, sy + s - w, s, w);
  if (mask & 8) ctx.fillRect(sx, sy, w, s);
}

function drawTiles({ x0, y0, x1, y1 }) {
  const z = camera.zoom;
  const size = TILE * z + 0.6; // slight overlap hides seams
  const kerbs = [];
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const sx = (x * TILE - camera.x) * z + camera.cx;
      const sy = (y * TILE - camera.y) * z + camera.cy;
      const inside = inBounds(x, y);
      const i = inside ? index(x, y) : -1;
      const t = tileAt(x, y);
      const n = inside ? grid.noise[i] : hash(x, y, 1);
      const paint = PAINTERS[t] ?? (MATERIAL[t] ? null : paintDefault);
      paint?.(sx, sy, size, z, x, y, i, n, t);
      if (inside && grid.curb[i]) kerbs.push(sx, sy, grid.curb[i]);
    }
  for (let k = 0; k < kerbs.length; k += 3) paintCurb(kerbs[k], kerbs[k + 1], z, kerbs[k + 2]);
}

function drawLaneMarkings() {
  const z = camera.zoom;
  ctx.strokeStyle = 'rgba(238,230,200,.7)';
  ctx.lineWidth = 2 * z;
  ctx.setLineDash([14 * z, 16 * z]);
  ctx.lineDashOffset = 0;
  for (const r of ROADS) {
    if (r.kind !== 'main' && r.kind !== 'hwy') continue;
    polyline(r.points.map(([x, y]) => toScreen(x, y)));
    ctx.stroke();
  }
  ctx.setLineDash([]);
}

/** Guard rails and the green motorway sign. */
function drawHighways() {
  const z = camera.zoom;
  for (const r of ROADS) {
    if (r.kind !== 'hwy') continue;
    for (let j = 0; j < r.points.length - 1; j++) {
      const [a, b] = r.points[j];
      const [c, d] = r.points[j + 1];
      const L = Math.hypot(c - a, d - b);
      const nx = -(d - b) / L;
      const ny = (c - a) / L;
      for (const side of [-1, 1]) {
        const o = side * (2 * TILE - 3);
        const [px, py] = toScreen(a + nx * o, b + ny * o);
        const [qx, qy] = toScreen(c + nx * o, d + ny * o);
        ctx.strokeStyle = '#c9ccd0';
        ctx.lineWidth = 3 * z;
        line(px, py, qx, qy);
        ctx.strokeStyle = '#6d7176';
        ctx.lineWidth = z;
        ctx.stroke();
      }
    }
    const m = r.points[Math.floor(r.points.length / 2)];
    const [gx, gy] = toScreen(m[0], m[1] - 2.6 * TILE);
    if (gx > -80 && gx < screen.w + 80 && gy > -40 && gy < screen.h + 40) {
      ctx.fillStyle = '#1f7a3a';
      ctx.fillRect(gx - 48 * z, gy - 9 * z, 96 * z, 18 * z);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.2 * z;
      ctx.strokeRect(gx - 46 * z, gy - 7 * z, 92 * z, 14 * z);
      centeredLabel('TANGENZIALE', gx, gy + 1, 7 * z, '#fff');
    }
  }
}

function drawPitchLines() {
  const z = camera.zoom;
  for (const sp of LANDMARKS) {
    if (sp.style !== 'stadium') continue;
    const long = sp.ry > sp.rx;
    const fx = sp.rx * 0.39 * TILE;
    const fy = sp.ry * 0.42 * TILE;
    const [cx, cy] = [sp.cx * TILE, sp.cy * TILE];
    const [a, b] = toScreen(cx - fx, cy - fy);
    const [c, d] = toScreen(cx + fx, cy + fy);
    if (c < 0 || d < 0 || a > screen.w || b > screen.h) continue;
    ctx.strokeStyle = 'rgba(255,255,255,.85)';
    ctx.lineWidth = 1.6 * z;
    ctx.strokeRect(a, b, c - a, d - b);
    const [mx, my] = toScreen(cx, cy);
    if (long) line(a, my, c, my);
    else line(mx, b, mx, d);
    ctx.beginPath();
    ctx.arc(mx, my, Math.min(c - a, d - b) * 0.18, 0, TAU);
    ctx.stroke();
    const bw = (c - a) * (long ? 0.45 : 0.16);
    const bh = (d - b) * (long ? 0.16 : 0.45);
    ctx.strokeRect(long ? mx - bw / 2 : a, long ? b : my - bh / 2, bw, bh);
    ctx.strokeRect(long ? mx - bw / 2 : c - bw, long ? d - bh : my - bh / 2, bw, bh);
  }
}

const WAGONS = ['#b23a2a', '#6d5a48', '#5a6a72', '#8a4a32', '#6d5a48', '#5a6a72', '#7a7a6a', '#6d5a48'];

function drawFreightTrain() {
  const t = freightTrain;
  WAGONS.forEach((color, j) => {
    const wx = t.x - j * 46;
    if (wx < t.minX + 20 || wx > t.maxX - 20) return;
    const [a, b] = toScreen(wx, t.y);
    if (a < -80 || a > screen.w + 80 || b < -80 || b > screen.h + 80) return;
    inFrame(a, b, 0, camera.zoom, () => {
      ctx.fillStyle = 'rgba(0,0,0,.3)';
      ctx.fillRect(-19, -8, 42, 18);
      ctx.fillStyle = color;
      ctx.fillRect(-21, -9, 42, 18);
      ctx.fillStyle = shade(color, j ? 0.15 : 0.3);
      ctx.fillRect(-18, -6, j ? 36 : 14, 12);
      if (!j) {
        ctx.fillStyle = '#22303c'; // locomotive cab
        ctx.fillRect(10, -6, 5, 12);
      }
    });
  });
}

function drawMetroEntrances() {
  const z = camera.zoom;
  for (const line of METRO_LINES)
    for (const st of line.stations) {
      const [a, b] = toScreen(...st.pos);
      if (a < -40 || a > screen.w + 40 || b < -40 || b > screen.h + 40) continue;
      const r = 9 * z;
      ctx.fillStyle = '#000';
      ctx.fillRect(a - r - 1, b - r - 1, 2 * r + 4, 2 * r + 4);
      ctx.fillStyle = line.color;
      ctx.fillRect(a - r, b - r, 2 * r, 2 * r);
      centeredLabel('M', a, b + 1, 10 * z, '#fff');
      centeredLabel(line.name.slice(-1), a + r - 2 * z, b + r - 2 * z, 6 * z, '#111');
    }
}

export function drawGround(view) {
  drawSea(view);
  drawMaterials(view);
  drawTiles(view);
  if (!screen.lite) drawContactShade(view);
  drawLaneMarkings();
  drawHighways();
  drawPitchLines();
  drawFreightTrain();
  drawMetroEntrances();
}
