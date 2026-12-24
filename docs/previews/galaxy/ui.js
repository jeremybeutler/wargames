'use strict'
const $=id=>document.getElementById(id),app=$('app'),modal=$('modal')
const saveKey='terra-campaign-v2'
let side=0,difficulty=1,active,target,opts={},zoom=false,intel=true,saved,saveOK=true
const compact=()=>matchMedia('(max-width:980px)').matches
const rank=u=>roster[u.id][4]
function button(text,action,cls='',disabled=false){return '<button class="'+cls+'" onclick="'+action+'" '+(disabled?'disabled':'')+'>'+text+'</button>'}
function title(t){return '<div class="eyebrow">'+t+'</div>'}
function pop(html,lock=false){
 modal.innerHTML='<div class="stack">'+html+'</div>'
 modal.oncancel=e=>{if(lock)e.preventDefault()}
 if(!modal.open)modal.showModal()
 modal.scrollTop=0
}
function closePop(){modal.close()}
function save(){
 saved=JSON.parse(JSON.stringify(g))
 try{localStorage.setItem(saveKey,JSON.stringify(g))}catch{saveOK=false}
}
try{saved=JSON.parse(localStorage.getItem(saveKey))}catch{saveOK=false}
function landing(){
 closePop()
 app.innerHTML=`<main class="landing"><section class="start"><div class="hero">
 <div class="eyebrow">The Horus Heresy</div><h1>War for Terra</h1>
 </div><div class="choose stack">
 <div class="center">${title('24 worlds &nbsp; ◆ &nbsp; 8 Legions &nbsp; ◆ &nbsp; 14 rounds')}</div>
 <div class="factions">
 ${['Break the gates','Hold the line'].map((name,i)=>button(title(forces[i])+'<h2 class="s'+i+'">'+name+'</h2><p>'+[
 'Take two gates, then break the palace. Trade troops for the power of Chaos or keep your Legions intact.',
 'Protect Terra until relief arrives, destroy the Sons of Horus, or stake the war on a final duel.'
 ][i]+'</p>','side='+i+';landing()','faction '+(side===i?'on':''))).join('')}
 </div>
 <div class="row"><div class="tools">${['Recruit','Veteran','Brutal'].map((label,i)=>button(label,'difficulty='+i+';landing()',difficulty===i?'on':'')).join('')}</div>
 <small>${['Equal combat strength • Full enemy forecasts','Enemy combat bonus +'+(1+side)+' • Full enemy forecasts','Enemy combat bonus +'+(2+side)+' • Full enemy forecasts'][difficulty]}</small></div>
 <div class="row rule">${button('How to play','rules()')}${saved&&saved.won===null?button('Resume '+forces[saved.side]+' · R'+saved.r,'resume()'):''}
 ${button('Lead the '+forces[side],'newGame()','action '+(side?'cool':''))}</div>
 <small class="center">Solo campaign &nbsp; · &nbsp; ${saveOK?'Autosaves on this device':'Keep this tab open to retain your campaign'} &nbsp; · &nbsp; One order per Legion each round</small>
 </div></section></main>`
}
function newGame(){
 if(saved&&saved.won===null)return pop('<h2>Replace your campaign?</h2><p>This starts a new war in your current save slot.</p>'+button('Start a new war','launch()','action')+button('Go back','closePop()'))
 launch()
}
function launch(){
 closePop();start(side,difficulty?difficulty+side:0);save();selectFirst();intro()
}
function intro(){
 pop('<div class="banner"></div>'+title('Round 1 • '+forces[g.side])+'<h2>'+(g.side?'Guard the four gates':'Open the road to Terra')+'</h2><p>'+(g.side?
 'Deny the enemy two of the four gates around Terra. Start by moving the Imperial Fists into a threatened gate, or dig in at Inwit.':
 'The Sons of Horus can strike Cthonia immediately. Send the World Eaters toward Mars to open a second route.')+'</p><p>Pick a Legion below the map, then a world with a gold ring. Each Legion gets one order. Dashed red lines show enemy plans. Drive a fleet back to cancel its order.</p><p class="gold">Bonus objective • Hold '+names[g.contract]+' at the end of a round by round 3 for 3 supply and an extra tactic.</p>'+button('Issue orders','closePop()','action'))
}
function resume(){
 closePop();g=JSON.parse(JSON.stringify(saved));side=g.side;difficulty=g.level?g.level-side:0;selectFirst()
 if(g.phase==='brief')brief()
 else if(g.choices)doctrine()
}
function selectFirst(){
 let u=units(g.side).find(v=>!v.done)||units(g.side)[0]
 if(!u)return victory()
 selectUnit(u.id)
}
function selectUnit(id){
 active=id;let u=g.u[id];opts={};target=u.w
 render(true)
}
function aim(w){
 target=w;opts={};render()
 if(compact())$('panel').scrollIntoView({block:'start'})
}
function focusAt(w){
 const v=$('view'),map=$('galaxy')
 if(!v)return
 v.scrollLeft=map.clientWidth*project(w)[0]/100-v.clientWidth/2
 v.scrollTop=map.clientHeight*project(w)[1]/100-v.clientHeight/2
}
function line(a,b,color,width,extra=''){
 return '<line x1="'+project(a)[0]+'%" y1="'+project(a)[1]+'%" x2="'+project(b)[0]+'%" y2="'+project(b)[1]+'%" stroke="'+color+'" stroke-width="'+width+'" '+extra+'/>'
}
function galaxy(){
 const u=g.u[active],access=u.done?[]:reachable(u)
 let svg='<svg><defs><marker id="arrow" orient="auto" refX="14" refY="4" markerWidth="16" markerHeight="8"><path d="M0 0L8 4L0 8Z" fill="#ff715f"/></marker></defs>'
 for(let i=0;i<24;i++)for(const j of adj[i])if(j>i){
 const own=g.owner[i]===g.owner[j]&&g.owner[i]>=0
 svg+=line(i,j,own?(g.owner[i]?'#80ceefbb':'#ff826ccc'):(i===u.w||j===u.w?'#e6c68cac':'#ebdcb542'),own?1.7:1.2)
 }
 if(intel)for(const p of g.plans)if(!g.u[p.id].done&&g.u[p.id].n&&p.kind==='move')svg+=line(p.from,p.w,'#ff6a58',2.4,'class="path" marker-end="url(#arrow)"')
 if(access.includes(target))svg+=line(u.w,target,'#ffdf87',3.5,'class="path"')
 return svg+'</svg>'+names.map((name,i)=>{
 const [x,y,k]=project(i)
 const at=g.u.filter(a=>a.n&&a.w===i)
 const shipIcon=at.slice(0,3).map((a,i)=>'<canvas class="mini" style="margin-top:'+(i*11)+'px" data-unit="'+a.id+'" data-side="'+a.s+'" width="180" height="80"></canvas>').join('')
 const marks=at.map(a=>'<b data-unit="'+a.id+'" title="'+a.name+'" class="s'+a.s+(a.id===active?' current':'')+(a.done?' spent':'')+'">'+rank(a)+' '+a.n+'</b>').join('')
 let marker=g.fort.includes(i)?'▣ ':gates.includes(i)?'◇ ':prizes.includes(i)?'✦ ':''
 return `<button aria-label="${name}" class="world s${g.owner[i]} ${i===0?'terra':''} ${i===u.w?'origin':''} ${access.includes(i)?'reach':''} ${i===target?'focus':''}" style="left:${x}%;top:${y}%;--diam:${(i===0?66:gates.includes(i)?44:at.length?40:32)*k*(zoom?1.56:1)}px;--atmos:${tints[surfaces[i]]}" onclick="aim(${i})"><span class="tokens">${marks}</span>${shipIcon}<span class="sphere"><canvas class="planet" data-w="${i}" width="136" height="136"></canvas></span><span class="label">${i===g.contract?'★ ':''}${marker+name}${i===0?'  '+g.hp:''}</span></button>`
 }).join('')
}
function render(focus=false){
 const s=g.side,u=g.u[active],ready=units(s).filter(v=>!v.done)
 const v=$('view'),x=v?.scrollLeft||0,y=v?.scrollTop||0,top=$('panel')?.scrollTop||0
 const canDuel=g.side===1&&gates.includes(g.u[0].w)&&here(0,1).some(a=>!a.done)
 const hp=Array.from({length:6},(_,i)=>'<i class="'+(i<g.hp?'full':'')+'"></i>').join('')
 app.innerHTML=`<div class="game">
 <header class="bar"><div class="brand"><span class="eagle">◆</span> The Horus Heresy</div>
 <div>${title('Round')}<strong>${g.r} / 14</strong></div>
 <div>${title('Palace '+g.hp+'/6')}<div class="pips">${hp}</div></div>
 <div>${title('Supply')}<strong>${g.stock[s]}</strong> <span class="gold">+${income(s)}</span></div>
 <div>${title('Corruption '+g.chaos)}<div class="pips corruption">${Array.from({length:12},(_,i)=>'<i class="'+(i<g.chaos?'full':'')+'"></i>').join('')}</div></div>
 <div class="tools">${button('Intel','intelBook()')}${button('Rules','rules()')}${button('Menu','menu()')}</div></header>
 <div class="strip"><span class="gold">${s?'Hold Terra through round 14':'Break the palace by round 14'} &nbsp; · &nbsp; ${gateCount()}/4 gates held by Traitors</span>
 <span class="event dim">${events[g.event].join(' · ')}</span>${button('Enemy orders','forecasts()')}</div>
 <div class="board">
 <section class="theater">
 <div class="viewport" id="view"><div id="galaxy" class="map ${zoom?'large':''}">${galaxy()}</div></div>
 <div class="legend"><span class="red">● Traitor</span><span class="blue">● Loyalist</span><span>◇ Gate</span><span>✦ Depot</span><span class="gold">★ Bounty</span>
 ${button(perspective?'3D view':'Top view','perspective=!perspective;render(true)',perspective?'on':'')}${button(films?'Cinema on':'Cinema off','toggleFilms()')}${button(intel?'Hide plans':'Show plans','intel=!intel;render()')}${button(zoom?'− Zoom':'+ Zoom','zoom=!zoom;render(true)')}${button('Terra','focusAt(0);aim(0)')}</div>
 <div class="roster">${g.u.filter(a=>a.s===s).map(a=>button('<span class="rank s'+a.s+'">'+rank(a)+'</span><span>'+a.name+'<small>'+(a.n?(a.done?'✓ ':'')+a.n+' · '+names[a.w]:'Broken')+'</small></span>','selectUnit('+a.id+')',a.id===active?'on':'',!a.n)).join('')}</div>
 </section>
 <aside id="panel"><div class="banner ${s?'right':''}"></div><div class="orders stack">
 <div class="row">${title(forces[s]+' • '+ready.length+' ready')}<small>${rank(u)} &nbsp; ${u.n}/${u.max} troops</small></div>
 <h2>${u.name}</h2>
 <details class="trait"><summary>${names[u.w]} · ${networks(s).includes(u.w)?'Supplied':'Isolated (−2 attack)'} · Ability</summary>${roster[u.id][3]}</details>
 ${canDuel?button('Final duel · Risk the war','duelPrompt()','red'):''}
 ${orders(u)}
 ${g.contract!=null?'<small class="gold">★ Hold '+names[g.contract]+' by round '+Math.min(14,Math.ceil(g.r/3)*3)+' for 3 supply and a tactic.</small>':''}
 ${button('End round '+g.r,'pass()',ready.length?'':'action')}
 </div></aside></div></div>`
 enableMap()
 if(focus)focusAt(u.w)
 else{$('view').scrollLeft=x;$('view').scrollTop=y;$('panel').scrollTop=top}
}
function breakdown(obj){return Object.entries(obj).filter(([,n])=>n).map(([key,n])=>key+' '+(n>0?'+':'')+n).join(' · ')}
function orders(u){
 const s=u.s,w=target,d=g.owner[w],same=w===u.w
 let plans=g.plans.filter(p=>p.w===w&&!g.u[p.id].done&&g.u[p.id].n)
 let html='<div class="rule stack"><div class="row"><h3>'+(same?'':d===s?'Jump to ':'Assault ')+names[w]+'</h3><span class="s'+d+'">'+(forces[d]||'Neutral')+'</span></div>'
 if(!w)html+='<small>Palace · '+g.hp+' hits left. '+(g.r<5?'Aegis adds 2 defense through round 4.':'')+'</small>'
 if(gates.includes(w))html+='<small>Gate · Two Traitor gates open Terra to attack.</small>'
 if(prizes.includes(w))html+='<small>Depot · 2 supply on capture, +1 each round while linked.</small>'
 if(g.fort.includes(w))html+='<small>Entrenched · +3 defense</small>'
 for(const a of g.u.filter(v=>v.w===w&&v.n&&v.id!==u.id))html+='<small class="s'+a.s+'">'+a.name+' · '+a.n+' troops</small>'
 if(plans.length)html+='<small class="red">'+plans.map(p=>g.u[p.id].name+' will '+(p.kind==='move'?'move here':p.kind==='dig'?'dig in':'muster')).join('. ')+'.</small>'
 html+='</div>'
 if(u.done)return html+'<p>Orders complete. '+(units(s).some(v=>!v.done)?'Pick another Legion below the map.':'End the round to resolve enemy orders.')+'</p>'
 const home='<small>Choose a gold-ringed world to move or attack.</small>'
 if(same){
 const up=Math.min(u.max-u.n,recovery(u))
 const targets=reachable(u).filter(j=>g.owner[j]!==s).sort((a,b)=>priority(b)-priority(a))
 const first=targets[0]
 let move=first!=null?button('Inspect '+names[first]+' · '+matchup(u,first).odds+'%','aim('+first+')','action '+(s?'cool':'')):''
 return html+home+move+'<div class="pair">'+button('Muster +'+up+'<small>'+price(u)+' supply</small>',"commit('muster')",'',!up||g.stock[s]<price(u))+button('Dig in<small>+3 defense</small>',"commit('dig')",'',g.fort.includes(w))+'</div>'
 }
 if(!reachable(u).includes(w))return html+'<p>'+(!w&&!s&&gateCount()<2?'Capture two gates to break the blockade.':'Beyond jump range. Move one lane, or two through friendly space.')+'</p>'+button('Back to '+names[u.w],'aim('+u.w+')')
 if(d===s)return html+button('Jump to '+names[w],"commit('move')",'action cool')+button('Cancel','aim('+u.w+')')
 const {a,b,atk,def,odds,guard}=matchup(u,w,opts)
 html+='<div class="forecast"><div class="row"><strong>'+a+' vs '+b+'</strong><span class="gold">'+odds+'% to win</span></div><div class="track"><div style="width:'+odds+'%"></div></div><small>Each side adds 2d6. Ties defend.</small><details><summary>Combat modifiers</summary>Attack · '+breakdown(atk)+'<br>Defense · '+breakdown(def)+'</details></div>'
 const cost=opts.card===1?' Shock troops cost 1 more.':''
 html+='<small>'+(w===0?'Win to break one palace seal.':here(w,1-s).length>1?'Win to drive off one Legion.':'Win to take '+names[w]+'.')+(guard?' Rout the defender to cancel its order.':'')+(opts.card===4?' No loss if repelled.':' Defeat costs 1 troop.')+cost+'</small>'
 html+='<select aria-label="Tactic" onchange="setCard(this.value)"><option value="">No tactic</option>'+g.hand[s].map((k,i)=>'<option value="'+k+'" '+(k===opts.card?'selected':'')+' '+(tactics[k][2]>g.stock[s]?'disabled':'')+'>'+tactics[k][0]+' · '+tactics[k][2]+' supply</option>').join('')+'</select>'
 if(opts.card!=null)html+='<small>'+tactics[opts.card][1]+'</small>'
 if(u.id===0&&g.command)html+='<label><input type="checkbox" onchange="toggleOpt(0)" '+(opts.command?'checked':'')+'>Command +4 · Once per war</label>'
 if(legalGift(u))html+='<label><input type="checkbox" onchange="toggleOpt(1)" '+(opts.gift?'checked':'')+'>Gift of Chaos +4 · +2 corruption</label>'+([6,12].includes(g.chaos+2)?'<small class="red">This Gift takes 1 troop from every Legion above one strength on your side.</small>':'')
 return html+button('Confirm assault',"commit('move')",'action '+(s?'cool':''))+button('Cancel','aim('+u.w+')')
}
function priority(w){return (w===0?150:0)+(gates.includes(w)?90:0)+(g.contract===w?40:0)+(prizes.includes(w)?30:0)+matchup(g.u[active],w).odds*.5}
function toggleOpt(i){const key=i?'gift':'command';opts[key]=!opts[key];render()}
function setCard(v){opts.card=v===''?undefined:+v;render()}


