import { route } from "@/lib/http";
import { withState } from "@/lib/store";

export const dynamic = "force-dynamic";
export const GET = route(() => withState((s) => [s.group]));
