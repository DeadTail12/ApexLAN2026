import {
  SCORING_RULES,
  computeTeamScore,
  pointsForRing,
} from "./scoring.js";

export class TelemetryParseError extends Error {
  constructor(message) {
    super(message);
    this.name = "TelemetryParseError";
  }
}

export class RingResolutionError extends Error {
  constructor(message) {
    super(message);
    this.name = "RingResolutionError";
  }
}

function unwrapEvent(raw) {
  if (raw && typeof raw === "object" && raw.data && typeof raw.data === "object") {
    return raw.data;
  }
  return raw;
}

function isPlayerRef(value) {
  return Boolean(
    value &&
      typeof value === "object" &&
      typeof value.name === "string" &&
      Number.isInteger(value.teamId) &&
      typeof value.teamName === "string" &&
      typeof value.nucleusHash === "string",
  );
}

function readPlayerRef(value, category) {
  if (!isPlayerRef(value)) {
    throw new TelemetryParseError(
      `Событие ${category} содержит некорректные данные игрока.`,
    );
  }
  return value;
}

function readTimestamp(event, category) {
  if (typeof event.timestamp !== "number" || !Number.isFinite(event.timestamp)) {
    throw new TelemetryParseError(
      `Событие ${category} содержит некорректный timestamp.`,
    );
  }
  return event.timestamp;
}

/**
 * Exact normalization convention copied from the reference project:
 * Ring 1 starts at Playing; each ringStartClosing starts the next Ring.
 */
