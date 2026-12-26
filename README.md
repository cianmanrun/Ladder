# BurnOne · The $1 Experiment

Two curves. One experiment. Can buybacks and burns bring them together at one dollar?

[Open the experiment](https://cianmanrun.github.io/Ladder/) · [Rules](https://cianmanrun.github.io/Ladder/rules/) · [Check a burn](https://cianmanrun.github.io/Ladder/proof/)

The official ticker is $BURNONE. Until an official mint is configured, Buy $BURNONE links to the pump.fun homepage and CA TBA is disabled. The separate test mint in tools/asset.json is used only until the official address is published. USD candles come from Jupiter with GeckoTerminal pool history as a fallback. The two capitalization curves use identical supply samples and a shared axis. Log shows all decades on a continuous USD axis. Linear starts at zero. The coverage label reports the elapsed span of the matched observations. Gaps longer than 30 minutes or one candle interval, whichever is greater, are left unconnected. The percentage is the literal USD price divided by one dollar. The supply calculator under Rules uses one billion tokens and a hypothetical fixed valuation. A market can reprice at any time. The intersection is arithmetic, not a forecast or a guarantee of liquidity.

## Publish an address without rebuilding

Use Python 3.11+, curl, and an authenticated GitHub CLI with write access to cianmanrun/Ladder and workflow dispatch. From this repository run `python tools/publish_ca.py ADDRESS --check` to validate the initialized mint on Solana. Confirm the supplied address belongs to the project before publishing. Run `python tools/publish_ca.py ADDRESS` to update every page, or `python tools/publish_ca.py TBA` to restore prelaunch mode. No wallet or transaction signing is involved.

The publisher updates token.json on the token-config branch by blob SHA, increments the revision, checks the remote result and schedules the observation collector. A public ntfy.sh event contains only a refresh hint. It can never set the address. Browsers receive updates via EventSource, check GitHub on entry, reconnect and foreground, and poll every 150 seconds as a fallback. GitHub API limits, caches, network issues and external price indexing can delay updates. The page rejects invalid or older revisions. The raw GitHub mirror is a last resort and can lag. The site stores no API credentials. Readers connect directly to GitHub and ntfy.sh.

Run `python tools/hot.test.py` with Chrome and Playwright to test switching without publishing anything. This isolates the notification and configuration in a browser, uses real market reads and checks reset, invalid and out-of-order data, reconnect, clipboard and both charts. To measure delivery while still at TBA, use `python tools/publish_ca.py TBA --republish` only after confirming the current value is null. No Pages build is needed.

## What runs here

- Rules calculates remaining supply, implied price and the gap to a dollar. A second calculator models fee allocation using integer lamports for a proposed creator fee split and four successive buy budgets.
- Coins reads Solana mint data and DEX Screener prices on demand. Valuation uses total outstanding supply, which can differ from circulating market cap. A saved watchlist is local to the browser. Public wallet lookups label any fallback limited to a single associated account.
- Proof checks finalized Solana transactions for successful SPL Token and Token-2022 burn instructions, including inner instructions. A burn alone cannot prove who funded the purchase.
- The reserve address in tools/asset.json is public. The homepage and Activity read its finalized SOL balance independently of the official mint. Once configured, the official mint activates a paged history scan, a Solana logs subscription and six-second polling while the page is visible. Each new visitor scans from recent to older transactions. Totals are partial until the scan finishes. Only signed direct Pump.fun and PumpSwap SOL buys and project-owned SPL burns are counted. Deposits are not purchases. SWAP costs include exchange fees, excluding network and account creation costs. The feed is read-only. Run `node tools/ledger.test.mjs` to check the parser. The test token is used for market display only. Arbitrary searches, exported plans and locally saved mints are never counted as project events.
- Launch prepares a local JSON plan. No official mint is configured, no wallet is connected and no issuance, signing, trading, fee routing or automated burn runs on this static site. The X action shares the site.

Live requests go directly from the browser to public data services. Network errors and limits can make individual readings unavailable. No private keys are required.

## Chart data

On each refresh, the browser reads the finalized mint amount, gets the block time, and finds the latest preceding one-second Jupiter candle (maximum age 180 seconds). For thin markets, the quote fallback records when the DEX Screener response was received, within 90 seconds of the block. A quote is never shown as a swap. Historical pool trades are labelled gecko. The black series is price times total supply and the orange series is total supply times one USD. Direct samples link to their finalized slots. Historical candle closes link to their supply evidence. The test mint is separate from the launch list.

When the selected test mint has an audited issuance and burn file, earlier closes use lower bounds. The issuance transaction disabled minting. Add known burns after each close back to the first supply reading. Other burns can be missing, so both historical valuations can be understated. Their ratio is still the USD price. Between equal observed supplies, closed candles use that same amount. Nothing is extrapolated beyond the latest sample. Run `python tools/build_history.py` to recheck the included signatures using finalized RPC data. The audit is specific to this mint. Remove site/burn-history.json when switching assets or rebuild with --signatures pointing to a JSON list of confirmed creation and burn signatures. A different mint never loads this history.

The scheduled observations workflow writes an eight-day rolling series to the market-data branch. The target interval is ten minutes, subject to GitHub scheduling and data availability. Each row contains block time, slot, base units, decimals, quote time and USD price, optionally followed by dex for quotes or gecko for pool trades. The checked-in snapshot allows initial rendering. If changing mints, reset the burns array, then run python tools/sample.py site/observations.json before rebuilding. The client ignores snapshots for any other mint.

GeckoTerminal supplies the selected pool trades. Dots are placed on candle closes. Size, side and chart spacing determine which swaps are shown. Saved public trades cover temporary API outages. These do not count as protocol activity. Short bars use verified reserve burns when the official mint is active. The preview uses an independent reference signature list in tools/asset.json. The reference levels are calculated from the visible price range and do not place orders.

## Launch directory

Only add a launch to tools/launches.json after independently confirming the successful project issuance, mint, transaction signature and finalized slot. Each entry has name, symbol, mint, signature and slot fields. This is a publisher-maintained list. The homepage shows the six newest launches. Coins includes the full directory and a separate private watchlist. A build rejects duplicate mints and the configured test market.

## Run and verify

Use Python 3.11+ and Node 20+. The generated site is checked in and has no runtime package installation.

```sh
python -m http.server 8080 --bind 127.0.0.1 --directory site
```

Open http://127.0.0.1:8080/. Edit the page templates in tools/build.py and the JavaScript, styles and assets in site/. The homepage chart layout is in tools/market.html. Set the test mint and symbol in tools/asset.json before rebuilding.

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
