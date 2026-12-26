// Unsigned fixed-width integers used by @solana/buffer-layout-utils.
// Only JS BigInt and Buffer, with explicit range checks before writing.
const {Buffer}=require('buffer')
function encode(n,width){
  if(typeof n!=='bigint' || n<0n || !Number.isInteger(width) || width<1 || width>32) throw RangeError('Invalid unsigned integer')
  const hex=n.toString(16)
  if(hex.length>width*2)throw RangeError('Integer exceeds layout')
  return Buffer.from(hex.padStart(width*2,'0'),'hex')
}
function read(bytes,le){
  if(!bytes?.length || bytes.length>32)throw RangeError('Invalid integer width')
  const buf=Buffer.from(bytes)
  return BigInt('0x'+(le?buf.reverse():buf).toString('hex'))
}
exports.toBigIntLE=b=>read(b,true)
exports.toBigIntBE=b=>read(b,false)
exports.toBufferLE=(n,width)=>encode(n,width).reverse()
exports.toBufferBE=encode
