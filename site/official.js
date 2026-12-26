import { valid } from './common.js?v=bo7'
const endpoint = 'https://raw.githubusercontent.com/cianmanrun/Ladder/token-config/token.json'
const buy = document.querySelector('.pump-buy'),
  button = document.querySelector('.official-ca')
let revision = 0,
  mint,
  timer,
  active = false,
  failures = 0
const listeners = new Set()
export function onToken(fn) {
  listeners.add(fn)
  if (mint !== undefined) fn(mint)
}
function label() {
  button.replaceChildren()
  button.disabled = !mint
  if (!mint) {
    button.textContent = 'CA TBA'
    button.title = 'Official $BURNONE address to be announced'
  } else {
    const copy = document.createElement('span')
    copy.textContent = 'Copy'
    button.append(copy, mint.slice(0, 4) + '…' + mint.slice(-4))
    button.title = mint
  }
  button.setAttribute('aria-label', mint ? 'Copy official $BURNONE address' : button.title)
}
button.onclick = async () => {
  const address = mint
  if (!address) return
  try {
    await navigator.clipboard.writeText(address)
    if (mint !== address) return
    clearTimeout(timer)
    button.textContent = 'Copied!'
    button.setAttribute('aria-label', 'Contract address copied')
    timer = setTimeout(label, 1400)
  } catch {
    if (mint === address) window.prompt('Copy the official $BURNONE address', address)
  }
}
function update(data) {
  const next = data?.officialMint
  if (
    !Number.isSafeInteger(data?.revision) ||
    data.revision < 1 ||
    !(next === null || (typeof next === 'string' && valid(next) && !/^1{32}$/.test(next)))
  )
    throw Error('Invalid token record')
  if (data.revision <= revision) return
  revision = data.revision
  document.documentElement.dataset.tokenRevision = revision
  if (next === mint) return
  mint = next
  clearTimeout(timer)
  buy.href = mint ? 'https://pump.fun/coin/' + mint : 'https://pump.fun/'
  buy.title = mint ? 'Buy $BURNONE on pump.fun' : 'Open pump.fun homepage'
  label()
  for (const fn of listeners) fn(mint)
}
const origin = 'https://api.github.com/repos/cianmanrun/Ladder/contents/token.json?ref=token-config'
const wake = 'https://ntfy.sh/b1-85fc31696b83f50d26b7e110322dbd2d/sse'
let notifications,
  interval,
  attempt = 0,
  failed = 0,
  lastPing = 0,
  lastCheck = 0,
  pending
async function read(url, primary) {
  const res = await fetch(url, {
    headers: primary ? { Accept: 'application/vnd.github.raw+json' } : {},
    cache: 'no-store',
    credentials: 'omit',
    signal: AbortSignal.timeout(primary ? 3800 : 5000),
  })
  if (!res.ok) throw Error('Address feed unavailable')
  return res.json()
}
async function poll() {
  if (document.hidden) return
  clearTimeout(interval)
  const id = ++attempt

  try {
    let data
    try {
      data = await read(origin + '&v=' + Date.now(), true)
    } catch {
      data = await read(endpoint, false)
    }
    if (id !== attempt) return
    update(data)
    failed = 0
    lastCheck = Date.now()
  } catch {
    if (id !== attempt) return
    failed++
    const status = document.getElementById('series-status')
    if (status && mint === undefined) status.textContent = 'Checking the official address. Retrying…'
  } finally {
    if (id === attempt && !document.hidden)
      interval = setTimeout(poll, failed ? Math.min(30000, 1000 * 2 ** Math.min(5, failed)) : 150000)
  }
}
function ping() {
  const now = Date.now()
  if (document.hidden) return
  if (now - lastPing < 6000) {
    clearTimeout(pending)
    pending = setTimeout(ping, 6010 - (now - lastPing))
    return
  }
  lastPing = now
  const before = revision
  poll()
  clearTimeout(pending)
  pending = setTimeout(() => {
    if (before === revision) poll()
  }, 2300)
}
function resume() {
  clearTimeout(interval)
  clearTimeout(pending)
  if (document.hidden) {
    ++attempt
    notifications?.close()
    notifications = null
    return
  }
  if (!notifications && typeof EventSource !== 'undefined') {
    notifications = new EventSource(wake)
    notifications.onmessage = ping
    notifications.onopen = () => {
      if (lastCheck && Date.now() - lastCheck > 15000) poll()
    }
  }
  poll()
}
document.addEventListener('visibilitychange', resume)
window.addEventListener('online', resume)
window.addEventListener('pageshow', (e) => {
  if (e.persisted) resume()
})
resume()
