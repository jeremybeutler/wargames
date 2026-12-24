// node scripts/preview-trials.cjs [--lan] — only the trials and their seven assets.
const {createServer}=require('node:http')
const {networkInterfaces}=require('node:os')
const {join,extname}=require('node:path')
const fs=require('node:fs')
const pages=['index.html','court.html','watch.html','road.html','trials.js','trials.css']
const portraits=['ned-stark','tywin-lannister','olenna-tyrell','cersei-lannister','jon-snow','stannis-baratheon']
const files=[
  ...pages.map(name=>'/docs/previews/'+name),
  ...portraits.map(name=>'/frontend/public/portraits/thrones/'+name+'.webp'),
  '/frontend/public/map-assets/westeros/map.webp'
]
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.webp':'image/webp'}
const lan=process.argv.includes('--lan')
const port=lan?15175:15174
createServer((req,res)=>{
  if(req.url==='/'){
    res.writeHead(302,{Location:'/docs/previews/index.html'}).end()
    return
  }
  if(!files.includes(req.url)||!['GET','HEAD'].includes(req.method)){
    res.writeHead(404).end()
    return
  }
  res.setHeader('Content-Type',mime[extname(req.url)])
  const file=fs.createReadStream(join(__dirname,'..',req.url))
  file.on('error',()=>res.destroy())
  file.pipe(res)
}).listen(port,lan?'0.0.0.0':'127.0.0.1',()=>{
  console.log('Desktop http://127.0.0.1:'+port)
  if(lan)for(const entry of Object.values(networkInterfaces()).flat()){
    if(!entry.internal&&entry.family==='IPv4')console.log('Phone on same network http://'+entry.address+':'+port)
  }
})
