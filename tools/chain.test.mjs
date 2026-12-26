import {test} from 'node:test'
import assert from 'node:assert/strict'
import {itemFactory} from '../client/item.mjs'
import {toBigIntLE,toBigIntBE,toBufferLE,toBufferBE} from '../client/unsigned/index.cjs'
import {Keypair} from '@solana/web3.js'
import {launchInstructions,protocol} from '../client/chain.mjs'
import {verifySplit} from '../client/wallet.mjs'
import {PUMP_FEE_PROGRAM_ID} from '@pump-fun/pump-sdk'

test('all supported layout widths, byte order, range and mutation',()=>{
  for (let width of [8,16,24,32]){
    const n=(1n<<BigInt(width*8-1))+3n
    const le=toBufferLE(n,width),be=toBufferBE(n,width)
    assert.equal(toBigIntLE(le),n)
    assert.equal(toBigIntBE(be),n)
    assert.deepEqual(Buffer.from(le).reverse(),be)
    assert.throws(()=>toBufferBE(-1n,width))
    assert.throws(()=>toBufferLE(n*2n,width))
  }
})
test('ANS-104 byte layout and Ed25519 item ID',async()=>{
  const encode=await itemFactory()
  const item=await encode(Buffer.from('abc'),'image/jpeg')
  const raw=item.getRaw()
  assert.equal(raw.readUInt16LE(0),2)
  assert.equal(raw.readBigUInt64LE(100),2n)
  assert.equal(raw.subarray(-3).toString(),'abc')
  assert.equal(item.id,Buffer.from(await crypto.subtle.digest('SHA-256',raw.subarray(2,66))).toString('base64url'))
  await assert.rejects(encode(Buffer.from('abc'),'text/html'))
})
test('a locked 80/20 config is required in addition to creating a mint',async()=>{
  const [user,mint,reserve]=[1,2,3].map(()=>Keypair.generate().publicKey)
  const draft={firstBuyLamports:0,name:'Test',symbol:'TEST'}
  const ixs=await launchInstructions(null,user,mint,reserve,draft,'https://example.com')
  const shares=ixs[3].data
  assert.equal(shares.readUInt16LE(44),8000)
  assert.equal(shares.readUInt16LE(78),2000)
  assert.equal(String(ixs[4].keys[2].pubkey),String(protocol))
  const data=Buffer.concat([Buffer.from([216,74,9,0,56,140,93,75,250,2,1]),mint.toBuffer(),user.toBuffer(),
    Buffer.from([1]),shares.subarray(8)])
  const acc={owner:PUMP_FEE_PROGRAM_ID,data}
  verifySplit(acc,mint,reserve)
  data[75]=0
  assert.throws(()=>verifySplit(acc,mint,reserve))
  await assert.rejects(launchInstructions(null,user,mint,user,draft,'https://example.com'))
})