function commit(kind){
 if(cut)return
 const r=order(active,target,kind,opts)
 if(!r)return
 opts={};save()
 fleetRun([r],()=>cinema(r,()=>showResult(r)))
}
function showResult(r){
 if(g.won!==null)return victory()
 if(!r.battle)return next()
 const {ar,dr,a,b,win,atk,def}=r.battle
 const show=(name,d,n)=>'<div class="center">'+title(name)+d.map(x=>'<span class="die">'+x+'</span>').join('')+'<h3>+ '+n+' = '+(n+d[0]+d[1])+'</h3></div>'
 pop('<div class="banner"></div>'+title('Battle of '+names[r.w])+'<h2>'+(win?'Victory':'Repelled')+'</h2><div class="pair">'+show('Attack',ar,a)+show('Defense',dr,b)+'</div><p>'+r.msg+'</p><small>'+breakdown(atk)+'<br>'+breakdown(def)+'</small>'+button(units(g.side).some(u=>!u.done)?'Next Legion':'Review the front','next()','action'),true)
}
function next(){
 closePop();selectFirst()
 if(compact())window.scrollTo(0,0)
}
function pass(){
 const n=units(g.side).filter(u=>!u.done).length
 if(n)return pop('<h2>End the round?</h2><p>'+n+' Legion'+(n===1?' has':'s have')+' not acted. Unused orders expire.</p>'+button('End round','resolveEnemy()','action')+button('Keep playing','closePop()'))
 resolveEnemy()
}
function resolveEnemy(){
 closePop();finishRound();save()
 fleetRun(g.report,()=>{
 if(g.won!==null)return victory()
 selectFirst();brief()
 },true)
}
function brief(){
 const offer=dilemma()
 pop(title(forces[1-g.side]+' • Round '+(g.r-1))+'<h2>Enemy movements</h2>'+g.report.map((r,i)=>'<div class="log">'+r.msg+(r.battle?button('▶ Replay battle','reviewBattle('+i+')','replay'):'')+'</div>').join('')+'<div class="rule"><h3>'+events[g.event][0]+'</h3><p>'+events[g.event][1]+'</p></div>'+(offer?crisis(offer):button('Begin round '+g.r,'ack()','action')),true)
}
function reviewBattle(index){
 closePop()
 cinema(g.report[index],brief,true)
}
function ack(){closePop();g.phase='orders';save();if(g.choices)doctrine();else next()}
function doctrine(){
 pop(title('War council • Round '+g.r)+'<h2>Choose a doctrine</h2><p>Your choice lasts for the rest of the war.</p>'+g.choices.map(i=>button('<h3>'+tech[i][0]+'</h3>'+tech[i][1],'adopt('+i+')')).join(''),true)
}
function adopt(i){choose(i);save();next()}
function victory(){
 save()
 pop('<div class="banner"></div>'+title('Round '+g.r+' • '+forces[g.won]+' victory')+'<h2>'+(g.side===g.won?'You won the war':'Your campaign has ended')+'</h2><p>'+g.reason+'</p><div class="rule">'+g.stats[g.side]+' battles won &nbsp; · &nbsp; '+owned(g.side).length+' worlds held &nbsp; · &nbsp; '+g.hp+'/6 seals</div>'+g.log.slice(1,4).map(x=>'<small>'+x[1]+'</small>').join('')+button('Start another campaign','landing()','action')+button('Full history','historyBook(true)'),true)
}
function forecasts(){
 pop(title('Intercepted orders')+'<h2>Enemy plans</h2><p>These targets are locked in. Tactics depend on your moves. An enemy that loses its route will dig in.</p>'+g.plans.map(p=>{
 const u=g.u[p.id]
 return button('<h3>'+u.name+'</h3>'+(u.done||!u.n?'Disrupted':names[p.from]+' · '+(p.kind==='move'?'Move to '+names[p.w]:p.kind==='dig'?'Dig in':'Muster')),'locate('+p.w+')')
 }).join('')+button('Return to map','closePop()'))
}
function locate(w){closePop();target=w;opts={};render();focusAt(w);if(compact())$('view').scrollIntoView()}
function intelBook(){
 let html='<h2>Campaign intelligence</h2>'
 for(let s of [g.side,1-g.side]){
 html+='<h3 class="s'+s+'">'+forces[s]+' · '+owned(s).length+' worlds</h3><small>'+g.stock[s]+' supply · +'+income(s)+' per round · '+g.stats[s]+' victories</small>'
 html+='<p>'+(g.mods[s].map(i=>tech[i].join(' · ')).join('<br>')||'No doctrines yet.')+'</p>'
 html+='<small>Supplied worlds · '+(networks(s).map(w=>names[w]).join(', ')||'None')+'</small>'
 }
 html+=title('Tactics in hand')+g.hand[g.side].map(i=>'<small>'+tactics[i][0]+' ('+tactics[i][2]+') · '+tactics[i][1]+'</small>').join('')
 pop(html+button('Battle history','historyBook(false)')+button('Return to map','closePop()','action'))
}
function historyBook(final){
 pop('<h2>War chronicle</h2>'+button('Back',final?'victory()':'intelBook()')+g.log.map(([r,msg])=>'<div class="log"><small>Round '+r+'</small>'+msg+'</div>').join(''),final)
}
function duelPrompt(){
 pop(title('Irreversible • Winner takes the war')+'<h2>Issue the challenge?</h2><p>Terra rolls 4 dice. The Warmaster rolls '+(3+Math.floor(g.chaos/3))+' dice. Highest total wins the campaign immediately. Ties favor the Warmaster.</p>'+button('Risk everything','duel();victory()','action')+button('Stand down','closePop()'))
}
function menu(){
 pop('<h2>War for Terra</h2><p>'+forces[g.side]+' · '+['Recruit','Veteran','Brutal'][difficulty]+' · Round '+g.r+'</p><small>'+(saveOK?'Progress saves automatically after every order.':'Storage is unavailable. This tab keeps your progress until closed.')+'</small>'+button('Continue','closePop()','action')+button('Battle history','historyBook(false)')+button('Choose campaign','landing()'))
}
function rules(){
 pop('<h2>Field manual</h2>'+button('Back','closePop()')+`
 <h3>Victory</h3><p>Traitors must control two gates at once to attack Terra. Mars, Tallarn, Inwit and Cthonia are the gates. Each victory at Terra breaks one of six seals, even when defenders remain. The palace has +2 defense through round 4. Breaking all Loyalist Legions also wins.</p>
 <p>Loyalists win by breaking the Sons of Horus or holding Terra through round 14. With a ready Legion on Terra and the Sons at a gate, Loyalists can risk a decisive duel. Terra rolls 4 dice against 3 plus one per 3 corruption. Ties go to the Warmaster.</p>
 <h3>Map & battles</h3><p>Drag to pan and use Zoom for a closer look. The 3D view switch changes to an overhead chart. Cinema controls movement and battle animations. Press Escape or Skip to go straight to the result. Replay enemy battles from the round report.</p><h3>One order per Legion</h3><p>Choose a Legion, then a gold-ringed world. Jump one lane, or two via friendly territory. Moving into an enemy or neutral world attacks it. A defending Legion that loses retreats to the nearest friendly world and loses its order. If none remains, it breaks. Multiple defenders must be driven out individually. At Terra attackers only advance when the last seal falls.</p>
 <p>Dig in for +3 defense through the next enemy phase. Muster spends 1 supply to restore 2 troops, or 1 if isolated. A friendly chain back to any controlled Legion home on your side supplies your troops. Terra is also a Loyalist source. Isolation costs 2 attack. Depots grant 2 supply on capture and 1 per round when supplied. Mars is both a depot and a gate. Stock refreshes to a maximum of 12.</p>
 <h3>Fight with support</h3><p>Each side rolls two dice and adds strength. Defenders win ties. Up to two other friendly Legions on or next to the target each add 1. Expand Combat modifiers to inspect both sides. A loss normally costs 1 troop. Zero troops breaks the Legion. A failed attack stays at its origin.</p>
 <p>Play one tactic per attack. The hand refills to three each round. Command and Gifts can stack with a tactic. At 6 and 12 corruption each Traitor Legion loses one troop before rolling, down to a minimum of one. Chaos stops at 12.</p>
 <h3>Read the war</h3><p>Dashed red lines show enemy plans. Intel shows your supply chains and tactics. Hold the starred bounty through the enemy phase for a bonus. New bounties appear every third round, starting in round 1. Choose a permanent doctrine in rounds 3, 7 and 11.</p>
 <h3>Legion traits</h3>`+roster.map(([n,w,k,t])=>'<p><b>'+n+'</b> · '+names[w]+'<br>'+t+'</p>').join('')+button('Back','closePop()','action'))
}
landing()




function crisis(offer){
 return title('Command decision • Round '+g.r)+'<h2>'+offer[0]+'</h2><p>'+offer[1]+'</p>'+offer.slice(2).map(([name,info,run,disabled],i)=>button('<h3>'+name+'</h3><small>'+info+'</small>','decide('+(i+2)+')','',disabled)).join('')
}
function decide(i){
 const [name,info,run,disabled]=dilemma()[i]
 if(disabled||g.phase!=='brief')return
 run();note(name+' • '+info);ack()
}

