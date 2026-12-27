import boost from './boost-data.js'
import { onToken } from './official.js?v=bo13'
import { emptyPlot, resetCap, setWindow, setPrices, readSample, curveSample, addSample, cachedPool } from './cap-chart.js?v=bo21'
import { $, request, valid } from './common.js?v=bo7'
const panel = $('trading')
let mint = '',
  epoch = 0,
  isOfficial = false
const windows = {
  '1h': ['1_MINUTE', 60, 60, 'minute', 1],
  '6h': ['5_MINUTE', 72, 300, 'minute', 5],
  '24h': ['5_MINUTE', 288, 300, 'minute', 5],
  '7d': ['1_HOUR', 168, 3600, 'hour', 1],
}
const fmt = (n, d = 5) => n.toLocaleString('en-US', { maximumSignificantDigits: d })
const dollars = (n) => '$' + fmt(n)
const compact = (n) =>
  n == null || !Number.isFinite(+n)
    ? 'Unavailable'
    : (+n).toLocaleString('en-US', { notation: 'compact', maximumSignificantDigits: 4 })
const money = (n) => (compact(n) === 'Unavailable' ? 'Unavailable' : '$' + compact(n))
const date = (t) => new Date(t * 1000).toISOString()
const clock = (t) => date(t).slice(11, 16)
const smallDate = (t) => date(t).slice(5, 10).replace('-', '/')
const now = () => Math.floor(Date.now() / 1000)
let current = '24h',
  points = [],
  seq = 0,
  pair,
  price,
  xs = [],
  hover = -1,
  lastFetch = 0
const orange = 'var(--chart-accent, #e85211)'
function label(x, y, t, align = 'start', fill = 'var(--chart-dim, #666)', size = 12, weight = 400) {
  return (
    '<text x="' +
    x +
    '" y="' +
    y +
    '" text-anchor="' +
    align +
    '" font-size="' +
    size +
    '" fill="' +
    fill +
    '" font-weight="' +
    weight +
    '">' +
    t +
    '</text>'
  )
}
function line(x, y, end, b, color = 'var(--chart-grid, #ddd)', width = 1, dash = '') {
  return (
    '<path d="M' +
    x +
    ' ' +
    y +
    ' L' +
    end +
    ' ' +
    b +
    '" stroke="' +
    color +
    '" stroke-width="' +
    width +
    '" stroke-dasharray="' +
    dash +
    '"/>'
  )
}
function quote(n, first) {
  price = n
  $('last-price').textContent = dollars(n)
  $('delta').textContent = first
    ? (n >= first ? '+' : '−') + Math.abs((n / first - 1) * 100).toFixed(2) + '%'
    : ''
  $('shortcut').textContent = fmt(n * 100, 4) + '% of $1'
}
function leave() {
  hover = -1
  $('cursor').hidden = true
  const l = $('probe')
  if (l) l.setAttribute('visibility', 'hidden')
}
function inspect(i) {
  if (!points[i] || !xs[i]) return
  hover = i
  const [x, y] = xs[i],
    p = points[i],
    c = $('cursor')
  c.textContent = smallDate(p.t) + ' ' + clock(p.t) + ' UTC  ·  ' + dollars(p.v)
  c.hidden = false
  c.style.left = Math.max(0, Math.min(x - c.offsetWidth / 2, $('series').clientWidth - c.offsetWidth)) + 'px'
  c.style.top = (y < 58 ? y + 14 : y - 44) + 'px'
  const l = $('probe')
  l.innerHTML =
    line(x, 8, x, $('series').clientHeight - 27, 'var(--chart-rule, #888)', 1, '3 3') +
    '<circle cx="' +
    x +
    '" cy="' +
    y +
    '" r="4" fill="var(--chart-ink, #171717)" stroke="var(--surface, #fff)" stroke-width="1.5"/>'
  l.setAttribute('visibility', 'visible')
}
const actions = []
let trades = [],
  pool = '',
  loaded = 0,
  sorted = [],
  candles = false,
  showTrades = true,
  levels = true,
  tradeStatus = ''
