import type { ScoringRules } from "@/config/scoring-rules.schema";
import type { TeamKillBreakdown, TeamScore } from "@/types/domain";

export class ScoringConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ScoringConfigError";
  }
}

/**
 * The tournament table always reports kills in these three fixed Ring
 * buckets (see the MatchResult/results-table spec), independent of how the
 * point value for each bucket is configured.
 */
const RING_BUCKETS = [
  { key: "killsRing12" as const, from: 1, to: 2 },
  { key: "killsRing34" as const, from: 3, to: 4 },
  { key: "killsRing56" as const, from: 5, to: 6 },
];

function bucketKeyForRing(ring: number): keyof TeamKillBreakdown {
  const bucket = RING_BUCKETS.find((b) => ring >= b.from && ring <= b.to);
  if (!bucket) {
    throw new ScoringConfigError(
      `Ring ${ring} does not fall into any known kill-points bucket.`,
    );
  }
  return bucket.key;
}

/** Looks up the configured point value for a kill made in the given Ring. */
export function pointsForRing(ring: number, rules: ScoringRules): number {
  const range = rules.killPoints.find((r) => ring >= r.from && ring <= r.to);
  if (!range) {
    throw new ScoringConfigError(
      `No killPoints range configured for Ring ${ring}. Update scoring-rules.ts.`,
    );
  }
  return range.points;
}

export function aggregateKillBreakdown(rings: number[]): TeamKillBreakdown {
  const breakdown: TeamKillBreakdown = {
    killsRing12: 0,
    killsRing34: 0,
    killsRing56: 0,
  };
  for (const ring of rings) {
    breakdown[bucketKeyForRing(ring)] += 1;
  }
  return breakdown;
}

export function calculateKillPoints(
  rings: number[],
  rules: ScoringRules,
): number {
  return rings.reduce((sum, ring) => sum + pointsForRing(ring, rules), 0);
}

/** Placement points come straight from config; an unconfigured placement scores 0. */
export function calculatePlacementPoints(
  placement: number,
  rules: ScoringRules,
): number {
  return rules.placement[placement] ?? 0;
}

export function computeTeamScore(
  placement: number,
  killRings: number[],
  rules: ScoringRules,
): TeamScore {
  const breakdown = aggregateKillBreakdown(killRings);
  const killPoints = calculateKillPoints(killRings, rules);
  const placementPoints = calculatePlacementPoints(placement, rules);

  return {
    placement,
    placementPoints,
    ...breakdown,
    killPoints,
    totalPoints: placementPoints + killPoints,
  };
}
