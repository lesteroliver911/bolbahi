// What this meeting has not covered yet. Read only.
import { meetingGaps } from "@/lib/engine/gaps";
import { fail } from "@/lib/http";
import { withState } from "@/lib/store";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export async function GET(_: Request, { params }: { params: Promise<{ meetingId: string }> }) {
  try {
    const { meetingId } = await params;
    return NextResponse.json(await withState((s) => meetingGaps(s, meetingId)));
  } catch (e) { return fail(e); }
}
