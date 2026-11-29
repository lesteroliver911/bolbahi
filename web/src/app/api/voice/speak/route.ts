// Optional. Needs SARVAM_API_KEY; without it the app uses the browser's own voice.
import { key } from "@/lib/env";
export const dynamic = "force-dynamic";

export async function POST() {
  if (!key("SARVAM_API_KEY")) return Response.json({ error: "key not set" }, { status: 503 });
  return Response.json({ error: "not implemented in the prototype" }, { status: 501 });
}
