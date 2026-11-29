import { memberSummary } from "@/lib/engine/exports";
import { fail } from "@/lib/http";
import { withState } from "@/lib/store";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export async function GET(_: Request, { params }: { params: Promise<{ meetingId: string; memberId: string }> }) {
  try {
    const { meetingId, memberId } = await params;
    return NextResponse.json(await withState((s) => memberSummary(s, meetingId, memberId)));
  } catch (e) { return fail(e); }
}
