"""Build the static BurnOne site."""
from pathlib import Path
import html, json, re
root=Path(__file__).resolve().parents[1]
site=root/'site'
def write(name,data):
    p=site/name
    p.parent.mkdir(exist_ok=True,parents=True)
    p.write_text(data,encoding="utf8",newline="\n")
asset=json.loads((root/'tools/asset.json').read_bytes())
mint=asset['mint']
test_symbol=html.escape(asset['symbol'])
market=(root/'tools/market.html').read_text(encoding='utf8').replace('TOKEN',mint).replace('SHORTADDRESS',mint[:4]+'…'+mint[-4:]).replace('SYMBOL',test_symbol).replace('BURNS',html.escape(','.join(asset.get('burns',[]))))
backfill=site/'burn-history.json'
if backfill.exists() and json.loads(backfill.read_bytes())['mint']==mint:
    market=market.replace('id="trading"', 'id="trading" data-history="true"')
official = asset.get('officialMint', '')
if official:
    alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
    if not re.fullmatch(r'[1-9A-HJ-NP-Za-km-z]{32,44}', official):
        raise ValueError("Invalid official mint")
    number = 0
    for char in official:
        number = number*58 + alphabet.index(char)
    if len(official)-len(official.lstrip('1'))+(number.bit_length()+7)//8 != 32:
        raise ValueError("Invalid official mint length")
pump = 'https://pump.fun/' + ('coin/'+official if official else '')
ca_button = (f'<button type="button" class="official-ca" data-copy-mint="{official}" aria-label="Copy official $BURNONE address" title="{official}"><span>Copy </span>{official[:4]}…{official[-4:]}</button>'
             if official else '<button type="button" class="official-ca" aria-label="Official $BURNONE address to be announced" disabled>CA TBA</button>')
