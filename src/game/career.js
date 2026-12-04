// La carriera di Gennaro: calendario, assunzioni, consegne, licenziamenti e
// spese per vivere. Logica pura, senza DOM né canvas: riceve il tempo e la
// posizione del fattorino e notifica ciò che succede tramite `onEvent`.

import { pick, randInt, randRange, shuffle } from '../core/math.js';

const round2 = (v) => Math.round(v * 100) / 100;
const sum = (list, fn) => list.reduce((acc, x) => acc + fn(x), 0);

export const PICKUP_RANGE = 48; // px dalla porta della pizzeria
export const DELIVERY_RANGE = 44; // px dal portone del cliente
export const MAX_HANDOFF_SPEED = 110; // px/s: per consegnare bisogna rallentare

/** Split `total` pizzas among `families`, each getting at least 1 and at most `max`. */
export function splitPizzas(total, families, max, rng = Math.random) {
  if (total < families || total > families * max) throw new RangeError(`can't split ${total} pizzas`);
  const counts = Array(families).fill(1);
  for (let left = total - families; left > 0; left--) {
    const open = counts.map((c, i) => (c < max ? i : -1)).filter((i) => i >= 0);
    counts[pick(open, rng)]++;
  }
  return counts;
}

export const orderValue = (order) => round2(sum(order.pizzas, (p) => p.prezzo));

const emptyLedger = (day) => ({
  day,
  orders: [],
  pay: { base: 0, commission: 0, tips: 0, bonus: 0, special: 0 },
  delivered: 0,
  missed: 0,
});

/**
 * Order kinds: the normal job, a one-off run for another pizzeria, the footballer's pizza and the
 * secret mission of day 10 (the pizza for the Dio del Calcio, inside the stadium).
 */
export const OrderKind = Object.freeze({
  REGULAR: 'regular',
  SIDE: 'side',
  FOOTBALLER: 'footballer',
  LEGEND: 'legend',
  VIP: 'vip',
  STORY: 'story', // le 2 Margherite per il Pontile Nord (la storia di Lucia)
  MYTH: 'myth', // la Sirena Partenope (giorno 15) e Virgilio (giorno 20): una pizza, un prezzo tutto loro
});

/** Gennaro's own pizzeria, once he opens it. */
export const OWN_SHOP_ID = 'gennaro';

/** Orders that belong to the job (the others don't make the employer angry, nor stay behind if you quit). */
const isJobOrder = (o) => o.kind === OrderKind.REGULAR || o.kind === OrderKind.FOOTBALLER || o.kind === OrderKind.VIP;

export class Career {
  /**
   * `stadium`: the address of the pitch, where the secret mission ends ({ x, y, label… }).
   * `vips`: the special customers, [{ name, address, afterShop, ring }], each waiting next to a monument.
   * `myths`: where the legendary customers wait, { sirena: address, virgilio: address }.
   */
  constructor({
    pizzerias,
    menu,
    surnames,
    rules,
    findAddress,
    stadium = null,
    vips = [],
    myths = {},
    blessed = false,
    rng = Math.random,
    onEvent = () => {},
  }) {
    Object.assign(this, { pizzerias, menu, surnames, rules, findAddress, stadium, vips, myths, rng, onEvent });
    // Benedetto dal Dio del Calcio: ogni calciatore dà una mancia. Vale per sempre, anche nelle partite nuove.
    this.blessed = blessed;
    this.time = 0; // secondi di gioco dall'inizio
    this.status = 'unemployed'; // unemployed | employed | broke
    this.employer = null;
    this.job = null; // { pizzeria, nextOrderAt, earlyOrder }
    this.orders = []; // tutti gli ordini della giornata (aperti e chiusi)
    this.bannedUntil = new Map(); // id → giorno da cui potrebbe riassumerti
    this.openings = []; // chi assume oggi: Gennaro non lo sa finché non chiede
    this.asked = new Set(); // pizzerie a cui ha già chiesto (da quando sono cambiate le offerte)
    this.wallet = 0;
    this.daysInRed = 0;
    this.ordersCreated = 0;
    this.boosts = []; // bonus del calciatore: [{ until }] in secondi di gioco
    this.sideAsked = new Map(); // pizzeria → quando ha chiesto l'ultima volta un lavoretto
    this.tunedVespas = new Set(); // Vespe modificate in officina
    this.legendFired = false; // la missione segreta arriva una volta sola
    this.dayOrders = 0; // ordini del datore di lavoro arrivati oggi
    this.footballerDay = 0; // l'ultimo giorno in cui è arrivato il calciatore
    this.soldOutDay = 0; // il giorno in cui la pizzeria ha finito tutto (già annunciato)
    this.vipDay = 0; // l'ultimo giorno in cui ha chiamato un cliente speciale (uno al giorno)
    this.vipVisits = new Map(); // cliente speciale → quante volte Gennaro gli ha portato le pizze
    this.stageLeft = rules.stage?.orders ?? 0; // le prime consegne della partita sono di prova (non pagate)
    this.debts = []; // rate da pagare a fine giornata: [{ label, amount, daysLeft }]
    this.ownShop = null; // la pizzeria di Gennaro, quando la apre
    this.shopBought = false; // pagata, ma non ancora aperta (Gennaro sceglie dove)
    this.shopOpenedDay = 0; // il giorno in cui ha aperto la pizzeria
    this.ringBought = false; // l'anello della principessa, da Maestro Saverio
    this.married = false; // sposato con Lucia, sopra Castel dell'Ovo
    this.mythsDone = new Set(); // la Sirena e Virgilio chiamano una volta sola
    this.dayDeliveries = 0; // famiglie servite oggi (Virgilio chiama dopo la 6ª del giorno 20)
    this.timeLimit = null; // se non è null, il tempo non va oltre: la storia ha fermato il giorno
    this.ledger = emptyLedger(1); // conti della giornata in corso
    this.rollOpenings();
  }

