import { build } from 'esbuild'
import { readFile,writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const {outputFiles:[js]}=await build({
  entryPoints:['src/app.js'],bundle:true,format:'iife',platform:'browser',target:'es2022',
  legalComments:'inline',minify:false,write:false
})
const [template,style,license]=await Promise.all(['src/shell.html','src/style.css','LICENSE'].map(f=>readFile(f,'utf8')))
const output=template
  .replace('/*@LICENSE*/',()=>license.replaceAll('&','&amp;').replaceAll('<','&lt;'))
  .replace('/*@STYLES*/',()=>style)
  .replace('/*@APP*/',()=>js.text.replace(/<\/script/gi,'<\\/script'))
if(output.includes('/*@')) throw Error('Missing bundle slot')
await writeFile('打开里针.html',output)
console.log('Built 打开里针.html  '+Math.ceil(Buffer.byteLength(output)/1024)+' KiB')
