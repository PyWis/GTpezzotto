import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Career, splitPizzas, orderValue, DELIVERY_RANGE } from '../src/game/career.js';
import { MENU, PIZZERIAS, RULES, SURNAMES } from '../src/data/pizza.js';

/** Seeded RNG (mulberry32) so every run is reproducible. */
function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCareer({ rng = seeded(1), rules = {}, addressCalls = [], blessed = false, vips = [], myths = {} } = {}) {
  const pizzerias = PIZZERIAS.map((p, i) => ({ ...p, pos: [i * 1000, 0] }));
  let n = 0;
  const findAddress = (r, avoid, options) => {
    addressCalls.push(options);
    return { x: 5000 + 500 * n++, y: 3000, label: `Via Test ${n}` };
  };
  const events = [];
  const career = new Career({
    pizzerias,
    menu: MENU,
    surnames: SURNAMES,
    rules: { ...RULES, stage: null, ...rules }, // lo stage ha i suoi test
    findAddress,
    stadium: STADIUM,
    vips,
    myths,
    blessed,
    rng,
    onEvent: (e) => events.push(e),
  });
  return { career, events };
}

const STADIUM = { x: 77777, y: 4444, label: 'Stadio, centrocampo' };
const far = { x: -1e6, y: -1e6, speed: 0 };
const at = ([x, y]) => ({ x, y, speed: 0 });
const types = (events) => events.map((e) => e.type);
const ofType = (events, type) => events.filter((e) => e.type === type);

/** Passes `seconds` one second at a time, with Gennaro at `where`. */
function wait(career, seconds, where = far) {
  for (let t = 0; t < seconds; t++) career.update(1, where);
}

function hire(career) {
  const id = career.openings[0];
  assert.ok(career.hire(id));
  return career.pizzeria(id);
}

function deliverAll(career, order) {
  for (const stop of order.stops) career.update(1, at([stop.address.x, stop.address.y]));
}

// ------------------------------------------------------------------ hiring

test('chi assume è segreto: bisogna chiedere in pizzeria, e 2 su 5 dicono sì', () => {
  for (let seed = 1; seed < 30; seed++) {
    const { career } = makeCareer({ rng: seeded(seed) });
    assert.ok(PIZZERIAS.every((p) => career.standingWith(p.id) === 'unknown'));
    const answers = PIZZERIAS.map((p) => career.ask(p.id));
    assert.equal(answers.filter((a) => a === 'hiring').length, 2);
    assert.equal(answers.filter((a) => a === 'notHiring').length, 3);
    const no = PIZZERIAS.find((p, i) => answers[i] === 'notHiring');
    assert.equal(career.hire(no.id), false);
  }
});

test('ogni giorno cambia chi assume, e le risposte vanno richieste', () => {
  const { career } = makeCareer({ rng: seeded(7), rules: { livingCost: [0, 0] } });
  career.ask(PIZZERIAS[0].id);
  const seen = new Set();
  for (let d = 0; d < 10; d++) {
    seen.add(career.openings.join());
    wait(career, RULES.dayLength);
    assert.equal(career.standingWith(PIZZERIAS[0].id), 'unknown');
  }
  assert.ok(seen.size > 1);
});

test('chi se ne va non viene riassunto per 10 giorni, poi potrebbe', () => {
  const { career, events } = makeCareer({ rng: seeded(3), rules: { livingCost: [0, 0] } });
  const shop = hire(career);
  career.quit();
  assert.equal(ofType(events, 'quit')[0].rehireDay, 11);
  let reopened = null;
  for (let day = 1; day <= 40; day++) {
    assert.equal(career.day, day);
    if (day < 11) {
      assert.equal(career.standingWith(shop.id), 'banned');
      assert.ok(!career.openings.includes(shop.id));
      assert.equal(career.hire(shop.id), false);
    } else if (career.openings.includes(shop.id)) {
      reopened = day;
      break;
    }
    wait(career, RULES.dayLength);
  }
  assert.ok(reopened >= 11, `riassume dal giorno ${reopened}`);
  assert.ok(career.hire(shop.id));
});

// ------------------------------------------------------------------ orders

test('ogni consegna ha 3-7 pizze per 3 famiglie, massimo 4 a testa', () => {
  for (let total = 3; total <= 7; total++)
    for (let seed = 1; seed < 50; seed++) {
      const counts = splitPizzas(total, 3, 4, seeded(seed));
      assert.equal(
        counts.reduce((a, b) => a + b),
        total,
      );
      assert.ok(counts.every((c) => c >= 1 && c <= 4));
    }
  const { career } = makeCareer();
  hire(career);
  career.update(0, far);
  const [order] = career.activeOrders;
  assert.ok(order.pizzaCount >= 3 && order.pizzaCount <= 7);
  assert.equal(order.stops.length, 3);
  assert.ok(order.stops.every((s) => s.pizzas.length <= 4 && s.pizzas.every((p) => MENU.includes(p))));
});

test('lontano dalla pizzeria arriva un ordine ogni 2:30', () => {
  const { career, events } = makeCareer({ rules: { firingChancePerPizza: 0 } });
  hire(career);
  wait(career, 1199);
  const created = ofType(events, 'orderCreated').map((e) => e.order.createdAt);
  assert.deepEqual(created, [1, 151, 301, 451, 601, 751, 901, 1051]);
});

