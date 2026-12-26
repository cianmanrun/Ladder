// ANS-104 data items, fixed Ed25519 type 2. No target or anchor.
// Only two short, fixed ASCII tags are supported. No wallet key is involved.
import nacl from 'tweetnacl'
import {Buffer} from 'buffer'
const hash=async (bytes,algorithm='SHA-384')=>Buffer.from(await crypto.subtle.digest(algorithm,bytes))
const utf=s=>Buffer.from(s,'utf8')
async function message(fields) {
  let current=await hash(utf('list'+fields.length))
  for(const bytes of fields){
    const length=await hash(utf('blob'+bytes.length))
    const entry=await hash(Buffer.concat([length,await hash(bytes)]))
    current=await hash(Buffer.concat([current,entry]))
  }
  return current
}
export async function itemFactory(){
  const {publicKey,secretKey}=nacl.sign.keyPair()
  const empty=Buffer.alloc(0)
  return async (bytes,type)=>{
    if(!['text/plain','image/jpeg','application/json'].includes(type))throw Error('Unsupported upload type')
    const tags=Buffer.concat([Buffer.from([4]),...['Content-Type',type,'App-Name','BurnOne']
      .map(s=>Buffer.concat([Buffer.from([2*s.length]),utf(s)])),Buffer.from([0])])
    const lengths=Buffer.alloc(16)
    lengths.writeUInt32LE(2,0)
    lengths.writeUInt32LE(tags.length,8)
    const data=Buffer.from(bytes)
    const digest=await message([utf('dataitem'),utf('1'),utf('2'),publicKey,empty,empty,tags,data])
    const signature=nacl.sign.detached(digest,secretKey)
    if(!nacl.sign.detached.verify(digest,signature,publicKey))throw Error('Invalid data item')
    const id=(await hash(signature,'SHA-256')).toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
    const raw=Buffer.concat([Buffer.from([2,0]),signature,publicKey,Buffer.from([0,0]),lengths,tags,data])
    return {id,getRaw:()=>raw}
  }
}
