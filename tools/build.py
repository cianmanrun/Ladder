"""Build the static BurnOne site."""
from pathlib import Path
from datetime import datetime, timezone
import base64, hashlib, html, json, re
root=Path(__file__).resolve().parents[1]
site=root/'site'
def write(name,data):
    p=site/name
    p.parent.mkdir(exist_ok=True,parents=True)
    p.write_text(data,encoding="utf8",newline="\n")
asset=json.loads((root/'tools/asset.json').read_bytes())
empty_plot='<div class="empty-plot"><div class="plot-grid" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div><span class="plot-unit">USD</span><strong>TBA</strong><div class="plot-times" aria-hidden="true"><span>−24h</span><span>−18h</span><span>−12h</span><span>−6h</span><span>Now</span></div></div>'
market=(root/'tools/market.html').read_text(encoding='utf8').replace('{{plot}}',empty_plot)
extra=json.loads((root/'tools/tracking.json').read_bytes())['additionalWallets']
if not all(re.fullmatch('[1-9A-HJ-NP-Za-km-z]{32,44}',a) for a in extra) or len(set([asset['reserveWallet'],*extra]))!=len(extra)+1:
    raise ValueError('Invalid tracking wallets')
theme=(root/'tools/theme.js').read_text(encoding='utf8').strip()
theme_hash=base64.b64encode(hashlib.sha256(theme.encode('utf8')).digest()).decode('ascii')
mark=(site/'img/mark.svg').read_text(encoding='utf8').strip().replace('#0b0b0a','currentColor').replace('<svg ', '<svg aria-hidden="true" width="32" height="32" ')
theme_button='''<button type="button" id="theme-toggle" aria-label="Dark mode" aria-pressed="false">
<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75">
<path class="moon" d="M21 13.1A9.2 9.2 0 0 1 10.9 3a9.2 9.2 0 1 0 10.1 10.1Z"/>
<g class="sun"><circle cx="12" cy="12" r="4"/><path d="M12 1.5v3m0 15v3M1.5 12h3m15 0h3M4.6 4.6l2.1 2.1m10.6 10.6 2.1 2.1M4.6 19.4l2.1-2.1M17.3 6.7l2.1-2.1"/></g>
</svg></button>'''
pump='https://pump.fun/'
ca_button='<button type="button" class="official-ca" aria-label="Official $BURNONE address to be announced" disabled>CA TBA</button>'
def page(path,title,body,active='',module=''):
    p='../'*path.count('/') or './'
    header=''.join(f'<a href="{p}{href}"'+(' aria-current="page"' if active==label else '')+f'>{label}</a>' for label,href in [('Launch','launch/'),('Coins','coins/'),('Rewards','rewards/'),('Activity','history/'),('Analytics','analytics/'),('Proof','proof/'),('Rules','rules/')])
    version='bo22' if module in ('analytics','market','rules') else 'bo18'
    write(path+'index.html',f"""<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'sha256-{theme_hash}'; img-src 'self' data: blob: https://arweave.net https://*.arweave.net; connect-src 'self' https://arweave.net https://*.arweave.net wss://api.mainnet-beta.solana.com https://solana-rpc.publicnode.com https://api.mainnet-beta.solana.com https://api.dexscreener.com https://datapi.jup.ag https://api.geckoterminal.com https://raw.githubusercontent.com https://api.github.com https://ntfy.sh https://turbo.ardrive.io; object-src 'none'; base-uri 'none'; form-action 'none'">
<title>{html.escape(title)}{' · BurnOne' if path else ''}</title>
<meta name="description" content="BurnOne · The $1 Experiment. Two curves. One experiment. Can buybacks and burns bring them together at one dollar? Compare Solana tokens and verify burns on-chain.">
<meta name="color-scheme" content="light">
<meta name="theme-color" content="#ffffff">
<script>{theme}</script>
<link rel="icon" href="{p}img/mark.svg"><link rel="preload" as="font" type="font/woff2" crossorigin href="{p}fonts/geist.woff2">
<link rel="stylesheet" href="{p}style.css?v=bo22"></head>
<body data-root="{p}"><header class="top wrap"><a class="logo" href="{p}">{mark}BurnOne</a>
<nav id="nav" aria-label="Main">{header}</nav><div class="actions"><a id="burnone-x" href="https://x.com/burnonecoin" target="_blank" rel="noopener noreferrer" title="BurnOne on X" aria-label="BurnOne on X"><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M18.9 2H22l-7.1 8.1L23.2 22h-6.5l-5.1-7.3L5.2 22H2.1L10 12.9 2 2h6.7l4.7 6.4zM17.8 20h1.8L7.7 3.9h-2z"/></svg></a>
<div class="token-actions"><a class="pump-buy" href="{pump}" target="_blank" rel="noopener noreferrer" title="Open pump.fun homepage">Buy $BURNONE</a>{ca_button}</div>
{theme_button}
<button aria-label="Toggle navigation" id="menu" aria-controls="nav" aria-expanded="false"><i></i><i></i></button></div></header>
<main class="wrap">{body.replace('@/',p)}</main>
{picker if 'id="connect"' in body else ''}
<footer class="wrap"><span>BurnOne · $BURNONE</span><div><a href="{p}rules/">Method</a><a href="{p}proof/">Verify</a><a href="https://github.com/cianmanrun/Ladder" target="_blank" rel="noopener">GitHub</a></div></footer>
<script type="module" src="{p}common.js?v=bo7"></script>
<script type="module" src="{p}official.js?v=bo13"></script>
{f'<script type="module" src="{p}{module}.js?v={version}"></script>' if module else ''}
{f'<script type="module" src="{p}activity.js?v=bo22"></script>' if 'id="ledger"' in body else ''}
{f'<script type="module" src="{p}registry.js?v=bo17"></script>' if 'data-protocol=' in body else ''}
</body></html>""")

