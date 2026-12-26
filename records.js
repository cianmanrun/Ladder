import { $, esc, link, table, facts, rpc, root, request, abbr } from './common.js?v=od1'
import { short, full, usd } from './model.mjs'
const cash = (v) => '$' + short(v)
const utc = (t) => new Date(t).toISOString().slice(0, 16).replace('T', ' ')
const picture = (c) =>
  c.pic ? '<img src="' + root + esc(c.pic) + '" alt="">' : '<span class="monogram">L</span>'
const detail = (c) => root + 'c/' + c.mint + '/'
const labels = {
  buy: 'Buy',
  burn: 'Burn',
  'fee collection': 'Fee collection',
  launch: 'Launch',
  failed: 'Failed',
}
const archiveUrl = (c) => root + 'data/' + c.mint + '/'
function directory(items) {
  function draw(by) {
    const list = [...items].sort((a, b) => b[by] - a[by])
    $('references').innerHTML = table(
      ['Coin', 'Market cap', 'At $1', 'Buys', 'Burns', 'Tokens burned'],
      list.map((c) => [
        '<a class="coin-id" href="' +
          detail(c) +
          '">' +
          picture(c) +
          '<span><b>' +
          esc(c.name) +
          '</b><small>' +
          esc(c.symbol) +
          '</small></span></a>',
        cash(c.cap),
        cash(c.supply),
        c.buys,
        c.burns,
        short(c.burned) + ' · ' + (c.burned / 1e7).toFixed(2) + '%',
      ]),
    )
  }
  draw('cap')
  if ($('ref-sort'))
    $('ref-sort').onclick = (e) => {
      if (!e.target.dataset.by) return
      for (const b of $('ref-sort').children) b.setAttribute('aria-pressed', b === e.target)
      draw(e.target.dataset.by)
    }
}
async function ledger(items) {
  const all = (
    await Promise.all(
      items.map(async (c) => (await request(archiveUrl(c) + 'events.json')).map((row) => ({ row, c }))),
    )
  )
    .flat()
    .sort((a, b) => +b.row[1] - a.row[1])
  const mint = $('token'),
    type = $('type'),
    search = $('search'),
    size = 10
  let page = 0
  if (mint)
    mint.innerHTML =
      '<option value="">All coins</option>' +
      items.map((c) => '<option value="' + c.mint + '">' + esc(c.symbol) + '</option>').join('')
  type.innerHTML =
    '<option value="">All events</option>' +
    Object.entries(labels)
      .filter(([k]) => all.some((a) => a.row[3] === k))
      .map(([k, v]) => '<option value="' + k + '">' + v + '</option>')
      .join('')
  function draw() {
    const q = search.value.trim().toLowerCase()
    const records = all.filter(
      ({ row: r, c }) =>
        (!mint?.value || mint.value === c.mint) &&
        (!type.value || type.value === r[3]) &&
        (!q || r[2].toLowerCase().includes(q) || r[1].includes(q)),
    )
    const pages = Math.ceil(records.length / size)
    if (!pages) {
      $('ledger').innerHTML = '<p class="message">No records match these filters.</p>'
      return
    }
    const rows = records.slice(page * size, (page + 1) * size).map(({ row: r, c }) => {
      const [time, slot, sig, kind, tokens, delta, memo, paid] = r
      let why = memo.replace(/^.*?ladder \| /, '').split(' | ')[0]
      if (kind === 'fee collection') why = Number(paid) / 1e9 + ' SOL to Ladder'
      if (kind === 'launch') why = 'Initial reserve'
      const label = kind === 'burn' ? '<a href="' + root + 'proof/?sig=' + sig + '">Verify</a>' : ''
      return [
        '<span>' + utc(time) + '<small>Slot ' + esc(slot) + '</small></span>',
        '<a href="' + detail(c) + '">' + esc(c.symbol) + '</a>',
        '<span>' + labels[kind] + '<small>' + esc(why) + '</small></span>',
        tokens ? full(+tokens / 1e6) : '—',
        delta ? (+delta / 1e9).toFixed(9) : '—',
        '<span>' + label + ' ' + link('https://solscan.io/tx/' + sig, 'Solscan') + '</span>',
      ]
    })
    $('ledger').innerHTML =
      table(['UTC', 'Coin', 'Event', 'Token change', 'Wallet SOL change', 'Record'], rows) +
      '<div class="pages"><button class="plain" id="previous">Previous</button><span>' +
      (page + 1) +
      ' / ' +
      pages +
      ' · ' +
      records.length +
      ' events</span><button class="plain" id="next">Next</button></div>'
    const flip = (i) => {
      page += i
      draw()
      $('ledger').scrollIntoView({ block: 'start' })
    }
    $('previous').disabled = page === 0
    $('next').disabled = page + 1 === pages
    $('previous').onclick = () => flip(-1)
    $('next').onclick = () => flip(1)
  }
  for (const el of [mint, type, search])
    if (el)
      el.oninput = () => {
        page = 0
        draw()
      }
  draw()
}
function graph(c, main) {
  const el = $('market-chart'),
    choices = main ? ['15m', '1h', '6h', '24h', 'all'] : ['15m', '1h', 'all']
  let data,
    active,
    hover = null
  $('ranges').innerHTML = choices
    .map((r) => '<button data-r="' + r + '">' + (r === 'all' ? 'All' : r) + '</button>')
    .join('')
  el.tabIndex = 0
  el.setAttribute('role', 'group')
  el.setAttribute('aria-label', 'Archived market cap. Use left and right arrows to inspect points.')
  function draw() {
    if (!data) return
    const { line, marks = [] } = data
    if (!line.length) {
      el.textContent = 'No archived points for this range.'
      return
    }
    const w = el.clientWidth,
      h = el.clientHeight,
      top = 15,
      b = h - 29,
      right = w - 59
    const start = line[0][0],
      end = line.at(-1)[0],
      values = line.concat(marks.map((m) => [m[0], m[2]])).map((pt) => pt[1])
    const hi = Math.max(...values),
      low = Math.min(...values),
      dy = Math.max(1, hi - low)
    const x = (t) => 6 + ((right - 13) * (t - start)) / Math.max(end - start, 1),
      y = (v) => b - 9 - ((v - low) / dy) * (b - top - 20)
    const path = line.map(([t, v]) => x(t).toFixed(2) + ',' + y(v).toFixed(2)).join(' ')
    const label = (x, y, t, anchor = 'start') =>
      '<text x="' +
      x +
      '" y="' +
      y +
      '" font-size="12" text-anchor="' +
      anchor +
      '" fill="#555">' +
      esc(t) +
      '</text>'
    let svg = ''
    for (let i = 0; i < 5; i++) {
      const val = low + (dy * i) / 4
      svg +=
        '<path d="M4 ' +
        y(val) +
        ' H' +
        right +
        '" stroke="#e9e9e9"/>' +
        label(w - 1, y(val) + 4, cash(val), 'end')
    }
    svg += '<polyline fill="none" stroke="#101010" stroke-width="1.65" points="' + path + '"/>'
    for (const [t, k, v] of marks) {
      if (t < start || t > end) continue
      svg += k
        ? '<circle cx="' + x(t) + '" cy="' + y(v) + '" r="4" fill="#111" stroke="#fff"/>'
        : '<rect x="' +
          (x(t) - 4) +
          '" y="' +
          (y(v) - 4) +
          '" width="8" height="8" fill="#ec5414" stroke="white"/>'
    }
    const i = hover ?? line.length - 1,
      [t, v] = line[i]
    if (hover !== null)
      svg +=
        '<line x1="' +
        x(t) +
        '" x2="' +
        x(t) +
        '" y1="' +
        top +
        '" y2="' +
        b +
        '" stroke="#aaa" stroke-dasharray="3 3"/>'
    svg += '<circle cx="' + x(t) + '" cy="' + y(v) + '" r="4" stroke="black" stroke-width="2" fill="white"/>'
    el.innerHTML =
      '<svg viewBox="0 0 ' +
      w +
      ' ' +
      h +
      '">' +
      svg +
      label(4, h - 3, utc(start * 1000).slice(5)) +
      label(right, h - 3, utc(end * 1000).slice(5), 'end') +
      '</svg>'
    $('point').textContent = utc(t * 1000) + ' UTC · ' + usd(v)
  }
  async function show(range) {
    active = range
    hover = null
    data = null
    el.textContent = 'Reading chart…'
    for (const btn of $('ranges').children) btn.setAttribute('aria-pressed', btn.dataset.r === range)
    try {
      const r = await request(archiveUrl(c) + range + '.json')
      if (active === range) {
        data = r
        draw()
      }
    } catch {
      if (active === range) el.textContent = 'Chart unavailable. Choose a range to retry.'
    }
  }
  $('ranges').onclick = (e) => {
    if (e.target.dataset.r) show(e.target.dataset.r)
  }
  el.onpointermove = (e) => {
    if (!data?.line.length) return
    const a = data.line,
      target =
        a[0][0] +
        ((e.clientX - el.getBoundingClientRect().left - 6) / (el.clientWidth - 72)) * (a.at(-1)[0] - a[0][0])
    const i = a.reduce(
      (best, pt, i) => (Math.abs(pt[0] - target) < Math.abs(a[best][0] - target) ? i : best),
      0,
    )
    if (i !== hover) {
      hover = i
      draw()
    }
  }
  el.onpointerleave = () => {
    hover = null
    draw()
  }
  el.onkeydown = (e) => {
    if (data && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault()
      hover = Math.min(
        data.line.length - 1,
        Math.max(0, (hover ?? data.line.length - 1) + (e.key === 'ArrowRight' ? 1 : -1)),
      )
      draw()
    }
  }
  new ResizeObserver(draw).observe(el)
  show('all')
}
function accounts(c) {
  const draw = (a) => {
    $('compare').innerHTML = table(
      ['Metric', 'Archive', 'Solana now'],
      ['Available SOL', 'Held tokens', 'Total supply'].map((t, i) => [
        t,
        full([c.ready, c.held, c.supply][i]),
        a ? full(a[i]) : '—',
      ]),
    )
  }
  draw()
  $('ask').onclick = async () => {
    $('ask').disabled = true
    $('compare-status').textContent = 'Checking finalized balances…'
    try {
      const r = await rpc('getMultipleAccounts', [
        [c.owner, c.account, c.mint],
        { encoding: 'jsonParsed', commitment: 'finalized' },
      ])
      const [w, t, m] = r.value
      const info = m.data.parsed.info
      if (t && (t.data.parsed.info.mint !== c.mint || t.data.parsed.info.owner !== c.owner))
        throw Error('Token account does not match the captured wallet.')
      draw([
        Math.max(0, w.lamports / 1e9 - c.gas),
        Number(t?.data.parsed.info.tokenAmount.uiAmountString || 0),
        Number(info.supply) / 10 ** info.decimals,
      ])
      $('compare-status').textContent =
        'Slot ' + full(r.context.slot) + ' · Available SOL excludes the original ' + c.gas + ' SOL reserve.'
    } catch (e) {
      $('compare-status').textContent = e.message
    } finally {
      $('ask').disabled = false
    }
  }
}
async function record(c, main) {
  const d = await request(archiveUrl(c) + 'state.json')
  $('identity').innerHTML = picture(c) + '<h1>' + esc(c.name) + '</h1>'
  $('coin-links').innerHTML =
    '<a href="' +
    root +
    'coin/?mint=' +
    c.mint +
    '">Check current valuation</a> ' +
    link('https://solscan.io/account/' + c.owner, 'Wallet') +
    link('https://solscan.io/token/' + c.mint, 'Mint') +
    link('https://pump.fun/coin/' + c.mint, 'pump.fun') +
    (c.sig ? link('https://solscan.io/tx/' + c.sig, 'Launch') : '') +
    (c.cx && /^https:\/\/x\.com\//.test(c.cx) ? link(c.cx, 'X') : '') +
    '<button id="copy" class="text">Copy mint</button>'
  $('copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(c.mint)
      $('copy').textContent = 'Copied'
    } catch {
      $('copy').textContent = c.mint
    }
  }
  if (c.about) $('coin-links').insertAdjacentHTML('afterend', '<p>' + esc(c.about) + '</p>')
  $('metrics').innerHTML = facts([
    ['Market cap', usd(c.cap)],
    ['Valuation at $1', cash(c.supply)],
    ['Supply burned by strategy', (c.burned / 1e7).toFixed(3) + '%'],
    ['Buys', c.buys],
    ['Burns', c.burns],
    ['Tokens burned', full(c.burned)],
  ])
  const items = [
    ['Buy spending', full(c.spent) + ' SOL'],
    ['Reference high', usd(c.high)],
    ['Next burn at capture', d.on >= 19 ? 'At top' : usd(1e9 / 2 ** (18 - d.on))],
  ]
  if (!main) items.push(['Fees collected', c.fees + ' SOL'], ['Sent to Ladder', c.toLadder + ' SOL'])
  $('strategy').innerHTML =
    '<p>This sample bought on drawdowns and burned its inventory when market cap crossed a doubling milestone. This is different from the proposed One Dollar recovery rule.</p>' +
    facts(items) +
    table(
      ['Drawdown', 'Trigger', 'Planned SOL at capture'],
      d.waiting.map((x) => [
        x.down + '%',
        usd(x.usd),
        x.done ? 'Executed' : x.spend >= 0.003 ? full(x.spend) : 'Waiting for fees',
      ]),
    )
  $('reached').innerHTML = table(
    ['Milestone', 'First reached (UTC)', 'Burns', 'Tokens burned', 'Last burn'],
    Object.entries(d.reached || {}).map(([k, v]) => [
      cash(1e9 / 2 ** (19 - Number(k))),
      utc(v.at),
      v.n,
      full(v.burned),
      v.last ? link('https://solscan.io/tx/' + v.last, 'Solscan') : '—',
    ]),
  )
  graph(c, main)
  accounts(c)
}
async function init() {
  const records = await request(root + 'data/coins.json')
  if ($('references')) directory(records)
  if ($('reference-summary')) {
    const projects = records.slice(1)
    const sum = (k) => projects.reduce((v, c) => v + c[k], 0)
    $('reference-summary').innerHTML = facts([
      ['Independent launches', projects.length],
      ['Project buys / burns', sum('buys') + ' / ' + sum('burns')],
      ['Fees sent to Ladder', sum('toLadder').toFixed(9) + ' SOL'],
    ])
  }
  if ($('identity')) {
    const mint = location.pathname
      .split('/')
      .filter(Boolean)
      .filter((v) => v !== 'index.html')
      .at(-1)
    const c = records.find((c) => c.mint === mint)
    await record(c, records.indexOf(c) === 0)
    await ledger([c])
  } else if ($('ledger')) await ledger(records)
}
init().catch(() => {
  ;($('ledger') || $('references')).innerHTML = '<p>Archive unavailable. Please reload to try again.</p>'
})
