# Nomaro

Nomaro is a trading interface for perpetual futures on Lighter, the perp venue live on Robinhood Chain, with a margin preview in front of every order. A trader who is thinking about a long of $1,000 with $100 of margin may read a 3 % drop as a small move; on a linear contract it is a $30 loss, 30 % of the margin. Nomaro shows that number before the order is sent: pick a market, drag the price, read the profit or loss, its share of the margin, what is left and where the venue's rule puts liquidation, then place the order with your own keys.

A perp trading cockpit on Robinhood Chain. See how price moves affect your margin, then trade with your own keys.

## Read this before anything else

This repository (https://github.com/nomaro-xyz/nomaro) is the working code behind https://nomaro.xyz (X: https://x.com/nomaroxyz).

- **What runs today.** `/cockpit` reads the venue's perp markets, mark and index prices and funding from `https://api.rh.lighter.xyz`. With a connected wallet it finds your venue account, and after **Enable trading** it places market and limit orders (long or short, size, leverage up to each market's maximum, reduce-only, post-only), cancels orders and closes positions. Positions, entry, unrealized PnL, the venue's liquidation price, collateral and open orders are read back from the venue.
- **Where execution and funds are.** On the venue. Nomaro is an interface: it deploys no perp contract, has no deposit contract and never holds funds. Deposits and withdrawals happen on the venue's own app (https://robinhoodchain.lighter.xyz). Matching, fills, fees, funding, margin, liquidation and region rules are the venue's.
- **Keys.** Enable trading creates a venue API key in your browser; your wallet signs the venue's own registration text ("Register Lighter Account …"). The key is stored only in the browser's IndexedDB (database `nomaro-venue`) and can be removed with **Forget key**; it stays registered on the venue until replaced there. Orders are signed in the page by the venue's official signer (lighter-go v1.0.13 WebAssembly, Apache-2.0, hash-pinned in `public/signer/`) and posted straight from the browser to the venue. Nomaro's server never receives a key, a signature or an order.
- **The preview.** The margin math (`src/lib/margin/`) is the pre-trade preview: PnL, share of margin and margin left at a what-if price, with the venue's maintenance fraction and taker fee. The liquidation readout applies the venue's published rule to your real account; on 1 Dec 2026 it matched the venue's own `liquidation_price` within 1 % on live multi-position accounts (unit test with that snapshot). Once a position is open the venue's figure is shown and is the one that counts.
- **The contract.** `NomaroSketchSeal` (with the internal library `NomaroMarginMath`) is optional and separate from trading: it seals a hash of a trade plan before a check time and settles a reveal at the first Chainlink round after it. Deployed on Robinhood Chain at `0xa58b522394acb13796a5f486b6fbd0c95c76d560` (block 127,322,885); runtime and creation code match this repository's build byte for byte.
- **What nothing here claims.** No promise about prices, fills or results. Perpetual futures are leveraged and can lose the whole margin. The venue can reject, delay or change things; Nomaro depends on its API being up. Anyone with access to your browser profile could trade with the stored key until you forget it and replace it on the venue. Nothing here is advice, and $NOMARO has no promised value.

## Layout

| Path | What it is |
|---|---|
| `src/app/` | Pages and API routes (Next.js App Router). |
| `src/components/` | Interface: the cockpit, the order ticket and account panels (`trade/`), instruments, seals, the wallet dialog. |
| `src/config/` | `brand.ts` (name, ticker, token address, links), `venue.ts` (venue endpoints, signing chain id 466324, signer hashes), `feeds.ts` (the Chainlink feeds), `contracts.ts` (deployed address). |
| `src/lib/venue/` | Venue API builders and parsers, order scaling and rounding, liquidation by the venue's rule, the signer loader, the IndexedDB key store, and their tests. |
| `src/lib/margin/` | The margin math in BigInt, the same integer arithmetic as the Solidity library, and its tests. |
| `src/lib/seal/` | Seal commitments, reason bits, the browser's calls to the contract. |
| `src/lib/` | Relay rules, rate limits, chain reads, the request log. |
| `contracts/` | Solidity sources (`src/`) and Foundry tests (`test/`). |
| `scripts/` | `verify-deployment`, the contract artifact builder and `math-parity.mts`. |
| `public/` | Brand images, wallet logos, and `signer/` (the venue's official signer wasm + Go's `wasm_exec.js`, unchanged, with licenses and NOTICE). |