def form(name,placeholder,button):
    return f'<form id="{name}" class="line"><input required maxlength="96" autocomplete="off" aria-label="{placeholder}" placeholder="{placeholder}" spellcheck="false"><button>{button}</button></form><p class="status" role="status" id="{name}-status"></p>'
finder=f"""<section id="find" class="row"><div><h2>How far is your coin from $1?</h2><p>Compare a Solana token using its current supply and market price.</p></div>
<div>{form('lookup','Paste a Solana mint address','Check coin')}<div class="quick">Use the token’s Solana mint address, not a pool or wallet address.</div></div></section>"""
def launch_list(home=False):
    launches=json.loads((root/'tools/launches.json').read_bytes())
    seen=set()
    rows=[]
    for item in sorted(launches,key=lambda i:i["slot"],reverse=True):
        addr, sig, slot=item["mint"],item["signature"],item["slot"]
        if (not re.fullmatch(r'[1-9A-HJ-NP-Za-km-z]{32,44}',addr)
            or not re.fullmatch(r'[1-9A-HJ-NP-Za-km-z]{64,88}',sig)
            or not isinstance(slot,int) or slot<=0 or addr in seen):
            raise ValueError("Invalid, duplicate launch")
        if not re.fullmatch(r'[1-9A-HJ-NP-Za-km-z]{32,44}',item['reserve']) or not (root/'site/img/launches'/f'{addr}.jpg').is_file():
            raise ValueError('Missing launch reserve or artwork')
        seen.add(addr)
        name=html.escape(item['name'])
        symbol=html.escape(item['symbol'])
        reserve=item['reserve']
        stamp=datetime.fromtimestamp(item['time'],timezone.utc).strftime('%Y-%m-%d %H:%M:%S')
        rows.append(f"""<tr>
<td data-label="Project"><a class="launch-name" href="@/coin/?mint={addr}&amp;launch={sig}"><span class="launch-art" data-art="{addr}"><img width="46" height="46" src="@/img/launches/{addr}.jpg" alt=""></span><span><bdi>{name}</bdi><small>${symbol}</small></span></a></td>
<td data-label="Contract address"><div class="launch-ca"><a href="https://solscan.io/token/{addr}" target="_blank" rel="noopener noreferrer">{addr[:22]}<wbr>{addr[22:]}</a></div></td>
<td data-label="Reserve"><span class="reserve-info"><span data-funds="{reserve}"></span><a href="https://solscan.io/account/{reserve}" target="_blank" rel="noopener noreferrer">{reserve[:5]}…{reserve[-5:]}</a></span></td>
<td data-label="Launched (UTC)"><span class="launch-date">{stamp}<small><a href="https://solscan.io/tx/{sig}" target="_blank" rel="noopener noreferrer">Slot {slot:,}</a></small></span></td>
<td data-label="Trade"><a href="https://pump.fun/coin/{addr}" target="_blank" rel="noopener noreferrer">Pump.fun</a><a class="reward-row" href="@/rewards/?launch={sig}">Rewards</a></td></tr>""")
    heading='Launched on BurnOne' if home else 'Project launches'
    action='<a href="@/coins/">View all coins</a>' if home else '<a href="@/launch/">Launch a coin</a>'
    body='<p>Checking finalized launches…</p>'
    if rows:
        body='<table><thead><tr><th>Project</th><th>Contract address</th><th>Reserve</th><th>Launched (UTC)</th><th>Trade</th></tr></thead><tbody>'+''.join(rows[:6] if home else rows)+'</tbody></table>'
    sync='' if home else '<div class="launch-sync" hidden><span id="launch-count"></span><span id="launch-checked">Checking Solana…</span><button class="text" type="button" id="launch-refresh">Refresh</button></div>'
    records=html.escape(json.dumps(launches,separators=(',',':')))
    return f'<section id="launches" data-records="{records}" data-protocol="{asset["reserveWallet"]}"><div class="heading"><h2>{heading}</h2>{action}</div>{sync}<div id="launch-records">{body}</div><p id="registry-status" role="status"></p></section>'
