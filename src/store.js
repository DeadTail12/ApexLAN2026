import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { SCORING_RULES, sortScoreRows } from "./scoring.js";
import { scoreTelemetryMatch } from "./telemetry.js";

export class MatchAlreadyImportedError extends Error {
  constructor() {
    super("Матч уже импортирован.");
    this.name = "MatchAlreadyImportedError";
  }
}

function emptyState() {
  return {
    version: 3,
    tournamentName: "APEX LAN 2026",
    scoringRules: defaultScoringRules(),
    updatedAt: new Date().toISOString(),
    matches: [],
  };
}

function defaultScoringRules() {
  return {
    killPoints: SCORING_RULES.killPoints[0].points,
    placement: { ...SCORING_RULES.placement },
  };
}

function scoringValidationError(message) {
  return Object.assign(new Error(message), { status: 400 });
}

function normalizeScoringRules(input, strict = false) {
  const fallback = defaultScoringRules();
  if (strict && input?.killPoints === undefined) {
    throw scoringValidationError("Укажите очки за килл.");
  }
  const killPoints = Number(input?.killPoints ?? fallback.killPoints);
  if (!Number.isInteger(killPoints) || killPoints < 0 || killPoints > 999) {
    if (strict) {
      throw scoringValidationError(
        "Очки за килл должны быть целым числом от 0 до 999.",
      );
    }
    return fallback;
  }

  const placement = {};
  for (let place = 1; place <= 20; place += 1) {
    if (strict && input?.placement?.[place] === undefined) {
      throw scoringValidationError(`Укажите очки за ${place} место.`);
    }
    const points = Number(input?.placement?.[place] ?? fallback.placement[place]);
    if (!Number.isInteger(points) || points < 0 || points > 999) {
      if (strict) {
        throw scoringValidationError(
          `Очки за ${place} место должны быть целым числом от 0 до 999.`,
        );
      }
      return fallback;
    }
    placement[place] = points;
  }

  return { killPoints, placement };
}

function toEngineRules(rules) {
  return {
    placement: rules.placement,
    killPoints: [{ from: 1, to: 999, points: rules.killPoints }],
  };
}

function recalculateMatches(matches, rules) {
  for (const match of matches) {
    for (const team of match.teams) {
      const kills = team.killsRing12 + team.killsRing34 + team.killsRing56;
      team.killPoints = kills * rules.killPoints;
      team.placementPoints = rules.placement[team.placement] ?? 0;
      team.totalPoints = team.killPoints + team.placementPoints;
    }
  }
}

function withComputedFields(row) {
  // Player UIDs are not needed by the scoreboard and must not leak through
  // the public API even when an older stored match still contains them.
  const { players: _players, ...publicRow } = row;
  return {
    ...publicRow,
    kills: row.killsRing12 + row.killsRing34 + row.killsRing56,
  };
}

function rankRows(rows) {
  return sortScoreRows(rows).map((row, index) => ({
    rank: index + 1,
    ...withComputedFields(row),
  }));
}

function buildOverall(matches) {
  const byTeam = new Map();
  const chronological = [...matches].sort(
    (a, b) => new Date(a.playedAt) - new Date(b.playedAt),
  );

  for (const match of chronological) {
    for (const result of match.teams) {
      const current = byTeam.get(result.externalTeamId) ?? {
        externalTeamId: result.externalTeamId,
        teamName: result.teamName,
        matchesPlayed: 0,
        killsRing12: 0,
        killsRing34: 0,
        killsRing56: 0,
        killPoints: 0,
        placementPoints: 0,
        placementSum: 0,
        totalPoints: 0,
      };

      current.teamName = result.teamName;
      current.matchesPlayed += 1;
      current.killsRing12 += result.killsRing12;
      current.killsRing34 += result.killsRing34;
      current.killsRing56 += result.killsRing56;
      current.killPoints += result.killPoints;
      current.placementPoints += result.placementPoints;
      current.placementSum += result.placement;
      current.totalPoints += result.totalPoints;
      byTeam.set(result.externalTeamId, current);
    }
  }

  return rankRows([...byTeam.values()]);
}

