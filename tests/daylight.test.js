import test from 'node:test';
import assert from 'node:assert/strict';
import { daylightAt } from '../src/render/daylight.js';

test('di giorno: luce piena, lampioni spenti, ombre a terra', () => {
  const noon = daylightAt(0.39);
  assert.deepEqual(noon.ambient, [255, 255, 255]);
  assert.equal(noon.lamps, 0);
  assert.ok(noon.shadow.alpha > 0.3);
});

test('le ombre vanno da ovest (mattina) a est (sera)', () => {
  assert.ok(daylightAt(0.05).shadow.x < 0);
  assert.ok(daylightAt(0.7).shadow.x > 0);
});

test('di notte: lampioni accesi, niente ombre del sole, ma si vede ancora', () => {
  const night = daylightAt(1);
  assert.equal(night.lamps, 1);
  assert.equal(night.shadow.alpha, 0);
  assert.ok(Math.min(...night.ambient) > 80);
});

test('la luce cambia senza scatti durante la giornata', () => {
  for (let p = 0; p < 1; p += 0.01) {
    const a = daylightAt(p);
    const b = daylightAt(p + 0.01);
    a.ambient.forEach((v, k) => assert.ok(Math.abs(v - b.ambient[k]) < 20));
  }
});