test('tornando in pizzeria dopo le consegne, il nuovo ordine arriva dopo 5-15 secondi', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const { career, events } = makeCareer({ rng: seeded(seed) });
    const shop = hire(career);
    career.update(0.1, at(shop.pos)); // primo ordine, ritirato subito
    deliverAll(career, career.activeOrders[0]);
    assert.equal(career.activeOrders.length, 0);
    const back = career.time;
    career.update(0.1, at(shop.pos));
    const early = ofType(events, 'earlyOrder');
    assert.equal(early.length, 1);
    assert.ok(early[0].in >= 5 && early[0].in <= 15, `tra ${early[0].in}s`);
    wait(career, 20, at(shop.pos));
    const second = ofType(events, 'orderCreated')[1].order;
    const delay = second.createdAt - back;
    assert.ok(delay >= 5 && delay <= 16, `nuovo ordine dopo ${delay}s`);
    assert.ok(second.pickedUp, 'ritirato perché Gennaro è già in pizzeria');
  }
});

test('senza ritiro in pizzeria non si consegna, e bisogna rallentare', () => {
  const { career } = makeCareer();
  const shop = hire(career);
  career.update(0.1, far);
  const [order] = career.activeOrders;
  const door = order.stops[0].address;
  career.update(1, at([door.x, door.y]));
  assert.equal(order.stops[0].delivered, false);
  career.update(1, at(shop.pos));
  career.update(1, { x: door.x, y: door.y + DELIVERY_RANGE / 2, speed: 300 });
  assert.equal(order.stops[0].delivered, false);
  career.update(1, { x: door.x, y: door.y, speed: 20 });
  assert.equal(order.stops[0].delivered, true);
});

// ------------------------------------------------------------------ money

test('paga: fisso + 10% del consegnato + mance entro 40 secondi', () => {
  const { career } = makeCareer();
  const shop = hire(career);
  career.update(0.1, at(shop.pos));
  const [order] = career.activeOrders;
  for (const stop of order.stops) career.update(5, at([stop.address.x, stop.address.y]));

  assert.equal(order.state, 'done');
  const value = order.stops.reduce((a, s) => a + orderValue(s), 0);
  const tips = order.stops.reduce((a, s) => a + s.tip, 0);
  for (const s of order.stops) {
    const v = orderValue(s);
    assert.ok(s.tip >= v * 0.05 - 0.01 && s.tip <= v * 0.2 + 0.01, `mancia ${s.tip} su ${v}`);
  }
  assert.equal(order.pay.base, RULES.basePay);
  assert.ok(Math.abs(order.pay.commission - value * 0.1) < 0.01);
  assert.ok(Math.abs(order.pay.total - (RULES.basePay + value * 0.1 + tips)) < 0.02);
  assert.equal(career.wallet, order.pay.total);
});

test('la mancia si calcola su ogni singola consegna: i 40 secondi ripartono dopo ogni famiglia', () => {
  const { career } = makeCareer({ rules: { pizzasPerOrder: [3, 3] } });
  const shop = hire(career);
  career.update(0.1, at(shop.pos));
  const [order] = career.activeOrders;
  const [a, b, c] = order.stops;
  career.update(35, far);
  career.update(1, at([a.address.x, a.address.y])); // 36 s dal ritiro
  career.update(35, far);
  career.update(1, at([b.address.x, b.address.y])); // 36 s dalla prima, 72 s dal ritiro
  career.update(45, far);
  career.update(1, at([c.address.x, c.address.y])); // 46 s dalla seconda
  assert.ok(a.tip > 0 && b.tip > 0, 'mancia per le prime due famiglie');
  assert.equal(c.tip, 0, 'la terza è arrivata dopo più di 40 secondi');
  assert.equal(order.state, 'done');
});

test('niente mancia dopo 40 secondi', () => {
  const { career } = makeCareer();
  const shop = hire(career);
  career.update(0.1, at(shop.pos));
  career.update(41, at(shop.pos));
  const [order] = career.activeOrders;
  const stop = order.stops[0];
  career.update(1, at([stop.address.x, stop.address.y]));
  assert.ok(stop.delivered);
  assert.equal(stop.tip, 0);
});

test('il fisso si paga solo se qualcosa è stato consegnato', () => {
  const { career } = makeCareer({ rules: { firingChancePerPizza: 0 } });
  const shop = hire(career);
  career.update(0.1, at(shop.pos));
  career.update(181, far);
  const [closed] = career.ledger.orders;
  assert.equal(closed.state, 'failed');
  assert.deepEqual([closed.pay.base, closed.pay.total], [0, 0]);
  assert.equal(career.wallet, 0);

  // Una sola famiglia servita: il fisso c'è.
  const order = career.activeOrders[0] ?? (career.update(150, far), career.activeOrders[0]);
  career.update(1, at(shop.pos));
  career.update(1, at([order.stops[0].address.x, order.stops[0].address.y]));
  career.update(200, far);
  assert.equal(order.pay.base, RULES.basePay);
});

test('pizze non consegnate: 5% a pizza di essere licenziato', () => {
  let fired = 0;
  for (let seed = 1; seed <= 400; seed++) {
    const { career, events } = makeCareer({ rng: seeded(seed) });
    const shop = hire(career);
    career.update(0.1, far);
    career.update(181, far);
    if (career.status !== 'unemployed') continue;
    fired++;
    assert.ok(types(events).includes('fired'));
    assert.equal(career.standingWith(shop.id), 'banned');
  }
  // P(licenziato) con 3-7 pizze perse ≈ 14-30%.
  assert.equal(RULES.firingChancePerPizza, 0.05);
  assert.ok(fired > 50 && fired < 130, `licenziato ${fired} volte su 400`);
});

test('ogni giorno Gennaro spende 100-200€ per vivere', () => {
  const { career, events } = makeCareer({ rng: seeded(5), rules: { maxDaysInRed: 99 } });
  career.wallet = 1000;
  wait(career, RULES.dayLength * 5);
  const days = ofType(events, 'dayEnded');
  assert.equal(days.length, 5);
  for (const d of days) assert.ok(d.living >= 100 && d.living <= 200, `spesa ${d.living}`);
  const spent = days.reduce((a, d) => a + d.living, 0);
  assert.ok(Math.abs(career.wallet - (1000 - spent)) < 0.01);
});

