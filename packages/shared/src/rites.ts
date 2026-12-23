import { degrees, fan, ring } from './attacks.js';
import type { Attack, MonsterKind } from './monster.js';
import type { Vector } from './movement.js';
import { Look, Motion } from './projectile.js';
import { Kind } from './protocol.js';
import type { Area, Cast, Hazard, Rite, Side } from './rite.js';

/**
 * The rites of all bosses. An arena is at most 19 tiles wide and 13 high inside, so from the home
 * of the boss there are 9 tiles to the sides and 6 up and down. Speeds and pauses here are final:
 * unlike the patterns in monster.ts they are not made quicker.
 */

type Missile = Partial<Attack>;

/** The same thing again and again, `count` times. */
const repeat = (from: number, every: number, count: number, cast: (i: number) => Cast[]): Cast[] =>
  Array.from({ length: count }, (_, i) =>
    cast(i).map((each) => ({ ...each, at: each.at + from + every * i })),
  ).flat();

const fling = (attack: Attack, from?: Vector[], at = 0): Cast => ({
  t: 'throw',
  at,
  attack,
  ...(from && { from }),
});
/** Arms that turn so quickly behind each other that they look like solid beams. */
const beams = (
  from: number,
  seconds: number,
  arms: number,
  /** Degrees per second, clockwise. */
  turning: number,
  missile: Missile,
  start = 0,
) =>
  repeat(from, 0.1, Math.round(seconds * 10), (i) => [
    fling(
      ring(arms, {
        speed: 8,
        range: 12,
        ...missile,
        fixed: true,
        turn: degrees(start + (turning * i) / 10),
      }),
    ),
  ]);
/** A thick ring in which there is a hole at this angle, in degrees. */
const wall = (missile: Missile, hole: number, at = 0) =>
  fling(
    fan(21, degrees(15), {
      speed: 4.5,
      range: 12,
      ...missile,
      fixed: true,
      turn: degrees(180 + hole),
    }),
    undefined,
    at,
  );
const curtain = (side: Side, gaps: number[], missile: Missile, at = 0, width = 3): Cast => ({
  t: 'curtain',
  at,
  side,
  gaps,
  width,
  attack: fan(1, 0, { speed: 5, range: 20, ...missile }),
});
const noose = (missile: Missile, at = 0, count = 14, hole = 4): Cast => ({
  t: 'noose',
  at,
  radius: 4.5,
  hole,
  attack: fan(count, 0, { speed: 3.6, range: 7, ...missile }),
});
const floor = (hazard: Hazard, area: Area, lasts: number, at = 0, warning = 1.3): Cast => ({
  t: 'ground',
  at,
  hazard,
  area,
  warning,
  lasts,
});
const spots = (hazard: Hazard, radius: number, lasts: number, at = 0, warning = 0.9): Cast => ({
  t: 'spots',
  at,
  hazard,
  radius,
  warning,
  lasts,
});

const disc =
  (x: number, y: number, radius: number): Area =>
  (tile) =>
    Math.hypot(tile.x - x, tile.y - y) <= radius;
const either =
  (...areas: Area[]): Area =>
  (tile) =>
    areas.some((area) => area(tile));
const outside =
  (...areas: Area[]): Area =>
  (tile) =>
    !areas.some((area) => area(tile));
/** Between two distances from the middle. */
const band =
  (from: number, to: number): Area =>
  ({ x, y }) =>
    Math.hypot(x, y) >= from && Math.hypot(x, y) < to;
/** Every other stripe of this width, upright or lying. */
const stripes =
  (width: number, odd: number, lying = false): Area =>
  ({ x, y }) =>
    (Math.floor(((lying ? y : x) + 60) / width) + odd) % 2 === 0;
/** Every other square of this size. */
const squares =
  (size: number, odd: number): Area =>
  ({ x, y }) =>
    (Math.floor((x + 60 + size / 2) / size) + Math.floor((y + 60 + size / 2) / size) + odd) % 2 ===
    0;
/** Slices of a cake, the first of which has its middle at this angle, in degrees. */
const slices =
  (count: number, width: number, turn: number): Area =>
  ({ x, y }) => {
    const angle = (Math.atan2(y, x) * 180) / Math.PI - turn + width / 2 + 720;
    return angle % (360 / count) < width;
  };

/** The four corners of an arena, a little inside. */
const CORNERS: Vector[] = [
  { x: -7, y: -4 },
  { x: 7, y: -4 },
  { x: 7, y: 4 },
  { x: -7, y: 4 },
];
const SIDES = ['left', 'top', 'right', 'bottom'] as const;

