// Block view for officers and banks: the live group and sample groups, graded by the same sheet.
import { computePortfolio } from "@/lib/engine/health";
import { route } from "@/lib/http";
import { withState } from "@/lib/store";

export const dynamic = "force-dynamic";
export const GET = route(() => withState((s) => computePortfolio(s)));
