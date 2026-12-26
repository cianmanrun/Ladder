"""Build the static One Dollar site and independent historical research dataset."""
from pathlib import Path
import json, html, csv, shutil, re
from datetime import datetime,timezone
root=Path(__file__).resolve().parents[1]
site=root/'site'
old=root/'archive/previous/site'
def write(name,data):
    p=site/name
    p.parent.mkdir(exist_ok=True,parents=True)
    p.write_text(data,encoding="utf8",newline="\n")
def read(p):return json.loads(p.read_bytes())
def js(x):return json.dumps(x,ensure_ascii=False,separators=(',',':'))
def page(path,title,body,active='',module=''):
    p='../'*path.count('/') or './'
    header=''.join(f'<a href="{p}{href}"'+(' aria-current="page"' if active==label else '')+f'>{label}</a>' for label,href in [('Launch','launch/'),('Coins','coins/'),('Activity','history/'),('Proof','proof/'),('Rules','rules/')])
    write(path+'index.html',f"""<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data: blob:; connect-src 'self' https://solana-rpc.publicnode.com https://api.mainnet-beta.solana.com https://api.dexscreener.com; object-src 'none'; base-uri 'none'; form-action 'none'">
<title>{html.escape(title)} · One Dollar</title>
<meta name="description" content="The One Dollar Experiment. Explore how token supply changes the valuation at $1, compare Solana tokens and check burns on-chain.">
<meta name="theme-color" content="#ffffff">
<link rel="icon" href="{p}img/mark.svg"><link rel="preload" as="font" type="font/woff2" crossorigin href="{p}fonts/geist.woff2">
<link rel="stylesheet" href="{p}style.css?v=od1"></head>
<body data-root="{p}"><header class="top wrap"><a class="logo" href="{p}"><img src="{p}img/mark.svg" alt="" width="32" height="32">One Dollar</a>
<nav id="nav" aria-label="Main">{header}</nav><div class="actions"><a id="share-x" href="https://x.com/intent/post?url=https%3A%2F%2Fcianmanrun.github.io%2FLadder%2F" target="_blank" rel="noopener noreferrer" title="Share this page on X" aria-label="Share this page on X"><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M18.9 2H22l-7.1 8.1L23.2 22h-6.5l-5.1-7.3L5.2 22H2.1L10 12.9 2 2h6.7l4.7 6.4zM17.8 20h1.8L7.7 3.9h-2z"/></svg></a><span class="ca" title="No official token has been issued">CA <b>TBA</b></span>
<a class="primary" href="{p}#find">Check a coin</a><button aria-label="Toggle navigation" id="menu" aria-controls="nav" aria-expanded="false"><i></i><i></i></button></div></header>
<main class="wrap">{body.replace('@/',p)}</main>
<footer class="wrap"><span>The One Dollar Experiment</span><div><a href="{p}rules/">Method</a><a href="{p}proof/">Verify</a><a href="https://github.com/cianmanrun/Ladder" target="_blank" rel="noopener">GitHub</a></div></footer>
<script type="module" src="{p}common.js?v=od1"></script>
{f'<script type="module" src="{p}{module}.js?v=od1"></script>' if module else ''}
</body></html>""")

def form(name,placeholder,button):
    return f'<form id="{name}" class="line"><input required maxlength="96" autocomplete="off" aria-label="{placeholder}" placeholder="{placeholder}" spellcheck="false"><button>{button}</button></form><p class="status" role="status" id="{name}-status"></p>'