  // ---------------------------------------------------------------- calendar
  get day() {
    return Math.floor(this.time / this.rules.dayLength) + 1;
  }

  get dayTimeLeft() {
    return this.rules.dayLength - (this.time % this.rules.dayLength);
  }

  endDay() {
    const { rules } = this;
    const ledger = this.ledger;
    const living = round2(randRange(...(this.ownShop ? rules.ownShop.livingCost : rules.livingCost), this.rng));
    // Rate (Vespa, pizzeria) e licenza: si pagano ogni sera.
    const charges = this.debts.map((d) => ({ label: d.label, amount: d.amount }));
    for (const d of this.debts) d.daysLeft--;
    this.debts = this.debts.filter((d) => d.daysLeft > 0);
    if (this.ownShop) charges.push({ label: 'Licenza della pizzeria', amount: rules.ownShop.licence });
    this.wallet = round2(this.wallet - living - sum(charges, (c) => c.amount));
    this.daysInRed = this.wallet < 0 ? this.daysInRed + 1 : 0;
    const pay = ledger.pay;
    this.emit('dayEnded', {
      ledger,
      earned: round2(pay.base + pay.commission + pay.tips + pay.bonus + (pay.special ?? 0)),
      living,
      charges,
      wallet: this.wallet,
      daysInRed: this.daysInRed,
    });
    this.ledger = emptyLedger(ledger.day + 1);
    this.dayOrders = 0;
    this.dayDeliveries = 0;
    this.orders = this.activeOrders;
    this.boosts = this.boosts.filter((b) => b.until > this.time);

    if (this.daysInRed >= rules.maxDaysInRed) {
      this.status = 'broke';
      this.employer = null;
      this.job = null;
      this.orders = this.activeOrders; // il tempo si ferma: niente più consegne
      this.emit('gameOver', { reason: 'broke' });
    } else if (this.status === 'unemployed') {
      this.rollOpenings(); // ogni mattina cambia chi cerca un fattorino
    }
  }

  // ---------------------------------------------------------------- hiring
  pizzeria(id) {
    return this.pizzerias.find((p) => p.id === id);
  }

  isBanned(id) {
    return (this.bannedUntil.get(id) ?? 0) > this.day;
  }

  rollOpenings() {
    const candidates = this.pizzerias.filter((p) => !this.isBanned(p.id) && p.id !== OWN_SHOP_ID).map((p) => p.id);
    this.openings = shuffle(candidates, this.rng).slice(0, this.rules.openings);
    this.asked.clear();
  }

  /**
   * What Gennaro knows about a pizzeria. Whether it is hiring stays
   * 'unknown' until he walks in and asks.
   */
  standingWith(id) {
    if (this.employer === id) return 'employer';
    if (this.isBanned(id)) return 'banned';
    if (this.status !== 'unemployed') return 'busy';
    if (!this.asked.has(id)) return 'unknown';
    return this.openings.includes(id) ? 'hiring' : 'notHiring';
  }

  /** Gennaro asks at the counter. Returns the (now known) standing. */
  ask(id) {
    if (this.status === 'unemployed' && !this.isBanned(id)) this.asked.add(id);
    return this.standingWith(id);
  }

  hire(id) {
    if (this.status !== 'unemployed' || this.isBanned(id) || !this.openings.includes(id)) return false;
    this.status = 'employed';
    this.employer = id;
    this.openings = [];
    this.asked.clear();
    this.job = { pizzeria: this.pizzeria(id), nextOrderAt: this.time, earlyOrder: false };
    this.emit('hired', { pizzeria: this.job.pizzeria });
    return true;
  }

  /** Gennaro se ne va: quella pizzeria non lo riprende per `rehireAfterDays` giorni. */
  quit() {
    if (this.status !== 'employed' || this.ownShop) return false; // dalla propria pizzeria non ci si licenzia
    this.leaveJob('quit');
    return true;
  }

  leaveJob(reason) {
    const job = this.job;
    for (const order of this.activeOrders) if (isJobOrder(order)) this.closeOrder(order, { judged: false });
    this.bannedUntil.set(job.pizzeria.id, this.day + this.rules.rehireAfterDays);
    this.employer = null;
    this.job = null;
    this.status = 'unemployed';
    this.rollOpenings();
    this.emit(reason, { pizzeria: job.pizzeria, rehireDay: this.day + this.rules.rehireAfterDays });
  }

