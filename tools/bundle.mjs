import { build } from 'esbuild'
import { readFile, writeFile } from 'node:fs/promises'
await build({entryPoints:['client/wallet.mjs'],outfile:'site/wallet.js',platform:'browser',format:'esm',target:'es2022',
  bundle:true,inject:['client/globals.mjs'],define:{global:'globalThis','process.env.NODE_ENV':'"production"'},
  minify:true,legalComments:'eof'})
// Keep whitespace inside multiline error strings intact as escaped spaces.
const output=await readFile('site/wallet.js','utf8')
await writeFile('site/wallet.js',output.replace(/ +$/gm, spaces=>'\\x20'.repeat(spaces.length)))
await build({entryPoints:['node_modules/bs58/src/esm/index.js'],outfile:'site/base58.js',bundle:true,format:'esm',minify:true})