let backed = false
function fromSnapshot() {
  if (!cachedPool || (pool && pool !== cachedPool.pool)) return
  const rows = cachedPool.swaps
    .slice(0, 800)
    .map(([t, buy, price, amount, sig]) => ({ t, buy, price, amount, sig }))
    .filter(
      (r) =>
        valid(r.sig, 64) &&
        Number.isFinite(r.t) &&
        Number.isFinite(r.price) &&
        r.price > 0 &&
        Number.isFinite(r.amount) &&
        r.amount > 0,
    )
  if (!rows.length) return
  trades = rows.sort((a, b) => b.amount - a.amount)
  backed = true
  tradeStatus = 'No recorded swaps in this range.'
  plot()
}
window.addEventListener('pool-snapshot', () => {
  if (!trades.length || backed) fromSnapshot()
})
async function loadTrades(p, generation = epoch) {
  if (!p) {
    if (trades.length) return
    if (cachedPool) {
      fromSnapshot()
      return
    }
    tradeStatus = 'Pool unavailable'
    plot()
    return
  }
  if (pool === p.pairAddress && now() - loaded < 58) return
  const url =
    'https://api.geckoterminal.com/api/v2/networks/solana/pools/' +
    p.pairAddress +
    '/trades?trade_volume_in_usd_greater_than='
  if (pool && pool !== p.pairAddress) {
    trades = []
    backed = false
  }
  pool = p.pairAddress
  if (!trades.length) fromSnapshot()
  loaded = now()
  const sets = await Promise.allSettled([request(url + '50'), request(url + '1000')])
  if (generation !== epoch || pool !== p.pairAddress) return
  const unique = new Map()
  for (const s of sets) {
    for (const entry of s.value?.data || []) {
      const a = entry.attributes
      if (!a || !valid(a.tx_hash, 64)) continue
      const buy = a.to_token_address === mint
      if (!buy && a.from_token_address !== mint) continue
      const price = Number(buy ? a.price_to_in_usd : a.price_from_in_usd)
      const t = Date.parse(a.block_timestamp) / 1000,
        amount = Number(a.volume_in_usd)
      if (Number.isFinite(price) && price > 0 && Number.isFinite(t) && Number.isFinite(amount) && amount > 0)
        unique.set(entry.id, { t, buy, price, amount, sig: a.tx_hash })
    }
  }
  if (unique.size === 0 && trades.length) {
    backed = true
    plot()
    return
  }
  backed = false
  trades = [...unique.values()].sort((a, b) => b.amount - a.amount)
  loaded = now()
  tradeStatus = sets.every((s) => s.status === 'rejected')
    ? 'Trade feed unavailable'
    : 'No large indexed swaps in this range.'
  plot()
}
function tradeDetails(i) {
  const item = sorted[i]
  if (!item) return
  $('trade-info').innerHTML =
    (item.buy ? 'Buy ' : 'Sell ') +
    dollars(item.amount) +
    ' at ' +
    dollars(item.price) +
    ' · ' +
    smallDate(item.t) +
    ' ' +
    clock(item.t) +
    ' UTC · <a href="https://solscan.io/tx/' +
    item.sig +
    '" target="_blank" rel="noopener">Transaction</a>'
}
function pendingMarket() {
  emptyPlot($('trace'),current)
  for(const id of ['trade-key','buy-key','burn-key','boost-key'])$(id).hidden=!showTrades
  $('level-key').hidden=!levels
  $('series-status').textContent=(candles?'Candles':'Area')+' · Awaiting the official mint'
  setWindow(current,windows[current][1]*windows[current][2])
}
function plot() {
  if(!mint)return pendingMarket()
  if (points.length < 2) return
  if(waitingSeries&&candles){
    $('trace').textContent='Waiting for indexed OHLC candles. Switch to Area for observed quotes.'
    return
  }
  const w = $('series').clientWidth,
    h = $('series').clientHeight
  if (!w || !h) return
  const max = Math.max(...points.map((p) => p.h)),
    min = Math.min(...points.map((p) => p.l))
  const pad = (max - min) * 0.075 || max * 0.015,
    hi = max + pad,
    lo = Math.max(0, min - pad)
  const left = 7,
    right = w - (w < 450 ? 76 : 91),
    top = 12,
    bottom = h - 26
  const x0 = points[0].t,
    x1 = points.at(-1).t
  const step = windows[current][2]
  const px = (t) => left + ((right - left) * (t - x0)) / (x1 - x0),
    py = (v) => top + ((bottom - top) * (hi - v)) / (hi - lo)
  xs = points.map((p) => [px(p.t), py(p.v)])
  let svg = ''
  for (let k = 0; k <= 4; k++) {
    const y = top + ((bottom - top) * k) / 4
    svg +=
      line(left, y, right, y, 'var(--chart-grid, #ededed)') +
      label(w - 1, y + 4, '$' + fmt(hi - ((hi - lo) * k) / 4, 4), 'end', 'var(--chart-dim, #626262)', w < 450 ? 10.5 : 12)
  }
  const steps = w < 450 ? 3 : 5
  for (let k = 0; k <= steps; k++) {
    const t = x0 + ((x1 - x0) * k) / steps
    svg += label(
      px(t),
      h - 4,
      x1 - x0 > 86400 ? smallDate(t) : clock(t),
      k === 0 ? 'start' : k === steps ? 'end' : 'middle',
      'var(--chart-dim, #666)',
      11,
    )
  }
  const [x, y] = xs.at(-1)
  const d = 'M' + xs.map(([a, b]) => a.toFixed(2) + ' ' + b.toFixed(2)).join(' L')
  if (!candles)
    svg += '<path d="' + d + ' V' + bottom + ' H' + left + ' Z" fill="var(--chart-accent, #f26018)" fill-opacity=".09"/>'
  let levelCount = 0
  if (levels)
    for (const n of [10, 20, 30, 40]) {
      const v = max * (1 - n / 100),
        sy = py(v)
      if (sy > bottom || sy < top) continue
      levelCount++
      svg +=
        '<g data-level="' +
        n +
        '"><title>−' +
        n +
        '% from high · ' +
        dollars(v) +
        '</title>' +
        line(left, sy, right, sy, 'var(--chart-rule, #bbb)', 1.4, '5 3') +
        '<rect x="' +
        (right - 41) +
        '" y="' +
        (sy - 8) +
        '" width="41" height="16" fill="var(--chart-label, #efefec)"/>' +
        label(right - 4, sy + 4, '−' + n + '%', 'end', 'var(--chart-ink, #444)', 11, 500) +
        '</g>'
    }
  $('level-key').hidden = !levels || !levelCount
  $('trade-key').hidden = !showTrades
  if (candles) {
    const cw = Math.max(1, Math.min(9, ((right - left) * 0.7) / points.length))
    points.forEach((p) => {
      const c = p.v >= p.o ? 'var(--chart-ink, #141414)' : orange,
        xx = px(p.t)
      svg +=
        line(xx, py(p.h), xx, py(p.l), c, 1) +
        '<rect data-candle="" x="' +
        (xx - cw / 2) +
        '" y="' +
        Math.min(py(p.o), py(p.v)) +
        '" width="' +
        cw +
        '" height="' +
        Math.max(1, Math.abs(py(p.o) - py(p.v))) +
        '" fill="' +
        c +
        '"/>'
    })
  } else
    svg +=
      '<path d="' + d + '" fill="none" stroke="' + orange + '" stroke-width="2" stroke-linejoin="round"/>'
  sorted = []
  if (showTrades) {
    const buys = trades.filter((r) => r.buy)
    const sells = trades.filter((r) => !r.buy)
    // Interleave by size so a large sell wave cannot hide every buy (or vice versa).
    for (let rank = 0; rank < Math.max(buys.length, sells.length); rank++)
      for (const r of [buys[rank], sells[rank]]) {
        if (sorted.length >= (w < 450 ? 7 : 14)) break
        if (!r || r.t < x0 || r.t >= x1 + step) continue
        const bucket = points.findLastIndex((p) => p.t <= r.t)
        if (bucket < 0 || r.t >= points[bucket].t + step) continue
        const [xx, yy] = xs[bucket]
        if (
          (Math.abs(x - xx) < 11 && Math.abs(y - yy) < 12) ||
          sorted.some((a) => Math.hypot(xx - a.x, yy - a.y) < (w < 450 ? 23 : 26))
        )
          continue
        const n = sorted.push({ ...r, x: xx, y: yy }) - 1
        const desc =
          (r.buy ? 'Buy ' : 'Sell ') +
          dollars(r.amount) +
          ' · ' +
          dollars(r.price) +
          ' · ' +
          clock(r.t) +
          ' UTC'
        svg +=
          '<g data-swap="' +
          n +
          '" tabindex="0" role="button" aria-label="' +
          desc +
          '" style="cursor:pointer"><title>' +
          desc +
          '</title><circle cx="' +
          xx +
          '" cy="' +
          yy +
          '" r="11" fill="transparent"/><circle cx="' +
          xx +
          '" cy="' +
          yy +
          '" r="5.6" fill="var(--surface, white)"/><circle cx="' +
          xx +
          '" cy="' +
          yy +
          '" r="3.7" fill="' +
          (r.buy ? 'var(--chart-ink, #101010)' : 'var(--surface, white)') +
          '" stroke="var(--chart-ink, #101010)" stroke-width="1.6"/></g>'
        if (sorted.length >= (w < 450 ? 7 : 14)) break
      }
  }
  let burnCount = 0, buyCount=0
  const boostPoints=new Set()
  if(showTrades && mint===boost.mint)for(const r of boost.rows){
    if(r.t<x0||r.t>=x1+step)continue
    const i=points.findLastIndex(p=>p.t<=r.t)
    if(i<0||r.t>=points[i].t+step||boostPoints.has(i))continue
    boostPoints.add(i)
    const [xx,yy]=xs[i]
    const y=Math.max(8,yy-28)
    svg+='<a href="#supply-burns" data-boost-proof="" aria-label="View BOOST burns"><title>pump.fun BOOST · View all receipts</title><path d="M'+xx+' '+(y-6)+' l6 6 -6 6 -6 -6 Z" fill="var(--heat)" stroke="var(--surface,white)" stroke-width="1.5"/></a>'
  }
  $('boost-key').hidden=!boostPoints.size
  for (const b of actions) {
    if (!showTrades || b.t < x0 || b.t >= x1 + step) continue
    const index = points.findLastIndex((p) => p.t <= b.t)
    if (index < 0 || b.t >= points[index].t + step) continue
    const [xx, yy] = xs[index]
    if (b.kind==='Buyback') {
      svg+='<a href="https://solscan.io/tx/'+b.sig+'" target="_blank" rel="noopener noreferrer" data-buy-proof="" aria-label="Verify buyback"><title>Buyback · '+clock(b.t)+' UTC</title><path fill="var(--chart-accent, #ec5414)" stroke="var(--surface, white)" d="M'+xx+' '+(yy+6)+' l-6 9 h12 Z"/></a>'
      buyCount++
      continue
    }
    svg +=
      '<a href="./proof/?sig=' +
      b.sig +
      '" data-burn-proof="" aria-label="Verify burn at ' +
      clock(b.t) +
      ' UTC"><title>Verify burn · ' +
      clock(b.t) +
      ' UTC</title><rect x="' +
      (xx - 8) +
      '" y="' +
      Math.max(1,yy - 17) +
      '" width="16" height="8" stroke="var(--surface, white)" stroke-width="1.5" fill="var(--chart-ink, #131313)"/></a>'
    burnCount++
  }
  $('burn-key').hidden = burnCount === 0
  $('buy-key').hidden = buyCount === 0
  $('trade-info').textContent = showTrades
    ? sorted.length
      ? (backed ? 'Saved swaps' : 'Pool swaps') + ' · Select a dot to check the transaction.'
      : tradeStatus || 'Loading pool trades…'
    : 'Market trade markers hidden.'
  svg +=
    '<circle cx="' +
    x +
    '" cy="' +
    y +
    '" r="4" fill="var(--surface, white)" stroke="' +
    orange +
    '" stroke-width="2.5"/><g id="probe" pointer-events="none"></g>'
  $('trace').innerHTML =
    '<svg width="100%" height="100%" role="group" aria-label="USD price and selected pool trades">' +
    svg +
    '</svg>'
  if (hover >= 0) inspect(Math.min(hover, points.length - 1))
}
$('trace').onclick = (e) => {
  const a = e.target.closest('[data-swap]')
  if (a) {
    leave()
    tradeDetails(a.dataset.swap)
  }
}
$('trace').onkeydown = (e) => {
  if (['Enter', ' '].includes(e.key) && e.target.hasAttribute('data-swap')) {
    e.preventDefault()
    tradeDetails(e.target.dataset.swap)
  }
}
$('trades').onclick = () => {
  $('trades').setAttribute('aria-pressed', (showTrades = !showTrades))
  plot()
}
$('levels').onclick = () => {
  $('levels').setAttribute('aria-pressed', (levels = !levels))
  plot()
}
$('kind').onclick = (e) => {
  if (!e.target.dataset.style) return
  candles = e.target.dataset.style === 'candles'
  for (const b of $('kind').children) b.setAttribute('aria-pressed', b === e.target)
  plot()
}
$('series').onpointermove = (e) => {
  if (e.target.closest('[data-swap]')) {
    leave()
    return
  }
  if (!xs.length) return
  const u = e.clientX - $('series').getBoundingClientRect().left
  inspect(xs.reduce((best, p, i) => (Math.abs(p[0] - u) < Math.abs(xs[best][0] - u) ? i : best), 0))
}
$('series').onpointerdown = $('series').onpointermove
$('series').onpointerleave = $('series').onblur = leave
$('series').onkeydown = (e) => {
  if (e.key === 'Escape') leave()
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    e.preventDefault()
    inspect(
      Math.min(
        xs.length - 1,
        Math.max(0, hover < 0 ? xs.length - 1 : hover + (e.key === 'ArrowRight' ? 1 : -1)),
      ),
    )
  }
}
new ResizeObserver(plot).observe($('series'))