  // ---------------------------------------------------------------- orders
  get activeOrders() {
    return this.orders.filter((o) => o.state === 'open');
  }

  get nextOrderIn() {
    return this.job ? Math.max(0, this.job.nextOrderAt - this.time) : null;
  }

  /** Builds an order and puts it on the board. `counts[i]` pizzas for family i. */
  addOrder({ kind, pizzeria, counts, time, families, addressOptions = {}, addresses }) {
    const { rng } = this;
    const names = families ?? shuffle(this.surnames, rng);
    const taken = [pizzeria.pos];
    const stops = counts.map((n, i) => {
      const address = addresses?.[i] ?? this.findAddress(rng, taken, { from: pizzeria.pos, ...addressOptions });
      taken.push([address.x, address.y]);
      const pizzas = Array.from({ length: n }, () => pick(this.menu, rng));
      return { family: names[i], address, pizzas, delivered: false, deliveredAt: null, tip: 0 };
    });
    const order = {
      number: ++this.ordersCreated,
      kind,
      pizzeria,
      createdAt: this.time,
      deadline: this.time + time,
      pickedUp: false,
      legStart: null, // da quando corre il minuto per la mancia della prossima famiglia
      state: 'open', // open | done | failed
      stops,
      pizzaCount: counts.reduce((a, b) => a + b, 0),
    };
    this.orders.push(order);
    return order;
  }

  /** Next order from the employer: usually a normal one, once in a while a special customer or the footballer. */
  createOrder() {
    const { rules, rng, job } = this;
    if (this.stageLeft > 0 && !this.ownShop) return this.createStageOrder(); // nella pizzeria sua niente prova
    // Dal giorno 24, con la pizzeria aperta da 5 giorni, chiamano solo i clienti speciali.
    if (this.vipOnly) {
      const vip = this.nextVip();
      if (vip) return this.postOrder(this.addVipOrder(vip));
    }
    const forced = this.scheduledKind();
    const vip = forced ? (forced === OrderKind.VIP ? this.nextVip() : null) : this.rollVip();
    const footballer = forced ? forced === OrderKind.FOOTBALLER : !vip && rng() < rules.footballer.chance;
    let order;
    if (vip) {
      order = this.addVipOrder(vip);
    } else if (footballer) {
      order = this.addOrder({
        kind: OrderKind.FOOTBALLER,
        pizzeria: job.pizzeria,
        counts: [1],
        time: rules.footballer.time,
        families: [rules.footballer.name],
        addressOptions: { maxDist: rules.footballer.maxDistance },
      });
      this.footballerDay = this.day;
    } else {
      // Con la Vespa truccata gli ordini sono più grandi: fino a 5 famiglie e 12 pizze.
      const big = this.hasTunedVespa && rules.tuning.familiesPerOrder;
      const families = big ? rules.tuning.familiesPerOrder : rules.familiesPerOrder;
      const total = randInt(...(big ? rules.tuning.pizzasPerOrder : rules.pizzasPerOrder), rng);
      order = this.addOrder({
        kind: OrderKind.REGULAR,
        pizzeria: job.pizzeria,
        counts: splitPizzas(total, families, rules.maxPizzasPerFamily, rng),
        time: rules.orderTime,
      });
    }
    return this.postOrder(order);
  }

  /** A special customer's 7 pizzas, from Gennaro's pizzeria. */
  addVipOrder(vip) {
    const { rules } = this;
    const order = this.addOrder({
      kind: OrderKind.VIP,
      pizzeria: this.job.pizzeria,
      counts: [rules.vip.pizzas],
      time: rules.orderTime, // per ritirarle; dal ritiro ci sono solo `vip.time` secondi
      families: [vip.name],
      addresses: [vip.address],
    });
    order.vip = vip.name;
    this.vipDay = this.day;
    return order;
  }

  postOrder(order) {
    const { job } = this;
    job.nextOrderAt = this.time + this.rules.orderInterval;
    job.earlyOrder = false;
    this.dayOrders++;
    this.emit('orderCreated', { order });
    return order;
  }

  /** Stage: an ordinary order, but unpaid. The pizzaiolo explains the rules a bit at a time. */
  createStageOrder() {
    const { rules, rng, job } = this;
    const total = randInt(...rules.pizzasPerOrder, rng);
    const order = this.addOrder({
      kind: OrderKind.REGULAR,
      pizzeria: job.pizzeria,
      counts: splitPizzas(total, rules.familiesPerOrder, rules.maxPizzasPerFamily, rng),
      time: rules.orderTime,
    });
    order.stage = rules.stage.orders - this.stageLeft + 1; // 1, 2, 3
    this.stageLeft--;
    return this.postOrder(order);
  }

  /** Still doing the unpaid trial deliveries (orders in progress included)? */
  get onStage() {
    return this.stageLeft > 0 || this.activeOrders.some((o) => o.stage);
  }

  // ---------------------------------------------------------------- daily schedule
  /** Can today's special customer still call? (Never on day 1, once a day.) */
  get vipAvailable() {
    const v = this.rules.vip;
    return !!v && this.vips.length > 0 && this.day >= v.fromDay && this.vipDay !== this.day;
  }

