import { session } from './session.js?v=bo11'
import { $, facts, valid } from './common.js?v=bo7'
const val = (id) => $(id).value.trim(),
  message = (s) => ($('plan-msg').textContent = s)
let image = '',
  draft
function amount() {
  const v = val('first').replace(',', '.') || '0'
  if (!/^(?:[0-9]+(?:\.[0-9]{0,9})?|\.[0-9]{1,9})$/.test(v) || Number(v) > 20) return null
  return Math.round(Number(v) * 1e9)
}
$('plan').oninput = () => {
  $('symbol').value = $('symbol')
    .value.toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
  const n = amount()
  $('buy').textContent = n === null ? '0–20 SOL' : n / 1e9 + ' SOL'
  $('cost').textContent = n === null ? 'Check first buy' : (n + 10000000) / 1e9 + ' SOL'
  $('preview-name').textContent = val('name') || 'Your coin'
  $('preview-ticker').textContent = '$' + (val('symbol') || 'TICKER')
  $('preview-initial').textContent = Array.from(val('name') || val('symbol') || '?')[0].toUpperCase()
  $('preview-description').textContent = val('description')
  $('preview-description').hidden = !val('description')
  $('preview-buy').textContent = $('buy').textContent
  message('')
}
$('pick').onclick = () => $('file').click()
$('file').onchange = async () => {
  const f = $('file').files[0]
  if (!f) return
  $('file').value = ''
  image = ''
  $('preview-image').hidden = true
  $('picture').hidden = true
  if (!/^image\/(png|jpeg|webp|gif)$/.test(f.type) || f.size > 12e6)
    return message('Choose a PNG, JPG, GIF or WebP image under 12 MB.')
  $('pick').disabled = true
  try {
    const im = await createImageBitmap(f),
      side = Math.min(im.width, im.height),
      c = document.createElement('canvas')
    c.width = c.height = 512
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, 512, 512)
    ctx.drawImage(im, (im.width - side) / 2, (im.height - side) / 2, side, side, 0, 0, 512, 512)
    im.close()
    for (const quality of [0.92,0.82,0.68,0.50,0.32]) {
      image = c.toDataURL('image/jpeg', quality)
      if (image.length < 128000) break
    }
    if (image.length >= 128000) throw Error('Oversize')
    $('preview-image').src = image
    $('preview-image').hidden = false
    $('picture').src = image
    $('picture').hidden = false
    message('')
  } catch {
    image=''
    message('Cannot read this image. Try another file.')
  } finally {
    $('pick').disabled = false
  }
}
$('plan').onsubmit = (e) => {
  e.preventDefault()
  if(!connection?.ready())return
  const fail = (id, s) => {
    $(id).focus()
    message(s)
  }
  if (!image) return fail('pick', 'Choose your token artwork.')
  if (!val('name') || new TextEncoder().encode(val('name')).length > 24)
    return fail('name', 'Use a name between 1 and 24 UTF-8 bytes.')
  if (!val('symbol')) return fail('symbol', 'Enter a ticker with letters or numbers.')
  const x = val('social')
    .replace(/^(?:https:\/\/)?(?:www\.)?(?:x|twitter)\.com\//i, '')
    .replace(/\/$/, '')
  if (val('social') && !/^[A-Za-z0-9_]{1,15}$/.test(x))
    return fail('social', 'Use a profile URL such as https://x.com/yourname.')
  const n = amount()
  if (n === null) return fail('first', 'First buy must be between 0 and 20 SOL with at most nine decimals.')
  if (!valid(val('reserve')) || val('reserve')===connection.address() || ['11111111111111111111111111111111','GrVpMYBjoBRzK73scmnR45F74q862SzYnZpUhdgGt9jq'].includes(val('reserve')))
    return fail('reserve', 'Use a separate, valid Solana reserve address you control.')
  draft = {
    format: 'burnone-plan/2',
    reserve: val('reserve'),
    status: 'draft',
    name: val('name'),
    symbol: val('symbol'),
    description: val('description'),
    social: x ? 'https://x.com/' + x : '',
    image,
    firstBuyLamports: n,
    reserveLamports: 10000000,
    supply: 1000000000,
    plannedFees: { coinPercent: 80, protocolPercent: 20 },
    plannedDrawdowns: [10, 20, 30, 40],
    recoveryPercent: [50, 100],
  }
  $('review-data').innerHTML = facts([
    ['Name', draft.name],
    ['Ticker', draft.symbol],
    ['First buy', n / 1e9 + ' SOL'],
    ['Reserve', '0.01 SOL'],
    ['Supply', '1 billion'],
    ['Creator fees', '80 / 20'],
  ])
  $('destinations').textContent='Coin reserve · '+(draft.reserve || 'Enter a public address to publish')+' · Protocol reserve · GrVpMYBjoBRzK73scmnR45F74q862SzYnZpUhdgGt9jq'
  if (!localStorage.getItem('burnone.pending.v1')) {
    $('send-status').textContent=''
    $('receipt').replaceChildren()
  }
  $('review').showModal()
}
$('back').onclick = () => $('review').close()
$('download').onclick = () => {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' }))
  a.download = draft.symbol + '-plan.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 3000)
}

let attempt, fingerprint
const connection=session(async (sdk,w,ui)=>{
  if(!draft || !valid(draft.reserve)) throw Error('Close this window and enter a valid reserve wallet address.')
  const key=String(w.user)+JSON.stringify(draft)
  if(fingerprint!==key){ attempt={};fingerprint=key }
  await sdk.launch(w,draft,ui,attempt)
})