finder=f"""<section id="find" class="row"><div><h2>How far is your coin from $1?</h2><p>Compare a Solana token using its current supply and market price.</p></div>
<div>{form('lookup','Paste a Solana mint address','Check coin')}<div class="quick">Try a reference coin <a href="@/coin/?mint=4MXBHE2wsq96Yb8AWfTALkBnj61SrU69dKJQFNm5pump">Ladder</a> <a href="@/coin/?mint=2ZUbDGJjArf54GXN1kNE5NYGSAmWNPezu6oFsFWbRdTT">Rung</a></div></div></section>"""
watch="""<section><div class="heading"><h2>Coins you follow</h2><a href="@/coins/">View coins</a></div><div id="watch" aria-live="polite"></div></section>"""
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
page('','The One Dollar Experiment',"""
<section class="hero"><div class="left">
<h1>Can a coin burn<br>its way to <em>$1?</em></h1>
<p class="intro">One billion tokens. One dollar each. What if creator fees funded buybacks during dips and those tokens were burned on recovery?</p>
<div class="linkbar"><a href="launch/">Plan a launch</a><a href="coins/">Explore coins</a><a href="rules/">How it works</a></div>
"""+lab+'</div>'+bill+'</section>'+finder+watch+guide+"""
<section class="row"><div><h2>Follow the evidence.</h2><p>Inspect real buys, burns and fee transfers from a separate Solana project.</p></div><div><a href="history/">Browse historical records</a><p>One Dollar has no official mint yet. Historical records are labeled by source.</p><a href="proof/">Verify a burn on Solana</a></div></section>""",module="lab")
page('coins/','Coins',"""<section class="lead"><h1>Coins</h1><p>Compare what one dollar per token would mean for different supplies.</p></section>"""+finder+"""
<section><div class="heading"><h2>Your watchlist</h2><div class="tabs" id="sort"><button data-by="price" aria-pressed="true">Price</button><button data-by="value">Valuation</button><button data-by="supply">Supply</button></div></div>
<p>Saved only in this browser. Add a coin from its comparison page.</p><div id="watch"></div></section>
<section class="row"><div><h2>Protocol launches</h2><p>No tokens have been issued through One Dollar.</p></div><div><a href="@/launch/">Prepare a coin</a><p>Review the proposed rules and export a launch plan.</p></div></section>
<section><div class="heading"><h2>Historical comparisons</h2><a href="@/history/">Activity</a></div><p>Independent Ladder data · 26 Dec 2026 UTC</p>
<div class="tabs order" id="ref-sort"><button data-by="cap" aria-pressed="true">Highest valuation</button><button data-by="born">Newest</button><button data-by="burned">Most burned</button></div><div id="references"></div></section>""",'Coins','records')
page('coin/','Coin comparison',"""<section class="lead"><a href="@/coins/">All coins</a><h1 id="title">Coin comparison</h1><p class="hash" id="address"></p><div class="linkbar" id="tools"></div></section>
<section id="current"><h2>One dollar per token</h2><div id="result" role="status">Reading supply and price…</div></section>
<section class="row"><div><h2>Your share</h2><p>Check a public wallet’s balance across token accounts. No connection or signature.</p></div><div>"""+form("balance","Solana wallet address","Check my share")+"""<div id="share"></div><div id="impact" hidden><label for="retire">Hypothetical supply burn <output id="pct">10%</output></label><input class="slider" id="retire" type="range" min="0" max="99" value="10"><div id="change"></div><p>Assumes your balance stays fixed and all retired tokens come from other accounts.</p></div></div></section>
<section><h2>Supply and price</h2><p class="sub">We multiply the USD price by the full on-chain supply. This may differ from a circulating market cap. Liquidity, fees and changes in demand affect the price you can trade at.</p></section>"""+finder,"Coins","coin")
page('proof/','Proof',"""<section class="lead"><h1>Verify a burn.</h1><p>Look up a finalized Solana transaction. Check exactly which mint was burned, how much was destroyed and which address authorized it.</p></section>
<section><h2>Transaction signature</h2>"""+form('verify','Paste a Solana transaction signature','Verify burn')+"""<div class="linkbar"><button class="text" id="sample">Try a recorded burn</button><a href="@/history/">Browse records</a></div><div id="proof"></div></section>
<section><h2>What counts as a burn?</h2><ol class="steps"><li><b>Successful settlement</b><span>The transaction must be finalized on Solana and have no execution error.</span></li>
<li><b>Token program instruction</b><span>We inspect the outer and inner instructions for parsed Burn or BurnChecked calls from SPL Token or Token-2022. Sending tokens to an inaccessible address does not qualify.</span></li>
<li><b>Attribution</b><span>A valid burn confirms the action and mint. It does not identify the strategy behind it. Use the explorer link to inspect all instructions.</span></li></ol></section>""","Proof","proof")

