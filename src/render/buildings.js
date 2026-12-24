// Pseudo-3D buildings: every raised tile is extruded toward the screen edge
// by its height. Tiles are drawn in height order so taller ones overlap.

import { clamp, hash } from '../core/math.js';
import { time } from '../core/time.js';
import { LANDMARKS, TILE, VESUVIUS } from '../data/city.js';
import { colorAt, grid, groupAt, heightAt, index, inBounds, isRaised, palette } from '../world/map.js';
import { Style } from '../world/tiles.js';
import { camera, lift, PERSPECTIVE, project } from './camera.js';
import { ctx, disc, quad, screen } from './canvas.js';
import { daylight } from './daylight.js';
import { drawLandmark } from './landmarks.js';
import { fillTextured } from './textures.js';

const LEVELS = 24; // height buckets, in half floors
const buckets = Array.from({ length: LEVELS }, () => []);
const LAUNDRY = ['#f4f4f4', '#e64b3c', '#3d7fd0', '#f5d142', '#ffffff', '#e98aa8'];
const WINDOW_SPANS = [
  [0.14, 0.4],
  [0.6, 0.86],
];
const SHUTTERS = ['#3f6a4c', '#6b4a34', '#4d6b80', '#35573f'];
const LIT = '#ffd48a';
/** Windows with the light on this frame, for the light map: { pts, x, y, h }. */
export const litWindows = [];
const hasWindows = (style) => style === Style.HOUSE || style === Style.MONUMENT || style === Style.TOWER;

export function drawBuildings(view, { playerInTunnel }) {
  const { x0, y0, x1, y1 } = view;
  for (const b of buckets) b.length = 0;
  litWindows.length = 0;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++)
      if (isRaised(x, y)) buckets[Math.min(LEVELS - 1, Math.round(heightAt(x, y) * 2))].push(x, y);

  const volcanoLevel = Math.round(grid.height[index(...VESUVIUS.center)] * 2) + 2;
  let smokeDrawn = false;

  for (let level = 0; level < LEVELS; level++) {
    const tiles = buckets[level];
    if (tiles.length) {
      drawWalls(tiles, playerInTunnel);
      drawRoofs(tiles, playerInTunnel);
    }
    for (const lm of LANDMARKS) {
      if (Math.round(lm.height * 2) !== level) continue;
      const m = lm.size + 2;
      if (lm.cx < x0 - m || lm.cx > x1 + m || lm.cy < y0 - m || lm.cy > y1 + m) continue;
      drawLandmark(lm);
    }
    if (!smokeDrawn && (level === volcanoLevel || level === LEVELS - 1)) {
      smokeDrawn = true;
      drawVolcanoSmoke(view);
    }
  }
}

function tileInfo(x, y) {
  const inside = inBounds(x, y);
  const i = inside ? index(x, y) : 0;
  return {
    h: heightAt(x, y),
    color: colorAt(x, y),
    style: inside ? grid.style[i] : Style.HOUSE,
    tunnel: inside && grid.tunnel[i],
    noise: inside ? grid.noise[i] : hash(x, y, 1),
    sx: (x * TILE - camera.x) * camera.zoom + camera.cx,
    sy: (y * TILE - camera.y) * camera.zoom + camera.cy,
  };
}

function fillQuads(quads, color) {
  if (!quads.length) return;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (const q of quads) quad(...q);
  ctx.fill();
}

