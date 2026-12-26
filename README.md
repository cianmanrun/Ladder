# The One Dollar Experiment

[Open the experiment](https://cianmanrun.github.io/Ladder/) · [Rules](https://cianmanrun.github.io/Ladder/rules/) · [Check a burn](https://cianmanrun.github.io/Ladder/proof/)

The homepage tracks the test mint specified in tools/build.py. USD candles come from Jupiter with GeckoTerminal pool history as a fallback. The price ruler uses the latest close on a logarithmic scale. The percentage is the literal USD price divided by one dollar. The supply calculator under Rules uses one billion tokens and a hypothetical fixed valuation. A market can reprice at any time. The intersection is arithmetic, not a forecast or a guarantee of liquidity.

## What runs here

- Rules calculates remaining supply, implied price and the gap to a dollar. A second calculator models fee allocation using integer lamports for a proposed creator fee split and four successive buy budgets.
- Coins reads Solana mint data and DEX Screener prices on demand. Valuation uses total outstanding supply, which can differ from circulating market cap. A saved watchlist is local to the browser. Public wallet lookups label any fallback limited to a single associated account.
- Proof checks finalized Solana transactions for successful SPL Token and Token-2022 burn instructions, including inner instructions. A burn alone cannot prove who funded the purchase.
- Activity and protocol launches start empty. The test token is used for market display only. Arbitrary searches, exported plans and locally saved mints are never counted as project events.
- Launch prepares a local JSON plan. No official mint is configured, no wallet is connected and no issuance, signing, trading, fee routing or automated burn runs on this static site. The X action shares the site.

Live requests go directly from the browser to public data services. Network errors and limits can make individual readings unavailable. No private keys are required.

## Launch directory

Only add a launch to tools/launches.json after independently confirming the successful project issuance, mint, transaction signature and finalized slot. Each entry has name, symbol, mint, signature and slot fields. This is a publisher-maintained list. The homepage shows the six newest launches. Coins includes the full directory and a separate private watchlist. A build rejects duplicate mints and the configured test market.

## Run and verify

Use Python 3.11+ and Node 20+. The generated site is checked in and has no runtime package installation.

```sh
python -m http.server 8080 --bind 127.0.0.1 --directory site
```

Open http://127.0.0.1:8080/. Edit the page templates in tools/build.py and the JavaScript, styles and assets in site/. The homepage chart layout is in tools/market.html. Set the test mint and symbol in tools/build.py before rebuilding.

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