picker="""<dialog id="wallet-picker" aria-labelledby="wallet-heading"><h2 id="wallet-heading">Connect wallet</h2><p id="picker-status" role="status"></p><div id="wallet-options"></div><button id="dismiss-picker" class="text">Cancel</button></dialog>"""
approval="""<p id="send-status" role="status"></p><div id="receipt" class="linkbar"></div><button id="release" hidden class="text">Clear expired local receipt</button>
<div class="linkbar"><button id="connect">Connect wallet</button><button id="execute" disabled>Publish &amp; prepare launch</button>
<button id="approve" hidden>Review in wallet</button><button id="cancel" hidden class="plain">Stop</button>
<button id="back" class="plain">Close</button></div>"""
guide="""<section><div class="heading"><h2>How it works</h2><a href="@/rules/">Read the rules</a></div>
<p class="sub">Launch on Pump.fun with two fee recipients. Each reserve owner must activate their own strategy separately.</p>
<ol class="steps">
<li><b>Collect creator fees.</b><span>Trades generate fees in SOL. BurnOne launches lock 80% of creator rewards to the coin reserve and 20% to the protocol reserve. Distribution is a separate transaction.</span></li>
<li><b>Buy on the way down.</b><span>Each drawdown sets a budget for a buyback. A deeper drawdown unlocks a larger share of the remaining SOL.</span></li>
<li><b>Burn on recovery.</b><span>When the price recovers, the plan retires tokens from the buyback wallet in stages. The remaining supply sets a new dollar target.</span></li>
<li><b>Check the result.</b><span>Compare the supply before and after a burn. Holders keep the same number of tokens and own a larger fraction of the remaining supply.</span></li>
</ol></section>"""
preview="""<aside class="coin-preview" aria-label="Coin preview">
<div class="heading"><h2>Coin preview</h2><small>Draft</small></div>
<div class="preview-profile"><div class="preview-art"><span id="preview-initial" aria-hidden="true">?</span><img id="preview-image" alt="Your token artwork" hidden></div>
<div><strong id="preview-name">Your coin</strong><span id="preview-ticker">$TICKER</span></div></div>
<p id="preview-description" hidden></p>
<dl><div><dt>Initial supply</dt><dd>1,000,000,000</dd></div><div><dt>First buy</dt><dd id="preview-buy">0 SOL</dd></div><div><dt>Planned reserve</dt><dd>0.01 SOL</dd></div></dl>
<p>Review before publishing. You can save a private draft or continue to your wallet.</p></aside>"""
lab="""<div class="lab">
<div class="readout"><div><small>Valuation at $1 <span class="model-tag">/ Supply model</span></small><strong id="target" aria-live="polite">$750,000,000</strong></div><div class="tabs" id="presets" aria-label="Burned supply"><button data-burn="0">0%</button><button data-burn="25" aria-pressed="true">25%</button><button data-burn="50">50%</button><button data-burn="90">90%</button></div></div>
<div class="plot" id="plot"></div>
<div class="inline control"><label for="burn">Supply burned <output id="burn-val">25%</output></label><button class="text" id="reset">Reset</button></div>
<input type="range" class="slider" id="burn" min="0" max="99.9" step=".1" value="25" aria-label="Supply burned">
<div class="facts" id="numbers"><div><small>Tokens left</small><b id="left"></b></div><div><small>Implied price</small><b id="price"></b></div><div><small id="gap-label">Gap to $1</small><b id="gap"></b></div></div>
<div class="assume"><label for="valuation">Fixed valuation</label><div><span>$</span><input id="valuation" inputmode="decimal" value="250,000,000" maxlength="21"></div><button id="cross" class="plain">Find $1 point</button></div>
<p id="model-msg" role="status">Illustration only. Change the valuation or drag the slider. A burn cannot guarantee a higher price.</p></div>"""
burns=(root/'tools/burns.html').read_text(encoding='utf8')
def ledger(full=False):
    wallet=asset['reserveWallet']
    links=''.join(f'<span>Wallet {i} <a href="https://solscan.io/account/{a}" title="{a}" target="_blank" rel="noopener noreferrer">{a[:5]}…{a[-5:]}</a></span>' for i,a in enumerate(extra,2))
    controls='<div id="filters" role="group" aria-label="Activity type" hidden><button aria-pressed="true">All</button><button aria-pressed="false">Buyback</button><button aria-pressed="false">Burn</button></div>' if full else ''
    if full: controls='<div class="ledger-actions"><select id="wallet-filter" aria-label="Filter activity by wallet"><option value="-1">Both wallets</option><option value="0">Wallet 1 · Reserve</option><option value="1">Wallet 2 · GMGN</option></select>'+controls+'<button class="text" id="ledger-csv" disabled>Export all CSV</button></div>'
    more='<a href="@/coins/">View launches</a>' if full else '<a href="@/history/">All activity</a>'
    if not full: more+='<a href="@/analytics/">Buyback analytics</a>'
    return f"""<section id="ledger" data-wallet="{wallet}" data-start-slot="486182878" data-extra="{",".join(extra)}" data-size="{12 if full else 5}">
<div class="ledger-head"><h2>BurnOne wallet activity</h2><div class="reserve">Reserve <strong id="balance">Checking…</strong> <a target="_blank" rel="noopener noreferrer" title="{wallet}" href="https://solscan.io/account/{wallet}">{wallet[:5]}…{wallet[-5:]}</a>{links}</div></div>
<div id="totals" class="facts" hidden></div>
{controls}
<p id="sync" role="status">Checking the official mint…</p>
<div id="entries"></div>
<div id="pager" hidden><button>Previous</button><span></span><button>Next</button></div>
<div class="linkbar">{more}<a href="@/proof/">Verify a burn</a></div>
</section>"""

