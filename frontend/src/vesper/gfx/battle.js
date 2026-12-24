import * as THREE from 'three'
import { FLEETS, LAMPS, SIDE_COLOR, VESPER, WORLDS } from '../data.js'
import { NOISE, noiseUniforms } from './glsl.js'
import { bakeWorld, makePlanet, paintWorld } from './planets.js'
import { shipMaterial, shipModel, spaceLight, stationModel } from './ships.js'
import { paintSky, skyDome, starField } from './sky.js'

const V = (x, y, z) => new THREE.Vector3(x, y, z)
const smooth = t => t * t * (3 - 2 * t), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp
const BOARD = 'vec4 board(vec3 at,vec2 p,float size){vec4 m=modelViewMatrix*vec4(at,1.);m.xy+=p*size;return projectionMatrix*m;}'
const NEUTRAL_LOOK = { key: 'garrison', name: 'Garrison', paint: '#6a7180', second: '#23272f', trim: '#9aa4b4', glow: '#ffe2b0', drive: '#9ec8ff', color: '#aab4c8' }

/** Many short-lived sprites or streaks drawn in one call. */
class Swarm {
  constructor(scene, count, geometry, material, size) {
    this.count = count; this.next = 0; this.size = size
    const g = new THREE.InstancedBufferGeometry()
    g.index = geometry.index
    for (const name of Object.keys(geometry.attributes)) g.setAttribute(name, geometry.attributes[name])
    this.data = {}
    for (const [name, width] of Object.entries(size)) {
      this.data[name] = new THREE.InstancedBufferAttribute(new Float32Array(count * width), width).setUsage(THREE.DynamicDrawUsage)
      g.setAttribute(name, this.data[name])
    }
    this.data.born.array.fill(-99)
    g.instanceCount = count
    this.mesh = new THREE.Mesh(g, material)
    this.mesh.frustumCulled = false
    scene.add(this.mesh)
  }
  add(values) {
    const i = this.next = (this.next + 1) % this.count
    for (const [name, value] of Object.entries(values)) {
      const d = this.data[name], w = this.size[name]
      if (w === 1) d.array[i] = value
      else if (value.isColor) d.array.set([value.r, value.g, value.b], i * w)
      else d.array.set([value.x, value.y, value.z], i * w)
      d.needsUpdate = true
    }
  }
  clear() { this.data.born.array.fill(-99); this.data.born.needsUpdate = true }
}

/**
 * One engagement, played as a short film in two parts. The opening volley stops for the player's decision,
 * then the finish shows whatever the server decided.
 */
