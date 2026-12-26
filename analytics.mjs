// All input units are millionths of BURNONE or lamports. Round cumulative
// shares within one swap, so the last slice receives exactly the remainder.
export const ORIGINAL = 1_000_000_000n * 1_000_000n
export const BLOCK = ORIGINAL / 100n

export function analyse(receipts) {
  const unique = new Map()
  for (const r of receipts) {
    if (r.decimals !== 6 || r.units <= 0n || r.units > ORIGINAL || !Number.isSafeInteger(r.slot) ||
        (r.kind === 'Buyback' ? r.paid <= 0n : r.kind !== 'Burn' || r.paid !== 0n))
      throw Error('Invalid receipt')
    const key = [r.sig, r.wallet, r.kind].join(':')
    const prev = unique.get(key)
    if (prev && (prev.units !== r.units || prev.paid !== r.paid || prev.slot !== r.slot))
      throw Error('Conflicting receipts')
    unique.set(key, r)
  }
  const compare = (a,b) => a < b ? -1 : a > b ? 1 : 0
  const rows = [...unique.values()].sort((a,b) => a.slot - b.slot ||
    compare(a.sig,b.sig) || compare(b.kind,a.kind) || compare(a.wallet,b.wallet))
  const blocks = [], frames = []
  let bought = 0n, paid = 0n, burned = 0n, buys = 0, burns = 0
  for (const r of rows) {
    if (r.kind === 'Buyback') {
      buys++
      let offset = 0n, used = 0n
      while (offset < r.units) {
        if (!blocks.length || blocks.at(-1).units === BLOCK) {
          const last = blocks.at(-1)
          blocks.push({index: blocks.length, start: last ? last.end : r.t, units: 0n, cost: 0n, parts: []})
        }
        const block = blocks.at(-1)
        const room = BLOCK - block.units
        const take = room < r.units - offset ? room : r.units - offset
        offset += take
        const share = (r.paid * offset + r.units / 2n) / r.units
        block.parts.push({r, units: take, cost: share - used, frame: frames.length})
        block.units += take
        block.cost += share - used
        block.end = r.t
        used = share
      }
      bought += r.units
      paid += r.paid
    } else {
      burns++
      burned += r.units
      if (burned > ORIGINAL) throw Error('Burn total exceeds original supply')
    }
    frames.push({r, bought, paid, burned, target: ORIGINAL - burned, buys, burns})
  }
  return {blocks, frames}
}

export function elapsed(block) {
  return Number.isSafeInteger(block.start) && Number.isSafeInteger(block.end) && block.end >= block.start
    ? block.end - block.start : null
}

// SOL per token, expressed to 15 decimals to display small execution prices.
export function price(cost, units) {
  if (units <= 0n) return null
  const scaled = (cost * 10n**12n + units/2n) / units
  return (scaled / 10n**15n) + '.' + (scaled % 10n**15n).toString().padStart(15,'0')
}