page("rules/","Rules","""<section class="lead"><h1>What changes at $1?</h1><p>A dollar is a price per token. The total valuation at that price is simply the number of tokens left multiplied by one dollar.</p></section>
<section><h2>Two lines, one crossing.</h2>
<div class="formula">Price = total valuation ÷ outstanding supply</div>
<p class="sub">The orange line tracks the valuation at $1. The black line holds the valuation you enter constant. If they cross, the implied price is $1. This is a mathematical scenario, not a forecast.</p>
<ol class="steps"><li><b>Start with 1 billion.</b><span>At a fixed $250 million valuation, one token is worth $0.25.</span></li>
<li><b>Retire half.</b><span>With 500 million tokens left, that same valuation implies $0.50 per token.</span></li>
<li><b>Retire three quarters.</b><span>With 250 million left, a $250 million valuation implies $1. The market can also reprice the token downward.</span></li></ol><a href="@/#plot">Try the calculation</a></section>"""+guide.replace('<a href="@/rules/">Read the rules</a>','<a href="@/launch/">Plan a launch</a>')+"""
<section><h2>Follow one SOL.</h2><p class="sub">Try a creator fee amount to see how the proposed budget changes across four dips. This calculation assumes no deposits between dips and excludes network fees.</p>
<div class="line"><input id="budget" aria-label="Creator fees in SOL" inputmode="decimal" value="1" maxlength="18"><button id="budget-reset">Reset to 1 SOL</button></div><div id="fee-model" aria-live="polite"></div>
</section>
<section><h2>Proposed execution rules</h2><ol class="steps">
<li><b>Buyback budget</b><span>Track the highest observed price in the current cycle. On the first crossing of 10%, 20%, 30% and 40% below that high, budget the same percentage of the remaining spendable SOL. Leave network costs aside. A threshold can fire only once per cycle.</span></li>
<li><b>Recovery</b><span>Measure the rebound from the lowest observed price back toward the reference high. At halfway, burn half the acquired inventory. At the previous high, retire the balance. Do not sell the inventory.</span></li>
<li><b>Reset</b><span>After a full recovery, start tracking a fresh high. A deeper low resets the recovery distance, without repeating a completed burn or buy tier. No fees means no new funding.</span></li>
<li><b>What is live?</b><span>The model, public token lookups, transaction checks and historical replay work today. Launches, fee routing and automated orders are not enabled. No official contract or social account has been announced here.</span></li>
<li><b>What is outside the model?</b><span>Market depth, slippage, holder behavior, future issuance and liquidity withdrawals. Reducing supply does not create demand. A token can lose its entire value.</span></li>
</ol></section><section class="row"><h2>Data sources</h2><div>Solana RPC supplies token accounts, mint balances and finalized transactions. DEX Screener provides USD prices from indexed pairs. Historical examples come from the independent Ladder archive. <a href="@/history/">Inspect records</a>.</div></section>""",'Rules','rules')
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
<section class="lead"><h1>Activity</h1><p>No One Dollar transactions yet. Explore the independent reference data below to see how on-chain supply changes can be checked.</p></section>
<section><h2>Historical records</h2><p class="sub">Ladder · 26 Dec 2026 UTC. These transactions predate One Dollar and used different burn rules.</p>
<div id="reference-summary"></div><div id="references"></div></section>
<section><h2>Transaction explorer</h2><div class="filters"><select aria-label="Coin" id="token"></select><select aria-label="Event type" id="type"></select><input id="search" placeholder="Filter by signature or slot" aria-label="Filter by signature or slot"></div><div id="ledger"></div>
</section>""",'Activity','records')
data=[]
for i,record in enumerate(read(old/'transactions/summary.json')):
    mint=record['mint']
    src=old/'api'/('site.json' if i==0 else 'pad/coin/'+mint+'.json')
    d=read(src)
    c={k:d[k] for k in 'name symbol mint account cap now supply burned held ready buys burns fees toLadder born about cx sig best high spent'.split() if k in d}
    c.update(owner=record['owner'],pic=d.get('pic','').strip('/'),gas=.008 if i else .02)
    if not i:c.update(name='Ladder',symbol='LADDER',cx=d.get('x'))
    data.append(c)
    for interval in (['15m','1h','all'] if i else ['15m','1h','6h','24h','all']):
        chart=(old/'api'/('pad/line/'+mint if i else 'line')/(interval+'.json'))
        write(f'data/{mint}/{interval}.json',js(read(chart)))
    rows=[]
    with (site/'transactions'/(mint+'.csv')).open() as fh:
        for row in csv.DictReader(fh):
            rows.append([row['UTC'],row['slot'],row['signature'],row['event'],row['token_delta_millionths'],row['wallet_delta_lamports'],row['memo'],row['sent_to_ladder_lamports']])
    write(f'data/{mint}/events.json',js(rows))
    write(f'data/{mint}/state.json',js(d))
    page('c/'+mint+'/',c['name']+' historical record',"""
<section class="lead"><a href="@/history/">Historical records</a><div class="identity" id="identity"><h1>"""+html.escape(c["name"])+"""</h1></div>
<p class="sub">Independent Ladder archive · 26 Dec 2026 UTC. These buys and burns used the original project’s rules.</p><div class="linkbar" id="coin-links"></div></section>
<section><div class="heading"><h2>Historical market cap</h2><div class="tabs" id="ranges"></div></div>
<div id="market-chart"></div><div class="key"><span>● Buy</span><span>■ Burn</span><output id="point"></output></div><div id="metrics"></div>
</section><section><h2>Original strategy</h2><div id="strategy"></div><details><summary>Historical milestones</summary><div id="reached"></div></details></section>
<section id="trades"><h2>Transaction history</h2><div class="filters"><select id="type" aria-label="Event type"></select><input id="search" placeholder="Filter by signature or slot" aria-label="Filter by signature or slot"></div><div id="ledger"></div>
<a href="@/transactions/"""+mint+""".csv" download>Download CSV</a></section>
<section id="check"><h2>Check the accounts</h2><p>Compare the archived values with current Solana balances. Totals can change after capture.</p><div id="compare"></div><button id="ask">Ask Solana</button><p id="compare-status" role="status"></p></section>""","Activity","records")
write("data/coins.json",js(data))
