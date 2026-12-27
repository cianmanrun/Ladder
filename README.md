# BurnOne · The $1 Experiment

Two curves. One experiment. Can buybacks and burns bring them together at one dollar?

[Open the experiment](https://cianmanrun.github.io/Ladder/) · [Rules](https://cianmanrun.github.io/Ladder/rules/) · [Check a burn](https://cianmanrun.github.io/Ladder/proof/)

The official ticker is $BURNONE. Until an official mint is configured, Buy $BURNONE links to the pump.fun homepage and CA TBA is disabled. No sample token or archived market is used before the mint goes live. USD candles come from Jupiter with GeckoTerminal pool history as a fallback. The two capitalization curves use identical supply samples and a shared axis. Log shows all decades on a continuous USD axis. Linear starts at zero. The coverage label reports the elapsed span of the matched observations. Gaps longer than 30 minutes or one candle interval, whichever is greater, are left unconnected. The percentage is the literal USD price divided by one dollar. The supply calculator under Rules uses one billion tokens and a hypothetical fixed valuation. A market can reprice at any time. The intersection is arithmetic, not a forecast or a guarantee of liquidity.

## Publish an address without rebuilding

Use Python 3.11+, curl, and an authenticated GitHub CLI with write access to cianmanrun/Ladder and workflow dispatch. From this repository run `python tools/publish_ca.py ADDRESS --check` to validate the initialized mint on Solana. Confirm the supplied address belongs to the project before publishing. Run `python tools/publish_ca.py ADDRESS` to update every page, or `python tools/publish_ca.py TBA` to restore prelaunch mode. No wallet or transaction signing is involved.

The publisher updates token.json on the token-config branch by blob SHA, increments the revision, checks the remote result and schedules the observation collector. A public ntfy.sh event contains only a refresh hint. It can never set the address. Browsers receive updates via EventSource, check GitHub on entry, reconnect and foreground, and poll every 150 seconds as a fallback. GitHub API limits, caches, network issues and external price indexing can delay updates. The page rejects invalid or older revisions. The raw GitHub mirror is a last resort and can lag. The site stores no API credentials. Readers connect directly to GitHub and ntfy.sh.

Set MARKET_TEST_MINT to an active Solana trading pair’s token mint in the test process. Run `python tools/hot.test.py` with Chrome and Playwright to test switching without publishing anything. This isolates the notification and configuration in a browser, uses real market reads and checks reset, invalid and out-of-order data, reconnect, clipboard and both charts. To measure delivery while still at TBA, use `python tools/publish_ca.py TBA --republish` only after confirming the current value is null. No Pages build is needed.

## What runs here

- Rules calculates remaining supply, implied price and the gap to a dollar. A second calculator models fee allocation using integer lamports for a proposed creator fee split and four successive buy budgets.
- Coins reads Solana mint data and DEX Screener prices on demand. Valuation uses total outstanding supply, which can differ from circulating market cap. A saved watchlist is local to the browser. Public wallet lookups label any fallback limited to a single associated account.
- Proof checks finalized Solana transactions for successful SPL Token and Token-2022 burn instructions, including inner instructions. A burn alone cannot prove who funded the purchase.
- tools/asset.json holds the protocol reserve. tools/tracking.json lists additional public wallets only for reporting. They cannot receive protocol fees or operate the primary wallet through this configuration. Both feeds start at prelaunch slot 486182878. New finalized signatures are fetched once, checked against all tracked signers and the configured mint, and attributed to the wallet that paid for a Pump purchase or burned its own tokens. The scanner includes supported inner Pump instructions such as GMGN routes. Standalone router fees and tips are excluded. The totals are partial during catch-up. No mint means no activity scan.
- Launch builds a Pump mainnet transaction in the browser. See [launch and operator notes](OPERATOR.md) before signing. The wallet approves the public actions. GitHub Pages holds no project keys and runs no trading process.

Live requests go directly from the browser to public data services. Network errors and limits can make individual readings unavailable. Reading data never requires a wallet. Never paste a secret into the site.

## Chart data

On each refresh, the browser reads the finalized mint amount, gets the block time, and finds the latest preceding one-second Jupiter candle (maximum age 180 seconds). For thin markets, the quote fallback records when the DEX Screener response was received, within 90 seconds of the block. A quote is never shown as a swap. Historical pool trades are labelled gecko. The black series is price times total supply and the orange series is total supply times one USD. Direct samples link to their finalized slots. Historical candle closes link to their supply evidence.


The scheduled observations workflow writes an eight-day rolling series to the market-data branch. The target interval is ten minutes, subject to GitHub scheduling and data availability. Each row contains block time, slot, base units, decimals, quote time and USD price, optionally followed by dex for quotes or gecko for pool trades. The checked-in snapshot allows initial rendering. If changing mints, reset the burns array, then run python tools/sample.py site/observations.json before rebuilding. The client ignores snapshots for any other mint.

GeckoTerminal supplies the selected pool trades. Dots are placed on candle closes. Size, side and chart spacing determine which swaps are shown. Saved public trades cover temporary API outages. These do not count as protocol activity. Short bars use verified reserve burns when the official mint is active.  The reference levels are calculated from the visible price range and do not place orders.

## Launch directory

The public list reads finalized transactions referencing the protocol reserve and checks the Pump creation, sharing configuration, shareholder allocations and funding. No token is added by saving a draft.

## Run and verify

Use Python 3.11+ and Node 20+. The generated site is checked in and has no runtime package installation.

```sh
python -m http.server 8080 --bind 127.0.0.1 --directory site
```

Open http://127.0.0.1:8080/. Edit the page templates in tools/build.py and the JavaScript, styles and assets in site/. The homepage chart layout is in tools/market.html. The only source of the official mint is the token-config branch.

```sh
python tools/build.py
python tools/verify.py
node tools/model.test.mjs
```

Browser tests require Google Chrome and Python Playwright. The full interaction test also requires access to the public Solana and DEX Screener endpoints.

```sh
python -m pip install playwright
python tools/responsive.py
python tools/test.py
python tools/test.py https://cianmanrun.github.io/Ladder/
```

## Publication

GitHub Pages serves only the contents of site/ from the root of gh-pages. Publish that tree as a new commit on top of the current gh-pages tip. Do not publish the repository root.

## Buyback analytics

Open `/analytics/` for the 1% intervals and `/analytics/#replay` for event playback.
Both views share the Activity receipt stream. Filters on the ledger below the
analysis only affect that list. These reports never request wallet signatures.

Each 10,000,000-token interval uses the original 1,000,000,000 supply and six
decimals. A purchase spanning boundaries is split by units, rounding the
cumulative allocated lamports at each boundary and assigning the final remainder
to the last slice. The CSV repeats full swap amounts for reference. Sum only
the allocated columns. The time span includes idle time from the previous
boundary to the final included purchase. The initial clock starts on the first buy.

Playback orders finalized receipts by slot, then signature, with buys before
burns on a shared signature. It shows the reference valuation at one dollar
after burns by the configured wallets only. The homepage uses current mint
supply, which also reflects burns made by other holders.

Rebuild with `python tools/build.py`. Run `npm test`, `python tools/verify.py`
and `python tools/analytics_browser.py` (Playwright and Chrome). The browser
check uses the live public mint feed and tests export, receipts, playback,
keyboard controls and responsive layouts.

### Wallet reconciliation

Open `/analytics/#trail` or use **Trace** on any activity row. The receipt
URL contains a signature, action and wallet, so a single transaction with
multiple actions can be shared unambiguously. The interval comparison accepts
only complete 10M blocks.

The FIFO view uses the same ordering as replay. A wallet's oldest eligible
lots are consumed first. Unmatched burns never match later purchases. This
is accounting attribution, not proof of provenance. The median uses the
first elapsed time at which at least half the matched, timestamped units
are covered. CSV rows are either a match or an unmatched part with one
empty signature. Amounts are in millionths of a token.

Once both receipt streams catch up, the browser derives both Token-2022 ATAs
and reads them together with the mint at finalized commitment. A missing ATA
is distinct from an open account with zero balance. Supply reduction outside
the tracked total stays unattributed. The independent RPC read can be newer
than the latest indexed receipt. Refresh is read-only and needs no wallet.

Run `python tools/trail_browser.py` with Playwright, Chrome and network access.