function buildOverallPlayerStats(matches) {
  const byPlayer = new Map();
  const chronological = [...matches].sort(
    (a, b) => new Date(a.playedAt) - new Date(b.playedAt),
  );

  for (const match of chronological) {
    if (!Array.isArray(match.playerStats)) continue;
    for (const result of match.playerStats) {
      if (!result || typeof result.uid !== "string") continue;
      const current = byPlayer.get(result.uid) ?? {
        uid: result.uid,
        playerName: result.playerName,
        teamName: result.teamName,
        matchesPlayed: 0,
        damage: 0,
        kills: 0,
        assists: 0,
        knockdowns: 0,
      };

      current.playerName = result.playerName;
      current.teamName = result.teamName;
      current.matchesPlayed += 1;
      current.damage += result.damage;
      current.kills += result.kills;
      current.assists += result.assists;
      current.knockdowns += result.knockdowns;
      byPlayer.set(result.uid, current);
    }
  }

  return [...byPlayer.values()]
    .sort(
      (a, b) =>
        b.damage - a.damage ||
        b.kills - a.kills ||
        a.playerName.localeCompare(b.playerName, "ru"),
    )
    .map(({ uid: _uid, ...publicRow }) => publicRow);
}

function buildMatchPlayerStats(match) {
  if (!Array.isArray(match.playerStats)) return [];
  return [...match.playerStats]
    .filter((row) => row && typeof row.uid === "string")
    .sort(
      (a, b) =>
        b.damage - a.damage ||
        b.kills - a.kills ||
        a.playerName.localeCompare(b.playerName, "ru"),
    )
    .map(({ uid: _uid, teamExternalId: _teamId, ...publicRow }) => publicRow);
}

export class TournamentStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.state = emptyState();
    this.mutationQueue = Promise.resolve();
  }

  async load() {
    await mkdir(path.dirname(this.filePath), { recursive: true });
    try {
      const saved = JSON.parse(await readFile(this.filePath, "utf8"));
      if (!saved || !Array.isArray(saved.matches)) {
        throw new Error("Некорректный формат хранилища.");
      }
      this.state = { ...emptyState(), ...saved };
      this.state.version = 3;
      this.state.scoringRules = normalizeScoringRules(saved.scoringRules);
      for (const match of this.state.matches) {
        if (!Array.isArray(match.playerStats)) match.playerStats = [];
      }
      recalculateMatches(this.state.matches, this.state.scoringRules);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      await this.save();
    }
  }

  async save() {
    const temporaryPath = `${this.filePath}.tmp`;
    await writeFile(temporaryPath, `${JSON.stringify(this.state, null, 2)}\n`);
    await rename(temporaryPath, this.filePath);
  }

  mutate(callback) {
    const mutation = this.mutationQueue.then(async () => {
      const result = await callback();
      this.state.updatedAt = new Date().toISOString();
      await this.save();
      return result;
    });
    this.mutationQueue = mutation.catch(() => undefined);
    return mutation;
  }

  async importMatch(rawTelemetry, sourceFileName = "match.json") {
    return this.mutate(async () => {
      const scored = scoreTelemetryMatch(
        rawTelemetry,
        toEngineRules(this.state.scoringRules),
      );
      if (
        this.state.matches.some(
          ({ sourceMatchId }) => sourceMatchId === scored.sourceMatchId,
        )
      ) {
        throw new MatchAlreadyImportedError();
      }

      const match = {
        id: randomUUID(),
        ...scored,
        sourceFileName,
        importedAt: new Date().toISOString(),
      };
      this.state.matches.push(match);
      return match;
    });
  }

  async deleteMatch(matchId) {
    return this.mutate(async () => {
      const index = this.state.matches.findIndex(({ id }) => id === matchId);
      if (index === -1) return false;
      this.state.matches.splice(index, 1);
      return true;
    });
  }

  async setTournamentName(name) {
    const normalized = name.trim().slice(0, 80);
    if (!normalized) {
      throw Object.assign(new Error("Название турнира не может быть пустым."), {
        status: 400,
      });
    }
    return this.mutate(async () => {
      this.state.tournamentName = normalized;
      return normalized;
    });
  }

  async setScoringRules(input) {
    const rules = normalizeScoringRules(input, true);
    return this.mutate(async () => {
      this.state.scoringRules = rules;
      recalculateMatches(this.state.matches, rules);
      return rules;
    });
  }

  publicState() {
    const matches = [...this.state.matches]
      .sort((a, b) => new Date(a.playedAt) - new Date(b.playedAt))
      .map((match, index) => ({
        id: match.id,
        number: index + 1,
        sourceMatchId: match.sourceMatchId,
        sourceFileName: match.sourceFileName,
        playedAt: match.playedAt,
        importedAt: match.importedAt,
        rows: rankRows(match.teams),
        playerStats: buildMatchPlayerStats(match),
      }));

    return {
      tournamentName: this.state.tournamentName,
      updatedAt: this.state.updatedAt,
      matches,
      overall: buildOverall(this.state.matches),
      playerStats: buildOverallPlayerStats(this.state.matches),
      scoring: {
        killPoints: this.state.scoringRules.killPoints,
        placement: { ...this.state.scoringRules.placement },
      },
    };
  }
}
