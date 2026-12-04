// La storia di Gennaro e Lucia. Logica pura, come la carriera: riceve la posizione del fattorino,
// ferma o fa ripartire il tempo della carriera e notifica le scene tramite `onEvent`. Le scene vere
// (fumetti, baci, la ragazza in Vespa) le recita main.js e poi chiama `finishPier` / `finishCastle`.
//
//   giorni 3-4  Lucia passa in Vespa e saluta Gennaro (2 volte il 3°, 3 volte il 4°): «Ma chesta chi è?»
//   giorno 5    dopo 15 minuti una telefonata: 2 Margherite al Pontile Nord. Al ritiro il pizzaiolo lo
//               licenzia («te si' miso in proprio!»), il giorno si ferma; al pontile c'è Lucia e il bacio.
//   giorni 6-7  Lucia passa una volta; se la Vespa non è truccata gli dice di truccarla.
//   giorno 8    solo con la Vespa truccata: a fine giornata il tempo si ferma finché Gennaro non va a
//               Castel dell'Ovo, sale a piedi con lei e si fidanzano. Altrimenti la storia finisce qui.
//   giorno 12+  Gennaro vuole mettersi in proprio: comprata la pizzeria, il giorno si ferma finché non
//               sceglie dove aprirla; Lucia sta fuori dal locale.
//   giorno 20+  (pizzeria aperta da 3 giorni) Lucia gli chiede se pensa al matrimonio.
//   giorno 24+  (aperta da 5 giorni) chiamano solo i clienti speciali, e uno su 4 gli dice di sposarsi.
//   giorno 28+  (aperta da 7 giorni) Maestro Saverio, a Borgo Orefici, compra le pizze e offre l'anello della
//               principessa per 5000 €. Comprato l'anello, il giorno si ferma: Lucia lo aspetta sopra Castel
//               dell'Ovo, si entra a piedi e lassù si sposano, con Virgilio che li sposa e la Sirena Partenope
//               nel mare.

import { OrderKind } from './career.js';

export const Phase = Object.freeze({
  START: 'start', // prima della telefonata
  CALL: 'call', // telefonata ricevuta: le Margherite sono da ritirare
  PIER: 'pier', // licenziato, tempo fermo: le Margherite vanno al Pontile Nord
  PIER_SCENE: 'pierScene', // al pontile con Lucia
  MET: 'met', // conosce Lucia
  CASTLE: 'castle', // fine del giorno 8: lei aspetta sotto Castel dell'Ovo
  CLIMB: 'castleClimb', // si sale a piedi
  TOP: 'castleTop', // in cima: il bacio
  ENGAGED: 'engaged', // fidanzati
  PLACING: 'placing', // pizzeria comprata, Gennaro sceglie dove aprirla
  OWNER: 'owner', // la pizzeria è aperta
  RING_OFFER: 'ringOffer', // Maestro Saverio ha offerto l'anello: Gennaro può tornare a comprarlo
  WEDDING: 'wedding', // anello comprato, tempo fermo: Lucia aspetta sopra Castel dell'Ovo
  WEDDING_TOP: 'weddingTop', // in cima: il matrimonio
  MARRIED: 'married', // sposati
  OVER: 'over', // la storia è finita (al giorno 8 la Vespa non era truccata)
});

export const MEET_RANGE = 70; // px: sotto il castello, vicino a Lucia
export const DOOR_RANGE = 44; // px: la porta del castello
export const ASK_RANGE = 200; // px: vicino alla pizzeria, dove Lucia aspetta
export const JEWELLER_RANGE = 70; // px: la bottega di Maestro Saverio

export class Story {
  /**
   * `pier`: l'indirizzo del Pontile Nord ({ x, y, label… }).
   * `castle`: { meet: [x, y], door: [x, y] } sotto Castel dell'Ovo e alla sua porta.
   * `jeweller`: { name, address } Maestro Saverio, a Borgo Orefici.
   */
  constructor({ career, pier, castle, jeweller = null, onEvent = () => {} }) {
    Object.assign(this, { career, pier, castle, jeweller, onEvent });
    this.rules = career.rules.story;
    this.phase = Phase.START;
    this.visits = {}; // giorno → quante volte Lucia è già passata
    this.orderNumber = null; // l'ordine delle 2 Margherite
    this.marriageAsked = false; // Lucia gli ha già chiesto se pensa al matrimonio
    this.atJeweller = false; // Gennaro è davanti alla bottega di Saverio (l'offerta si ripete quando ci torna)
  }

