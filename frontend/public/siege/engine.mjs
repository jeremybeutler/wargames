// A lane is measured from 0 at the keep to 100 at the siege camp.
export const forts = [
  ['Winterfell','Frozen river','Ice slows the attackers on both bridges by 48%. Send archers behind shields.'],
  ['The Red Keep','Wildfire','Each fallen gate ignites its lane for 6 seconds. Wait out the flames before reinforcing.'],
  ['Minas Tirith','White stone','Both gates slowly repair after 5 seconds without damage. Concentrate on one gate.']
]
export const deck = [
  // name, cost, hp, speed, range, damage, delay, description
  ['Guard',3,155,5.1,4,16,1,'Two shield guards. Put them in front of fragile troops.'],
  ['Archer',3,70,5.3,18,22,1.1,'Long range. Fire from behind a guard or across the river.'],
  ['Lancer',4,185,10,5,36,1.15,'Fast rider. First strike deals double damage.'],
  ['Ram',5,340,4.8,5,82,1.45,'Ignores troops and smashes buildings. Protect its flanks.'],
  ['Axeman',4,235,5,5,33,1.3,'Sweeping blows hit all nearby enemies.'],
  ['Healer',3,92,5.5,12,23,1.1,'Mends injured troops. Uses a weak attack when alone.']
]
export const duration=150
export const skill=['Sally','Bombard']
export const skillText=['Stun enemies in one lane and reinforce its standing gate.','Strike enemy troops and the first standing structure in one lane.']
function building(side,lane,y,max){
  return {side,lane,y,max,hp:max,cd:0,last:-10,building:true}
}
export function start(fort,player){
  const sides=[0,1].map(side=>({
    supply:7,hand:[0,1,3,2,4,5],power:10,
    core:building(side,-1,side?94:8,side?570:570),
    posts:[0,1].map(l=>building(side,l,side?78:22,side?230:320))
  }))
  return {fort,player,sides,units:[],time:0,botDue:1.7,fire:[0,0],events:[],winner:null,kills:[0,0],serial:0}
}
function event(g,type,obj,to=obj){
  g.events.push({type,from:{...obj},to:{...to}})
}
function hit(g,target,damage){
  if(target.hp<=0)return
  target.hp=Math.max(0,target.hp-damage)
  target.last=g.time
  if(target.hp)return
  event(g,target.building?'ruin':'fall',target)
  if(!target.building)g.kills[1-target.side]++
  else if(target.lane<0)g.winner=1-target.side
  else if(!target.side && g.fort===1)g.fire[target.lane]=6
}
const front=(side,lane)=>side.posts[lane].hp?side.posts[lane]:side.core
export function play(g,side,slot,lane){
  if(g.winner!==null||![0,1].includes(lane)||!Number.isInteger(slot)||slot<0||slot>4)return false
  const team=g.sides[side]
  if(slot===4){
    if(team.power>0)return false
    team.power=25
    const target=front(g.sides[1-side],lane)
    event(g,side?'blast':'frost',{side,lane,y:50})
    for(const u of g.units)if(u.side!==side&&u.lane===lane){
      hit(g,u,side?61:36)
      if(!side)u.stun=3
    }
    if(side)hit(g,target,54)
    else{
      const post=team.posts[lane]
      if(post.hp)post.hp=Math.min(post.max,post.hp+56)
    }
    return true
  }
  const id=team.hand[slot],card=deck[id]
  if(team.supply<card[1])return false
  team.supply-=card[1]
  team.hand.push(...team.hand.splice(slot,1))
  for(let n=0;n<(id===0?2:1);n++){
    const u={side,id,lane,y:side?84:17,hp:card[2],max:card[2],cd:.25,stun:0,
      charge:id===2,serial:g.serial++,last:-5,offset:id===0?(n?22:-22):0}
    g.units.push(u)
    event(g,'spawn',u)
  }
  return true
}
// The captain sees only the battlefield and its own hand.
export function captain(g,side,random=Math.random){
  const team=g.sides[side],enemy=g.sides[1-side]
  const pressure=[0,1].map(lane=>g.units.filter(u=>u.lane===lane).reduce((p,u)=>
    p+(u.side===side?-.45:1)*(u.id===3?2:1),0))
  const weak=enemy.posts[0].hp<enemy.posts[1].hp?0:1
  const lane=Math.max(...pressure)>1 ? Number(pressure[1]>pressure[0]) : random()<.65?weak:1-weak
  if(!team.power&&(pressure[lane]>0||side))play(g,side,4,lane)
  const options=team.hand.slice(0,4).map((id,i)=>({id,i,score:random()+
    (id===4&&pressure[lane]>1?1:0)+(id===3&&pressure[lane]<=0 ? .65 : 0)-
    (id===5&&pressure[lane]>=0?1:0)})).sort((a,b)=>b.score-a.score)
  const card=options.find(c=>deck[c.id][1]<=team.supply)
  if(card)play(g,side,card.i,lane)
}
function nearest(list,y){
  return list.reduce((best,u)=>!best||Math.abs(u.y-y)<Math.abs(best.y-y)?u:best,null)
}
export function tick(g,dt,random=Math.random){
  if(g.winner!==null)return
  g.time+=dt
  if(g.time>=duration){g.winner=0;return}
  for(const side of g.sides){
    side.supply=Math.min(10,side.supply+dt*(g.time>duration-40?1.36:.86)*(side===g.sides[1]?1.1:1))
    side.power=Math.max(0,side.power-dt)
  }
  if(g.time>=g.botDue){
    captain(g,1-g.player,random)
    g.botDue=g.time+2.4+random()*1.9
  }
  for(const team of g.sides){
    for(const wall of [...team.posts,team.core]){
      if(!wall.hp)continue
      wall.cd-=dt
      if(g.fort===2&&!wall.side&&wall.lane>=0&&g.time-wall.last>5)wall.hp=Math.min(wall.max,wall.hp+dt*6)
      if(wall.cd>0)continue
      const victim=nearest(g.units.filter(u=>u.hp&&u.side!==wall.side&&
        (wall.lane===u.lane||wall.lane===-1&&!team.posts[u.lane].hp)&&Math.abs(u.y-wall.y)<23),wall.y)
      if(victim){
        wall.cd=1.1
        event(g,'arrow',wall,victim)
        hit(g,victim,wall.side?13:15)
      }
    }
  }
  for(const u of g.units){
    if(!u.hp)continue
    u.cd-=dt
    u.stun=Math.max(0,u.stun-dt)
    if(u.side&&g.fire[u.lane]>0&&u.y<48)hit(g,u,dt*28)
    if(u.stun||!u.hp)continue
    const [,,,speed,range,dmg,delay]=deck[u.id]
    const near=g.units.filter(v=>v.hp&&v.lane===u.lane&&Math.abs(u.y-v.y)<=range)
    const heal=u.id===5&&near.find(v=>v!==u&&v.side===u.side&&v.hp<v.max)
    const enemy=near.filter(v=>v.side!==u.side)
    const target=heal||(u.id!==3&&nearest(enemy,u.y))||front(g.sides[1-u.side],u.lane)
    if(Math.abs(target.y-u.y)<=range){
      if(u.cd>0)continue
      u.cd=delay
      u.attack=g.time
      event(g,heal?'heal':range>6?'arrow':'strike',u,target)
      if(heal)target.hp=Math.min(target.max,target.hp+dmg)
      else{
        hit(g,target,u.id===5?8:dmg*(u.charge?2:1))
        u.charge=false
        if(u.id===4)for(const v of enemy)if(v!==target)hit(g,v,dmg)
      }
      if(g.winner!==null)return
    }else{
      const ice=g.fort===0&&u.side&&Math.abs(u.y-50)<6
      const dir=u.side?-1:1
      const blocked=near.some(v=>v.side===u.side&&v.offset===u.offset&&
        ((v.y-u.y)*dir>0||(v.y===u.y&&v.serial<u.serial))&&Math.abs(v.y-u.y)<3.4)
      if(!blocked)u.y+=speed*dt*dir*(ice ? .52 : 1)
    }
  }
  g.fire=g.fire.map(t=>Math.max(0,t-dt))
  g.units=g.units.filter(u=>u.hp)
}