  /**
   * The 11th order of the day is the footballer's (if he hasn't come yet today), otherwise the special
   * customer's; the 12th is the special customer's if they haven't called yet. Null: left to chance.
   */
  scheduledKind() {
    const s = this.rules.schedule;
    if (!s) return null;
    const n = this.dayOrders + 1;
    if (n === s.footballerAt && this.footballerDay !== this.day) return OrderKind.FOOTBALLER;
    if (s.vipBy.includes(n)) return this.vipAvailable ? OrderKind.VIP : OrderKind.REGULAR;
    return null;
  }

  /** After the last order of the day the customers have eaten everything: no more orders until tomorrow. */
  get soldOut() {
    const max = this.rules.schedule?.maxOrders;
    return !!max && this.status === 'employed' && this.dayOrders >= max;
  }

  /** The pizzaiolo has announced that everything is gone: until tomorrow, extra deliveries elsewhere. */
  get closedToday() {
    return this.soldOut && this.soldOutDay === this.day;
  }

  // ---------------------------------------------------------------- special customers
  /** Chance that the next order is a special customer: 0 on day 1, once one has called today, or before the 4th order. */
  get vipChance() {
    const v = this.rules.vip;
    if (!this.vipAvailable) return 0;
    if (this.dayTimeLeft <= v.lateWindow) return v.lateChance;
    return this.dayOrders >= v.afterOrders ? v.chance : 0;
  }

  /** Rolls for a special customer; returns who calls (or null). */
  rollVip() {
    const chance = this.vipChance;
    if (!chance || this.rng() >= chance) return null;
    return this.nextVip();
  }

  /**
   * Lucia first, and only once: her delivery is part of her story (only until `firstUntilDay`, before she
   * calls for the Margherite). Then someone Gennaro hasn't met yet; once he knows them all, anyone. The
   * `afterShop` customers call only once Gennaro has opened his own pizzeria. Null: nobody can call.
   */
  nextVip() {
    const { vips, rng } = this;
    const v = this.rules.vip;
    const met = (c) => (this.vipVisits.get(c.name) ?? 0) > 0;
    const first = vips.find((c) => c.name === v.first);
    if (first && !met(first) && this.day <= (v.firstUntilDay ?? Infinity)) return first;
    // Maestro Saverio, l'orefice: una volta sola, quando è il momento dell'anello.
    const jeweller = vips.find((c) => c.ring);
    if (jeweller && !met(jeweller) && this.ringTime) return jeweller;
    const open = vips.filter((c) => c !== first && !c.ring && (!c.afterShop || this.ownShop));
    if (!open.length) return null;
    const unmet = open.filter((c) => !met(c));
    return pick(unmet.length ? unmet : open, rng);
  }

  // ---------------------------------------------------------------- Lucia e il matrimonio
  /** Full days since Gennaro opened his own pizzeria (0 without one). */
  get shopDays() {
    return this.ownShop ? this.day - this.shopOpenedDay : 0;
  }

  /** Is the shop old enough, on a day late enough? `step` is one of rules.wedding's { day, shopDays }. */
  weddingStep(step) {
    return !!step && !!this.ownShop && this.day >= step.day && this.shopDays >= step.shopDays;
  }

  /** From day 24, with the pizzeria open for 5 days: only special customers call. */
  get vipOnly() {
    return this.weddingStep(this.rules.wedding?.vipOnly) && this.job?.pizzeria === this.ownShop;
  }

  /** From day 28, with the pizzeria open for 7 days: Maestro Saverio calls, once, about the ring. */
  get ringTime() {
    return this.weddingStep(this.rules.wedding?.ring) && !this.ringBought;
  }

  /** Maestro Saverio's ring: the princess's, for 5000 €. */
  buyRing() {
    const cost = this.rules.wedding.ring.cost;
    if (this.ringBought || this.wallet < cost || this.status === 'broke') return false;
    this.wallet = round2(this.wallet - cost);
    this.ringBought = true;
    this.emit('ringBought', { cost });
    return true;
  }

  // ---------------------------------------------------------------- la Sirena e Virgilio
  /** Is this legendary customer due right now? (Once per game, on their day.) */
  mythDue(id) {
    const m = this.rules.myths?.[id];
    return !!m && !!this.myths[id] && !this.mythsDone.has(id) && this.day === m.day;
  }

  /**
   * One pizza for a legendary customer, at their own price. From Gennaro's pizzeria, or (out of work) from the
   * nearest one that still lets him in. Not a job order: losing it gets nobody fired.
   */
  addMythOrder(id, courier) {
    const m = this.rules.myths[id];
    this.mythsDone.add(id);
    const dist = (p) => Math.hypot(p.pos[0] - courier.x, p.pos[1] - courier.y) || 0;
    const shops = this.pizzerias.filter((p) => !this.isBanned(p.id) && p.id !== OWN_SHOP_ID);
    const pizzeria = this.job?.pizzeria ?? [...shops].sort((a, b) => dist(a) - dist(b))[0] ?? this.pizzerias[0];
    const order = this.addOrder({
      kind: OrderKind.MYTH,
      pizzeria,
      counts: [1],
      time: m.time,
      families: [m.name],
      addresses: [this.myths[id]],
    });
    order.stops[0].pizzas = [this.menu.find((p) => p.nome === m.pizza) ?? this.menu[0]];
    Object.assign(order, { myth: id, fixedPay: m.pay });
    return order;
  }