async function dex(mint) {
  const res = await request('https://api.dexscreener.com/tokens/v1/solana/' + mint)
  const result = res
    .filter(
      (p) =>
        p.chainId === 'solana' &&
        p.baseToken?.address === mint &&
        valid(p.pairAddress) &&
        Number.isFinite(+p.priceUsd) &&
        +p.priceUsd > 0,
    )
    .sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0))[0]
  if (!result) throw Error('No pair')
  return { ...result, observedAt: now() }
}
async function loadSeries(key, market, mint) {
  const [interval, count, step, unit, agg] = windows[key]
  const end = now()
  const filter = (rows) => {
    const candles = rows
      .filter(
        (p) =>
          p.t <= end + 10 &&
          p.t >= end - count * step &&
          [p.v, p.o, p.h, p.l].every((n) => Number.isFinite(n) && n > 0),
      )
      .sort((a, b) => a.t - b.t)
    if (candles.length < 2 || candles.at(-1).t === candles[0].t) throw Error('Insufficient history')
    return candles
  }
  let past
  try {
    const url =
      'https://datapi.jup.ag/v2/charts/' +
      mint +
      '?' +
      new URLSearchParams({ interval, baseAsset: 'USD', candles: count, to: date(end) })
    const j = await request(url)
    past = {
      source: 'Jupiter',
      rows: filter(j.candles.map((c) => ({ t: +c.time, v: +c.close, o: +c.open, h: +c.high, l: +c.low }))),
    }
    if (end - past.rows.at(-1).t <= 2 * step + 60) return past
  } catch {}
  try {
    const dexPair = await market
    if (!dexPair) throw Error('No pool')
    const u =
      'https://api.geckoterminal.com/api/v2/networks/solana/pools/' +
      dexPair.pairAddress +
      '/ohlcv/' +
      unit +
      '?aggregate=' +
      agg +
      '&limit=' +
      count +
      '&currency=usd'
    const j = await request(u)
    if (j.meta?.base?.address && j.meta.base.address !== mint) throw Error('Wrong mint')
    const rows = filter(
      j.data.attributes.ohlcv_list.map((c) => ({ t: +c[0], v: +c[4], o: +c[1], h: +c[2], l: +c[3] })),
    )
    if (!past || rows.at(-1).t > past.rows.at(-1).t) return { source: 'GeckoTerminal', rows }
  } catch {}
  return past
}
let waitingSeries=true
let observations=[]
function livePreview(sample) {
  if(!sample||!waitingSeries)return
  observations=observations.filter(p=>p.t!==sample.t && p.t>now()-windows[current][1]*windows[current][2])
  observations.push({t:sample.t,v:sample.p,h:sample.p,l:sample.p})
  observations.sort((a,b)=>a.t-b.t)
  if(observations.length>800)observations.shift()
  points=observations.slice()
  $('series-status').textContent=(sample.source==='curve'?'Pump curve estimate · SOL/USD via Jupiter':sample.source==='dex'?'DEX Screener quote':'Jupiter quote')+' · '+clock(sample.t)+' UTC'
  if(points.length===1) {
    $('trace').textContent='First quote '+dollars(sample.p)+' · Waiting for the next observation'
  }else plot()
}
async function refresh(full = true) {
  if (!mint) return
  const id = ++seq,
    key = current
  $('refetch').disabled = true
  const market = full || !pair ? dex(mint).catch(() => null) : Promise.resolve(pair)
  const stats = market.then((p) => {
    if (seq !== id) return
    pair = p
    loadTrades(p)
    $('day-volume').textContent = money(p?.volume?.h24)
    $('market-link').href = 'https://dexscreener.com/solana/' + (p?.pairAddress || mint)
  })
  setWindow(key, windows[key][1] * windows[key][2])
  // Render each independent feed as soon as it arrives, even when the other provider is still indexing.
  let liveQuote
  const candles = loadSeries(key, market, mint).then((data) => {
    if (seq === id && data) {
      waitingSeries=false
      points = data.rows
      setPrices(key, points, windows[key][2], data.source)
      quote(liveQuote ?? points.at(-1).v, points[0].v)
      plot()
    }
    return data
  })
  const indexed=readSample(market).catch(()=>null)
  const available=p=>p.then(x=>{if(!x)throw Error('No quote');return x})
  const reading = (waitingSeries?Promise.any([available(indexed),available(curveSample(mint))]):indexed)
    .catch(() => null)
    .then((sample) => {
      if (seq === id && sample) {
        liveQuote = sample.p
        addSample(sample)
        livePreview(sample)
        quote(sample.p, points[0]?.v)
        $('market-cap').textContent = money(sample.actual)
        $('live-supply').textContent = compact(sample.supply)
      }
      return sample
    })
  const [data, sample] = await Promise.all([candles, reading])
  if (seq !== id) return
  if (!sample) addSample(null)
  $('market-cap').textContent = money(sample?.actual)
  $('live-supply').textContent = compact(sample?.supply)
  $('live-supply').title = sample ? fmt(sample.supply, 15) + ' tokens · Slot ' + sample.slot : ''
  $('market-cap').title = sample
    ? dollars(sample.p) + ' × ' + fmt(sample.supply, 15) + ' tokens'
    : 'Waiting for a matching quote'
  if (data) {
    const last = points.at(-1)
    quote(sample?.p ?? last.v, points[0].v)
    plot()
    $('series-status').textContent =
      data.source +
      ' · ' +
      (key === '7d' ? '1h' : windows[key][2] / 60 + 'm') +
      ' · ' +
      smallDate(last.t) +
      ' ' +
      clock(last.t) +
      ' UTC' +
      (now() - last.t > 2 * windows[key][2] + 60 ? ' · Delayed' : '')
  } else {
    await stats
    if (seq !== id) return
    if(waitingSeries && sample) {
      quote(sample.p,points[0]?.v)
    } else if (points.length) {
      if (sample) quote(sample.p, points[0].v)
      $('series-status').textContent = $('series-status').textContent.replace(' · Offline', '') + ' · Offline'
    } else {
      $('trace').textContent = 'Price history unavailable. Retry or open Market.'
      $('series-status').textContent = sample
        ? (sample.source === 'dex' ? 'DEX quote · ' : 'Jupiter · ') + clock(sample.trade) + ' UTC'
        : pair
          ? 'DEX Screener quote · ' + clock(now()) + ' UTC'
          : 'No current quote'
      if (sample || pair) quote(sample?.p ?? +pair.priceUsd)
      else {
        price = 0
        $('last-price').textContent = 'Unavailable'
        for (const el of ['delta', 'shortcut']) $(el).textContent = ''
      }
    }
  }
  if (!data) $('trade-info').textContent = ''
  lastFetch = now()
  $('refetch').disabled = false
}
$('refetch').onclick = () => refresh()
$('period').onclick = (e) => {
  const key = e.target.dataset.window
  if (!windows[key] || current === key) return
  current = key
  waitingSeries=true
  document
    .querySelectorAll('[data-window]')
    .forEach((b) => b.setAttribute('aria-pressed', b.dataset.window === key))
  leave()
  xs = []
  points = []
  $('trade-info').textContent = ''
  if(!mint)return pendingMarket()
  $('trace').textContent = 'Loading ' + key + ' prices…'
  $('delta').textContent = ''
  $('series-status').textContent = 'Reading market history…'
  refresh(!pair)
}
function tick() {
  if (!document.hidden && !$('refetch').disabled && now() - lastFetch >= (waitingSeries ? 3 : 12))
    refresh()
}
setInterval(tick, 1500)
document.addEventListener('visibilitychange', tick)
window.addEventListener('online', tick)
onToken((official) => {
  const next = official || ''
  ++epoch
  ++seq
  mint = next
  waitingSeries=true
  observations=[]
  isOfficial = !!official
  panel.dataset.mint = mint
  $('trace').dataset.mint = mint
  const badge = panel.querySelector('.market-mint')
  const prefix = 'CA'
  for(const id of ['inspect-market','market-link']) $(id).hidden=!mint
  for(const id of ['series','gauge']) $(id).tabIndex=mint?0:-1
  if (mint) {
  badge.href = 'https://solscan.io/token/' + mint
  badge.title = prefix + ' · ' + mint
  badge.textContent = prefix + ' · ' + mint.slice(0, 4) + '…' + mint.slice(-4)
  $('inspect-market').href = './coin/?mint=' + mint
  $('market-link').href = 'https://dexscreener.com/solana/' + mint
  } else {
    badge.removeAttribute('href')
    badge.removeAttribute('title')
    badge.textContent='CA TBA'
    for(const id of ['inspect-market','market-link']) $(id).removeAttribute('href')
  }
  pair = null
  lastFetch = loaded = price = 0
  xs = []
  points = []
  trades = []
  sorted = []
  actions.length = 0
  backed = false
  tradeStatus = pool = ''
  leave()
  $('cursor').textContent = ''
  for (const id of ['trade-key', 'burn-key', 'buy-key', 'level-key','boost-key']) $(id).hidden = true
  for (const id of ['shortcut', 'delta', 'trade-info']) $(id).textContent = ''
  for (const id of ['last-price', 'market-cap', 'live-supply', 'day-volume']) {
    $(id).textContent = '…'
    $(id).removeAttribute('title')
  }
  $('series-status').textContent = 'Reading market history…'
  $('trace').textContent = 'Loading prices…'
  resetCap(mint, false)
  if (!mint) {
    $('refetch').disabled=true
    for(const id of ['last-price','market-cap','live-supply','day-volume']) $(id).textContent='TBA'
    pendingMarket()
    return
  }
  refresh()
})

window.addEventListener('burnone:ledger', ({detail}) => {
  if (!isOfficial || mint !== detail.mint) return
  actions.length = 0
  const marked=new Set()
  for(const row of detail.rows) if(row.t && !marked.has(row.sig+row.kind)){
    actions.push(row)
    marked.add(row.sig+row.kind)
  }
  plot()
})
