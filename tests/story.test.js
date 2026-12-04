import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Career } from '../src/game/career.js';
import { Phase, Story } from '../src/game/story.js';
import { MENU, PIZZERIAS, RULES, SURNAMES } from '../src/data/pizza.js';

const DAY = RULES.dayLength;
const PIER = { x: 100, y: 9000, label: 'Pontile Nord' };
const CASTLE = { meet: [7000, 9000], door: [7100, 9100] };
const far = { x: -1e6, y: -1e6, speed: 0, onFoot: false };
const at = ([x, y], onFoot = false) => ({ x, y, speed: 0, onFoot });

const JEWELLER = {
  name: 'Saverio',
  ring: true,
  afterShop: true,
  address: { x: 30000, y: 500, label: 'Borgo Orefici' },
};
const SHOP_VIPS = [
  { name: 'Lucia', address: { x: 9000, y: 100, label: 'Esedra' } },
  { name: 'Gaetano', address: { x: 9700, y: 100, label: 'Maschio Angioino' } },
  { name: 'Rosaria', afterShop: true, address: { x: 10400, y: 100, label: 'Floridiana' } },
  JEWELLER,
];

function makeStory({ vips = [] } = {}) {
  const pizzerias = PIZZERIAS.map((p, i) => ({ ...p, pos: [i * 1000, 0] }));
  let n = 0;
  const events = [];
  const career = new Career({
    pizzerias,
    menu: MENU,
    surnames: SURNAMES,
    rules: { ...RULES, stage: null, livingCost: [0, 0] },
    findAddress: () => ({ x: 5000 + 500 * n++, y: 3000, label: 'Via Test' }),
    vips,
    rng: () => 0.5,
    onEvent: (e) => events.push(e),
  });
  const story = new Story({ career, pier: PIER, castle: CASTLE, jeweller: JEWELLER, onEvent: (e) => events.push(e) });
  const tick = (seconds, where = far) => {
    for (let t = 0; t < seconds; t++) {
      career.update(1, where);
      story.update(where);
    }
  };
  return { career, story, events, tick };
}

const ofType = (events, type) => events.filter((e) => e.type === type);

test('Lucia passa 2 volte il giorno 3, 3 volte il giorno 4, una volta il 6 e il 7', () => {
  const { career, events, tick } = makeStory();
  career.wallet = 1e6;
  tick(2 * DAY);
  assert.equal(ofType(events, 'luciaVisit').length, 0);
  tick(DAY);
  assert.deepEqual(
    ofType(events, 'luciaVisit').map((e) => e.day),
    [3, 3],
  );
  tick(DAY);
  assert.equal(ofType(events, 'luciaVisit').filter((e) => e.day === 4).length, 3);
});

test('giorno 5: telefonata dopo 15 minuti, licenziato al ritiro, tempo fermo fino al pontile, poi il giorno finisce', () => {
  const { career, story, events, tick } = makeStory();
  career.wallet = 1e6;
  career.time = 4 * DAY;
  const id = career.openings[0];
  career.hire(id);
  const shop = career.pizzeria(id);
  tick(RULES.story.callAfter - 1, far);
  assert.equal(story.phase, Phase.START);
  tick(2, far);
  assert.equal(story.phase, Phase.CALL);
  const order = story.order;
  assert.equal(order.pizzeria, shop);
  assert.deepEqual(
    order.stops[0].pizzas.map((p) => p.nome),
    ['Margherita', 'Margherita'],
  );
  // Ritiro: licenziato e il giorno si ferma.
  career.update(0, at(shop.pos));
  story.update(at(shop.pos));
  assert.equal(career.status, 'unemployed');
  assert.equal(ofType(events, 'storyFired').length, 1);
  assert.equal(story.phase, Phase.PIER);
  const frozenAt = career.time;
  tick(600, far);
  assert.equal(career.time, frozenAt, 'il tempo è fermo');
  // Al pontile: la scena, poi il giorno finisce.
  tick(1, at([PIER.x, PIER.y]));
  assert.equal(story.phase, Phase.PIER_SCENE);
  assert.equal(order.pay.total, 16, 'le 2 Margherite gliele pagano');
  story.finishPier();
  tick(1, far);
  assert.equal(career.day, 6);
  assert.equal(ofType(events, 'dayEnded').at(-1).ledger.day, 5);
  assert.equal(story.phase, Phase.MET);
});

