import {
  CLOSE_LOGGED_OUT,
  CLOSE_NO_CHARACTER,
  CLOSE_RECONNECTING,
  CLOSE_REPLACED,
  decodeServerMessage,
  encodeClientMessage,
  PROTOCOL_VERSION,
  type AdminOrder,
  type ClientMessage,
  type Dye,
  type PotionKind,
  type ServerMessage,
  type Vector,
} from '@damn/shared';

export type ConnectionState =
  /** `restarting` when the server said it will be back in a moment. */
  | { kind: 'connecting'; restarting: boolean }
  | { kind: 'online'; count: number }
  | { kind: 'loggedOut' }
  /** The character to play has been deleted. */
  | { kind: 'noCharacter' }
  /** The account plays in another window now. */
  | { kind: 'replaced' }
  | { kind: 'outdated' };
export type WorldMessage = Extract<
  ServerMessage,
  {
    t:
      | 'entered'
      | 'died'
      | 'snapshot'
      | 'fired'
      | 'disarmed'
      | 'windup'
      | 'struck'
      | 'effects'
      | 'rite'
      | 'afflictions'
      | 'wave'
      | 'overflow'
      | 'strikes'
      | 'whereabouts'
      | 'feat'
      | 'status'
      | 'inventory'
      | 'elixirs'
      | 'quests'
      | 'coins'
      | 'nemesis'
      | 'unlocks'
      | 'drops'
      | 'portals'
      | 'descent'
      | 'chests'
      | 'tiles'
      | 'players'
      | 'party'
      | 'admin';
  }
>;

interface Handlers {
  onState: (state: ConnectionState) => void;
  onWorld: (message: WorldMessage) => void;
}

const MAX_RETRY_MS = 15_000;
/**
 * In the game the server sends something 20 times per second. After this long without anything the
 * connection is broken, which the browser itself may notice only minutes later.
 */
const MAX_SILENCE_MS = 5000;
const MAX_CONNECTING_MS = 10_000;
/** The close code of a server that is shutting down. */
const CLOSE_RESTARTING = 1012;

