import { coinAccount } from './ata.js'
import { supplyInfo, $, valid, abbr, link, coin, root, saved, rpc, facts, esc } from './common.js?v=bo7'
import { usd, short, full } from './model.mjs'
const mint = new URLSearchParams(location.search).get('mint')
async function requestOwner(owner, mint) {
  const response = await fetch('https://api.mainnet-beta.solana.com', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'getTokenAccountsByOwner',
      params: [owner, { mint }, { commitment: 'finalized', encoding: 'jsonParsed' }],
    }),
    signal: AbortSignal.timeout(5000),
  })
  const { result } = await response.json()
  if (!Array.isArray(result?.value)) throw Error('Index unavailable')
  return result
}
let data
async function load() {
  if (!valid(mint)) {
    $('title').textContent = 'Check a Solana coin'
    $('current').hidden = true
    $('balance').closest('section').hidden = true
    return
  }
  $('address').textContent = mint
  $('tools').innerHTML =
    link('https://solscan.io/token/' + mint, 'Solscan') +
    '<button class="text" id="copy">Copy address</button><button class="text" id="refresh">Refresh</button>'
  $('copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(mint)
      $('copy').textContent = 'Copied'
    } catch {
      $('copy').textContent = 'Select the address above'
    }
  }
  $('refresh').onclick = load
  $('refresh').disabled = true
  $('result').textContent = 'Reading supply and price…'
  try {
    data = await coin(mint)
    const { name, symbol, price, supply, value, pair, slot } = data
    $('title').textContent = $('title').dataset.verifiedName || (name.toLowerCase() === symbol.toLowerCase() ? name : name + ' · ' + symbol)
    if (!$('title').dataset.verifiedName) document.title = symbol + ' · BurnOne'
    if (valid(pair))
      $('tools').insertAdjacentHTML(
        'beforeend',
        link('https://dexscreener.com/solana/' + pair, 'DEX Screener'),
      )
    $('tools').insertAdjacentHTML('beforeend', '<button id="save">Save coin</button>')
    const toggleLabel = () => {
      $('save').textContent = saved().includes(mint) ? 'Remove from watchlist' : 'Save coin'
    }
    toggleLabel()
    $('save').onclick = () => {
      const list = saved()
      if (!list.includes(mint) && list.length >= 12) {
        $('save').textContent = 'Watchlist full (12)'
        return
      }
      const next = list.includes(mint) ? list.filter((x) => x !== mint) : [mint, ...list]
      try {
        localStorage.setItem('one-dollar.watch.v1', JSON.stringify(next))
        toggleLabel()
      } catch {
        $('save').textContent = 'Storage unavailable'
      }
    }
    const priced = Number.isFinite(value) && supply > 0
    const gap = supply - value
    $('result').innerHTML =
      facts([
        ['USD price', price ? usd(price) : 'No indexed pair'],
        ['Total supply', Number.isFinite(supply) ? full(supply) : 'Unavailable'],
        ['Total valuation', priced ? '$' + short(value) : 'Unavailable'],
        ['Valuation at $1', supply ? '$' + short(supply) : 'Unavailable'],
        ['Price as % of $1', price ? full(price * 100) + '%' : 'No quote'],
        [gap < 0 ? 'Above target' : 'Valuation gap', priced ? '$' + short(Math.abs(gap)) : 'Unavailable'],
      ]) +
      (priced
        ? '<p>' +
          (price >= 1
            ? 'The latest quoted price has reached or exceeded $1.'
            : 'If valuation stayed fixed, the supply would have to fall by ' +
              full((1 - price) * 100) +
              '% to imply $1 per token. This is a calculation, not a prediction.') +
          '</p>'
        : '<p>Both a nonzero token supply and an indexed price are needed for a comparison.</p>') +
      '<p>Read at ' +
      new Date().toISOString().slice(11, 19) +
      ' UTC' +
      (slot ? ' · Solana slot ' + full(slot) : '') +
      (price ? ' · Highest-liquidity indexed base pair' : '') +
      '</p>'
  } catch (err) {
    $('result').textContent = err.message
  } finally {
    $('refresh').disabled = false
  }
}
$('balance').onsubmit = async (e) => {
  e.preventDefault()
  const owner = e.target.querySelector('input').value.trim(),
    s = $('balance-status')
  $('share').textContent = ''
  $('impact').hidden = true
  if (!valid(owner) || !valid(mint)) {
    s.textContent = 'Enter a valid Solana wallet address.'
    return
  }
  const submit = e.target.querySelector('button')
  submit.disabled = true
  s.textContent = 'Reading finalized token accounts…'
  try {
    const b = await supplyInfo(mint)
    let a,
      limited = false
    try {
      a = await requestOwner(owner, mint)
    } catch {
      limited = true
      const ata = await coinAccount(owner, b.program, mint)
      a = await rpc('getMultipleAccounts', [[ata], { encoding: 'jsonParsed', commitment: 'finalized' }])
      a.value = a.value.filter(Boolean).map((account) => ({ account }))
    }
    for (const row of a.value) {
      const t = row.account.data.parsed.info
      if (t.owner !== owner || t.mint !== mint) throw Error('Account does not match the wallet and token.')
    }
    const n = a.value.reduce((sum, row) => sum + BigInt(row.account.data.parsed.info.tokenAmount.amount), 0n)
    const supply = b.raw
    $('share').innerHTML = facts([
      ['Tokens held', full(Number(n) / 10 ** b.decimals)],
      ['Supply share', supply ? Number((BigInt(100) * n * 10000000000n) / supply) / 1e10 + '%' : 'No supply'],
    ])
    if (n > 0n && supply > n) {
      const retire = $('retire')
      const pc = (Number(n) / Number(supply)) * 100
      retire.max = Math.min(99, Math.floor(100 - pc))
      retire.value = Math.min(+retire.max, 10)
      retire.oninput = () => {
        const burn = +retire.value
        $('pct').textContent = burn + '%'
        retire.style.setProperty('--pc', burn + '%')
        $('change').innerHTML = facts([
          ['Before', +pc.toPrecision(6) + '%'],
          ['After', +((pc * 100) / (100 - burn)).toPrecision(6) + '%'],
          ['Relative change', full((burn * 100) / (100 - burn)) + '%'],
        ])
      }
      $('impact').hidden = false
      retire.oninput()
    }
    s.textContent =
      (limited
        ? 'Default token account only. Other token accounts are not included.'
        : a.value.length + ' matching account(s)') +
      ' · Solana slot ' +
      full(a.context.slot)
  } catch (err) {
    s.textContent = err.message
  } finally {
    submit.disabled = false
  }
}
load()
