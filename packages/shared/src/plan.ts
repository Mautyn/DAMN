/** The board at /plan: what is done, what comes next and what players suggest. */

/** The columns, from left to right. */
export const PLAN_STATUSES = ['proposed', 'queued', 'started', 'done'] as const;
export type PlanStatus = (typeof PLAN_STATUSES)[number];

export const REACTIONS = ['like', 'dislike', 'love'] as const;
export type Reaction = (typeof REACTIONS)[number];

export const PROPOSAL_TITLE_MAX = 60;
export const PROPOSAL_TEXT_MAX = 500;

export interface PlanCard {
  id: string;
  status: PlanStatus;
  title: string;
  text: string;
  /** Who suggested it. */
  by?: string;
  /** Sent in by a player, so it is in the database and an admin can move it. */
  isProposal: boolean;
  /** Suggested by whoever asks. */
  isOwn: boolean;
  reactions: Record<Reaction, number>;
  /** The reaction of whoever asks. */
  reaction: Reaction | null;
}

export interface Plan {
  /** What whoever asks may do. Without logging in the board can only be read. */
  role: 'guest' | 'player' | 'admin';
  cards: PlanCard[];
}

/** Explains what is wrong with a proposal, or returns null when it can be saved. */
export function checkProposal(title: string, text: string): string | null {
  if (title.length < 3 || title.length > PROPOSAL_TITLE_MAX)
    return `A title has 3 to ${PROPOSAL_TITLE_MAX} characters.`;
  if (text.length > PROPOSAL_TEXT_MAX)
    return `A description has up to ${PROPOSAL_TEXT_MAX} characters.`;
  return null;
}