test('3 giorni di fila sotto zero: game over; tornare in positivo azzera il conto', () => {
  const { career, events } = makeCareer({ rng: seeded(9) });
  wait(career, RULES.dayLength * 2);
  assert.equal(career.daysInRed, 2);
  career.wallet += 1000; // un colpo di fortuna
  wait(career, RULES.dayLength);
  assert.equal(career.daysInRed, 0);
  assert.equal(career.status, 'unemployed');

  career.wallet = -1;
  wait(career, RULES.dayLength * 3);
  assert.equal(career.status, 'broke');
  assert.equal(ofType(events, 'gameOver').length, 1);
  assert.equal(ofType(events, 'gameOver')[0].reason, 'broke');
  wait(career, RULES.dayLength * 2);
  assert.equal(ofType(events, 'dayEnded').length, 6, 'il tempo si ferma col game over');
});

// ------------------------------------------------------------------ side jobs

test('le altre pizzerie hanno una consegna extra una volta su quattro', () => {
  let yes = 0;
  const tries = 400;
  for (let seed = 1; seed <= tries; seed++) {
    const { career } = makeCareer({ rng: seeded(seed) });
    if (career.askSideJob(PIZZERIAS[0].id)) yes++;
    assert.equal(career.canAskSideJob(PIZZERIAS[0].id), false, 'non si può richiedere subito');
  }
  assert.ok(yes > tries * 0.17 && yes < tries * 0.33, `${yes} sì su ${tries}`);
});

test('consegna extra: una famiglia, 5 pizze, ad almeno metà mappa; non fa licenziare', () => {
  const addressCalls = [];
  const { career } = makeCareer({ addressCalls, rules: { firingChancePerPizza: 1 } });
  const shop = hire(career);
  career.job.nextOrderAt = Infinity; // solo la consegna extra, niente ordini del datore di lavoro
  const other = PIZZERIAS.find((p) => p.id !== shop.id);
  assert.equal(career.canAskSideJob(shop.id), false, 'non dal proprio datore di lavoro');
  career.update(0.1, far);
  const order = career.takeSideJob(other.id);
  assert.equal(order.kind, 'side');
  assert.equal(order.stops.length, 1);
  assert.equal(order.pizzaCount, 5);
  assert.ok(order.pickedUp, 'le pizze si ritirano al bancone');
  assert.equal(addressCalls.at(-1).minDist, RULES.sideJob.minDistance);
  assert.ok(RULES.sideJob.minDistance >= (354 * 32) / 2);
  assert.equal(career.canAskSideJob(PIZZERIAS.at(-1).id), false, 'una consegna extra alla volta');

  career.update(RULES.sideJob.time + 1, far); // persa
  assert.equal(order.state, 'failed');
  assert.equal(order.missed, 5);
  assert.equal(career.employer, shop.id, 'il datore di lavoro non ne sa niente');
});

test('consegna extra pagata il doppio di una normale, anche da disoccupato', () => {
  const { career } = makeCareer();
  const order = career.takeSideJob(PIZZERIAS[2].id);
  const [stop] = order.stops;
  career.update(10, far);
  career.update(1, at([stop.address.x, stop.address.y]));
  assert.equal(order.state, 'done');
  assert.ok(stop.tip > 0);
  assert.ok(Math.abs(order.pay.total - 2 * (RULES.basePay + orderValue(stop) * 0.1 + stop.tip)) < 0.02);
  assert.equal(career.status, 'unemployed');
});

// ------------------------------------------------------------------ footballer

function footballerCareer(extra = {}) {
  const rules = { ...RULES, stage: null, footballer: { ...RULES.footballer, chance: 1 }, ...extra };
  return makeCareer({ rules });
}

test('il calciatore del Napoli: 1 pizza, 90 secondi, gratis', () => {
  const { career, events } = footballerCareer();
  const shop = hire(career);
  career.update(0.1, at(shop.pos));
  const [order] = career.activeOrders;
  assert.equal(order.kind, 'footballer');
  assert.equal(order.pizzaCount, 1);
  assert.equal(order.deadline - order.createdAt, 90);
  career.update(1, at([order.stops[0].address.x, order.stops[0].address.y]));
  assert.equal(order.state, 'done');
  assert.equal(order.pay.total, 0, 'la pizza è gratis');
  assert.equal(career.payMultiplier, 1.2);
  assert.equal(ofType(events, 'boost').length, 1);
});

test('bonus del calciatore: +20% per 2 giorni, si accumula, poi finisce', () => {
  const { career } = footballerCareer({ firingChancePerPizza: 0, livingCost: [0, 0] });
  const shop = hire(career);
  for (let k = 0; k < 2; k++) {
    career.job.nextOrderAt = career.time;
    career.update(0.1, at(shop.pos));
    const order = career.activeOrders.find((o) => o.kind === 'footballer');
    career.update(1, at([order.stops[0].address.x, order.stops[0].address.y]));
  }
  assert.ok(Math.abs(career.payMultiplier - 1.4) < 1e-9, 'due bonus: +40%');
  assert.equal(career.boostUntil, 3 * RULES.dayLength, 'fino alla fine del giorno 3');

  // Un ordine normale ora paga il 40% in più.
  career.rules = { ...career.rules, footballer: { ...career.rules.footballer, chance: 0 } };
  career.job.nextOrderAt = career.time;
  career.update(0.1, at(shop.pos));
  const order = career.activeOrders.find((o) => o.kind === 'regular');
  for (const stop of order.stops) career.update(1, at([stop.address.x, stop.address.y]));
  const base = order.pay.base + order.pay.commission + order.pay.tips;
  assert.ok(Math.abs(order.pay.bonus - base * 0.4) < 0.02);
  assert.ok(Math.abs(order.pay.total - base * 1.4) < 0.02);

  wait(career, 3 * RULES.dayLength - career.time + 1);
  assert.equal(career.payMultiplier, 1, 'il bonus è scaduto');
});

