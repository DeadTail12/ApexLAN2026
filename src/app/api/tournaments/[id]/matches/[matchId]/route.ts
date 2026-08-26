import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { toErrorResponse } from "@/lib/api/error-response";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; matchId: string }> },
) {
  try {
    const { id: tournamentId, matchId } = await params;

    const match = await prisma.match.findFirst({
      where: { id: matchId, tournamentId },
      include: {
        results: { include: { team: true }, orderBy: { totalPoints: "desc" } },
        killEvents: { include: { team: true }, orderBy: { timestamp: "asc" } },
      },
    });

    if (!match) {
      return NextResponse.json({ error: "Матч не найден" }, { status: 404 });
    }

    return NextResponse.json(match);
  } catch (error) {
    return toErrorResponse(error);
  }
}
