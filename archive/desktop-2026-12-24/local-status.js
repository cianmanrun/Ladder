(()=>{
 const base=window.fetch.bind(window)
 window.fetch=async(...args)=>{
 const r=await base(...args)
 if(new URL(r.url,location.href).pathname==='/api/site'){
  let el=document.getElementById('local-snapshot-status')
  if(r.headers.get('X-Local-Snapshot')){
    if(!el){el=document.createElement('div');el.id='local-snapshot-status';el.style='position:fixed;bottom:12px;left:12px;z-index:9999;color:#fff;background:#222;padding:8px 12px;font:12px monospace;pointer-events:none';document.body.append(el)}
    const d=await r.clone().json();el.textContent='Offline snapshot · '+new Date(d.now).toISOString().slice(0,19).replace('T',' ')+' UTC'
  }else el?.remove()
 }
 return r
 }
})()