function drawWalls(tiles, playerInTunnel) {
  const size = TILE * camera.zoom;
  const { cx, cy } = camera;
  // Everything on the façades is batched by colour.
  const batch = { base: [], ledge: [], frame: [], glass: [], tower: [], shine: [], lit: [], balcony: [] };
  const shutters = SHUTTERS.map(() => []);
  for (let k = 0; k < tiles.length; k += 2) {
    const x = tiles[k];
    const y = tiles[k + 1];
    const t = tileInfo(x, y);
    if (t.tunnel && playerInTunnel) continue;
    const [bx0, by0, bx1, by1] = [t.sx, t.sy, t.sx + size, t.sy + size];

    // Only faces turned toward the screen centre are visible.
    const faces = [];
    const face = (nx, ny, ax, ay, bx, by, side) => {
      const hn = heightAt(nx, ny);
      if (hn < t.h) faces.push({ ax, ay, bx, by, hn, side });
    };
    if (by0 > cy) face(x, y - 1, bx0, by0, bx1, by0, false);
    if (by1 < cy) face(x, y + 1, bx1, by1, bx0, by1, false);
    if (bx0 > cx) face(x - 1, y, bx0, by1, bx0, by0, true);
    if (bx1 < cx) face(x + 1, y, bx1, by0, bx1, by1, true);

    for (const f of faces) {
      const point = (u, h) => lift(f.ax + (f.bx - f.ax) * u, f.ay + (f.by - f.ay) * u, h);
      const panel = (u0, u1, h0, h1) => [point(u0, h0), point(u1, h0), point(u1, h1), point(u0, h1)];
      ctx.fillStyle = f.side ? palette.wallSide[t.color] : palette.wallSouth[t.color];
      ctx.beginPath();
      quad(...panel(0, 1, f.hn, t.h));
      ctx.fill();
      if (t.style === Style.GREEN || t.style === Style.VOLCANO) continue;
      batch.base.push(panel(0, 1, f.hn, f.hn + 0.22), panel(0, 1, f.hn, Math.min(t.h, f.hn + 0.7)));
      if (!hasWindows(t.style)) continue;

      batch.ledge.push(panel(0, 1, t.h - 0.14, t.h));
      const tower = t.style === Style.TOWER;
      const shutter = shutters[Math.abs(groupAt(x, y)) % SHUTTERS.length];
      const side = f.side ? 1 : 0;
      for (let floor = 0; floor < Math.floor(t.h - f.hn); floor++) {
        const lo = f.hn + floor + 0.26;
        const hi = lo + 0.52;
        if (floor && !tower) batch.ledge.push(panel(0, 1, lo - 0.28, lo - 0.23));
        WINDOW_SPANS.forEach(([u0, u1], w) => {
          const r = hash(x * 4 + w * 2 + side, y * 16 + floor, 21);
          const pts = panel(u0, u1, lo, hi);
          const lit = r < daylight.lamps * (tower ? 0.3 : 0.45);
          if (lit) {
            batch.lit.push(pts);
            litWindows.push({ pts, h: hi });
          }
          if (tower) {
            if (!lit) batch.tower.push(pts);
            batch.shine.push(panel(u0, u0 + (u1 - u0) * 0.35, lo, hi));
            return;
          }
          batch.frame.push(panel(u0 - 0.02, u1 + 0.02, lo - 0.05, hi + 0.06));
          if (r > 0.86 && !lit) return void shutter.push(pts); // closed
          if (!lit) batch.glass.push(pts);
          const leaf = (u1 - u0) * 0.3;
          shutter.push(panel(u0, u0 + leaf, lo, hi), panel(u1 - leaf, u1, lo, hi));
          if (floor && r > 0.45 && r < 0.62) batch.balcony.push(panel(u0 - 0.05, u1 + 0.05, lo - 0.06, lo + 0.16));
        });
      }
    }
  }
  fillQuads(batch.base, 'rgba(20,10,6,.13)');
  fillQuads(batch.ledge, 'rgba(255,240,214,.3)');
  fillQuads(batch.frame, 'rgba(240,226,198,.55)');
  fillQuads(batch.glass, '#2c3a44');
  fillQuads(batch.tower, '#8fc0dc');
  fillQuads(batch.lit, LIT);
  fillQuads(batch.shine, 'rgba(255,255,255,.28)');
  shutters.forEach((quads, k) => fillQuads(quads, SHUTTERS[k]));
  fillQuads(batch.balcony, '#2a2622');
}

/** Rows of terracotta tiles on some houses, terraces on the others. */
const hasTegole = (x, y) => hash(groupAt(x, y), 0, 31) < 0.34;

/** Lays a texture over some roofs of the same height. */
function textureRoofs(name, roofs) {
  if (!roofs.length) return;
  ctx.beginPath();
  for (const { rx, ry, rs } of roofs) ctx.rect(rx, ry, rs + 0.7, rs + 0.7);
  const { x, y, rx, ry, rs } = roofs[0];
  fillTextured(ctx, name, rx - x * rs, ry - y * rs, rs);
}

