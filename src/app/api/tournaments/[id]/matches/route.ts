import { NextRequest, NextResponse } from "next/server";
import { importMatch } from "@/lib/services/match-import-service";
import { importMatchSchema } from "@/lib/validation/tournament";
import { toErrorResponse } from "@/lib/api/error-response";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id: tournamentId } = await params;
    const body = importMatchSchema.parse(await request.json());

    const match = await importMatch(tournamentId, body.matchId);
    return NextResponse.json(match, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
