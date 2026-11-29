import { openMeeting } from "@/lib/engine/ledger";
import { route } from "@/lib/http";
import { withState } from "@/lib/store";

export const dynamic = "force-dynamic";
export const POST = route(() => withState((s) => openMeeting(s)));
