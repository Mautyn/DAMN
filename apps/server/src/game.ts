import type { IncomingMessage, Server } from 'node:http';
import {
  CLOSE_LOGGED_OUT,
  CLOSE_NO_CHARACTER,
  CLOSE_RECONNECTING,
  CLOSE_REPLACED,
  decodeClientMessage,
  encodeServerMessage,
  isDungeon,
  Location,
  placeName,
  PROTOCOL_VERSION,
  questDay,
  type DailyQuests,
  type CrownedState,
  type Elixirs,
  type Nemesis,
  type OverflowState,
  type PortalState,
  type ServerMessage,
  type Vector,
} from '@damn/shared';
import { WebSocketServer, type WebSocket } from 'ws';
import type { Session } from './accounts.js';
import { obey } from './admin.js';
import { coinsOf } from './coins.js';
import { forgetTold } from './effects.js';
import { carry, createInventory, type Carried, type ItemStore } from './items.js';
import { NO_CHESTS } from './lairs.js';
import { buy, unlocksOf, wear } from './shop.js';
import { startLoop } from './loop.js';
import type { Drop } from './loot.js';
import { drink } from './potions.js';
import type { ProgressStore } from './progress.js';
import { claimQuest, refreshQuests } from './quests.js';
import {
  passageNear,
  startFollowing,
  startTeleport,
  whereabouts,
  whereaboutsOf,
  type Passage,
} from './travel.js';
import { World, type Instance, type Player } from './world.js';

const HEARTBEAT_MS = 30_000;
/**
 * How long a character waits in the world for a player whose connection broke, or who left in the
 * middle of a fight.
 */
const LINGER_MS = 30_000;
/** The same in a dungeon or in a party, which would be lost, so also after closing the page. */
const LONG_LINGER_MS = 120_000;
/** What the server sees when a connection breaks without a goodbye. */
const CLOSE_BROKEN = 1006;
/** A client this far behind skips snapshots instead of filling the server's memory. */
const MAX_BUFFERED_BYTES = 64 * 1024;
/** How often a party learns where its members are. Often enough for markers on a map. */
const PARTY_INTERVAL_TICKS = 5;
/** How often everyone in the Outlands learns where the others are. */
const WHEREABOUTS_INTERVAL_TICKS = 10;

/**
 * A character in the world. An account plays at most one, but others whose player left them in the
 * middle of a fight may stay for a while.
 */
interface Playing extends ReturnType<World['join']> {
  accountId: number;
  character: number;
  /** Whether a change of its items is on its way to the database. */
  changesItems?: boolean;
  name: string;
  /** Takes it out of the world. Set only while its player is gone. */
  leaving?: NodeJS.Timeout;
  /** Whether another character of the account may have changed the shared chest or coins since. */
  hasOldChest?: boolean;
}

interface Connection {
  /** What its messages travel through. The demo has none. */
  socket: IncomingMessage['socket'] | undefined;
  /** The login session it was opened with. Without one it cannot enter the game. */
  session: Session | null;
  /** The character it plays or is about to play. */
  character: number | null;
  /** Whether it is logged in and said hello with a matching version. */
  greeted: boolean;
  /** Whether it answered the last ping or said hello since. */
  alive: boolean;
  /** Set once in the game. */
  playing: Playing | null;
  /** Whether the client knows where its character is now. Until then its actions are ignored. */
  arrived: boolean;
  /** The lists its client knows. Every change makes a new list, so it is easy to notice. */
  known: {
    items?: Carried;
    drops?: readonly Drop[];
    elixirs?: Elixirs;
    quests?: DailyQuests;
    coins?: number;
    nemesis?: Nemesis | null;
    unlocks?: readonly string[];
    /** Only for admins. */
    isImmortal?: boolean;
  };
  /** The nemeses nearby its client knows, to notice changes. */
  crowned: CrownedState[];
  /** The portals its client knows, to notice changes. */
  portals: PortalState[];
  /** The list of open chests its client knows. */
  chests: readonly Vector[];
  /** What its client knows about the levels of a dungeon, as text to notice changes. */
  descent: string;
  /** The well that overflows its client knows of. */
  overflow: OverflowState | null;
  /** The last change of the map its client knows. */
  changes: number;
  /** Whether its client may still show a party or an invitation that is over by now. */
  knowsParty: boolean;
}

