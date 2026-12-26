// Standard associated token address derivation from the archived client.
const A58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz',
  P = 2n ** 255n - 19n,
  D = 37095705934669439343138083508754565189542113879843219016388785533085940283555n
const un58 = (s) => {
    let n = 0n
    for (const c of s) n = n * 58n + BigInt(A58.indexOf(c))
    const b = new Uint8Array(32)
    for (let i = 31; i >= 0; i--) {
      b[i] = Number(n & 255n)
      n >>= 8n
    }
    return n ? null : b
  },
  to58 = (b) => {
    let n = 0n,
      s = ''
    for (const x of b) n = (n << 8n) | BigInt(x)
    for (; n; n /= 58n) s = A58[Number(n % 58n)] + s
    for (const x of b) {
      if (x) break
      s = '1' + s
    }
    return s
  }
const curve = (b) => {
  let y = 0n
  for (let i = 31; i >= 0; i--) y = (y << 8n) | BigInt(i === 31 ? b[i] & 127 : b[i])
  let a = ((y * y - 1n) * (((D * y) % P) * y + 1n)) % P,
    r = 1n
  if (!a) return true
  for (let e = (P - 1n) / 2n; e; e >>= 1n, a = (a * a) % P) if (e & 1n) r = (r * a) % P
  return r === 1n
} // a real public key? coin accounts never are
export async function coinAccount(address, program, token) {
  const owner = un58(address),
    prog = un58('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL'),
    coins = un58(program),
    mint = un58(token),
    tail = new TextEncoder().encode('ProgramDerivedAddress')
  for (let bump = 255; bump >= 0; bump--) {
    const h = new Uint8Array(
      await crypto.subtle.digest(
        'SHA-256',
        new Uint8Array([...owner, ...coins, ...mint, bump, ...prog, ...tail]),
      ),
    )
    if (!curve(h)) return to58(h)
  }
}