test('calciatore senza pizza: niente bonus', () => {
  const { career } = footballerCareer({ firingChancePerPizza: 0 });
  hire(career);
  career.update(0.1, far);
  career.update(91, far);
  assert.equal(career.payMultiplier, 1);
  assert.equal(career.ledger.orders[0].kind, 'footballer');
  assert.equal(career.ledger.orders[0].state, 'failed');
});

test('di norma il calciatore chiama nel 4% degli ordini', () => {
  let footballers = 0;
  let total = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const { career, events } = makeCareer({
      rng: seeded(seed),
      rules: { firingChancePerPizza: 0, livingCost: [0, 0] },
    });
    hire(career);
    wait(career, RULES.dayLength * 3);
    const created = ofType(events, 'orderCreated');
    total += created.length;
    footballers += created.filter((e) => e.order.kind === 'footballer').length;
  }
  const rate = footballers / total;
  assert.equal(RULES.footballer.chance, 0.04);
  assert.ok(rate > 0.015 && rate < 0.08, `${footballers} calciatori su ${total} ordini`);
});

// ------------------------------------------------------------------ officina

test("l'officina di Fuorigrotta modifica la Vespa per 2000€", () => {
  const { career } = makeCareer();
  const vespa = {};
  career.wallet = 1999;
  assert.equal(career.tune(vespa), false, 'non bastano i soldi');
  career.wallet = 2500;
  assert.equal(career.tune(vespa), true);
  assert.equal(career.wallet, 500);
  assert.ok(career.isTuned(vespa));
  assert.equal(career.tune(vespa), false, 'già modificata');
  assert.equal(RULES.tuning.speed, 1.2);
  assert.equal(career.debts.length, 0);
});

test('Vespa truccata a rate: 1000€ subito e 150€ ogni sera per 8 giorni', () => {
  const { career, events } = makeCareer({ rules: { livingCost: [0, 0] } });
  const vespa = {};
  career.wallet = 2000;
  assert.equal(career.tune(vespa, 'installments'), true);
  assert.equal(career.wallet, 1000);
  wait(career, 10 * RULES.dayLength);
  assert.equal(career.wallet, 1000 - 8 * 150, 'si va in rosso, ma la rata si paga');
  const days = ofType(events, 'dayEnded');
  assert.deepEqual(days[0].charges, [{ label: 'Rata della Vespa', amount: 150 }]);
  assert.deepEqual(days[8].charges, []);
  assert.equal(career.debts.length, 0);
});

test('con la Vespa truccata gli ordini arrivano fino a 5 famiglie e 12 pizze', () => {
  const { career } = makeCareer({ rng: seeded(4), rules: { firingChancePerPizza: 0, livingCost: [0, 0] } });
  career.tunedVespas.add({});
  const shop = hire(career);
  const sizes = [];
  for (let k = 0; k < 40; k++) {
    career.job.nextOrderAt = career.time;
    career.update(0.1, at(shop.pos));
    const order = career.activeOrders.find((o) => o.kind === 'regular');
    if (order) {
      assert.equal(order.stops.length, 5);
      sizes.push(order.pizzaCount);
      career.closeOrder(order, { judged: false });
    }
    if (career.soldOut) wait(career, career.dayTimeLeft + 1);
  }
  assert.ok(Math.max(...sizes) <= 12 && Math.min(...sizes) >= 5);
  assert.ok(
    sizes.some((n) => n > 7),
    'più di 7 pizze',
  );
});

// ------------------------------------------------------------------ la pizzeria di Gennaro

test('pizzeria propria: 5000€ (o 2000 + 150×18), licenza 200€ al giorno, 50% delle consegne, spese più alte', () => {
  const { career, events } = makeCareer({ rng: seeded(2), rules: { firingChancePerPizza: 1 } });
  career.wallet = 1999;
  assert.equal(career.buyShop('installments'), false);
  career.wallet = 2000;
  assert.equal(career.buyShop('installments'), true);
  assert.equal(career.wallet, 0);
  assert.equal(career.canOpenShopAt(career.pizzerias[1].pos), false, "troppo vicino a un'altra pizzeria");
  assert.ok(career.openOwnShop([50000, 9000]));
  assert.equal(career.ownShop.pos[0], 50000);
  assert.equal(career.standingWith('gennaro'), 'employer');
  assert.equal(career.quit(), false, 'non ci si licenzia da sé stessi');
  career.update(0.1, far);
  const order = career.activeOrders[0];
  career.update(0.1, at(order.pizzeria.pos));
  career.update(0.1, at([order.stops[0].address.x, order.stops[0].address.y]));
  wait(career, RULES.orderTime);
  assert.equal(order.state, 'failed');
  assert.equal(order.pay.base, 0, 'niente fisso');
  const value = orderValue(order.stops[0]);
  assert.ok(Math.abs(order.pay.commission - value * 0.5) < 0.01, 'il 50%');
  assert.equal(career.status, 'employed', 'il padrone non si licenzia');
  const before = career.wallet;
  wait(career, career.dayTimeLeft + 1);
  const [day] = ofType(events, 'dayEnded');
  assert.ok(day.living >= 150 && day.living <= 300);
  assert.deepEqual(
    day.charges.map((c) => c.amount),
    [150, 200],
  );
  assert.ok(Math.abs(career.wallet - (before - day.living - 350)) < 0.01);
  // Salvataggio: la pizzeria resta dove l'ha aperta.
  const copy = makeCareer().career;
  copy.restore(JSON.parse(JSON.stringify(career.serialize())));
  assert.deepEqual(copy.ownShop.pos, [50000, 9000]);
  assert.equal(copy.job.pizzeria, copy.ownShop);
  assert.equal(copy.debts[0].daysLeft, 17);
});