## Run the tests

Node.js 20 or newer.

```
npm install
npm run typecheck
npm test
```

Contracts use [Foundry](https://book.getfoundry.sh/):

```
cd contracts
bash setup.sh
forge test
forge test --match-contract Fork --fork-url https://rpc.mainnet.chain.robinhood.com --evm-version cancun
```

Browser math against the contract, field by field (uses a state override, so no deployment is needed):

```
PARITY_RPC=https://rpc.mainnet.chain.robinhood.com npx tsx scripts/math-parity.mts 200
```

### What was checked for this snapshot

1 Dec 2026 (UTC), Node.js 25: typecheck exit 0; `npm test` 59 pass / 0 fail (including order scaling and rounding, liquidation parity against a live snapshot of the venue, request builders, and the signer test: pinned hashes, a signed order carries exactly the scaled integers); production build exit 0. Contracts (30 Nov, forge 1.5.1): 20 unit and fuzz tests, 4 invariants and 3 fork tests pass; math parity 200 sketches x 9 prices x 11 fields identical. Browser tests on a local fork of Robinhood Chain (chain id 4663): the site suite passed 18 of 18 steps on the second run (the first run lost three reveal steps to a fork RPC call that did not answer) and the trading suite 17 of 17 against a mocked venue: enable trading, limit order with exact integers and leverage, cancel, market order, position read back, close (reduce-only), a venue rejection shown verbatim, no request to this site carrying a key or a signed transaction, forget key, venue unreachable, no horizontal overflow at 360 to 1440 px. No real order was sent to the venue for this snapshot. Browser tests need a local anvil and Chrome and are not part of `npm test`.

## Look at the site

```
npm install
npm run build
npm start
```

Open http://localhost:7100. Nothing needs configuring: venue data comes from the venue's public API in the browser, trading needs only your wallet and a funded venue account, and the seal dry run uses the public Robinhood Chain RPC. Optional: `ROBINHOOD_RPC_URL` (a private RPC URL for server reads), `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` (32 hex characters; without it WalletConnect shows "not configured").

## Contracts

| Contract | Address | Explorer |
|---|---|---|
| NomaroSketchSeal | `0xa58b522394acb13796a5f486b6fbd0c95c76d560` | https://robinhoodchain.blockscout.com/address/0xa58b522394acb13796a5f486b6fbd0c95c76d560 |

`NomaroSketchSeal` records seals (sealer, Chainlink feed, check time, commitment) and reveals (the sketch and the settlement the contract computed at the first round of that feed updated at or after the check time). A seal can be revealed from the check time until 30 days after it; an unrevealed seal past that window is shown as lapsed next to its sealer. `previewAt` and `previewMany` expose the margin math as pure views. It has no owner, no admin, no fee, no upgrade path, no constructor arguments, and it holds no funds.

## Verify a deployment

```
npm run verify-deployment -- --seal 0xa58b522394acb13796a5f486b6fbd0c95c76d560 --seal-tx 0xfa2f423d82c9805c5f6e097f112231a598cda45afeb230cf66de97a957dfbba2
```

Creation transaction `0xfa2f423d82c9805c5f6e097f112231a598cda45afeb230cf66de97a957dfbba2` in block 127,322,885. Last run 1 Dec 2026 against the official RPC: chain id 4663, runtime byte for byte, `sealCount() = 0`, `previewAt` example = -$30, creation input exactly this build, MATCH.

The script compares the bytecode on Robinhood Chain and the creation input with the build in this repository, calls `sealCount()` and the 3 % example through `previewAt()`, and prints MATCH or the first difference.

## Add the network to your wallet

| Field | Value |
|---|---|
| Network | Robinhood Chain |
| Chain ID | 4663 |
| Currency | ETH |
| RPC | https://rpc.mainnet.chain.robinhood.com |
| Explorer | https://robinhoodchain.blockscout.com |

The site offers to add it when you connect.

## Data sources and limits

- The venue, Lighter on Robinhood Chain (`https://api.rh.lighter.xyz`, signing chain id 466324), called from the browser: `orderBookDetails` (markets, decimals, minimums, margin fractions, mark and index prices), `funding-rates`, `accountsByL1Address`, `account`, `apikeys`, `nextNonce`, `accountActiveOrders` (with an auth token signed by your key) and `sendTx`. Standard venue accounts are limited to about 60 requests a minute, which is why the browser calls the venue directly instead of through a shared server.
- If the venue is unreachable, the cockpit says so and places nothing. Venue errors are shown with the venue's own message and code.
- Chainlink price feeds on Robinhood Chain (for seals only), read with `latestRoundData()` through the site's relay. A round older than 6 hours (2 hours for ETH / USD) is labelled stale.
- Robinhood Chain RPC (official endpoint, public fallbacks) for blocks, gas and the seal contract's events.
- Market logos are committed files (`public/markets/`, listed in `src/config/market-logos.json`) checked when they were collected: coins by matching the venue's mark price, listed shares and funds by their exchange quote. Nothing is fetched from a logo service at runtime, and a market the venue adds later shows a neutral glyph until its logo is added.
- The preview leaves out funding accrual, the price path between two points, fills against the book and pending orders.

## Token

$NOMARO is the community token of Nomaro on Robinhood Chain. Contract address: announced on https://nomaro.xyz at launch. It has no promised value, and trading never needs it. Token features are ideas, not built.

## Deploy your own

1. Import the repository into a Next.js host (framework preset Next.js, root `./`).
2. Optional environment variables (names and formats only):

| Variable | What it is for | Format |
|---|---|---|
| `ROBINHOOD_RPC_URL` | Server-side reads and the event scan | `https://…` |
| `NEXT_PUBLIC_ROBINHOOD_RPC_URL` | Browser RPC override (it also receives visitors' contract checks) | `https://…` |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | WalletConnect option in the wallet dialog | 32 hex characters |

No variable is required, and none holds a venue key: keys live only in each visitor's browser.
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Shared rate-limit counters across instances | `https://…`, token string |
| `STORE_KEY_PREFIX` | Key prefix in that store | short string, default `nomaro:` |

3. Contract: deploy `NomaroSketchSeal` (no constructor arguments) with `forge create`, put the address, block and transaction into `src/config/contracts.ts`, then run `npm run verify-deployment`.
4. After the deploy: `/` returns 200, `/cockpit` lists the venue's markets, `/api/proof` shows chain id 4663.

## Contributing

Fork the repository, branch from `main`, and run `npm run typecheck`, `npm test` and `npm run build`, and `bash setup.sh && forge test` in `contracts/` before opening a pull request. For a bug, open an issue with the expected and actual behavior and minimal steps. Keep private keys, seed phrases and environment values out of issues.

## Security

Please do not open a public issue for a suspected vulnerability. Use GitHub private vulnerability reporting: open the **Security** tab of this repository and choose **Report a vulnerability**. If that option is not available, write to security@nomaro.xyz. The contract, the API routes, order building and signing, and key storage are in scope; the venue itself, wallets, RPC providers, explorers and launchpads are not. There is no bug bounty.

## Notices and license

This project's original code is released under the [MIT License](LICENSE). The Geist and Chivo Mono fonts are self-hosted under the SIL Open Font License (`src/fonts/OFL-*.txt`). Wallet logos in `public/wallets/` belong to their projects and are used only to identify each wallet. Market logos in `public/markets/` (coins, companies, funds and issuers) are trademarks of their owners, shown only to identify each market; the gold, silver, crude oil and natural gas marks were drawn for this project. `public/signer/lighter-signer-v1.0.13.wasm` is the venue's official signer from github.com/elliottech/lighter-go (Apache License 2.0, `public/signer/LICENSE-lighter-go.txt`), shipped unchanged; `public/signer/wasm_exec-go1.26.js` is Go's WebAssembly glue (BSD-3-Clause, `public/signer/LICENSE-go.txt`). Lighter is named only to say where orders execute; Nomaro is not affiliated with it. The Nomaro name, logo and artwork belong to the project and are not licensed for reuse as a brand.
