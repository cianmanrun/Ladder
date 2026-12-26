import { full, short, usd } from './model.mjs'
export const $ = (id) => document.getElementById(id),
  root = document.body.dataset.root
export const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
export const link = (url, label) =>
  '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(label) + '</a>'
export const abbr = (x) => x.slice(0, 5) + '…' + x.slice(-5)
export const facts = (items) =>
  '<div class="facts">' +
  items.map(([a, b]) => '<div><small>' + esc(a) + '</small><b>' + esc(b) + '</b></div>').join('') +
  '</div>'
export const table = (cols, rows) =>
  '<table><thead><tr>' +
  cols.map((c) => '<th>' + esc(c) + '</th>').join('') +
  '</tr></thead><tbody>' +
  rows
    .map(
      (row) =>
        '<tr>' + row.map((v, i) => '<td data-label="' + esc(cols[i]) + '">' + v + '</td>').join('') + '</tr>',
    )
    .join('') +
  '</tbody></table>'
export function valid(s, len = 32) {
  const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
  if (!s || s.length > len * 1.4 || s.length < len) return false
  let n = 0n
  for (const c of s) {
    let digit = alphabet.indexOf(c)
    if (digit < 0) return false
    n = n * 58n + BigInt(digit)
  }
  return (n ? Math.ceil(n.toString(2).length / 8) : 0) + s.match(/^1*/)[0].length === len
}
export async function request(url, options = {}) {
  const res = await fetch(url, { ...options, signal: AbortSignal.timeout(10000) })
  if (!res.ok) throw Error('HTTP ' + res.status)
  return res.json()
}
export async function rpc(method, params) {
  const opts = {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  }
  for (const api of ['https://solana-rpc.publicnode.com', 'https://api.mainnet-beta.solana.com']) {
    try {
      const j = await request(api, opts)
      if (j.result != null) return j.result
    } catch {}
  }
  throw Error('No result from Solana. Check the address or retry in a moment.')
}
export async function supplyInfo(mint) {
  const r = await rpc('getMultipleAccounts', [[mint], { commitment: 'finalized', encoding: 'jsonParsed' }])
  const a = r.value[0]
  if (!a || a.data?.parsed?.type !== 'mint' || !['spl-token', 'spl-token-2022'].includes(a.data.program))
    throw Error('The account is not a token mint.')
  const { supply, decimals } = a.data.parsed.info
  return {
    slot: r.context.slot,
    raw: BigInt(supply),
    decimals,
    amount: Number(supply) / 10 ** decimals,
    program: a.owner,
  }
}
export async function coin(mint) {
  if (!valid(mint)) throw Error('Invalid mint address.')
  const [chain, market] = await Promise.allSettled([
    supplyInfo(mint),
    request('https://api.dexscreener.com/tokens/v1/solana/' + mint),
  ])
  const supply = Number(chain.value?.amount)
  const pair = (Array.isArray(market.value) ? market.value : [])
    .filter(
      (p) =>
        p.chainId === 'solana' &&
        p.baseToken?.address === mint &&
        Number.isFinite(+p.priceUsd) &&
        +p.priceUsd > 0,
    )
    .sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0))[0]
  if (!pair && !Number.isFinite(supply)) throw Error('No mint or price found. Check the address or retry.')
  return {
    mint,
    supply,
    slot: chain.value?.slot,
    price: +pair?.priceUsd,
    symbol: pair?.baseToken.symbol || abbr(mint),
    name: pair?.baseToken.name || 'Solana token',
    pair: pair?.pairAddress,
    value: supply * +pair?.priceUsd,
  }
}
export function saved() {
  try {
    const list = JSON.parse(localStorage.getItem('one-dollar.watch.v1') || '[]')
    return Array.isArray(list) ? list.filter((x) => valid(x)).slice(0, 12) : []
  } catch {
    return []
  }
}
const toggle = () => {
  $('menu').setAttribute('aria-expanded', $('nav').classList.toggle('open'))
}
$('menu').onclick = toggle
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && $('nav').classList.contains('open')) toggle()
})
document.addEventListener('click', (e) => {
  if (!e.target.closest('.top') && $('nav').classList.contains('open')) toggle()
})
if ($('lookup'))
  $('lookup').onsubmit = (e) => {
    e.preventDefault()
    const mint = $('lookup').querySelector('input').value.trim()
    if (!valid(mint)) {
      $('lookup-status').textContent = 'Enter a valid Solana token mint address.'
      return
    }
    location.assign(root + 'coin/?mint=' + mint)
  }
async function watch() {
  const list = saved()
  if (!list.length) {
    $('watch').innerHTML =
      '<p class="message">No saved coins. <a href="#find">Look up a mint</a> to follow its price and supply on this device.</p>'
    return
  }
  $('watch').textContent = 'Reading public markets…'
  const coins = await Promise.all(list.map((mint) => coin(mint).catch(() => ({ mint }))))
  function draw(by) {
    coins.sort((a, b) => (b[by] || 0) - (a[by] || 0))
    $('watch').innerHTML = table(
      ['Coin', 'USD price', 'Valuation', 'At $1 per token'],
      coins.map((c) => [
        '<a href="' + root + 'coin/?mint=' + c.mint + '">' + esc(c.symbol || abbr(c.mint)) + '</a>',
        c.price ? usd(c.price) : 'No quote',
        c.value ? '$' + short(c.value) : 'Unavailable',
        Number.isFinite(c.supply) ? '$' + short(c.supply) : 'Unavailable',
      ]),
    )
  }
  draw('price')
  if ($('sort'))
    $('sort').onclick = (e) => {
      if (!e.target.dataset.by) return
      for (const b of $('sort').children) b.setAttribute('aria-pressed', e.target === b)
      draw(e.target.dataset.by)
    }
}
if ($('watch')) {
  if (!saved().length && $('sort')) $('sort').hidden = true
  watch()
}

const shareLink = $('share-x')
if (location.hostname === 'cianmanrun.github.io') {
  const address = new URL(location.href)
  address.search = ''
  if (valid(new URLSearchParams(location.search).get('mint')))
    address.searchParams.set('mint', new URLSearchParams(location.search).get('mint'))
  address.hash = ''
  shareLink.href = 'https://x.com/intent/post?url=' + encodeURIComponent(address.toString())
}