page('','BurnOne · The $1 Experiment',"""
<section class="hero tracking"><div class="left">
<h1>Can a coin burn<br>its way to <em>$1?</em></h1>
<p class="intro">Two curves. One experiment. Can buybacks and burns bring them together at one dollar?</p>
<div class="linkbar"><a href="launch/">Launch a coin</a><a href="coins/">Explore coins</a><a href="rules/">How it works</a><a href="rewards/">Creator rewards</a></div>
"""+market+burns+launch_list(True)+finder+guide+ledger(),module="market")
page('coins/','Coins',"""<section class="lead"><h1>Coins</h1><p>Browse coins launched through BurnOne or check a Solana mint.</p></section>"""+launch_list()+finder+"""
<section><div class="heading"><h2>Your watchlist</h2><div class="tabs" id="sort"><button data-by="price" aria-pressed="true">Price</button><button data-by="value">Valuation</button><button data-by="supply">Supply</button></div></div>
<p>Saved only in this browser. Add a coin from its comparison page.</p><div id="watch"></div></section>
""",'Coins')
page('coin/','Coin comparison',"""<section class="lead"><a href="@/coins/">All coins</a><h1 id="title">Coin comparison</h1><p class="hash" id="address"></p><div class="linkbar" id="tools"></div></section>
<section id="distribution" data-protocol="GrVpMYBjoBRzK73scmnR45F74q862SzYnZpUhdgGt9jq" hidden><h2>Creator fees</h2>
<p>80% to the coin reserve · 20% to BurnOne</p><div id="reserve-link" class="linkbar"></div><div class="linkbar"><button id="distribute">Distribute creator fees</button><a id="check-reward" href="@/rewards/">Check creator reward</a></div></section>
<dialog id="review"><h2>Distribute creator fees</h2><p>Anyone can trigger the fixed allocation. You pay network and account fees. The recipients are set on-chain.</p>"""+approval+"""</dialog>
<section id="current"><h2>One dollar per token</h2><div id="result" role="status">Reading supply and price…</div></section>
<section class="row"><div><h2>Your share</h2><p>Check a public wallet’s balance across token accounts. No connection or signature.</p></div><div>"""+form("balance","Solana wallet address","Check my share")+"""<div id="share"></div><div id="impact" hidden><label for="retire">Hypothetical supply burn <output id="pct">10%</output></label><input class="slider" id="retire" type="range" min="0" max="99" value="10"><div id="change"></div><p>Assumes your balance stays fixed and all retired tokens come from other accounts.</p></div></div></section>
<section><h2>Supply and price</h2><p class="sub">We multiply the USD price by the full on-chain supply. This may differ from a circulating market cap. Liquidity, fees and changes in demand affect the price you can trade at.</p></section>"""+finder,"Coins","coin")
page('proof/','Proof',"""<section class="lead"><h1>Verify a burn.</h1><p>Look up a finalized Solana transaction. Check exactly which mint was burned, how much was destroyed and which address authorized it.</p></section>
<section><h2>Transaction signature</h2>"""+form('verify','Paste a Solana transaction signature','Verify burn')+"""<div class="linkbar"><a href="@/history/">Project activity</a><a href="@/rules/">Read the burn rules</a></div><div id="proof"></div></section>
<section><h2>What counts as a burn?</h2><ol class="steps"><li><b>Successful settlement</b><span>The transaction must be finalized on Solana and have no execution error.</span></li>
<li><b>Token program instruction</b><span>We inspect the outer and inner instructions for parsed Burn or BurnChecked calls from SPL Token or Token-2022. Sending tokens to an inaccessible address does not qualify.</span></li>
<li><b>Attribution</b><span>A valid burn confirms the action and mint. It does not identify the strategy behind it. Use the explorer link to inspect all instructions.</span></li></ol></section>""","Proof","proof")