function toDay8End({ tuned }) {
  const s = makeStory();
  s.career.wallet = 1e6;
  if (tuned) s.career.tunedVespas.add({});
  s.story.phase = Phase.MET;
  s.career.time = 8 * DAY - 5;
  s.tick(10, far);
  return s;
}

test('giorno 8 senza Vespa truccata: la storia finisce', () => {
  const { career, story } = toDay8End({ tuned: false });
  assert.equal(story.phase, Phase.OVER);
  assert.equal(career.day, 9);
});

test('giorno 8 con la Vespa truccata: il giorno non finisce finché non salgono su Castel dell’Ovo', () => {
  const { career, story, events, tick } = toDay8End({ tuned: true });
  assert.equal(story.phase, Phase.CASTLE);
  assert.equal(career.day, 8);
  tick(1000, far);
  assert.equal(career.day, 8, 'il tempo è fermo');
  tick(1, at(CASTLE.meet));
  assert.equal(story.phase, Phase.CLIMB);
  tick(1, at(CASTLE.door, false));
  assert.equal(story.phase, Phase.CLIMB, 'in Vespa non si sale');
  tick(1, at(CASTLE.door, true));
  assert.equal(story.phase, Phase.TOP);
  story.finishCastle();
  assert.equal(story.phase, Phase.ENGAGED);
  assert.equal(ofType(events, 'engaged').length, 1);
  tick(2, far);
  assert.equal(career.day, 9);
});

test('dal giorno 12, da fidanzato, Gennaro apre la sua pizzeria dove vuole', () => {
  const { career, story, tick } = makeStory();
  story.phase = Phase.ENGAGED;
  career.time = 10 * DAY;
  career.wallet = 6000;
  assert.equal(story.canBuyShop, false, 'non prima del giorno 12');
  career.time = 11 * DAY;
  assert.ok(story.canBuyShop);
  assert.ok(story.buyShop('full'));
  assert.equal(career.wallet, 1000);
  const t = career.time;
  tick(300, far);
  assert.equal(career.time, t, 'il tempo si ferma mentre sceglie il posto');
  assert.equal(story.openShopAt([0, 100]), false, 'troppo vicino a una pizzeria');
  assert.ok(story.openShopAt([60000, 9000]));
  assert.equal(story.phase, Phase.OWNER);
  tick(5, far);
  assert.ok(career.time > t);
  assert.equal(career.employer, 'gennaro');
});

test('salvataggio della storia; un salvataggio vecchio salta la storia se il giorno 5 è passato', () => {
  const { career, story } = makeStory();
  story.phase = Phase.PIER_SCENE;
  story.visits = { 3: 2 };
  const copy = makeStory();
  copy.career.time = career.time;
  copy.story.restore(JSON.parse(JSON.stringify(story.serialize())));
  assert.equal(copy.story.phase, Phase.MET, 'la scena interrotta si considera fatta');
  assert.deepEqual(copy.story.visits, { 3: 2 });
  const old = makeStory();
  old.career.time = 6 * DAY;
  old.story.restore(null);
  assert.equal(old.story.phase, Phase.OVER);
});

/** Gennaro with his own pizzeria, opened on `openDay`, now at the start of `day`. */
function owner(day, openDay, opts) {
  const made = makeStory(opts);
  const { career, story } = made;
  story.phase = Phase.OWNER;
  career.wallet = 1e6;
  career.time = (openDay - 1) * DAY;
  career.vipVisits.set('Lucia', 1);
  assert.ok(career.buyShop('full'));
  assert.ok(career.openOwnShop([60000, 9000]));
  career.time = (day - 1) * DAY;
  return made;
}

test('giorno 20, pizzeria aperta da 3 giorni: Lucia chiede del matrimonio (una volta, vicino al locale)', () => {
  {
    const { story, events, tick } = owner(20, 18);
    tick(1, at([60000, 9000]));
    assert.equal(ofType(events, 'marriageAsk').length, 0, 'aperta da 2 giorni soltanto');
    assert.equal(story.marriageAsked, false);
  }
  const { career, story, events, tick } = owner(19, 17);
  tick(1, at([60000, 9000]));
  assert.equal(ofType(events, 'marriageAsk').length, 0, 'non prima del giorno 20');
  career.time = 19 * DAY;
  tick(1, far);
  assert.equal(ofType(events, 'marriageAsk').length, 0, 'solo vicino alla pizzeria');
  tick(3, at([60000, 9000]));
  assert.equal(ofType(events, 'marriageAsk').length, 1);
  const copy = makeStory();
  copy.story.restore(JSON.parse(JSON.stringify(story.serialize())));
  assert.ok(copy.story.marriageAsked);
});

