// Loopback only. Serves the archived frontend, never a directory listing.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import {spawn} from 'node:child_process'
const root=path.dirname(fileURLToPath(import.meta.url))
const cfg=JSON.parse(fs.readFileSync(path.join(root,'local.json'),'utf8'))
const port=Number(process.env.LOCAL_PORT||cfg.port), host='127.0.0.1', origin='http://'+host+':'+port
const open=()=>{if(process.argv.includes('--open')&&process.platform==='win32')spawn('rundll32.exe',['url.dll,FileProtocolHandler',origin+'/'],{windowsHide:true,stdio:'ignore',detached:true}).unref()}
const mime={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',svg:'image/svg+xml',woff2:'font/woff2',woff:'font/woff',png:'image/png',ico:'image/x-icon',jpg:'image/jpeg',webp:'image/webp',gif:'image/gif',json:'application/json',webmanifest:'application/manifest+json',mp4:'video/mp4',xml:'application/xml',txt:'text/plain; charset=utf-8',csv:'text/csv; charset=utf-8',wasm:'application/wasm',gguf:'application/octet-stream',sh:'text/plain'}
const brain=cfg.id==='brainblox',ladder=cfg.id==='ladderx',offline=process.argv.includes('--offline')
const gguf=path.join(root,'model.gguf')
const check=async()=>{let h=createHash('sha256');for await(const data of fs.createReadStream(gguf))h.update(data);return h.digest('hex')}
const model=brain&&fs.existsSync(gguf)?check().catch(()=>null):Promise.resolve(null)
function response(r,status,type,body){r.writeHead(status,{'Content-Type':mime[type]||type});r.end(body)}
const cache=new Map()
async function api(u,res){
 const a=u.pathname, range=u.searchParams.get('r'), m=u.searchParams.get('m')
 let snap,endpoint
 if(a==='/api/site'){snap='site';endpoint=a}
 else if(a==='/api/line'&&['15m','1h','all'].includes(range)){snap='line-'+range;endpoint=a+'?r='+range}
 else if(a==='/api/find'&&/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(m||'')){endpoint=a+'?m='+m}
 else return response(res,400,'json','{"error":"Invalid request."}')
 const old=cache.get(endpoint)
 if(!offline){
  if(old&&Date.now()-old.at<900){return response(res,200,'json',old.body)}
  try{
   const r=await fetch('https://ladderx.lol'+endpoint,{redirect:'error',signal:AbortSignal.timeout(4500)})
   if(r.ok){const s=await r.text();const json=JSON.parse(s)
    if(snap==='site'&&!Number.isFinite(json.now))throw Error()
    if(snap)cache.set(endpoint,{body:s,at:Date.now()})
    return response(res,200,'json',s)}
   if(!snap&&r.status===404)return response(res,404,'json','{"error":"No result for this token."}')
  }catch{}
 }
 if(!snap)return response(res,503,'json','{"error":"Token lookup requires a network connection."}')
 res.setHeader('X-Local-Snapshot','1')
 return response(res,200,'json',old?.body||fs.readFileSync(path.join(root,'snapshots/api',snap+'.json')))
}
const allowedNames=['127.0.0.1:'+port,'localhost:'+port]
const server=http.createServer(async(req,res)=>{
 try{
 if(!allowedNames.includes(req.headers.host))return res.writeHead(403).end()
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 const u=new URL(req.url,origin)
 let k=decodeURIComponent(u.pathname).replace(/^\/+/,'')||'index.html'
 if(k==='__local/status')return response(res,200,'json',JSON.stringify({id:cfg.id,offline}))
 if(k==='__local/stop'&&req.method==='POST'&&req.headers['x-local-stop']===cfg.id&&!req.headers.origin){res.end('Stopped');server.close();setTimeout(()=>process.exit(0),250);return}
 if(!['HEAD','GET'].includes(req.method))return res.writeHead(405).end()
 if(k.includes('\\')||k.includes(':')||k.includes('\0')||k.split('/').some(i=>i.startsWith('.')))return res.writeHead(400).end()
 if(ladder&&k.startsWith('api/'))return await api(u,res)
 if(brain&&(k==='sample'||k==='model.json')){
  const sha=await model
  if(sha!==cfg.sha256)return res.writeHead(404).end()
  if(k==='model.json')return response(res,200,'json',JSON.stringify({sha256:sha}))
  res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':10485760})
  return fs.createReadStream(gguf,{start:0,end:10485759}).pipe(res)
 }
 if(k.endsWith('/'))k=k.slice(0,-1)||'index.html'
 if(!path.extname(k)&&fs.existsSync(path.join(root,k+'.html')))k+='.html'
 const type=path.extname(k).slice(1)
 let file=path.resolve(root,k)
 if(!mime[type]||!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){
  if(cfg.id==='boids'&&req.headers.accept?.includes('text/html'))return response(res,404,'html',fs.readFileSync(path.join(root,'404.html')))
  return response(res,404,'txt','Not found')
 }
 if(!fs.realpathSync(file).toLowerCase().startsWith(root.toLowerCase()+path.sep))return res.writeHead(403).end()
 if(ladder&&k==='index.html'){
 const text=fs.readFileSync(file,'utf8').replace('<head>','<head><script src="/local-status.js"></script>')
 return response(res,200,type,text)
 }
 if(brain&&k==='game.js'){
 const text=fs.readFileSync(file,'utf8').replace("    return buf\n","    return buf\n")
 const anchor="const { askOffline } = await import('./offline.js')"
 return response(res,200,type,text.replace(anchor,"if (FILE_SHA && FILE_SHA===CHAIN?.sha256) AI=await import('./local-model.js').then(m=>m.prepare()).catch(e=>{console.warn(e);return null});\n    "+anchor))
 }
 const size=fs.statSync(file).size;let start=0,end=size-1,code=200
 const headers={'Content-Type':mime[type],'Accept-Ranges':'bytes'}
 if(req.headers.range){
  const m=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range)
  if(m){start=m[1]?Number(m[1]):Math.max(0,size-Number(m[2]));end=m[1]&&m[2]?Math.min(end,Number(m[2])):end}
  if(!m||start>end||start>=size)return res.writeHead(416,{'Content-Range':'bytes */'+size}).end()
  code=206;headers['Content-Range']='bytes '+start+'-'+end+'/'+size
 }
 headers['Content-Length']=end-start+1
 res.writeHead(code,headers)
 if(req.method==='HEAD'||!size)return res.end()
 const stream=fs.createReadStream(file,{start,end});res.on('close',()=>stream.destroy());stream.on('error',()=>res.destroy());stream.pipe(res)
 }catch(e){if(!res.headersSent)res.writeHead(500);res.end()}
})
if(process.argv.includes('--stop')){
 await fetch(origin+'/__local/stop',{method:'POST',headers:{'x-local-stop':cfg.id},signal:AbortSignal.timeout(2000)}).catch(()=>{})
}else{
server.on('error',async e=>{
 if(e.code==='EADDRINUSE'){let s=await fetch(origin+'/__local/status',{signal:AbortSignal.timeout(2000)}).then(r=>r.json()).catch(()=>null);if(s?.id===cfg.id){open();return}}
 console.error(e.message);process.exitCode=1
})
server.listen(port,host,()=>{console.log(cfg.id+' '+origin+'/');open()})
}
