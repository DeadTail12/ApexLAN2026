import { z } from "zod";

/**
 * ASSUMPTION: Overstat's public API contract was not provided with the spec
 * (the spec itself flags this as an open question). These schemas describe
 * a reasonable, best-effort shape for the Match API and Live Data API and
 * are the *only* place that shape is assumed — everything downstream
 * (RingResolver, ScoringService, MatchImportService) works against the
 * normalized types in src/types/domain.ts instead.
 *
 * If the real Overstat response shape differs, only the parsing in
 * OverstatService/LiveDataService (src/lib/overstat/*) needs to change.
 */

export const overstatPlayerSchema = z.object({
  uid: z.string(),
  nickname: z.string(),
});

export const overstatTeamSchema = z.object({
  teamId: z.string(),
  name: z.string(),
  placement: z.number().int().positive(),
  players: z.array(overstatPlayerSchema),
});

export const overstatKillEventSchema = z.object({
  killerUid: z.string(),
  killerName: z.string(),
  victimUid: z.string(),
  victimName: z.string(),
  teamId: z.string(),
  /** Seconds elapsed since match start. */
  timestamp: z.number().nonnegative(),
});

export const overstatMatchSchema = z.object({
  matchId: z.string(),
  playedAt: z.string(),
  teams: z.array(overstatTeamSchema),
  killFeed: z.array(overstatKillEventSchema),
});

export type OverstatMatch = z.infer<typeof overstatMatchSchema>;

/**
 * A single Ring-close event from the match's Live Data timeline: the Ring
 * number that starts closing, and the timestamp it started at.
 */
export const overstatRingEventSchema = z.object({
  ring: z.number().int().positive(),
  startTimestamp: z.number().nonnegative(),
});

export const overstatLiveDataSchema = z.object({
  matchId: z.string(),
  ringEvents: z.array(overstatRingEventSchema),
});

export type OverstatLiveData = z.infer<typeof overstatLiveDataSchema>;