page("rules/","Rules","""<section class="lead"><h1>What changes at $1?</h1><p>A dollar is a price per token. The total valuation at that price is simply the number of tokens left multiplied by one dollar.</p></section>
<section><h2>Two lines, one crossing.</h2>
<div class="formula">Price = total valuation ÷ outstanding supply</div>
<p class="sub">The orange line tracks the valuation at $1. The horizontal line shows the fixed valuation you enter. If they cross, the implied price is $1. This is a mathematical scenario, not a forecast.</p>
<ol class="steps"><li><b>Start with 1 billion.</b><span>At a fixed $250 million valuation, one token is worth $0.25.</span></li>
<li><b>Retire half.</b><span>With 500 million tokens left, that same valuation implies $0.50 per token.</span></li>
<li><b>Retire three quarters.</b><span>With 250 million left, a $250 million valuation implies $1. The market can also reprice the token downward.</span></li></ol>"""+lab+"""</section>"""+guide.replace('<a href="@/rules/">Read the rules</a>','<a href="@/launch/">Launch a coin</a>')+"""
<section><h2>Follow one SOL.</h2><p class="sub">Try a creator fee amount to see how the coin’s share changes across four dips. This calculation assumes no deposits between dips and excludes network fees.</p>
<div class="line"><input id="budget" aria-label="Creator fees in SOL" inputmode="decimal" value="1" maxlength="18"><button id="budget-reset">Reset to 1 SOL</button></div><div id="fee-model" aria-live="polite"></div>
</section>
<section><h2>Execution rules</h2><p class="sub">The operator reads the Pump bonding curve or its canonical PumpSwap pool about every 15 seconds. The strategy uses the token price in SOL. USD chart levels are visual references.</p><ol class="steps">
<li><b>Buyback budget</b><span>Each 10%, 20%, 30% and 40% decline from the cycle high unlocks one purchase of 10%, 20%, 30% and 40% of the remaining budget respectively. The official reserve can run on a rolling budget. Each check includes finalized SOL deposits and sets aside 0.01 SOL when sizing purchases. Fixed sessions also apply a cumulative spending limit. Deposits do not reset filled levels. A gap through several levels triggers at most one purchase per check. The price must still qualify after settlement.</span></li>
<li><b>Recovery</b><span>Measure the rebound from the lowest observed price back toward the reference high. For example, after a drop from 100 to 60, burn half the tracked units at 80. At 100, burn everything left in the strategy. A direct jump to 100 skips the intermediate burn. Unrelated token deposits are excluded. Do not sell the inventory.</span></li>
<li><b>Reset</b><span>After a full recovery, start tracking a fresh high. A deeper low resets the recovery distance, without repeating a completed burn or buy tier. No fees means no new funding.</span></li>
<li><b>When orders wait</b><span>The operator skips orders smaller than 0.0001 SOL, larger than 1% of quote depth or failing price and balance checks. It waits for finality before processing another order. A failed or ambiguous transaction needs reconciliation. Running the website alone cannot trade.</span></li>
<li><b>What is live?</b><span>Market charts start with the official mint. Public token lookups, the supply calculator and transaction checks are available. The launch form requests wallet approval on Solana mainnet. A launch locks fee recipients. Each reserve owner runs the strategy independently. The public feed reports finalized actions only.</span></li>
<li><b>What is outside the model?</b><span>Market depth, slippage, holder behavior, future issuance and liquidity withdrawals. Reducing supply does not create demand. A token can lose its entire value.</span></li>
</ol></section><section class="row"><h2 id="cap-method">The $1 crossing</h2><div>Live readings pair finalized supply with a USD price. The market cap line shows price multiplied by that supply. The orange line uses the same supply at $1 per token. Their ratio is the token price in dollars.<p>Between finalized readings, we use completed USD candles. For a mint with issuance disabled, we take the next supply reading and add back confirmed burns after each close. Untracked burns can make this a lower bound. Hover or tap to inspect the supply source. Dashed spans connect readings more than 30 minutes apart when no intermediate prices are available.</p></div></section>
<section class="row"><h2>pump.fun BOOST</h2><div>At graduation, PumpSwap used migration liquidity to buy and immediately burn $BURNONE. Orange diamonds mark price intervals containing BOOST burns. Expand the BOOST row for individual receipts. The BOOST row uses the actual wrapped SOL transferred from the vault and the tokens burned by the pool in the same instruction. Network fees and tips are excluded. Combined totals add these receipts to the two BurnOne wallets. The supply percentage uses one billion original tokens minus finalized mint supply, so independent burns and indexing delays can leave a difference. <a href="@/history/#supply-burns">Inspect the receipts</a>.</div></section>
<section class="row"><h2>Price and trade markers</h2><div>Price bars use Jupiter or GeckoTerminal in UTC. Before bars are indexed, the area view can show observed quotes, including a labeled estimate from Pump virtual reserves and Jupiter SOL/USD. These estimates are not executed trades. The latest matched quote sets the current price when available. DEX Screener provides pool details and volume. The chart highlights a selection of larger swaps from the indexed pool. Dots sit on the corresponding candle close. Select one for the actual execution price and transaction. These are public trades, not orders from BurnOne.<p>Horizontal levels mark 10%, 20%, 30% and 40% below the selected range high when visible. They do not represent executed orders. Project transactions appear in Activity.</p></div></section>""",'Rules','rules')
page("launch/","Launch a coin","""<section class="hero launch"><div><h1>Launch a coin</h1>
<p class="intro">Create one billion tokens on Pump.fun. Launch on Solana with a fixed 80 / 20 creator fee split.</p>
<form id="plan" novalidate>
<div class="who"><button type="button" id="pick"><span>Choose image</span><img id="picture" alt="Token artwork" hidden></button><input type="file" id="file" hidden accept="image/png,image/jpeg,image/gif,image/webp">
<div><label>Name<input id="name" maxlength="24" autocomplete="off"></label><label>Ticker<input id="symbol" maxlength="10" autocomplete="off"></label></div></div>
<label>Description <small>Optional</small><textarea id="description" maxlength="200" rows="3"></textarea></label>
<div class="two"><label>X link <small>Optional</small><input type="url" id="social" placeholder="https://x.com/"></label><label>First buy in SOL <small>Optional</small><input id="first" inputmode="decimal" placeholder="0"></label></div>
<label>Coin reserve wallet<input id="reserve" autocomplete="off" spellcheck="false" maxlength="44" placeholder="Separate Solana public address"></label>
<p class="sub">Use a separate wallet you control. It receives the 0.01 SOL deposit and 80% of distributed creator rewards. The split cannot be edited after launch. Never enter a private key.</p>
<div class="bill"><div>Coin reserve <strong>0.01 SOL</strong></div><div>Your first buy <strong id="buy">0 SOL</strong></div><div>Total before network and creation fees <strong id="cost">0.01 SOL</strong></div></div>
<div id="active-wallet" hidden><div><small id="wallet-provider"></small><span id="wallet-address"></span></div><button type="button" id="disconnect" class="text">Disconnect</button></div>
<button type="submit" id="launch-primary">Connect wallet</button><p id="plan-msg" role="status"></p></form>
<p class="sub"><a href="@/rewards/">Creator rewards</a> are separate from fees and are not guaranteed. Publishing sends your artwork and metadata to Arweave permanently. Wallet approval is required for transactions. A new address table costs additional rent even if you cancel the launch. Allow about 0.04 SOL plus your first buy. Review the exact simulation in your wallet.</p></div>"""+preview+"""</section>
<section><h2>Where creator fees go</h2><div class="split"><div>80%</div><div>20%</div></div><div class="two"><div><b>Coin reserve</b><p>The owner runs a separate <a href="https://github.com/cianmanrun/Ladder/blob/main/OPERATOR.md" rel="noopener" target="_blank">reserve operator</a>. Fee distribution can also be triggered on the coin page.</p></div><div><b>Protocol reserve</b><p>The BurnOne reserve receives the other 20%. There is no separate creator payout.</p></div></div></section>"""+guide+"""
<dialog id="review"><h2>Review launch</h2><div id="review-data"></div>
<p id="destinations"></p>
<p>Solana mainnet · 80 / 20 fee split. Publishing makes the metadata public even if you cancel later. When needed, approve an address table first, then the launch. Table rent is charged separately.</p>
<button id="download" class="text">Export JSON draft</button>"""+approval+"""</dialog>""","Launch","launch")
page('history/','Activity',"""
<section class="lead"><h1>Activity</h1><p>Track BurnOne wallets and pump.fun BOOST separately on Solana. Each entry links to a finalized transaction.</p><div class="linkbar"><a href="@/analytics/">Buyback analytics</a><a href="@/analytics/#trail">Wallet breakdown</a><a href="@/analytics/#replay">Replay the experiment</a></div></section>"""+burns+ledger(True)+"""
<section><h2>What counts as evidence?</h2><ol class="steps">
<li><b>Launch</b><span>A successful creation transaction identifies the mint and its initial supply.</span></li>
<li><b>Creator fees</b><span>Confirmed transfers must link the fee source to a project reserve. An unrelated deposit does not count.</span></li>
<li><b>Buyback</b><span>The launch purchase is excluded. Tracked wallets must spend SOL or wrapped SOL and receive $BURNONE on Pump.fun or PumpSwap. This includes GMGN orders with a verifiable Pump swap. Totals include swap fees and exclude network fees and account rent. Separate tips, interface fees and unsupported routes are excluded.</span></li>
<li><b>Burn</b><span>A tracked wallet must sign a successful SPL burn of its own $BURNONE. Transfers and burns by other holders are excluded.</span></li>
</ol><div class="linkbar"><a href="@/proof/">Check a burn</a><a href="@/rules/">Read the method</a></div></section>""",'Activity')

analytics=(root/'tools/analytics.html').read_text(encoding='utf8')
page('analytics/','Buyback analytics',analytics.replace('{{trail}}',(root/'tools/trail.html').read_text(encoding='utf8'))+ledger(True),'Analytics','analytics')

rewards=(root/'tools/rewards.html').read_text(encoding='utf8')
page('rewards/','Creator rewards',rewards.replace('id="examples"', 'id="examples" data-records="'+html.escape((root/'tools/launches.json').read_text(encoding='utf8'))+'"')+approval+'</dialog>','Rewards','rewards')
