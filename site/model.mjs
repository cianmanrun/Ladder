export function scenario(initial, burn, cap) {
  if (
    !Number.isFinite(initial) ||
    initial <= 0 ||
    !Number.isFinite(burn) ||
    burn < 0 ||
    burn >= 100 ||
    !Number.isFinite(cap) ||
    cap <= 0
  )
    throw RangeError('Invalid scenario')
  const remaining = (initial * (100 - burn)) / 100
  return { remaining, price: cap / remaining, gap: remaining - cap, cross: (100 * (initial - cap)) / initial }
}
export const short = (v) =>
  v >= 1e9
    ? +(v / 1e9).toFixed(3) + 'B'
    : v >= 1e6
      ? +(v / 1e6).toFixed(3) + 'M'
      : v >= 1000
        ? +(v / 1000).toFixed(2) + 'K'
        : +v.toPrecision(4) + ''
export const full = (v) => v.toLocaleString('en-US', { maximumFractionDigits: 6 })
export const usd = (v) =>
  '$' +
  (v >= 0.01
    ? v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
    : v.toLocaleString('en-US', { maximumSignificantDigits: 5 }))

export function budget(lamports) {
  if (!Number.isSafeInteger(lamports) || lamports <= 0) throw RangeError('Invalid fee amount')
  const coin = Number((BigInt(lamports) * 4n) / 5n)
  let left = coin
  const rows = [10, 20, 30, 40].map((percent) => {
    const spend = Number((BigInt(left) * BigInt(percent)) / 100n)
    left -= spend
    return { percent, spend, left }
  })
  return { coin, platform: lamports - coin, rows, left }
}
