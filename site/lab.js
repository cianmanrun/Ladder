import { scenario, full, short, usd } from './model.mjs'
const $ = (id) => document.getElementById(id),
  initial = 1e9
let cap = 250e6
const range = $('burn'),
  plot = $('plot'),
  field = $('valuation')
const help =
  'Illustration only. Change the valuation or drag the slider. A burn cannot guarantee a higher price.'
function chart(pc, m) {
  const w = plot.clientWidth,
    h = plot.clientHeight,
    top = 18,
    b = h - 27,
    x = w - 6,
    left = 5,
    width = x - left
  const px = (f) => left + width * f,
    py = (v) => b - ((b - top) * v) / initial,
    now = px(pc / 100),
    target = py(m.remaining),
    fixed = py(cap)
  const tx = (x, y, t, c = 'var(--chart-dim, #696969)', a = 'start') =>
    `<text x="${x}" y="${y}" fill="${c}" font-size="12" text-anchor="${a}">${t}</text>`
  const line = (a, b, c, d, color = 'var(--chart-grid, #e3e3e3)', wide = 1, style = '') =>
    `<path d="M${a},${b} L${c},${d}" stroke="${color}" stroke-width="${wide}" ${style}/>`
  const orange = 'var(--chart-accent, #ed5513)'
  const caption = pc > 49 ? 'end' : 'start'
  const offset = pc > 49 ? -10 : 10
  const near = Math.abs(target - fixed) < 23
  const captionY = target < 32 ? target + 23 : target - 10
  const valueX = pc < 50 ? x - 4 : left + 5,
    valueAnchor = pc < 50 ? 'end' : 'start'
  const valY = fixed < 32 ? fixed + 18 : fixed - 9
  plot.innerHTML = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Target valuation $${full(m.remaining)} versus a fixed valuation of $${full(cap)}">
 <defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(36)"><path stroke="var(--chart-accent, #ef5a16)" stroke-opacity=".31" d="M0 0V6" stroke-width="1.35"/></pattern></defs>
 ${[0, 0.25, 0.5, 0.75, 1].map((f) => line(left, py(initial * f), x, py(initial * f)) + line(px(f), top, px(f), b, 'var(--chart-grid, #eee)') + tx(px(f), h - 5, f * 100 + '%', 'var(--chart-dim, #717171)', f === 0 ? 'start' : f === 1 ? 'end' : 'middle')).join('')}
 <path d="M${left} ${fixed}V${top} L${now} ${target} V${fixed}Z" fill="url(#hatch)"/>
 ${line(now, top, now, b, 'var(--chart-rule, #888)', 1, 'stroke-dasharray="3 4"')}
 ${line(left, top, x, b, orange, 2.4)}
 ${line(left, fixed, x, fixed, 'var(--chart-ink, #111)', 2.1)}
 <circle cx="${px(m.cross / 100)}" cy="${fixed}" r="4.5" fill="var(--chart-ink, black)" stroke="var(--surface, white)" stroke-width="1.5"/>
 <circle cx="${now}" cy="${target}" r="5" fill="${orange}" stroke="var(--surface, white)" stroke-width="1.6"/>
 ${tx(valueX, valY, 'Fixed · $' + short(cap), 'var(--chart-ink, #111)', valueAnchor)}
 ${tx(now + offset, near && fixed < 32 ? target + 34 : near && target > h - 55 ? target - 27 : near ? target + 19 : captionY, '$1 target', 'var(--accent-ink, #c2410b)', caption)}
 </svg>`
}
function refresh() {
  const percent = Number(range.value),
    m = scenario(initial, percent, cap)
  $('target').textContent = '$' + full(m.remaining)
  $('burn-val').textContent = percent + '%'
  range.style.setProperty('--pc', percent + '%')
  $('left').textContent = full(m.remaining)
  $('price').textContent = usd(m.price)
  $('gap').textContent = '$' + short(Math.abs(m.gap))
  $('gap-label').textContent = m.gap < 0 ? 'Above $1 valuation' : 'Gap to $1 valuation'
  $('cross').textContent = m.gap === 0 ? 'At $1' : 'Find $1 point'
  $('cross').disabled = m.gap === 0
  document
    .querySelectorAll('[data-burn]')
    .forEach((btn) => btn.setAttribute('aria-pressed', +btn.dataset.burn === percent))
  chart(percent, m)
}
function set(pc) {
  range.value = Math.max(0, Math.min(99.9, pc))
  $('model-msg').textContent = help
  refresh()
}
function value() {
  const v = field.value.trim().replace(/[$,]/g, '')
  if (!/^\d+$/.test(v) || +v < 1e6 || +v > 1e9) {
    $('model-msg').textContent =
      'Enter a valuation from $1,000,000 to $1,000,000,000. The chart keeps the last valid value.'
    field.setAttribute('aria-invalid', 'true')
    $('cross').disabled = true
    return false
  }
  field.removeAttribute('aria-invalid')
  cap = Number(v)
  field.value = full(cap)
  set(+range.value)
  return true
}
field.onchange = value
field.onkeydown = (e) => {
  if (e.key === 'Enter') {
    field.blur()
    value()
  }
}
range.oninput = () => {
  if (field.hasAttribute('aria-invalid')) field.value = full(cap)
  value()
}
$('reset').onclick = () => {
  field.value = full(250e6)
  value()
  set(25)
}
$('cross').onclick = () => {
  if (!value()) return
  const point = scenario(initial, 0, cap).cross
  set(point)
  $('model-msg').textContent =
    'At a fixed $' +
    full(cap) +
    ', the exact $1 point is ' +
    full(point) +
    '% burned. The slider rounds to 0.1%.'
}
$('presets').onclick = (e) => {
  if (e.target.dataset.burn !== undefined) {
    field.value = full(cap)
    value()
    set(+e.target.dataset.burn)
  }
}
function select(e) {
  const rect = plot.getBoundingClientRect()
  set(((e.clientX - rect.left - 5) / (rect.width - 11)) * 100)
}
plot.onpointerdown = (e) => {
  if (!field.hasAttribute('aria-invalid')) {
    plot.setPointerCapture(e.pointerId)
    select(e)
  }
}
plot.onpointermove = (e) => {
  if (plot.hasPointerCapture(e.pointerId)) select(e)
}
new ResizeObserver(refresh).observe(plot)
refresh()
