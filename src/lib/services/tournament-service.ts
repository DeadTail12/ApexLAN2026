import { prisma } from "@/lib/prisma";

export interface TournamentStandingRow {
  teamId: string;
  teamName: string;
  matchesPlayed: number;
  killsRing12: number;
  killsRing34: number;
  killsRing56: number;
  killPoints: number;
  placementPoints: number;
  placementSum: number;
  totalPoints: number;
}

/**
 * Recomputes the tournament standings by summing every team's MatchResult
 * rows across all imported matches. There's no separate "standings" table
 * to invalidate — importing a match (see MatchImportService) simply adds
 * more MatchResult rows, so this aggregation is always current by
 * construction rather than a cache that needs updating.
 */
export async function getTournamentStandings(
  tournamentId: string,
): Promise<TournamentStandingRow[]> {
  const teams = await prisma.team.findMany({
    where: { tournamentId },
    include: { matchResults: true },
  });

  const rows: TournamentStandingRow[] = teams
    .filter((team) => team.matchResults.length > 0)
    .map((team) => {
      const totals = team.matchResults.reduce(
        (acc, result) => ({
          killsRing12: acc.killsRing12 + result.killsRing12,
          killsRing34: acc.killsRing34 + result.killsRing34,
          killsRing56: acc.killsRing56 + result.killsRing56,
          killPoints: acc.killPoints + result.killPoints,
          placementPoints: acc.placementPoints + result.placementPoints,
          placementSum: acc.placementSum + result.placement,
          totalPoints: acc.totalPoints + result.totalPoints,
        }),
        {
          killsRing12: 0,
          killsRing34: 0,
          killsRing56: 0,
          killPoints: 0,
          placementPoints: 0,
          placementSum: 0,
          totalPoints: 0,
        },
      );

      return {
        teamId: team.id,
        teamName: team.name,
        matchesPlayed: team.matchResults.length,
        ...totals,
      };
    });

  return rows.sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (b.killPoints !== a.killPoints) return b.killPoints - a.killPoints;
    return a.placementSum - b.placementSum;
  });
}
