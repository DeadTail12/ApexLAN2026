import { readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { scoreTelemetryMatch } from "../src/telemetry.js";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const statePath = path.join(projectRoot, "data", "tournament.json");
const state = JSON.parse(await readFile(statePath, "utf8"));
let updatedMatches = 0;

for (const match of state.matches) {
  if (Array.isArray(match.playerStats) && match.playerStats.length > 0) continue;
  const sourcePath = path.join(
    projectRoot,
    "docs",
    path.basename(match.sourceFileName),
  );

  try {
    const telemetry = JSON.parse(await readFile(sourcePath, "utf8"));
    const scored = scoreTelemetryMatch(telemetry);
    if (scored.sourceMatchId !== match.sourceMatchId) continue;
    match.playerStats = scored.playerStats;
    updatedMatches += 1;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}

state.version = 3;
const temporaryPath = `${statePath}.tmp`;
await writeFile(temporaryPath, `${JSON.stringify(state, null, 2)}\n`);
await rename(temporaryPath, statePath);
console.log(`Статистика добавлена для матчей: ${updatedMatches}`);
