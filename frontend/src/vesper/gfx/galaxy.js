import * as THREE from 'three'
import { DEPOTS, FLEETS, GATES, LANES, LAMPS, NEUTRAL, SIDE_COLOR, VESPER, WORLDS } from '../data.js'
import { bakeWorld, makePlanet, prepareBench } from './planets.js'
import { shipMaterial, shipModel, spaceLight } from './ships.js'
import { paintGalaxy, paintSky, skyDome, starField } from './sky.js'

export const MAP = { width: 112, height: 88 }
export const place = w => new THREE.Vector3((WORLDS[w].x / 100 - 0.5) * MAP.width, 0, (WORLDS[w].y / 100 - 0.5) * MAP.height)
const PLANET = 1.22, SHIP = 0.42
const sides = SIDE_COLOR.map(c => new THREE.Color(c)), grey = new THREE.Color('#7f8ba6')
const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2

const LANE_V = 'attribute float along,across;varying float vA,vX;void main(){vA=along;vX=across;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}'
const LANE_F = `varying float vA,vX;uniform vec3 uFrom,uTo;uniform float uTime,uLit,uLength,uRoute,uDirection,uDim;
void main(){float x=abs(vX);float line=smoothstep(.2,.05,x),halo=pow(1.-x,3.);float ends=smoothstep(0.,.07,vA)*smoothstep(1.,.93,vA);
  float alongPath=mix(vA,1.-vA,uDirection);float flow=pow(.5+.5*sin(vA*uLength*1.3-uTime*1.6),8.),dash=smoothstep(.42,.5,abs(fract(alongPath*uLength*.55-uTime*(.12+uRoute*.6))-.5)*2.-.1);
  vec3 c=mix(uFrom,uTo,smoothstep(.3,.7,vA));float a=(line*(.24+.3*dash+uLit*.5)+halo*(.06+.12*uLit)+line*flow*.22)*ends;
  float pulse=pow(max(0.,1.-abs(fract(alongPath*3.-uTime*1.35)-.5)*3.),2.);
  c=mix(c,vec3(1.,.68,.23),uRoute);
  gl_FragColor=vec4(c*(.9+uLit*.6+uRoute*1.4),(a*(.7+uRoute*.6)+uRoute*ends*pulse*halo)*uDim);}`

const RING_F = `varying vec2 vP;uniform vec3 uColor;uniform float uTime,uGate,uPick,uTarget,uHover,uDepot;
void main(){float r=length(vP),a=atan(vP.y,vP.x)/6.2831853+.5;float px=fwidth(r);
  float ring=1.-smoothstep(.012,.012+px*1.5,abs(r-.72));float soft=exp(-pow((r-.72)*9.,2.))*.28;
  float ticks=(1.-smoothstep(.035,.035+px,abs(r-.8)))*step(.72,fract(a*48.))*.5;
  float gate=uGate*(1.-smoothstep(.02,.02+px,abs(r-.9)))*step(.16,abs(fract(a*4.+.5)-.5)*2.);
  float depot=uDepot*(1.-smoothstep(.018,.018+px,abs(r-.64)))*step(.5,fract(a*12.));
  float spin=uPick*(1.-smoothstep(.03,.03+px,abs(r-.86)))*step(.35,fract(a*3.-uTime*.16));
  float pulse=fract(uTime*.55);float hit=uTarget*((1.-smoothstep(.02,.03+px,abs(r-mix(.72,1.,pulse))))*(1.-pulse)*1.4+exp(-pow((r-.72)*6.,2.))*.6);
  float arrows=uTarget*step(.8,r)*step(r,.97)*(1.-smoothstep(.0,.012,abs(fract(a*4.)-.5)-(.97-r)*.12));
  float v=ring*(.75+uHover*.8)+soft*(1.+uHover)+ticks+gate+depot*.7+spin*1.4+hit+arrows*.9;
  gl_FragColor=vec4(uColor*(.8+uTarget*.7+uPick*.6),clamp(v,0.,1.));}`

