import { deleteEntry, findEntry, updateEntry } from "@/lib/engine/ledger";
import type { EntryType } from "@/lib/engine/types";
import { body, fail } from "@/lib/http";
import { withState } from "@/lib/store";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ entryId: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  try {
    const { entryId } = await params;
    const b = await body<{ amount?: number; type?: EntryType; member_id?: string }>(req);
    return NextResponse.json(await withState((s) => updateEntry(s, findEntry(s, entryId).entry, b)));
  } catch (e) { return fail(e); }
}

export async function DELETE(_: Request, { params }: Ctx) {
  try {
    const { entryId } = await params;
    await withState((s) => deleteEntry(s, entryId));
    return NextResponse.json({ ok: true });
  } catch (e) { return fail(e); }
}
