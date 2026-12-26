import bs58 from './base58.js'
const fees='pfeeUxB6jkeY1Hxd7CsFCAjcbHA9rWtchMGdZ6VojVZ'
const pump='6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P'
const decode=bytes=>new TextDecoder().decode(bytes)
const tagged=(a,tag)=>a && tag.every((v,i)=>a[i]===v)
const address=(bytes,start)=>bs58.encode(bytes.slice(start,start+32))
export function decodeLaunch(tx,sig,wallet) {
  if(!tx || !Number.isSafeInteger(tx.slot) || !tx.transaction?.message || !tx.meta)return
  const signed=a=>tx.transaction.message.accountKeys.some(k=>k.signer&&k.pubkey===a)
  if(tx.meta?.err!==null || tx.transaction.signatures[0]!==sig)return
  const ix=tx.transaction.message.instructions
  const create=ix.find(i=>i.programId===pump && tagged(bs58.decode(i.data),[214,144,76,236,95,139,49,180]))
  if(!create)return
  const mint=create.accounts[0], user=create.accounts[5]
  if(!signed(mint)||!signed(user)||user===wallet||mint===user)return
  const shares=ix.find(i=>i.programId===fees && i.accounts[4]===mint && i.accounts[2]===user &&
    tagged(bs58.decode(i.data),[189,13,136,99,187,164,237,35]))
  if(!shares || !ix.some(i=>i.programId===fees && i.accounts[4]===mint && i.accounts[2]===user &&
      i.accounts[5]===shares.accounts[5] && tagged(bs58.decode(i.data),[195,78,86,76,111,52,251,213])))return
  const data=bs58.decode(shares.data)
  const reserve=address(data,12)
  if(data.length!==80 || data[8]!==2 || data[9] || data[10] || data[11] || address(data,46)!==wallet || data[44]!==64 || data[45]!==31 ||
    data[78]!==208 || data[79]!==7 || user===reserve || reserve===wallet)return
  if(!ix.some(i=>i.program==='system' && i.parsed?.type==='transfer' && i.parsed.info.source===user &&
     i.parsed.info.destination===reserve && i.parsed.info.lamports===10000000))return
  const raw=bs58.decode(create.data)
  const input=new DataView(raw.buffer,raw.byteOffset,raw.byteLength)
  let cursor=8
  function field() {
    const len=input.getUint32(cursor,true)
    cursor+=4
    if(len>256||cursor+len>raw.length)throw Error('Invalid launch fields')
    const text=decode(raw.slice(cursor,cursor+len))
    cursor+=len
    return text
  }
  const name=field(),symbol=field(),uri=field()
  if(!name || !symbol || cursor+32>raw.length || address(raw,cursor)!==user || reserve===mint || /^1{32}$/.test(reserve))return
  return {name,symbol,uri,mint,creator:user,config:shares.accounts[5],reserve,sig,slot:tx.slot,time:tx.blockTime}
}
