import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getTournamentStandings } from "@/lib/services/tournament-service";
import { toErrorResponse } from "@/lib/api/error-response";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;

    const tournament = await prisma.tournament.findUnique({
      where: { id },
      include: { matches: { orderBy: { playedAt: "desc" } } },
    });

    if (!tournament) {
      return NextResponse.json({ error: "Турнир не найден" }, { status: 404 });
    }

    const standings = await getTournamentStandings(id);

    return NextResponse.json({
      id: tournament.id,
      name: tournament.name,
      createdAt: tournament.createdAt,
      matches: tournament.matches.map((m) => ({
        id: m.id,
        overstatMatchId: m.overstatMatchId,
        playedAt: m.playedAt,
      })),
      standings,
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
