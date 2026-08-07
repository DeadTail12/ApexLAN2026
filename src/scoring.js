/**
 * Exact scoring table copied from
 * ApexLegendsSystemLAN-claude-standard-points-version.
 */
export const SCORING_RULES = Object.freeze({
  placement: Object.freeze({
    1: 24,
    2: 18,
    3: 14,
    4: 10,
    5: 8,
    6: 6,
    7: 6,
    8: 4,
    9: 4,
    10: 4,
    11: 2,
    12: 2,
    13: 2,
    14: 2,
    15: 2,
    16: 0,
    17: 0,
    18: 0,
    19: 0,
    20: 0,
  }),
  killPoints: Object.freeze([{ from: 1, to: 999, points: 1 }]),
});

const RING_BUCKETS = [
  { key: "killsRing12", from: 1, to: 2 },
  { key: "killsRing34", from: 3, to: 4 },
  { key: "killsRing56", from: 5, to: 999 },
];

export class ScoringConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = "ScoringConfigError";
  }
}

function bucketKeyForRing(ring) {
  const bucket = RING_BUCKETS.find(
    ({ from, to }) => ring >= from && ring <= to,
  );
  if (!bucket) {
    throw new ScoringConfigError(
      `Ring ${ring} does not fall into any known kill-points bucket.`,
    );
  }
  return bucket.key;
}

export function pointsForRing(ring, rules = SCORING_RULES) {
  const range = rules.killPoints.find(
    ({ from, to }) => ring >= from && ring <= to,
  );
  if (!range) {
    throw new ScoringConfigError(
      `No killPoints range configured for Ring ${ring}.`,
    );
  }
  return range.points;
}

export function aggregateKillBreakdown(rings) {
  const breakdown = {
    killsRing12: 0,
    killsRing34: 0,
    killsRing56: 0,
  };

  for (const ring of rings) {
    breakdown[bucketKeyForRing(ring)] += 1;
  }

  return breakdown;
}

export function calculateKillPoints(rings, rules = SCORING_RULES) {
  return rings.reduce((sum, ring) => sum + pointsForRing(ring, rules), 0);
}

export function calculatePlacementPoints(
  placement,
  rules = SCORING_RULES,
) {
  return rules.placement[placement] ?? 0;
}

export function computeTeamScore(
  placement,
  killRings,
  rules = SCORING_RULES,
) {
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

/** Tie-break order copied from the source project's tournament service. */
export function sortScoreRows(rows) {
  return [...rows].sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (b.killPoints !== a.killPoints) return b.killPoints - a.killPoints;

    const aPlacement = a.placementSum ?? a.placement;
    const bPlacement = b.placementSum ?? b.placement;
    if (aPlacement !== bPlacement) return aPlacement - bPlacement;

    return a.teamName.localeCompare(b.teamName, "ru");
  });
}
