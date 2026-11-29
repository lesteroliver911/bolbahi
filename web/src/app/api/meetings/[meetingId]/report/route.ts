// Extra read endpoint (not in the original contract): the closing report of a meeting, for the summary screen.
import { buildReport } from "@/lib/engine/exports";
import { fail } from "@/lib/http";
import { withState } from "@/lib/store";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export async function GET(_: Request, { params }: { params: Promise<{ meetingId: string }> }) {
  try {
    const { meetingId } = await params;
    return NextResponse.json(await withState((s) => buildReport(s, meetingId)));
  } catch (e) { return fail(e); }
}