  get order() {
    return this.career.orders.find((o) => o.number === this.orderNumber) ?? null;
  }

  /** Engaged, from day 12: Gennaro can ask the pizzaioli about opening his own pizzeria. */
  get canBuyShop() {
    const { career } = this;
    return this.phase === Phase.ENGAGED && career.day >= career.rules.ownShop.fromDay && career.status !== 'broke';
  }

  /** While a scene holds the day still. */
  get frozen() {
    return [
      Phase.PIER,
      Phase.PIER_SCENE,
      Phase.CASTLE,
      Phase.CLIMB,
      Phase.TOP,
      Phase.PLACING,
      Phase.WEDDING,
      Phase.WEDDING_TOP,
    ].includes(this.phase);
  }

  /** Call after `career.update`. `courier` = { x, y, onFoot } (x is NaN in the metro or on a funicular). */
  update(courier) {
    const { career, rules } = this;
    if (!rules || career.status === 'broke') return;
    const day = career.day;
    const elapsed = career.rules.dayLength - career.dayTimeLeft;
    const near = ([x, y], range) => Math.hypot(courier.x - x, courier.y - y) < range;
    const onStreet = Number.isFinite(courier.x);

    // Lucia passa a salutare, a intervalli regolari durante la giornata.
    const plan = rules.visits[day];
    const done = this.visits[day] ?? 0;
    if (
      plan &&
      done < plan &&
      onStreet &&
      !this.frozen &&
      elapsed >= (career.rules.dayLength * (done + 1)) / (plan + 1)
    ) {
      this.visits[day] = done + 1;
      this.emit('luciaVisit', { day, visit: done + 1, tuneHint: day >= 6 && !career.hasTunedVespa });
    }

    switch (this.phase) {
      case Phase.START:
        if (day > rules.callDay) this.phase = Phase.OVER;
        else if (day === rules.callDay && elapsed >= rules.callAfter) this.call(courier);
        break;
      case Phase.CALL: {
        const order = this.order;
        if (!order) {
          this.phase = Phase.MET; // non dovrebbe succedere: la storia va avanti lo stesso
          break;
        }
        if (!order.pickedUp) break;
        // Il pizzaiolo lo vede uscire con le pizze di un cliente suo: licenziato.
        if (career.status === 'employed' && career.employer === order.pizzeria.id) career.leaveJob('storyFired');
        career.timeLimit = career.time; // il giorno si ferma
        this.phase = Phase.PIER;
        this.emit('pierWaiting', { order });
        break;
      }
      case Phase.PIER:
        if (this.order?.state === 'done') {
          this.phase = Phase.PIER_SCENE;
          this.emit('pierScene', {});
        }
        break;
      case Phase.MET:
        if (day > rules.castleDay) this.phase = Phase.OVER;
        else if (day === rules.castleDay && career.dayTimeLeft <= 1) {
          if (career.hasTunedVespa) {
            career.timeLimit = day * career.rules.dayLength - 0.5; // la giornata non finisce…
            this.phase = Phase.CASTLE;
            this.emit('castleCall', {});
          } else {
            this.phase = Phase.OVER; // …se la Vespa non è truccata, la storia finisce qui
            this.emit('storyOver', {});
          }
        }
        break;
      case Phase.CASTLE:
        if (near(this.castle.meet, MEET_RANGE)) {
          this.phase = Phase.CLIMB;
          this.emit('castleMeet', {});
        }
        break;
      case Phase.CLIMB:
        if (courier.onFoot && near(this.castle.door, DOOR_RANGE)) {
          this.phase = Phase.TOP;
          this.emit('castleTop', {});
        }
        break;
      case Phase.OWNER: {
        // Dal giorno 20, con la pizzeria aperta da 3 giorni, Lucia (fuori dal locale) gli chiede del matrimonio.
        const shop = career.ownShop;
        if (!this.marriageAsked && career.weddingStep(career.rules.wedding?.ask) && shop && near(shop.pos, ASK_RANGE)) {
          this.marriageAsked = true;
          this.emit('marriageAsk', {});
        }
        // Saverio ha avuto le sue pizze: da ora l'anello si può comprare alla sua bottega.
        if (this.jeweller && (career.vipVisits.get(this.jeweller.name) ?? 0) > 0 && !career.ringBought) {
          this.phase = Phase.RING_OFFER;
          this.atJeweller = true; // c'è già: l'offerta la fa a fine chiacchierata
        }
        break;
      }
      case Phase.RING_OFFER: {
        const here = onStreet && near([this.jeweller.address.x, this.jeweller.address.y], JEWELLER_RANGE);
        if (here && !this.atJeweller) this.emit('ringOffer', {});
        this.atJeweller = here;
        break;
      }
      case Phase.WEDDING:
        if (courier.onFoot && near(this.castle.door, DOOR_RANGE)) {
          this.phase = Phase.WEDDING_TOP;
          this.emit('weddingTop', {});
        }
        break;
    }
  }