function drawRoofs(tiles, playerInTunnel) {
  const size = TILE * camera.zoom;
  const roofs = [];
  for (let k = 0; k < tiles.length; k += 2) {
    const x = tiles[k];
    const y = tiles[k + 1];
    const t = tileInfo(x, y);
    const s = 1 + t.h * PERSPECTIVE;
    const [rx, ry] = lift(t.sx, t.sy, t.h);
    const rs = size * s;
    const ghost = t.tunnel && playerInTunnel;
    const tegole = t.style === Style.HOUSE && hasTegole(x, y);
    roofs.push({ x, y, t, s, rx, ry, rs, ghost, tegole });

    ctx.globalAlpha = ghost ? 0.22 : 1;
    ctx.fillStyle = palette.roof[t.color];
    ctx.fillRect(rx, ry, rs + 0.7, rs + 0.7);
  }
  ctx.globalAlpha = 1;
  if (!screen.lite)
    textureRoofs(
      'roof',
      roofs.filter((r) => !r.ghost),
    );
  textureRoofs(
    'tegole',
    roofs.filter((r) => r.tegole),
  );

  for (const { x, y, t, s, rx, ry, rs, ghost, tegole } of roofs) {
    if (t.style === Style.VOLCANO) continue;
    const u = rs / 32; // roof-local unit
    if (!ghost) shadeFromNeighbours(x, y, t.h, rx, ry, rs);
    if (t.style === Style.GREEN) {
      if (!ghost) drawGreenery(rx, ry, u, t.noise);
      continue;
    }

    // Parapet along the edge of each building block: a pale coping and the shade it casts inside.
    const g = groupAt(x, y);
    const pw = Math.max(1, 2.4 * camera.zoom * s);
    const edges = [groupAt(x, y - 1) !== g, groupAt(x + 1, y) !== g, groupAt(x, y + 1) !== g, groupAt(x - 1, y) !== g];
    const border = (from, w) => {
      if (edges[0]) ctx.fillRect(rx, ry + from, rs, w);
      if (edges[1]) ctx.fillRect(rx + rs - from - w, ry, w, rs);
      if (edges[2]) ctx.fillRect(rx, ry + rs - from - w, rs, w);
      if (edges[3]) ctx.fillRect(rx + from, ry, w, rs);
    };
    ctx.fillStyle = 'rgba(30,16,8,.2)';
    border(pw, pw * 0.8);
    ctx.fillStyle = palette.parapet[t.color];
    border(0, pw);
    ctx.fillStyle = 'rgba(255,246,226,.35)';
    border(0, pw * 0.45);

    if (t.style === Style.HOUSE) {
      if (!tegole) drawRooftop(rx, ry, u, t, x, y);
      else if (t.noise < 0.09) drawChimneyPot(rx, ry, u, t);
    } else if (t.style === Style.SHED) drawShedRoof(rx, ry, rs, u);
    else if (t.style === Style.TOWER) {
      ctx.strokeStyle = 'rgba(255,255,255,.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(rx + rs / 2, ry);
      ctx.lineTo(rx + rs / 2, ry + rs);
      ctx.moveTo(rx, ry + rs / 2);
      ctx.lineTo(rx + rs, ry + rs / 2);
      ctx.stroke();
    }
  }
}

/** Shade cast on a roof by taller neighbours standing between it and the sun. */
function shadeFromNeighbours(x, y, h, rx, ry, rs) {
  const { x: dx, y: dy, alpha } = daylight.shadow;
  if (alpha <= 0) return;
  ctx.fillStyle = `rgba(16,12,30,${alpha})`;
  const reach = (nx, ny, d) => rs * clamp(((heightAt(nx, ny) - h) * Math.abs(d)) / TILE, 0, 1);
  const w = reach(x - Math.sign(dx), y, dx);
  if (w > 0) ctx.fillRect(dx > 0 ? rx : rx + rs - w, ry, w, rs);
  const d = reach(x, y + 1, dy);
  if (d > 0) ctx.fillRect(dx > 0 ? rx + w : rx, ry + rs - d, rs - w, d);
}

function drawChimneyPot(rx, ry, u, t) {
  ctx.fillStyle = 'rgba(30,16,8,.3)';
  ctx.fillRect(rx + 12 * u, ry + 9 * u, 9 * u, 8 * u);
  ctx.fillStyle = palette.wallSide[t.color];
  ctx.fillRect(rx + 10 * u, ry + 10 * u, 8 * u, 8 * u);
  ctx.fillStyle = '#2b2320';
  ctx.fillRect(rx + 12 * u, ry + 12 * u, 4 * u, 4 * u);
}

