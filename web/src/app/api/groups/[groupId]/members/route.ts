import { addMember } from "@/lib/engine/ledger";
import { body, fail } from "@/lib/http";
import { withState } from "@/lib/store";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  try {
    const b = await body<{ name_hi: string; name_en?: string }>(req);
    return NextResponse.json(await withState((s) => addMember(s, b.name_hi || "", b.name_en)), { status: 201 });
  } catch (e) { return fail(e); }
}
