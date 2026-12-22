import { Location, PARTY_CAPACITY, type NamedPlayer, type ServerMessage } from '@damn/shared';
import type { Instance, Player } from './world.js';

const NOBODY: ReadonlySet<Player> = new Set();

/** What others in a party learn about a character. */
interface Playing {
  name: string;
  instance: Instance;
  player: Player;
}

/**
 * Who plays together. A party has no leader: everyone in it can invite, and nobody can be thrown
 * out. It ends when only one player is left.
 */
export class Parties {
  private readonly parties = new Map<Player, Set<Player>>();
  /** By the invited player, who invites them. */
  private readonly invitations = new Map<Player, Set<Player>>();

  /** Everyone in the player's party, including the player, or nobody without one. */
  membersOf(player: Player): ReadonlySet<Player> {
    return this.parties.get(player) ?? NOBODY;
  }

  /** Invites someone who is in the same copy of the town. Any other request changes nothing. */
  invite({ location, players }: Instance, from: Player, id: number) {
    if (location !== Location.town || this.isFull(from)) return;
    const invited = [...players].find((player) => player.id === id);
    if (!invited || invited === from || this.membersOf(from).has(invited)) return;
    const inviters = this.invitations.get(invited);
    if (inviters) inviters.add(from);
    else this.invitations.set(invited, new Set([from]));
  }

  /** Joins the party of whoever sent the invitation, and leaves the present one. */
  accept(player: Player, inviterId: number) {
    const inviter = this.inviter(player, inviterId);
    // The party may have filled up in the meantime. A place may still become free.
    if (!inviter || this.isFull(inviter)) return;
    this.leave(player);
    this.invitations.delete(player);
    // Those two may have invited each other.
    this.invitations.get(inviter)?.delete(player);
    const party = this.parties.get(inviter) ?? new Set([inviter]);
    party.add(player);
    for (const member of party) this.parties.set(member, party);
  }

  decline(player: Player, inviterId: number) {
    const inviter = this.inviter(player, inviterId);
    if (inviter) this.invitations.get(player)?.delete(inviter);
  }

  leave(player: Player) {
    const party = this.parties.get(player);
    if (!party) return;
    party.delete(player);
    this.parties.delete(player);
    if (party.size === 1) for (const last of party) this.parties.delete(last);
  }

  /** Invitations are for those in town, so whoever goes away loses them. */
  dropInvitations(player: Player) {
    this.invitations.delete(player);
  }

  /** Call when a character leaves the world. */
  forget(player: Player) {
    this.leave(player);
    this.invitations.delete(player);
    for (const inviters of this.invitations.values()) inviters.delete(player);
  }

  /**
   * What a player should know about parties, or null when there is nothing. Deliberately says
   * nothing about HP, which players never learn about each other.
   */
  describe(
    { player, instance }: Playing,
    everyone: Iterable<Playing>,
  ): Extract<ServerMessage, { t: 'party' }> | null {
    const party = this.membersOf(player);
    const inviters = this.invitations.get(player) ?? NOBODY;
    const members = [];
    const invitations: NamedPlayer[] = [];
    const invited: number[] = [];
    for (const { player: other, name, instance: place } of everyone) {
      const { id, x, y } = other;
      if (other !== player && party.has(other))
        members.push({ id, name, location: place.location, isHere: place === instance, x, y });
      if (inviters.has(other)) invitations.push({ id, name });
      if (this.invitations.get(other)?.has(player)) invited.push(id);
    }
    if (members.length + invitations.length + invited.length === 0) return null;
    return { t: 'party', members, invitations, invited };
  }

  private inviter(player: Player, id: number) {
    return [...(this.invitations.get(player) ?? NOBODY)].find((inviter) => inviter.id === id);
  }

  private isFull(player: Player) {
    return this.membersOf(player).size >= PARTY_CAPACITY;
  }
}