test('giorno 24, pizzeria aperta da 5 giorni: solo clienti speciali, uno su 4 dice di sposarsi', () => {
  const { career } = owner(24, 19, { vips: SHOP_VIPS });
  assert.ok(career.vipOnly);
  career.rng = () => 0.1; // < 25%: «spusate!»
  for (let i = 0; i < 6; i++) {
    career.job.nextOrderAt = career.time;
    career.update(0, far);
    const order = career.orders.at(-1);
    assert.equal(order.kind, 'vip');
    assert.notEqual(order.vip, 'Lucia');
    assert.notEqual(order.vip, 'Saverio', "l'orefice non prima del giorno 28");
    career.update(0, at(order.pizzeria.pos));
    career.update(0, at([order.stops[0].address.x, order.stops[0].address.y]));
    assert.equal(order.stops[0].marry, true);
  }
  career.rng = () => 0.9;
  career.job.nextOrderAt = career.time;
  career.update(0, far);
  const order = career.orders.at(-1);
  career.update(0, at(order.pizzeria.pos));
  career.update(0, at([order.stops[0].address.x, order.stops[0].address.y]));
  assert.equal(order.stops[0].marry, false);
  // Un giorno prima, o aperta da troppo poco: ordini normali.
  assert.equal(owner(23, 10).career.vipOnly, false);
  assert.equal(owner(24, 20).career.vipOnly, false);
});

test("giorno 28, aperta da 7 giorni: Maestro Saverio, l'anello da 5000€, le nozze sopra Castel dell'Ovo", () => {
  const { career, story, events, tick } = owner(28, 21, { vips: SHOP_VIPS });
  career.rng = () => 0.99;
  career.job.nextOrderAt = career.time;
  career.update(0, far);
  const order = career.orders.at(-1);
  assert.equal(order.vip, 'Saverio', 'arriva subito, prima degli altri');
  career.update(0, at(order.pizzeria.pos));
  career.update(0, at([JEWELLER.address.x, JEWELLER.address.y]));
  story.update(at([JEWELLER.address.x, JEWELLER.address.y]));
  assert.equal(story.phase, Phase.RING_OFFER);
  assert.equal(ofType(events, 'ringOffer').length, 0, "l'offerta la fa a fine chiacchierata");
  for (let i = 0; i < 20; i++) assert.notEqual(career.nextVip().name, 'Saverio', 'una volta sola');
  // Torna a Borgo Orefici: l'offerta si ripete.
  story.update(far);
  story.update(at([JEWELLER.address.x, JEWELLER.address.y]));
  assert.equal(ofType(events, 'ringOffer').length, 1);
  career.wallet = 4999;
  assert.equal(story.buyRing(), false);
  career.wallet = 5000;
  assert.ok(story.buyRing());
  assert.equal(career.wallet, 0);
  assert.equal(story.phase, Phase.WEDDING);
  assert.equal(ofType(events, 'weddingCall').length, 1);
  const t = career.time;
  tick(100, far);
  assert.equal(career.time, t, 'il tempo è fermo finché non sale da Lucia');
  tick(1, at(CASTLE.door, false));
  assert.equal(story.phase, Phase.WEDDING, 'in Vespa non si entra');
  tick(1, at(CASTLE.door, true));
  assert.equal(story.phase, Phase.WEDDING_TOP);
  story.finishWedding();
  assert.equal(story.phase, Phase.MARRIED);
  assert.ok(career.married);
  assert.equal(ofType(events, 'married').length, 1);
  tick(2, far);
  assert.ok(career.time > t);
  // Da sposato nessuno gli dice più di sposarsi.
  career.rng = () => 0.1;
  career.job.nextOrderAt = career.time;
  career.update(0, far);
  const next = career.orders.at(-1);
  career.update(0, at(next.pizzeria.pos));
  career.update(0, at([next.stops[0].address.x, next.stops[0].address.y]));
  assert.ok(!next.stops[0].marry);
});

test('pizzeria aperta in un salvataggio vecchio: i giorni si contano da quando si ricarica', () => {
  const { career } = owner(30, 14);
  const data = JSON.parse(JSON.stringify(career.serialize()));
  delete data.shopOpenedDay;
  const copy = makeStory().career;
  copy.restore(data);
  assert.equal(copy.shopDays, 0);
});
