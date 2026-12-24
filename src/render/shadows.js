// Shadows cast on the ground by the sun, and the street lamps that take over at night.

import { TAU } from '../core/math.js';
import { TILE } from '../data/city.js';
import { heightAt, isRaised } from '../world/map.js';
import { lamps } from '../world/streetscape.js';
import { trees } from '../world/trees.js';
import { camera, isVisible, project, toScreen } from './camera.js';
import { ctx, disc, line } from './canvas.js';
import { daylight } from './daylight.js';

const MARGIN = 4; // tiles: buildings just off screen still cast their shadow into view
export const LAMP_HEIGHT = 1.1;
const LAMP_ARM = 9; // px

/** One path for all the shadows, so that overlapping ones don't add up. */
export function drawCastShadows({ x0, y0, x1, y1 }) {
  const { x: ux, y: uy, alpha } = daylight.shadow;
  if (alpha <= 0) return;
  const z = camera.zoom;
  const size = TILE * z;
  const east = ux >= 0;
  const toward = east ? 1 : -1;
  ctx.fillStyle = `rgba(16,12,34,${alpha})`;
  ctx.beginPath();
  for (let y = y0; y <= y1 + MARGIN; y++)
    for (let x = x0 - MARGIN; x <= x1 + MARGIN; x++) {
      if (!isRaised(x, y)) continue;
      const h = heightAt(x, y);
      // Tiles hidden behind others at least as tall add nothing.
      if (heightAt(x + toward, y) >= h && heightAt(x, y - 1) >= h && heightAt(x + toward, y - 1) >= h) continue;
      const [sx, sy] = toScreen(x * TILE, y * TILE);
      const dx = ux * h * z;
      const dy = uy * h * z;
      const back = east ? sx : sx + size; // the side facing the sun
      const front = east ? sx + size : sx;
      ctx.moveTo(back, sy + size);
      ctx.lineTo(back, sy);
      ctx.lineTo(back + dx, sy + dy);
      ctx.lineTo(front + dx, sy + dy);
      ctx.lineTo(front + dx, sy + size + dy);
      ctx.lineTo(front, sy + size);
      ctx.closePath();
    }
  for (const t of trees) {
    if (!isVisible(t.x, t.y, 90)) continue;
    const h = t.palm ? 2.2 : 1.5;
    const [sx, sy] = toScreen(t.x + ux * h, t.y + uy * h);
    const r = (t.palm ? 10 : 11) * z * t.scale;
    ctx.moveTo(sx + r, sy);
    ctx.arc(sx, sy, r, 0, TAU, !east); // same winding as the buildings
  }
  ctx.fill();
}

export const lampHead = (l) => [l.x + l.dx * LAMP_ARM, l.y + l.dy * LAMP_ARM];

export function drawLamps() {
  const z = camera.zoom;
  for (const l of lamps) {
    if (!isVisible(l.x, l.y)) continue;
    const base = toScreen(l.x, l.y);
    const top = project(l.x, l.y, LAMP_HEIGHT);
    const head = project(...lampHead(l), LAMP_HEIGHT);
    ctx.fillStyle = '#26282b';
    disc(base[0], base[1], 2 * z);
    ctx.strokeStyle = '#33363a';
    ctx.lineWidth = 1.6 * z;
    line(base[0], base[1], top[0], top[1]);
    line(top[0], top[1], head[0], head[1]);
    ctx.fillStyle = '#33363a';
    disc(head[0], head[1], 3.4 * z);
    ctx.fillStyle = daylight.lamps > 0.1 ? '#fff0b8' : '#d9dcd6';
    disc(head[0], head[1], 2.2 * z);
  }
}
