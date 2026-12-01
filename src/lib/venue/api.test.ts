import { test } from "node:test";
import assert from "node:assert/strict";
import { parseAccount, parseMarkets, pickKeyIndex, readVenue, sendTxBody, url, venue, VenueError } from "./api";
import { RESERVED_KEY_INDEXES } from "../../config/venue";

const res = (status: number, body: unknown) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status });

test("request builders hit the venue's documented endpoints", () => {
  assert.equal(url.accountsByL1("0xAbC"), "https://api.rh.lighter.xyz/api/v1/accountsByL1Address?l1_address=0xAbC");
  assert.equal(url.apiKeys(7), "https://api.rh.lighter.xyz/api/v1/apikeys?account_index=7&api_key_index=255");
  assert.equal(url.nextNonce(7, 64), "https://api.rh.lighter.xyz/api/v1/nextNonce?account_index=7&api_key_index=64");
  assert.equal(url.activeOrders(7, 0, "1:7:64:ab+c"), "https://api.rh.lighter.xyz/api/v1/accountActiveOrders?account_index=7&market_id=0&auth=1%3A7%3A64%3Aab%2Bc");
  const b = sendTxBody(14, '{"A":1}');
  assert.equal(b.toString(), "tx_type=14&tx_info=%7B%22A%22%3A1%7D&price_protection=true");
});

test("venue errors keep the venue's message and code", async () => {
  await assert.rejects(readVenue(res(400, { code: 21100, message: "account not found" })), (e: VenueError) => e.code === 21100 && e.message === "Venue: account not found (code 21100)");
  await assert.rejects(readVenue(res(200, { code: 21733, message: "order price too far" })), /order price too far/);
  await assert.rejects(readVenue(res(403, "<html>")), /HTTP 403/);
  assert.deepEqual(await readVenue(res(200, { code: 200, nonce: 5 })), { code: 200, nonce: 5 });
});

test("account lookup: unknown wallet -> null, known -> main account index", async () => {
  const none = (async () => res(400, { code: 21100, message: "account not found" })) as unknown as typeof fetch;
  assert.equal(await venue.accountIndexFor("0x1", none), null);
  const some = (async () => res(200, { code: 200, sub_accounts: [{ index: 99, account_type: 1 }, { index: 44454, account_type: 0 }] })) as unknown as typeof fetch;
  assert.equal(await venue.accountIndexFor("0x1", some), 44454);
  const down = (async () => {
    throw new TypeError("fetch failed");
  }) as unknown as typeof fetch;
  await assert.rejects(venue.accountIndexFor("0x1", down), /could not be reached/);
});

test("sendTx posts the form body and returns the venue's hash", async () => {
  let seen: { u: string; init?: RequestInit } | null = null;
  const f = (async (u: string, init?: RequestInit) => {
    seen = { u, init };
    return res(200, { code: 200, tx_hash: "abc" });
  }) as unknown as typeof fetch;
  assert.deepEqual(await venue.sendTx(14, "{}", f), { txHash: "abc" });
  assert.equal(seen!.u, "https://api.rh.lighter.xyz/api/v1/sendTx");
  assert.equal(seen!.init!.method, "POST");
  assert.equal(String(seen!.init!.body), "tx_type=14&tx_info=%7B%7D&price_protection=true");
});

test("markets: perps only, active, not hidden, sorted by volume", () => {
  const base = { market_type: "perp", status: "active", size_decimals: 4, price_decimals: 2, min_base_amount: "0.01", min_quote_amount: "10", min_initial_margin_fraction: 500, maintenance_margin_fraction: 300, closeout_margin_fraction: 200, taker_fee: "0", maker_fee: "0" };
  const m = parseMarkets({
    order_book_details: [
      { ...base, market_id: 1, symbol: "A", daily_quote_token_volume: 5 },
      { ...base, market_id: 2, symbol: "B", daily_quote_token_volume: 50 },
      { ...base, market_id: 3, symbol: "S", market_type: "spot" },
      { ...base, market_id: 4, symbol: "H", market_config: { hidden: true } },
      { ...base, market_id: 5, symbol: "X", status: "inactive" },
    ],
  });
  assert.deepEqual(m.map((x) => x.symbol), ["B", "A"]);
});

test("account parsing keeps open positions and positions with orders", () => {
  const a = parseAccount({
    accounts: [{ index: 5, l1_address: "0x1", collateral: "100", available_balance: "90", total_asset_value: "101", cross_initial_margin_requirement: "10", cross_maintenance_margin_requirement: "6", positions: [
      { market_id: 0, symbol: "ETH", sign: 1, position: "0.1", avg_entry_price: "1700", position_value: "171", unrealized_pnl: "1", realized_pnl: "0", liquidation_price: "0", initial_margin_fraction: "10.00", margin_mode: 0, allocated_margin: "0", open_order_count: 0 },
      { market_id: 1, symbol: "BTC", sign: 0, position: "0", avg_entry_price: "0", position_value: "0", unrealized_pnl: "0", realized_pnl: "0", liquidation_price: "0", initial_margin_fraction: "2.00", margin_mode: 0, allocated_margin: "0", open_order_count: 0 },
      { market_id: 2, symbol: "SOL", sign: 0, position: "0", avg_entry_price: "0", position_value: "0", unrealized_pnl: "0", realized_pnl: "0", liquidation_price: "0", initial_margin_fraction: "5.00", margin_mode: 0, allocated_margin: "0", open_order_count: 2 },
    ] }],
  })!;
  assert.equal(a.index, 5);
  assert.deepEqual(a.positions.map((p) => p.symbol), ["ETH", "SOL"]);
  assert.equal(parseAccount({ accounts: [] }), null);
});

test("key index: preferred if free, else first free, never reserved", () => {
  assert.equal(pickKeyIndex([0, 1, 2, 3], 64, RESERVED_KEY_INDEXES), 64);
  assert.equal(pickKeyIndex([0, 64], 64, RESERVED_KEY_INDEXES), 4);
  assert.equal(pickKeyIndex([], 157, RESERVED_KEY_INDEXES), 4);
  const all = Array.from({ length: 255 }, (_, i) => i);
  assert.equal(pickKeyIndex(all, 64, RESERVED_KEY_INDEXES), null);
});
