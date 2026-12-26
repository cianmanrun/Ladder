export function observation(row) {
  if (!Array.isArray(row)) return null
  const [t, slot, raw, decimals, trade, p, source = 'jupiter'] = row
  if (
    ![t, slot, trade, decimals].every(Number.isSafeInteger) ||
    slot <= 0 ||
    t <= 0 ||
    !['jupiter', 'dex', 'gecko'].includes(source) ||
    (source === 'dex' ? Math.abs(t - trade) > 90 : trade >= t || t - trade > 180) ||
    decimals < 0 ||
    decimals > 18 ||
    typeof raw !== 'string' ||
    !/^\d{1,20}$/.test(raw) ||
    !Number.isFinite(p) ||
    p <= 0
  )
    return null
  const supply = Number(raw) / 10 ** decimals
  return supply > 0 && Number.isFinite(supply * p)
    ? { t, slot, trade, p, source, supply, actual: p * supply, target: supply }
    : null
}
export function limits(rows, log) {
  const high = Math.max(...rows.map((r) => Math.max(r.target, r.actual)))
  const decade = 10 ** Math.floor(Math.log10(high))
  // Round up to a stable ceiling rather than stretching each window to its extremes.
  const max = [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((n) => n * decade).find((v) => v >= high) ?? high
  if (!log) return { min: 0, max }
  const logMax = 10 ** Math.ceil(Math.log10(high))
  const low = Math.min(...rows.map((r) => Math.min(r.actual, r.target)))
  return { min: Math.min(logMax / 100, 10 ** Math.floor(Math.log10(low))), max: logMax }
}
// Skip only a range containing neither series. Both sides keep the same dollars per pixel.
export function focusLimits(rows) {
  const series = ['target', 'actual']
    .map((key) => {
      const v = rows.map((r) => r[key])
      return { lo: Math.min(...v), hi: Math.max(...v) }
    })
    .sort((a, b) => a.lo - b.lo)
  const [a, b] = series
  const extent = Math.max(a.hi, b.hi)
  const pad = Math.max((a.hi - a.lo + (b.hi - b.lo)) * 0.24, a.hi * 0.0006, extent * 0.000005)
  const min = Math.max(0, a.lo - pad),
    max = extent + pad
  const cut = a.hi + pad,
    resume = b.lo - pad
  if (resume - cut <= Math.max((max - min) * 0.5, extent * 0.01)) return { min, max }
  return { min, max, cut, resume }
}
export function focusAxis(rows, height) {
  const bounds = focusLimits(rows)
  const { min, max, cut, resume } = bounds
  if (cut === undefined) return { bounds, offset: (v) => (height * (v - min)) / (max - min) }
  const gap = 36
  const scale = (height - gap) / (cut - min + (max - resume))
  const offset = (v) => (v <= cut ? (v - min) * scale : v >= resume ? height - (max - v) * scale : NaN)
  return { bounds, offset }
}
export function gapChange(first, point) {
  return Math.abs(first.target - first.actual) - Math.abs(point.target - point.actual)
}
export function coverage(seconds) {
  if (seconds < 60) return seconds + 's'
  const mins = Math.floor(seconds / 60)
  if (mins < 60) return mins + 'm'
  const hrs = Math.floor(mins / 60)
  return hrs + 'h' + (mins % 60 ? ' ' + (mins % 60) + 'm' : '')
}
export function at(n, bounds, log) {
  const f = log ? Math.log10 : (v) => v
  return (f(n) - f(bounds.min)) / (f(bounds.max) - f(bounds.min))
}