  /**
   * The Sirena is the first order of day 15 (out of work, she calls after a minute); Virgilio calls on day 20,
   * after the 6th family served that day.
   */
  maybeStartMyths(courier) {
    const elapsed = this.rules.dayLength - this.dayTimeLeft;
    const start = (id) => this.emit('orderCreated', { order: this.addMythOrder(id, courier) });
    if (this.mythDue('sirena') && (this.job ? this.dayOrders > 0 : elapsed >= this.rules.myths.sirena.callAfter))
      start('sirena');
    if (this.mythDue('virgilio') && this.dayDeliveries >= this.rules.myths.virgilio.afterDeliveries) start('virgilio');
  }

  // ---------------------------------------------------------------- side jobs
  /** Can this pizzeria be asked for a one-off delivery right now? */
  canAskSideJob(id) {
    if (this.status === 'broke' || this.employer === id || this.isBanned(id)) return false;
    if (this.activeOrders.some((o) => o.kind === OrderKind.SIDE)) return false;
    const last = this.sideAsked.get(id);
    return last === undefined || this.time - last >= this.rules.sideJob.cooldown;
  }

  /** Gennaro asks another pizzeria for a delivery: 25% they have one. */
  askSideJob(id) {
    if (!this.canAskSideJob(id)) return false;
    this.sideAsked.set(id, this.time);
    // A pizzeria chiusa per oggi, le altre pizzerie hanno sempre qualcosa da consegnare.
    const chance = this.closedToday ? this.rules.schedule.sideJobChance : this.rules.sideJob.chance;
    return this.rng() < chance;
  }

  /** He takes the job: the pizzas are handed over at the counter, right now. */
  takeSideJob(id) {
    const { rules } = this;
    const order = this.addOrder({
      kind: OrderKind.SIDE,
      pizzeria: this.pizzeria(id),
      counts: [rules.sideJob.pizzas],
      time: rules.sideJob.time,
      addressOptions: { minDist: rules.sideJob.minDistance },
    });
    this.emit('orderCreated', { order });
    this.pickUp(order);
    return order;
  }

  pickUp(order) {
    order.pickedUp = true;
    order.legStart = this.time;
    if (order.kind === OrderKind.VIP) {
      // Il cliente speciale aspetta poco: 80 secondi dal ritiro. E 30 secondi dopo arriva già il prossimo ordine.
      const { vip } = this.rules;
      order.deadline = this.time + vip.time;
      const job = this.job;
      if (job && job.pizzeria === order.pizzeria)
        job.nextOrderAt = Math.min(job.nextOrderAt, this.time + vip.nextOrderAfterPickup);
    }
    this.emit('pickedUp', { order });
  }

  // ---------------------------------------------------------------- secret mission
  /**
   * Day 10, after 10 minutes: someone wants a pizza inside the stadium. From the employer if Gennaro has a
   * job, otherwise from the pizzeria next to the stadium. Once per game.
   */
  maybeStartLegend() {
    const { legend } = this.rules;
    if (this.legendFired || !legend || !this.stadium) return null;
    if (this.day !== legend.day || this.rules.dayLength - this.dayTimeLeft < legend.after) return null;
    this.legendFired = true;
    const pizzeria = this.job?.pizzeria ?? this.pizzeria(legend.pizzeria);
    const order = this.addOrder({
      kind: OrderKind.LEGEND,
      pizzeria,
      counts: [1],
      time: legend.time,
      families: [legend.name],
      addresses: [this.stadium],
    });
    this.emit('orderCreated', { order });
    return order;
  }

  // ---------------------------------------------------------------- footballer bonus
  /** Pay multiplier from the footballer's gratitude: +20% for each active bonus. */
  get payMultiplier() {
    return 1 + this.rules.footballer.bonus * this.boosts.filter((b) => b.until > this.time).length;
  }

  get boostUntil() {
    const live = this.boosts.filter((b) => b.until > this.time);
    return live.length ? Math.max(...live.map((b) => b.until)) : null;
  }

  // ---------------------------------------------------------------- officina
  isTuned(vespa) {
    return this.tunedVespas.has(vespa);
  }

  get hasTunedVespa() {
    return this.tunedVespas.size > 0;
  }

  /**
   * Fuorigrotta: the mechanic soups up this Vespa (×1.2, bigger orders). `plan`: 'full' pays everything now,
   * 'installments' pays the deposit now and the rest a bit every evening.
   */
  tune(vespa, plan = 'full') {
    const { tuning } = this.rules;
    const now = plan === 'installments' ? tuning.deposit : tuning.cost;
    if (!vespa || this.isTuned(vespa) || this.wallet < now || this.status === 'broke') return false;
    this.wallet = round2(this.wallet - now);
    if (plan === 'installments') this.addDebt('Rata della Vespa', tuning.installment);
    this.tunedVespas.add(vespa);
    this.emit('tuned', { vespa, cost: now, plan });
    return true;
  }