test('la storia può fermare il tempo', () => {
  const { career } = makeCareer();
  career.timeLimit = 100;
  wait(career, 500);
  assert.equal(career.time, 100);
  career.timeLimit = null;
  wait(career, 5);
  assert.equal(career.time, 105);
});

// ------------------------------------------------------------------ officina di Via Gianturco

test('la riparazione a Via Gianturco costa 3€ per ogni punto perso e riporta la Vespa al 100%', () => {
  const { career, events } = makeCareer();
  const vespa = { condition: 0.9 };
  assert.equal(career.repairCost(vespa), 30);
  assert.equal(career.repairCost({ condition: 1 }), 0);
  assert.equal(career.repairCost({}), 0, 'una Vespa mai urtata è nuova');
  career.wallet = 29;
  assert.equal(career.repair(vespa), false, 'non bastano i soldi');
  career.wallet = 100;
  assert.equal(career.repair(vespa), true);
  assert.equal(vespa.condition, 1);
  assert.equal(career.wallet, 70);
  assert.equal(career.repair(vespa), false, 'niente da riparare');
  assert.equal(ofType(events, 'repaired').length, 1);
});

// ------------------------------------------------------------------ missione segreta

const DAY10 = (RULES.legend.day - 1) * RULES.dayLength;

test('missione segreta: giorno 10, dopo 10 minuti, una pizza per il Dio del Calcio allo stadio', () => {
  const { career } = makeCareer({ rules: { livingCost: [0, 0], maxDaysInRed: 99 } });
  career.update(DAY10 + RULES.legend.after - 1, far);
  assert.equal(career.activeOrders.length, 0, 'non prima dei 10 minuti');
  career.update(2, far);
  const [order] = career.activeOrders;
  assert.equal(order.kind, 'legend');
  assert.equal(order.pizzaCount, 1);
  assert.equal(order.stops[0].family, RULES.legend.name);
  assert.equal(order.stops[0].address, STADIUM);
  assert.equal(order.pizzeria.id, RULES.legend.pizzeria, 'da disoccupato si ritira vicino allo stadio');

  career.update(1, at(order.pizzeria.pos));
  assert.ok(order.pickedUp);
  career.update(1, at([STADIUM.x, STADIUM.y]));
  assert.equal(order.state, 'done');
  assert.equal(order.stops[0].tip, 115, 'mancia extra di 115€');
  assert.ok(Math.abs(order.pay.total - (RULES.basePay + orderValue(order.stops[0]) * 0.1 + 115)) < 0.02);

  wait(career, RULES.dayLength, far);
  assert.equal(career.orders.filter((o) => o.kind === 'legend').length, 0, 'una volta sola');
});

test('missione segreta: da assunto arriva dal proprio datore di lavoro, e perderla non fa licenziare', () => {
  const { career } = makeCareer({ rules: { livingCost: [0, 0], maxDaysInRed: 99, firingChancePerPizza: 1 } });
  career.time = DAY10 + RULES.legend.after - 1;
  career.ledger.day = RULES.legend.day;
  career.rollOpenings();
  const shop = hire(career);
  career.job.nextOrderAt = Infinity;
  career.update(2, far);
  const order = career.activeOrders.find((o) => o.kind === 'legend');
  assert.equal(order.pizzeria, shop);
  career.update(RULES.legend.time + 1, far);
  assert.equal(order.state, 'failed');
  assert.equal(career.employer, shop.id);
});

test('missione segreta: niente negli altri giorni', () => {
  const { career } = makeCareer({ rules: { livingCost: [0, 0], maxDaysInRed: 99 } });
  wait(career, DAY10 - 1, far);
  assert.equal(career.legendFired, false);
  career.time = RULES.legend.day * RULES.dayLength + RULES.legend.after; // giorno 11
  career.ledger.day = RULES.legend.day + 1;
  career.update(1, far);
  assert.equal(career.legendFired, false);
});

// ------------------------------------------------------------------ salvataggio

test('salvataggio: la carriera si ricostruisce identica, ordini in corso compresi', () => {
  const { career } = makeCareer({ rng: seeded(3) });
  const shop = hire(career);
  career.update(0.1, at(shop.pos)); // primo ordine, ritirato
  career.wallet = 1234.5;
  career.bannedUntil.set('ferrovia', 12);
  const vespas = [{}, {}, {}];
  career.tunedVespas.add(vespas[1]);
  const json = JSON.parse(JSON.stringify(career.serialize(vespas)));

  const { career: copy } = makeCareer({ rng: seeded(4) });
  copy.restore(json, vespas);
  assert.equal(copy.status, 'employed');
  assert.equal(copy.employer, shop.id);
  assert.equal(copy.job.pizzeria, copy.pizzeria(shop.id));
  assert.equal(copy.wallet, 1234.5);
  assert.equal(copy.time, career.time);
  assert.ok(copy.isBanned('ferrovia'));
  assert.ok(copy.isTuned(vespas[1]) && !copy.isTuned(vespas[0]));
  const [order] = copy.activeOrders;
  assert.ok(order.pickedUp);
  assert.equal(order.pizzeria, copy.pizzeria(shop.id));

  // E si continua a giocare: le consegne funzionano.
  for (const stop of order.stops) copy.update(1, at([stop.address.x, stop.address.y]));
  assert.equal(order.state, 'done');
  assert.equal(copy.ledger.orders.at(-1), order);
});

// ------------------------------------------------------------------ maglia azzurra

test('servire il Dio del Calcio fa diventare Gennaro "benedetto"', () => {
  const { career, events } = makeCareer({ rules: { livingCost: [0, 0], maxDaysInRed: 99 } });
  assert.equal(career.blessed, false);
  career.update(DAY10 + RULES.legend.after + 1, far);
  const order = career.activeOrders.find((o) => o.kind === 'legend');
  career.update(1, at(order.pizzeria.pos));
  career.update(1, at([STADIUM.x, STADIUM.y]));
  assert.equal(career.blessed, true);
  assert.equal(ofType(events, 'blessed').length, 1);
});

