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
  const values = rows.flatMap((r) => [r.actual, r.target])
  const high = Math.max(...values),
    low = Math.min(...values)
  if (!log) return { min: 0, max: high * 1.08 }
  const a = Math.log10(low),
    b = Math.log10(high),
    pad = Math.max((b - a) * 0.08, 0.02)
  return { min: 10 ** (a - pad), max: 10 ** (b + pad) }
}
export function at(n, bounds, log) {
  const f = log ? Math.log10 : (v) => v
  return (f(n) - f(bounds.min)) / (f(bounds.max) - f(bounds.min))
}
