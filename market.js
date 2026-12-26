import { $, request, supplyInfo, valid } from './common.js?v=od3'
const mint = $('trading').dataset.mint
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
const orange = '#e85211'
function label(x, y, t, align = 'start', fill = '#666', size = 12, weight = 400) {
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
function line(x, y, end, b, color = '#ddd', width = 1, dash = '') {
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
function gauge() {
  if (!price) return
  const box = $('gauge'),
    w = box.clientWidth,
    h = box.clientHeight
  if (!w || !h) return
  const power = Math.log10(price),
    floor = Math.min(-5, Math.floor(power) - 1),
    ceiling = Math.max(0, Math.ceil(power))
  const top = 27,
    bottom = h - 26,
    y = (k) => top + ((ceiling - k) * (bottom - top)) / (ceiling - floor),
    pos = y(power)
  const spine = Math.floor(w * 0.49),
    width = Math.round(w * 0.135)
  let s = line(spine, top, spine, bottom, '#ddd', 2) + line(spine, pos, spine, bottom, orange, 3)
  for (let i = floor; i <= ceiling; i++) {
    const py = y(i),
      color = i <= power ? orange : '#141414'
    const val = i === 0 ? '$1.00' : dollars(10 ** i)
    s += line(spine - width, py, spine + width, py, color, i === 0 ? 3 : 1.5)
    s += label(spine - width - 11, py + 5, val, 'end', color, i === 0 ? 21 : 14, i === 0 ? 650 : 500)
    if (i === 0 && Math.abs(py - pos) > 32)
      s += label(spine + width + 10, py + 4, 'TARGET', 'start', '#444', 11, 600)
    if (i === ceiling) continue
    for (let j = 2; j < 10; j++) {
      const t = y(i + Math.log10(j)),
        r = width * (j === 5 ? 0.66 : 0.33)
      s += line(spine - r, t, spine + r, t, t > pos ? orange : '#bbb', 1)
    }
  }
  const marker = spine + 10
  s +=
    line(spine, pos, w - 1, pos, orange, 1.6) +
    '<circle cx="' +
    spine +
    '" cy="' +
    pos +
    '" r="6" stroke="white" stroke-width="2" fill="' +
    orange +
    '"/>'
  s +=
    '<rect x="' +
    marker +
    '" y="' +
    (pos - 15) +
    '" width="' +
    (w - marker) +
    '" height="30" fill="' +
    orange +
    '"/>'
  s += label(
    (w + marker) / 2,
    pos + 5,
    dollars(price),
    'middle',
    '#fff',
    Math.min(16, (w - marker - 12) / (dollars(price).length * 0.62)),
    620,
  )
  box.innerHTML =
    '<svg width="100%" height="100%" role="img" aria-label="Logarithmic USD scale. Current price ' +
    dollars(price) +
    ' with a one dollar target">' +
    s +
    '</svg>'
}
function quote(n, first) {
  price = n
  $('last-price').textContent = dollars(n)
  $('delta').textContent = first
    ? (n >= first ? '+' : '−') + Math.abs((n / first - 1) * 100).toFixed(2) + '%'
    : ''
  $('progress').textContent = fmt(n * 100, 4) + '%'
  $('shortcut').textContent = $('progress').textContent + ' of $1'
  $('multiple').textContent = n >= 1 ? 'Reached' : fmt(1 / n, 4) + '×'
  const next = 10 ** (Math.floor(Math.log10(n)) + 1)
  $('next-level').textContent =
    n >= 1
      ? 'Trading at or above $1.'
      : 'Next mark  ' + dollars(next) + '  ·  ' + fmt(next / n, 3) + '× from here'
  gauge()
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
    line(x, 8, x, $('series').clientHeight - 27, '#888', 1, '3 3') +
    '<circle cx="' +
    x +
    '" cy="' +
    y +
    '" r="4" fill="#171717" stroke="#fff" stroke-width="1.5"/>'
  l.setAttribute('visibility', 'visible')
}
function plot() {
  if (points.length < 2) return
  const w = $('series').clientWidth,
    h = $('series').clientHeight
  if (!w || !h) return
  const series = points.map((p) => p.v),
    max = Math.max(...series),
    min = Math.min(...series)
  const pad = (max - min) * 0.07 || max * 0.015,
    hi = max + pad,
    lo = Math.max(0, min - pad)
  const left = 2,
    right = w - (w < 450 ? 79 : 92),
    top = 13,
    bottom = h - 27
  const x0 = points[0].t,
    x1 = points.at(-1).t
  xs = points.map((p) => [
    left + ((right - left) * (p.t - x0)) / (x1 - x0),
    top + ((bottom - top) * (hi - p.v)) / (hi - lo),
  ])
  let s = ''
  for (let k = 0; k <= 4; k++) {
    const y = top + ((bottom - top) * k) / 4
    s +=
      line(left, y, right, y, '#e8e8e8') +
      label(w - 1, y + 4, '$' + fmt(hi - ((hi - lo) * k) / 4, 4), 'end', '#626262', w < 450 ? 10.5 : 12)
  }
  const steps = w < 450 ? 3 : 5
  for (let k = 0; k <= steps; k++) {
    const time = x0 + ((x1 - x0) * k) / steps
    s += label(
      left + ((right - left) * k) / steps,
      h - 4,
      x1 - x0 > 86400 ? smallDate(time) : clock(time),
      k === 0 ? 'start' : k === steps ? 'end' : 'middle',
      '#666',
      11,
    )
  }
  const [x, y] = xs.at(-1)
  const d = 'M' + xs.map(([a, b]) => a.toFixed(2) + ' ' + b.toFixed(2)).join(' L')
  s +=
    '<path d="' +
    d +
    ' V' +
    bottom +
    ' H' +
    left +
    ' Z" fill="#f26018" fill-opacity=".10"/><path d="' +
    d +
    '" fill="none" stroke="' +
    orange +
    '" stroke-width="2" stroke-linejoin="round"/><circle cx="' +
    x +
    '" cy="' +
    y +
    '" r="4" fill="' +
    orange +
    '"/><g id="probe"></g>'
  $('trace').innerHTML =
    '<svg width="100%" height="100%" role="img" aria-label="USD prices from ' +
    dollars(series[0]) +
    ' to ' +
    dollars(series.at(-1)) +
    '"></svg>'
  $('trace').firstChild.innerHTML = s
  if (hover >= 0) inspect(Math.min(hover, points.length - 1))
}
$('series').onpointermove = (e) => {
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
new ResizeObserver(gauge).observe($('gauge'))
async function dex() {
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
  return result
}
async function loadSeries(key, market) {
  const [interval, count, step, unit, agg] = windows[key]
  const end = now()
  const filter = (rows) => {
    const candles = rows
      .filter((p) => p.t <= end + 10 && p.t >= end - count * step && Number.isFinite(p.v) && p.v > 0)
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
    past = { source: 'Jupiter', rows: filter(j.candles.map((c) => ({ t: +c.time, v: +c.close }))) }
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
    const rows = filter(j.data.attributes.ohlcv_list.map((c) => ({ t: +c[0], v: +c[4] })))
    if (!past || rows.at(-1).t > past.rows.at(-1).t) return { source: 'GeckoTerminal', rows }
  } catch {}
  return past
}
async function refresh(full = true) {
  const id = ++seq,
    key = current
  $('refetch').disabled = true
  const market = full || !pair ? dex().catch(() => null) : Promise.resolve(pair)
  const stats = market.then((p) => {
    if (seq !== id) return
    pair = p
    $('market-cap').textContent = money(p?.marketCap)
    $('day-volume').textContent = money(p?.volume?.h24)
    $('market-link').href = 'https://dexscreener.com/solana/' + (p?.pairAddress || mint)
    if (p?.baseToken?.symbol) {
      $('ticker').textContent = $('road-symbol').textContent = '$' + p.baseToken.symbol
    }
  })
  if (full)
    supplyInfo(mint)
      .then((r) => {
        $('live-supply').textContent = compact(r.amount)
        $('live-supply').title = fmt(r.amount, 15) + ' tokens · Slot ' + r.slot
      })
      .catch(() => {
        $('live-supply').textContent = 'Unavailable'
        $('live-supply').title = ''
      })
  const data = await loadSeries(key, market)
  if (seq !== id) return
  if (data) {
    points = data.rows
    const last = points.at(-1)
    quote(last.v, points[0].v)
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
    if (points.length) {
      $('series-status').textContent = $('series-status').textContent.replace(' · Offline', '') + ' · Offline'
    } else {
      $('trace').textContent = 'Price history unavailable. Retry or open Market.'
      $('series-status').textContent = pair
        ? 'DEX Screener quote · ' + clock(now()) + ' UTC'
        : 'No current quote'
      if (pair) quote(+pair.priceUsd)
      else {
        price = 0
        for (const el of ['last-price', 'multiple', 'progress']) $(el).textContent = 'Unavailable'
        for (const el of ['gauge', 'delta', 'next-level', 'shortcut']) $(el).textContent = ''
      }
    }
  }
  lastFetch = now()
  $('refetch').disabled = false
}
$('refetch').onclick = () => refresh()
$('period').onclick = (e) => {
  const key = e.target.dataset.window
  if (!windows[key] || current === key) return
  current = key
  document
    .querySelectorAll('[data-window]')
    .forEach((b) => b.setAttribute('aria-pressed', b.dataset.window === key))
  leave()
  xs = []
  points = []
  $('trace').textContent = 'Loading ' + key + ' prices…'
  $('delta').textContent = ''
  $('series-status').textContent = 'Reading market history…'
  refresh(!pair)
}
function tick() {
  if (!document.hidden && !$('refetch').disabled && now() - lastFetch >= 20) refresh()
}
setInterval(tick, 10000)
document.addEventListener('visibilitychange', tick)
window.addEventListener('online', tick)
refresh()