/** Keeps a connection to the server and reopens it when it drops. */
export function connect({ onState, onWorld }: Handlers) {
  let attempt = 0;
  let ws: WebSocket;
  /** The character being played. */
  let playing: number | null = null;
  /** The server knows this player's character, so it accepts actions. */
  let entered = false;
  /** Whether to be told about the projectiles of other players. The server starts with no. */
  let projectiles = false;
  /** When the server last sent something, or when the connection started opening. */
  let heard = 0;
  let restarting = false;

  const send = (message: ClientMessage) => {
    if (ws.readyState === WebSocket.OPEN) ws.send(encodeClientMessage(message));
  };

  const open = () => {
    let outdated = false;
    heard = performance.now();
    ws = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/ws`);
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => {
      send({ t: 'hello', version: PROTOCOL_VERSION });
      if (playing !== null) send({ t: 'join', character: playing });
    };
    ws.onmessage = (event: MessageEvent<ArrayBuffer>) => {
      heard = performance.now();
      const message = decodeServerMessage(new Uint8Array(event.data));
      switch (message.t) {
        case 'online':
          attempt = 0;
          restarting = false;
          return onState({ kind: 'online', count: message.count });
        case 'outdated':
          outdated = true;
          return onState({ kind: 'outdated' });
        case 'entered':
          entered = true;
          send({ t: 'arrived' });
          if (projectiles) send({ t: 'showProjectiles', show: true });
          return onWorld(message);
        case 'died':
        case 'snapshot':
        case 'fired':
        case 'disarmed':
        case 'windup':
        case 'struck':
        case 'inventory':
        case 'elixirs':
        case 'quests':
        case 'coins':
        case 'nemesis':
        case 'unlocks':
        case 'rite':
        case 'afflictions':
        case 'drops':
        case 'portals':
        case 'descent':
        case 'chests':
        case 'tiles':
        case 'effects':
        case 'wave':
        case 'overflow':
        case 'strikes':
        case 'feat':
        case 'status':
        case 'players':
        case 'party':
        case 'whereabouts':
        case 'admin':
          return onWorld(message);
      }
    };
    ws.onclose = ({ code }) => {
      if (!outdated) closed(code);
    };
  };

  const closed = (code: number) => {
    entered = false;
    if (code === CLOSE_LOGGED_OUT) {
      playing = null;
      return onState({ kind: 'loggedOut' });
    }
    if (code === CLOSE_NO_CHARACTER) return onState({ kind: 'noCharacter' });
    // Reconnecting would throw the other window out, which would then do the same.
    if (code === CLOSE_REPLACED) return onState({ kind: 'replaced' });
    if (code === CLOSE_RESTARTING) restarting = true;
    onState({ kind: 'connecting', restarting });
    // Jitter spreads out all players reconnecting after a server restart.
    const delay = Math.min(MAX_RETRY_MS, 500 * 2 ** attempt++) * (0.5 + Math.random() / 2);
    setTimeout(open, delay);
  };

  setInterval(() => {
    const silence = performance.now() - heard;
    const broken =
      (ws.readyState === WebSocket.OPEN && entered && silence > MAX_SILENCE_MS) ||
      (ws.readyState === WebSocket.CONNECTING && silence > MAX_CONNECTING_MS);
    if (!broken) return;
    // Closing a broken connection takes long too, so nobody waits for it.
    ws.onopen = ws.onmessage = ws.onclose = null;
    ws.close(CLOSE_RECONNECTING);
    closed(CLOSE_RECONNECTING);
  }, 1000);
  open();

  return {
    /** Tries again after logging in. */
    reconnect: open,
    /** Enters the world, again after every reconnection. */
    join(character: number) {
      if (playing !== null) return;
      playing = character;
      send({ t: 'join', character });
    },
    /** Asks for the projectiles of other players, or to leave them out. */
    showProjectiles(show: boolean) {
      if (show === projectiles) return;
      projectiles = show;
      if (entered) send({ t: 'showProjectiles', show });
    },
    /** Walks for one tick. */
    step({ x, y }: Vector) {
      if (entered) send({ t: 'move', x, y });
    },
    /** Collects the reward for the mission in this place of the list. */
    buy(ware: number) {
      if (entered) send({ t: 'buy', ware });
    },
    wear(dye: Dye | null) {
      if (entered) send({ t: 'wear', dye });
    },
    claimQuest(quest: number) {
      if (entered) send({ t: 'claimQuest', quest });
    },
    /** Puts an item from the ground in the backpack. */
    pickUp(drop: number) {
      if (entered) send({ t: 'pickUp', drop });
    },
    /** Puts an item from the ground in this position, and what is there on the ground. */
    swapDrop(drop: number, position: number) {
      if (entered) send({ t: 'swapDrop', drop, position });
    },
    /** Moves an item, see `ITEM_KINDS` for the positions. */
    moveItem(from: number, to: number) {
      if (entered) send({ t: 'moveItem', from, to });
    },
    /** Puts an item on the ground. */
    dropItem(position: number) {
      if (entered) send({ t: 'dropItem', position });
    },
    /** Drinks an elixir from the backpack. */
    drinkElixir(position: number) {
      if (entered) send({ t: 'drinkElixir', position });
    },
    /** Goes through the well next to the player. */
    interact() {
      if (entered) send({ t: 'interact' });
    },
    /** Starts charging the teleport to town. */
    teleport() {
      if (entered) send({ t: 'teleport' });
    },
    /** Starts charging the teleport to this player. */
    follow(player: number) {
      if (entered) send({ t: 'follow', player });
    },
    /** Invites a player to the party. */
    invite(player: number) {
      if (entered) send({ t: 'invite', player });
    },
    /** Joins the party of the player who sent an invitation, or turns it down. */
    answer(player: number, accepts: boolean) {
      if (entered) send({ t: accepts ? 'acceptInvitation' : 'declineInvitation', player });
    },
    leaveParty() {
      if (entered) send({ t: 'leaveParty' });
    },
    /** Shoots from where the steps so far lead. */
    shoot(angle: number) {
      if (entered) send({ t: 'shoot', angle });
    },
    drink(potion: PotionKind) {
      if (entered) send({ t: 'drink', potion });
    },
    /** Only for admins, see `ADMIN_ORDERS`. */
    admin(order: AdminOrder, value: number) {
      if (entered) send({ t: 'admin', order, value });
    },
    /** Uses the class item, aimed at this spot. */
    useItem({ x, y }: Vector) {
      if (entered) send({ t: 'useItem', x, y });
    },
  };
}