// What they throw. The colour of a glow around a projectile tells what it does to a player.
const BUBBLE = { look: Look.bubble, damage: 8 } as const;
const FROST = { look: Look.trident, damage: 7, affliction: 'chill' } as const;
const PLUME = { look: Look.feather, damage: 8 } as const;
const CLAW = { look: Look.claw, damage: 8 } as const;
const HORN = { look: Look.horn, damage: 10 } as const;
const SKULL = { look: Look.skull, damage: 9 } as const;
const EVIL_EYE = { look: Look.eye, damage: 8 } as const;
const SCYTHE = { look: Look.sickle, damage: 8 } as const;
const STRAW_FIRE = { look: Look.flame, damage: 7, affliction: 'burn' } as const;
const SLIME = { look: Look.slime, damage: 7 } as const;
const OLD_BONE = { look: Look.bone, damage: 9 } as const;
const SPORE = { look: Look.spore, damage: 7 } as const;
const THORN = { look: Look.thorn, damage: 7 } as const;
const ACORN = { look: Look.beak, damage: 7 } as const;
const THREAD = { look: Look.needle, damage: 7 } as const;
const WISP = { look: Look.wisp, damage: 7 } as const;
const RAY = { look: Look.ray, damage: 7 } as const;
const FLAME = { look: Look.flame, damage: 9 } as const;
const EMBER = { look: Look.spark, damage: 7 } as const;