  addDebt(label, { amount, days }) {
    this.debts.push({ label, amount, daysLeft: days });
  }

  // ---------------------------------------------------------------- la pizzeria di Gennaro
  /** Pays for his own pizzeria ('full' or 'installments'); then he chooses where to open it. */
  buyShop(plan = 'full') {
    const { ownShop } = this.rules;
    const now = plan === 'installments' ? ownShop.deposit : ownShop.cost;
    if (this.ownShop || this.shopBought || this.wallet < now || this.status === 'broke') return false;
    this.wallet = round2(this.wallet - now);
    if (plan === 'installments') this.addDebt('Rata della pizzeria', ownShop.installment);
    this.shopBought = true;
    this.emit('shopBought', { cost: now, plan });
    return true;
  }

  /** Is this a good spot for the new pizzeria (far enough from the others)? */
  canOpenShopAt([x, y]) {
    const min = this.rules.ownShop.minDistance;
    return (
      this.shopBought && !this.ownShop && this.pizzerias.every((p) => Math.hypot(p.pos[0] - x, p.pos[1] - y) >= min)
    );
  }

  /** Opens the pizzeria at `pos`: from now on the orders come from here, and Gennaro keeps half of each. */
  openOwnShop(pos, look = {}) {
    if (!this.canOpenShopAt(pos)) return false;
    // Lascia il vecchio lavoro senza litigare: nessuna pizzeria gli chiude la porta.
    for (const order of this.activeOrders) if (isJobOrder(order)) this.closeOrder(order, { judged: false });
    const shop = this.addOwnShop({ id: OWN_SHOP_ID, name: "Pizzeria 'O Gennaro", color: '#ff6fd8', ...look, pos });
    this.status = 'employed';
    this.employer = shop.id;
    this.openings = [];
    this.stageLeft = 0;
    this.shopOpenedDay = this.day;
    this.job = { pizzeria: shop, nextOrderAt: this.time, earlyOrder: false };
    this.emit('shopOpened', { pizzeria: shop });
    return true;
  }

  addOwnShop(shop) {
    this.ownShop = shop;
    this.shopBought = false;
    if (!this.pizzeria(shop.id)) this.pizzerias.push(shop);
    return shop;
  }

  // ---------------------------------------------------------------- officina di Via Gianturco
  /** € to bring a dented Vespa back to full speed. */
  repairCost(vespa) {
    const lost = 1 - (vespa?.condition ?? 1);
    return Math.ceil(Math.round(lost * 1000) / 10) * this.rules.repair.costPerPoint;
  }

  repair(vespa) {
    const cost = this.repairCost(vespa);
    if (!vespa || cost <= 0 || this.wallet < cost || this.status === 'broke') return false;
    this.wallet = round2(this.wallet - cost);
    vespa.condition = 1;
    this.emit('repaired', { vespa, cost });
    return true;
  }

  timeLeft(order) {
    return Math.max(0, order.deadline - this.time);
  }

  /** Seconds left to earn a tip on the next family (the minute restarts at every delivery). */
  tipTimeLeft(order) {
    if (order.legStart === null || order.kind === OrderKind.FOOTBALLER) return 0;
    return Math.max(0, order.legStart + this.rules.tipWindow - this.time);
  }

  deliver(order, stop) {
    stop.delivered = true;
    stop.deliveredAt = this.time;
    if (order.kind === OrderKind.LEGEND) {
      stop.tip = this.rules.legend.tip; // il Dio del Calcio lascia sempre la sua mancia
    } else if (order.kind === OrderKind.FOOTBALLER) {
      stop.tip = this.blessed ? this.rules.footballer.blessedTip : 0;
    } else if (order.stage || order.kind === OrderKind.STORY || order.kind === OrderKind.MYTH) {
      stop.tip = 0; // in prova niente mance; le Margherite del pontile si pagano e basta
    } else if (this.tipTimeLeft(order) > 0) {
      stop.tip = round2(orderValue(stop) * randRange(...this.rules.tipRange, this.rng));
    }
    order.legStart = this.time; // la mancia si calcola su ogni singola consegna
    this.dayDeliveries++;
    if (order.kind === OrderKind.VIP) {
      const visit = (this.vipVisits.get(order.vip) ?? 0) + 1;
      this.vipVisits.set(order.vip, visit);
      stop.visit = visit;
      // Quando chiamano solo i clienti speciali, uno su quattro dice a Gennaro di sposarsi.
      const customer = this.vips.find((c) => c.name === order.vip);
      if (this.vipOnly && !this.married && !customer?.ring)
        stop.marry = this.rng() < this.rules.wedding.vipOnly.marryChance;
    }
    this.emit('delivered', { order, stop });
    if (order.kind === OrderKind.LEGEND && !this.blessed) {
      this.blessed = true;
      this.emit('blessed', {});
    }
    if (order.stops.every((x) => x.delivered)) this.closeOrder(order);
  }

