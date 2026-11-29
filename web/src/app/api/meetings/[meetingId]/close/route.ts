import { closeMeeting } from "@/lib/engine/exports";
import { body, fail } from "@/lib/http";
import { withState } from "@/lib/store";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export async function POST(req: Request, { params }: { params: Promise<{ meetingId: string }> }) {
  try {
    const { meetingId } = await params;
    const b = await body<{ cash_in_box: number }>(req);
    return NextResponse.json(await withState((s) => closeMeeting(s, meetingId, Number(b.cash_in_box))));
  } catch (e) { return fail(e); }
}
