import { expect, test } from 'vitest';
import {
  decodeClientMessage,
  decodeServerMessage,
  encodeClientMessage,
  encodeServerMessage,
  type ClientMessage,
  type ServerMessage,
} from './protocol.js';

test.each<ClientMessage>([
  { t: 'hello', version: 513 },
  { t: 'join', character: 70_000 },
  { t: 'move', x: -1, y: 1 },
  { t: 'move', x: 0, y: 0 },
])('client message survives the wire: %o', (message) => {
  expect(decodeClientMessage(encodeClientMessage(message))).toEqual(message);
});

test.each<ServerMessage>([
  { t: 'outdated' },
  { t: 'online', count: 300 },
  { t: 'entered', self: 70_000, width: 2, height: 1, tiles: new Uint8Array([4, 0]) },
  { t: 'snapshot', tick: 0, steps: 0, x: 0, y: 0, entities: [] },
  {
    t: 'snapshot',
    tick: 4_000_000_000,
    steps: 70_000,
    x: 1 / 3,
    y: 511.9999999,
    entities: [
      { id: 1, x: 0, y: 511.984375 },
      { id: 70_000, x: 512, y: 3.5 },
    ],
  },
])('server message survives the wire: %o', (message) => {
  expect(decodeServerMessage(encodeServerMessage(message))).toEqual(message);
});

test('the handshake layout is frozen, so any two versions understand it', () => {
  expect([...encodeClientMessage({ t: 'hello', version: 258 })]).toEqual([1, 1, 2]);
  expect([...encodeServerMessage({ t: 'outdated' })]).toEqual([1]);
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
])('rejects an invalid client message: %s', (_name, bytes) => {
  expect(decodeClientMessage(new Uint8Array(bytes))).toBeNull();
});
