import { allowPublic, tooMany } from "@/lib/guard";
import { getStore } from "@/lib/server/store";
import { readFeeds, type FeedsSnapshot } from "@/lib/server/feeds";
import { fail, ok } from "@/lib/server/respond";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

/*
 * GET /api/feeds — latest Chainlink rounds of the reference feeds on Robinhood Chain (price, round id, updatedAt, age, stale).
 * Takes no parameters: nothing about a visitor's position is ever sent here. Cached 10 s, one refresh at a time.
 */
let cache: { at: number; value: FeedsSnapshot } | null = null;
let inflight: Promise<FeedsSnapshot> | null = null;

export async function GET(request: Request) {
  if (!(await allowPublic(getStore(), request, "feeds", 60, 1500))) return tooMany();
  try {
    if (!cache || Date.now() - cache.at > 10_000) {
      inflight ??= readFeeds().finally(() => {
        inflight = null;
      });
      const v = await inflight;
      // a fully failed read never replaces a good snapshot
      if (v.feeds.some((f) => f.answer !== null) || !cache) cache = { at: Date.now(), value: v };
    }
    return ok(cache.value, 10);
  } catch (e) {
    return fail(e);
  }
}
