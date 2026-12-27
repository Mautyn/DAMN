import { expect, test } from 'vitest';
import { ALL_POSITIONS } from './item.js';
import { Location } from './location.js';
import { Tile } from './map.js';
import { OverflowStage } from './overflow.js';
import {
  decodeClientMessage,
  decodeServerMessage,
  encodeClientMessage,
  encodeServerMessage,
  type ClientMessage,
  type ServerMessage,
} from './protocol.js';

/** What a snapshot says about the player, apart from the position. */
const OWN = {
  level: 1,
  xp: 0,
  hp: 1,
  maxHp: 90,
  teleport: 0,
  follows: false,
  mana: 0,
  maxMana: 0,
  healthPotions: 0,
  manaPotions: 0,
  luck: 95,
};

test.each<ClientMessage>([
  { t: 'hello', version: 513 },
  { t: 'join', character: 70_000 },
  { t: 'move', x: -1, y: 1 },
  { t: 'move', x: 0, y: 0 },
  { t: 'shoot', angle: 0 },
  { t: 'shoot', angle: (3 * Math.PI) / 2 },
  { t: 'useItem', x: 0, y: 512.5 },
  { t: 'showProjectiles', show: true },
  { t: 'showProjectiles', show: false },
  { t: 'arrived' },
  { t: 'interact' },
  { t: 'teleport' },
  { t: 'follow', player: 70_000 },
  { t: 'pickUp', drop: 70_000 },
  { t: 'swapDrop', drop: 70_000, position: 27 },
  { t: 'moveItem', from: 11, to: 0 },
  { t: 'moveItem', from: 4, to: ALL_POSITIONS - 1 },
  { t: 'dropItem', position: 11 },
  { t: 'invite', player: 70_000 },
  { t: 'acceptInvitation', player: 1 },
  { t: 'declineInvitation', player: 4_000_000_000 },
  { t: 'leaveParty' },
  { t: 'claimQuest', quest: 2 },
  { t: 'buy', ware: 8 },
  { t: 'wear', dye: 'curse' },
  { t: 'wear', dye: null },
  { t: 'admin', order: 'boss', value: 19 },
  { t: 'admin', order: 'give', value: 700 },
  { t: 'drink', potion: 'health' },
  { t: 'drink', potion: 'mana' },
  { t: 'drinkElixir', position: 11 },
])('client message survives the wire: %o', (message) => {
  expect(decodeClientMessage(encodeClientMessage(message))).toEqual(message);
});

