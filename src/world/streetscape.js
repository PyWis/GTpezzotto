// Street furniture derived once from the map: lamps, zebra crossings, distance from the shore.

import { MAP_H, MAP_W, PLAZAS, ROADS, TILE } from '../data/city.js';
import { grid, inBounds, index, tileAt } from './map.js';
import { Tile } from './tiles.js';

/** Zebra crossings: 1 = across a horizontal road, 2 = across a vertical one. */
export const crossing = new Uint8Array(MAP_W * MAP_H);
/** How many tiles from the coast each sea tile is (capped). */
export const shoreDistance = new Uint8Array(MAP_W * MAP_H);
export const MAX_SHORE = 9;
/** Street lamps: world position, and the direction their arm points to. */
export const lamps = [];

const isStreet = (x, y) => {
  if (!inBounds(x, y)) return false;
  const i = index(x, y);
  return grid.tile[i] === Tile.ROAD && !grid.highway[i] && !grid.tunnel[i] && ROADS[grid.road[i]].kind !== 'vicolo';
};
const isPavement = (x, y) => tileAt(x, y) === Tile.SIDEWALK;

/** Looks for the stretches of road between two pavements that open onto a junction. */
function markCrossings(flag, width, height, at) {
  const street = (u, v) => isStreet(...at(u, v));
  const pavement = (u, v) => isPavement(...at(u, v));
  for (let u = 3; u < width - 3; u++)
    for (let v = 1; v < height - 1; v++) {
      if (!street(u, v) || street(u, v - 1)) continue;
      let end = v;
      while (end < height && street(u, end)) end++;
      const span = end - v;
      const corridor = (c) => pavement(c, v - 1) && pavement(c, end) && street(c, v) && street(c, end - 1);
      if (span < 2 || span > 4) continue;
      for (const dir of [-1, 1]) {
        if (!street(u + dir, v - 1) && !street(u + dir, end)) continue; // no junction on this side
        if (!street(u + dir, v) || ![0, 1, 2, 3].every((k) => corridor(u - dir * k))) continue;
        for (let w = v; w < end; w++) crossing[index(...at(u, w))] = flag;
      }
    }
}

function measureShore() {
  let frontier = [];
  for (let y = 0; y < MAP_H; y++)
    for (let x = 0; x < MAP_W; x++) {
      const i = index(x, y);
      const t = grid.tile[i];
      if (t !== Tile.SEA && t !== Tile.ROCK) frontier.push([x, y]);
      else shoreDistance[i] = MAX_SHORE;
    }
  for (let d = 1; d < MAX_SHORE; d++) {
    const next = [];
    for (const [x, y] of frontier)
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        if (!inBounds(x + dx, y + dy) || shoreDistance[index(x + dx, y + dy)] !== MAX_SHORE) continue;
        shoreDistance[index(x + dx, y + dy)] = d;
        next.push([x + dx, y + dy]);
      }
    frontier = next;
  }
}

const LAMP_EVERY = 7; // tiles
function placeLamps() {
  const add = (x, y, dx, dy) => lamps.push({ x: (x + 0.5) * TILE, y: (y + 0.5) * TILE, dx, dy });
  for (let y = 0; y < MAP_H; y++)
    for (let x = 0; x < MAP_W; x++) {
      const i = index(x, y);
      const mask = grid.curb[i];
      const t = grid.tile[i];
      // On the pavement, leaning over the road; staggered between the two sides.
      if (mask === 1 && x % LAMP_EVERY === 0) add(x, y - 0.3, 0, -1);
      else if (mask === 4 && x % LAMP_EVERY === 3) add(x, y + 0.3, 0, 1);
      else if (mask === 2 && y % LAMP_EVERY === 0) add(x + 0.3, y, 1, 0);
      else if (mask === 8 && y % LAMP_EVERY === 3) add(x - 0.3, y, -1, 0);
      else if (t === Tile.PLAZA && !mask && !PLAZAS[grid.plaza[i]].parking && x % 8 === 4 && y % 8 === 4)
        add(x, y, 0, 0);
      else if (t === Tile.ROAD && ROADS[grid.road[i]].kind === 'vicolo' && !grid.tunnel[i]) {
        // Lanterns on the walls of the vicoli.
        if (x % 6 === 0 && tileAt(x, y - 1) === Tile.BUILDING) add(x, y - 0.45, 0, 1);
        else if (y % 6 === 0 && tileAt(x - 1, y) === Tile.BUILDING) add(x - 0.45, y, 1, 0);
      }
    }
}

markCrossings(1, MAP_W, MAP_H, (u, v) => [u, v]);
markCrossings(2, MAP_H, MAP_W, (u, v) => [v, u]);
measureShore();
placeLamps();
