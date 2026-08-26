import type { OverstatMatch } from "@/types/overstat-api";
import type { NormalizedMatch } from "@/types/domain";

/** Maps Overstat's wire format to this app's internal domain types. */
export function normalizeMatch(raw: OverstatMatch): NormalizedMatch {
  return {
    overstatMatchId: raw.matchId,
    playedAt: new Date(raw.playedAt),
    teams: raw.teams.map((team) => ({
      overstatTeamId: team.teamId,
      name: team.name,
      placement: team.placement,
      players: team.players.map((player) => ({
        uid: player.uid,
        nickname: player.nickname,
      })),
    })),
    kills: raw.killFeed.map((kill) => ({
      killerUid: kill.killerUid,
      killerName: kill.killerName,
      victimUid: kill.victimUid,
      victimName: kill.victimName,
      teamOverstatId: kill.teamId,
      timestamp: kill.timestamp,
    })),
  };
}