export function parseMatchTelemetry(raw) {
  if (!Array.isArray(raw)) {
    throw new TelemetryParseError(
      "Файл должен быть JSON-массивом событий матча (Apex Legends Live API).",
    );
  }

  const events = raw.map(unwrapEvent);
  let serverId;
  let matchStartTimestamp;
  const ringStartTimestamps = [];
  const kills = [];
  const eliminationOrder = [];
  let winnerTeamIds;
  const roster = new Map();
  const playerStats = new Map();

  function registerStatPlayer(ref) {
    if (!isPlayerRef(ref)) return undefined;
    const existing = playerStats.get(ref.nucleusHash) ?? {
      uid: ref.nucleusHash,
      playerName: ref.name,
      teamExternalId: String(ref.teamId),
      teamName: ref.teamName,
      damage: 0,
      eventKills: 0,
      eventAssists: 0,
      eventKnockdowns: 0,
      reportedKills: null,
      reportedAssists: null,
      reportedKnockdowns: null,
    };
    existing.playerName = ref.name;
    existing.teamExternalId = String(ref.teamId);
    existing.teamName = ref.teamName;
    playerStats.set(ref.nucleusHash, existing);
    return existing;
  }

  function registerPlayer(ref) {
    registerStatPlayer(ref);
    const teamId = String(ref.teamId);
    let team = roster.get(teamId);
    if (!team) {
      team = {
        externalTeamId: teamId,
        name: ref.teamName,
        players: new Map(),
      };
      roster.set(teamId, team);
    }
    if (!team.players.has(ref.nucleusHash)) {
      team.players.set(ref.nucleusHash, {
        uid: ref.nucleusHash,
        nickname: ref.name,
      });
    }
  }

  for (const event of events) {
    if (!event || typeof event !== "object") continue;

    switch (event.category) {
      case "matchSetup": {
        if (typeof event.serverId !== "string" || !event.serverId) {
          throw new TelemetryParseError(
            "Событие matchSetup не содержит корректный serverId.",
          );
        }
        serverId = event.serverId;
        break;
      }
      case "gameStateChanged": {
        const timestamp = readTimestamp(event, event.category);
        if (
          event.state === "Playing" &&
          (matchStartTimestamp === undefined || timestamp < matchStartTimestamp)
        ) {
          matchStartTimestamp = timestamp;
        }
        break;
      }
      case "ringStartClosing": {
        ringStartTimestamps.push(readTimestamp(event, event.category));
        break;
      }
      case "playerKilled": {
        const attacker = readPlayerRef(event.attacker, event.category);
        const victim = readPlayerRef(event.victim, event.category);
        const awardedTo = readPlayerRef(event.awardedTo, event.category);
        registerPlayer(attacker);
        registerPlayer(victim);
        registerPlayer(awardedTo);
        registerStatPlayer(awardedTo).eventKills += 1;
        kills.push({
          killerUid: awardedTo.nucleusHash,
          killerName: awardedTo.name,
          victimUid: victim.nucleusHash,
          victimName: victim.name,
          teamExternalId: String(awardedTo.teamId),
          timestamp: readTimestamp(event, event.category),
        });
        break;
      }
      case "playerDamaged": {
        if (!isPlayerRef(event.attacker) || !isPlayerRef(event.victim)) break;
        registerStatPlayer(event.victim);
        if (
          event.attacker.nucleusHash === event.victim.nucleusHash ||
          event.attacker.teamId === event.victim.teamId ||
          typeof event.damageInflicted !== "number" ||
          !Number.isFinite(event.damageInflicted) ||
          event.damageInflicted <= 0
        ) {
          break;
        }
        registerStatPlayer(event.attacker).damage += event.damageInflicted;
        break;
      }
      case "playerAssist": {
        const stats = registerStatPlayer(event.assistant);
        if (stats) stats.eventAssists += 1;
        break;
      }
      case "playerDowned": {
        const stats = registerStatPlayer(event.attacker);
        if (stats) stats.eventKnockdowns += 1;
        break;
      }
      case "playerStatChanged": {
        const stats = registerStatPlayer(event.player);
        if (
          !stats ||
          !Number.isInteger(event.newValue) ||
          event.newValue < 0
        ) {
          break;
        }
        const statKey = {
          kills: "reportedKills",
          assists: "reportedAssists",
          knockdowns: "reportedKnockdowns",
        }[event.statName];
        if (statKey) {
          stats[statKey] = Math.max(stats[statKey] ?? 0, event.newValue);
        }
        break;
      }
      case "squadEliminated": {
        if (!Array.isArray(event.players) || event.players.length === 0) {
          throw new TelemetryParseError(
            "Событие squadEliminated не содержит игроков команды.",
          );
        }
        const players = event.players.map((player) =>
          readPlayerRef(player, event.category),
        );
        players.forEach(registerPlayer);
        eliminationOrder.push({
          timestamp: readTimestamp(event, event.category),
          teamIds: new Set(players.map((player) => String(player.teamId))),
        });
        break;
      }
      case "matchStateEnd": {
        if (!Array.isArray(event.winners) || event.winners.length === 0) {
          throw new TelemetryParseError(
            "Событие matchStateEnd не содержит победителей.",
          );
        }
        const winners = event.winners.map((player) =>
          readPlayerRef(player, event.category),
        );
        winners.forEach(registerPlayer);
        winnerTeamIds = new Set(
          winners.map((player) => String(player.teamId)),
        );
        break;
      }
      default:
        break;
    }
  }

  if (!serverId) {
    throw new TelemetryParseError(
      "В файле не найдено событие matchSetup с serverId — это не похоже на лог матча.",
    );
  }
  if (matchStartTimestamp === undefined) {
    throw new TelemetryParseError(
      'В файле не найдено событие gameStateChanged со state "Playing" — невозможно определить начало матча, а значит и Ring 1.',
    );
  }
  if (!winnerTeamIds || winnerTeamIds.size === 0) {
    throw new TelemetryParseError(
      "В файле не найдено событие matchStateEnd с победителем — матч не завершён или лог неполный.",
    );
  }
  if (roster.size === 0) {
    throw new TelemetryParseError(
      "В файле не найдено ни одного убийства или выбывания команды — нечего импортировать.",
    );
  }

  const sortedRingStarts = [...ringStartTimestamps].sort((a, b) => a - b);
  const boundaries = [matchStartTimestamp, ...sortedRingStarts];
  const timeline = boundaries.map((startTimestamp, index) => ({
    ring: index + 1,
    startTimestamp,
    endTimestamp: boundaries[index + 1] ?? null,
  }));

  const sortedEliminations = [...eliminationOrder].sort(
    (a, b) => b.timestamp - a.timestamp,
  );
  const placementByTeamId = new Map();
  for (const teamId of winnerTeamIds) placementByTeamId.set(teamId, 1);

  let nextPlacement = 2;
  for (const elimination of sortedEliminations) {
    const teamsAtThisRank = [...elimination.teamIds].filter(
      (teamId) => !placementByTeamId.has(teamId),
    );
    if (teamsAtThisRank.length === 0) continue;
    for (const teamId of teamsAtThisRank) {
      placementByTeamId.set(teamId, nextPlacement);
    }
    nextPlacement += teamsAtThisRank.length;
  }

  const teams = [...roster.values()].map((team) => {
    const placement = placementByTeamId.get(team.externalTeamId);
    if (placement === undefined) {
      throw new TelemetryParseError(
        `Не удалось определить место команды "${team.name}" (teamId ${team.externalTeamId}) — она не отмечена ни победителем, ни выбывшей в логе.`,
      );
    }
    return {
      externalTeamId: team.externalTeamId,
      name: team.name,
      placement,
      players: [...team.players.values()],
    };
  });

  const players = [...playerStats.values()].map((stats) => ({
    uid: stats.uid,
    playerName: stats.playerName,
    teamExternalId: stats.teamExternalId,
    teamName: stats.teamName,
    damage: Math.round(stats.damage),
    kills: stats.reportedKills ?? stats.eventKills,
    assists: stats.reportedAssists ?? stats.eventAssists,
    knockdowns: stats.reportedKnockdowns ?? stats.eventKnockdowns,
  }));

  return {
    normalizedMatch: {
      sourceMatchId: serverId,
      playedAt: new Date(matchStartTimestamp * 1000),
      teams,
      kills,
      players,
    },
    timeline,
  };
}

