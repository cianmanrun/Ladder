import { $, root, link, abbr, table } from './common.js?v=bo7'
import { formatUnits } from './ledger.mjs?v=bo16'
import { startTrail } from './trail.js?v=1'
import { BLOCK, ORIGINAL, analyse, elapsed, price } from './analytics.mjs'
const tokens = n => formatUnits(n,6)
const sol = n => formatUnits(n,9)
const stamp = t => Number.isSafeInteger(t) && Math.abs(t)<8640000000000
  ? new Date(t*1000).toISOString().slice(0,19).replace('T',' ')+' UTC' : 'Time unavailable'
const tx = r => link('https://solscan.io/tx/'+r.sig, abbr(r.sig))
const account = r => link('https://solscan.io/account/'+r.wallet, abbr(r.wallet))
const num = n => n.toLocaleString('en-US')
const caption = i => (i*10)+'M–'+((i+1)*10)+'M'
const pct = i => i+'–'+(i+1)+'%'
const row = (name,value) => '<div><dt>'+name+'</dt><dd>'+value+'</dd></div>'
const done = b => b.units === BLOCK
const summary = b => done(b) ? 'Complete' : (Number(b.units)*100/Number(BLOCK)).toFixed(2)+'% filled'
const decimal = (n,digits=3) => (Number(n)/1e9).toFixed(digits)
function duration(seconds){
  if(seconds === null)return 'Unavailable'
  const h=Math.floor(seconds/3600), m=Math.floor(seconds%3600/60)
  return (h?h+'h ':'')+(h||m?m+'m ':'')+seconds%60+'s'
}
let blocks=[], frames=[], selection=-1, position=0, clock, mint, fingerprint, selectedByUser=false
const trail=startTrail({tokens,sol,tx,stamp,duration,seek:i=>{
  pause()
  show(i)
  $('an-range').focus({preventScroll:true})
  $('replay').scrollIntoView()
}})
function compare(){
  const a=blocks[Number($('an-first').value)],b=blocks[Number($('an-second').value)]
  if(!a||!b||a===b){
    $('an-result').textContent='Choose two different intervals.'
    return
  }
  const delta=b.cost-a.cost
  const difference=(delta<0n?'−':delta>0n?'+':'')+sol(delta<0n?-delta:delta)
  const ratio=a.cost? (Number(b.cost)/Number(a.cost)).toFixed(2)+'× the cost of '+caption(a.index):'No cost ratio available'
  $('an-result').innerHTML=table(['Interval','Total SOL','Avg. SOL / token','Elapsed','Buybacks'],[a,b].map(x=>[
    caption(x.index),sol(x.cost),price(x.cost,x.units),duration(elapsed(x)),x.parts.length
  ]))+'<p>'+caption(b.index)+' · '+difference+' SOL · '+ratio+'</p>'
}
$('an-first').onchange=$('an-second').onchange=compare
$('an-swap').onclick=()=>{
  const first=$('an-first'),second=$('an-second')
  const value=first.value
  first.value=second.value
  second.value=value
  compare()
}
function choose(i){
  selection=i
  for (const [j,el] of [...$('an-bars').children].entries()) el.setAttribute('aria-pressed',String(j===i))
  const b=blocks[i]
  $('an-detail').innerHTML='<div class="an-key"><b>'+caption(i)+' tokens</b><span>'+summary(b)+'</span></div>'+
    '<strong>'+sol(b.cost)+' <small>SOL</small></strong><dl>'+
    row('Bought',tokens(b.units))+row('Avg. SOL / token',price(b.cost,b.units))+
    row('Elapsed',duration(elapsed(b)))+row('Buybacks',num(b.parts.length))+'</dl>'+
    '<p>'+stamp(b.start)+'<br>to '+stamp(b.end)+'</p>'
  $('an-summary').textContent='View '+b.parts.length+' buyback'+(b.parts.length===1?'':'s')+' for '+pct(i)
  $('an-parts').innerHTML='<p>Amounts cover this interval only. Split trades also show the full swap below each allocation.</p>'+
    table(['Time (UTC)','Wallet','Tokens','Cost (SOL)','Receipt','Replay'],b.parts.map(({r,units,cost,frame})=>[
      stamp(r.t).replace(' UTC',''),account(r),
      tokens(units)+(units===r.units?'':'<small>of '+tokens(r.units)+'</small>'),
      sol(cost)+(units===r.units?'':'<small>of '+sol(r.paid)+'</small>'),tx(r),
      '<button class="text" data-frame="'+frame+'">Event '+(frame+1)+'</button>'
    ]))
}
function chart(){
  const total=blocks.filter(done).length
  $('an-count').textContent=total+' complete'+(blocks.length>total?' · 1 open':'')
  const max=Math.max(1,...blocks.map(b=>Number(b.cost)))
  const panel=$('an-bars')
  const focused=panel.contains(document.activeElement)
  const fromEnd=panel.scrollWidth-panel.scrollLeft-panel.clientWidth
  panel.innerHTML=blocks.map((b,i)=>
    '<button data-block="'+i+'" class="'+(done(b)?'':'partial')+'" aria-label="'+pct(i)+', '+sol(b.cost)+' SOL, '+summary(b)+'">'+
    '<span style="height:'+Math.max(.5,Number(b.cost)*100/max)+'%"><b><span class="wide">'+decimal(b.cost)+'</span><span class="narrow">'+decimal(b.cost,2)+'</span></b></span><small>'+(i+1)+'%</small></button>').join('')
  const complete=blocks.slice(0,total)
  const cheap=complete.reduce((a,b)=>!a||b.cost<a.cost?b:a,null)
  const high=complete.reduce((a,b)=>!a||b.cost>a.cost?b:a,null)
  $('an-compare').hidden=total<2
  if(total>=2){
    for(const [id,initial] of [['an-first',cheap.index],['an-second',cheap===high?1:high.index]]){
      const field=$(id)
      if(field.length===total)continue
      const previous=field.value
      field.replaceChildren(...complete.map(b=>new Option(caption(b.index),b.index)))
      field.value=previous!==''&&Number(previous)<total?previous:String(initial)
    }
    compare()
  }
  $('an-comparison').textContent=total>1 && cheap.cost>0n && high.cost>cheap.cost?
    'Buying '+caption(high.index)+' cost '+(Number(high.cost)/Number(cheap.cost)).toFixed(2)+'× as much as '+caption(cheap.index)+'. Both intervals cover 10M tokens.':
    'Select a bar to inspect the purchase price, elapsed time and receipts.'
  if(!selectedByUser || selection<0 || selection>=blocks.length)selection=Math.max(0,total-1)
  choose(selection)
  if(focused)panel.children[selection].focus({preventScroll:true})
  if(fromEnd<2)panel.scrollLeft=panel.scrollWidth
}
$('an-bars').onclick=e=>{
  const button=e.target.closest('[data-block]')
  if(button){selectedByUser=true;choose(Number(button.dataset.block))}
}
$('an-parts').onclick=e=>{
  const button=e.target.closest('[data-frame]')
  if(!button)return
  pause()
  show(Number(button.dataset.frame))
  $('an-range').focus({preventScroll:true})
  $('replay').scrollIntoView()
}
$('an-export').onclick=()=>{
  const csv=['mint,interval,start_unix,end_unix,slot,block_time,signature,wallet,allocated_base_units,allocated_lamports,full_swap_base_units,full_swap_lamports']
  for(const b of blocks)for(const {r,units,cost} of b.parts)
    csv.push([mint,b.index+1,b.start,b.end,r.slot,r.t,r.sig,r.wallet,units,cost,r.units,r.paid].join(','))
  const url=URL.createObjectURL(new Blob([csv.join('\r\n')],{type:'text/csv'}))
  const a=document.createElement('a')
  a.href=url;a.download='BurnOne-allocations.csv';a.click()
  setTimeout(()=>URL.revokeObjectURL(url),5000)
}

