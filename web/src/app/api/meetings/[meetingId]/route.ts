import { getMeeting } from "@/lib/engine/ledger";
import { fail } from "@/lib/http";
import { withState } from "@/lib/store";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export async function GET(_: Request, { params }: { params: Promise<{ meetingId: string }> }) {
  try {
    const { meetingId } = await params;
    return NextResponse.json(await withState((s) => getMeeting(s, meetingId)));
  } catch (e) { return fail(e); }
}
