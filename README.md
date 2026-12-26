# The One Dollar Experiment

[Open the experiment](https://cianmanrun.github.io/Ladder/) · [Rules](https://cianmanrun.github.io/Ladder/rules/) · [Check a burn](https://cianmanrun.github.io/Ladder/proof/)

Explore how much a token would need to be worth for one unit to trade at a dollar. The starting scenario uses one billion tokens and a hypothetical fixed valuation. The interactive chart and engraved note share the same supply calculation. A market can reprice at any time. The intersection is arithmetic, not a forecast or a guarantee of liquidity.

## What runs here

- The homepage calculates remaining supply, implied price and the gap to a dollar. Rules contains a second calculator using integer lamports for a proposed creator fee split and four successive buy budgets.
- Coins reads Solana mint data and DEX Screener prices on demand. Valuation uses total outstanding supply, which can differ from circulating market cap. A saved watchlist is local to the browser. Public wallet lookups label any fallback limited to a single associated account.
- Proof checks finalized Solana transactions for successful SPL Token and Token-2022 burn instructions, including inner instructions. A burn alone cannot prove who funded the purchase.
- Historical comparisons, CSVs and Activity are independent Ladder records captured on 26 December 2026 UTC. They are retained for research and are excluded from One Dollar launches and results.
- Launch prepares a local JSON plan. No mint is configured, no wallet is connected and no issuance, signing, trading, fee routing or automated burn runs on this static site. The X action shares the site.

Live requests go directly from the browser to public data services. Network errors and limits can make individual readings unavailable. No private keys are required.

## Run and verify

Use Python 3.11+ and Node 20+. The generated site is checked in and has no runtime package installation.

```sh
python -m http.server 8080 --bind 127.0.0.1 --directory site
```

Open http://127.0.0.1:8080/. Edit the page templates in tools/build.py and the JavaScript, styles and assets in site/. Keep the source snapshots under archive/previous/ and the CSV files under site/transactions/ when regenerating.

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

## Publication and archive

The main branch includes the sources and the original public capture. GitHub Pages serves only the contents of site/ from the root of gh-pages. Publish that tree as a new commit on top of the current gh-pages tip. Do not publish the repository root.

The prior read-only site, build scripts and original notes are preserved in archive/previous/. The capture, manifest and original attribution are in archive/. Original media and third-party sources remain the property of their respective owners.
