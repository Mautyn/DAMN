/** What the player can change. Kept in the browser, so it survives a refresh. */

/** Keys are matched by position (`KeyboardEvent.code`), so the defaults fit any layout. */
export const DEFAULT_KEYS = {
  up: 'KeyW',
  left: 'KeyA',
  down: 'KeyS',
  right: 'KeyD',
  rotateLeft: 'KeyQ',
  rotateRight: 'KeyE',
  resetView: 'KeyZ',
  item: 'Space',
  healthPotion: 'KeyF',
  manaPotion: 'KeyV',
  interact: 'KeyG',
  teleport: 'KeyR',
  map: 'KeyM',
  character: 'KeyI',
  party: 'KeyP',
  ranking: 'KeyB',
};

export type Action = keyof typeof DEFAULT_KEYS;
export type Keys = Record<Action, string>;

export interface Settings {
  /** 0 to 1. */
  music: number;
  /** 0 to 1. */
  effects: number;
  /** 0 to 1, how fast the camera turns. See turnRate. */
  turning: number;
  keys: Keys;
  /** The projectiles of other players. */
  projectiles: boolean;
  /** A rim around the player's own character. */
  rim: boolean;
}

/**
 * Escape and Tab close windows and move between controls. The others belong to shortcuts of the
 * browser, such as Ctrl+W, and the game ignores what is pressed together with them.
 */
const RESERVED_KEYS = /^(Escape|Tab|(Control|Alt|Meta|OS)(Left|Right))$/;
/** Whether an action can have this key. */
export const canBind = (code: string) => code !== '' && !RESERVED_KEYS.test(code);

const STORAGE_KEY = 'damn.settings';

const defaults = (): Settings => ({
  music: 0.45,
  effects: 0.8,
  turning: 0.5,
  keys: { ...DEFAULT_KEYS },
  projectiles: false,
  rim: true,
});

/** Takes over whatever is valid, because the stored text may be old or edited by hand. */
function parse(text: string | null): Settings {
  const settings = defaults();
  let stored;
  try {
    stored = JSON.parse(text ?? 'null') as Partial<Record<keyof Settings, unknown>> | null;
  } catch {
    return settings;
  }
  if (typeof stored !== 'object' || !stored) return settings;

  for (const name of ['music', 'effects', 'turning'] as const) {
    const value = stored[name];
    if (typeof value === 'number' && value >= 0 && value <= 1) settings[name] = value;
  }
  for (const name of ['projectiles', 'rim'] as const) {
    const value = stored[name];
    if (typeof value === 'boolean') settings[name] = value;
  }
  const keys = (stored.keys ?? {}) as Partial<Keys>;
  // E was the default for interacting before the camera could turn. All keys are stored together,
  // so nobody chose it and it would only take E away from the camera.
  const isOlder = !keys.rotateRight && keys.interact === 'KeyE';
  for (const action of Object.keys(DEFAULT_KEYS) as Action[]) {
    if (isOlder && action === 'interact') continue;
    const code = keys[action];
    // Like when the player chooses it, so that two actions never share a key. An action added after
    // the keys were stored may find its default taken.
    if (typeof code === 'string' && canBind(code))
      settings.keys = bind(settings.keys, action, code);
  }
  return settings;
}

/** Times the normal speed: a third of it at 0, the normal speed at 0.5 and three times it at 1. */
export const turnRate = (turning: number) => 3 ** (2 * turning - 1);

/** Gives the action this key. The action that had it takes the old one. */
export function bind(keys: Keys, action: Action, code: string): Keys {
  const next = { ...keys };
  for (const other of Object.keys(next) as Action[])
    if (next[other] === code) next[other] = keys[action];
  next[action] = code;
  return next;
}

/** `storage` may refuse to work, as in some private windows. Settings then last until a refresh. */
export function createSettings(storage: () => Pick<Storage, 'getItem' | 'setItem'>) {
  let text: string | null = null;
  try {
    text = storage().getItem(STORAGE_KEY);
  } catch {
    // Start with the defaults.
  }
  let settings = parse(text);
  const listeners: ((settings: Settings) => void)[] = [];

  return {
    get: () => settings,
    set(change: Partial<Settings>) {
      settings = { ...settings, ...change };
      try {
        storage().setItem(STORAGE_KEY, JSON.stringify(settings));
      } catch {
        // Kept in memory only.
      }
      for (const listener of listeners) listener(settings);
    },
    /** Calls `listener` now and after every change. */
    subscribe(listener: (settings: Settings) => void) {
      listeners.push(listener);
      listener(settings);
    },
  };
}

export type SettingsStore = ReturnType<typeof createSettings>;
