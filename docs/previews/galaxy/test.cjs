// Run with node docs/previews/galaxy/test.cjs. No browser or game server needed.
const fs = require('node:fs')
const assert = require('node:assert/strict')
const path = require('node:path')
const vm = require('node:vm')
let seed = 19
const math = Object.create(Math)
math.random = () => ((seed = seed * 16807 % 2147483647) - 1) / 2147483646
const engine = fs.readFileSync(path.join(__dirname, 'war.js'), 'utf8')
vm.runInNewContext(engine + '\n(' + tests.toString() + ')()', { Math: math, assert, console })

function tests() {
  start()
  assert.equal(odds(0), 44)
  assert.equal(odds(11), 100)
  g.u[0].w = 2
  g.owner[2] = 0
  assert(!reachable(g.u[0]).includes(0))
  g.owner[1] = 0
  assert(reachable(g.u[0]).includes(0))
  assert(networks(0).includes(1))
  g.owner[2] = 1
  assert(networks(0).includes(1)) // Bodt still supplies Mars
  g.owner[10] = 1
  assert(!networks(0).includes(1))
  start()
  g.chaos = 4
  order(0, 2, 'move', {gift:true})
  assert.equal(g.chaos, 6)
  assert.equal(g.u[1].n, 4)
  start(1)
  g.u[4].w = 0
  g.u[0].w = 2
  g.owner[2] = 0
  duel()
  assert.notEqual(g.won, null)

  const wins = [0,0]
  for(let i=0;i<60;i++){
    start(i%2, i%3)
    while(g.won===null){
      assert(g.r<=14)
      if(g.choices) choose(g.choices[0])
      const offer=dilemma()
      if(offer) offer[offer[2][3]?3:2][2]()
      for(const p of plan(g.side)){
        if(g.won!==null) break
        const u=g.u[p.id],o={}
        if(p.kind==='move' && g.owner[p.w]!==u.s){
          o.card=g.hand[u.s].find(c=>tactics[c][2]<=g.stock[u.s])
          if(legalGift(u) && matchup(u,p.w).odds<55) o.gift=true
        }
        order(p.id,p.w,p.kind,o)
      }
      if(g.won===null) finishRound()
      for(const u of g.u){
        assert(u.n>=0 && u.n<=u.max)
        if(u.n) assert.equal(g.owner[u.w],u.s)
      }
      assert(g.stock.every(n=>n>=0))
      assert(g.chaos<=12)
    }
    wins[g.won]++
  }
  assert(wins.every(n=>n>0))
  console.log('Passed 60 campaigns. Traitor and Loyalist victories:',wins)
}