def page(path,title,body,active='',module=''):
    p='../'*path.count('/') or './'
    header=''.join(f'<a href="{p}{href}"'+(' aria-current="page"' if active==label else '')+f'>{label}</a>' for label,href in [('Launch','launch/'),('Coins','coins/'),('Activity','history/'),('Proof','proof/'),('Rules','rules/')])
    write(path+'index.html',f"""<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data: blob:; connect-src 'self' https://solana-rpc.publicnode.com https://api.mainnet-beta.solana.com https://api.dexscreener.com https://datapi.jup.ag https://api.geckoterminal.com https://raw.githubusercontent.com; object-src 'none'; base-uri 'none'; form-action 'none'">
<title>{html.escape(title)}{' · BurnOne' if path else ''}</title>
<meta name="description" content="BurnOne · The $1 Experiment. Two curves. One experiment. Can buybacks and burns bring them together at one dollar? Compare Solana tokens and verify burns on-chain.">
<meta name="theme-color" content="#ffffff">
<link rel="icon" href="{p}img/mark.svg"><link rel="preload" as="font" type="font/woff2" crossorigin href="{p}fonts/geist.woff2">
<link rel="stylesheet" href="{p}style.css?v=bo6"></head>
<body data-root="{p}"><header class="top wrap"><a class="logo" href="{p}"><img src="{p}img/mark.svg" alt="" width="32" height="32">BurnOne</a>
<nav id="nav" aria-label="Main">{header}</nav><div class="actions"><a id="share-x" href="https://x.com/intent/post?url=https%3A%2F%2Fcianmanrun.github.io%2FLadder%2F" target="_blank" rel="noopener noreferrer" title="Share this page on X" aria-label="Share this page on X"><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M18.9 2H22l-7.1 8.1L23.2 22h-6.5l-5.1-7.3L5.2 22H2.1L10 12.9 2 2h6.7l4.7 6.4zM17.8 20h1.8L7.7 3.9h-2z"/></svg></a>
<div class="token-actions"><a class="pump-buy" href="{pump}" target="_blank" rel="noopener noreferrer" title="{'Buy $BURNONE on pump.fun' if official else 'Open pump.fun homepage'}">Buy $BURNONE</a>{ca_button}</div>
<button aria-label="Toggle navigation" id="menu" aria-controls="nav" aria-expanded="false"><i></i><i></i></button></div></header>
<main class="wrap">{body.replace('@/',p)}</main>
<footer class="wrap"><span>BurnOne · $BURNONE</span><div><a href="{p}rules/">Method</a><a href="{p}proof/">Verify</a><a href="https://github.com/cianmanrun/Ladder" target="_blank" rel="noopener">GitHub</a></div></footer>
<script type="module" src="{p}common.js?v=od4"></script>
{f'<script type="module" src="{p}copy-ca.js?v=bo6"></script>' if official else ''}
{f'<script type="module" src="{p}{module}.js?v=bo5"></script>' if module else ''}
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
            or not isinstance(slot,int) or slot<=0 or addr in seen or addr==mint):
            raise ValueError("Invalid, duplicate or test launch")
        seen.add(addr)
        name=html.escape(item['name'])
        symbol=html.escape(item['symbol'])
        rows.append(f'<tr><td data-label="Project"><a href="@/coin/?mint={addr}">{name}</a></td><td data-label="Symbol">${symbol}</td><td data-label="Mint"><a href="https://solscan.io/token/{addr}">{addr[:5]}…{addr[-5:]}</a></td><td data-label="Launch slot"><a href="https://solscan.io/tx/{sig}">{slot:,}</a></td></tr>')
    heading='Launched on BurnOne' if home else 'Project launches'
    action='<a href="@/coins/">View all coins</a>' if home and rows else '<a href="@/launch/">Launch a coin</a>'
    body='<p>No coins have launched through BurnOne yet.</p>'
    if rows:
        body='<table><thead><tr><th>Project</th><th>Symbol</th><th>Mint</th><th>Launch slot</th></tr></thead><tbody>'+''.join(rows[:6] if home else rows)+'</tbody></table>'
    return f'<section id="launches"><div class="heading"><h2>{heading}</h2>{action}</div>{body}</section>'
guide="""<section><div class="heading"><h2>How it works</h2><a href="@/rules/">Read the rules</a></div>
<p class="sub">The proposed strategy for new coins. Mainnet execution is not active.</p>
<ol class="steps">
<li><b>Collect creator fees.</b><span>Trades generate fees in SOL. The proposed split sends 80% to the coin’s own reserve and 20% to the protocol reserve.</span></li>
<li><b>Buy on the way down.</b><span>Each drawdown sets a budget for a buyback. A deeper drawdown unlocks a larger share of the remaining SOL.</span></li>
<li><b>Burn on recovery.</b><span>When the price recovers, the plan retires tokens from the buyback wallet in stages. The remaining supply sets a new dollar target.</span></li>
<li><b>Check the result.</b><span>Compare the supply before and after a burn. Holders keep the same number of tokens and own a larger fraction of the remaining supply.</span></li>
</ol></section>"""
bill="""<aside class="billbox"><div class="banknote" id="note"></div><div class="serial"><span id="serial">1,000,000,000</span> <span>ORIGINAL SUPPLY</span></div></aside>"""
lab="""<div class="lab">
<div class="readout"><div><small>Valuation at $1 <span class="model-tag">/ Supply model</span></small><strong id="target" aria-live="polite">$750,000,000</strong></div><div class="tabs" id="presets" aria-label="Burned supply"><button data-burn="0">0%</button><button data-burn="25" aria-pressed="true">25%</button><button data-burn="50">50%</button><button data-burn="90">90%</button></div></div>
<div class="plot" id="plot"></div>
<div class="inline control"><label for="burn">Supply burned <output id="burn-val">25%</output></label><button class="text" id="reset">Reset</button></div>
<input type="range" class="slider" id="burn" min="0" max="99.9" step=".1" value="25" aria-label="Supply burned">
<div class="facts" id="numbers"><div><small>Tokens left</small><b id="left"></b></div><div><small>Implied price</small><b id="price"></b></div><div><small id="gap-label">Gap to $1</small><b id="gap"></b></div></div>
<div class="assume"><label for="valuation">Fixed valuation</label><div><span>$</span><input id="valuation" inputmode="decimal" value="250,000,000" maxlength="21"></div><button id="cross" class="plain">Find $1 point</button></div>
<p id="model-msg" role="status">Illustration only. Change the valuation or drag the slider. A burn cannot guarantee a higher price.</p></div>"""
page('','BurnOne · The $1 Experiment',"""
<section class="hero tracking"><div class="left">
<h1>Can a coin burn<br>its way to <em>$1?</em></h1>
<p class="intro">Two curves. One experiment. Can buybacks and burns bring them together at one dollar?</p>
<div class="linkbar"><a href="launch/">Launch a coin</a><a href="coins/">Explore coins</a><a href="rules/">How it works</a></div>
"""+market+launch_list(True)+finder+guide+"""
<section class="row"><div><h2>Check a burn.</h2><p>A transfer and a burn are different. Verify the mint, amount and authority in a finalized Solana transaction.</p></div><div><a href="proof/">Verify a burn on Solana</a><p>Only a successful burn reduces supply. A burn alone cannot prove a price change.</p><a href="history/">View project activity</a></div></section>""",module="market")
page('coins/','Coins',"""<section class="lead"><h1>Coins</h1><p>Browse coins launched through BurnOne or check a Solana mint.</p></section>"""+launch_list()+finder+"""
<section><div class="heading"><h2>Your watchlist</h2><div class="tabs" id="sort"><button data-by="price" aria-pressed="true">Price</button><button data-by="value">Valuation</button><button data-by="supply">Supply</button></div></div>
<p>Saved only in this browser. Add a coin from its comparison page.</p><div id="watch"></div></section>
""",'Coins')
page('coin/','Coin comparison',"""<section class="lead"><a href="@/coins/">All coins</a><h1 id="title">Coin comparison</h1><p class="hash" id="address"></p><div class="linkbar" id="tools"></div></section>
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
<p class="sub">The orange line tracks the valuation at $1. The black line holds the valuation you enter constant. If they cross, the implied price is $1. This is a mathematical scenario, not a forecast.</p>
<ol class="steps"><li><b>Start with 1 billion.</b><span>At a fixed $250 million valuation, one token is worth $0.25.</span></li>
<li><b>Retire half.</b><span>With 500 million tokens left, that same valuation implies $0.50 per token.</span></li>
<li><b>Retire three quarters.</b><span>With 250 million left, a $250 million valuation implies $1. The market can also reprice the token downward.</span></li></ol>"""+lab+"""</section>"""+guide.replace('<a href="@/rules/">Read the rules</a>','<a href="@/launch/">Launch a coin</a>')+"""
<section><h2>Follow one SOL.</h2><p class="sub">Try a creator fee amount to see how the proposed budget changes across four dips. This calculation assumes no deposits between dips and excludes network fees.</p>
<div class="line"><input id="budget" aria-label="Creator fees in SOL" inputmode="decimal" value="1" maxlength="18"><button id="budget-reset">Reset to 1 SOL</button></div><div id="fee-model" aria-live="polite"></div>
</section>
<section><h2>Proposed execution rules</h2><ol class="steps">
<li><b>Buyback budget</b><span>Track the highest observed price in the current cycle. On the first crossing of 10%, 20%, 30% and 40% below that high, budget the same percentage of the remaining spendable SOL. Leave network costs aside. A threshold can fire only once per cycle.</span></li>
<li><b>Recovery</b><span>Measure the rebound from the lowest observed price back toward the reference high. At halfway, burn half the acquired inventory. At the previous high, retire the balance. Do not sell the inventory.</span></li>
<li><b>Reset</b><span>After a full recovery, start tracking a fresh high. A deeper low resets the recovery distance, without repeating a completed burn or buy tier. No fees means no new funding.</span></li>
<li><b>What is live?</b><span>The test token chart, public token lookups, supply calculator and transaction checks are available. Launches, fee routing and automated orders are not enabled. The official ticker is $BURNONE. Its contract address has not been announced. The test token shown on the homepage is a separate asset.</span></li>
<li><b>What is outside the model?</b><span>Market depth, slippage, holder behavior, future issuance and liquidity withdrawals. Reducing supply does not create demand. A token can lose its entire value.</span></li>
</ol></section><section class="row"><h2 id="cap-method">The $1 crossing</h2><div>For each sample, we read total outstanding supply from a finalized Solana mint account. The black line multiplies that supply by the latest recent Jupiter close or a timestamped GeckoTerminal swap. If there is no recent trade, a DEX Screener quote observed near the block time is marked as a quote. The orange line multiplies the same supply by $1. This total-supply valuation can differ from circulating market cap. Both lines use one continuous USD scale. Log shows each power of ten. Linear shows equal dollar intervals starting at zero. Both lines meet only when the price is $1.<p>For the selected test mint, the creation transaction shows that minting was disabled. We take the earliest finalized supply reading and add back confirmed burns after each earlier candle close. These are lower bounds because some burns may be missing. We multiply that supply by the historical USD close for the black line and by $1 for the orange line. Open Source on an earlier point for the signed transaction IDs.</p><p>Between identical supply readings we can also use completed market candles. The last point always uses a direct observation. A gap longer than 30 minutes or one full candle, whichever is longer, breaks the line. The price divided by $1 is the fraction of the target, even when supply is uncertain.</p></div></section>
<section class="row"><h2>Price and trade markers</h2><div>Price bars use Jupiter or GeckoTerminal in UTC. The latest matched quote sets the current price when available. DEX Screener provides pool details and volume. The chart highlights a selection of larger swaps from the indexed pool. Dots sit on the corresponding candle close. Select one for the actual execution price and transaction. These are public trades, not orders from BurnOne.<p>Horizontal levels mark 10%, 20%, 30% and 40% below the selected range high when visible. They do not represent executed orders. The project has no verified burns or buybacks yet.</p></div></section>""",'Rules','rules')
page("launch/","Launch plan","""<section class="hero launch"><div><h1>Plan a coin’s path to <em>$1.</em></h1>
<p class="intro">Prepare a launch with one billion tokens. Review the fee split and save your plan locally.</p>
<form id="plan" novalidate>
<div class="who"><button type="button" id="pick"><span>Choose image</span><img id="picture" alt="Token artwork" hidden></button><input type="file" id="file" hidden accept="image/png,image/jpeg,image/gif,image/webp">
<div><label>Name<input id="name" maxlength="24" autocomplete="off"></label><label>Ticker<input id="symbol" maxlength="10" autocomplete="off"></label></div></div>
<label>Description <small>Optional</small><textarea id="description" maxlength="200" rows="3"></textarea></label>
<div class="two"><label>X link <small>Optional</small><input type="url" id="social" placeholder="https://x.com/"></label><label>First buy in SOL <small>Optional</small><input id="first" inputmode="decimal" placeholder="0"></label></div>
<div class="bill"><div>Planned reserve <strong>0.01 SOL</strong></div><div>Your first buy <strong id="buy">0 SOL</strong></div><div>Total before network and creation fees <strong id="cost">0.01 SOL</strong></div></div>
<button>Review launch plan</button><p id="plan-msg" role="status"></p></form>
<p class="sub">Planning only. No wallet request, payment or token issuance. Artwork stays on your device.</p></div>"""+bill+"""</section>
<section><h2>Where creator fees would go</h2><div class="split"><div>80%</div><div>20%</div></div><div class="two"><div><b>Coin reserve</b><p>Buy back this coin on drawdowns and retire inventory during recoveries.</p></div><div><b>Protocol reserve</b><p>Fund the protocol’s own strategy. The proposed split leaves no direct creator payout.</p></div></div></section>"""+guide+"""
<dialog id="review"><h2>Launch plan</h2><div id="review-data"></div><p>This export is a local draft. It does not create a token or configure fees on-chain.</p><div class="linkbar"><button id="download">Export JSON</button><button id="back" class="plain">Edit plan</button></div></dialog>""","Launch","launch")
page('history/','Activity',"""
<section class="lead"><h1>Activity</h1><p>Launches, creator fees, buybacks and burns on BurnOne.</p></section>
<section class="row"><div><h2>No transactions yet.</h2><p>BurnOne has not issued a token or executed a buyback. The test market on the homepage is excluded from project activity.</p></div>
<div><a href="@/coins/">View project launches</a><p>Checking a token, saving it to a watchlist or exporting a launch plan does not create a public record.</p></div></section>
<section><h2>What counts as evidence?</h2><ol class="steps">
<li><b>Launch</b><span>A successful creation transaction identifies the mint and its initial supply.</span></li>
<li><b>Creator fees</b><span>Confirmed transfers must link the fee source to a project reserve. An unrelated deposit does not count.</span></li>
<li><b>Buyback</b><span>The transaction must show a reserve spending SOL and receiving tokens of the correct mint.</span></li>
<li><b>Burn</b><span>A successful burn instruction must destroy tokens for that mint from a verified project account.</span></li>
</ol><div class="linkbar"><a href="@/proof/">Check a burn</a><a href="@/rules/">Read the method</a></div></section>""",'Activity')
