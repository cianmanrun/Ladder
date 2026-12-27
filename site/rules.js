import './lab.js?v=bo21'
import { $, facts, table } from './common.js?v=bo7'
import { budget } from './model.mjs'
const amount = (v) => +(v / 1e9).toFixed(9) + ' SOL'
const input = $('budget')
function update() {
  const s = input.value.trim()
  const n = +s
  if (!/^\d{1,6}(?:\.\d{0,9})?$/.test(s) || n <= 0) {
    $('fee-model').textContent = 'Enter a positive amount under 1 million SOL, with up to 9 decimals.'
    return
  }
  const plan = budget(Math.round(n * 1e9))
  $('fee-model').innerHTML =
    facts([
      ['Coin reserve', amount(plan.coin)],
      ['Protocol reserve', amount(plan.platform)],
      ['Unspent after four dips', amount(plan.left)],
    ]) +
    table(
      ['Drawdown', 'Buy budget', 'Coin reserve left'],
      plan.rows.map((row) => [row.percent + '%', amount(row.spend), amount(row.left)]),
    )
}
input.oninput = update
$('budget-reset').onclick = () => {
  input.value = '1'
  update()
}
update()
