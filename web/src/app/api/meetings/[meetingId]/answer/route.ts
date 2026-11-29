import { answerPending } from "@/lib/engine/parse";
import { body, fail } from "@/lib/http";
import { withState } from "@/lib/store";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export async function POST(req: Request, { params }: { params: Promise<{ meetingId: string }> }) {
  try {
    const { meetingId } = await params;
    const b = await body<{ member_id: string }>(req);
    return NextResponse.json(await withState((s) => answerPending(s, meetingId, String(b.member_id || ""))));
  } catch (e) { return fail(e); }
}
