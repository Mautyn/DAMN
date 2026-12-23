import {
  CLASS_ITEMS,
  decodeServerMessage,
  encodeClientMessage,
  equipmentOf,
  equippedStats,
  fireRate,
  isSafe,
  carriableOf,
  Kind,
  Location,
  POSITIONS,
  PROTOCOL_VERSION,
  TICKS_PER_SECOND,
  weaponOf,
  type ClassId,
  type ClientMessage,
  type DropState,
  type Carriable,
  type ServerMessage,
  type Snapshot,
  type Vector,
} from '@damn/shared';
import { WebSocket } from 'ws';

/** How far from the place where it was put a bot goes, in tiles. */
const WANDERING = 12;
/** How close to an item it picks it up, like the client. */
const PICK_UP_REACH = 1.5;
/** Ticks between two changes of what it carries. */
const COLLECTING = 5 * TICKS_PER_SECOND;
/** After this many ticks without a monster in a dungeon it goes back for another one. */
const BOREDOM = 10 * TICKS_PER_SECOND;

const distance = (a: Vector, b: Vector) => Math.hypot(a.x - b.x, a.y - b.y);

/** What a bot does in the world. In town it walks to `door`, which leads there. */
export interface Role {
  /** Null for those who stay in town. */
  goal: Location | null;
  door: Vector;
}

/**
 * A player who only talks to the server, like the client does: it walks and shoots all the time,
 * uses its class item and potions, picks things up and comes back after death.
 */
export class Bot {
  readonly received = { bytes: 0, messages: 0, snapshots: 0 };
  location: Location | null = null;
  /** Why the connection closed, unless it was the bot that closed it. */
  failure: string | null = null;
  deaths = 0;

  private readonly ws: WebSocket;
  private self = 0;
  private class: ClassId = 'warrior';
  private home: Vector | null = null;
  private items: (Carriable | undefined)[] = [];
  private drops: DropState[] = [];
  private last: Vector = { x: 0, y: 0 };
  private heading = Math.random() * 2 * Math.PI;
  private charge = 0;
  private bored = 0;
  private asked = 0;
  private closing = false;

  constructor(
    url: string,
    cookie: string,
    private readonly character: number,
    private readonly role: Role,
  ) {
    this.ws = new WebSocket(url, { headers: { cookie } });
    this.ws.on('open', () => {
      this.send({ t: 'hello', version: PROTOCOL_VERSION });
      this.send({ t: 'join', character: this.character });
    });
    this.ws.on('message', (data) => {
      const bytes = data as Buffer;
      this.received.bytes += bytes.length;
      this.received.messages++;
      this.receive(decodeServerMessage(bytes));
    });
    this.ws.on('error', (error) => (this.failure ??= error.message));
    this.ws.on('close', (code) => {
      if (!this.closing) this.failure ??= `closed with ${code}`;
    });
  }

  close() {
    this.closing = true;
    this.ws.close();
  }

  private send(message: ClientMessage) {
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(encodeClientMessage(message));
  }

  private receive(message: ServerMessage) {
    switch (message.t) {
      case 'entered':
        if (message.location === Location.town && this.location !== null) this.deaths++;
        this.self = message.self;
        this.class = message.class;
        this.location = message.location;
        this.home = null;
        this.bored = 0;
        this.send({ t: 'arrived' });
        // Those who turn it on are the most expensive ones.
        this.send({ t: 'showProjectiles', show: true });
        break;
      case 'inventory':
        this.items = [];
        for (const { position, item } of message.items) this.items[position] = carriableOf(item);
        break;
      case 'drops':
        this.drops = message.drops;
        break;
      case 'snapshot':
        this.received.snapshots++;
        this.play(message);
    }
  }

  /** Answers every snapshot with one step, so it plays at the pace of the server. */
  private play(snapshot: Snapshot) {
    const { x, y } = snapshot;
    // Something stands in the way, so it turns.
    if (distance(this.last, snapshot) < 0.05) this.heading = Math.random() * 2 * Math.PI;
    this.last = { x, y };
    if (this.location !== null && isSafe(this.location)) this.crossTown(snapshot);
    else this.fight(snapshot);
  }

  private walk(angle: number) {
    this.send({ t: 'move', x: Math.cos(angle), y: Math.sin(angle) });
  }

  private crossTown(at: Snapshot) {
    const { goal, door } = this.role;
    if (goal === null) return this.wander(at, door);
    if (distance(at, door) > 0.5) return this.walk(Math.atan2(door.y - at.y, door.x - at.x));
    // The door may be full, and then it asks again.
    if (at.tick % TICKS_PER_SECOND === this.self % TICKS_PER_SECOND) this.send({ t: 'interact' });
  }

  private wander(at: Vector, around: Vector) {
    if (distance(at, around) > WANDERING)
      this.heading = Math.atan2(around.y - at.y, around.x - at.x) + Math.random() - 0.5;
    this.walk(this.heading);
  }

  private fight(snapshot: Snapshot) {
    const equipment = equipmentOf(this.items);
    const weapon = weaponOf(this.class, equipment);
    const { dexterity } = equippedStats(this.class, snapshot.level, equipment);
    // It arrives at the starting point, and is somewhere else a tick later.
    if (!this.home || distance(this.home, snapshot) > 3 * WANDERING)
      this.home = { x: snapshot.x, y: snapshot.y };

    let target: Vector | null = null;
    for (const entity of snapshot.entities)
      if (entity.kind !== Kind.player)
        if (!target || distance(entity, snapshot) < distance(target, snapshot)) target = entity;

    this.collect(snapshot);
    if (snapshot.hp < snapshot.maxHp / 2) this.send({ t: 'drink', potion: 'health' });
    // Walking would stop the teleport, so it stands until it is in town.
    if (!target && this.role.goal !== Location.outlands && ++this.bored >= BOREDOM) {
      this.send({ t: 'teleport' });
      return;
    }
    if (!target) return this.wander(snapshot, this.home);

    this.bored = 0;
    const angle = Math.atan2(target.y - snapshot.y, target.x - snapshot.x);
    const away = distance(target, snapshot);
    // Around the monster at the distance of its weapon, now one way and now the other.
    const side = Math.floor(snapshot.tick / 30 + this.self) % 2 ? 1 : -1;
    this.walk(angle + (away > weapon.range * 0.75 ? 0 : 1.8 * side));
    this.charge = Math.min(1, this.charge + fireRate(weapon.rate, dexterity) / TICKS_PER_SECOND);
    if (this.charge >= 1) {
      this.charge--;
      this.send({ t: 'shoot', angle });
    }
    if (away < weapon.range && snapshot.mana >= CLASS_ITEMS[this.class].mana)
      this.send({ t: 'useItem', x: target.x, y: target.y });
  }

  /** Picks up what lies nearby, or makes room for it. */
  private collect({ tick, x, y }: Snapshot) {
    if (tick - this.asked < COLLECTING) return;
    const drop = this.drops.find((other) => distance(other, { x, y }) <= PICK_UP_REACH);
    if (!drop) return;
    this.asked = tick;
    const isFull = Array.from({ length: POSITIONS }, (_, i) => this.items[i]).every(Boolean);
    if (isFull) this.send({ t: 'dropItem', position: POSITIONS - 1 });
    else this.send({ t: 'pickUp', drop: drop.id });
  }
}