  /** Pays the order and, if pizzas were left undelivered, rolls for the sack. */
  closeOrder(order, { judged = true } = {}) {
    const { rules, ledger } = this;
    const delivered = order.stops.filter((x) => x.delivered);
    const missed = sum(order.stops, (x) => (x.delivered ? 0 : x.pizzas.length));
    // Al calciatore la pizza la offre la casa; le consegne di prova non si pagano.
    const free = order.kind === OrderKind.FOOTBALLER || !!order.stage;
    // Nella pizzeria sua Gennaro non ha il fisso ma tiene il 50%; le 2 Margherite del Pontile le pagano a lui.
    const own = this.ownShop && order.pizzeria === this.ownShop;
    const share = order.kind === OrderKind.STORY ? 1 : own ? rules.ownShop.share : rules.commission;
    const pay = {
      base: delivered.length && !free && !own && order.kind !== OrderKind.STORY ? rules.basePay : 0, // il fisso solo se hai consegnato qualcosa
      commission: free ? 0 : round2(share * sum(delivered, orderValue)),
      tips: round2(sum(delivered, (x) => x.tip)),
    };
    // La consegna extra vale il doppio; il bonus del calciatore si aggiunge a tutto.
    const extra = order.kind === OrderKind.SIDE ? (rules.sideJob.payMultiplier ?? 1) : 1;
    pay.bonus = round2((pay.base + pay.commission + pay.tips) * (extra * this.payMultiplier - 1));
    // La Sirena e Virgilio pagano quello che vogliono loro: niente fisso, percentuale né bonus.
    pay.special = 0;
    if (order.fixedPay != null) {
      Object.assign(pay, { base: 0, commission: 0, tips: 0, bonus: 0 });
      pay.special = delivered.length ? order.fixedPay : 0;
    }
    pay.total = round2(pay.base + pay.commission + pay.tips + pay.bonus + pay.special);

    Object.assign(order, { state: missed ? 'failed' : 'done', pay, missed });
    ledger.orders.push(order);
    ledger.pay.base += pay.base;
    ledger.pay.commission = round2(ledger.pay.commission + pay.commission);
    ledger.pay.tips = round2(ledger.pay.tips + pay.tips);
    ledger.pay.bonus = round2(ledger.pay.bonus + pay.bonus);
    ledger.pay.special = round2((ledger.pay.special ?? 0) + pay.special);
    ledger.delivered += order.pizzaCount - missed;
    ledger.missed += missed;
    this.wallet = round2(this.wallet + pay.total);
    this.emit('orderClosed', { order, pay, missed });

    if (order.kind === OrderKind.FOOTBALLER && !missed) {
      // Il calciatore ringrazia: per i prossimi 2 giorni si guadagna il 20% in più (si accumula).
      const until = (this.day + rules.footballer.bonusDays) * rules.dayLength;
      this.boosts.push({ until });
      this.emit('boost', { until, multiplier: this.payMultiplier });
    }

    // Un lavoretto per un'altra pizzeria: chi ti ha assunto non ti licenzia per quello.
    if (judged && missed && !order.stage && !own && isJobOrder(order) && order.pizzeria.id === this.employer) {
      let fired = false;
      for (let k = 0; k < missed && !fired; k++) fired = this.rng() < rules.firingChancePerPizza;
      if (fired) this.leaveJob('fired');
    }
  }

  // ---------------------------------------------------------------- tick
  /** Advance the clock. `courier` = { x, y, speed } in world px. */
  update(dt, courier) {
    if (this.status === 'broke') return;
    // La storia può fermare il giorno: il tempo non va oltre `timeLimit`.
    this.time =
      this.timeLimit === null ? this.time + dt : Math.max(this.time, Math.min(this.time + dt, this.timeLimit));
    while (this.status !== 'broke' && this.day > this.ledger.day) this.endDay();
    if (this.status === 'broke') return;

    const job = this.job;
    if (job && !this.soldOut && this.time >= job.nextOrderAt) {
      // Il giorno 15 il primo ordine è della Sirena Partenope.
      if (this.mythDue('sirena') && this.dayOrders === 0) this.postOrder(this.addMythOrder('sirena', courier));
      else this.createOrder();
    }
    this.maybeStartLegend();
    this.maybeStartMyths(courier);

    const near = ([x, y], range) => Math.hypot(courier.x - x, courier.y - y) < range;
    for (const order of this.activeOrders) {
      if (order.state !== 'open') continue; // chiuso un attimo fa (licenziato)
      if (!order.pickedUp) {
        if (near(order.pizzeria.pos, PICKUP_RANGE)) this.pickUp(order);
      } else if (courier.speed < MAX_HANDOFF_SPEED) {
        for (const stop of order.stops) {
          if (stop.delivered || order.state !== 'open') continue;
          if (near([stop.address.x, stop.address.y], DELIVERY_RANGE)) this.deliver(order, stop);
        }
      }
      if (order.state === 'open' && this.time >= order.deadline) this.closeOrder(order);
    }

    if (!job || this.job !== job) return;
    const ownOrders = this.activeOrders.filter(isJobOrder);
    // Consegnati gli ultimi ordini: il pizzaiolo annuncia che per oggi è finito tutto.
    if (this.soldOut) {
      if (!ownOrders.length && this.soldOutDay !== this.day) {
        this.soldOutDay = this.day;
        this.emit('soldOut', { pizzeria: job.pizzeria });
      }
      return;
    }
    // Tornato in pizzeria a mani vuote prima del prossimo ordine? Ne arriva uno a breve.
    const [, maxDelay] = this.rules.earlyOrderDelay;
    if (near(job.pizzeria.pos, PICKUP_RANGE) && !ownOrders.length && job.nextOrderAt > this.time + maxDelay) {
      job.nextOrderAt = this.time + randRange(...this.rules.earlyOrderDelay, this.rng);
      job.earlyOrder = true;
      this.emit('earlyOrder', { in: job.nextOrderAt - this.time });
    }
  }

