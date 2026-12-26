import { observation, limits, at, focusAxis, coverage, gapChange } from './capital.mjs?v=bo3'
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
  mode = 'focus',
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
  const label = $('cap-gap')
  if (label) label.textContent = gap
  $('next-level').textContent = [
    label ? '' : gap,
    trend ? trend + (i ? ' since ' + durationLabel(rows[0].t, o.t) + ' UTC' : '') : '',
  ]
    .filter(Boolean)
    .join(' · ')
  $('next-level').hidden = !$('next-level').textContent
  const baseline = Number(box.querySelector('svg').dataset.baseline)
  const x = coords[i]
  const guide = (from, to) =>
    '<path d="M' + x + ' ' + from + 'V' + to + '" stroke="#999" stroke-dasharray="3 3"/>'
  $('cap-probe').innerHTML = active
    ? (label ? guide(8, +label.dataset.top) + guide(+label.dataset.bottom, baseline) : guide(8, baseline)) +
      ['actual', 'target']
        .map(
          (k) =>
            '<circle cx="' +
            x +
            '" cy="' +
            o[k + 'Y'] +
            '" r="5" fill="' +
            (k === 'target' ? '#e85211' : '#111') +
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
  const oldSlot = focus >= 0 ? rows[focus]?.slot : null
  rows = [...snapshots.values()].filter((r) => r.t >= start).sort((a, b) => a.t - b.t || a.slot - b.slot)
  const duration = rows.length > 1 ? rows.at(-1).t - rows[0].t : 0
  $('cap-window').textContent =
    rows.length > 1
      ? coverage(duration) + ' · ' + rows.length + ' samples'
      : rows.length === 1
        ? '1 sample'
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
  const axis = mode === 'focus' ? focusAxis(rows, bottom - top) : null
  const bounds = axis?.bounds ?? limits(rows, log)
  const split = bounds.cut !== undefined
  $('axis-note').textContent = split
    ? 'Axis break · An empty USD range is omitted. Select Linear to see the full gap.'
    : mode === 'focus'
      ? 'Focus fits both lines to the observed USD range.'
      : log
        ? 'Log shows price ratios.'
        : 'Linear shows both values from zero.'
  const t0 = rows[0].t
  coords = rows.map((r) => (duration === 0 ? right : left + ((right - left) * (r.t - t0)) / duration))
  const y = (v) => bottom - (axis ? axis.offset(v) : at(v, bounds, log) * (bottom - top))
  const text = (x, y, label, anchor = 'end', size = 11, color = '#666', weight = 400) =>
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
  const grid = (v, label, zero = false) =>
    '<path d="M' +
    left +
    ' ' +
    v +
    'H' +
    right +
    '" stroke="' +
    (zero ? '#999' : '#e5e5e5') +
    '"/>' +
    text(w - 1, v + 4, label)
  let svg = ''
  if (split) {
    const { min, max, cut, resume } = bounds
    const upper = y(resume),
      lower = y(cut),
      mid = (upper + lower) / 2
    const tick = (v) => '$' + v.toLocaleString('en-US', { notation: 'compact', maximumSignificantDigits: 6 })
    for (const [lo, hi] of [
      [min, cut],
      [resume, max],
    ]) {
      const n = Math.max(1.5, Math.min(5, (y(lo) - y(hi)) / 45))
      const raw = (hi - lo) / n
      const factor = 10 ** Math.floor(Math.log10(raw))
      const step = [1, 2, 2.5, 5, 10].map((v) => v * factor).find((v) => v >= raw) ?? raw
      for (let k = Math.ceil(lo / step); k <= Math.floor(hi / step); k++) {
        const v = k * step
        if (v >= lo && v <= hi) svg += grid(y(v), tick(v))
      }
    }
    svg +=
      '<g data-axis-break=""><path stroke="#888" fill="none" d="M' +
      (right - 5) +
      ' ' +
      (mid + 1) +
      'l10 -6m-10 11l10 -6"/>' +
      '<text id="cap-gap" x="' +
      left +
      '" y="' +
      (mid + 5) +
      '" fill="#141414" font-size="15" font-weight="550" data-top="' +
      upper +
      '" data-bottom="' +
      lower +
      '"></text>' +
      text(w - 1, mid + 4, 'Axis break', 'end', 11) +
      '</g>'
  } else if (log) {
    const decades = Math.round(Math.log10(bounds.max / bounds.min))
    const stride = Math.max(1, Math.ceil((26 * decades) / (bottom - top)))
    for (let i = 0; i <= decades; i += stride) {
      const v = bounds.max / 10 ** i
      svg += grid(y(v), usd(v))
    }
  } else {
    for (let i = 0; i <= 4; i++) {
      const v = bounds.min + ((bounds.max - bounds.min) * i) / 4
      svg += grid(
        y(v),
        axis ? '$' + v.toLocaleString('en-US', { notation: 'compact', maximumSignificantDigits: 6 }) : usd(v),
        !v,
      )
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
  for (const key of ['target', 'actual']) {
    const color = key === 'target' ? '#ef5614' : '#0d0d0d'
    let d = '',
      dots = ''
    rows.forEach((r, i) => {
      const v = y(r[key]),
        x = coords[i]
      r[key + 'Y'] = v
      const cut = !i || r.t - rows[i - 1].t > 1800
      d += (cut ? 'M' : 'L') + x.toFixed(4) + ' ' + v.toFixed(4)
      const end = i === rows.length - 1,
        isolated = !end && rows[i + 1].t - r.t > 1800
      if (cut || isolated || end || rows.length < 24)
        dots += '<circle cx="' + x + '" cy="' + v + '" fill="' + color + '" r="' + (end ? 3.8 : 1.9) + '"/>'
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
    (split ? 'broken' : log ? 'logarithmic' : 'linear') +
    ' USD scale. ' +
    rows.length +
    ' observations." data-baseline="' +
    bottom +
    '" data-scale="' +
    mode +
    '">' +
    svg +
    '<g id="cap-probe"></g></svg>'
  focus = rows.findIndex((r) => r.slot === oldSlot)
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
fetchRows('./observations.json?mint=' + mint)
addSample(null)