export const RITES: Partial<Record<MonsterKind, readonly Rite[]>> = {
  // The easy ones teach one thing at a time.
  [Kind['grave-glutton']]: [
    {
      name: 'It is going to be sick',
      seconds: 5.5,
      casts: repeat(0, 1.5, 3, (i) => [
        // Lumps that burst where they land.
        fling(
          ring(6, {
            ...SLIME,
            motion: Motion.settle,
            speed: 5,
            range: 5.5,
            fixed: true,
            turn: degrees(30 * i),
            bursts: ring(6, { ...SLIME, speed: 4, range: 6, fixed: true }),
          }),
        ),
        fling(
          fan(5, degrees(16), { ...OLD_BONE, damage: 12, speed: 6.5, range: 12 }),
          undefined,
          0.8,
        ),
      ]),
    },
    {
      name: 'Dinner is served',
      seconds: 6,
      casts: repeat(0, 1.7, 3, (i) => [
        noose({ ...OLD_BONE, damage: 12, speed: 4.2 }, 0, 12, 4),
        spots('brambles', 1.6, 2.2, 0.6),
        fling(
          ring(10, { ...SLIME, speed: 4, range: 12, fixed: true, turn: degrees(18 * i) }),
          undefined,
          1,
        ),
      ]),
    },
  ],
  [Kind['straw-king']]: [
    {
      name: 'Threshing',
      seconds: 7.5,
      // Two long blades, first one way and then the other.
      casts: [
        ...beams(0, 3.2, 2, 34, SCYTHE),
        ...beams(4, 3, 2, -38, SCYTHE, 100),
        ...repeat(0.8, 1.7, 4, () => [
          fling(fan(5, degrees(18), { ...SCYTHE, speed: 5.5, range: 12 })),
        ]),
      ],
    },
    {
      name: 'Burning the stubble',
      seconds: 8.5,
      casts: [
        ...repeat(0, 2.6, 3, (i) => [floor('fire', stripes(4, i), 1.3)]),
        ...repeat(0.6, 1.3, 6, (i) => [
          fling(ring(10, { ...STRAW_FIRE, speed: 4, range: 12, turn: degrees(22 * i) })),
        ]),
      ],
    },
  ],
  [Kind['amanita-queen']]: [
    {
      name: 'Spore rain',
      seconds: 8,
      casts: repeat(0, 1.5, 5, (i) => [
        spots('curse', 1.5, 1.6),
        fling(
          ring(9, {
            ...SPORE,
            motion: Motion.settle,
            speed: 4,
            range: i % 2 ? 5 : 8,
            fixed: true,
            turn: degrees(20 * i),
          }),
        ),
        fling(fan(4, degrees(16), { ...SPORE, speed: 5, range: 12 }), undefined, 0.7),
      ]),
    },
    {
      name: 'Fairy ring',
      seconds: 9.5,
      // Dancing with her inside the ring, then outside of it, then inside again.
      casts: [
        floor('brambles', band(4.6, 20), 2.6),
        floor('brambles', band(0, 5), 2.6, 3.2),
        floor('brambles', band(4.6, 20), 2.2, 6.4),
        ...repeat(0.8, 1.6, 5, (i) => [
          fling(
            ring(10, {
              ...SPORE,
              motion: Motion.swirl,
              speed: 4,
              range: 12,
              fixed: true,
              turn: degrees(18 * i),
            }),
          ),
          fling(fan(1, 0, { ...SPORE, speed: 5.5, range: 12, affliction: 'dread' }), CORNERS, 0.8),
        ]),
      ],
    },
  ],
  [Kind['elder-oak']]: [
    {
      name: 'The roots wake',
      seconds: 8.5,
      casts: [
        ...repeat(0, 1.5, 5, (i) => [floor('brambles', slices(4, 42, i * 24), 1.6, 0, 1.1)]),
        ...repeat(0.6, 1.2, 6, (i) => [
          fling(ring(15, { ...THORN, speed: 4.5, range: 12, fixed: true, turn: degrees(12 * i) })),
          fling(
            fan(4, degrees(16), { ...THORN, speed: 6.5, range: 12, affliction: 'snare' }),
            undefined,
            0.7,
          ),
        ]),
      ],
    },
    {
      name: 'Shaking the crown',
      seconds: 9,
      casts: [
        // Acorns that crack open, and leaves blown across the arena.
        ...repeat(0, 2, 4, (i) => [
          fling(
            ring(5, {
              ...ACORN,
              motion: Motion.heave,
              speed: 5,
              range: i % 2 ? 4.5 : 7,
              fixed: true,
              turn: degrees(36 * i + 18),
              bursts: ring(7, { ...THORN, speed: 4, range: 7, fixed: true }),
            }),
          ),
          curtain(i % 2 ? 'right' : 'left', [i % 4 < 2 ? -3 : 3], ACORN, 0.5),
          fling(fan(4, degrees(16), { ...ACORN, speed: 6, range: 12 }), undefined, 1.2),
        ]),
      ],
    },
  ],
  [Kind['drowner-king']]: [
    {
      name: 'The tide',
      seconds: 9.5,
      // From wall to wall, and each time the way through is somewhere else.
      casts: [
        ...repeat(0, 1.35, 6, (i) => [
          curtain(i % 2 ? 'right' : 'left', [[-3, 2, -1, -5, 1, 4][i] ?? 0], BUBBLE),
        ]),
        ...repeat(1.1, 1.35, 6, () => [
          fling(fan(5, degrees(18), { ...FROST, speed: 5.5, range: 12 })),
        ]),
      ],
    },
    {
      name: 'The palace sinks',
      seconds: 10,
      casts: [
        floor('water', band(5.2, 20), 2, 0, 1.6),
        floor('water', band(0, 4.6), 2, 3.6, 1.6),
        floor('water', band(5.2, 20), 1.8, 7, 1.6),
        ...repeat(0.6, 1.25, 7, (i) => [
          fling(
            ring(16, {
              ...BUBBLE,
              motion: Motion.weave,
              speed: 4,
              range: 12,
              fixed: true,
              turn: degrees(11 * i),
            }),
          ),
        ]),
        ...repeat(1.2, 2.8, 3, () => [noose(FROST, 0, 12, 5)]),
      ],
    },
  ],
  [Kind['great-weaver']]: [
    {
      name: 'The web',
      seconds: 9,
      casts: [
        floor('web', slices(6, 26, 0), 8, 0, 1),
        ...repeat(0.6, 1.2, 6, (i) => [
          fling(
            ring(18, {
              ...THREAD,
              motion: Motion.cross,
              speed: 4.5,
              range: 12,
              fixed: true,
              turn: degrees(10 * i),
            }),
          ),
          fling(
            fan(5, degrees(14), { ...THREAD, speed: 6, range: 12, affliction: 'snare' }),
            undefined,
            0.8,
          ),
        ]),
      ],
    },
    {
      name: 'The loom',
      seconds: 9.5,
      // The warp and the weft, in turns.
      casts: [
        ...repeat(0, 1.2, 7, (i) => [
          curtain(
            SIDES[i % 4] as Side,
            i % 2 ? [[-6, 0, 6][i % 3] ?? 0, [2, 7, -2][i % 3] ?? 0] : [[-3, 3][(i / 2) % 2] ?? 0],
            { ...THREAD, speed: 4.6 },
          ),
        ]),
        ...repeat(1, 1.6, 5, () => [
          spots('web', 2.2, 2.4),
          fling(fan(5, degrees(15), { ...THREAD, speed: 5.5, range: 12 }), undefined, 0.5),
        ]),
      ],
    },
  ],
  [Kind['lantern-keeper']]: [
    {
      name: 'Lights out',
      seconds: 10,
      // Only where a lantern shines the fen does not rise.
      casts: [
        floor('water', outside(disc(-5, 0, 3.6)), 1.5, 0, 1.8),
        floor('water', outside(disc(4, -2, 3.4)), 1.5, 3.3, 1.8),
        floor('water', outside(disc(-1, 3, 3.2)), 1.5, 6.6, 1.8),
        ...repeat(0.4, 1.4, 6, (i) => [
          fling(
            ring(9, {
              ...WISP,
              motion: Motion.swirl,
              speed: 4,
              range: 12,
              fixed: true,
              turn: degrees(20 * i),
            }),
          ),
        ]),
        ...repeat(2, 2.8, 3, () => [
          fling(fan(3, degrees(18), { ...STRAW_FIRE, speed: 5.5, range: 12 })),
        ]),
      ],
    },
    {
      name: 'He counts his lanterns',
      seconds: 10,
      casts: [
        ...beams(0, 4, 4, 32, WISP),
        ...beams(4.8, 4.4, 4, -34, WISP, 40),
        ...repeat(0.6, 2.2, 4, (i) => [
          floor(
            'water',
            i % 2 ? either(disc(-5, 3, 3), disc(5, -3, 3)) : either(disc(-5, -3, 3), disc(5, 3, 3)),
            1.4,
            0,
            1.5,
          ),
          fling(fan(6, degrees(16), { ...WISP, speed: 5, range: 12, affliction: 'chill' })),
        ]),
      ],
    },
  ],
  [Kind['lady-midday']]: [
    {
      name: 'The sundial',
      seconds: 10,
      // The hand of the dial, with the heat that follows it.
      casts: [
        ...beams(0, 9, 2, 30, RAY),
        ...repeat(0.3, 1.2, 7, (i) => [floor('fire', slices(2, 34, i * 36 - 34), 0.9, 0, 1)]),
        ...repeat(1.1, 1.6, 5, () => [
          fling(fan(4, degrees(22), { ...SCYTHE, speed: 4.5, range: 12 })),
        ]),
      ],
    },
    {
      name: 'High noon',
      seconds: 10,
      // There is little shade at noon.
      casts: [
        floor('fire', outside(disc(-5, -2, 2.6), disc(5, 2, 2.6)), 1.5, 0, 1.8),
        floor('fire', outside(disc(-4, 3, 2.6), disc(4, -3, 2.6)), 1.5, 3.2, 1.8),
        floor('fire', outside(disc(0, 3.5, 2.6), disc(0, -3.5, 2.6)), 1.5, 6.4, 1.8),
        ...repeat(0.5, 1.5, 6, (i) => [
          fling(ring(12, { ...RAY, speed: 4.5, range: 12, fixed: true, turn: degrees(15 * i) })),
          fling(
            fan(1, 0, { ...RAY, speed: 5.5, range: 13, affliction: 'burn' }),
            CORNERS.filter((_, corner) => corner % 2 === i % 2),
            0.7,
          ),
        ]),
      ],
    },
  ],
  [Kind['zmey-gorynych']]: [
    {
      name: 'Three heads, three storms',
      seconds: 10.5,
      // Fire, frost and stone, each head from its own place.
      casts: repeat(0, 1.05, 9, (i) => {
        const head = i % 3;
        const missile = [
          { ...FLAME, affliction: 'burn' as const },
          { ...FROST, look: Look.claw },
          { ...EMBER, damage: 9 },
        ][head];
        const from = [
          { x: -7, y: -4 },
          { x: 7, y: -4 },
          { x: 0, y: 5 },
        ][head] as Vector;
        return [
          fling(fan(7, degrees(17), { ...missile, speed: 5, range: 16 }), [from]),
          fling(
            ring(8, { ...FLAME, speed: 4, range: 12, fixed: true, turn: degrees(22 * i) }),
            undefined,
            0.5,
          ),
        ];
      }),
    },
    {
      name: 'He burns the hoard',
      seconds: 10.5,
      casts: [
        ...repeat(0, 2.4, 4, (i) => [floor('fire', squares(4, i), 1.2)]),
        ...repeat(0.8, 2.4, 4, (i) => [
          fling(
            ring(6, {
              ...EMBER,
              motion: Motion.heave,
              speed: 5,
              range: 6,
              fixed: true,
              turn: degrees(30 * i),
              bursts: ring(7, { ...FLAME, speed: 4, range: 7, fixed: true }),
            }),
          ),
          fling(
            fan(5, degrees(14), { ...FLAME, speed: 6, range: 12, affliction: 'burn' }),
            undefined,
            1.2,
          ),
        ]),
      ],
    },
  ],
  [Kind['striga-mother']]: [
    {
      name: 'Moulting',
      seconds: 10,
      casts: repeat(0, 1.35, 7, (i) => [
        noose(PLUME, 0, 14, 5),
        fling(
          ring(18, {
            ...PLUME,
            motion: Motion.swirl,
            speed: 4.5,
            range: 12,
            fixed: true,
            turn: degrees(9 * i),
          }),
          undefined,
          0.6,
        ),
        fling(
          fan(4, degrees(16), { ...CLAW, speed: 7, range: 12, affliction: 'snare' }),
          undefined,
          1.1,
        ),
      ]),
    },
    {
      name: 'The whole flock',
      seconds: 10.5,
      casts: [
        ...repeat(0, 1.2, 7, (i) => [
          curtain(
            (['left', 'right', 'top', 'right', 'left', 'bottom', 'right'] as const)[i] as Side,
            [[-3, 1, -4, 4, -1, 5, 2][i] ?? 0],
            { ...PLUME, speed: 5.4 },
          ),
        ]),
        ...repeat(0.9, 1.2, 7, () => [
          fling(fan(6, degrees(18), { ...CLAW, speed: 5, range: 12, motion: Motion.cross })),
        ]),
      ],
    },
  ],
  [Kind.firebird]: [
    {
      name: 'It turns to ash',
      seconds: 10,
      // Rings of fire that spread like ripples, with embers that burst again.
      casts: [
        ...repeat(0, 1.1, 8, (i) => [
          floor('fire', band((i % 4) * 2.7, (i % 4) * 2.7 + 2.2), 0.7, 0, 1),
        ]),
        ...repeat(0.5, 1.4, 6, (i) => [
          fling(
            ring(7, {
              ...EMBER,
              speed: 5,
              range: i % 2 ? 4 : 6.5,
              motion: Motion.heave,
              fixed: true,
              turn: degrees(25 * i),
              bursts: ring(6, { ...FLAME, speed: 4, range: 7, fixed: true }),
            }),
          ),
        ]),
      ],
    },
    {
      name: 'It rises again',
      seconds: 11,
      casts: [
        ...beams(0, 4.6, 4, 24, FLAME),
        ...beams(5.4, 4.8, 4, -26, { ...FLAME, look: Look.ray }, 30),
        ...repeat(0.8, 1.8, 5, () => [
          fling(fan(4, degrees(16), { ...PLUME, speed: 5, range: 12, affliction: 'burn' })),
          spots('fire', 1.5, 1.6, 0.5),
        ]),
      ],
    },
  ],
  [Kind['dream-mother']]: [
    {
      name: 'Close your eyes',
      seconds: 11,
      // Whoever meets her gaze walks the wrong way.
      casts: repeat(0, 1.5, 7, (i) => [
        noose(THREAD, 0, 14, 5),
        fling(
          ring(9, {
            ...EVIL_EYE,
            motion: Motion.snake,
            speed: 4.6,
            range: 12,
            affliction: 'dread',
          }),
          undefined,
          0.6,
        ),
        fling(
          ring(18, { ...THREAD, speed: 4.5, range: 12, fixed: true, turn: degrees(10 * i) }),
          undefined,
          1.1,
        ),
      ]),
    },
    {
      name: 'You are still asleep',
      seconds: 11.5,
      casts: [
        ...repeat(0, 2.5, 4, (i) => [floor('curse', squares(5, i), 1.3)]),
        ...repeat(0.4, 1.7, 6, (i) => [
          curtain(
            SIDES[(i * 3) % 4] as Side,
            i % 2 ? [[-5, 5, 0][i % 3] ?? 0] : [[3, -3, 0][i % 3] ?? 0],
            { ...THREAD, speed: 4.6 },
            0,
            4,
          ),
        ]),
        ...repeat(1.4, 2.6, 4, () => [
          fling(fan(5, degrees(24), { ...EVIL_EYE, speed: 5.5, range: 12, affliction: 'dread' })),
        ]),
      ],
    },
  ],
  [Kind['deathless-king']]: [
    {
      name: 'The hare runs',
      seconds: 9,
      // Bones that jump on from where they land.
      casts: repeat(0, 1.35, 6, (i) => [
        fling(
          ring(9, {
            ...OLD_BONE,
            speed: 6,
            range: 5,
            fixed: true,
            turn: degrees(25 * i),
            bursts: fan(2, degrees(100), {
              ...OLD_BONE,
              speed: 5.5,
              range: 5,
              bursts: fan(2, degrees(60), { ...OLD_BONE, speed: 5, range: 6 }),
            }),
          }),
        ),
        fling(fan(4, degrees(20), { ...SKULL, speed: 5, range: 12 }), undefined, 0.9),
      ]),
    },
    {
      name: 'The duck takes wing',
      seconds: 9.5,
      casts: [
        ...repeat(0, 1.5, 6, (i) => [
          curtain(i % 2 ? 'top' : 'bottom', [[-6, 4][i % 2] ?? 0, [1, -3][i % 2] ?? 0], {
            ...PLUME,
            range: 14,
            speed: 4.2,
          }),
        ]),
        // The eggs it drops.
        ...repeat(0.7, 1.4, 6, (i) => [
          fling(
            fan(3, degrees(40), {
              ...SKULL,
              motion: Motion.settle,
              speed: 5,
              range: 6,
              turn: degrees(i % 2 ? 15 : -15),
              bursts: ring(7, { ...WISP, speed: 4, range: 7, fixed: true }),
            }),
          ),
        ]),
      ],
    },
    {
      name: 'The needle',
      seconds: 11,
      casts: [
        ...beams(0, 5, 3, 32, THREAD),
        ...beams(5.6, 4.8, 3, -36, { ...THREAD, affliction: 'drain' }, 60),
        ...repeat(0.7, 2, 5, (i) => [
          wall({ ...SKULL, speed: 4 }, 70 * i),
          spots('curse', 1.4, 1.6, 0.8),
        ]),
      ],
    },
  ],
  [Kind['well-bies']]: [
    {
      name: 'The rope tightens',
      seconds: 11,
      spent: 6,
      casts: [
        ...beams(0, 4.8, 4, 26, HORN),
        ...beams(5.4, 5, 4, -28, HORN, 45),
        ...repeat(1, 2.5, 4, () => [noose({ ...EVIL_EYE, affliction: 'chill' }, 0, 12, 5)]),
      ],
    },
    {
      name: 'The well has no bottom',
      seconds: 12,
      spent: 6,
      casts: [
        floor('curse', outside(disc(-5, 2, 2.9), disc(5, -2, 2.9)), 1.6, 0, 1.9),
        floor('curse', outside(disc(-4, -3, 2.9), disc(4, 3, 2.9)), 1.6, 3.7, 1.7),
        floor('curse', outside(disc(-6, 0, 2.9), disc(6, 0, 2.9)), 1.6, 7.4, 1.7),
        ...repeat(0.6, 1.35, 8, (i) => [
          fling(ring(16, { ...HORN, speed: 4.5, range: 12, fixed: true, turn: degrees(11 * i) })),
          fling(
            fan(5, degrees(16), { ...EVIL_EYE, speed: 5.5, range: 12, affliction: 'drain' }),
            undefined,
            0.8,
          ),
        ]),
      ],
    },
  ],
  [Kind.chernobog]: [
    {
      name: 'Eclipse',
      seconds: 11,
      // The shadow turns one way, and what hides in it the other.
      casts: [
        ...repeat(0, 1.3, 8, (i) => [floor('curse', slices(2, 60, i * 32), 1.1, 0, 1.2)]),
        ...beams(0.6, 9.6, 2, -26, WISP, 90),
        ...repeat(1.2, 1.9, 5, () => [
          fling(fan(5, degrees(20), { ...HORN, speed: 5, range: 12 })),
        ]),
      ],
    },
    {
      name: 'The black sun',
      seconds: 12.5,
      casts: [
        floor('curse', band(6, 20), 11, 0, 1.6),
        ...repeat(0.4, 1.5, 8, (i) => [wall(SKULL, 55 * i + (i % 2 ? 90 : 0))]),
        ...repeat(1.1, 2.2, 5, () => [
          fling(fan(3, degrees(28), { ...EVIL_EYE, speed: 5, range: 12, affliction: 'dread' })),
        ]),
      ],
    },
  ],
};

/** The rite with which this phase of a boss begins, if any. The one before the first phase has none. */
export const riteOf = (kind: MonsterKind, phase: number): Rite | undefined => RITES[kind]?.[phase];