test.each<ServerMessage>([
  { t: 'outdated' },
  { t: 'online', count: 300 },
  { t: 'quests', quests: [] },
  {
    t: 'quests',
    quests: [
      { id: 'drowners', count: 300, claimed: false },
      { id: 'bosses', count: 1, claimed: true },
    ],
  },
  { t: 'coins', coins: 3_000_000_000 },
  { t: 'admin', isImmortal: true },
  { t: 'unlocks', unlocks: ['dye-moss', 'chest-page-7'] },
  {
    t: 'elixirs',
    elixirs: { hp: 1, mana: 0, attack: 12, defence: 3, speed: 4, dexterity: 5 },
  },
  {
    t: 'died',
    killer: { kind: 36, level: 15 },
    lost: { points: 12.34, luck: 10 },
    left: { points: 111.06, luck: 90 },
    nemesis: { name: 'Gorzyn the Grim', kills: 300 },
  },
  {
    t: 'died',
    killer: null,
    lost: { points: 0, luck: 0 },
    left: { points: 0, luck: 50 },
    nemesis: null,
  },
  { t: 'nemesis', own: null, near: [] },
  {
    t: 'nemesis',
    own: {
      name: 'Gorzyn the Grim',
      kind: 21,
      level: 12,
      x: 511.5,
      y: 7.25,
      kills: 300,
      stake: { points: 12.34, luck: 3000 },
    },
    near: [
      { id: 70_000, name: 'Gorzyn the Grim', isOwn: true },
      { id: 4_000_000_000, name: 'Kosma the Cruel', isOwn: false },
    ],
  },
  {
    t: 'entered',
    self: 70_000,
    class: 'herbalist',
    location: 1,
    width: 2,
    height: 1,
    tiles: new Uint8Array([4, 0]),
  },
  { t: 'snapshot', tick: 0, steps: 0, x: 0, y: 0, ...OWN, entities: [] },
  {
    t: 'snapshot',
    tick: 4_000_000_000,
    steps: 70_000,
    x: 1 / 3,
    y: 511.9999999,
    level: 20,
    xp: 70_000,
    hp: 645,
    maxHp: 1000,
    mana: 28,
    maxMana: 300,
    healthPotions: 6,
    manaPotions: 0,
    luck: 50,
    teleport: 30,
    follows: true,
    entities: [
      { id: 1, kind: 0, x: 0, y: 511.984375, health: 1, class: 'shade' },
      { id: 70_000, kind: 1, x: 512, y: 3.5, health: 0.2 },
    ],
  },
  { t: 'inventory', items: [] },
  {
    t: 'inventory',
    items: [
      { position: 0, item: 'bow-0' },
      { position: 11, item: 'rare-ring-6' },
    ],
  },
  { t: 'drops', drops: [] },
  {
    t: 'drops',
    drops: [
      { id: 70_000, x: 1.5, y: 512, item: 'rare-ring-6' },
      { id: 2, x: 0, y: 0, item: 'bow-0' },
    ],
  },
  { t: 'struck', monsters: [7, 70_000] },
  { t: 'disarmed', shooter: 4_000_000_000 },
  { t: 'windup', started: [7, 4_000_000_000], stopped: [] },
  { t: 'windup', started: [], stopped: [70_000] },
  {
    t: 'fired',
    tick: 4_000_000_000,
    shooter: 70_000,
    shot: {
      look: 0,
      motion: 9,
      mirrored: true,
      piercing: true,
      hostile: false,
      x: 3.5,
      y: 512,
      angle: Math.PI / 2,
      speed: 12,
      range: 4.5,
    },
  },
  { t: 'effects', effects: [] },
  {
    t: 'effects',
    effects: [
      { id: 70_000, class: 'mage', special: 'curse', player: 80_000, x: 1.5, y: 512 },
      { id: 2, class: 'warrior', special: null, player: 3, x: 0, y: 0 },
    ],
  },
  { t: 'chests', open: [] },
  {
    t: 'chests',
    open: [
      { x: 0, y: 511 },
      { x: 300, y: 7 },
    ],
  },
  { t: 'descent', depth: 0, curses: [], isCleared: false, ways: [], reward: [] },
  {
    t: 'descent',
    depth: 12,
    curses: ['thirst', 'last-breath'],
    isCleared: true,
    ways: [
      { portal: 70_000, curse: 'haste' },
      { portal: 4_000_000_000, curse: null },
    ],
    reward: ['elixir-hp', 'elixir-mana'],
  },
  { t: 'portals', portals: [] },
  {
    t: 'portals',
    portals: [
      { id: 70_000, x: 1.5, y: 511.25, to: Location.crypt, isFull: true },
      { id: 4_000_000_000, x: 0, y: 2, to: Location.outlands, isFull: false },
    ],
  },
  { t: 'tiles', tiles: [] },
  {
    t: 'tiles',
    tiles: [
      { x: 0, y: 511, tile: Tile.gate },
      { x: 300, y: 7, tile: Tile.flood },
    ],
  },
  { t: 'wave', x: 1.5, y: 512 },
  { t: 'overflow', well: null },
  { t: 'overflow', well: { x: 700.5, y: 3.5, stage: OverflowStage.boss } },
  {
    t: 'strikes',
    special: 'thunder',
    spots: [
      { x: 1.5, y: 512 },
      { x: 0, y: 7.25 },
    ],
  },
  { t: 'feat', feat: 'blast', player: 70_000, x: 1.5, y: 512, spots: [] },
  { t: 'feat', feat: 'thorns', player: 4_000_000_000, x: 3, y: 0.25, spots: [{ x: 1.5, y: 7.25 }] },
  { t: 'rite', rite: { boss: 70_000, phase: 2, isWarded: true, left: 300 } },
  { t: 'rite', rite: { boss: 1, phase: 0, isWarded: false, left: 80 } },
  { t: 'rite', rite: null },
  {
    t: 'afflictions',
    afflictions: [
      { id: 'chill', left: 40 },
      { id: 'dread', left: 24 },
    ],
  },
  { t: 'afflictions', afflictions: [] },
  { t: 'status', active: 80, cooldown: 320, speed: 1 + 0.15 * 1.1, fireRate: 1.4, fans: true },
  {
    t: 'players',
    players: [
      { id: 70_000, name: 'Oleg_the-3rd', dye: 'curse' },
      { id: 4_000_000_000, name: '', dye: null },
    ],
  },
  {
    t: 'party',
    members: [
      { id: 70_000, name: 'Ann', location: 1, isHere: true, x: 511.5, y: 0.25 },
      { id: 2, name: 'Bob', location: 0, isHere: false, x: 1, y: 2 },
    ],
    invitations: [{ id: 3, name: 'Cat' }],
    invited: [4, 70_001],
  },
  { t: 'party', members: [], invitations: [], invited: [] },
  {
    t: 'whereabouts',
    players: [{ id: 70_000, x: 1023.5, y: 0.25, level: 50 }],
    pause: 200,
    isFighting: true,
  },
  { t: 'whereabouts', players: [], pause: 0, isFighting: false },
  {
    t: 'fired',
    tick: 1,
    shooter: 1,
    shot: {
      look: 1,
      motion: 0,
      mirrored: false,
      piercing: false,
      hostile: true,
      x: 0,
      y: 0,
      angle: 0,
      speed: 7,
      range: 7,
      affliction: 'dread',
    },
  },
])('server message survives the wire: %o', (message) => {
  expect(decodeServerMessage(encodeServerMessage(message))).toEqual(message);
});

