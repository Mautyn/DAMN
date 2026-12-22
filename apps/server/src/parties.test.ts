import { Location, newProgress, PARTY_CAPACITY } from '@damn/shared';
import { expect, test } from 'vitest';
import { INSTANCE_CAPACITY, World, type Instance, type Player } from './world.js';

const setUp = () => {
  const world = new World(Location.town);
  const { parties } = world;
  const join = () => world.join(newProgress(), 'mage');
  /** Invites and accepts at once. */
  const gather = (instance: Instance, inviter: Player, ...others: Player[]) => {
    for (const other of others) {
      parties.invite(instance, inviter, other.id);
      parties.accept(other, inviter.id);
    }
  };
  return { world, parties, join, gather };
};
const everyone = (...joined: { instance: Instance; player: Player }[]) =>
  joined.map((playing, i) => ({ ...playing, name: `Player${i}` }));

test('an invitation makes a party only once it is accepted', () => {
  const { parties, join } = setUp();
  const [a, b] = [join(), join()];
  parties.invite(a.instance, a.player, b.player.id);
  expect(parties.membersOf(a.player).size).toBe(0);
  parties.accept(b.player, a.player.id);
  expect([...parties.membersOf(a.player)]).toEqual([a.player, b.player]);
  expect(parties.membersOf(b.player)).toBe(parties.membersOf(a.player));
});

test('nobody joins without an invitation or after declining it', () => {
  const { parties, join } = setUp();
  const [a, b] = [join(), join()];
  parties.accept(b.player, a.player.id);
  parties.invite(a.instance, a.player, b.player.id);
  parties.decline(b.player, a.player.id);
  parties.accept(b.player, a.player.id);
  expect(parties.membersOf(b.player).size).toBe(0);
});

test('players invite only in town, and going away drops the invitation', () => {
  const { world, parties, join } = setUp();
  const [a, b] = [join(), join()];
  parties.invite(a.instance, a.player, b.player.id);
  parties.dropInvitations(b.player);
  parties.accept(b.player, a.player.id);
  const outlands = world.travel(a.instance, a.player, { to: Location.outlands });
  world.travel(b.instance, b.player, { to: Location.outlands });
  parties.invite(outlands, a.player, b.player.id);
  parties.accept(b.player, a.player.id);
  expect(parties.membersOf(b.player).size).toBe(0);
});

test('a party has a limit, also for those invited before it filled up', () => {
  const { parties, join, gather } = setUp();
  const { instance, player } = join();
  const others = Array.from({ length: PARTY_CAPACITY }, () => join().player);
  const late = others.pop() as Player;
  parties.invite(instance, player, late.id);
  gather(instance, player, ...others);
  parties.accept(late, player.id);
  expect(parties.membersOf(player).size).toBe(PARTY_CAPACITY);
  expect(parties.membersOf(late).size).toBe(0);
  // The invitation still works when somebody leaves.
  parties.leave(others[0] as Player);
  parties.accept(late, player.id);
  expect(parties.membersOf(player).has(late)).toBe(true);
});

test('accepting another invitation changes the party, and one player is no party', () => {
  const { parties, join, gather } = setUp();
  const [a, b, c] = [join(), join(), join()];
  gather(a.instance, a.player, b.player);
  gather(a.instance, c.player, b.player);
  expect(parties.membersOf(a.player).size).toBe(0);
  expect([...parties.membersOf(c.player)]).toEqual([c.player, b.player]);
  parties.forget(b.player);
  expect(parties.membersOf(c.player).size).toBe(0);
});

test('a party meets in the same copy, even when it is full or not the first one', () => {
  const { world, parties, join, gather } = setUp();
  const [a, b, c] = [join(), join(), join()];
  gather(a.instance, a.player, b.player, c.player);
  const stranger = () => {
    const { instance, player } = join();
    return { player, instance: world.travel(instance, player, { to: Location.outlands }) };
  };
  const first = Array.from({ length: INSTANCE_CAPACITY }, stranger);
  const second = world.travel(a.instance, a.player, { to: Location.outlands });
  expect(second).not.toBe(first[0]?.instance);

  // Now the first copy has a free place, but the party is in the second.
  world.leave(first[0]?.instance as Instance, first[0]?.player as Player);
  expect(world.travel(b.instance, b.player, { to: Location.outlands })).toBe(second);

  stranger();
  while (second.players.size < INSTANCE_CAPACITY) expect(stranger().instance).toBe(second);
  expect(world.travel(c.instance, c.player, { to: Location.outlands })).toBe(second);

  // Without the party they are strangers again.
  world.travel(second, c.player, { to: Location.town });
  parties.leave(c.player);
  expect(stranger().instance).not.toBe(first[1]?.instance);
});

test('a player learns where the party is, but nothing about its HP', () => {
  const { world, parties, join, gather } = setUp();
  const [a, b, c] = [join(), join(), join()];
  gather(a.instance, a.player, b.player);
  parties.invite(a.instance, c.player, a.player.id);
  parties.invite(a.instance, a.player, c.player.id);
  b.player.hp = 1;
  b.instance = world.travel(b.instance, b.player, { to: Location.outlands });
  const { id, x, y } = b.player;
  const [first, ...rest] = everyone(a, b, c);
  if (!first) throw new Error('Nobody');
  expect(parties.describe(first, [first, ...rest])).toEqual({
    t: 'party',
    members: [{ id, name: 'Player1', location: Location.outlands, isHere: false, x, y }],
    invitations: [{ id: c.player.id, name: 'Player2' }],
    invited: [c.player.id],
  });
  const stranger = { ...join(), name: 'Player3' };
  expect(parties.describe(stranger, [first, ...rest, stranger])).toBeNull();
});