/** The strategic map. It owns the 3D scene and camera; the page tells it what to show and hears what was touched. */
export class Galaxy {
  constructor(renderer, { quality = 1 } = {}) {
    this.renderer = renderer
    this.quality = quality
    this.scene = new THREE.Scene()
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.5, 2200)
    this.sun = new THREE.Vector3(-0.55, 0.62, 0.56).normalize()
    this.look = new THREE.Vector3(0, 0, 0)
    this.want = { x: 0, z: 0, zoom: 1 }
    this.zoom = 1
    this.tilt = 0.86
    this.shake = 0
    this.pad = { left: 0, right: 0, top: 0, bottom: 0 }
    this.tweens = []
    this.garbage = []
    this.fleets = new Map()
    this.time = 0
    this.ready = this.build()
  }

  async build() {
    const { renderer, scene, quality } = this
    scene.environment = spaceLight(renderer)
    scene.environmentIntensity = 0.8
    const key = new THREE.DirectionalLight('#fff0da', 2.6)
    key.position.copy(this.sun)
    const rim = new THREE.DirectionalLight('#6f8dff', 1.1)
    rim.position.set(0.7, 0.3, -0.8)
    scene.add(key, rim)
    const disc = paintGalaxy(renderer, quality > 0.7 ? 4096 : 2048), sky = paintSky(renderer, 2048)
    this.garbage.push(disc, sky)
    scene.add(skyDome(sky.texture))
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(MAP.width * 1.42, MAP.height * 1.42 * 1.36), new THREE.MeshBasicMaterial({ map: disc.texture, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
    floor.rotation.x = -Math.PI / 2
    floor.position.y = -9
    floor.renderOrder = -5
    this.floor = floor
    this.stars = starField(2600, r => { const a = r() * Math.PI * 2, y = r() * 2 - 1, k = Math.sqrt(1 - y * y) * 700; return [Math.cos(a) * k, y * 700, Math.sin(a) * k] })
    this.dust = starField(900, r => [(r() - 0.5) * MAP.width * 1.5, -8 + r() * 13, (r() - 0.5) * MAP.height * 1.7], { size: 0.8, twinkle: 0.6 })
    scene.add(floor, this.stars, this.dust)
    this.buildLanes()
    this.buildWorlds()
    this.buildVesper()
    this.buildFleets()
    await prepareBench(renderer)
    // Paint one world a frame, nearest the centre first, so the page never stalls.
    this.painting = WORLDS.map((_, w) => w).sort((a, b) => place(a).length() - place(b).length())
  }

  buildLanes() {
    this.lanes = LANES.map(([a, b]) => {
      const from = place(a), to = place(b), dir = to.clone().sub(from), length = dir.length(), side = new THREE.Vector3(-dir.z, 0, dir.x).normalize().multiplyScalar(0.62)
      dir.normalize()
      from.addScaledVector(dir, WORLDS[a].size * PLANET * 1.62)
      to.addScaledVector(dir, -WORLDS[b].size * PLANET * 1.62)
      const at = [], along = [], across = [], index = []
      for (let i = 0; i <= 12; i++) {
        const t = i / 12, p = from.clone().lerp(to, t).addScaledVector(side, 0)
        for (const s of [-1, 1]) { at.push(p.x + side.x * s, -0.35, p.z + side.z * s); along.push(t); across.push(s) }
        if (i < 12) { const k = i * 2; index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3) }
      }
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
      geometry.setAttribute('along', new THREE.Float32BufferAttribute(along, 1))
      geometry.setAttribute('across', new THREE.Float32BufferAttribute(across, 1))
      geometry.setIndex(index)
      const uniforms = { uFrom: { value: grey.clone() }, uTo: { value: grey.clone() }, uTime: { value: 0 }, uLit: { value: 0 }, uRoute: { value: 0 }, uDirection: { value: 0 }, uDim: { value: 1 }, uLength: { value: length } }
      const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ vertexShader: LANE_V, fragmentShader: LANE_F, uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }))
      this.scene.add(mesh)
      return { a, b, uniforms }
    })
  }

  buildWorlds() {
    const plane = new THREE.PlaneGeometry(2, 2)
    this.worlds = WORLDS.map((world, w) => {
      const radius = world.size * PLANET, planet = makePlanet(world, radius, { sun: this.sun, detail: this.quality > 0.7 ? 64 : 40, near: 0 })
      planet.group.position.copy(place(w))
      const uniforms = { uColor: { value: grey.clone() }, uTime: { value: 0 }, uGate: { value: GATES.includes(w) ? 1 : 0 }, uDepot: { value: DEPOTS.includes(w) ? 1 : 0 }, uPick: { value: 0 }, uTarget: { value: 0 }, uHover: { value: 0 } }
      const ring = new THREE.Mesh(plane, new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vP;void main(){vP=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: RING_F, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
      ring.rotation.x = -Math.PI / 2
      ring.position.copy(place(w)).setY(-0.3)
      ring.scale.setScalar(radius * 2.02)
      this.scene.add(planet.group, ring)
      return { planet, ring, uniforms, radius, at: place(w) }
    })
  }

  /** The beacon: six lamps standing in orbit, their beams meeting over the world, and the Veil around it all. */
  buildVesper() {
    const { at, radius } = this.worlds[VESPER], group = new THREE.Group()
    group.position.copy(at)
    const stone = new THREE.MeshStandardMaterial({ color: '#cfc4ae', metalness: 0.45, roughness: 0.42 }), brass = new THREE.MeshStandardMaterial({ color: '#c48a34', metalness: 0.85, roughness: 0.32 })
    const beam = new THREE.CylinderGeometry(0.03, 0.09, 1, 10, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2)
    this.lamps = Array.from({ length: LAMPS }, (_, i) => {
      const a = i / LAMPS * Math.PI * 2, lamp = new THREE.Group()
      lamp.position.set(Math.cos(a) * radius * 1.72, 0.1, Math.sin(a) * radius * 1.72)
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.34, 0.5, 8), stone), stem = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 0.9, 8), stone), cap = new THREE.Mesh(new THREE.ConeGeometry(0.27, 0.36, 8), brass)
      stem.position.y = 0.62; cap.position.y = 1.6
      const light = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.1, 1) }))
      light.position.y = 1.24
      const ray = new THREE.Mesh(beam, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uPower: { value: 1 }, uTime: { value: 0 } },
        vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 vUv;uniform float uPower,uTime;void main(){float s=.75+.25*sin(vUv.y*30.-uTime*5.);gl_FragColor=vec4(vec3(1.25,.82,.38)*s,(.16+.3*vUv.y)*uPower);}' }))
      ray.position.y = 1.24
      const tip = new THREE.Vector3(0, radius * 1.9, 0), start = lamp.position.clone().setY(1.34)
      ray.scale.z = start.distanceTo(tip)
      ray.lookAt(tip.sub(lamp.position))
      lamp.add(foot, stem, light, cap, ray)
      group.add(lamp)
      return { lamp, light, ray, lit: 1, want: 1 }
    })
    this.star = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 2.5, 1.3) }))
    this.star.position.y = radius * 1.9
    this.veil = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.42, 64, 32), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: { value: 0 }, uPower: { value: 1 } },
      vertexShader: 'varying vec3 vN,vP,vV;void main(){vP=position;vec4 m=modelViewMatrix*vec4(position,1.);vV=normalize(-m.xyz);vN=normalize(normalMatrix*normal);gl_Position=projectionMatrix*m;}',
      fragmentShader: 'varying vec3 vN,vP,vV;uniform float uTime,uPower;vec4 hex(vec2 p){vec2 s=vec2(1.,1.7320508);vec2 a=mod(p,s)-s*.5,b=mod(p-s*.5,s)-s*.5;vec2 g=dot(a,a)<dot(b,b)?a:b;vec2 q=abs(g);return vec4(g,.5-max(dot(q,s*.5),q.x),0.);}void main(){float f=pow(1.-abs(dot(vN,vV)),2.8);vec3 q=normalize(vP);float a=atan(q.z,q.x)*9.549;float cell=1.-smoothstep(0.,.06,hex(q.xz*8./(1.+abs(q.y))).z);float wave=pow(.5+.5*sin(q.y*7.-uTime*1.3+a*.3),6.);gl_FragColor=vec4(mix(vec3(.3,.42,1.1),vec3(.9,.75,.5),f*.6),(f*.5+cell*(.03+.13*wave))*uPower);}' }))
    group.add(this.star, this.veil)
    this.scene.add(group)
    this.vesper = group
  }

  buildFleets() {
    const flame = new THREE.ConeGeometry(1, 1, 12, 1, true).translate(0, 0.5, 0).rotateX(-Math.PI / 2)
    this.flameShader = look => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uColor: { value: new THREE.Color(look.drive) }, uPower: { value: 0.5 }, uTime: { value: 0 } },
      vertexShader: 'varying float vZ;void main(){vZ=-position.z;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float vZ;uniform vec3 uColor;uniform float uPower,uTime;void main(){float a=pow(1.-vZ,2.)*uPower*(.85+.15*sin(uTime*40.+vZ*20.));gl_FragColor=vec4(mix(uColor,vec3(1.),pow(1.-vZ,5.))*2.2,a);}' })
    FLEETS.forEach((look, id) => {
      const model = shipModel(look), material = shipMaterial(look), escortMaterial = shipMaterial(look, { instanced: true }), group = new THREE.Group()
      const lead = new THREE.Mesh(model.geometry, material), escorts = new THREE.InstancedMesh(model.geometry, escortMaterial, 10), flames = this.flameShader(look)
      lead.scale.setScalar(SHIP)
      escorts.frustumCulled = false
      group.add(lead, escorts)
      for (const e of model.engines) {
        const f = new THREE.Mesh(flame, flames)
        f.position.copy(e.at)
        f.scale.set(e.r * 0.85, e.r * 0.85, e.r * 5)
        lead.add(f)
      }
      group.visible = false
      this.scene.add(group)
      this.fleets.set(id, { id, look, group, lead, escorts, material, escortMaterial, flames, units: 0, world: -1, moving: null, spot: new THREE.Vector3(), heading: 0 })
    })
    this.escortSpots = Array.from({ length: 10 }, (_, i) => { const row = Math.floor(i / 2) + 1, s = i % 2 ? 1 : -1; return new THREE.Vector3(s * (0.95 + row * 0.5), Math.sin(i * 2.1) * 0.26, -0.4 - row * 0.95) })
  }

  /** Where a fleet waits beside a world: the Unlit to the left, the Vigil to the right, spread if several share it. */
  berth(world, side, slot, total) {
    const { at, radius } = this.worlds[world], base = side ? 0.35 : Math.PI - 0.35, a = base + (slot - (total - 1) / 2) * 0.72 * (side ? 1 : -1), far = radius * 1.3 + 2.1
    return new THREE.Vector3(at.x + Math.cos(a) * far, 0.7, at.z + Math.sin(a) * far * 0.92)
  }

  /** state: { owner[], lamps, veil, fleets: [{ id, side, world, units, done, shaken }] }. Fleets out of sight are left out. */
  setState(state) {
    this.state = state
    this.worlds.forEach((world, w) => world.uniforms.uColor.value.copy(state.owner[w] === NEUTRAL ? grey : sides[state.owner[w]]))
    for (const lane of this.lanes) {
      const [from, to] = [state.owner[lane.a], state.owner[lane.b]]
      lane.uniforms.uFrom.value.copy(from === NEUTRAL ? grey : sides[from])
      lane.uniforms.uTo.value.copy(to === NEUTRAL ? grey : sides[to])
      lane.held = from === to && from !== NEUTRAL ? 0.22 : 0
    }
    this.lamps.forEach((lamp, i) => { lamp.want = i < state.lamps ? 1 : 0 })
    this.veilWant = state.veil ? 1 : 0
    const seen = new Set(), here = {}
    for (const f of state.fleets) if (f.units > 0) (here[f.world + ':' + f.side] ||= []).push(f.id)
    for (const f of state.fleets) {
      if (f.units <= 0) continue
      seen.add(f.id)
      const fleet = this.fleets.get(f.id), mates = here[f.world + ':' + f.side]
      const spot = this.berth(f.world, f.side, mates.indexOf(f.id), mates.length)
      if (!fleet.group.visible || fleet.world < 0) { fleet.group.position.copy(spot); fleet.group.visible = true; fleet.heading = f.side ? -Math.PI * 0.42 : Math.PI * 0.42 }
      else if (fleet.world !== f.world && !fleet.moving) this.jump(f.id, f.world, spot)
      fleet.spot.copy(spot)
      Object.assign(fleet, { world: f.world, units: f.units, side: f.side, done: f.done, shaken: f.shaken })
      fleet.material.userData.uniforms.uPower.value = fleet.escortMaterial.userData.uniforms.uPower.value = f.done ? 0.42 : 1
      fleet.material.userData.uniforms.uBurn.value = f.shaken ? 0.45 : 0
    }
    for (const fleet of this.fleets.values()) if (!seen.has(fleet.id)) { fleet.group.visible = false; fleet.world = -1; fleet.moving = null }
  }

  /** Turn, stretch along the lane in a streak of light, and settle. Resolves on arrival. */
  jump(id, world, spot) {
    const fleet = this.fleets.get(id), from = fleet.group.position.clone(), to = spot || this.berth(world, FLEETS[id].side, 0, 1)
    const heading = Math.atan2(to.x - from.x, to.z - from.z), start = fleet.heading
    const turn = THREE.MathUtils.euclideanModulo(heading - start + Math.PI, Math.PI * 2) - Math.PI
    fleet.world = world
    fleet.moving = true
    return this.tween(1.7, t => {
      const go = THREE.MathUtils.clamp((t - 0.26) / 0.6, 0, 1), k = ease(go), speed = Math.sin(go * Math.PI)
      fleet.heading = start + turn * ease(Math.min(1, t / 0.26))
      fleet.group.position.lerpVectors(from, to, k).setY(0.7 + speed * 0.9)
      fleet.lead.scale.set(SHIP * (1 - speed * 0.35), SHIP * (1 - speed * 0.35), SHIP * (1 + speed * 3.4))
      fleet.flames.uniforms.uPower.value = 0.5 + speed * 2.2 + (t < 0.26 ? t * 2 : 0)
    }).then(() => { fleet.moving = null; fleet.lead.scale.setScalar(SHIP); fleet.flames.uniforms.uPower.value = 0.5 })
  }

  tween(seconds, step) { return new Promise(done => { this.tweens.push({ seconds, step, done, at: 0 }) }) }

  /** What the player is choosing: the picked fleet's world, reachable worlds, and the lane under the pointer. */
  highlight({ from = -1, targets = [], attacks = [], hover = -1, route = [] } = {}) {
    this.worlds.forEach((world, w) => {
      world.uniforms.uPick.value = w === from ? 1 : 0
      world.uniforms.uTarget.value = targets.includes(w) ? (attacks.includes(w) ? 1 : 0.55) : 0
      world.uniforms.uHover.value = w === hover ? 1 : 0
    })
    const steps = new Set(route.slice(1).map((w, i) => [route[i], w].sort((a, b) => a - b).join('-')))
    for (const lane of this.lanes) {
      const near = from >= 0 && (lane.a === from && targets.includes(lane.b) || lane.b === from && targets.includes(lane.a))
      lane.route = steps.has([lane.a, lane.b].sort((a, b) => a - b).join('-')) ? 1 : 0
      lane.uniforms.uDim.value = steps.size && !lane.route ? 0.26 : 1
      lane.uniforms.uDirection.value = lane.route && route.indexOf(lane.a) > route.indexOf(lane.b) ? 1 : 0
      lane.near = near ? 0.5 : 0
    }
  }

  /** Red arrows for the attacks the enemy is planning: [{ from, to }]. They arc over the lanes and flow towards the target. */
  threats(list) {
    const key = list.map(o => o.from + '>' + o.to).join()
    if (key === this.threatKey) return
    this.threatKey = key
    for (const arrow of this.arrows || []) { this.scene.remove(arrow); arrow.geometry.dispose() }
    this.threatLook ||= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, uniforms: { uTime: { value: 0 } },
      vertexShader: 'attribute vec2 along;varying vec2 vA;void main(){vA=along;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec2 vA;uniform float uTime;void main(){float edge=1.-smoothstep(.62,1.,abs(vA.y)),wave=fract(vA.x*3.2-abs(vA.y)*.16-uTime*.55),band=smoothstep(.0,.18,wave)*(1.-smoothstep(.5,.72,wave)),head=step(.84,vA.x);float a=edge*smoothstep(0.,.16,vA.x)*mix(.34+.6*band,1.,head);gl_FragColor=vec4(mix(vec3(1.,.09,.05),vec3(1.6,.26,.14),max(band*.7,head*.55)),a);}' })
    const share = {}
    this.arrows = list.map(({ from, to }) => {
      const a = this.worlds[from], b = this.worlds[to], dx = b.at.x - a.at.x, dz = b.at.z - a.at.z, long = Math.hypot(dx, dz) || 1, ux = dx / long, uz = dz / long
      // Attacks on the same world come in side by side.
      const lane = share[to] = (share[to] || 0) + 1, bow = Math.min(3.2, long * 0.16) + (lane - 1) * 0.5
      const start = a.radius * 1.35, end = long - b.radius * 1.5, spots = [], along = [], index = [], N = 36
      for (let i = 0; i <= N; i++) {
        const t = i / N, d = start + (end - start) * t, lift = Math.sin(t * Math.PI) * bow
        const x = a.at.x + ux * d - uz * lift, z = a.at.z + uz * d + ux * lift, half = t < 0.84 ? 0.28 + 0.14 * t : 1.3 * (1 - t) / 0.16
        for (const s of [-1, 1]) { spots.push(x - uz * half * s, 1.1, z + ux * half * s); along.push(t, s) }
        if (i) { const k = i * 2; index.push(k - 2, k - 1, k, k - 1, k + 1, k) }
      }
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3))
      geometry.setAttribute('along', new THREE.Float32BufferAttribute(along, 2))
      geometry.setIndex(index)
      const arrow = new THREE.Mesh(geometry, this.threatLook)
      arrow.renderOrder = 6
      arrow.frustumCulled = false
      this.scene.add(arrow)
      return arrow
    })
  }

  focus(world, zoom = 2.1) { const p = place(world); this.want = { x: p.x, z: p.z, zoom } }
  /** Brings a set of worlds into view together. */
  frame(worlds, closest = 1.7) {
    const at = worlds.map(place), xs = at.map(p => p.x), zs = at.map(p => p.z), low = Math.min, high = Math.max
    const wide = high(...xs) - low(...xs) + 22, deep = high(...zs) - low(...zs) + 20
    this.want = { x: (high(...xs) + low(...xs)) / 2, z: (high(...zs) + low(...zs)) / 2, zoom: 1 }
    const w = high(120, this.width - this.pad.left - this.pad.right), h = high(120, this.height - this.pad.top - this.pad.bottom), zoom = this.zoom
    this.zoom = 1
    const pixels = this.pixels()
    this.zoom = zoom
    this.want.zoom = THREE.MathUtils.clamp(low(w / (wide * pixels), h / (deep * pixels * Math.sin(this.tilt))), 0.85, closest)
  }
  overview() { this.want = { x: 0, z: 1.5, zoom: 1 } }
  pan(dx, dy) {
    const span = this.span() / this.height
    this.want.x = this.look.x = THREE.MathUtils.clamp(this.want.x - dx * span, -MAP.width / 2, MAP.width / 2)
    this.want.z = this.look.z = THREE.MathUtils.clamp(this.want.z - dy * span / Math.sin(this.tilt), -MAP.height / 2, MAP.height / 2)
  }
  zoomBy(factor, x, y) {
    const before = this.ground(x, y)
    this.want.zoom = THREE.MathUtils.clamp(this.want.zoom * factor, 0.85, 7)
    this.zoom = this.want.zoom
    this.aim()
    const after = this.ground(x, y)
    if (before && after) { this.want.x = this.look.x += before.x - after.x; this.want.z = this.look.z += before.z - after.z }
  }
  /** World units shown from top to bottom of the free part of the screen. */
  span() { return 2 * this.distance() * Math.tan(this.camera.fov * Math.PI / 360) }
  distance() {
    const w = Math.max(120, this.width - this.pad.left - this.pad.right), h = Math.max(120, this.height - this.pad.top - this.pad.bottom)
    const half = Math.tan(this.camera.fov * Math.PI / 360), tall = (MAP.height * 1.12) * Math.sin(this.tilt) / (2 * half) * (this.height / h), wide = MAP.width * 1.05 / (2 * half * (this.width / this.height)) * (this.width / w)
    // A phone held upright shows part of the map rather than a thin strip of it.
    return (w < h ? Math.min(Math.max(tall, wide), tall * 1.3) : Math.max(tall, wide)) / this.zoom
  }
  aim() {
    const d = this.distance(), tilt = this.tilt - Math.min(0.24, Math.max(0, this.zoom - 1.6) * 0.09)
    const cx = (this.pad.right - this.pad.left) / 2 / this.height * this.span(), cz = (this.pad.bottom - this.pad.top) / 2 / this.height * this.span()
    const target = new THREE.Vector3(this.look.x + cx, 0, this.look.z + cz)
    this.camera.position.set(target.x, Math.sin(tilt) * d, target.z + Math.cos(tilt) * d)
    if (this.shake > 0) this.camera.position.add(new THREE.Vector3(Math.sin(this.time * 71), Math.sin(this.time * 83), 0).multiplyScalar(this.shake * d * 0.006))
    this.camera.lookAt(target)
    this.camera.updateMatrixWorld()
  }
  resize(width, height, pad = this.pad) {
    this.width = width; this.height = height; this.pad = pad
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
  }
  ground(x, y) {
    const ray = new THREE.Raycaster()
    ray.setFromCamera(new THREE.Vector2(x / this.width * 2 - 1, 1 - y / this.height * 2), this.camera)
    return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3())
  }
  /** The fleet or world under a point, preferring fleets, with a finger-sized margin. */
  pick(x, y, reach = 26) {
    let best = null, near = Infinity
    const test = (at, size, hit) => { const p = this.screen(at), d = Math.hypot(p.x - x, p.y - y) - size; if (d < reach && d < near) { near = d; best = hit } }
    this.worlds.forEach((world, w) => test(world.at, world.radius * this.pixels() * 1.1, { world: w }))
    for (const f of this.fleets.values()) if (f.group.visible) test(f.group.position, 6, { world: f.world, fleet: f.id })
    return best
  }
  pixels() { return this.height / this.span() }
  screen(at) { const v = at.clone().project(this.camera); return { x: (v.x + 1) / 2 * this.width, y: (1 - v.y) / 2 * this.height, shown: v.z < 1 } }
  worldLabel(w) { const { at, radius } = this.worlds[w]; return this.screen(new THREE.Vector3(at.x, 0, at.z + radius * 1.75)) }
  fleetLabel(id) { const f = this.fleets.get(id); return f.group.visible ? this.screen(f.group.position.clone().setY(2.1)) : null }

  update(dt) {
    this.time += dt
    const t = this.time, glide = 1 - Math.exp(-dt * 5.5)
    if (this.painting?.length) {
      const w = this.painting.shift(), maps = bakeWorld(this.renderer, WORLDS[w], w === VESPER || this.quality > 0.7 ? 1024 : 512)
      this.garbage.push(maps)
      this.worlds[w].planet.setMaps(maps)
      if (!this.painting.length) this.painted = true
    }
    this.look.x += (this.want.x - this.look.x) * glide
    this.look.z += (this.want.z - this.look.z) * glide
    this.zoom += (this.want.zoom - this.zoom) * glide
    this.shake = Math.max(0, this.shake - dt * 1.6)
    this.aim()
    this.stars.material.uniforms.uTime.value = this.dust.material.uniforms.uTime.value = t
    for (const world of this.worlds) { world.planet.update(t, dt); world.uniforms.uTime.value = t }
    for (const lane of this.lanes) {
      const want = Math.max(lane.held || 0, lane.near || 0, lane.route || 0)
      lane.uniforms.uTime.value = t
      lane.uniforms.uLit.value += (want - lane.uniforms.uLit.value) * glide
      lane.uniforms.uRoute.value += ((lane.route || 0) - lane.uniforms.uRoute.value) * glide
    }
    this.vesper.rotation.y = t * 0.03
    if (this.threatLook) this.threatLook.uniforms.uTime.value = t
    let burning = 0
    for (const lamp of this.lamps) {
      lamp.lit += (lamp.want - lamp.lit) * (1 - Math.exp(-dt * 1.8))
      burning += lamp.lit
      const flicker = lamp.lit * (0.92 + 0.08 * Math.sin(t * 7 + lamp.lamp.position.x * 9))
      lamp.light.material.color.setRGB(0.05 + 3 * flicker, 0.05 + 2.1 * flicker, 0.06 + flicker)
      lamp.ray.material.uniforms.uPower.value = lamp.lit
      lamp.ray.material.uniforms.uTime.value = t
    }
    this.star.scale.setScalar(0.25 + burning / LAMPS * (0.95 + 0.06 * Math.sin(t * 3)))
    this.veil.material.uniforms.uTime.value = t
    this.veil.material.uniforms.uPower.value += ((this.veilWant ?? 1) - this.veil.material.uniforms.uPower.value) * (1 - Math.exp(-dt * 1.2))
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)
    for (const f of this.fleets.values()) {
      if (!f.group.visible) continue
      if (!f.moving) { f.group.position.lerp(f.spot, glide); f.group.position.y = 0.7 + Math.sin(t * 0.8 + f.id * 1.9) * 0.07 }
      f.group.rotation.y = f.heading
      f.lead.rotation.z = Math.sin(t * 0.55 + f.id) * 0.05
      const count = Math.min(10, Math.max(0, f.units - 1))
      f.escorts.count = count
      for (let i = 0; i < count; i++) {
        const k = SHIP * 0.36
        p.copy(this.escortSpots[i]).y += Math.sin(t * 0.9 + i * 1.7) * 0.05
        m.compose(p, q.setFromAxisAngle(up, 0), s.set(k * f.lead.scale.x / SHIP, k * f.lead.scale.y / SHIP, k * f.lead.scale.z / SHIP))
        f.escorts.setMatrixAt(i, m)
      }
      f.escorts.instanceMatrix.needsUpdate = true
      f.material.userData.uniforms.uTime.value = f.escortMaterial.userData.uniforms.uTime.value = f.flames.uniforms.uTime.value = t
    }
    this.tweens = this.tweens.filter(tween => {
      tween.at = Math.min(1, tween.at + dt / tween.seconds)
      tween.step(tween.at)
      if (tween.at >= 1) tween.done()
      return tween.at < 1
    })
  }

  dispose() {
    this.garbage.forEach(g => g.dispose())
    this.scene.environment?.dispose()
    this.scene.traverse(o => { o.geometry?.dispose(); for (const m of [].concat(o.material || [])) m.dispose() })
  }
}