test('da benedetto ogni calciatore dà 10€ in più (oltre al bonus), e vale anche in una partita nuova', () => {
  for (const blessed of [false, true]) {
    const rules = { ...RULES, stage: null, footballer: { ...RULES.footballer, chance: 1 } };
    const { career } = makeCareer({ rules, blessed });
    const shop = hire(career);
    career.update(0.1, at(shop.pos));
    const [order] = career.activeOrders;
    career.update(1, at([order.stops[0].address.x, order.stops[0].address.y]));
    assert.equal(order.state, 'done');
    assert.equal(order.pay.total, blessed ? 10 : 0);
    assert.equal(career.payMultiplier, 1.2, 'il bonus normale resta');
  }
});

// ------------------------------------------------------------------ clienti speciali
const VIPS = ['Lucia', 'Gaetano', 'Ciro'].map((name, i) => ({
  name,
  address: { x: 9000 + i * 700, y: 100, label: name },
}));
const DAY = RULES.dayLength;
/** Always the special customer when the dice decide it (rng 0), never the footballer otherwise. */
const lucky = () => 0;

test('special customers: never on day 1', () => {
  const { career } = makeCareer({ rng: lucky, vips: VIPS });
  hire(career);
  wait(career, DAY - 2);
  assert.ok(career.orders.every((o) => o.kind !== 'vip'));
  assert.equal(career.vipChance, 0);
});

test('special customers: from day 2, after the third order (20%), Lucia first, one per day', () => {
  const { career, events } = makeCareer({ rng: lucky, vips: VIPS });
  career.time = DAY; // giorno 2
  career.update(0, far);
  hire(career);
  assert.equal(career.vipChance, 0);
  career.update(0, far); // 1° ordine
  assert.equal(career.dayOrders, 1);
  career.job.nextOrderAt = career.time;
  career.update(0, far);
  career.job.nextOrderAt = career.time;
  career.update(0, far);
  assert.equal(career.dayOrders, 3);
  assert.equal(career.vipChance, RULES.vip.chance);
  career.job.nextOrderAt = career.time;
  career.update(0, far);
  const vip = ofType(events, 'orderCreated').at(-1).order;
  assert.equal(vip.kind, 'vip');
  assert.equal(vip.vip, 'Lucia');
  assert.equal(vip.pizzaCount, 7);
  assert.deepEqual(vip.stops[0].address, VIPS[0].address);
  assert.equal(career.vipChance, 0); // solo uno al giorno
});

test('special customers: 60% in the last 5 minutes', () => {
  const { career } = makeCareer({ rng: lucky, vips: VIPS });
  career.time = DAY + DAY - RULES.vip.lateWindow + 1;
  career.update(0, far);
  hire(career);
  assert.equal(career.vipChance, RULES.vip.lateChance);
  career.update(0, far);
  assert.equal(career.orders[0].kind, 'vip');
});

test('special customers: 80 s from pickup, next order 30 s after, unique dialogue counter', () => {
  const { career, events } = makeCareer({ rng: lucky, vips: VIPS });
  career.time = 2 * DAY - 100;
  career.update(0, far);
  const shop = hire(career);
  career.update(0, far);
  const order = career.orders[0];
  assert.equal(order.kind, 'vip');
  career.update(1, at(shop.pos));
  assert.ok(order.pickedUp);
  assert.equal(order.deadline, career.time + RULES.vip.time);
  assert.equal(career.job.nextOrderAt, career.time + RULES.vip.nextOrderAfterPickup);
  deliverAll(career, order);
  assert.equal(order.state, 'done');
  assert.equal(ofType(events, 'delivered').at(-1).stop.visit, 1);
  assert.equal(career.vipVisits.get('Lucia'), 1);
  // Lucia already met: the next one is someone new.
  assert.notEqual(career.nextVip().name, 'Lucia');
  // Saved and restored.
  const copy = makeCareer({ vips: VIPS }).career;
  copy.restore(JSON.parse(JSON.stringify(career.serialize())));
  assert.equal(copy.vipVisits.get('Lucia'), 1);
  assert.equal(copy.vipDay, career.vipDay);
});

test('special customers: Lucia only once, and only until day 4 (her delivery is part of her story)', () => {
  const { career } = makeCareer({ rng: lucky, vips: VIPS });
  career.time = 4 * DAY; // giorno 5: ormai Lucia chiama per le Margherite del pontile
  career.update(0, far);
  assert.notEqual(career.nextVip().name, 'Lucia');
  career.time = DAY; // giorno 2
  career.update(0, far);
  assert.equal(career.nextVip().name, 'Lucia');
  career.vipVisits.set('Lucia', 1);
  for (let i = 0; i < 50; i++) assert.notEqual(career.nextVip().name, 'Lucia', 'Lucia non torna più');
});

test('special customers: the new ones call only once Gennaro has opened his own pizzeria', () => {
  const shopVips = [
    ...VIPS,
    ...['Rosaria', 'Totonno', 'Raffaele'].map((name, i) => ({
      name,
      afterShop: true,
      address: { x: 20000 + i * 700, y: 100, label: name },
    })),
  ];
  const { career } = makeCareer({ rng: seeded(3), vips: shopVips });
  career.vipVisits.set('Lucia', 1);
  for (let i = 0; i < 100; i++) assert.ok(!career.nextVip().afterShop, 'senza pizzeria non chiamano');
  career.wallet = 5000;
  assert.ok(career.buyShop('full'));
  assert.ok(!career.nextVip().afterShop, 'comprata ma non ancora aperta');
  assert.ok(career.openOwnShop([50000, 9000]));
  for (const v of VIPS) career.vipVisits.set(v.name, 1); // gli altri li conosce già
  const met = new Set();
  for (let i = 0; i < 3; i++) {
    const v = career.nextVip();
    assert.ok(v.afterShop, 'prima quelli nuovi');
    met.add(v.name);
    career.vipVisits.set(v.name, 1);
  }
  assert.deepEqual([...met].sort(), ['Raffaele', 'Rosaria', 'Totonno']);
});

