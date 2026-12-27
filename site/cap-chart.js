import { observation, limits, at, historyPoints, coverage, gapChange, matchedCloses } from './capital.mjs?v=bo18'
import { $, rpc, request, supplyInfo } from './common.js?v=bo7'
let mint = '',
  epoch = 0
// Restore the same empty plot after a mint is cleared, even after live SVG rendering.
const emptyFrame=document.querySelector('.empty-plot').cloneNode(true)
const offsets={ '1h':['1h','45m','30m','15m'], '6h':['6h','4.5h','3h','1.5h'],
  '24h':['24h','18h','12h','6h'], '7d':['7d','5.25d','3.5d','1.75d'] }
export function emptyPlot(el,key) {
  const frame=el.querySelector('.empty-plot')||emptyFrame.cloneNode(true)
  if(!frame.parentNode)el.replaceChildren(frame)
  if(frame.dataset.period===key)return
  frame.dataset.period=key
  const ticks=frame.querySelectorAll('.plot-times span')
  offsets[key].forEach((v,i)=>ticks[i].textContent='−'+v)
}
const snapshots = new Map()
const closes=new Map()
let fixedMint=false, verifiedBurns=[], lastMinutes=0
async function recentCloses(generation){
  if(!fixedMint||!mint||time()-lastMinutes<90)return
  lastMinutes=time()
  try{
    const params=new URLSearchParams({interval:'1_MINUTE',baseAsset:'USD',candles:360,to:ymd(time())})
    const data=await request('https://datapi.jup.ag/v2/charts/'+mint+'?'+params)
    if(generation!==epoch||!Array.isArray(data.candles))return
    for(const bar of data.candles){
      const t=+bar.time,p=+bar.close
      if(Number.isSafeInteger(t)&&t%60===0&&t+60<=time()&&t>time()-86400&&Number.isFinite(p)&&p>0)closes.set(t+59,p)
    }
    for(const t of closes.keys())if(t<time()-8*86400)closes.delete(t)
    render()
  }catch{} // A failed quote source must not erase the confirmed history.
}
window.addEventListener('burnone:ledger',({detail})=>{
  if(!mint||detail.mint!==mint)return
  verifiedBurns=detail.rows.filter(r=>r.kind==='Burn')
  render()
})
function historyCloses(observed,start){
  const bars=new Map()
  if(series)for(const {t,v} of series.prices){
    const end=t+series.step-1
    if(end>=start)bars.set(end,{t:end,p:v,source:series.source,step:series.step})
  }
  for(const [t,p] of closes)if(t>=start)bars.set(t,{t,p,source:'Jupiter',step:60})
  return matchedCloses(observed,[...bars.values()].sort((a,b)=>a.t-b.t),verifiedBurns)
}
const root = 'https://raw.githubusercontent.com/cianmanrun/Ladder/market-data/observations.json'
const usd = (n) => '$' + n.toLocaleString('en-US', { notation: 'compact', maximumSignificantDigits: 4 })
const ymd = (t) => new Date(t * 1000).toISOString()
const ts = (t) => ymd(t).slice(5, 10).replace('-', '/') + ' ' + ymd(t).slice(11, 19)
const time = () => Math.floor(Date.now() / 1000)
const box = $('gauge')
let span = 86400,
  mode = 'log',
  coords = [],
  rows = [],
  focus = -1,
  lastRemote = 0
