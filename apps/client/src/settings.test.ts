import { expect, test } from 'vitest';
import { bind, canBind, createSettings, DEFAULT_KEYS, turnRate } from './settings.js';

function memory(text: string | null = null) {
  let stored = text;
  return {
    getItem: () => stored,
    setItem: (_key: string, value: string) => void (stored = value),
  };
}

test('other players’ projectiles are hidden by default', () => {
  const settings = createSettings(() => memory()).get();
  expect(settings).toMatchObject({ projectiles: false, keys: DEFAULT_KEYS });
});

test('changes survive a refresh', () => {
  const storage = memory();
  const keys = bind(DEFAULT_KEYS, 'up', 'ArrowUp');
  createSettings(() => storage).set({ music: 0, turning: 0.2, projectiles: true, keys });
  expect(createSettings(() => storage).get()).toMatchObject({
    music: 0,
    turning: 0.2,
    projectiles: true,
    keys,
  });
});

test.each([
  'not json',
  'null',
  '7',
  '{"music":2,"effects":"loud","turning":-1,"projectiles":1,"rim":"no","keys":{"up":"Escape","down":"ControlLeft"}}',
])('falls back to the defaults for %s', (text) => {
  const fresh = createSettings(() => memory()).get();
  expect(createSettings(() => memory(text)).get()).toEqual(fresh);
});

test('keys of browser shortcuts cannot be chosen', () => {
  for (const code of ['ControlLeft', 'AltRight', 'MetaLeft', 'Escape', 'Tab', ''])
    expect(canBind(code)).toBe(false);
  for (const code of ['ShiftLeft', 'Space', 'KeyW', 'F4']) expect(canBind(code)).toBe(true);
});

test('works when the browser refuses to store anything', () => {
  const settings = createSettings(() => {
    throw new Error('SecurityError');
  });
  settings.set({ effects: 0.1 });
  expect(settings.get().effects).toBe(0.1);
});

test('a key that is taken moves to the other action', () => {
  expect(bind(DEFAULT_KEYS, 'up', 'KeyS')).toEqual({ ...DEFAULT_KEYS, up: 'KeyS', down: 'KeyW' });
});

test('an action added later gets another key when its own is taken', () => {
  const stored = { up: 'KeyE', left: 'ArrowLeft', down: 'KeyS', right: 'KeyD' };
  const { keys } = createSettings(() => memory(JSON.stringify({ keys: stored }))).get();
  expect(keys).toEqual({
    ...stored,
    item: 'Space',
    healthPotion: 'KeyF',
    manaPotion: 'KeyV',
    rotateLeft: 'KeyQ',
    rotateRight: 'KeyW',
    resetView: 'KeyZ',
    interact: 'KeyG',
    teleport: 'KeyR',
    map: 'KeyM',
    character: 'KeyI',
    party: 'KeyP',
    ranking: 'KeyB',
  });
});

test('keys stored before the camera could turn leave E to it', () => {
  const stored = { up: 'KeyT', interact: 'KeyE' };
  const { keys } = createSettings(() => memory(JSON.stringify({ keys: stored }))).get();
  expect(keys).toEqual({ ...DEFAULT_KEYS, up: 'KeyT' });
});

test('a player can still choose E for interacting', () => {
  const chosen = bind(DEFAULT_KEYS, 'interact', 'KeyE');
  const { keys } = createSettings(() => memory(JSON.stringify({ keys: chosen }))).get();
  expect(keys).toEqual({ ...DEFAULT_KEYS, interact: 'KeyE', rotateRight: 'KeyG' });
});

test('the camera turns at its normal speed by default and never stops turning', () => {
  expect(turnRate(createSettings(() => memory()).get().turning)).toBe(1);
  expect(turnRate(0)).toBeCloseTo(1 / 3);
  expect(turnRate(1)).toBeCloseTo(3);
});