  /** Day 5: the phone rings. Two Margherite for the Pontile Nord, from his pizzeria (or the nearest one). */
  call(courier) {
    const { career } = this;
    const shops = career.pizzerias.filter((p) => !career.isBanned(p.id));
    const nearest = [...shops].sort(
      (a, b) =>
        Math.hypot(a.pos[0] - courier.x, a.pos[1] - courier.y) - Math.hypot(b.pos[0] - courier.x, b.pos[1] - courier.y),
    )[0];
    const pizzeria = career.job?.pizzeria ?? nearest ?? career.pizzerias[0];
    const order = career.addOrder({
      kind: OrderKind.STORY,
      pizzeria,
      counts: [2],
      time: 1e9, // nessuna fretta: il giorno si ferma
      families: ['Pontile Nord'],
      addresses: [this.pier],
    });
    const margherita = career.menu.find((p) => p.nome === 'Margherita') ?? career.menu[0];
    order.stops[0].pizzas = [margherita, margherita];
    this.orderNumber = order.number;
    this.phase = Phase.CALL;
    this.emit('phoneCall', { order });
    career.emit('orderCreated', { order });
  }

  /** The kiss at the pier is over: the day ends there. */
  finishPier() {
    if (this.phase !== Phase.PIER_SCENE) return;
    const { career } = this;
    career.timeLimit = null;
    career.time = Math.max(career.time, career.day * career.rules.dayLength); // si va a domani
    this.phase = Phase.MET;
  }

  /** Engaged on top of Castel dell'Ovo: the day can end. */
  finishCastle() {
    if (this.phase !== Phase.TOP) return;
    this.career.timeLimit = null;
    this.phase = Phase.ENGAGED;
    this.emit('engaged', {});
  }

  /** He pays for his own pizzeria; the day stops until he chooses where to open it. */
  buyShop(plan) {
    if (!this.canBuyShop || !this.career.buyShop(plan)) return false;
    this.career.timeLimit = this.career.time;
    this.phase = Phase.PLACING;
    return true;
  }

  /** Opens it here (if the spot is good): time runs again, and Lucia waits outside. */
  openShopAt(pos, look) {
    if (this.phase !== Phase.PLACING || !this.career.openOwnShop(pos, look)) return false;
    this.career.timeLimit = null;
    this.phase = Phase.OWNER;
    return true;
  }

  /** He buys the ring: the day stops, and Lucia waits for him on top of Castel dell'Ovo. */
  buyRing() {
    if (this.phase !== Phase.RING_OFFER || !this.career.buyRing()) return false;
    this.career.timeLimit = this.career.time;
    this.phase = Phase.WEDDING;
    this.emit('weddingCall', {});
    return true;
  }

  /** Married on top of the castle: time runs again. */
  finishWedding() {
    if (this.phase !== Phase.WEDDING_TOP) return;
    this.career.timeLimit = null;
    this.career.married = true;
    this.phase = Phase.MARRIED;
    this.emit('married', {});
  }

  serialize() {
    return {
      phase: this.phase,
      visits: this.visits,
      orderNumber: this.orderNumber,
      marriageAsked: this.marriageAsked,
    };
  }

  /** `data` null: a game saved before the story existed (from day 6 on, it is skipped). */
  restore(data) {
    if (!data) {
      this.phase = this.career.day > this.rules.callDay ? Phase.OVER : Phase.START;
      return;
    }
    Object.assign(this, {
      phase: data.phase,
      visits: data.visits ?? {},
      orderNumber: data.orderNumber ?? null,
      marriageAsked: !!data.marriageAsked,
    });
    // A scena interrotta, si riparte da dopo la scena.
    if (this.phase === Phase.PIER_SCENE) this.finishPier();
    if (this.phase === Phase.TOP) this.finishCastle();
    if (this.phase === Phase.WEDDING_TOP) this.finishWedding();
    if (this.phase === Phase.RING_OFFER) this.atJeweller = true;
  }

  emit(type, data) {
    this.onEvent({ type, ...data });
  }
}