test('special customers: missed in 80 s', () => {
  const { career } = makeCareer({ rng: () => 0.99, vips: VIPS });
  career.time = 2 * DAY - 100;
  career.update(0, far);
  career.rng = lucky;
  const shop = hire(career);
  career.update(0, far);
  const order = career.orders[0];
  career.update(1, at(shop.pos));
  career.rng = () => 0.99; // niente licenziamento
  wait(career, RULES.vip.time + 1);
  assert.equal(order.state, 'failed');
  assert.equal(order.missed, 7);
  assert.equal(career.vipVisits.get('Lucia'), undefined);
});

// ------------------------------------------------------------------ 11°, 12° ordine e chiusura
/** Gennaro at work on `day`, dice that never pick a footballer or a special customer by chance. */
function workDay(day, setup = () => {}) {
  const { career, events } = makeCareer({ rng: () => 0.99, vips: VIPS, rules: { firingChancePerPizza: 0 } });
  career.time = (day - 1) * DAY;
  career.update(0, far);
  const shop = hire(career);
  setup(career);
  /** Calls the next order now and returns it (or null if none came). */
  const next = () => {
    const before = career.ordersCreated;
    career.job.nextOrderAt = career.time;
    career.update(0, far);
    return career.ordersCreated > before ? career.orders.at(-1) : null;
  };
  return { career, events, shop, next };
}

test('11° ordine: il calciatore; 12°: il cliente speciale; poi la pizzeria ha finito tutto', () => {
  const { career, events, shop, next } = workDay(2);
  const kinds = Array.from({ length: 12 }, () => next().kind);
  assert.ok(kinds.slice(0, 10).every((k) => k === 'regular'));
  assert.equal(kinds[10], 'footballer');
  assert.equal(kinds[11], 'vip');
  assert.equal(career.orders.at(-1).vip, 'Lucia');
  assert.ok(career.soldOut);
  assert.equal(next(), null, 'dopo 12 ordini non ne arrivano altri');

  // Finché ci sono pizze in giro non si annuncia niente; poi il pizzaiolo dice che è finito tutto, una volta.
  assert.equal(ofType(events, 'soldOut').length, 0);
  for (const o of career.activeOrders) {
    career.update(0, at(shop.pos));
    deliverAll(career, o);
  }
  career.update(1, at(shop.pos));
  career.update(1, at(shop.pos));
  assert.equal(ofType(events, 'soldOut').length, 1);
  assert.ok(career.closedToday);
  assert.equal(next(), null);

  // Le altre pizzerie hanno sempre una consegna extra (anche con dadi sfortunati).
  const other = career.pizzerias.find((p) => p.id !== career.employer);
  assert.equal(career.askSideJob(other.id), true);

  // Il giorno dopo si ricomincia.
  wait(career, career.dayTimeLeft + 1);
  assert.ok(!career.soldOut);
  assert.equal(career.askSideJob(career.pizzerias.find((p) => p.id !== career.employer && p !== other).id), false);
});

test('11° ordine: il cliente speciale se il calciatore è già venuto; 12°: una famiglia normale', () => {
  const { career, next } = workDay(3, (c) => (c.footballerDay = c.day));
  const kinds = Array.from({ length: 12 }, () => next().kind);
  assert.deepEqual(kinds.slice(10), ['vip', 'regular']);
});

test('11° e 12° ordine normali se calciatore e cliente speciale sono già passati', () => {
  const { career, next } = workDay(3, (c) => Object.assign(c, { footballerDay: c.day, vipDay: c.day }));
  const kinds = Array.from({ length: 12 }, () => next().kind);
  assert.ok(kinds.every((k) => k === 'regular'));
  assert.equal(next(), null);
});

test('il primo giorno niente cliente speciale: 11° calciatore, 12° normale', () => {
  const { next } = workDay(1);
  const kinds = Array.from({ length: 12 }, () => next().kind);
  assert.deepEqual(kinds.slice(10), ['footballer', 'regular']);
});

test('tempi: 2 minuti e mezzo per consegnare, 40 secondi per la mancia, 10% di percentuale', () => {
  assert.equal(RULES.orderTime, 150);
  assert.equal(RULES.tipWindow, 40);
  assert.equal(RULES.commission, 0.1);
});

// ------------------------------------------------------------------ stage

test('stage: le prime 3 consegne sono di prova, niente paga né mance, poi si viene pagati', () => {
  const { career, events } = makeCareer({ rng: seeded(5), rules: { stage: RULES.stage, livingCost: [0, 0] } });
  const shop = hire(career);
  assert.ok(career.onStage);
  for (let k = 1; k <= 3; k++) {
    career.update(1, at(shop.pos)); // arriva l'ordine e si carica
    if (!career.activeOrders.length) wait(career, RULES.orderInterval, at(shop.pos));
    const order = career.activeOrders[0];
    assert.equal(order.stage, k);
    career.update(0, at(shop.pos));
    deliverAll(career, order); // subito: senza lo stage ci sarebbe la mancia
    assert.equal(order.state, 'done');
    assert.equal(order.pay.total, 0);
    assert.ok(order.stops.every((s) => s.tip === 0));
  }
  assert.equal(career.onStage, false);
  assert.equal(career.wallet, 0);
  wait(career, RULES.orderInterval, at(shop.pos));
  const paid = career.activeOrders[0];
  assert.equal(paid.stage, undefined);
  deliverAll(career, paid);
  assert.ok(paid.pay.total >= RULES.basePay);
  assert.ok(ofType(events, 'orderCreated').length >= 4);
});

