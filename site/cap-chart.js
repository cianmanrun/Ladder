import { observation, limits, at } from './capital.mjs?v=od6'
import { $, rpc, request, supplyInfo } from './common.js?v=od4'
const mint = $('trading').dataset.mint
const snapshots = new Map()
const root = 'https://raw.githubusercontent.com/cianmanrun/Ladder/market-data/observations.json'
const usd = (n) => '$' + n.toLocaleString('en-US', { notation: 'compact', maximumSignificantDigits: 4 })
const ymd = (t) => new Date(t * 1000).toISOString()
const ts = (t) => ymd(t).slice(5, 10).replace('-', '/') + ' ' + ymd(t).slice(11, 19)
const time = () => Math.floor(Date.now() / 1000)
const box = $('gauge')
let span = 86400,
  log = true,
  coords = [],
  rows = [],
  focus = -1,
  lastRemote = 0
export async function readSample(market) {
  const s = await supplyInfo(mint)
  const t = await rpc('getBlockTime', [s.slot])
  if (!Number.isInteger(t) || Math.abs(time() - t) > 240) throw Error('Block time unavailable')
  const u =
    'https://datapi.jup.ag/v2/charts/' +
    mint +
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
export let cachedPool = null
async function fetchRows(url) {
  try {
    const feed = await request(url, { cache: 'no-cache' })
    if (feed.mint !== mint || !Array.isArray(feed.rows)) return
    if (
      Array.isArray(feed.market?.swaps) &&
      Number.isSafeInteger(feed.market.asOf) &&
      feed.market.asOf <= time() + 60 &&
      (!cachedPool || cachedPool.asOf < feed.market.asOf)
    ) {
      cachedPool = feed.market
      window.dispatchEvent(new Event('pool-snapshot'))
    }
    for (const row of feed.rows.slice(-5000)) {
      const sample = observation(row)
      if (sample && sample.t <= time() + 60) snapshots.set(sample.slot, sample)
    }
    render()
  } catch {}
}
export function setWindow(key, seconds) {
  span = seconds
  $('cap-window').dataset.key = key.toUpperCase()
  render()
}
export function addSample(sample) {
  if (sample) snapshots.set(sample.slot, sample)
  if (time() - lastRemote > 300) {
    lastRemote = time()
    fetchRows(root)
  }
  for (const [slot, v] of snapshots) if (v.t < time() - 8 * 86400) snapshots.delete(slot)
  render()
}
function details(i) {
  const o = rows[i]
  if (!o) return
  const active = focus >= 0
  $('cap-now').textContent = usd(o.actual)
  $('cap-one').textContent = usd(o.target)
  $('cap-time').title =
    'Price ' +
    o.p +
    ' USD · Supply ' +
    o.supply.toLocaleString('en-US', { maximumFractionDigits: 9 }) +
    (o.source === 'dex'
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
    (o.source === 'dex' ? ' · DEX quote' : '') +
    (!active && time() - o.t > 240 ? ' · Delayed' : '')
  $('cap-slot').hidden = false
  $('cap-slot').href = 'https://solscan.io/block/' + o.slot
  $('cap-slot').textContent = 'Slot ' + o.slot
  $('next-level').textContent =
    (active ? 'At this point · ' : '') +
    (o.actual >= o.target
      ? usd(o.actual - o.target) + ' above $1 valuation'
      : 'Gap to $1  ' + usd(o.target - o.actual))
  $('cap-probe').innerHTML = active
    ? '<line x1="' +
      coords[i] +
      '" x2="' +
      coords[i] +
      '" y1="8" y2="94%" stroke="#999" stroke-dasharray="3 3"/>' +
      ['actual', 'target']
        .map(
          (k) =>
            '<circle cx="' +
            coords[i] +
            '" cy="' +
            o[k + 'Y'] +
            '" r="5" fill="' +
            (k === 'actual' ? '#111' : '#e85211') +
            '" stroke="white"/>',
        )
        .join('')
    : ''
}
function render() {
  const w = box.clientWidth,
    h = box.clientHeight
  if (!w || !h) return
  const start = time() - span
  rows = [...snapshots.values()].filter((v) => v.t >= start).sort((a, b) => a.t - b.t)
  $('cap-window').textContent = ($('cap-window').dataset.key || '24H') + ' · ' + rows.length + ' samples'
  if (!rows.length) {
    box.textContent = 'Waiting for matched supply and price data.'
    $('cap-now').textContent = $('cap-one').textContent = 'Unavailable'
    $('cap-time').textContent = 'No recent samples'
    $('cap-slot').hidden = true
    $('next-level').textContent = ''
    return
  }
  const left = 5,
    right = w - 52,
    top = 10,
    bottom = h - 29
  const bounds = limits(rows, log)
  const t0 = rows[0].t,
    t1 = rows.at(-1).t
  coords = rows.map((r) => (t0 === t1 ? right : left + ((right - left) * (r.t - t0)) / (t1 - t0)))
  const y = (v) => bottom - at(v, bounds, log) * (bottom - top)
  let grid = ''
  const label = (x, y, value, anchor = 'end') =>
    '<text x="' +
    x +
    '" y="' +
    y +
    '" fill="#666" font-size="11" text-anchor="' +
    anchor +
    '">' +
    value +
    '</text>'
  const ticks = []
  if (log)
    for (let k = Math.ceil(Math.log10(bounds.min)); k <= Math.floor(Math.log10(bounds.max)); k++)
      ticks.push(10 ** k)
  if (ticks.length < 2) {
    ticks.length = 0
    for (let i = 0; i <= 4; i++)
      ticks.push(log ? bounds.min * (bounds.max / bounds.min) ** (i / 4) : (bounds.max * i) / 4)
  }
  let prev = Infinity
  for (const value of ticks) {
    const v = y(value)
    if (prev - v < 22) continue
    prev = v
    grid +=
      '<path d="M' + left + ' ' + v + 'H' + right + '" stroke="#e6e6e6"/>' + label(w - 1, v + 4, usd(value))
  }
  const long = t1 - t0 > 86400
  for (let i = 0; i <= 2; i++) {
    if (t1 === t0 && i !== 2) continue
    const stamp = ymd(t0 + (i * (t1 - t0)) / 2)
    grid += label(
      left + (i * (right - left)) / 2,
      h - 6,
      long ? stamp.slice(5, 10).replace('-', '/') : stamp.slice(11, t1 - t0 < 150 ? 19 : 16),
      ['start', 'middle', 'end'][i],
    )
  }
  const lines = ['target', 'actual']
    .map((k) => {
      const color = k === 'actual' ? '#0d0d0d' : '#ef5614'
      let d = '',
        dots = ''
      rows.forEach((r, i) => {
        const v = y(r[k]),
          x = coords[i]
        r[k + 'Y'] = v
        const cut = !i || r.t - rows[i - 1].t > Math.max(1800, span * 0.15)
        d += (cut ? 'M' : 'L') + x.toFixed(2) + ' ' + v.toFixed(2)
        if (cut || i === rows.length - 1 || rows.length < 32)
          dots +=
            '<circle cx="' +
            x +
            '" cy="' +
            v +
            '" fill="' +
            color +
            '" r="' +
            (i === rows.length - 1 ? 4 : 2) +
            '"/>'
      })
      return (
        '<path data-cap="' +
        k +
        '" d="' +
        d +
        '" fill="none" stroke="' +
        color +
        '" stroke-width="2.2" stroke-linejoin="round"/>' +
        dots
      )
    })
    .join('')
  box.innerHTML =
    '<svg width="100%" height="100%" role="img" aria-label="Black market capitalization and orange capitalization at one dollar. ' +
    rows.length +
    ' paired observations.">' +
    grid +
    lines +
    '<g id="cap-probe"></g></svg>'
  focus = -1
  details(rows.length - 1)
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
box.onpointerleave = box.onblur = () => inspect(-1)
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
  log = e.target.dataset.scale === 'log'
  for (const b of $('cap-mode').children) b.setAttribute('aria-pressed', b === e.target)
  render()
}
new ResizeObserver(render).observe(box)
fetchRows('./observations.json?mint=' + mint)
addSample(null)