export async function readSample(market, address = mint) {
  const s = await supplyInfo(address)
  const t = await rpc('getBlockTime', [s.slot])
  if (!Number.isInteger(t) || Math.abs(time() - t) > 240) throw Error('Block time unavailable')
  const u =
    'https://datapi.jup.ag/v2/charts/' +
    address +
    '?' +
    new URLSearchParams({ interval: '1_SECOND', baseAsset: 'USD', candles: 10, to: ymd(t) })
  const q = await request(u).catch(() => null)
  const last = q?.candles
    ?.filter((c) => c.time < t && t - c.time <= 180 && c.close > 0)
    .sort((a, b) => b.time - a.time)[0]
  const row = [t, s.slot, s.raw.toString(), s.decimals]
  if (last) return observation([...row, last.time, +last.close])
  const pair = await market
  return pair ? observation([...row, pair.observedAt, +pair.priceUsd, 'dex']) : null
}
// A bonded SOL quote is a marginal estimate, never a completed trade or an OHLC candle.
export async function curveSample(address) {
  const sol='So11111111111111111111111111111111111111112'
  const {curveAddress,curveRatio}=await import('./wallet.js?v=bo13')
  const [r,fx]=await Promise.all([
    rpc('getMultipleAccounts',[[address,curveAddress(address)],{encoding:'jsonParsed',commitment:'finalized'}]),
    request('https://datapi.jup.ag/v2/charts/'+sol+'?'+new URLSearchParams({interval:'1_SECOND',baseAsset:'USD',candles:60,to:ymd(time())}))
  ])
  const [account,curve]=r.value
  const info=account?.data?.parsed?.info
  if(!info||account.data.parsed.type!=='mint'||info.decimals!==6)return null
  const ratio=curveRatio(curve)
  if(!ratio)return null
  const t=await rpc('getBlockTime',[r.context.slot])
  if(!Number.isInteger(t)||Math.abs(time()-t)>90)return null
  const usd=fx?.candles?.filter(c=>c.time<t&&t-c.time<=60&&c.close>0).sort((a,b)=>b.time-a.time)[0]
  if(!usd)return null
  return observation([t,r.context.slot,info.supply,6,usd.time,ratio*Number(usd.close),'curve'])
}
export let cachedPool = null
async function fetchRows(url, generation = epoch) {
  try {
    const feed = await request(url, { cache: 'no-cache' })
    if (generation !== epoch || feed.mint !== mint || !Array.isArray(feed.rows)) return
    if (
      Array.isArray(feed.market?.swaps) &&
      Number.isSafeInteger(feed.market.asOf) &&
      feed.market.asOf <= time() + 60 &&
      (!cachedPool || cachedPool.asOf < feed.market.asOf)
    ) {
      cachedPool = feed.market
      window.dispatchEvent(new Event('pool-snapshot'))
    }
    if(feed.fixedMint===true){
      fixedMint=true
      void recentCloses(generation)
      if(Array.isArray(feed.closes))for(const row of feed.closes.slice(-11520)){
        if(!Array.isArray(row))continue
        const [t,p]=row
        if(Number.isSafeInteger(t)&&t%60===0&&t+60<=time()&&Number.isFinite(p)&&p>0)closes.set(t+59,p)
      }
    }
    for (const row of feed.rows.slice(-5000)) {
      const sample = observation(row)
      if (sample && sample.t <= time() + 60) snapshots.set(sample.slot, sample)
    }
    render()
  } catch {}
}
let series = null,
  history = null
export function setPrices(key, prices, step, source) {
  series = { key, prices, step, source }
  if(source==='Jupiter'&&step===60)for(const {t,v} of prices)if(t+60<=time())closes.set(t+59,v)
  render()
}
export function setWindow(key, seconds) {
  if (series?.key !== key) series = null
  span = seconds
  $('cap-window').dataset.key = key.toUpperCase()
  render()
}
export function addSample(sample) {
  if (!mint) return render()
  if (sample) snapshots.set(sample.slot, sample)
  if(fixedMint)void recentCloses(epoch)
  if (time() - lastRemote > 300) {
    lastRemote = time()
    fetchRows(root + '?market=' + mint + '&v=' + Math.floor(time() / 300))
  }
  for (const [slot, v] of snapshots) if (v.t < time() - 8 * 86400) snapshots.delete(slot)
  render()
}
const durationLabel = (t, u) =>
  ymd(t).slice(0, 10) === ymd(u).slice(0, 10) ? ymd(t).slice(11, 16) : ts(t).slice(0, -3)
