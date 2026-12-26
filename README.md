# Ladder public frontend archive

[Browse the archive](https://cianmanrun.github.io/Ladder/) · [Original site](https://ladderx.lol/)

Independent, dated capture of the public Ladder frontend on 26 December 2026 UTC. No affiliation with the original operator is implied. Original authors retain their rights. The archive never requests wallet access or sends a transaction.

## Files

- **site/** contains the deployable read-only version. The gh-pages branch serves this directory at /Ladder/.
- **archive/ladderx-public.zip** contains the published HTML, JavaScript (including the original launch and wallet modules), styles, fonts, images, and public JSON responses. Paths for API responses are normalized to files. Third-party analytics tags are excluded. See **archive/manifest.json** for SHA-256 checksums. This is source material for inspection. Serve site/ for browsing.
- **archive/screenshots/** shows the original public routes in desktop and phone viewports. These screenshots were captured separately from the charts, so timestamps can vary.
- **archive/desktop-2026-12-24/** preserves the previous 23-file local project including its local server. Its original Git tree is retained in commit 8881893e5dc633440cae4346c341fe2a8289201c.
- **tools/** contains the static build, archive checks and Chrome smoke tests.

## Scope of this capture

The homepage includes the official token, 20-rung view, next buy and burn thresholds, burn total, market list, supply share tool, comparable coin tool, trades, account checks and rules. Time ranges are 15m, 1h, 6h, 24h and All. The coins page sorts by market cap, age or burn count in tokens. Each listed project has a dedicated route, picture, summary, wallet, mint and launch links, trade history, account checks, fees and three chart ranges. There are 17 chart datasets in all. The directory included Rung, Plaidder, STAIRCASE and Market Maker at capture.

The launch form runs the image crop, ticker formatting, input checks, first-buy estimate and ladder preview on the device. The final review links to the original provider. Nothing entered here is transferred there. Original wallet submission, launch state tracking, fee collection and the operator's private execution services are not running on GitHub Pages.

Prices, charts, projects, relative times, supply denominators and trade summaries are historical. The pages label the capture time. Ask Solana and wallet balance queries use a live public Solana RPC endpoint. The comparison lookup uses DEX Screener and may differ from the operator's original price source. Live queries need internet access. Static files can be served offline.

## Independent records

The original frontend shows 10 recent events and expands to at most 40. The CSV links on the homepage and the four detail pages supply additional on-chain evidence. All transaction IDs link to Solscan. The files cover the official token account's sampled history and the four projects' launches, fee collections, buys and burns. They are not a list of every unrelated transfer involving each SOL wallet. Read the event column before summing. Failed signatures are listed separately, without imputing purchases or burns. Token changes are expressed in millionths and wallet changes in lamports, including network costs. The historical provider's memo for each transaction is descriptive, not a guarantee of future behavior.

The stated rule spends a fraction of remaining SOL at 10%, 20%, 30% and 40% drawdowns from a reference high. A higher rung burns held inventory. A previously crossed rung can be crossed again. The creator fee allocation is described as 80% for the new project and 20% for Ladder. The observed transfers are documented in the CSVs. They do not establish that future distribution is guaranteed or immutable. The published $1 billion target is aspirational.

## Run locally

With Python 3.10 or later, from the repository root:

    python tools/build.py
    python tools/verify.py
    python -m http.server 8080 --bind 127.0.0.1 --directory site

Open http://127.0.0.1:8080/ in a browser. The static files are checked in. The build reads only the archived ZIP and local preview source, preserving the separately captured transaction CSVs. For interactive tests, install Playwright and Google Chrome, then run:

    python -m pip install playwright
    python tools/test.py
    python tools/test.py https://cianmanrun.github.io/Ladder/

Publish only the site/ tree. Do not publish the archived original scripts as a wallet service.