export class Battle {
  constructor(renderer, { quality = 1 } = {}) {
    this.renderer = renderer; this.quality = quality
    this.scene = new THREE.Scene()
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 2400)
    this.sun = V(-0.62, 0.34, 0.7).normalize()
    this.time = 0; this.rate = 1; this.shake = 0; this.flash = 0
    this.ships = { attack: [], defend: [] }
    this.queue = []; this.extras = []; this.shot = null; this.seed = 1
    this.sound = () => {}
    const { scene } = this
    scene.environment = spaceLight(renderer)
    scene.environmentIntensity = 1.25
    const key = new THREE.DirectionalLight('#ffedd2', 3.1), fill = new THREE.DirectionalLight('#5f7dff', 1.3)
    key.position.copy(this.sun); fill.position.set(0.8, -0.2, -0.7)
    this.boom = new THREE.PointLight('#ff9a4a', 0, 60, 1.6)
    scene.add(key, fill, this.boom)
    this.skyMap = paintSky(renderer, 2048, ['#16285c', '#3a1650', '#0d3a44'])
    scene.add(skyDome(this.skyMap.texture), this.stars = starField(2200, r => { const a = r() * Math.PI * 2, y = r() * 2 - 1, k = Math.sqrt(1 - y * y) * 800; return [Math.cos(a) * k, y * 800, Math.sin(a) * k] }))
    this.effects()
  }

  random() { this.seed = this.seed + 0x6d2b79f5 | 0; let t = Math.imul(this.seed ^ this.seed >>> 15, 1 | this.seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
  spread(k) { return V((this.random() - 0.5) * k, (this.random() - 0.5) * k, (this.random() - 0.5) * k) }

  effects() {
    const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }, clock = this.clock = { value: 0 }
    const quad = new THREE.PlaneGeometry(2, 2)
    // Shells: glowing streaks that fly from gun to target.
    const streak = new THREE.PlaneGeometry(1, 2, 1, 1)
    this.shells = new Swarm(this.scene, 700, streak, new THREE.ShaderMaterial({ ...add, side: THREE.DoubleSide, uniforms: { uTime: clock },
      vertexShader: `attribute vec3 from,to,tint;attribute float born,life,fat,long_;uniform float uTime;varying vec2 vP;varying vec3 vC;varying float vA;
        void main(){float t=(uTime-born)/life;vP=vec2(position.x*2.,position.y);vC=tint;vA=step(0.,t)*step(t,1.);vec3 d=normalize(to-from),at=mix(from,to,t)+d*position.y*long_*.5;vec3 eye=normalize(cameraPosition-at);at+=normalize(cross(d,eye))*position.x*fat;gl_Position=vA>.5?projectionMatrix*viewMatrix*vec4(at,1.):vec4(2.,2.,2.,1.);}`,
      fragmentShader: 'varying vec2 vP;varying vec3 vC;varying float vA;void main(){float x=1.-abs(vP.x),tail=smoothstep(-1.,.9,vP.y)*smoothstep(1.,.85,vP.y);float a=pow(x,2.)*tail;gl_FragColor=vec4(mix(vC,vec3(1.),pow(x,6.)*.8)*4.,a);}' }),
    { from: 3, to: 3, tint: 3, born: 1, life: 1, fat: 1, long_: 1 })
    // Beams: a lance that burns for a moment and fades.
    this.beams = new Swarm(this.scene, 48, streak, new THREE.ShaderMaterial({ ...add, side: THREE.DoubleSide, uniforms: { uTime: clock },
      vertexShader: `attribute vec3 from,to,tint;attribute float born,life,fat;uniform float uTime;varying vec2 vP;varying vec3 vC;varying float vT;
        void main(){vT=(uTime-born)/life;vP=vec2(position.x*2.,position.y*.5+.5);vC=tint;vec3 d=normalize(to-from);float reach=min(1.,vT*7.);vec3 at=mix(from,to,vP.y*reach);vec3 eye=normalize(cameraPosition-at);at+=normalize(cross(d,eye))*position.x*fat*2.;gl_Position=vT>=0.&&vT<=1.?projectionMatrix*viewMatrix*vec4(at,1.):vec4(2.,2.,2.,1.);}`,
      fragmentShader: 'varying vec2 vP;varying vec3 vC;varying float vT;uniform float uTime;void main(){float x=1.-abs(vP.x),f=smoothstep(1.,.5,vT);float core=smoothstep(.72,.95,x),halo=pow(x,3.)*.4;float w=.8+.2*sin(vP.y*60.-uTime*60.);gl_FragColor=vec4(mix(vC,vec3(1.),core*.7)*(core*5.+halo*2.)*w,f*(core+halo));}' }),
    { from: 3, to: 3, tint: 3, born: 1, life: 1, fat: 1 })
    // Fire: rolling puffs that cool from white to soot.
    this.fire = new Swarm(this.scene, 420, quad, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...noiseUniforms(), uTime: clock },
      vertexShader: `attribute vec3 at,drift;attribute float born,life,wide,seed;uniform float uTime;varying vec2 vP;varying float vT,vS;${BOARD}
        void main(){vT=(uTime-born)/life;vS=seed;float a=seed*6.28+vT*(seed-.5)*1.5;vec2 p=mat2(cos(a),-sin(a),sin(a),cos(a))*position.xy;vP=position.xy;gl_Position=vT>=0.&&vT<=1.?board(at+drift*(1.-exp(-vT*2.2)),p,wide*(.28+.85*(1.-exp(-vT*4.5)))):vec4(2.,2.,2.,1.);}`,
      fragmentShader: `precision highp float;precision highp int;varying vec2 vP;varying float vT,vS;${NOISE}
        void main(){float r=length(vP);vec3 q=vec3(vP*1.35,vS*31.+vT*.7);float n=fbm(q+fbm(q*1.9,3)*1.2,5)+.5;float d=smoothstep(1.,.1,r+(.55-n)*1.15);d*=smoothstep(1.,.45,vT);
        float heat=clamp((1.35-r*.9)*pow(1.-vT,1.7)*(n+.35),0.,1.4);vec3 hot=mix(vec3(.9,.12,.02),vec3(1.,.5,.12),smoothstep(.12,.5,heat));hot=mix(hot,vec3(1.,.93,.75),smoothstep(.55,1.05,heat));
        vec3 c=hot*heat*heat*3.4+vec3(.035,.03,.035)*n;gl_FragColor=vec4(c*d,d*mix(.85,.25,smoothstep(.2,.9,heat)));}` }),
    { at: 3, drift: 3, born: 1, life: 1, wide: 1, seed: 1 })
    // Sparks, flashes and shield hits.
    this.sparks = new Swarm(this.scene, 900, streak, new THREE.ShaderMaterial({ ...add, side: THREE.DoubleSide, uniforms: { uTime: clock },
      vertexShader: `attribute vec3 at,drift,tint;attribute float born,life;uniform float uTime;varying vec2 vP;varying vec3 vC;varying float vT;
        void main(){vT=(uTime-born)/life;vP=vec2(position.x*2.,position.y);vC=tint;float k=1.-exp(-vT*2.6);vec3 d=normalize(drift);vec3 p=at+drift*k+d*position.y*.55*(1.-vT)*min(1.,length(drift)*.12);vec3 eye=normalize(cameraPosition-p);p+=normalize(cross(d,eye))*position.x*.09;gl_Position=vT>=0.&&vT<=1.?projectionMatrix*viewMatrix*vec4(p,1.):vec4(2.,2.,2.,1.);}`,
      fragmentShader: 'varying vec2 vP;varying vec3 vC;varying float vT;void main(){float a=(1.-abs(vP.x))*(1.-abs(vP.y))*(1.-vT);gl_FragColor=vec4(mix(vC,vec3(1.,.95,.8),1.-vT)*5.,a);}' }),
    { at: 3, drift: 3, tint: 3, born: 1, life: 1 })
    this.flares = new Swarm(this.scene, 160, quad, new THREE.ShaderMaterial({ ...add, uniforms: { uTime: clock },
      vertexShader: `attribute vec3 at,tint;attribute float born,life,wide,kind;uniform float uTime;varying vec2 vP;varying vec3 vC;varying float vT,vK;${BOARD}void main(){vT=(uTime-born)/life;vP=position.xy;vC=tint;vK=kind;float w=fract(born*7.3)*1.2-.6;vec2 p=kind>.5?mat2(cos(w),sin(w),-sin(w),cos(w))*(position.xy*vec2(1.,.3)):position.xy;gl_Position=vT>=0.&&vT<=1.?board(at,p,wide*(kind>.5?.15+1.5*(1.-exp(-vT*3.)):1.)):vec4(2.,2.,2.,1.);}`,
      fragmentShader: 'varying vec2 vP;varying vec3 vC;varying float vT,vK;void main(){float r=length(vP),f=1.-vT;float a=vK>.5?(smoothstep(.8,.93,r)*smoothstep(.97,.93,r))*f*f*f*(.16+.14*sin(atan(vP.y,vP.x)*5.+r*9.)*sin(atan(vP.y,vP.x)*13.)):(pow(max(0.,1.-r),3.)+.5*pow(max(0.,1.-abs(vP.y)*14.),2.)*pow(max(0.,1.-abs(vP.x)),2.))*f;gl_FragColor=vec4(mix(vC,vec3(1.),.4*f)*3.2,a);}' }),
    { at: 3, tint: 3, born: 1, life: 1, wide: 1, kind: 1 })
    const chunk = new THREE.TetrahedronGeometry(0.22, 1)
    this.debris = new THREE.InstancedMesh(chunk, new THREE.MeshStandardMaterial({ color: '#4c4a50', metalness: 0.7, roughness: 0.55 }), 260)
    this.debris.frustumCulled = false; this.debris.count = 0
    this.pieces = []
    this.scene.add(this.debris)
    this.flame = new THREE.ConeGeometry(1, 1, 14, 1, true).translate(0, 0.5, 0).rotateX(-Math.PI / 2)
  }

  makeShip(look, model, scale, side, at, heading) {
    const group = new THREE.Group(), material = shipMaterial(look), hull = new THREE.Mesh(model.geometry, material)
    hull.scale.setScalar(scale)
    group.add(hull)
    const flames = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uColor: { value: new THREE.Color(look.drive) }, uPower: { value: 0.8 }, uTime: this.clock },
      vertexShader: 'varying float vZ;void main(){vZ=-position.z;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float vZ;uniform vec3 uColor;uniform float uPower,uTime;void main(){float a=pow(1.-vZ,2.2)*uPower*(.85+.15*sin(uTime*45.+vZ*26.));gl_FragColor=vec4(mix(uColor,vec3(1.),pow(1.-vZ,6.))*2.6,a);}' })
    for (const e of model.engines) { const f = new THREE.Mesh(this.flame, flames); f.position.copy(e.at); f.scale.set(e.r * 0.86, e.r * 0.86, e.r * 7); hull.add(f) }
    // The shield follows the hull's proportions and only shows where it is struck.
    const box = new THREE.Box3().setFromBufferAttribute(model.geometry.attributes.position), size = box.getSize(V(0, 0, 0)), middle = box.getCenter(V(0, 0, 0))
    const shield = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...noiseUniforms(), uTime: this.clock, uHit: { value: V(0, 0, 1) }, uWhen: { value: -9 }, uColor: { value: new THREE.Color(look.glow) } },
      vertexShader: 'varying vec3 vP,vN,vE;void main(){vP=position;vec4 m=modelViewMatrix*vec4(position,1.);vE=normalize(-m.xyz);vN=normalize(normalMatrix*normal);gl_Position=projectionMatrix*m;}',
      fragmentShader: `precision highp float;precision highp int;varying vec3 vP,vN,vE;uniform vec3 uHit,uColor;uniform float uTime,uWhen;${NOISE}
        void main(){float age=uTime-uWhen;if(age<0.||age>1.1)discard;float d=distance(normalize(vP),normalize(uHit));float wave=exp(-pow((d-age*1.9)*5.,2.)),spot=exp(-d*d*7.)*exp(-age*5.);float rim=pow(1.-abs(dot(vN,vE)),2.);float n=ridged(vP*3.4+uTime*.6,3);float close=exp(-d*1.7);float a=(wave*(.06+n*1.25)*close+spot*1.3+rim*.05*close)*pow(1.-age/1.1,1.5);gl_FragColor=vec4(mix(uColor,vec3(.55,.75,1.),.35)*1.8,a);}` }))
    shield.scale.set(size.x * 0.64, size.y * 0.72, size.z * 0.62).multiplyScalar(scale)
    shield.position.copy(middle).multiplyScalar(scale)
    group.add(shield)
    group.position.copy(at); group.rotation.y = heading
    this.scene.add(group)
    const ship = { look, model, scale, side, group, hull, shield, flames, home: at.clone(), heading, alive: true, burn: 0, push: V(0, 0, 0), spin: V(0, 0, 0), phase: this.random() * 6, radius: model.geometry.boundingSphere.radius * scale }
    this.ships[side].push(ship)
    return ship
  }

  /** attack and defend: { fleet, units }. A defender with no fleet is a garrison of orbital forts. */
  /** Starts painting a world's close-up surface, a strip at a time, and resolves when it is ready. */
  prepare(world) {
    this.surfaces ||= new Map()
    const known = this.surfaces.get(world)
    if (known) { this.surfaces.delete(world); this.surfaces.set(world, known); return known.ready }
    const sharp = this.quality > 0.7, width = world === VESPER ? (sharp ? 4096 : 2048) : sharp ? 3072 : 1536
    const entry = { job: paintWorld(this.renderer, WORLDS[world], width, sharp ? 12 : 8), maps: null }
    entry.ready = new Promise(done => { entry.done = done })
    this.surfaces.set(world, entry)
    return entry.ready
  }
  /** Paints for about one frame's worth of time. Called every frame, whichever view is showing. */
  paint(ms) {
    if (!this.surfaces) return
    // The newest request is the one the player is about to see.
    const entry = [...this.surfaces.values()].reverse().find(e => !e.maps)
    if (!entry) return
    for (let i = ms < 24 ? 2 : 1; i > 0; i--) {
      const step = entry.job.next()
      if (step.done) { entry.maps = step.value; entry.done(entry.maps); this.trim(); return }
    }
  }
  /** Keeps Vesper, the world on show and the latest other one. */
  trim() {
    const spare = [...this.surfaces].filter(([w, e]) => e.maps && w !== VESPER && w !== this.info?.world)
    for (const [w, e] of spare.slice(0, Math.max(0, spare.length - 1))) { e.maps.dispose(); this.surfaces.delete(w) }
  }
  /** Compiles everything in the scene without freezing the page, where the browser can. */
  async warm(target) {
    const before = this.renderer.getRenderTarget()
    this.renderer.setRenderTarget(target)
    const ready = this.renderer.compileAsync(this.scene, this.camera)
    this.renderer.setRenderTarget(before)
    await ready
  }
  open({ world, attack, defend, siege = world === VESPER, lamps = LAMPS, veil = false }) {
    this.close()
    this.info = { world, attack, defend, siege, lamps }
    this.seed = world * 97 + attack.fleet * 13 + attack.units
    this.garbage = []
    const row = (side, look, model, units, facing, depth) => {
      const lead = this.makeShip(look, model, 1, side, V(-facing * depth, 0, 0), facing * Math.PI / 2)
      lead.lead = true
      for (let i = 0; i < Math.min(9, units - 1); i++) {
        const s = i % 2 ? 1 : -1, rank = Math.floor(i / 2) + 1
        this.makeShip(look, model, 0.4 + this.random() * 0.07, side, V(-facing * (depth + 1.5 + rank * 1.7 + this.random()), Math.sin(i * 2.4) * 2.1 + 0.6, s * (3.1 + rank * 2.1)), facing * Math.PI / 2)
      }
    }
    row('attack', FLEETS[attack.fleet], shipModel(FLEETS[attack.fleet]), attack.units, 1, 13)
    if (defend.fleet >= 0) row('defend', FLEETS[defend.fleet], shipModel(FLEETS[defend.fleet]), defend.units, -1, 13)
    else {
      const look = { ...NEUTRAL_LOOK, trim: defend.side >= 0 ? SIDE_COLOR[defend.side] : NEUTRAL_LOOK.trim }, model = stationModel(look)
      this.makeShip(look, model, 1.15, 'defend', V(14, 0, 0), -Math.PI / 2).lead = true
      for (let i = 0; i < Math.min(5, Math.max(2, defend.units - 1)); i++) this.makeShip(look, model, 0.5, 'defend', V(15.5 + (i % 3) * 2.4, (i % 2 ? 2.6 : -1.8), (i - 2) * 4.6), -Math.PI / 2)
      this.ships.defend.forEach(s => { s.fixed = true })
    }
    const recipe = WORLDS[world], radius = siege ? 62 : 30
    this.planet = makePlanet(recipe, radius, { sun: this.sun, detail: 96, near: 0.8, ambient: 0.012 })
    this.planet.group.position.copy(siege ? V(34, -58, -58) : V(8 + (world % 5) * 5, -26, -74))
    this.planet.setMaps(this.surfaces.get(world).maps)
    this.garbage.push(this.planet)
    this.scene.add(this.planet.group)
    this.extras.push(this.planet.group)
    if (siege) this.buildKeep(lamps, veil)
    this.shot = null
    this.update(0)
  }

  /** One fleet under way past its home world, for the setup screen. */
  showcase(fleet, alone = false) {
    this.close()
    const look = FLEETS[fleet], model = shipModel(look), recipe = WORLDS[look.home]
    this.info = { attack: { fleet, units: 4 }, defend: { fleet: -1, units: 0 }, siege: false, show: true }
    this.seed = fleet * 131 + 5
    this.garbage = []
    this.makeShip(look, model, 1, 'attack', V(0, 0, 0), Math.PI / 2).lead = true
    for (let i = 0; i < (alone ? 0 : 4); i++) this.makeShip(look, model, 0.4, 'attack', V(-5 - (i >> 1) * 4.5, i % 2 ? 1.8 : -1.2, (i % 2 ? 1 : -1) * (5 + (i >> 1) * 3)), Math.PI / 2)
    this.planet = makePlanet(recipe, 26, { sun: this.sun, detail: 96, near: 0.4, ambient: 0.012, relief: 0.42 })
    this.planet.group.position.set(-24, -14, -62)
    const maps = bakeWorld(this.renderer, recipe, 2048)
    this.planet.setMaps(maps)
    this.garbage.push(maps, this.planet)
    this.scene.add(this.planet.group)
    this.extras.push(this.planet.group)
    const begin = this.time
    this.shot = { seconds: 1, start: 0, eye: () => { const t = (this.time - begin) * 0.09, a = 0.62 + Math.sin(t) * 0.5; return V(Math.sin(a) * 15.5, 2.6 + Math.sin(t * 1.3) * 1.1, Math.cos(a) * 15.5) }, at: () => V(0, 0.55, 0) }
    this.update(0)
  }

  /** The Lamp Keep: a wall of towers along the horizon, each with a lamp the size of a city. */
  buildKeep(lamps, veil) {
    const look = { key: 'keep', paint: '#8e8574', second: '#37332c', trim: '#c58f3a', glow: '#ffe2a0', drive: '#ffc86a' }
    const wall = stationModel(look), group = new THREE.Group(), material = shipMaterial(look)
    this.keep = []
    for (let i = 0; i < LAMPS; i++) {
      const tower = new THREE.Group(), a = (i - 2.5) * 0.3
      tower.position.set(30 + Math.cos(a) * 9, -4 + Math.cos(a) * 2, Math.sin(a) * 58)
      const body = new THREE.Mesh(wall.geometry, material)
      body.scale.set(1.7, 3.4, 1.7)
      const lit = i < lamps, light = new THREE.Mesh(new THREE.IcosahedronGeometry(1.7, 2), new THREE.MeshBasicMaterial({ color: lit ? new THREE.Color(2.2, 1.6, 0.8) : new THREE.Color(0.03, 0.03, 0.035) }))
      light.position.y = 17.5
      const cage = new THREE.Mesh(new THREE.TorusGeometry(2.5, 0.16, 6, 28), new THREE.MeshStandardMaterial({ color: '#c08a36', metalness: 0.85, roughness: 0.3 })), cage2 = cage.clone()
      cage.position.y = cage2.position.y = 17.5; cage2.rotation.y = Math.PI / 2
      tower.add(body, light, cage, cage2)
      const curtain = new THREE.Mesh(wall.geometry, material)
      curtain.scale.set(0.9, 0.8, 1.6); curtain.position.set(1, -2.5, 8.6)
      if (i < LAMPS - 1) tower.add(curtain)
      group.add(tower)
      this.keep.push({ tower, light, lit, at: tower.position.clone().setY(tower.position.y + 17.5) })
    }
    this.scene.add(group)
    this.extras.push(group)
    if (veil) {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(64, 64, 32, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: this.clock },
        vertexShader: 'varying vec3 vP,vN,vE;void main(){vP=normalize(position);vec4 m=modelViewMatrix*vec4(position,1.);vE=normalize(-m.xyz);vN=normalize(normalMatrix*normal);gl_Position=projectionMatrix*m;}',
        fragmentShader: 'varying vec3 vP,vN,vE;uniform float uTime;vec4 hex(vec2 p){vec2 s=vec2(1.,1.7320508);vec2 a=mod(p,s)-s*.5,b=mod(p-s*.5,s)-s*.5;vec2 g=dot(a,a)<dot(b,b)?a:b;vec2 q=abs(g);return vec4(g,.5-max(dot(q,s*.5),q.x),0.);}void main(){float rim=pow(1.-abs(dot(vN,vE)),3.);float cell=1.-smoothstep(.0,.045,hex(vP.zy*17./(1.+max(0.,-vP.x))).z);float w=pow(.5+.5*sin(vP.y*12.-uTime*1.5),5.);gl_FragColor=vec4(vec3(.4,.55,1.4),rim*.35+cell*(.03+.12*w));}' }))
      dome.position.set(66, -20, 0)
      this.scene.add(dome)
      this.extras.push(dome)
    }
  }

  close() {
    for (const s of [...this.ships.attack, ...this.ships.defend]) { this.scene.remove(s.group); s.hull.material.dispose(); s.flames.dispose(); s.shield.material.dispose(); s.shield.geometry.dispose() }
    for (const e of this.extras) this.scene.remove(e)
    for (const g of this.garbage || []) g.dispose()
    this.ships = { attack: [], defend: [] }; this.extras = []; this.garbage = []; this.queue = []; this.pieces = []; this.debris.count = 0; this.keep = null; this.shot = null
    for (const swarm of [this.shells, this.beams, this.fire, this.sparks, this.flares]) swarm.clear()
  }

  after(delay, run) { this.queue.push({ at: this.time + delay, run }) }
  alive(side) { return this.ships[side].filter(s => s.alive) }
  gun(ship) { const g = ship.model.guns; return g.length ? ship.hull.localToWorld(g[this.random() * g.length | 0].clone()) : ship.group.position.clone() }

  fire1(ship, target, { heavy = false, hit = true, delay = 0 } = {}) {
    this.after(delay, () => {
      if (!ship.alive) return
      const from = this.gun(ship), aim = target.group.position.clone().add(this.spread(target.radius * (hit ? 0.5 : 2.6))), tint = new THREE.Color(ship.look.drive), far = from.distanceTo(aim)
      if (heavy) {
        this.beams.add({ from, to: aim, tint, born: this.time, life: 0.62, fat: 0.42 })
        this.sound('lance')
        this.after(0.1, () => hit && this.strike(target, aim, tint, true))
      } else {
        const life = far / 46
        this.shells.add({ from, to: aim, tint, born: this.time, life, fat: 0.26 * (ship.lead ? 1.3 : 1), long_: 2.6 })
        this.flares.add({ at: from, tint, born: this.time, life: 0.16, wide: ship.lead ? 0.9 : 0.5, kind: 0 })
        this.sound('gun')
        if (hit) this.after(life, () => this.strike(target, aim, tint, false))
      }
    })
  }
  strike(target, at, tint, heavy) {
    if (!target.alive) return
    const local = target.shield.worldToLocal(at.clone())
    target.shield.material.uniforms.uHit.value.copy(local.normalize())
    target.shield.material.uniforms.uWhen.value = this.time
    this.flares.add({ at, tint, born: this.time, life: heavy ? 0.5 : 0.25, wide: heavy ? 3 : 1.4, kind: 0 })
    for (let i = 0; i < (heavy ? 14 : 4); i++) this.sparks.add({ at, drift: this.spread(heavy ? 9 : 5), tint, born: this.time, life: 0.4 + this.random() * 0.5 })
    if (heavy) { target.burn = Math.min(0.5, target.burn + 0.2); this.shake = Math.max(this.shake, 0.5); this.blast(at, 1.3, 5) }
    this.sound('hit')
  }
  blast(at, size, puffs = 14) {
    for (let i = 0; i < puffs; i++) this.fire.add({ at: at.clone().add(this.spread(size * 0.7)), drift: this.spread(size * 2.4), born: this.time + this.random() * 0.14, life: 0.9 + this.random() * 1.1, wide: size * (0.7 + this.random() * 0.8), seed: this.random() })
  }
  destroy(ship) {
    if (!ship.alive) return
    ship.alive = false
    ship.dying = this.time
    ship.spin = this.spread(1.1)
    ship.push = this.spread(1.6).add(V(ship.side === 'attack' ? -0.8 : 0.8, -0.5, 0))
    ship.flames.uniforms.uPower.value = 0
    ship.hull.material.userData.uniforms.uPower.value = 0.05
    const at = ship.group.position.clone(), big = ship.lead ? 2.1 : 1, r = ship.radius
    for (let i = 0; i < (ship.lead ? 6 : 2); i++) this.after(i * 0.17, () => { this.blast(at.clone().add(V((this.random() - 0.5) * r * 1.5, 0, (this.random() - 0.5) * r * 0.4)), big * 0.9, 6); this.shake = Math.max(this.shake, 0.35); this.sound('hit') })
    this.after(ship.lead ? 1.05 : 0.3, () => {
      this.blast(at, big * 2.2, ship.lead ? 30 : 13)
      this.flares.add({ at, tint: new THREE.Color('#ffb066'), born: this.time, life: 0.5, wide: big * 4.2, kind: 0 })
      this.flares.add({ at, tint: new THREE.Color('#ffd2a0'), born: this.time, life: 1.5, wide: big * 6.5, kind: 1 })
      for (let i = 0; i < (ship.lead ? 90 : 32); i++) this.sparks.add({ at, drift: this.spread(big * 17), tint: new THREE.Color('#ff8a3c'), born: this.time, life: 0.7 + this.random() * 1.2 })
      for (let i = 0; i < (ship.lead ? 44 : 14) && this.pieces.length < 260; i++) this.pieces.push({ at: at.clone().add(this.spread(r)), go: this.spread(big * 5), turn: this.spread(6), size: (0.4 + this.random() * 1.5) * (ship.lead ? 1.5 : 0.8), rot: new THREE.Euler(this.random() * 6, this.random() * 6, 0) })
      this.boom.position.copy(at); this.boom.intensity = 420 * big
      this.shake = Math.max(this.shake, ship.lead ? 1.6 : 0.8); this.flash = Math.max(this.flash, ship.lead ? 0.16 : 0.03)
      ship.hull.material.userData.uniforms.uBurn.value = 0.92
      this.sound(ship.lead ? 'bigboom' : 'boom')
    })
  }

  /** Cuts through a list of shots: { seconds, eye, at } where eye and at are functions of 0..1. Resolves at the end. */
  film(shots) {
    return new Promise(done => {
      const next = () => { const s = shots.shift(); if (!s) { this.filming = null; return done() } this.shot = { ...s, start: this.time }; this.filming = s; s.begin?.(); this.after(s.seconds, next) }
      next()
    })
  }
  drift(a, b) { return t => a.clone().lerp(b, smooth(t)) }

  opening(brief = false) {
    const { siege } = this.info, A = this.ships.attack, D = this.ships.defend, lead = A[0].group.position, foe = D[0].group.position, flat = siege ? 1.25 : 1
    const shots = [
      { seconds: siege ? 2.6 : 2.1, eye: this.drift(V(lead.x + 9, 1.4, 8.5), V(lead.x + 3.5, 2.3, 6.4)), at: this.drift(V(lead.x + 1, 0.4, 0), V(lead.x - 1.5, 0.5, 0)), begin: () => this.sound('engines') },
      { seconds: 1.8, eye: siege ? this.drift(V(-21, 9, 17), V(-16, 12, 13)) : this.drift(V(foe.x - 9.5, 2.8, -9), V(foe.x - 6, 3.6, -7.5)), at: siege ? this.drift(V(22, 5, -8), V(24, 5, 0)) : this.drift(V(foe.x, 0.5, 0), V(foe.x + 1, 0.8, 0)) },
      { seconds: 3.1, eye: this.drift(V(-17 * flat, 9, 31 * flat), V(-8, 7.5, 33 * flat)), at: this.drift(V(-2.5, 0, 0), V(-0.5, 0, 0)), begin: () => this.volley() },
    ]
    if (brief) shots.splice(0, 2)
    else {
      // Establish attacker and target together before cutting to the flagship.
      shots.splice(1, 1)
      shots.unshift({ seconds: 1.65, eye: this.drift(V(-4, 12, 44 * flat), V(-10, 9, 38 * flat)), at: () => V(0, 0, 0) })
    }
    return this.film(shots).then(() => { this.shot = { seconds: 26, start: this.time, eye: t => V(Math.sin(t * 3.6 - 0.3) * 38 * flat, 9 + Math.sin(t * 5) * 1.4, Math.cos(t * 3.6 - 0.3) * 38 * flat), at: () => V(-0.8, -1.2, 0) }; this.lull = true })
  }
  volley() {
    const each = (from, to) => this.alive(from).forEach(s => { const foes = this.alive(to); for (let i = 0; i < (s.lead ? 9 : 4); i++) this.fire1(s, foes[this.random() * foes.length | 0], { hit: this.random() > 0.28, delay: this.random() * 2.3 }) })
    each('attack', 'defend'); each('defend', 'attack')
    for (const side of ['attack', 'defend']) this.fire1(this.ships[side][0], this.ships[side === 'attack' ? 'defend' : 'attack'][0], { heavy: true, delay: side === 'attack' ? 1.05 : 1.75 })
    if (this.keep) this.keep.filter(k => k.lit).slice(0, 3).forEach((k, i) => this.after(0.5 + i * 0.7, () => this.lampBeam(k)))
  }
  lampBeam(k) {
    const foes = this.alive('attack'), foe = foes[this.random() * foes.length | 0]
    if (!foe) return
    const at = foe.group.position.clone().add(this.spread(1.5)), tint = new THREE.Color('#ffc766')
    this.beams.add({ from: k.at, to: at, tint, born: this.time, life: 0.95, fat: 1.1 })
    this.sound('lance')
    this.after(0.15, () => this.strike(foe, at, tint, true))
  }

  /** result: { won, withdrew, attackLoss, defenceLoss, attackBroke, defenceBroke, lampOut }. */
  finish(result) {
    this.lull = false
    const { siege } = this.info, flat = siege ? 1.2 : 1, winner = result.won ? 'attack' : 'defend', loser = result.won ? 'defend' : 'attack'
    if (result.withdrew && result.attackLoss) this.destroy(this.alive('attack').at(-1))
    if (result.withdrew) return this.film([{ seconds: 2.7, eye: this.drift(V(-28, 5, 13), V(-34, 6, 9)), at: this.drift(V(-13, 0, 0), V(-26, 1, 0)), begin: () => { this.retreat('attack'); this.ships.defend.forEach((s, i) => this.fire1(s, this.ships.attack[0], { hit: false, delay: i * 0.12 })) } }])
    const losses = (side, count, broke) => {
      const ships = this.alive(side), escorts = ships.filter(s => !s.lead), lead = ships.find(s => s.lead)
      const doomed = broke ? [...escorts, lead] : escorts.slice(0, count)
      if (side === 'defend' && this.info.defend.fleet < 0 && result.won && !siege) doomed.push(lead)
      doomed.filter(Boolean).forEach((s, i) => this.after(0.9 + i * 0.42 + (s.lead ? 0.5 : 0), () => this.destroy(s)))
    }
    const push = result.won ? 1 : -1
    return this.film([
      { seconds: 3.1, eye: this.drift(V(-push * 21, 5.5, 9), V(-push * 14, 4, 12)), at: this.drift(V(push * 9, 0, 0), V(push * 13, 0.5, 0)), begin: () => {
        for (const s of this.alive(winner)) for (let i = 0; i < (s.lead ? 11 : 4); i++) { const foes = this.ships[loser]; this.fire1(s, foes[this.random() * foes.length | 0], { delay: this.random() * 1.9 }) }
        this.fire1(this.ships[winner][0], this.ships[loser][0], { heavy: true, delay: 0.35 }); this.fire1(this.ships[winner][0], this.ships[loser][0], { heavy: true, delay: 1.4 })
        for (const s of this.alive(loser)) this.fire1(s, this.ships[winner][0], { delay: this.random() * 1.4, hit: this.random() > 0.5 })
        losses('defend', result.defenceLoss, result.defenceBroke); losses('attack', result.attackLoss, result.attackBroke)
        if (result.lampOut && this.keep) this.after(2.2, () => this.quench())
      } },
      ...(result.lampOut && this.keep ? [{ seconds: 2.6, eye: this.drift(V(0, 9, 12), V(6, 12, 8)), at: () => this.dead?.at || V(30, 12, 0) }] : []),
      { seconds: 2.4, eye: this.drift(V(-push * 8, 9, 31 * flat), V(-push * 12, 12, 38 * flat)), at: this.drift(V(push * 3, 0, 0), V(0, 0, -2)), begin: () => { if (!(result.won ? result.defenceBroke : result.attackBroke) && !(result.won && this.info.defend.fleet < 0)) this.retreat(loser) } },
    ])
  }
  quench() {
    const k = this.keep.filter(l => l.lit).at(-1)
    if (!k) return
    k.lit = false; this.dead = k
    this.blast(k.at, 4.5, 34); this.flash = 0.2; this.shake = 1.8; this.boom.position.copy(k.at); this.boom.intensity = 2400
    this.flares.add({ at: k.at, tint: new THREE.Color('#ffd9a0'), born: this.time, life: 1.8, wide: 15, kind: 1 })
    for (let i = 0; i < 120; i++) this.sparks.add({ at: k.at, drift: this.spread(30), tint: new THREE.Color('#ffb25a'), born: this.time, life: 1 + this.random() * 1.6 })
    this.sound('bigboom')
  }
  retreat(side) { for (const s of this.alive(side)) if (!s.fixed) s.leaving = this.time + this.random() * 0.4; this.sound('jump') }
  /** Jump to the end of whatever is playing. */
  skip() { this.rate = 14 }

  /** shift moves the picture sideways and down, in pixels, to stay clear of panels. */
  resize(width, height, shift = [0, 0]) {
    this.camera.aspect = width / height
    this.camera.fov = width < height ? 60 : 38
    if (shift[0] || shift[1]) this.camera.setViewOffset(width, height, -shift[0], -shift[1], width, height)
    else this.camera.clearViewOffset()
    this.camera.updateProjectionMatrix()
  }

  update(real) {
    let left = Math.min(real, 0.1) * this.rate
    if (this.rate > 1 && !this.filming) this.rate = 1
    // Fast-forward in small steps, so nothing is missed on the way.
    do { const dt = Math.min(left, 0.05); left -= dt; this.step(dt) } while (left > 1e-6)
    if (!this.filming) this.rate = 1
  }
  step(dt) {
    this.time += dt
    const t = this.clock.value = this.time
    if (this.queue.length) { const due = this.queue.filter(q => q.at <= t); if (due.length) { this.queue = this.queue.filter(q => q.at > t); due.sort((a, b) => a.at - b.at).forEach(q => q.run()) } }
    this.stars.material.uniforms.uTime.value = t
    this.planet?.update(t, dt)
    this.boom.intensity *= Math.exp(-dt * 4.5)
    this.flash *= Math.exp(-dt * 5)
    this.shake *= Math.exp(-dt * 2.6)
    if (this.lull && this.random() < dt * 2.2) { const [a, b] = this.random() > 0.5 ? ['attack', 'defend'] : ['defend', 'attack'], from = this.alive(a), to = this.alive(b); if (from.length && to.length) this.fire1(from[this.random() * from.length | 0], to[this.random() * to.length | 0], { hit: this.random() > 0.6 }) }
    for (const ship of [...this.ships.attack, ...this.ships.defend]) {
      const g = ship.group, facing = ship.side === 'attack' ? 1 : -1, u = ship.hull.material.userData.uniforms
      u.uTime.value = t
      u.uBurn.value += (Math.max(ship.burn, ship.alive ? 0 : 0.8) - u.uBurn.value) * Math.min(1, dt * 2)
      u.uHeat.value = ship.alive ? 1 : Math.max(0.22, u.uHeat.value - dt * 0.34)
      if (!ship.alive) { g.position.addScaledVector(ship.push, dt); g.rotation.x += ship.spin.x * dt * 0.5; g.rotation.z += ship.spin.z * dt * 0.5; g.rotation.y += ship.spin.y * dt * 0.3; continue }
      if (ship.leaving && t > ship.leaving) {
        const k = t - ship.leaving, turn = clamp(k / 0.8, 0, 1)
        g.rotation.y = ship.heading + Math.PI * smooth(turn) * facing
        const run = Math.max(0, k - 0.75)
        g.position.x -= facing * dt * (2 + run * run * 170)
        ship.hull.scale.z = ship.scale * (1 + run * 7)
        ship.flames.uniforms.uPower.value = 1 + run * 2
        if (run > 0.85) { if (g.visible) this.flares.add({ at: g.position.clone(), tint: new THREE.Color(ship.look.drive), born: t, life: 0.4, wide: 3.5, kind: 0 }); g.visible = false; ship.alive = false }
        continue
      }
      if (ship.fixed) { g.position.y = ship.home.y + Math.sin(t * 0.3 + ship.phase) * 0.12; continue }
      g.position.set(ship.home.x + facing * Math.min(3.2, t % 1000 * 0) + Math.sin(t * 0.31 + ship.phase) * 0.5, ship.home.y + Math.sin(t * 0.52 + ship.phase) * 0.28, ship.home.z + Math.sin(t * 0.27 + ship.phase * 2) * 0.35)
      g.rotation.z = Math.sin(t * 0.44 + ship.phase) * 0.06
      g.rotation.y = ship.heading + Math.sin(t * 0.22 + ship.phase) * 0.07
    }
    if (this.keep) for (const k of this.keep) { const c = k.light.material.color, want = k.lit ? 1 + 0.06 * Math.sin(t * 5 + k.at.z) : 0.012; c.setRGB(lerp(c.r, 2.2 * want, 0.08), lerp(c.g, 1.6 * want, 0.08), lerp(c.b, 0.8 * want, 0.08)) }
    if (this.pieces.length) {
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = V(1, 1, 1)
      this.pieces.forEach((p, i) => { p.at.addScaledVector(p.go, dt); p.go.multiplyScalar(Math.exp(-dt * 0.35)); p.rot.x += p.turn.x * dt; p.rot.y += p.turn.y * dt; this.debris.setMatrixAt(i, m.compose(p.at, q.setFromEuler(p.rot), s.setScalar(p.size))) })
      this.debris.count = this.pieces.length
      this.debris.instanceMatrix.needsUpdate = true
    }
    if (this.shot) {
      const k = clamp((t - this.shot.start) / this.shot.seconds, 0, 1), eye = this.shot.eye(k), at = this.shot.at(k)
      // Upright phones cannot fit both lines side by side, so wide shots look along the battle instead.
      if (this.camera.aspect < 0.9 && !this.info.show && Math.hypot(eye.x - at.x, eye.z - at.z) > 19) eye.sub(at).applyAxisAngle(V(0, 1, 0), -1.02).add(at)
      this.camera.position.copy(eye)
      if (this.shake > 0.01 && !this.calm) this.camera.position.add(V(Math.sin(t * 61), Math.sin(t * 73), Math.sin(t * 67)).multiplyScalar(this.shake * 0.16))
      this.camera.lookAt(at)
      this.camera.rotateZ(Math.sin(t * 0.4) * 0.012)
    }
  }
  dispose() {
    this.close(); for (const e of this.surfaces?.values() || []) e.maps?.dispose(); this.skyMap.dispose(); this.scene.environment?.dispose()
    this.scene.traverse(o => { o.geometry?.dispose(); for (const m of [].concat(o.material || [])) m.dispose() })
  }
}
