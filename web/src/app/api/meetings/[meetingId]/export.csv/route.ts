import { meetingCsv } from "@/lib/engine/exports";
import { fail } from "@/lib/http";
import { withState } from "@/lib/store";

export const dynamic = "force-dynamic";
export async function GET(_: Request, { params }: { params: Promise<{ meetingId: string }> }) {
  try {
    const { meetingId } = await params;
    const csv = await withState((s) => meetingCsv(s, meetingId));
    return new Response(csv, {
      headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="bolbahi-${meetingId}.csv"` },
    });
  } catch (e) { return fail(e); }
}
