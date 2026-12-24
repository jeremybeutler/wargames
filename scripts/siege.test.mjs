import test from 'node:test'
import assert from 'node:assert/strict'
import {start,play,tick,captain,deck,duration} from '../frontend/public/siege/engine.mjs'

test('a hand rotates only after an affordable deployment',()=>{
  const g=start(0,1)
  assert.equal(play(g,1,2,0),true)
  assert.equal(g.sides[1].supply,2)
  assert.equal(g.sides[1].hand.at(-1),3)
  assert.equal(play(g,1,1,0),false)
  assert.equal(play(g,1,4,1),false)
  assert.equal(g.units.length,1)
})
test('frozen crossings slow only attackers, wildfire burns after a breach, white gates heal',()=>{
  const ice=start(0,1)
  play(ice,1,2,0)
  ice.units[0].y=50
  tick(ice,.1)
  assert.ok(ice.units[0].y>50-deck[3][3]*.1)
  const red=start(1,1)
  red.sides[0].posts[1].hp=40
  red.sides[1].power=0
  play(red,1,4,1)
  assert.deepEqual(red.fire,[0,6])
  assert.equal(play(red,1,4,1),false)
  const white=start(2,0)
  white.sides[0].posts[0].hp=88
  white.sides[0].posts[1].hp=0
  tick(white,.1)
  assert.ok(white.sides[0].posts[0].hp>88)
  assert.equal(white.sides[0].posts[1].hp,0)
})
test('both sides can lose, timeout favors defenders and a finished match cannot change',()=>{
  for(const side of [0,1]){
    const g=start(1,side)
    g.sides[1-side].posts[1].hp=0
    g.sides[1-side].core.hp=10
    play(g,side,2,1)
    g.units[0].y=side?10:92
    g.units[0].cd=0
    tick(g,.01)
    assert.equal(g.winner,side)
    assert.equal(play(g,side,1,0),false)
    tick(g,2)
    assert.equal(g.time,.01)
  }
  const g=start(0,1)
  g.time=duration-.01
  tick(g,.05)
  assert.equal(g.winner,0)
})
test('six seats against the bot finish and active play can win at every site',()=>{
  for(const fort of [0,1,2])for(const side of [0,1]){
    const outcomes=new Set()
    for(let i=0;i<16;i++){
      const g=start(fort,side)
      let seed=1+i
      const random=()=>((seed=seed*16807%2147483647)/2147483647)
      for(let n=0;n<=duration*20 && g.winner===null;n++){
        if(i && n%10===0)captain(g,side,random)
        tick(g,.05,random)
        g.events.length=0
      }
      assert.notEqual(g.winner,null)
      outcomes.add(g.winner)
    }
    assert.equal(outcomes.size,2,'fort '+fort+' side '+side)
  }
})