  // ---------------------------------------------------------------- save / load
  /** Plain JSON snapshot. `vespas` is the list the tuned Vespas are looked up in. */
  serialize(vespas = []) {
    const orderJson = (o) => ({ ...o, pizzeria: o.pizzeria.id });
    const byNumber = new Map([...this.ledger.orders, ...this.orders].map((o) => [o.number, o]));
    return {
      time: this.time,
      status: this.status,
      employer: this.employer,
      job: this.job && { nextOrderAt: this.job.nextOrderAt, earlyOrder: this.job.earlyOrder },
      orders: [...byNumber.values()].map(orderJson),
      today: this.orders.map((o) => o.number),
      ledger: { ...this.ledger, orders: this.ledger.orders.map((o) => o.number) },
      bannedUntil: [...this.bannedUntil],
      openings: this.openings,
      asked: [...this.asked],
      wallet: this.wallet,
      daysInRed: this.daysInRed,
      ordersCreated: this.ordersCreated,
      boosts: this.boosts,
      sideAsked: [...this.sideAsked],
      tuned: [...this.tunedVespas].map((v) => vespas.indexOf(v)).filter((i) => i >= 0),
      legendFired: this.legendFired,
      dayOrders: this.dayOrders,
      vipDay: this.vipDay,
      footballerDay: this.footballerDay,
      soldOutDay: this.soldOutDay,
      vipVisits: [...this.vipVisits],
      stageLeft: this.stageLeft,
      debts: this.debts,
      ownShop: this.ownShop && { name: this.ownShop.name, color: this.ownShop.color, pos: this.ownShop.pos },
      shopBought: this.shopBought,
      shopOpenedDay: this.shopOpenedDay,
      ringBought: this.ringBought,
      married: this.married,
      mythsDone: [...this.mythsDone],
      dayDeliveries: this.dayDeliveries,
      timeLimit: this.timeLimit,
    };
  }

  /** Restores a snapshot made by `serialize` (same `vespas` list). */
  restore(data, vespas = []) {
    if (data.ownShop) this.addOwnShop({ id: OWN_SHOP_ID, ...data.ownShop });
    const orders = new Map(
      data.orders.map((o) => [o.number, { ...o, pizzeria: this.pizzeria(o.pizzeria) ?? this.pizzerias[0] }]),
    );
    const known = (numbers) => numbers.map((n) => orders.get(n)).filter(Boolean);
    Object.assign(this, {
      time: data.time,
      status: data.status,
      employer: data.employer,
      job: data.job && data.employer ? { ...data.job, pizzeria: this.pizzeria(data.employer) } : null,
      orders: known(data.today),
      ledger: { ...data.ledger, orders: known(data.ledger.orders) },
      bannedUntil: new Map(data.bannedUntil),
      openings: data.openings,
      asked: new Set(data.asked),
      wallet: data.wallet,
      daysInRed: data.daysInRed,
      ordersCreated: data.ordersCreated,
      boosts: data.boosts,
      sideAsked: new Map(data.sideAsked),
      tunedVespas: new Set(data.tuned.map((i) => vespas[i]).filter(Boolean)),
      legendFired: !!data.legendFired,
      dayOrders: data.dayOrders ?? 0,
      vipDay: data.vipDay ?? 0,
      footballerDay: data.footballerDay ?? 0,
      soldOutDay: data.soldOutDay ?? 0,
      vipVisits: new Map(data.vipVisits ?? []),
      stageLeft: data.stageLeft ?? 0, // i salvataggi di prima dello stage non lo rifanno
      debts: data.debts ?? [],
      shopBought: !!data.shopBought,
      // Una pizzeria aperta prima che si contassero i giorni: conta da oggi.
      shopOpenedDay: data.shopOpenedDay ?? (data.ownShop ? Math.floor(data.time / this.rules.dayLength) + 1 : 0),
      ringBought: !!data.ringBought,
      married: !!data.married,
      mythsDone: new Set(data.mythsDone ?? []),
      dayDeliveries: data.dayDeliveries ?? 0,
      timeLimit: data.timeLimit ?? null,
    });
    if (this.status === 'employed' && !this.job) this.status = 'unemployed';
  }

  emit(type, data) {
    this.onEvent({ type, ...data });
  }
}
