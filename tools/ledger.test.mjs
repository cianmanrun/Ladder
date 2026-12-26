import assert from 'node:assert/strict'
import { receipts, formatUnits } from '../site/ledger.mjs'

const programId = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
const burn = {programId,parsed:{type:'burnChecked',info:{
  authority:'reserve',account:'holdings',mint:'mint',tokenAmount:{amount:'1000001'}
}}}
const tx = {
  blockTime:123,slot:100,
  transaction:{signatures:['id'],message:{
    accountKeys:[{pubkey:'reserve',signer:true},{pubkey:'holdings'}], instructions:[burn]
  }},
  meta:{err:null,preTokenBalances:[
    {accountIndex:1,mint:'mint',owner:'reserve',uiTokenAmount:{decimals:6}}
  ],innerInstructions:[]}
}
import { workerReceipts } from '../worker/receipt.mjs'
import { PublicKey } from '@solana/web3.js'
{
  const typed = structuredClone(tx)
  const msg = typed.transaction.message
  const owner = new PublicKey('11111111111111111111111111111111')
  msg.accountKeys[0].pubkey = owner
  msg.accountKeys[1].pubkey = new PublicKey(programId)
  msg.instructions[0].programId = new PublicKey(programId)
  msg.instructions[0].parsed.info.authority = owner.toBase58()
  msg.instructions[0].parsed.info.account = programId
  typed.meta.preTokenBalances[0].owner = owner.toBase58()
  const read = () => workerReceipts(typed,'id',owner.toBase58(),'mint')
  assert.equal(read()[0].units,1000001n)
  msg.accountKeys[0].signer = false
  assert.deepEqual(read(),[])
  assert.deepEqual(workerReceipts(null,'id',owner.toBase58(),'mint'),[])
}
const parse = () => receipts(tx,'id','reserve','mint')
assert.equal(parse()[0].units,1000001n)
assert.equal(formatUnits(parse()[0].units,6),'1.000001')
assert.equal(formatUnits(99999999999999999998n,9),'99,999,999,999.999999998')
assert.deepEqual(receipts(tx,'wrong','reserve','mint'),[])
assert.deepEqual(receipts(tx,'id','reserve','other'),[])
assert.deepEqual(receipts(tx,'id','other','mint'),[])
tx.meta.err = {InstructionError:[0,1]}
assert.deepEqual(parse(),[])
tx.meta.err = null
tx.transaction.message.accountKeys[0].signer = false
assert.deepEqual(parse(),[])
tx.transaction.message.accountKeys[0].signer = true
tx.transaction.message.instructions = [{programId:'11111111111111111111111111111111',
  parsed:{type:'transfer',info:{source:'depositor',destination:'reserve',lamports:123}}}]
assert.deepEqual(parse(),[])
tx.meta.innerInstructions = [{index:0,instructions:[burn]}]
assert.equal(parse()[0].kind,'Burn')
burn.parsed.info.account = 'other'
assert.deepEqual(parse(),[])
burn.parsed.info.account = 'holdings'
burn.programId = 'other'
assert.deepEqual(parse(),[])
const sol = 'So11111111111111111111111111111111111111112'
function transfer(source,destination,mint,authority,amount) {
  return {programId,parsed:{type:'transferChecked',info:{source,destination,mint,authority,tokenAmount:{amount}}}}
}
function encode(hex) {
  let v = BigInt('0x'+hex), s = ''
  while (v) {s = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'[Number(v%58n)] + s; v/=58n}
  return s
}
const buy = {programId:'pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA',data:encode('66063d1201daebea'),
  accounts:['pool','reserve','global','mint',sol,'holdings','quote','baseVault','solVault']}
tx.transaction.message.instructions = [buy]
const transfers = [transfer('baseVault','holdings','mint','pool','1234567'),
  transfer('quote','solVault',sol,'reserve','9000'),transfer('quote','fee',sol,'reserve','12')]
tx.meta.innerInstructions[0].instructions = transfers
assert.equal(parse()[0].paid,9012n)
assert.equal(parse()[0].units,1234567n)
transfers[1].parsed.info.destination = 'unrelated'
assert.deepEqual(parse(),[])
transfers[1].parsed.info.destination = 'solVault'
buy.data = encode('1122334455667788')
assert.deepEqual(parse(),[])
buy.programId = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P'
buy.data = encode('38fc74089edfcd5f')
buy.accounts = ['global','fee','mint','curve','baseVault','holdings','reserve']
tx.meta.innerInstructions[0].instructions = [transfers[0],{programId:'11111111111111111111111111111111',
  parsed:{type:'transfer',info:{source:'reserve',destination:'curve',lamports:5000}}}]
assert.equal(parse()[0].paid,5000n)
console.log('Reserve attribution, buy, burn, deposits, instruction checks and integer amounts passed')

// A router can include other payments at the same stack height. Only the
// Pump subcall and its descendant transfers constitute the swap.
const {trackedReceipts}=await import('../site/ledger.mjs')
const pumpBuy={...buy,stackHeight:2}
const legs=tx.meta.innerInstructions[0].instructions.map(x=>({...x,stackHeight:3}))
const tip={...legs[1],stackHeight:2}
tx.transaction.message.instructions=[{programId:'router',accounts:[]}]
tx.meta.innerInstructions=[{index:0,instructions:[pumpBuy,...legs,tip]}]
const watched=['primary','reserve','reserve']
assert.equal(trackedReceipts(tx,'id',watched,'mint').length,1)
assert.equal(trackedReceipts(tx,'id',watched,'mint')[0].paid,5000n)
assert.equal(trackedReceipts(tx,'id',watched,'mint')[0].wallet,'reserve')
assert.deepEqual(trackedReceipts(tx,'id',['primary'],'mint'),[])
assert.deepEqual(trackedReceipts(tx,'id',watched,'unknown'),[])
tx.meta.innerInstructions[0].instructions=[pumpBuy,legs[0],tip]
assert.deepEqual(trackedReceipts(tx,'id',watched,'mint'),[])
burn.programId=programId
const otherBurn={...burn,parsed:{...burn.parsed,info:{...burn.parsed.info,authority:'primary',account:'other-account'}}}
tx.transaction.message.accountKeys.push({pubkey:'primary',signer:true},{pubkey:'other-account'})
tx.meta.preTokenBalances.push({owner:'primary',accountIndex:3,mint:'mint',uiTokenAmount:{decimals:6}})
tx.meta.innerInstructions[0].instructions=[burn,otherBurn]
assert.deepEqual(trackedReceipts(tx,'id',watched,'mint').map(x=>x.wallet),['primary','reserve'])
console.log('Nested buys, separate tips, duplicate wallet and joint burn checks passed')