function drawGreenery(rx, ry, u, r) {
  if (r < 0.45) {
    ctx.fillStyle = r < 0.2 ? '#3d6a2c' : '#6a9a46';
    disc(rx + (8 + r * 30) * u, ry + (10 + r * 25) * u, (5 + r * 8) * u);
  }
  if (r > 0.85) {
    // a little villa on the hill
    ctx.fillStyle = '#e9dcc0';
    ctx.fillRect(rx + 6 * u, ry + 6 * u, 16 * u, 12 * u);
    ctx.fillStyle = '#b8563a';
    ctx.fillRect(rx + 6 * u, ry + 6 * u, 16 * u, 3 * u);
  }
}

/** Neapolitan rooftops: stairwells, water tanks, dishes, laundry, plants. */
function drawRooftop(rx, ry, u, t, x, y) {
  const r = t.noise;
  if (r < 0.07) {
    ctx.fillStyle = palette.wallSouth[t.color];
    ctx.fillRect(rx + 8 * u, ry + 9 * u, 7 * u, 7 * u);
    ctx.fillStyle = '#3a3530';
    ctx.fillRect(rx + 9.5 * u, ry + 10.5 * u, 4 * u, 4 * u);
  } else if (r < 0.13) {
    ctx.fillStyle = '#d8d8d4';
    ctx.fillRect(rx + 14 * u, ry + 6 * u, 11 * u, 8 * u);
    ctx.fillStyle = '#9a9a96';
    disc(rx + 19.5 * u, ry + 10 * u, 3 * u);
  } else if (r < 0.17) {
    ctx.fillStyle = '#eeeeea';
    disc(rx + 20 * u, ry + 20 * u, 4.5 * u);
    ctx.fillStyle = '#aaa';
    disc(rx + 20 * u, ry + 20 * u, 1.4 * u);
  } else if (r < 0.21) {
    ctx.fillStyle = '#8a8f94';
    disc(rx + 11 * u, ry + 20 * u, 5.5 * u);
    ctx.fillStyle = '#a3a8ad';
    disc(rx + 10 * u, ry + 19 * u, 3.5 * u);
  } else if (r < 0.27) {
    ctx.strokeStyle = 'rgba(60,50,40,.6)';
    ctx.lineWidth = Math.max(1, 0.8 * u);
    ctx.beginPath();
    ctx.moveTo(rx + 4 * u, ry + 11 * u);
    ctx.lineTo(rx + 28 * u, ry + 11 * u);
    ctx.moveTo(rx + 4 * u, ry + 21 * u);
    ctx.lineTo(rx + 28 * u, ry + 21 * u);
    ctx.stroke();
    for (let j = 0; j < 4; j++) {
      ctx.fillStyle = LAUNDRY[(j + x + y) % 6];
      ctx.fillRect(rx + (6 + j * 5.5) * u, ry + 11 * u, 4 * u, 5 * u);
      ctx.fillStyle = LAUNDRY[(j * 2 + x) % 6];
      ctx.fillRect(rx + (7 + j * 5.5) * u, ry + 21 * u, 4 * u, 4 * u);
    }
  } else if (r < 0.31) {
    ctx.fillStyle = '#3e7a37';
    for (let j = 0; j < 4; j++) disc(rx + (6 + j * 7) * u, ry + 26 * u, 2.6 * u);
    ctx.fillStyle = '#b2563a';
    ctx.fillRect(rx + 4 * u, ry + 28 * u, 26 * u, 2 * u);
  }
}

function drawShedRoof(rx, ry, rs, u) {
  for (let j = 0; j < 4; j++) {
    ctx.fillStyle = j % 2 ? 'rgba(0,0,0,.14)' : 'rgba(255,255,255,.1)';
    ctx.fillRect(rx + j * 8 * u, ry, 8 * u, rs);
  }
  ctx.fillStyle = '#a9c2cc';
  ctx.fillRect(rx + 2 * u, ry + 5 * u, 3 * u, 22 * u);
  ctx.fillRect(rx + 18 * u, ry + 5 * u, 3 * u, 22 * u);
}

function drawVolcanoSmoke({ x0, y0, x1, y1 }) {
  const [vx, vy] = VESUVIUS.center;
  if (vx < x0 - 16 || vx > x1 + 16 || vy < y0 - 16 || vy > y1 + 16) return;
  for (let j = 0; j < 7; j++) {
    const ph = (time.t * 0.12 + j / 7) % 1;
    const [sx, sy, s] = project((vx + 0.5 + ph * 5) * TILE, (vy - ph * 7) * TILE, 7 + ph * 3);
    ctx.fillStyle = `rgba(225,225,220,${0.45 * (1 - ph)})`;
    disc(sx, sy, (10 + ph * 30) * camera.zoom * s);
  }
}
