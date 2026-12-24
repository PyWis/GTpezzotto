// The light of the day: a game day runs from early morning to night. Pure maths, no drawing.

import { clamp, lerp } from '../core/math.js';

/** [day progress, r, g, b]: what the scene is multiplied by. */
const AMBIENT = [
  [0, 255, 226, 198],
  [0.07, 255, 250, 242],
  [0.14, 255, 255, 255],
  [0.56, 255, 255, 255],
  [0.68, 255, 212, 160],
  [0.76, 204, 146, 158],
  [0.84, 108, 110, 164],
  [1, 92, 98, 156],
];
const SUNSET = 0.78; // the sun is gone: no more cast shadows

/**
 * @param {number} progress 0 = the day starts, 1 = it ends
 * @returns ambient colour, how lit the street lamps are (0-1) and the shadow cast by one floor (world px)
 */
export function daylightAt(progress) {
  const p = clamp(progress, 0, 1);
  let k = 1;
  while (k < AMBIENT.length - 1 && AMBIENT[k][0] < p) k++;
  const a = AMBIENT[k - 1];
  const b = AMBIENT[k];
  const t = clamp((p - a[0]) / (b[0] - a[0]), 0, 1);
  const ambient = [1, 2, 3].map((c) => Math.round(lerp(a[c], b[c], t)));

  // Sun from east to west through the south: shadows sweep from west to east, always leaning north.
  const arc = clamp(p / SUNSET, 0, 1) * 2 - 1;
  return {
    ambient,
    lamps: clamp((p - 0.68) / 0.12, 0, 1),
    shadow: { x: 9.5 * arc, y: -4 - 2 * (1 - Math.abs(arc)), alpha: 0.32 * clamp((SUNSET - p) / 0.1, 0, 1) },
  };
}

/** The light of the current frame. */
export const daylight = daylightAt(0.3);
export const setDaylight = (progress) => Object.assign(daylight, daylightAt(progress));