/** Other programs than browsers send no origin, but they have nobody's cookie either. */
function isSameHost(origin: string, host: string | undefined): boolean {
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** Runs the world and connects it to the WebSockets of logged-in players. */
export function createGame(
  server: Server,
  authenticate: (req: IncomingMessage) => Promise<Session | null>,
  store: ProgressStore,
  itemStore: ItemStore,
  saveIntervalMs: number,
  start: Location,
  /** Told after every tick how many milliseconds it took. For the load tests. */
  onTick?: (ms: number) => void,
) {
  const world = new World(start);
  const inventory = createInventory(itemStore);
  const connections = new Map<WebSocket, Connection>();
  /** By character. */
  const games = new Map<number, Playing>();
  const sessions = new WeakMap<IncomingMessage, Session | null>();
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: 1024,
    // Runs before the handshake finishes, so no message can arrive before the session is known.
    // A logged-out browser is let in, because it cannot read the reason of a refused handshake.
    verifyClient: ({ req, origin }, accept) => {
      // Browsers let any page open a WebSocket, and a page on a subdomain would bring our cookie.
      if (origin && !isSameHost(origin, req.headers.host)) return accept(false, 403);
      void authenticate(req).then(
        (session) => {
          sessions.set(req, session);
          accept(true);
        },
        (error: unknown) => {
          console.error('Cannot check a session', error);
          accept(false, 503);
        },
      );
    },
  });

  const send = (ws: WebSocket, message: ServerMessage) => ws.send(encodeServerMessage(message));
  const online = () => [...connections.values()].filter(({ greeted }) => greeted).length;
  const broadcastOnline = () => {
    const count = online();
    for (const [ws, { greeted }] of connections) if (greeted) send(ws, { t: 'online', count });
  };

  const save = ({ character, player, instance }: Playing) => {
    const { location, map, descent } = instance;
    if (!descent) player.progress.reward = world.rewardLeaving(instance, player);
    const distance = Math.hypot(player.x - map.width / 2, player.y - map.height / 2);
    player.progress.lastPlace = placeName(location, distance);
    return store.save(character, player.progress);
  };

  /** Takes a character out of the world and saves it, with the reward that it keeps. */
  function leave(playing: Playing, reward = world.rewardLeaving(playing.instance, playing.player)) {
    // It may have left already, for example because the character was deleted.
    if (games.get(playing.character) !== playing) return;
    games.delete(playing.character);
    clearTimeout(playing.leaving);
    playing.player.progress.reward = reward;
    world.parties.forget(playing.player);
    world.leave(playing.instance, playing.player);
    sendPlayers(playing.instance);
    void save(playing);
  }

  /** Whether leaving would end more than the walk of this character. */
  const hasMuchToLose = ({ instance, player }: Playing) =>
    isDungeon(instance.location) || world.parties.membersOf(player).size > 0;

  /** Keeps a character in the world for a while, so that its player can come back to it. */
  function linger(playing: Playing) {
    if (games.get(playing.character) !== playing || playing.leaving) return;
    playing.player.isAway = true;
    void save(playing);
    const wait = hasMuchToLose(playing) ? LONG_LINGER_MS : LINGER_MS;
    playing.leaving = setTimeout(() => leave(playing), wait);
  }

  /** Ends the game of a player who wants to leave, but not in time to avoid death in a fight. */
  function quit(playing: Playing) {
    if (playing.player.combat > 0) linger(playing);
    else leave(playing);
  }

  /** Ends the game of a connection at once, even if its client never answers. */
  function expel(ws: WebSocket, connection: Connection, code: number) {
    if (connection.playing) quit(connection.playing);
    connection.playing = null;
    ws.close(code);
  }

  /** The newest window of an account wins, so that nobody waits for a broken connection to end. */
  function replaceOthers(ws: WebSocket, accountId: number) {
    for (const [other, connection] of connections) {
      if (other === ws || connection.character === null) continue;
      if (connection.session?.accountId !== accountId) continue;
      connection.playing = null;
      other.close(CLOSE_REPLACED);
    }
  }

  /** Continues the game that is still running, or loads the character. Null if there is none. */
  async function resumeOrLoad(ws: WebSocket, accountId: number, character: number) {
    const owner = { accountId, character };
    /** The game of this character, unless it belongs to another account. */
    const find = () => {
      const game = games.get(character);
      return game?.accountId === accountId ? game : undefined;
    };
    const others = [...games.values()].filter(
      (other) => other.accountId === accountId && other.character !== character,
    );
    for (const other of others) {
      other.hasOldChest = true;
      quit(other);
    }
    const loadShared = async () => {
      // What they have just earned and bought counts too.
      await Promise.all(others.map(save));
      return store.loadShared(accountId, character);
    };
    if (find()?.hasOldChest) {
      const items = await itemStore.load(owner);
      const shared = await loadShared();
      if (ws.readyState !== ws.OPEN) return null;
      // It may have left in the meantime.
      const waiting = find();
      if (waiting) {
        carry(waiting.player, items);
        Object.assign(waiting.player, shared);
        waiting.hasOldChest = false;
      }
    }
    const running = find();
    if (running) {
      clearTimeout(running.leaving);
      running.leaving = undefined;
      const { player } = running;
      // Sent by the previous connection. The new one counts its steps from here.
      player.isAway = false;
      player.queue = [];
      player.shots = [];
      player.item.wanted = null;
      forgetTold(player);
      player.showsProjectiles = false;
      return running;
    }
    const loaded = await store.load(accountId, character);
    if (!loaded) return null;
    loaded.progress.reward = await itemStore.unclaimed(owner, loaded.progress.reward);
    const items = await itemStore.load(owner);
    const elixirs = await itemStore.loadElixirs(owner);
    const shared = await loadShared();
    // Closed while waiting, for example by logging out or by a newer window.
    if (ws.readyState !== ws.OPEN) return null;
    const joined = world.join(loaded.progress, loaded.class, items, elixirs);
    Object.assign(joined.player, shared);
    const playing: Playing = { accountId, character, name: loaded.name, ...joined };
    games.set(character, playing);
    return playing;
  }

  async function enter(ws: WebSocket, connection: Connection, character: number) {
    const { session } = connection;
    if (!session) return;
    // Set before the database answers, so that a second join is refused and a deletion finds it.
    connection.character = character;
    replaceOthers(ws, session.accountId);
    try {
      connection.playing = await resumeOrLoad(ws, session.accountId, character);
    } catch (error) {
      console.error('Cannot load a character', error);
      return ws.close(1011);
    }
    // Does nothing if the connection is already closed.
    if (!connection.playing) return ws.close(CLOSE_NO_CHARACTER);
    sendEntered(ws, connection, connection.playing);
    sendPlayers(connection.playing.instance);
  }

  /** Tells everyone in an instance who is there. Call it whenever that changes. */
  function sendPlayers(instance: Instance) {
    const players = [...games.values()]
      .filter((playing) => playing.instance === instance)
      .map(({ player, name }) => ({ id: player.id, name, dye: player.progress.dye }));
    for (const [ws, { playing }] of connections)
      if (playing?.instance === instance) send(ws, { t: 'players', players });
  }

  /** Tells a client where its character is now. */
  function sendEntered(ws: WebSocket, connection: Connection, { instance, player }: Playing) {
    connection.arrived = false;
    connection.portals = [];
    connection.chests = NO_CHESTS;
    connection.descent = '';
    connection.overflow = null;
    connection.changes = instance.changes.last;
    const { location, map } = instance;
    const { width, height, tiles } = map;
    if (player.death) send(ws, { t: 'died', ...player.death });
    send(ws, {
      t: 'entered',
      self: player.id,
      class: player.class,
      location,
      width,
      height,
      tiles,
    });
  }

  /** Tells a player about the party and invitations, and once more when nothing is left of them. */
  function sendParty(ws: WebSocket, connection: Connection, playing: Playing) {
    const party = world.parties.describe(playing, games.values());
    if (party || connection.knowsParty)
      send(ws, party ?? { t: 'party', members: [], invitations: [], invited: [] });
    connection.knowsParty = party !== null;
  }

  /** Moves a character to another location, also while its player is disconnected. */
  function travel(playing: Playing, to: Passage) {
    const from = playing.instance;
    world.parties.dropInvitations(playing.player);
    playing.instance = world.travel(from, playing.player, to);
    for (const [ws, connection] of connections)
      if (connection.playing === playing) sendEntered(ws, connection, playing);
    sendPlayers(from);
    sendPlayers(playing.instance);
  }

  /** Returns false when the message makes no sense, which only a broken client sends. */
  function handle(ws: WebSocket, connection: Connection, data: Uint8Array) {
    const { playing } = connection;
    const message = decodeClientMessage(data);
    if (message?.t === 'hello' && !connection.greeted) {
      if (message.version !== PROTOCOL_VERSION) {
        send(ws, { t: 'outdated' });
        ws.close(1000);
        return true;
      }
      if (!connection.session) {
        ws.close(CLOSE_LOGGED_OUT);
        return true;
      }
      connection.greeted = true;
      connection.alive = true;
      broadcastOnline();
      return true;
    }
    if (message?.t === 'join' && connection.greeted && connection.character === null) {
      void enter(ws, connection, message.character);
      return true;
    }
    if (!message || !playing) return false;
    const { instance, player } = playing;
    if (message.t === 'arrived') {
      connection.arrived = true;
      player.death = null;
      return true;
    }
    if (message.t === 'showProjectiles') {
      player.showsProjectiles = message.show;
      return true;
    }
    if (message.t === 'hello' || message.t === 'join') return false;
    // These get an answer wherever the character is.
    if (message.t === 'pickUp') {
      inventory.pickUp(playing, message.drop);
      return true;
    }
    if (message.t === 'swapDrop') {
      inventory.swap(playing, message.drop, message.position);
      return true;
    }
    if (message.t === 'moveItem') {
      inventory.move(playing, message.from, message.to);
      return true;
    }
    if (message.t === 'dropItem') {
      inventory.drop(playing, message.position);
      return true;
    }
    if (message.t === 'drinkElixir') {
      inventory.drink(playing, message.position);
      return true;
    }
    if (message.t === 'admin' && connection.session?.role !== 'admin') return false;
    // Sent before the client learned that the character is somewhere else.
    if (!connection.arrived) return true;
    switch (message.t) {
      case 'move':
        instance.queueStep(player, message);
        break;
      case 'shoot':
        instance.queueShot(player, message.angle);
        break;
      case 'useItem':
        instance.queueItem(player, message);
        break;
      case 'drink':
        drink(player, message.potion);
        break;
      case 'teleport':
        startTeleport(instance, player);
        break;
      case 'follow':
        startFollowing(instance, player, message.player);
        break;
      case 'interact': {
        const passage = passageNear(instance, player);
        if (!passage) instance.touch(whereabouts(instance, player));
        else if (!passage.portal?.isFull) travel(playing, passage);
        break;
      }
      case 'claimQuest':
        claimQuest(instance, player, message.quest);
        break;
      case 'buy':
        buy(instance, player, message.ware);
        break;
      case 'wear':
        if (wear(instance, player, message.dye)) sendPlayers(instance);
        break;
      case 'admin':
        obey(playing, message, inventory, (to) => travel(playing, to));
        break;
      case 'invite':
        world.parties.invite(instance, player, message.player);
        break;
      case 'acceptInvitation':
        world.parties.accept(player, message.player);
        break;
      case 'declineInvitation':
        world.parties.decline(player, message.player);
        break;
      case 'leaveParty':
        world.parties.leave(player);
    }
    return true;
  }

  /** Tells a player about its items, those on the ground, its elixirs, missions, coins and purchases, if anything changed. */
  function sendItems(ws: WebSocket, known: Connection['known'], player: Player) {
    const { items, drops, elixirs, progress } = player;
    const { quests } = progress;
    if (known.quests !== quests) {
      send(ws, { t: 'quests', quests: quests.list });
      known.quests = quests;
    }
    const coins = coinsOf(player);
    if (known.coins !== coins) {
      send(ws, { t: 'coins', coins });
      known.coins = coins;
    }
    // What the other characters have bought cannot change while this one is played.
    if (known.unlocks !== progress.unlocks) {
      send(ws, { t: 'unlocks', unlocks: unlocksOf(player) });
      known.unlocks = progress.unlocks;
    }
    if (known.elixirs !== elixirs) {
      send(ws, { t: 'elixirs', elixirs });
      known.elixirs = elixirs;
    }
    if (known.items !== items) {
      const list = items.flatMap((carried, position) =>
        carried?.item ? [{ position, item: carried.item.id }] : [],
      );
      send(ws, { t: 'inventory', items: list });
      known.items = items;
    }
    if (known.drops !== drops) {
      const list = drops.map(({ id, x, y, item }) => ({ id, x, y, item: item.id }));
      send(ws, { t: 'drops', drops: list });
      known.drops = drops;
    }
  }

  /** Tells an admin that there is a panel for them, and what is on. */
  function sendAdmin(ws: WebSocket, { session, known }: Connection, { isImmortal }: Player) {
    if (session?.role !== 'admin' || known.isImmortal === isImmortal) return;
    send(ws, { t: 'admin', isImmortal });
    known.isImmortal = isImmortal;
  }

  /** Tells a player about the open portals nearby, if anything changed. */
  function sendPortals(ws: WebSocket, connection: Connection, { instance, player }: Playing) {
    const portals = instance
      .portalsNear(player)
      .map(({ id, x, y, to, isFull }) => ({ id, x, y, to, isFull }));
    const isKnown = ({ id, isFull }: PortalState, i: number) =>
      connection.portals[i]?.id === id && connection.portals[i].isFull === isFull;
    if (portals.length === connection.portals.length && portals.every(isKnown)) return;
    send(ws, { t: 'portals', portals });
    connection.portals = portals;
  }

  /** Tells a player about its nemesis and those nearby, if anything changed. */
  function sendNemesis(ws: WebSocket, connection: Connection, { instance, player }: Playing) {
    const { known, crowned } = connection;
    const { nemesis: own } = player.progress;
    const near = instance.crownedNear(player);
    const isSame =
      near.length === crowned.length && near.every(({ id }, i) => crowned[i]?.id === id);
    if (known.nemesis === own && isSame) return;
    send(ws, { t: 'nemesis', own, near });
    known.nemesis = own;
    connection.crowned = near;
  }

  /** Tells a player which chests in lairs are open, if anything changed. */
  function sendChests(ws: WebSocket, connection: Connection, { openChests }: Instance) {
    if (connection.chests === openChests) return;
    connection.chests = openChests;
    send(ws, { t: 'chests', open: [...openChests] });
  }

  /** Tells a player about the levels of the dungeon, the curses and the reward, if anything changed. */
  function sendDescent(ws: WebSocket, connection: Connection, { instance, player }: Playing) {
    const descent = instance.descentOf(player);
    const text = descent ? JSON.stringify(descent) : '';
    if (connection.descent === text) return;
    connection.descent = text;
    if (descent) send(ws, { t: 'descent', ...descent });
  }

  /** Tells a player about the nearest well that overflows, if anything changed. */
  function sendOverflow(ws: WebSocket, connection: Connection, { instance, player }: Playing) {
    const well = instance.overflowNear(player);
    if (connection.overflow === well) return;
    connection.overflow = well;
    send(ws, { t: 'overflow', well });
  }

  /** Tells a player which tiles have changed, if any. */
  function sendTiles(ws: WebSocket, connection: Connection, { changes }: Instance) {
    if (connection.changes === changes.last) return;
    send(ws, { t: 'tiles', tiles: changes.since(connection.changes) });
    connection.changes = changes.last;
  }

  wss.on('connection', (ws, req) => {
    const session = sessions.get(req) ?? null;
    const connection: Connection = {
      socket: req.socket,
      session,
      character: null,
      greeted: false,
      alive: true,
      playing: null,
      arrived: false,
      known: {},
      crowned: [],
      portals: [],
      chests: NO_CHESTS,
      descent: '',
      overflow: null,
      changes: 0,
      knowsParty: true,
    };
    connections.set(ws, connection);
    ws.on('error', () => ws.terminate());
    ws.on('pong', () => (connection.alive = true));
    ws.on('message', (data, isBinary) => {
      // Messages sent before the client learned about the close still arrive here.
      if (ws.readyState !== ws.OPEN) return;
      // With the default binaryType every message is a single Buffer.
      if (!isBinary || !handle(ws, connection, data as Buffer)) ws.close(1008, 'Invalid message');
    });
    ws.on('close', (code) => {
      connections.delete(ws);
      const { playing } = connection;
      if (playing) {
        const isBroken = code === CLOSE_BROKEN || code === CLOSE_RECONNECTING;
        // Logging out does not get here, see `expel`.
        if (isBroken || hasMuchToLose(playing)) linger(playing);
        else quit(playing);
      }
      if (connection.greeted) broadcastOnline();
    });
  });

  let ticks = 0;
  const stopLoop = startLoop(() => {
    const started = performance.now();
    ticks++;
    world.tick();
    const today = questDay(new Date());
    for (const playing of games.values()) {
      refreshQuests(playing.player, today);
      if (playing.player.isDead || playing.player.teleport === 0)
        travel(playing, { to: Location.town });
      if (!playing.player.mustSave) continue;
      playing.player.mustSave = false;
      void save(playing);
    }
    for (const [ws, connection] of connections) {
      const { playing, known } = connection;
      if (!playing || ws.bufferedAmount >= MAX_BUFFERED_BYTES) continue;
      // Everything goes to the system at once, because each call to it costs more than a snapshot.
      connection.socket?.cork();
      sendItems(ws, known, playing.player);
      sendAdmin(ws, connection, playing.player);
      // Before the snapshot, because it says how far the player sees.
      sendDescent(ws, connection, playing);
      send(ws, playing.instance.snapshot(playing.player));
      sendPortals(ws, connection, playing);
      sendNemesis(ws, connection, playing);
      sendChests(ws, connection, playing.instance);
      sendTiles(ws, connection, playing.instance);
      sendOverflow(ws, connection, playing);
      for (const change of playing.instance.effectsNear(playing.player)) send(ws, change);
      const struck = playing.instance.struckBy(playing.player);
      if (struck.length > 0) send(ws, { t: 'struck', monsters: struck });
      const windup = playing.instance.windupsNear(playing.player);
      if (windup) send(ws, windup);
      for (const fired of playing.instance.firedNear(playing.player)) send(ws, fired);
      // After the shots, because the monster may have fired in the tick in which it died.
      for (const shooter of playing.instance.disarmed) send(ws, { t: 'disarmed', shooter });
      if (ticks % PARTY_INTERVAL_TICKS === 0) sendParty(ws, connection, playing);
      if (ticks % WHEREABOUTS_INTERVAL_TICKS === 0) {
        const others = whereaboutsOf(playing.instance, playing.player);
        if (others) send(ws, others);
      }
      connection.socket?.uncork();
    }
    onTick?.(performance.now() - started);
  });

  const autosave = setInterval(() => {
    for (const playing of games.values()) void save(playing);
    // Those who left while the database was not answering.
    void store.retry();
  }, saveIntervalMs);

  const heartbeat = setInterval(() => {
    for (const [ws, connection] of connections) {
      if (!connection.alive) {
        ws.terminate();
        continue;
      }
      connection.alive = false;
      // Whoever does not say hello before the next heartbeat is disconnected. Not before this one,
      // because the connection may have been opened a moment ago.
      if (connection.greeted) ws.ping();
    }
  }, HEARTBEAT_MS);

  /** Disconnects everyone who uses a login session that has just ended. */
  const kick = (ended: string) => {
    for (const [ws, connection] of connections)
      if (connection.session?.id === ended) expel(ws, connection, CLOSE_LOGGED_OUT);
  };

  /** Takes a deleted character out of the game. */
  const drop = (deleted: number) => {
    for (const [ws, connection] of connections)
      if (connection.character === deleted) expel(ws, connection, CLOSE_NO_CHARACTER);
    // Its player may be disconnected at the moment.
    for (const playing of games.values()) if (playing.character === deleted) leave(playing);
  };

  /** Resolves once everyone is saved. */
  const close = async () => {
    stopLoop();
    clearInterval(autosave);
    clearInterval(heartbeat);
    // Nobody pays for a restart, so everyone keeps the whole reward.
    for (const playing of games.values()) leave(playing, playing.player.progress.reward);
    for (const ws of wss.clients) ws.close(1012, 'Server restarting');
    // A client that never finishes closing must not block a deployment.
    setTimeout(() => wss.clients.forEach((ws) => ws.terminate()), 2000).unref();
    wss.close();
    await Promise.all([store.retry(), itemStore.idle()]);
  };

  return { world, online, kick, drop, close };
}
