# Nomaro

Nomaro is a margin simulator for perpetual positions that runs in your browser. A trader who is thinking about a long of $1,000 with $100 of margin may read a 3 % drop as a small move; on a linear contract it is a $30 loss, 30 % of the margin, before fees and funding. Nomaro shows that second number before the trade: sketch a long or short, drag the price, and read the profit or loss, its share of the margin, what is left and roughly where liquidation sits, without sending the position anywhere.

A private perp simulator in the works. See how price moves affect your margin before you trade.

## Read this before anything else

This repository (https://github.com/nomaro-xyz/nomaro) is the working code behind https://nomaro.xyz (X: https://x.com/nomaroxyz).

- **What runs today.** The simulator at `/cockpit`: side, entry, size, margin, fee per side, funding and a maintenance rate (fees and funding default to 0 and are your own inputs), a price slider, a profit-and-loss curve, a move table, a side-by-side "shrink the position" comparison, saved sketches in local storage, and a log of every request the page makes.
- **What stays private.** All math runs in the page. No route of the site accepts sketch inputs, the sketch never goes into the URL, and the end-to-end test asserts that no request carries the sketch's numbers. The one exception is the optional contract check, which sends the sketch from your browser straight to a public Robinhood Chain RPC when you press it.
- **What reads live data.** Reference prices are Chainlink rounds on Robinhood Chain (ETH / USD and five stock-token feeds) with the round time; an old round is labelled stale and treated as a sample.
- **The contract.** `NomaroSketchSeal` (with the internal library `NomaroMarginMath`) seals a hash of a sketch before a check time and settles a reveal at the first Chainlink round after it. It is deployed on Robinhood Chain at `0xa58b522394acb13796a5f486b6fbd0c95c76d560` (block 127,322,885), and its runtime and creation code match this repository's build byte for byte.
- **What nothing here claims.** There is no perpetual trading (no venue is assumed; real trading is planned, not built). Simulated results are not future results, the liquidation price is an estimate, and nothing here is advice. $NOMARO has no promised value.

## Layout

| Path | What it is |
|---|---|
| `src/app/` | Pages and API routes (Next.js App Router). |
| `src/components/` | Interface: the cockpit, its instruments, seals, the wallet dialog. |
| `src/config/` | `brand.ts` (name, ticker, token address, links), `feeds.ts` (the Chainlink feeds), `contracts.ts` (deployed address). |
| `src/lib/margin/` | The margin math in BigInt, the same integer arithmetic as the Solidity library, and its tests. |
| `src/lib/seal/` | Seal commitments, reason bits, the browser's calls to the contract. |
| `src/lib/` | Relay rules, rate limits, chain reads, the request log. |
| `contracts/` | Solidity sources (`src/`) and Foundry tests (`test/`). |
| `scripts/` | `verify-deployment`, the contract artifact builder and `math-parity.mts`. |
| `public/` | Brand images and wallet logos. |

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

30 Nov 2026 (UTC), Node.js 25, forge 1.5.1: typecheck exit 0; `npm test` 40 pass / 0 fail; build 23 routes; `forge test` 20 unit and fuzz tests (1,024 runs each) and 4 invariants pass; 3 fork tests on Robinhood Chain pass (seal and reveal against real ETH / USD rounds, the 3 % example on a live stock feed, seal gas 156,478); math parity 200 sketches x 9 prices x 11 fields identical, on a local fork and on the live chain. An end-to-end browser test on a local fork of Robinhood Chain (chain id 4663) passed 18 of 18 steps, including the privacy check, wallet connect, seal, reveal and deployment verification. The end-to-end test needs a local anvil and Chrome and is not part of `npm test`.

## Look at the site

```
npm install
npm run build
npm start
```

Open http://localhost:7100. Everything works with no configuration: the simulator, live Chainlink prices through the public RPC, the contract check and the seal dry run. Optional: `ROBINHOOD_RPC_URL` (a private RPC URL for server reads), `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` (32 hex characters; without it WalletConnect shows "not configured").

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

- Chainlink price feeds on Robinhood Chain, read with `latestRoundData()` through the site's relay and cached about 10 seconds. Stock feeds pause outside market hours; a round older than 6 hours (2 hours for ETH / USD) is labelled stale.
- Robinhood Chain RPC (official endpoint, public fallbacks) for blocks, gas and the contract's events. The seals list scans the whole history from the deploy block and reports any unread range.
- When a source does not answer, the price shows "—" or "Sample price" and the simulator keeps working with typed prices.
- The model is a generic linear contract. It does not follow a venue's mark price, fee tiers, funding schedule, partial liquidations or the price path between two points.

## Token

$NOMARO is the community token of Nomaro on Robinhood Chain. Contract address: announced on https://nomaro.xyz at launch. It has no promised value, and the simulator never needs it. Token features are planned ideas, not built.

## Deploy your own

1. Import the repository into a Next.js host (framework preset Next.js, root `./`).
2. Optional environment variables (names and formats only):

| Variable | What it is for | Format |
|---|---|---|
| `ROBINHOOD_RPC_URL` | Server-side reads and the event scan | `https://…` |
| `NEXT_PUBLIC_ROBINHOOD_RPC_URL` | Browser RPC override (it also receives visitors' contract checks) | `https://…` |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | WalletConnect option in the wallet dialog | 32 hex characters |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Shared rate-limit counters across instances | `https://…`, token string |
| `STORE_KEY_PREFIX` | Key prefix in that store | short string, default `nomaro:` |

3. Contract: deploy `NomaroSketchSeal` (no constructor arguments) with `forge create`, put the address, block and transaction into `src/config/contracts.ts`, then run `npm run verify-deployment`.
4. After the deploy: `/` returns 200, `/api/feeds` lists six rounds, `/api/proof` shows chain id 4663.

## Contributing

Fork the repository, branch from `main`, and run `npm run typecheck`, `npm test` and `npm run build`, and `bash setup.sh && forge test` in `contracts/` before opening a pull request. For a bug, open an issue with the expected and actual behavior and minimal steps. Keep private keys, seed phrases and environment values out of issues.

## Security

Please do not open a public issue for a suspected vulnerability. Use GitHub private vulnerability reporting: open the **Security** tab of this repository and choose **Report a vulnerability**. If that option is not available, write to security@nomaro.xyz. The contract, the API routes and transaction building are in scope; wallets, RPC providers, explorers and launchpads are not. There is no bug bounty.

## Notices and license

This project's original code is released under the [MIT License](LICENSE). The Geist and Chivo Mono fonts are self-hosted under the SIL Open Font License (`src/fonts/OFL-*.txt`). Wallet logos in `public/wallets/` belong to their projects and are used only to identify each wallet. The Nomaro name, logo and artwork belong to the project and are not licensed for reuse as a brand.
