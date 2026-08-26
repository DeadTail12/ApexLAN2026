import { prisma } from "@/lib/prisma";
import { OverstatService } from "@/lib/overstat/overstat-client";
import { LiveDataService } from "@/lib/overstat/live-data-service";
import { normalizeMatch } from "@/lib/overstat/normalize";
import { resolveRing } from "@/lib/scoring/ring-resolver";
import { computeTeamScore, pointsForRing } from "@/lib/scoring/scoring-service";
import { scoringRules } from "@/config/scoring-rules";
import type { Prisma } from "@/generated/prisma/client";
import type { NormalizedKillEvent, NormalizedTeam } from "@/types/domain";

export class MatchAlreadyImportedError extends Error {
  constructor(overstatMatchId: string) {
    super(`Матч уже импортирован.`);
    this.name = "MatchAlreadyImportedError";
    this.overstatMatchId = overstatMatchId;
  }
  overstatMatchId: string;
}

async function upsertTeamWithPlayers(
  tx: Prisma.TransactionClient,
  tournamentId: string,
  team: NormalizedTeam,
) {
  const existing = await tx.team.findUnique({
    where: {
      tournamentId_overstatTeamId: {
        tournamentId,
        overstatTeamId: team.overstatTeamId,
      },
    },
  });

  const record =
    existing ??
    (await tx.team.create({
      data: {
        tournamentId,
        name: team.name,
        overstatTeamId: team.overstatTeamId,
      },
    }));

  for (const player of team.players) {
    await tx.player.upsert({
      where: { teamId_uid: { teamId: record.id, uid: player.uid } },
      update: { nickname: player.nickname },
      create: { teamId: record.id, uid: player.uid, nickname: player.nickname },
    });
  }

  return record;
}

/**
 * Orchestrates a full match import: fetch from Overstat, resolve each kill's
 * Ring from Live Data, compute scores, and persist everything atomically.
 * This is the only entry point for adding a match — the user supplies a
 * Match ID and nothing else (see spec: "Пользователь не должен вручную
 * загружать JSON").
 */
export async function importMatch(
  tournamentId: string,
  overstatMatchId: string,
) {
  const existing = await prisma.match.findUnique({
    where: { overstatMatchId },
  });
  if (existing) {
    throw new MatchAlreadyImportedError(overstatMatchId);
  }

  const [rawMatch, timeline] = await Promise.all([
    OverstatService.fetchMatch(overstatMatchId),
    LiveDataService.getMatchTimeline(overstatMatchId),
  ]);
  const normalized = normalizeMatch(rawMatch);

  const killsByTeam = new Map<
    string,
    (NormalizedKillEvent & { ring: number })[]
  >();
  for (const kill of normalized.kills) {
    const ring = resolveRing(timeline, kill.timestamp);
    const list = killsByTeam.get(kill.teamOverstatId) ?? [];
    list.push({ ...kill, ring });
    killsByTeam.set(kill.teamOverstatId, list);
  }

  return prisma.$transaction(async (tx) => {
    const match = await tx.match.create({
      data: {
        overstatMatchId: normalized.overstatMatchId,
        tournamentId,
        playedAt: normalized.playedAt,
      },
    });

    for (const team of normalized.teams) {
      const teamRecord = await upsertTeamWithPlayers(tx, tournamentId, team);
      const kills = killsByTeam.get(team.overstatTeamId) ?? [];

      if (kills.length > 0) {
        await tx.killEvent.createMany({
          data: kills.map((kill) => ({
            matchId: match.id,
            teamId: teamRecord.id,
            killerUid: kill.killerUid,
            killerName: kill.killerName,
            victimUid: kill.victimUid,
            victimName: kill.victimName,
            timestamp: kill.timestamp,
            ring: kill.ring,
            pointsAwarded: pointsForRing(kill.ring, scoringRules),
          })),
        });
      }

      const score = computeTeamScore(
        team.placement,
        kills.map((k) => k.ring),
        scoringRules,
      );

      await tx.matchResult.create({
        data: {
          matchId: match.id,
          teamId: teamRecord.id,
          ...score,
        },
      });
    }

    return tx.match.findUniqueOrThrow({
      where: { id: match.id },
      include: { results: { include: { team: true } } },
    });
  });
}