// Horizontal steps represent transactions, not seconds. Preserve the vertical
// jump at each burn, including a burn in the first frame.
const px=i=>2+595*(i+1)/frames.length
const py=n=>8+159*Number(n)/Number(frames.at(-1).burned || BLOCK)
function curve(){
  let d='M2 8'
  for(const [i,f] of frames.entries())d+='H'+px(i)+'V'+py(f.burned)
  $('an-high').textContent='$1B'
  const low=Number(frames.at(-1).target)/1e12
  $('an-low').textContent=low>999.995 ? '<$1B' : '$'+low.toFixed(2)+'M'
  $('an-low').hidden=!frames.at(-1).burned
  $('an-curve').innerHTML='<svg viewBox="0 0 600 180" preserveAspectRatio="none" aria-hidden="true">'+
    '<defs><clipPath id="past"><rect id="an-past" height="180"/></clipPath></defs>'+
    '<path d="'+d+'" stroke="var(--chart-rule, #dededb)"/><path d="'+d+'" stroke="var(--chart-accent, #ec5414)" clip-path="url(#past)"/>'+
    '<path id="an-marker" stroke="var(--chart-ink, #111)" stroke-dasharray="3 4"/>'+
    '</svg><i id="an-dot"></i>'
}
function show(i){
  position=i
  const f=frames[i], r=f.r, burned=r.kind==='Burn', last=i===frames.length-1
  const x=px(i),y=py(f.burned)
  $('an-past').setAttribute('width',x+1)
  $('an-marker').setAttribute('d','M'+x+' 0V180')
  $('an-dot').style.cssText='left:'+x/6+'%;top:'+y/1.8+'%'
  $('an-step').textContent='Event '+(i+1)+' / '+frames.length
  $('an-range').value=i
  $('an-range').style.setProperty('--pc',(last?100:100*i/(frames.length-1))+'%')
  $('an-range').setAttribute('aria-valuetext','Event '+(i+1)+', '+r.kind+', '+tokens(r.units)+' tokens')
  $('an-back').disabled=i===0
  $('an-forward').disabled=last
  $('an-skip').disabled=f.burns===frames.at(-1).burns
  $('an-event').innerHTML='<div class="an-key"><b>'+r.kind+' #'+(burned?f.burns:f.buys)+'</b><span>'+stamp(r.t)+'</span></div>'+
    '<strong>$'+tokens(f.target)+'</strong><div class="an-delta">'+
    (burned?'−$'+tokens(r.units)+' from the $1 target':tokens(r.units)+' bought for '+sol(r.paid)+' SOL')+'</div><dl>'+
    row('Total spent',sol(f.paid)+' SOL')+row('Bought back',tokens(f.bought))+row('Burned',tokens(f.burned))+
    '</dl><p>Slot '+num(r.slot)+' · '+account(r)+'</p><div class="linkbar">'+tx(r)+
    (burned?'<a href="'+root+'proof/?sig='+r.sig+'">Verify burn</a>':'')+'</div>'
  if(last)pause()
  else if(!clock)$('an-play').textContent='Play'
}
function pause(){
  clearInterval(clock)
  clock=null
  $('an-play').textContent=position===frames.length-1?'Replay':'Play'
}
function play(){
  if(position===frames.length-1)show(0)
  if(frames.length<2)return
  $('an-play').textContent='Pause'
  clock=setInterval(()=>show(position+1),1100/Number($('an-speed').value))
}
$('an-play').onclick=()=>clock?pause():play()
$('an-speed').onchange=()=>{if(clock){pause();play()}}
$('an-range').oninput=e=>{pause();show(Number(e.target.value))}
$('an-back').onclick=()=>{pause();show(position-1)}
$('an-forward').onclick=()=>{pause();show(position+1)}
$('an-skip').onclick=()=>{
  pause()
  const i=frames.findIndex((f,j)=>j>position&&f.r.kind==='Burn')
  if(i>=0)show(i)
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
function reset(){
  pause()
  trail.clear()
  $('an-first').replaceChildren()
  $('an-second').replaceChildren()
  $('an-result').replaceChildren()
  $('an-compare').open=false
  frames=[];blocks=[];selection=-1;selectedByUser=false;position=0;fingerprint=''
  $('analysis').hidden=true
  $('an-receipts').open=false
  for(const item of ['bars','detail','parts','curve','event'])$('an-'+item).replaceChildren()
}
window.addEventListener('burnone:analysis',({detail:s})=>{
  if(mint!==s.mint){reset();mint=s.mint}
  const status=$('an-state')
  status.textContent=s.message
  trail.sync(s.synced)
  if(!s.ready)return
  const next=s.rows.map(r=>r.sig+r.wallet+r.kind).join('|')
  if(!s.rows.length){reset();return}
  if(next===fingerprint)return
  const previous=frames[position]?.r, follow=position===frames.length-1&&!clock
  try{
    const data=analyse(s.rows)
    blocks=data.blocks
    frames=data.frames
    fingerprint=next
    $('analysis').hidden=false
    $('intervals').hidden=!blocks.length
    if(blocks.length)chart()
    trail.update(mint,s.wallets,frames)
    $('an-range').max=frames.length-1
    $('an-play').disabled=frames.length<2
    curve()
    if (!previous && ['#replay','#intervals','#method','#receipt-trail','#trail','#an-compare'].includes(location.hash)) {
      document.querySelector(location.hash).scrollIntoView({behavior:'instant'})
    }
    const kept=frames.findIndex(f=>f.r===previous)
    show(!previous||follow?frames.length-1:Math.max(0,kept))
  }catch{
    reset()
    status.textContent='Unable to reconcile these receipts. Inspect the activity ledger below.'
  }
})
