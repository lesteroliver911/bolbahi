import { processUtterance } from "@/lib/engine/parse";
import { body, fail } from "@/lib/http";
import { withState } from "@/lib/store";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export async function POST(req: Request, { params }: { params: Promise<{ meetingId: string }> }) {
  try {
    const { meetingId } = await params;
    const b = await body<{ text: string; lang?: string; context?: string; assistant?: boolean }>(req);
    const r = await withState((s) => processUtterance(s, meetingId, String(b.text || ""), b.context, b.assistant === true));
    console.log(`[bolbahi] ${b.assistant ? "assistant " : ""}heard ${JSON.stringify(b.text)} -> ${r.kind}`);
    return NextResponse.json(r);
  } catch (e) { return fail(e); }
}
