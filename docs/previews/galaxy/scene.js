'use strict'
// Perspective projection for the tabletop. All controls remain in screen space.
const surfaces=[0,3,1,4,2,2,0,3,1,5,1,4,5,2,4,3,0,5,1,4,5,3,2,0]
const tints=['#6abfff','#ff7131','#adf5ff','#ffb583','#fccf8d','#ffce7e']
const PI=Math.PI, TAU=PI*2, sin=Math.sin, cos=Math.cos,clamp=x=>Math.max(0,Math.min(1,x))
let perspective=true,films=!matchMedia('(prefers-reduced-motion:reduce)').matches
let texture,cut=null,globeCache=new Map()
const atlas=new Image()
atlas.onload=()=>{
 const c=document.createElement('canvas');c.width=atlas.width;c.height=atlas.height
 const ctx=c.getContext('2d');ctx.drawImage(atlas,0,0)
 try{texture=ctx.getImageData(0,0,c.width,c.height)}catch{}
 globeCache.clear();paintWorlds()
}
atlas.src=surfaceAtlas
function project(w){
 const [x,y]=({13:[47,5.4],4:[41,26],16:[8.4,71],6:[90,51],19:[71,56],15:[27,49],11:[7,25],10:[47,84],21:[78,9]})[w]||coords[w]
 if(!perspective)return [x,y,1]
 const z=sin(w*4.77)*1.24
 const angle=.42,depth=(y-50)*sin(angle)+z*cos(angle)
 const scale=180/(180-depth)
 return [49+(x-49)*scale,49+((y-49)*cos(angle)-z*sin(angle))*scale,scale]
}
// Intersect an orthographic ray per pixel with a sphere. Longitude and latitude
// address each map, with diffuse sunlight, night emission and Fresnel glow.
function globe(w,size=136){
 const key=w+'-'+size
 if(globeCache.has(key))return globeCache.get(key)
 const c=document.createElement('canvas');c.width=c.height=size
 const ctx=c.getContext('2d'),im=ctx.createImageData(size,size),data=im.data
 const type=surfaces[w],tilt=.23*sin(w+1),ct=cos(tilt),st=sin(tilt)
 for(let j=0;j<size;j++)for(let i=0;i<size;i++){
 const px=(2*i+1)/size-1,py=(2*j+1)/size-1,r=px*px+py*py
 if(r>=1)continue
 const z=Math.sqrt(1-r),x=ct*px-st*py,y=st*px+ct*py
 const U=(Math.atan2(x,z)/TAU+.5+w*.217)%1,V=.5+Math.asin(y)/PI
 const dot=-.65*px-.54*py+.52*z,light=.095+1.16*clamp(dot+.13)**.78
 const edge=(1-z)**2.8,shine=type===0?Math.pow(clamp(-.38*px-.32*py+.868*z),40)*94:0
 let ix=0
 if(texture){
 let tx=Math.floor(((type%2)+.012+U*.976)*texture.width/2)
 let ty=Math.floor((Math.floor(type/2)+.015+V*.97)*texture.height/3)
 ix=(tx+ty*texture.width)*4
 }
 const out=4*(j*size+i)
 for(let b=0;b<3;b++){
 let color=texture?texture.data[ix+b]:[100,145,175][b]
 if(type===0&&texture&&dot<.04){
 const night=ix+4*(Math.floor(texture.width/2)+Math.floor(texture.height*2/3)*texture.width)
 color+=texture.data[night]*clamp(-dot*3)*5
 }
 const emission=(type===1||type===5)&&texture&&texture.data[ix]>155?.72:0
 data[out+b]=color*Math.max(light,emission)+edge*[112,179,240][b]+shine
 }
 data[out+3]=255*clamp((1-r)*size*.4)
 }
 ctx.putImageData(im,0,0)
 globeCache.set(key,c)
 return c
}
function halo(ctx,x,y,r,color,strength=1){
 const grad=ctx.createRadialGradient(x,y,0,x,y,r)
 grad.addColorStop(0,'#fffceb');grad.addColorStop(.16,color);grad.addColorStop(1,color+'00')
 ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha=strength;ctx.fillStyle=grad;ctx.fillRect(x-r,y-r,2*r,2*r);ctx.restore()
}
function stroke(ctx,x,y,xx,yy,c,l){
 ctx.strokeStyle=c;ctx.lineWidth=l;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(xx,yy);ctx.stroke()
}
// Hulls, engine pods, crenellations, spires and battery decks in local XYZ.
function cruiser(side,detail){
 const faces=[],metal=side?'#8297a9':'#484750',gold=side?'#d6ae65':'#c89255'
 function solid(x,y,z,len,width,height,color,taper=1){
 const v=[]
 for(let i=0;i<8;i++){
 const k=i&1?1:-1,f=k===1?taper:1
 v.push([x+k*len/2,y+(i&2?1:-1)*f*width/2,z+(i&4?1:-1)*f*height/2])
 }
 ;[[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[1,5,7,3],[0,2,6,4]].forEach((a,i)=>{
 const val=parseInt(color.slice(1),16),lum=[.32,1.2,.64,.83,1,.42][i]
 faces.push([a.map(k=>v[k]),'rgb('+[16,8,0].map(b=>Math.min(255,Math.round(((val>>b)&255)*lum))).join(',')+')'])
 })
 }
 solid(-7,0,0,78,21,10,metal,.76)
 solid(35,0,0,35,17,13,gold,.04)
 solid(29,0,1,33,16,11,metal,.1)
 solid(-4,0,6,61,12,4,gold,.3)
 solid(-17,0,10,17,9,7,metal,.65)
 solid(-20,0,15,4,4,8,gold)
 for(const sign of [-1,1]){
 solid(-29,sign*12,0,35,8,8,metal,.5)
 solid(-43,sign*12,0,5,9,9,gold)
 solid(-21,sign*10,3,40,2,3,side?'#285980':'#aa2821')
 if(detail)for(let i=0;i<11;i++){
 const x=-36+i*5
 solid(x,sign*(10-i*.1),0,1.4,3,9,gold)
 solid(x+2.5,sign*(10.5-i*.1),1,2,2,1,'#ffe3a7')
 }
 }
 if(detail){
 for(let i=0;i<15;i++){
 const x=-36+i*3.5,h=3+6*(1+cos(i*2.64))
 solid(x,0,8+h/3,2.6,4,h,metal)
 solid(x,0,8+h*.87,.66,.66,5,gold)
 }
 solid(0,0,-5,79,4,5,gold,.45)
 for(let i=0;i<14;i++){
 const x=-39+i*4.5,h=6+2*sin(i*3.56)
 solid(x,0,5,3.9,15,h*.46,i%2?metal:'#4d505b')
 solid(x,0,6.7,.55,15,.65,gold)
 for(let sign of [-1,1]){
 const y=sign*(13.5-.055*i)
 solid(x,y,0,4.2,1.5,h,i%4?metal:gold)
 solid(x,y+sign*1.25,-2,3.85,.9,1.3,'#191c28')
 solid(x,y+sign*1.35,1.3,2.65,.8,1.8,'#292331')
 solid(x,y+sign*1.92,1,1.6,.4,.6,'#ffdf86')
 solid(x-1.8,y+sign*.85,.3,.45,1.3,h+1,gold)
 }
 }
 for(const x of [-33,-18,3,18]){
 solid(x,0,12,3,7,2.2,gold)
 solid(x+4,0,13,9,1.25,1.25,'#454250')
 solid(x-3,0,12,2,3,7,metal)
 }
 }
 return faces
}
const hulls=[cruiser(0,false),cruiser(1,false),cruiser(0,true),cruiser(1,true)]
function ship(ctx,x,y,size,side,heading=0,yaw=.17,bank=.75,clock=0){
 const scale=size/100,sy=sin(yaw),cy=cos(yaw),sb=sin(bank),cb=cos(bank)
 const projectVertex=([a,b,c])=>{
 const h=a*cy-b*sy,t=a*sy+b*cy,d=t*cb+c*sb,f=scale*300/(300-d)
 return [h*f,(sb*t-cb*c)*f,d]
 }
 ctx.save();ctx.translate(x,y);ctx.rotate(heading)
 const exhaust=side?'#36b5ff':'#ff6622'
 for(const j of [-12,0,12]){
 const [a,b]=projectVertex([-45,j,0]),length=(.27+.05*sin(j+clock*17))*size
 const grad=ctx.createLinearGradient(a,b,a-length,b)
 grad.addColorStop(0,'white');grad.addColorStop(.28,exhaust);grad.addColorStop(1,exhaust+'00')
 ctx.fillStyle=grad;ctx.beginPath();ctx.moveTo(a,b+size*.036);ctx.lineTo(a-length,b-length*.65*sy);ctx.lineTo(a,b-size*.036);ctx.fill()
 halo(ctx,a,b,.105*size,exhaust)
 }
 const polys=hulls[side+(size>105?2:0)].map(([v,color])=>{
 const points=v.map(projectVertex)
 return {points,color,d:points.reduce((sum,p)=>sum+p[2],0)}
 }).sort((a,b)=>a.d-b.d)
 const ramps=new Map()
 for(const {points,color} of polys){
 ctx.beginPath();for(const p of points)ctx.lineTo(p[0],p[1]);ctx.closePath()
 if(size>105){
 if(!ramps.has(color)){
 const gradient=ctx.createLinearGradient(0,-size*.15,0,size*.13)
 gradient.addColorStop(0,color);gradient.addColorStop(.42,color);gradient.addColorStop(.92,'#1d1821')
 ramps.set(color,gradient)
 }
 ctx.fillStyle=ramps.get(color)
 }else ctx.fillStyle=color
 ctx.fill();ctx.strokeStyle='#1b11164a';ctx.lineWidth=Math.min(.7,scale*.44);ctx.stroke()
 }
 ctx.restore()
}
function paintWorlds(){
 document.querySelectorAll('canvas.planet').forEach(el=>{
 const w=+el.dataset.w
 el.getContext('2d').drawImage(globe(w),0,0,el.width,el.height)
 })
 document.querySelectorAll('.mini').forEach(el=>{
 const s=+el.dataset.side,ctx=el.getContext('2d')
 ctx.clearRect(0,0,180,80)
 ship(ctx,90,41,118,s,s?PI+.22:-.24,.02,1.06)
 })
}
function mapPoint(w,el){
 const [x,y]=project(w)
 return [el.clientWidth*x/100,el.clientHeight*y/100]
}
function enableMap(){
 paintWorlds()
 const el=$('view')
 let pressed
 el.onpointerdown=e=>{if(e.pointerType==='mouse')pressed=[e.clientX,e.clientY,el.scrollLeft,el.scrollTop]}
 el.onpointermove=e=>{
 if(!pressed||!e.buttons)return
 let dx=pressed[0]-e.clientX,dy=pressed[1]-e.clientY
 if(Math.abs(dx)+Math.abs(dy)>6){
 el.scrollLeft=pressed[2]+dx;el.scrollTop=pressed[3]+dy;el.classList.add('dragging')
 }
 }
 el.addEventListener('click',e=>{if(el.classList.contains('dragging')){e.stopPropagation();el.classList.remove('dragging')}},true)
 el.onpointerup=()=>{pressed=null;setTimeout(()=>el.classList.remove('dragging'),20)}
}
function toggleFilms(){films=!films;render()}
function skipFilm(){if(cut)cut()}
function screen(name,width,height){
 const cv=document.createElement('canvas');cv.id=name
 const ratio=Math.min(1.6,window.devicePixelRatio||1)
 cv.width=width*ratio;cv.height=height*ratio
 const ctx=cv.getContext('2d');ctx.scale(ratio,ratio)
 return [cv,ctx]
}
function animate(ms,paint,done){
 const then=performance.now()
 let id,finished=false
 function finish(){
 if(finished)return
 finished=true;cancelAnimationFrame(id);cut=null;done()
 }
 function tick(now){
 if(finished)return
 const t=clamp((now-then)/ms)
 try{paint(t)}catch(err){console.error(err);finish();return}
 if(t<1)id=requestAnimationFrame(tick);else finish()
 }
 cut=finish;tick(then)
}
function fleetRun(results,done,enemy=false){
 const paths=results.filter(r=>r&&r.from!=null&&r.from!==r.w)
 if(!films||!paths.length)return done()
 const map=$('galaxy'),v=$('view')
 app.inert=true
 if(compact())v.scrollIntoView({block:'center'})
 const [cv,c]=screen('flight',map.clientWidth,map.clientHeight)
 const skip=document.createElement('button')
 skip.id='skip';skip.textContent='Skip movement  ›';skip.onclick=skipFilm
 document.body.append(skip);map.append(cv)
 for(const r of paths)map.querySelectorAll('[data-unit="'+r.id+'"]').forEach(e=>e.style.opacity=0)
 const moves=paths.map((r,i)=>{
 const [x,y]=mapPoint(r.from,map),[X,Y]=mapPoint(r.w,map)
 return {x,y,X,Y,side:g.u[r.id].s,delay:enemy?i*.18:0}
 })
 animate(enemy?1800:1080,t=>{
 c.clearRect(0,0,cv.width,cv.height)
 moves.forEach(({x,y,X,Y,side,delay},i)=>{
 const p=clamp((t-delay)/(enemy?.51:1)),f=p*p*(3-2*p),alt=sin(f*PI)
 const a=x+(X-x)*f,b=y+(Y-y)*f-alt*49,theta=Math.atan2(Y-y-49*PI*cos(f*PI),X-x)
 if(i===0){v.scrollLeft=a-v.clientWidth/2;v.scrollTop=b-v.clientHeight/2}
 c.beginPath();c.moveTo(x,y)
 for(let j=1;j<=40;j++){const k=j*f/40;c.lineTo(x+(X-x)*k,y+(Y-y)*k-49*sin(k*PI))}
 c.strokeStyle=side?'#72ddffbb':'#ff985fdd';c.lineWidth=2;c.stroke()
 c.save();c.translate(a,b);c.rotate(theta)
 for(const j of [-1,1])ship(c,-33,j*18,32,side,0,0,1,t)
 ship(c,0,0,70+alt*36,side,0,0,.97-alt*.5,t)
 c.restore()
 if(p>.86)halo(c,X,Y,40,'#ffe598',clamp((p-.86)*6))
 })
 },()=>{cv.remove();skip.remove();app.inert=false;done()})
}
document.addEventListener('keydown',e=>{if(cut&&e.key==='Escape'){e.preventDefault();skipFilm()}})


function cinema(r,done,review=false){
 if((!films&&!review)||!r.battle)return done()
 const {win,a,b,ar,dr}=r.battle,u=g.u[r.id]
 const card=document.createElement('section')
 card.id='cinema'
 const total=(n,d)=>n+d[0]+d[1]
 const panel=(text,s,val)=>'<div class="s'+s+'"><div>'+text+'</div><strong>'+val+'</strong></div>'
 card.innerHTML='<header>'+title( 'Orbital engagement • Round '+(review?g.r-1:g.r))+'<h2>'+names[r.w]+'</h2></header><footer>'+panel(u.name,u.s,total(a,ar))+'<div id="caption">Closing range</div>'+panel('Orbital defense',1-u.s,total(b,dr))+'</footer><button onclick="skipFilm()">Skip battle ›</button>'
 document.body.append(card);app.inert=true
 const W=card.clientWidth,H=card.clientHeight
 const [cv,c]=screen('theatre',W,H);card.prepend(cv)
 const world=globe(r.w,640),sun=tints[surfaces[r.w]],loser=win?1:0
 const cap=$('caption'),size=Math.min(W*.37,H*.74)
 const fracture=win&&r.w===0
 animate(4050,p=>{
 const t=p*4.05,hit=clamp((p-.6)*4)
 c.clearRect(0,0,W,H);c.save()
 c.translate(3*sin(t*82)*sin(PI*hit),5*sin(t*125)*sin(PI*hit))
 const radius=Math.min(W*.32,H*.56)*(1+.13*p),cx=W*(.49+.05*p),cy=H*.56
 halo(c,cx,cy,radius*1.28,sun,.75)
 c.drawImage(world,cx-radius,cy-radius,2*radius,2*radius)
 const shade=c.createLinearGradient(0,0,0,H)
 shade.addColorStop(0,'#05071c36');shade.addColorStop(.5,'#040617a1');shade.addColorStop(1,'#0a05186b')
 c.fillStyle=shade;c.fillRect(-10,-10,W+20,H+20)
 halo(c,cx-radius*.57,cy-radius*.795,Math.max(45,radius*.44),'#ffaf67',.83)
 const e=clamp(p*3.5),approach=1-(1-e)**3
 const positions=[]
 for(let j=0;j<2;j++){
 const sign=j?-1:1,side=u.s^j,loss=loser===j?hit:0
 const x=W*(.5-sign*(.64-.393*approach+.14*loss)),y=H*(.49+sign*(.1-.04*p)+loss*.12)
 positions.push([x,y])
 for(let k=0;k<3;k++){
 const depth=.15+k*.095
 c.save()
 if(j){c.translate(x*2,0);c.scale(-1,1)}
 ship(c,x-(k-1)*size*.32,y-sign*size*(.32+.1*(k%2)),size*depth,side,0,-.16,.7,t)
 c.restore()
 }
 c.save();c.globalAlpha=1-loss*.6
 if(j){c.translate(x*2,0);c.scale(-1,1)}
 ship(c,x,y,size*(.84+.21*p),side,-.13+loss*.48,.42-.65*p,.41+.32*sin(t*1.6),t)
 c.restore()
 }
 for(let j=0;j<28;j++){
 const from=j%2,k=(p-.245-j*.014)/.132
 if(k<0||k>1)continue
 const [x,y]=positions[from],[X,Y]=positions[1-from]
 const dx=X-x,dy=Y-y+size*.085*sin(j*21),col=(u.s^from)?'#60ceff':'#ff823e'
 c.save();c.globalCompositeOperation='lighter'
 stroke(c,x+dx*k,y+dy*k,x+dx*(k+.1),y+dy*(k+.1),col,3)
 stroke(c,x+dx*k,y+dy*k,x+dx*(k+.1),y+dy*(k+.1),'#fff7e3',1)
 halo(c,x+dx*k,y+dy*k,12,col,.88)
 if(k>.85)halo(c,X,y+dy,26,col,.96)
 c.restore()
 }
 if(p>.59){
 const [X,Y]=positions[loser]
 for(let k=0;k<9;k++){
 const v=clamp((p-.59-k*.017)/.22)
 if(v>0&&v<1)halo(c,X+size*.32*sin(k*7),Y+size*.11*cos(k*4),2+size*.28*v,'#ff762b',sin(v*PI))
 }
 for(let k=1;k<100;k++){
 const f=clamp((p-.61-k*.0008)/.35),dx=cos(k*47)*size*.007*(k%85),dy=sin(k*47)*size*.005*(k%79)
 stroke(c,X+dx*f,Y+dy*f,X+dx*f*1.07,Y+dy*f*1.07,'rgba(255,190,91,'+(1-f)+')',1.7)
 }
 if(fracture)halo(c,cx,cy,radius*1.1,'#ff8429',.6*sin(hit*PI))
 }
 c.restore()
 card.classList.toggle('reveal',p>.61)
 cap.textContent=p<.26?'Closing range':p<.61?'Batteries firing':fracture?'Palace seal broken':win?'Attack succeeds':'Attack repelled'
 },()=>{card.remove();app.inert=false;done()})
}

