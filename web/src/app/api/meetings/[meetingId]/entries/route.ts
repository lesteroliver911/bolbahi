import { addManualEntry } from "@/lib/engine/parse";
import type { EntryType } from "@/lib/engine/types";
import { body, fail } from "@/lib/http";
import { withState } from "@/lib/store";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export async function POST(req: Request, { params }: { params: Promise<{ meetingId: string }> }) {
  try {
    const { meetingId } = await params;
    const b = await body<{ member_id: string; type: EntryType; amount: number; months?: number }>(req);
    return NextResponse.json(await withState((s) => addManualEntry(s, meetingId, b)));
  } catch (e) { return fail(e); }
}
