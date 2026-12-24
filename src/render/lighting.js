// Sunset and night. A half-resolution light map (ambient colour + lamps, headlights and windows)
// is multiplied over the finished scene. During the day it costs nothing.

import { TAU } from '../core/math.js';
import { LANDMARKS, TILE } from '../data/city.js';
import { heightAt, isRaised } from '../world/map.js';
import { lamps } from '../world/streetscape.js';
import { litWindows } from './buildings.js';
import { camera, isVisible, lift, PERSPECTIVE, toScreen } from './camera.js';
import { ctx, screen } from './canvas.js';
import { daylight } from './daylight.js';
import { LAMP_HEIGHT, lampHead } from './shadows.js';
import { makeCanvas } from './textures.js';

const RESOLUTION = 0.5;
const MAX_FLOORS = 12;
const map = makeCanvas(1, 1, () => {});
const light = map.getContext('2d');

/** A round pool of light, brighter in the middle. */
const pool = (rgb) =>
  makeCanvas(128, 128, (g) => {
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, `rgba(${rgb},.95)`);
    grad.addColorStop(0.35, `rgba(${rgb},.5)`);
    grad.addColorStop(0.7, `rgba(${rgb},.14)`);
    grad.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  });
const WARM = pool('255,186,104');
const WHITE = pool('255,244,214');
const RED = pool('255,40,24');

/** Headlight beam pointing right, from the left edge. */
const BEAM = makeCanvas(160, 96, (g) => {
  g.filter = 'blur(5px)'; // ignored where unsupported: the beam just has crisper edges
  const grad = g.createRadialGradient(8, 48, 0, 8, 48, 150);
  grad.addColorStop(0, 'rgba(255,240,200,.95)');
  grad.addColorStop(0.5, 'rgba(255,236,190,.4)');
  grad.addColorStop(1, 'rgba(255,236,190,0)');
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(8, 40);
  g.arc(8, 48, 150, -0.27, 0.27);
  g.lineTo(8, 56);
  g.fill();
});

function glow(sprite, x, y, r) {
  light.drawImage(sprite, x - r, y - r, 2 * r, 2 * r);
}

const DOMES = LANDMARKS.filter((l) => l.style === 'dome');

/** Is a screen point at height h covered by a taller building? Walks up the line of sight. */
function hidden([sx, sy], h) {
  for (const d of DOMES) {
    const [x, y] = lift(...toScreen(d.cx * TILE, d.cy * TILE), d.height);
    const r = d.radius * TILE * camera.zoom * (1 + d.height * PERSPECTIVE);
    if (Math.hypot(sx - x, sy - y) < r) return true;
  }
  for (let up = h + 0.5; up < MAX_FLOORS; up += 0.5) {
    const k = camera.zoom * (1 + up * PERSPECTIVE);
    const x = Math.floor((camera.x + (sx - camera.cx) / k) / TILE);
    const y = Math.floor((camera.y + (sy - camera.cy) / k) / TILE);
    if (isRaised(x, y) && heightAt(x, y) >= up) return true;
  }
  return false;
}

export function drawLighting({ x0, y0, x1, y1 }, { headlights, shops, player }) {
  const [r, g, b] = daylight.ambient;
  if (r + g + b === 765) return;
  const w = Math.ceil(screen.w * RESOLUTION);
  const h = Math.ceil(screen.h * RESOLUTION);
  if (map.width !== w || map.height !== h) Object.assign(map, { width: w, height: h });
  const ambient = `rgb(${r},${g},${b})`;
  light.setTransform(1, 0, 0, 1, 0, 0);
  light.globalCompositeOperation = 'source-over';
  light.globalAlpha = 1;
  light.fillStyle = ambient;
  light.fillRect(0, 0, w, h);

  if (daylight.lamps > 0) {
    light.setTransform(RESOLUTION, 0, 0, RESOLUTION, 0, 0);
    drawGroundLights(headlights, shops, player);
    drawDarkRoofs(x0, y0, x1, y1, ambient);
    drawWindowLights();
  }

  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(map, 0, 0, w / RESOLUTION, h / RESOLUTION);
  ctx.restore();
  if (daylight.lamps > 0) drawHalos();
}

function drawGroundLights(headlights, shops, player) {
  const z = camera.zoom;
  light.globalCompositeOperation = 'lighter';
  light.globalAlpha = daylight.lamps * 0.85;
  for (const l of lamps) if (isVisible(l.x, l.y, 150)) glow(WARM, ...toScreen(...lampHead(l)), 92 * z);
  for (const s of shops) if (isVisible(...s.pos, 150)) glow(WHITE, ...toScreen(...s.pos), 80 * z);
  // A faint light always follows Gennaro, so he never gets lost in the dark.
  light.globalAlpha = daylight.lamps * 0.4;
  glow(WHITE, ...toScreen(player.x, player.y), 80 * z);

  for (const v of headlights) {
    if (!isVisible(v.x, v.y, 200)) continue;
    const [sx, sy] = toScreen(v.x, v.y);
    light.save();
    light.translate(sx, sy);
    light.rotate(v.a);
    light.scale(z, z);
    light.globalAlpha = daylight.lamps * 0.9;
    light.drawImage(BEAM, 8, -48);
    light.globalAlpha = daylight.lamps * 0.6;
    glow(RED, -20, 0, 18);
    light.restore();
  }
}

/** The pools of light stay on the street: roofs above them keep most of the night. */
function drawDarkRoofs(x0, y0, x1, y1, ambient) {
  light.globalCompositeOperation = 'source-over';
  light.globalAlpha = 0.7 * daylight.lamps;
  light.fillStyle = ambient;
  light.beginPath();
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      if (!isRaised(x, y)) continue;
      const h = heightAt(x, y);
      const [sx, sy] = toScreen(x * TILE, y * TILE);
      const [rx, ry] = lift(sx, sy, h);
      const s = TILE * camera.zoom * (1 + h * PERSPECTIVE);
      light.rect(rx, ry, s, s);
    }
  light.fill();
}

function drawWindowLights() {
  light.globalAlpha = 1;
  light.fillStyle = '#fff2d0';
  light.beginPath();
  for (const { pts, h } of litWindows) {
    const mid = [(pts[0][0] + pts[2][0]) / 2, (pts[0][1] + pts[2][1]) / 2];
    if (hidden(mid, h)) continue;
    pts.forEach(([x, y], k) => (k ? light.lineTo(x, y) : light.moveTo(x, y)));
    light.closePath();
  }
  light.fill();
}

/** A bright halo around each lamp that is not behind a building. */
function drawHalos() {
  const z = camera.zoom;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = daylight.lamps * 0.55;
  for (const l of lamps) {
    if (!isVisible(l.x, l.y)) continue;
    const head = lift(...toScreen(...lampHead(l)), LAMP_HEIGHT);
    if (hidden(head, LAMP_HEIGHT)) continue;
    const r = 13 * z;
    ctx.drawImage(WARM, head[0] - r, head[1] - r, 2 * r, 2 * r);
  }
  ctx.restore();
}

const vignette = makeCanvas(256, 256, (g) => {
  const grad = g.createRadialGradient(128, 128, 84, 128, 128, 182);
  grad.addColorStop(0, 'rgba(14,8,20,0)');
  grad.addColorStop(1, 'rgba(14,8,20,.42)');
  g.fillStyle = grad;
  g.arc(128, 128, 200, 0, TAU);
  g.fill();
});
export const drawVignette = () => ctx.drawImage(vignette, 0, 0, screen.w, screen.h);
