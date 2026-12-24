// Make a single-file copy that runs with no server. The original sources stay under frontend/public.
const fs = require('node:fs')
const path = require('node:path')
const root = path.join(__dirname, '..')
const read = (name, format='utf8') => fs.readFileSync(path.join(root, 'frontend/public/siege', name), format)
const engine = read('engine.mjs').replace(/^export /gm, '')
const view = read('siege.mjs').replace(/^import .*$/m, '')
let page = read('index.html')
  .replace('<link rel="stylesheet" href="siege.css">', () => '<style>'+read('siege.css')+'</style>')
  .replace('<script type="module" src="siege.mjs"></script>', () => '<script type="module">'+engine+'\n'+view+'</script>')
  .replace('<a href="/" aria-label="Back to campaigns">‹</a>', '')
// Reuse short blob URLs for canvas and CSS. Very long inline CSS URLs can fail in Chrome.
const assets = ['units.png','fields.png'].map(file => [file,read(file,'base64')])
const loader = `<script>
const images = {}
for (const [name, data] of ${JSON.stringify(assets)}) {
  const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0))
  images[name] = URL.createObjectURL(new Blob([bytes],{type:'image/png'}))
  document.documentElement.style.setProperty('--'+name.split('.')[0], 'url('+images[name]+')')
}
</script>`
for (const [file] of assets) {
  page = page.replaceAll('url('+file+')','var(--'+file.split('.')[0]+')')
    .replace(".src='"+file+"'",".src=images['"+file+"']")
}
page=page.replace('<style>',()=>loader+'<style>')
const out = path.join(root, 'backend/target/check/Siegeworks.html')
fs.mkdirSync(path.dirname(out), {recursive:true})
fs.writeFileSync(out,page)
console.log(out)
