/**
 * Domain-level types shared between the Overstat integration, the scoring
 * engine, and persistence. These are intentionally decoupled from Overstat's
 * exact wire format (see src/types/overstat-api.ts) so RingResolver and
 * ScoringService never need to change if the API contract shifts — only the
 * normalization step in OverstatService/LiveDataService would.
 */

export interface NormalizedPlayer {
  uid: string;
  nickname: string;
}

export interface NormalizedTeam {
  overstatTeamId: string;
  name: string;
  placement: number;
  players: NormalizedPlayer[];
}

export interface NormalizedKillEvent {
  killerUid: string;
  killerName: string;
  victimUid: string;
  victimName: string;
  /** The team credited with the elimination. */
  teamOverstatId: string;
  /** Seconds elapsed since match start. */
  timestamp: number;
}

export interface NormalizedMatch {
  overstatMatchId: string;
  playedAt: Date;
  teams: NormalizedTeam[];
  kills: NormalizedKillEvent[];
}

/**
 * One contiguous window during which a given Ring number was active,
 * derived from the match's Live Data timeline. Windows are sorted
 * ascending by `startTimestamp` and cover the whole match — the last
 * window's `endTimestamp` is `null` (active until the match ends).
 */
export interface RingWindow {
  ring: number;
  startTimestamp: number;
  endTimestamp: number | null;
}

export type MatchTimeline = RingWindow[];

export interface TeamKillBreakdown {
  killsRing12: number;
  killsRing34: number;
  killsRing56: number;
}

export interface TeamScore extends TeamKillBreakdown {
  placement: number;
  placementPoints: number;
  killPoints: number;
  totalPoints: number;
}
