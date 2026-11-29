import { route } from "@/lib/http";
import type { Status } from "@/lib/engine/types";
import { key } from "@/lib/env";

export const dynamic = "force-dynamic";

export const GET = route<Status>(() => ({
  voice_engine: key("SARVAM_API_KEY") ? "sarvam" : "browser",
  sarvam_configured: !!key("SARVAM_API_KEY"),
  llm_configured: !!key("OPENROUTER_API_KEY"),
}));