test('stage: le pizze perse in prova non fanno licenziare', () => {
  const { career } = makeCareer({
    rng: seeded(9),
    rules: { stage: RULES.stage, firingChancePerPizza: 1, livingCost: [0, 0] },
  });
  const shop = hire(career);
  career.update(1, at(shop.pos));
  wait(career, RULES.orderTime + 1);
  assert.equal(career.ledger.orders[0].state, 'failed');
  assert.equal(career.status, 'employed');
});

test('stage: si fa una volta sola per partita e sopravvive al salvataggio', () => {
  const { career } = makeCareer({ rng: seeded(3), rules: { stage: RULES.stage, livingCost: [0, 0] } });
  hire(career);
  career.update(1, far);
  assert.equal(career.stageLeft, 2);
  const copy = makeCareer({ rng: seeded(3), rules: { stage: RULES.stage } }).career;
  copy.restore(JSON.parse(JSON.stringify(career.serialize())));
  assert.equal(copy.stageLeft, 2);
  assert.equal(copy.activeOrders[0].stage, 1);
  // Un salvataggio di prima dello stage non lo rifà.
  const old = career.serialize();
  delete old.stageLeft;
  copy.restore(old);
  assert.equal(copy.stageLeft, 0);
});

// ------------------------------------------------------------------ la Sirena e Virgilio
const MYTHS = {
  sirena: { x: 40000, y: 9000, label: 'Porticciolo di Mergellina' },
  virgilio: { x: 41000, y: 8000, label: 'Parco Vergiliano' },
};

test('giorno 15: il primo ordine è della Sirena Partenope, una Marinara pagata 27 € tondi', () => {
  const { career, events } = makeCareer({ rng: () => 0.99, vips: VIPS, myths: MYTHS });
  career.time = 14 * DAY;
  career.wallet = 1e6;
  career.update(0, far);
  const shop = hire(career);
  career.update(0, far);
  const order = career.orders[0];
  assert.equal(order.kind, 'myth');
  assert.equal(order.myth, 'sirena');
  assert.equal(order.pizzeria, shop);
  assert.deepEqual(order.stops[0].address, MYTHS.sirena);
  assert.deepEqual(
    order.stops[0].pizzas.map((p) => p.nome),
    ['Marinara'],
  );
  assert.equal(career.dayOrders, 1, 'conta come primo ordine della giornata');
  const before = career.wallet;
  career.update(1, at(shop.pos));
  career.update(1, at([MYTHS.sirena.x, MYTHS.sirena.y]));
  assert.equal(order.state, 'done');
  assert.equal(order.pay.total, 27);
  assert.equal(career.wallet, before + 27);
  assert.equal(career.ledger.pay.special, 27);
  // Una volta sola: il prossimo ordine è normale.
  career.job.nextOrderAt = career.time;
  career.update(0, far);
  assert.equal(career.orders.at(-1).kind, 'regular');
  assert.equal(ofType(events, 'orderCreated').filter((e) => e.order.kind === 'myth').length, 1);
});

test('giorno 15 da disoccupato: la Sirena chiama dopo un minuto, la pizza dalla pizzeria più vicina', () => {
  const { career } = makeCareer({ myths: MYTHS });
  career.time = 14 * DAY;
  career.wallet = 1e6;
  wait(career, RULES.myths.sirena.callAfter - 1, at([2010, 0]));
  assert.equal(career.orders.length, 0);
  wait(career, 2, at([2010, 0]));
  const order = career.orders[0];
  assert.equal(order.myth, 'sirena');
  assert.equal(order.pizzeria, career.pizzerias[2]);
  // Persa: nessuno si arrabbia, niente soldi.
  wait(career, RULES.myths.sirena.time + 1);
  assert.equal(order.state, 'failed');
  assert.equal(order.pay.total, 0);
  assert.equal(career.status, 'unemployed');
});

test('giorno 20: dopo 6 consegne chiama Virgilio, una Diavola pagata 666 €', () => {
  const { career, events } = makeCareer({
    rng: () => 0.99,
    vips: VIPS,
    myths: MYTHS,
    rules: { firingChancePerPizza: 0 },
  });
  career.time = 19 * DAY;
  career.wallet = 1e6;
  career.update(0, far);
  const shop = hire(career);
  const mythCount = () => ofType(events, 'orderCreated').filter((e) => e.order.kind === 'myth').length;
  while (career.dayDeliveries < 6) {
    career.job.nextOrderAt = career.time;
    career.update(0, at(shop.pos));
    for (const o of career.activeOrders.filter((o) => o.kind === 'regular'))
      for (const stop of o.stops) {
        if (career.dayDeliveries >= 5) assert.equal(mythCount(), 0, 'non prima della 6ª consegna');
        career.update(0, at([stop.address.x, stop.address.y]));
      }
  }
  career.update(0, far);
  assert.equal(mythCount(), 1);
  const order = career.orders.find((o) => o.kind === 'myth');
  assert.equal(order.myth, 'virgilio');
  assert.deepEqual(
    order.stops[0].pizzas.map((p) => p.nome),
    ['Diavola'],
  );
  career.update(1, at(shop.pos));
  career.update(1, at([MYTHS.virgilio.x, MYTHS.virgilio.y]));
  assert.equal(order.pay.total, 666);
  // Salvato e ricaricato: non richiama.
  const copy = makeCareer({ myths: MYTHS }).career;
  copy.restore(JSON.parse(JSON.stringify(career.serialize())));
  assert.ok(copy.mythsDone.has('virgilio'));
  assert.equal(copy.mythDue('virgilio'), false);
});
