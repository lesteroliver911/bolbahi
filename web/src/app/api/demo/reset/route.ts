import { route } from "@/lib/http";
import { resetState } from "@/lib/store";

export const dynamic = "force-dynamic";
export const POST = route(async () => (await resetState()).group);
