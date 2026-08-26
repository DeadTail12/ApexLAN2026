import type { TournamentStandingRow } from "@/lib/services/tournament-service";

export function StandingsTable({ rows }: { rows: TournamentStandingRow[] }) {
  if (rows.length === 0) {
    return (
      <p className="text-sm text-zinc-500 dark:text-zinc-400">
        Матчи ещё не импортированы — турнирная таблица появится после первого
        импорта.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
      <table className="w-full min-w-[720px] text-left text-sm">
        <thead className="bg-zinc-100 text-xs tracking-wide text-zinc-500 uppercase dark:bg-zinc-900 dark:text-zinc-400">
          <tr>
            <th className="px-4 py-3">#</th>
            <th className="px-4 py-3">Team</th>
            <th className="px-4 py-3 text-right">Kills 1–2</th>
            <th className="px-4 py-3 text-right">Kills 3–4</th>
            <th className="px-4 py-3 text-right">Kills 5–6</th>
            <th className="px-4 py-3 text-right">Kill Points</th>
            <th className="px-4 py-3 text-right">Placement Points</th>
            <th className="px-4 py-3 text-right font-semibold">Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {rows.map((row, index) => (
            <tr
              key={row.teamId}
              className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50"
            >
              <td className="px-4 py-3 text-zinc-500 dark:text-zinc-400">
                {index + 1}
              </td>
              <td className="px-4 py-3 font-medium">{row.teamName}</td>
              <td className="px-4 py-3 text-right">{row.killsRing12}</td>
              <td className="px-4 py-3 text-right">{row.killsRing34}</td>
              <td className="px-4 py-3 text-right">{row.killsRing56}</td>
              <td className="px-4 py-3 text-right">{row.killPoints}</td>
              <td className="px-4 py-3 text-right">{row.placementPoints}</td>
              <td className="px-4 py-3 text-right font-semibold">
                {row.totalPoints}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