export function resolveRing(timeline, timestamp) {
  if (timeline.length === 0) {
    throw new RingResolutionError(
      "Cannot resolve a Ring from an empty match timeline.",
    );
  }
  if (timestamp < timeline[0].startTimestamp) {
    throw new RingResolutionError(
      `Kill timestamp ${timestamp} is before the first recorded Ring window.`,
    );
  }

  const window = timeline.find(
    ({ startTimestamp, endTimestamp }) =>
      timestamp >= startTimestamp &&
      (endTimestamp === null || timestamp < endTimestamp),
  );
  if (!window) {
    throw new RingResolutionError(
      `Kill timestamp ${timestamp} does not fall within any known Ring window.`,
    );
  }
  return window.ring;
}

/** parse → resolve Ring → score, equivalent to the source import service. */
export function scoreTelemetryMatch(raw, rules = SCORING_RULES) {
  const { normalizedMatch, timeline } = parseMatchTelemetry(raw);
  const killsByTeam = new Map();

  for (const kill of normalizedMatch.kills) {
    const ring = resolveRing(timeline, kill.timestamp);
    const teamKills = killsByTeam.get(kill.teamExternalId) ?? [];
    teamKills.push({
      ...kill,
      ring,
      pointsAwarded: pointsForRing(ring, rules),
    });
    killsByTeam.set(kill.teamExternalId, teamKills);
  }

  const teams = normalizedMatch.teams.map((team) => {
    const kills = killsByTeam.get(team.externalTeamId) ?? [];
    return {
      externalTeamId: team.externalTeamId,
      teamName: team.name,
      ...computeTeamScore(
        team.placement,
        kills.map(({ ring }) => ring),
        rules,
      ),
    };
  });

  return {
    sourceMatchId: normalizedMatch.sourceMatchId,
    playedAt: normalizedMatch.playedAt.toISOString(),
    teams,
    playerStats: normalizedMatch.players,
  };
}
