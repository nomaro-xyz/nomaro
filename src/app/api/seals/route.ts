import { allowPublic, tooMany } from "@/lib/guard";
import { getStore } from "@/lib/server/store";
import { sealsView } from "@/lib/server/seals";
import { fail, ok } from "@/lib/server/respond";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/* GET /api/seals — every seal and reveal of NomaroSketchSeal from its events, per-sealer counts and the scanned range. */
export async function GET(request: Request) {
  if (!(await allowPublic(getStore(), request, "seals", 30, 900))) return tooMany();
  try {
    return ok(await sealsView(), 10);
  } catch (e) {
    return fail(e);
  }
}
