import { $, valid, abbr, esc, link, rpc, table } from './common.js?v=od1'
const form = $('verify'),
  input = form.querySelector('input'),
  submit = form.querySelector('button')
const sig = new URLSearchParams(location.search).get('sig')
const programs = [
  'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
  'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',
]
const address = (x, kind = 'account') =>
  valid(x) ? link('https://solscan.io/' + kind + '/' + x, abbr(x)) : 'Unknown'
form.onsubmit = async (e) => {
  e.preventDefault()
  const id = input.value.trim(),
    out = $('proof'),
    s = $('verify-status')
  out.textContent = ''
  if (!valid(id, 64)) {
    s.textContent = 'Enter a 64-byte Solana signature in base58.'
    return
  }
  s.textContent = 'Checking finalized transaction…'
  submit.disabled = $('sample').disabled = true
  try {
    const tx = await rpc('getTransaction', [
      id,
      { encoding: 'jsonParsed', commitment: 'finalized', maxSupportedTransactionVersion: 1 },
    ])
    if (tx.transaction?.signatures?.[0] !== id || !tx.meta || tx.meta.err !== null)
      throw Error('No successful transaction. A failed transaction cannot burn tokens.')
    const list = [
      ...tx.transaction.message.instructions,
      ...(tx.meta.innerInstructions || []).flatMap((g) => g.instructions),
    ]
    const burns = list.filter(
      (i) => programs.includes(i.programId) && ['burn', 'burnChecked'].includes(i.parsed?.type),
    )
    const rows = burns.map((i) => {
      const a = i.parsed.info
      const decimals =
        a.tokenAmount?.decimals ??
        (tx.meta.preTokenBalances || []).find((t) => t.mint === a.mint)?.uiTokenAmount.decimals
      const raw = String(a.tokenAmount?.amount ?? a.amount)
      const str = raw.padStart((decimals || 0) + 1, '0')
      const amount =
        decimals === undefined
          ? raw + ' base units'
          : decimals
            ? str.slice(0, -decimals) + '.' + str.slice(-decimals)
            : str
      return [
        address(a.mint, 'token'),
        esc(amount),
        address(a.authority || a.multisigAuthority),
        esc(i.parsed.type),
      ]
    })
    s.textContent = rows.length
      ? 'Finalized · ' + rows.length + ' burn instruction(s) · slot ' + tx.slot
      : 'Finalized. No parsed SPL burn instruction found.'
    out.innerHTML =
      (rows.length ? table(['Mint', 'Amount', 'Authority', 'Instruction'], rows) : '') +
      link('https://solscan.io/tx/' + id, 'Inspect the transaction on Solscan')
  } catch (err) {
    s.textContent = err.message
    out.innerHTML = link('https://solscan.io/tx/' + id, 'Check the signature on Solscan')
  } finally {
    submit.disabled = $('sample').disabled = false
  }
}
$('sample').onclick = () => {
  input.value = '36jPCTgNgHScJrUCrpJyts6GChPo3zc4F4SeznGGAZ79gRgFYdLHg9o1qryG3YwWXxH1TXvsvzYL9bnAewR1J5Sj'
  form.requestSubmit()
}
if (valid(sig, 64)) {
  input.value = sig
  form.requestSubmit()
}