function details(i) {
  const o = rows[i]
  if (!o) return
  const active = focus >= 0
  const fmt = (v) => v.toLocaleString('en-US', { maximumSignificantDigits: 4 })
  $('progress').textContent = fmt((o.actual / o.target) * 100) + '%'
  $('multiple').textContent = o.actual >= o.target ? 'Reached' : fmt(o.target / o.actual) + '×'
  $('cap-now').textContent = usd(o.actual)
  $('cap-one').textContent = usd(o.target)
  $('cap-time').title =
    'Price ' +
    o.p +
    ' USD · Supply ' +
    o.supply.toLocaleString('en-US', { maximumFractionDigits: 9 }) +
    (o.source === 'curve' ? ' · Pump curve estimate, SOL/USD at ' : o.source === 'dex'
      ? ' · DEX Screener quote read '
      : o.source === 'gecko'
        ? ' · GeckoTerminal swap '
        : ' · Jupiter close ') +
    ts(o.trade) +
    ' UTC'
  $('cap-now').title = '$' + o.actual.toLocaleString('en-US')
  $('cap-one').title = '$' + o.target.toLocaleString('en-US')
  $('cap-time').textContent =
    ts(o.t) +
    ' UTC' +
    (o.source === 'curve' ? ' · Pump curve estimate' : o.source === 'dex' ? ' · DEX quote' : '') +
    (!active && time() - o.t > 240 ? ' · Delayed' : '')
  $('cap-slot').hidden = false
  $('cap-slot').href = 'https://solscan.io/block/' + o.slot
  $('cap-slot').textContent = 'Slot ' + o.slot

  if (o.anchor) {
    $('cap-time').textContent = ts(o.t) + ' UTC · ' + (o.bound ? 'Lower bound' : 'Close')
    $('cap-time').title =
      o.source +
      ' close $' +
      o.p +
      ' · ' +
      (o.bound ? 'Minimum supply ' : 'Supply ') +
      o.supply.toLocaleString('en-US') +
      ' · Reference slot ' +
      o.anchor
    $('cap-slot').textContent = 'Source'
    $('cap-slot').href = o.reconstructed?'https://solscan.io/block/'+o.anchor:'./burn-history.json'
    if(o.reconstructed)$('cap-slot').textContent='Supply slot '+o.anchor
  }
  const change = gapChange(rows[0], o)
  const gap =
    o.actual === o.target
      ? 'At $1'
      : o.actual > o.target
        ? usd(o.actual - o.target) + ' above target'
        : usd(o.target - o.actual) + ' to $1'
  const trend =
    i === 0
      ? active
        ? 'First sample'
        : ''
      : Math.abs(change) < 0.005
        ? 'Gap unchanged'
        : (change > 0 ? 'Narrowed by ' : 'Widened by ') + usd(Math.abs(change))
  $('next-level').textContent = [
    o.bound ? 'Lower bound · ' + gap : gap,
    rows[0].bound || o.bound ? '' : trend ? trend + (i ? ' since ' + durationLabel(rows[0].t, o.t) + ' UTC' : '') : '',
  ]
    .filter(Boolean)
    .join(' · ')
  $('next-level').hidden = !$('next-level').textContent
  const x = coords[i]
  $('cap-probe').innerHTML = active
    ? ['actual', 'target']
        .map(
          (k) =>
            '<circle cx="' +
            x +
            '" cy="' +
            o[k + 'Y'] +
            '" r="5" fill="' +
            (k === 'target' ? 'var(--chart-accent, #e85211)' : 'var(--chart-ink, #111)') +
            '" stroke="var(--surface, white)"/>',
        )
        .join('')
    : ''
}
function render() {
  if (!mint) {
    const key=($('cap-window').dataset.key||'24H').toLowerCase()
    emptyPlot(box,key)
    $('axis-note').textContent='Both lines use the same on-chain supply.'
    $('cap-window').textContent=key.toUpperCase()+' · USD'
    $('cap-window').removeAttribute('title')
    for(const id of ['cap-now','cap-one','progress','multiple']) $(id).textContent='TBA'
    $('cap-time').textContent='Awaiting the official mint'
    $('cap-slot').hidden=true
    $('next-level').textContent=''
    return
  }
  const w = box.clientWidth,
    h = box.clientHeight
  if (!w || !h) return
  const start = time() - span
  const prior = rows[focus]
  const observed = [...snapshots.values()].sort((a, b) => a.t - b.t || a.slot - b.slot)
  const past = fixedMint ? historyCloses(observed,start) : series ? historyPoints(observed, series.prices, series.step, series.source, history) : []
  rows = [...observed, ...past].filter((r) => r.t >= start).sort((a, b) => a.t - b.t || a.slot - b.slot)
  const duration = rows.length > 1 ? rows.at(-1).t - rows[0].t : 0
  $('cap-window').textContent =
    rows.length > 1
      ? coverage(duration) + ' · ' + rows.length + ' samples'
      : rows.length === 1
        ? '1 sample · Waiting for next'
        : 'No samples'
  $('cap-window').title =
    'Actual data coverage within the ' + ($('cap-window').dataset.key || '24H') + ' window'
  if (!rows.length) {
    focus = -1
    box.textContent = 'Waiting for matched supply and price data.'
    for (const id of ['cap-now', 'cap-one', 'progress', 'multiple']) $(id).textContent = 'Unavailable'
    $('cap-time').textContent = 'No recent samples'
    $('cap-slot').hidden = true
    $('next-level').textContent = ''
    $('axis-note').textContent = 'Both lines use the same on-chain supply.'
    return
  }
  const left = 6,
    right = w - 73,
    top = 14,
    bottom = h - 28
  const log = mode === 'log'
  const bounds = limits(rows, log)
  const note = log ? 'Each tick is 10× the previous value.' : 'Equal USD intervals from zero.'
  $('axis-note').textContent =
    note + (rows.some(r=>r.bound) ? ' Historical supply uses verified lower bounds.' : '')
  const t0 = rows[0].t
  coords = rows.map((r) => (duration === 0 ? right : left + ((right - left) * (r.t - t0)) / duration))
  const y = (v) => bottom - at(v, bounds, log) * (bottom - top)
  const text = (x, y, label, anchor = 'end', size = 11, color = 'var(--chart-dim, #666)', weight = 400) =>
    '<text x="' +
    x +
    '" y="' +
    y +
    '" text-anchor="' +
    anchor +
    '" font-size="' +
    size +
    '" fill="' +
    color +
    '" font-weight="' +
    weight +
    '">' +
    label +
    '</text>'
  const tickLabel = (v, label) => text(w - 1, v + 4, label)
  let svg = ''
  if (log) {
    const decades = Math.round(Math.log10(bounds.max / bounds.min))
    for (let i = 0; i <= decades; i++) {
      const v = bounds.max / 10 ** i
      svg += tickLabel(y(v), usd(v))
    }
  } else {
    for (let i = 0; i <= 5; i++) {
      const v = (bounds.max * i) / 5
      svg += tickLabel(y(v), usd(v))
    }
  }
  const dateLabel = (t) => {
    const stamp = ymd(t)
    return duration >= 86400
      ? stamp.slice(5, 10).replace('-', '/') + ' ' + stamp.slice(11, 13) + 'h'
      : stamp.slice(11, duration < 150 ? 19 : 16)
  }
  for (let i = 0; i <= 2; i++) {
    if (!duration && i !== 2) continue
    const stamp = dateLabel(t0 + (i * duration) / 2),
      x = left + (i * (right - left)) / 2
    svg += text(x, bottom + 20, stamp, ['start', 'middle', 'end'][i])
  }
  const disconnected = (i) =>
    !i || rows[i].t - rows[i - 1].t > Math.max(1800, rows[i].step || 0, rows[i - 1].step || 0)
  const sparse=rows.some((_,i)=>i>0&&disconnected(i))
  if(sparse)$('axis-note').textContent+=' Dashed spans connect separated readings.'
  for (const key of ['target', 'actual']) {
    const color = key === 'target' ? 'var(--chart-accent, #ef5614)' : 'var(--chart-ink, #0d0d0d)'
    let d = '',
      dots = ''
    rows.forEach((r, i) => {
      const v = y(r[key]),
        x = coords[i]
      r[key + 'Y'] = v
      const cut = disconnected(i)
      d += (cut ? 'M' : 'L') + x.toFixed(4) + ' ' + v.toFixed(7)
      if(i&&cut)svg+='<path d="M'+coords[i-1]+' '+rows[i-1][key+'Y']+' L'+x+' '+v+'" fill="none" stroke="'+color+'" stroke-width="1.6" stroke-dasharray="5 5"/>'
      const isolated = cut && (i === rows.length - 1 || disconnected(i + 1))
      if (isolated) dots += '<circle cx="' + x + '" cy="' + v + '" fill="' + color + '" r="2.5"/>'
    })
    const attr = 'data-cap="' + key + '"'
    svg +=
      '<path ' +
      attr +
      ' d="' +
      d +
      '" fill="none" stroke="' +
      color +
      '" stroke-width="' +
      2.2 +
      '" stroke-linecap="round" stroke-linejoin="round"/>' +
      dots
  }
  box.innerHTML =
    '<svg width="100%" height="100%" role="img" aria-label="Both capitalizations on a shared ' +
    (log ? 'logarithmic' : 'linear') +
    ' USD scale. ' +
    rows.length +
    ' observations." data-baseline="' +
    bottom +
    '" data-scale="' +
    mode +
    '">' +
    svg +
    '<g id="cap-probe"></g></svg>'
  focus = prior ? rows.findIndex((r) => r.slot === prior.slot && r.t === prior.t) : -1
  details(focus >= 0 ? focus : rows.length - 1)
}
function inspect(i) {
  if (rows.length) {
    focus = i
    details(i < 0 ? rows.length - 1 : i)
  }
}
box.onpointermove = (e) => {
  if (!rows.length) return
  const x = e.clientX - box.getBoundingClientRect().left
  inspect(coords.reduce((best, v, i) => (Math.abs(v - x) < Math.abs(coords[best] - x) ? i : best), 0))
}
box.onpointerdown = box.onpointermove
box.onpointerleave = (e) => {
  if (e.pointerType !== 'touch') inspect(-1)
}
box.onblur = () => inspect(-1)
document.addEventListener('pointerdown', (e) => {
  if (focus >= 0 && !box.contains(e.target)) inspect(-1)
})
box.onkeydown = (e) => {
  if (e.key === 'Escape') inspect(-1)
  if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault()
    inspect(
      Math.max(
        0,
        Math.min(rows.length - 1, (focus < 0 ? rows.length - 1 : focus) + (e.key === 'ArrowRight' ? 1 : -1)),
      ),
    )
  }
}
$('cap-mode').onclick = (e) => {
  if (!e.target.dataset.scale) return
  mode = e.target.dataset.scale
  for (const b of $('cap-mode').children) b.setAttribute('aria-pressed', b === e.target)
  render()
}
new ResizeObserver(render).observe(box)
export function resetCap(address, archived) {
  mint = address
  const generation = ++epoch
  snapshots.clear()
  fixedMint=false
  lastMinutes=0
  verifiedBurns=[]
  closes.clear()
  if(address)fetchRows('./cap-seed.json?v=bo18',generation)
  lastRemote = 0
  series = history = cachedPool = null
  focus = -1
  coords = []
  rows = []
  $('gauge').dataset.mint = mint
  $('cap-slot').textContent = ''
  $('cap-slot').removeAttribute('href')
  for (const id of ['cap-time', 'cap-now', 'cap-one']) $(id).removeAttribute('title')
  if (archived) {
    request('./burn-history.json?mint=' + mint)
      .then((h) => {
        if (generation === epoch && h.mint === mint) {
          history = h
          render()
        }
      })
      .catch(() => {})
    fetchRows('./observations.json?mint=' + mint)
  }
  addSample(null)
}