test('the handshake layout is frozen, so any two versions understand it', () => {
  expect([...encodeClientMessage({ t: 'hello', version: 258 })]).toEqual([1, 1, 2]);
  expect([...encodeServerMessage({ t: 'outdated' })]).toEqual([1]);
});

test('an angle outside one turn means the same direction', () => {
  const sent = encodeClientMessage({ t: 'shoot', angle: -Math.PI / 2 });
  expect(decodeClientMessage(sent)).toEqual({ t: 'shoot', angle: (3 * Math.PI) / 2 });
  expect(encodeClientMessage({ t: 'shoot', angle: 2 * Math.PI })).toEqual(
    encodeClientMessage({ t: 'shoot', angle: 0 }),
  );
});

test('aiming an item outside the map means its edge', () => {
  const sent = encodeClientMessage({ t: 'useItem', x: -3, y: 5000 });
  expect(decodeClientMessage(sent)).toEqual({ t: 'useItem', x: 0, y: 0xffff / 64 });
});

test('a monster that barely lives does not look dead', () => {
  const entities = [{ id: 1, kind: 1, x: 0, y: 0, health: 0.0001 } as const];
  const sent = encodeServerMessage({
    t: 'snapshot',
    tick: 0,
    steps: 0,
    x: 0,
    y: 0,
    ...OWN,
    entities,
  });
  expect(decodeServerMessage(sent)).toMatchObject({ entities: [{ health: 1 / 255 }] });
});

test('decodes a view into a larger buffer', () => {
  const data = new Uint8Array([9, 9, 1, 0, 7, 9]).subarray(2, 5);
  expect(decodeClientMessage(data)).toEqual({ t: 'hello', version: 7 });
});

test.each([
  ['empty', []],
  ['unknown type', [200]],
  ['truncated hello', [1, 0]],
  ['join with extra bytes', [2, 0]],
  ['truncated move', [3, 1]],
  ['move with extra bytes', [3, 1, 1, 1]],
  ['direction out of range', [3, 128, 0]],
  ['truncated shot', [4, 1]],
  ['setting out of range', [5, 2]],
  ['teleport with extra bytes', [8, 0]],
  ['truncated item use', [9, 0, 0, 0]],
  ['truncated pick-up', [10, 1]],
  ['position out of range', [11, 0, ALL_POSITIONS]],
  ['dropping from out of range', [12, 28]],
  ['swapping with the chest', [19, 0, 0, 0, 1, 28]],
  ['truncated invitation', [13, 0, 0, 1]],
])('rejects an invalid client message: %s', (_name, bytes) => {
  expect(decodeClientMessage(new Uint8Array(bytes))).toBeNull();
});
