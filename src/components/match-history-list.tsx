import Link from "next/link";

interface MatchSummary {
  id: string;
  overstatMatchId: string;
  playedAt: Date;
}

export function MatchHistoryList({
  tournamentId,
  matches,
}: {
  tournamentId: string;
  matches: MatchSummary[];
}) {
  if (matches.length === 0) {
    return (
      <p className="text-sm text-zinc-500 dark:text-zinc-400">
        Матчи ещё не импортированы.
      </p>
    );
  }

  return (
    <ul className="flex flex-col divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
      {matches.map((match, index) => (
        <li key={match.id}>
          <Link
            href={`/tournaments/${tournamentId}/matches/${match.id}`}
            className="flex items-center justify-between px-4 py-3 text-sm hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
          >
            <span className="font-medium">Match {matches.length - index}</span>
            <span className="text-zinc-500 dark:text-zinc-400">
              {match.overstatMatchId} ·{" "}
              {new Date(match.playedAt).toLocaleString("ru-RU")}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
