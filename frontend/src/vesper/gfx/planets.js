import * as THREE from 'three'
import { FULLSCREEN, NOISE, noiseUniforms } from './glsl.js'

/**
 * Worlds are painted once into textures by a shader that works on the sphere itself, so there is no seam and no
 * repeated art, then drawn cheaply. Two maps each: colour with fissure glow, and relief with clouds, sea and cities.
 */
const HEAD = /* glsl */`
precision highp float;precision highp int;precision highp sampler3D;
varying vec2 vUv;
uniform float uSeed,uFreq,uSea,uCity,uCloud,uCrater,uCrack,uDune,uRidge,uRift,uBands,uSwirl,uPylon,uIce;
uniform vec3 uLand[4],uSeas[2];uniform vec2 uTexel;uniform sampler2D tShape,tSky;
${NOISE}
vec3 dirAt(vec2 uv){float a=uv.x*6.2831853,b=(uv.y-.5)*3.14159265;return vec3(cos(b)*cos(a),sin(b),-cos(b)*sin(a));}
vec3 seedAt(vec3 d){return d*uFreq+vec3(uSeed*7.13,uSeed*3.71,uSeed*1.37);}
vec3 fbm3(vec3 p,int n){return vec3(fbm(p+5.2,n),fbm(p+vec3(9.1,2.7,4.4),n),fbm(p+vec3(1.9,7.3,8.8),n));}
`
// Painting is split into small passes. One large shader takes Windows graphics drivers half a minute to compile.
const PASSES = {
  // Height of the ground.
  height: /* glsl */`${HEAD}
void main(){vec3 d=dirAt(vUv),p=seedAt(d),w=fbm3(p*1.3,4);
  if(uSwirl>0.)p+=cross(d,w)*2.6*uSwirl+w*1.2;
  float cont=fbm(p+w*1.1,9),m=ridged(p*2.1+w*.7,8),land=smoothstep(-.12,.35,cont);
  float h=.5+cont*.95+(m-.45)*(.16+.3*uRidge+.22*land)+fbm(p*14.,5)*.05,cut=0.;
  if(uRift>0.){cut=smoothstep(.62,.95,ridged(p*1.6+w*1.4,6))*uRift;h-=cut*.3;}
  gl_FragColor=vec4(h,cut,0.,1.);}`,
  // Dunes, craters and glowing fissures, added to the height.
  scars: /* glsl */`${HEAD}
float craters(vec3 p){float h=0.,s=2.2,a=1.;for(int i=0;i<4;i++){vec3 q=p*s+float(i)*13.7,c=floor(q);
  for(int k=0;k<27;k++){vec3 g=c+vec3(k%3,(k/3)%3,k/9)-1.,r=hash3(g);float d=length(q-(g+.5+(r.yzx-.5)*.7))/(.22+.3*r.z);
    float bowl=smoothstep(1.,.35,d)*-.9+exp(-pow((d-1.)*5.5,2.))*.7;h+=a*step(r.x,.52)*bowl*(1.-smoothstep(1.2,1.6,d));}
  s*=2.1;a*=.55;}return h;}
void main(){vec3 d=dirAt(vUv),p=seedAt(d);vec4 t=texture2D(tShape,vUv);float h=t.r,glow=0.;
  if(uDune>0.){float n=fbm(p*3.,4),wave=sin(d.y*42.+n*26.+gnoise(p*9.)*5.);h+=uDune*(.018*wave*smoothstep(.2,.7,h)+.03*ridged(p*7.+n*2.,4)-.02);}
  if(uCrater>0.)h+=craters(d*1.6+uSeed)*.085*uCrater;
  if(uCrack>0.){vec3 w=fbm3(p*2.,4);vec2 c=cells(p*2.3+w*1.5),e=cells(p*6.1+w*2.2);
    float area=smoothstep(-.12,.3,fbm(p*.9+21.,4)+uCrack*.42-.2);
    glow=clamp(((1.-smoothstep(0.,.075,c.y-c.x))+(1.-smoothstep(0.,.06,e.y-e.x))*.55)*area,0.,1.);h-=glow*.05;}
  gl_FragColor=vec4(h,t.g,glow,1.);}`,
  sky: /* glsl */`${HEAD}
void main(){float cloud=0.;if(uCloud>0.){vec3 d=dirAt(vUv),q=d*2.1+uSeed*3.3;q.y*=1.5;vec3 w=fbm3(q,5);
  // Cyclones: twist the field around a few points.
  for(int i=0;i<5;i++){vec3 o=normalize(hash3(vec3(float(i)*3.+uSeed,uSeed,7.))*2.-1.);o.y*=.6;o=normalize(o);float r=distance(d,o),k=exp(-r*r*26.)*7.;vec3 a=d-o*dot(d,o);q+=(a*(cos(k)-1.)+cross(o,a)*sin(k))*2.2;}
  float f=fbm(q*1.5+w*1.9,8)+.32*fbm(q*7.+w*4.,5);cloud=smoothstep(.58-uCloud*.66,1.02-uCloud*.46,f+.34)*(.85+.35*fbm(q*16.,4));}
  gl_FragColor=vec4(clamp(cloud,0.,1.));}`,
  gas: /* glsl */`${HEAD}
vec3 landColor(float t){t=clamp(t,0.,1.);return t<.36?mix(uLand[0],uLand[1],t/.36):t<.7?mix(uLand[1],uLand[2],(t-.36)/.34):mix(uLand[2],uLand[3],(t-.7)/.3);}
void main(){vec3 d=dirAt(vUv),p=seedAt(d);vec3 w=vec3(fbm(p*vec3(1.6,5.,1.6),6),fbm(p*vec3(2.1,7.,2.1)+7.,6),0.);
  float y=d.y*6.5+w.x*1.15+fbm(p*vec3(5.,16.,5.)+w*3.,6)*.55,b=.5+.5*sin(y*2.1+uSeed)+.35*sin(y*5.3)+w.y*.5;
  vec3 c=landColor(b*.72+.08);c*=.96+.32*fbm(p*vec3(9.,44.,9.)+w*4.,5);
  vec3 e=normalize(vec3(.5,-.28,.82)),q=d-e;q.y*=1.9;float r=length(q),ang=atan(q.y,dot(q,normalize(cross(e,vec3(0,1,0)))));
  c=mix(c,mix(uLand[0]*1.3,uLand[2],.5+.5*sin(ang*2.+r*46.+w.x*9.)),smoothstep(.34,.2,r)*.85);
  gl_FragColor=vec4(sqrt(clamp(c,0.,1.)),0.);}`,
  color: /* glsl */`${HEAD}
vec3 landColor(float t){t=clamp(t,0.,1.);return t<.36?mix(uLand[0],uLand[1],t/.36):t<.7?mix(uLand[1],uLand[2],(t-.36)/.34):mix(uLand[2],uLand[3],(t-.7)/.3);}
void main(){vec3 d=dirAt(vUv),p=seedAt(d);vec4 t=texture2D(tShape,vUv);float h=t.r,glow=t.b;
  float sea=uSea>0.?1.-smoothstep(uSea-.012,uSea+.006,h):0.,base=uSea>0.?(h-uSea)/(1.05-uSea):(h-.18)/.78;
  vec3 c=landColor(base+fbm(p*5.+31.,6)*.28);c*=1.01+.5*fbm(p*26.,5);
  c=mix(c,landColor(base*.6+.18)*vec3(1.06,.98,.9),smoothstep(.1,.45,fbm(p*1.8+60.,5)+.12)*.35);
  if(uSea>0.)c=mix(c,mix(uSeas[1],uSeas[0],sqrt(clamp((uSea-h)/.32,0.,1.)))*(.95+.25*fbm(p*8.,4)),sea);
  if(uIce<1.){float ice=smoothstep(uIce-.03,uIce+.05,abs(d.y)+fbm(p*4.,6)*.22+(h-.55)*.16);c=mix(c,mix(vec3(.72,.83,.92),vec3(.97),smoothstep(-.2,.3,gnoise(p*9.))),ice*(sea>.5?.86:.96));}
  c=mix(c,vec3(.1,.34,.5),t.g*.75);
  if(uCrack>0.){c=mix(c,c*.25,smoothstep(0.,.4,glow));glow*=.4+.6*smoothstep(-.25,.2,fbm(p*3.+80.,3));}
  if(uCity>0.){float urb=smoothstep(.9-uCity*.95,1.,.62+fbm(p*2.6+44.,5)*.9);vec2 g=cells(p*30.);c=mix(c,c*(.62+.35*smoothstep(.02,.16,g.y-g.x))+.035,urb*(1.-sea)*.8);}
  if(uPylon>0.)c=mix(c,vec3(.015,.012,.03),(1.-smoothstep(.05,.075,cells(d*9.+4.).x))*(1.-sea));
  gl_FragColor=vec4(sqrt(clamp(c,0.,1.)),glow);}`,
  relief: /* glsl */`${HEAD}
float at(vec2 uv){return max(texture2D(tShape,vec2(fract(uv.x),clamp(uv.y,0.,1.))).r,uSea-.004);}
void main(){vec3 d=dirAt(vUv),p=seedAt(d);vec2 n=vec2(0.);float city=0.,sea=0.;
  if(uBands<=0.){float h=texture2D(tShape,vUv).r,wide=max(.12,cos((vUv.y-.5)*3.14159));sea=uSea>0.?1.-smoothstep(uSea-.012,uSea+.006,h):0.;
    float e=uTexel.x*1.2/wide,f=uTexel.y*1.2;
    n=clamp(vec2((at(vUv+vec2(e,0.))-at(vUv-vec2(e,0.)))/(e*wide*6.283),(at(vUv+vec2(0.,f))-at(vUv-vec2(0.,f)))/(f*3.1416))*.045,-1.,1.);}
  if(uCity>0.){float urb=smoothstep(1.02-uCity*.72,1.3-uCity*.42,.62+fbm(p*2.6+44.,5)*.95);vec2 g=cells(p*13.),k=cells(p*42.);
    float roads=(1.-smoothstep(0.,.05,g.y-g.x))*.75+(1.-smoothstep(0.,.07,k.y-k.x))*.5;
    city=clamp((roads+exp(-g.x*g.x*26.)*1.2+step(.55,hash3(p*210.).x)*.55*urb)*urb,0.,1.)*(1.-sea*.97);}
  gl_FragColor=vec4(n*.5+.5,texture2D(tSky,vUv).r,sea>.5?0.:.25+.75*city);}`,
}

const SURFACE_V = /* glsl */`
varying vec2 vUv;varying vec3 vN,vE,vNo,vW;
void main(){vUv=uv;vec3 n=normalize(position);vN=normalize(mat3(modelMatrix)*n);vec3 e=normalize(cross(vec3(0,1,0),n)+vec3(1e-5));vE=normalize(mat3(modelMatrix)*e);vNo=cross(vN,vE);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`
const SURFACE_F = /* glsl */`
precision highp float;precision highp int;precision highp sampler3D;
varying vec2 vUv;varying vec3 vN,vE,vNo,vW;
uniform sampler2D tColor,tRelief;uniform vec3 uSun,uSunColor,uAir,uCrackColor,uCityColor,uCloudColor;uniform float uTime,uAirs,uRelief,uAmbient,uNear,uCityGain,uWound;
${NOISE}
void main(){
  vec3 N=normalize(vN),E=normalize(vE),O=normalize(vNo),V=normalize(cameraPosition-vW),L=normalize(uSun);
  // Sampling the wrap-around edge with its own derivatives would show a seam.
  vec2 dx=dFdx(vUv),dy=dFdy(vUv);if(abs(dx.x)>.5)dx.x-=sign(dx.x);if(abs(dy.x)>.5)dy.x-=sign(dy.x);
  vec4 a=textureGrad(tColor,vUv,dx,dy),b=textureGrad(tRelief,vUv,dx,dy);
  vec2 drift=vec2(uTime*.0011,0.);
  float cloud=textureGrad(tRelief,vUv+drift,dx,dy).b;
  float sunUp=dot(N,L);
  vec2 shadowAt=vec2(dot(L,E),dot(L,O))*.006;float shade=textureGrad(tRelief,vUv+drift+shadowAt,dx,dy).b;
  vec3 color=a.rgb*a.rgb;
  vec2 bump=(b.rg*2.-1.)*uRelief;
  if(uNear>0.){vec3 q=N*140.;float g=fbm(q,4);color*=1.+g*.55*uNear;bump+=vec2(gnoise(q*1.7),gnoise(q*1.7+9.))*.12*uNear;}
  vec3 n=normalize(N-E*bump.x-O*bump.y);
  float lit=dot(n,L),day=smoothstep(-.09,.22,sunUp);
  float diffuse=pow(max(0.,lit*.86+.14),1.15)*day;
  float land=smoothstep(.02,.22,b.a),city=smoothstep(.27,.9,b.a);
  vec3 sunset=mix(vec3(1.),vec3(1.25,.62,.34),smoothstep(.34,.0,sunUp)*min(1.,uAirs));
  vec3 light=uSunColor*sunset*diffuse*(1.-shade*.55)+uAmbient*mix(vec3(.5,.6,.9),uAir,.4);
  vec3 c=color*light;
  vec3 H=normalize(L+V);float spec=pow(max(0.,dot(mix(N,n,.25),H)),42.)*(1.-land);
  float fres=pow(1.-max(0.,dot(N,V)),4.);
  c+=uSunColor*sunset*spec*day*.3*(1.-smoothstep(.1,.5,cloud))+(1.-land)*fres*day*uAir*.14;
  vec3 cc=uCloudColor*(uSunColor*sunset*(max(0.,sunUp)*.92+.1*day)+uAmbient*.7);
  c=mix(c,cc,cloud*.94);
  float night=1.-smoothstep(-.14,.12,sunUp);
  c+=uCityColor*city*(night+.05)*2.1*uCityGain*(1.-cloud*.75)*(.85+.15*sin(uTime*2.+vUv.x*900.));
  c+=uCrackColor*a.a*a.a*(2.1+.5*sin(uTime*.7+vUv.x*60.+vUv.y*44.))*(1.-cloud*.6);
  float rim=pow(1.-max(0.,dot(N,V)),2.6);
  c+=uAir*rim*uAirs*(.012+.8*smoothstep(-.16,.55,sunUp))*.7;
  if(uWound>0.){float w=smoothstep(1.-uWound*.75,1.,fbm(N*5.+uTime*.05,5)+.62);c+=vec3(1.,.2,.04)*w*w*2.2;}
  gl_FragColor=vec4(c,1.);
}`
const AIR_V = /* glsl */`varying vec3 vN,vW;void main(){vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`
const AIR_F = /* glsl */`
precision highp float;varying vec3 vN,vW;uniform vec3 uSun,uAir,uCenter;uniform float uAirs,uInner,uOuter;
void main(){
  // Light gathered along the view ray through a thin shell: closest approach to the centre sets the depth of air.
  vec3 V=normalize(vW-cameraPosition),o=cameraPosition-uCenter;float t=-dot(o,V);vec3 c=o+V*t;float r=length(c);
  float h=clamp((uOuter-r)/(uOuter-uInner),0.,1.);float d=h*h*h;
  float sun=dot(normalize(c),normalize(uSun));
  float day=smoothstep(-.18,.6,sun);float forward=pow(max(0.,dot(V,normalize(uSun))),6.);
  vec3 col=mix(vec3(1.3,.5,.22)*mix(vec3(1.),uAir,.35),uAir,smoothstep(-.12,.38,sun));
  gl_FragColor=vec4(col*d*(day*1.15+forward*.8*smoothstep(-.6,.1,sun))*uAirs,1.);
}`

const color = value => new THREE.Color(value)
let bench

function workbench() {
  if (bench) return bench
  const colors = n => Array.from({ length: n }, () => new THREE.Color())
  const uniforms = { ...noiseUniforms(), uLand: { value: colors(4) }, uSeas: { value: colors(2) }, uTexel: { value: new THREE.Vector2() }, tShape: { value: null }, tSky: { value: null } }
  for (const name of ['uSeed', 'uFreq', 'uSea', 'uCity', 'uCloud', 'uCrater', 'uCrack', 'uDune', 'uRidge', 'uRift', 'uBands', 'uSwirl', 'uPylon', 'uIce']) uniforms[name] = { value: 0 }
  const materials = {}
  for (const [name, fragmentShader] of Object.entries(PASSES)) {
    materials[name] = new THREE.ShaderMaterial({ vertexShader: FULLSCREEN, fragmentShader, uniforms, depthTest: false, depthWrite: false })
  }
  const scene = new THREE.Scene(), mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), materials.sky)
  mesh.frustumCulled = false
  scene.add(mesh)
  return bench = { uniforms, materials, scene, mesh, camera: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1) }
}

/** Compiles the painting shaders without freezing the page, where the browser can. */
export async function prepareBench(renderer) {
  const { materials, scene, mesh, camera } = workbench()
  await Promise.all(Object.values(materials).map(material => {
    mesh.material = material
    return renderer.compileAsync(scene, camera)
  }))
}

/** Paints a world's two maps in one go. width is the resolution around the equator. */
export function bakeWorld(renderer, world, width) {
  const job = paintWorld(renderer, world, width, 1)
  let step = job.next()
  while (!step.done) step = job.next()
  return step.value
}

/** The same painting cut into strips, one for each next(), so a large map can be spread over many frames. */
export function* paintWorld(renderer, world, width, strips) {
  const { uniforms: u, materials, scene, mesh, camera } = workbench(), height = width / 2, scratch = []
  let shape = null, sky = null
  // Other worlds may be painted between two strips, so every strip sets the bench up again.
  const lay = () => {
    for (const [name, key, none = 0] of [['uSeed', 'seed'], ['uFreq', 'freq', 1], ['uSea', 'sea'], ['uCity', 'city'], ['uCloud', 'cloud'],
      ['uCrater', 'crater'], ['uCrack', 'crack'], ['uDune', 'dune'], ['uRidge', 'ridge'], ['uRift', 'rift'], ['uBands', 'bands'],
      ['uSwirl', 'swirl'], ['uPylon', 'pylon'], ['uIce', 'ice', 2]]) u[name].value = world[key] ?? none
    world.land.forEach((c, i) => u.uLand.value[i].set(c))
    ;(world.seas || ['#000', '#000']).forEach((c, i) => u.uSeas.value[i].set(c))
    u.uTexel.value.set(1 / width, 2 / width)
    u.tShape.value = shape; u.tSky.value = sky
  }
  function* paint(name, target) {
    const mipmaps = target.texture.generateMipmaps
    for (let i = 0; i < strips; i++) {
      const from = Math.floor(height * i / strips), before = renderer.getRenderTarget()
      lay()
      target.scissorTest = strips > 1
      target.scissor.set(0, from, width, Math.floor(height * (i + 1) / strips) - from)
      target.texture.generateMipmaps = mipmaps && i === strips - 1
      mesh.material = materials[name]
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
      renderer.setRenderTarget(before)
      if (strips > 1) yield
    }
    return target
  }
  const rough = () => {
    const target = new THREE.WebGLRenderTarget(width, height, { depthBuffer: false, type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping })
    scratch.push(target)
    return target
  }
  const final = () => new THREE.WebGLRenderTarget(width, height, { depthBuffer: false, generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, anisotropy: 8 })
  if (!world.bands) {
    shape = (yield* paint('height', rough())).texture
    if (world.crater || world.crack || world.dune) shape = (yield* paint('scars', rough())).texture
  }
  sky = (yield* paint('sky', rough())).texture
  const maps = [yield* paint(world.bands ? 'gas' : 'color', final()), yield* paint('relief', final())]
  scratch.forEach(t => t.dispose())
  return { color: maps[0].texture, relief: maps[1].texture, dispose: () => maps.forEach(m => m.dispose()) }
}

const spheres = {}
const sphere = detail => spheres[detail] ||= new THREE.SphereGeometry(1, detail * 2, detail)

/** A lit world of the given radius. maps may arrive later through setMaps. */
export function makePlanet(world, radius, { sun, detail = 48, near = 0, ambient = 0.016, relief = 1 } = {}) {
  const group = new THREE.Group()
  const shared = { uSun: { value: sun }, uAir: { value: color(world.air) }, uAirs: { value: world.airs ?? 0.8 } }
  const surface = new THREE.Mesh(sphere(detail), new THREE.ShaderMaterial({ vertexShader: SURFACE_V, fragmentShader: SURFACE_F, uniforms: {
    ...noiseUniforms(), ...shared, tColor: { value: null }, tRelief: { value: null }, uSunColor: { value: new THREE.Color(1.62, 1.52, 1.4) }, uCrackColor: { value: color(world.crackColor || '#ff6a2a') },
    uCityColor: { value: color(world.cityColor || '#ffcf8a') }, uCloudColor: { value: color(world.cloudColor || '#ffffff') }, uTime: { value: 0 },
    uRelief: { value: relief }, uAmbient: { value: ambient }, uNear: { value: near }, uCityGain: { value: 1 }, uWound: { value: 0 } } }))
  surface.scale.setScalar(radius)
  surface.rotation.set(0.24 * Math.sin(world.seed), world.seed, 0.3 * Math.cos(world.seed * 1.7))
  surface.visible = false
  const outer = radius * 1.13
  const air = new THREE.Mesh(sphere(detail), new THREE.ShaderMaterial({ vertexShader: AIR_V, fragmentShader: AIR_F, side: THREE.BackSide,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { ...shared, uCenter: { value: new THREE.Vector3() }, uInner: { value: radius * 0.985 }, uOuter: { value: outer } } }))
  air.scale.setScalar(outer)
  group.add(surface, air)
  if (world.ring) group.add(makeRing(world, radius, sun))
  const moons = []
  for (let i = 0; i < (world.moons || 0); i++) {
    const moon = new THREE.Mesh(sphere(24), new THREE.MeshStandardMaterial({ color: i ? '#8f8478' : '#a2776a', roughness: 1 }))
    moon.scale.setScalar(radius * (0.17 - i * 0.05))
    moon.userData = { reach: radius * (1.75 + i * 0.5), speed: 0.12 - i * 0.04, at: i * 2.4 }
    moons.push(moon)
    group.add(moon)
  }
  return {
    group, surface, air, uniforms: surface.material.uniforms,
    setMaps(maps) {
      surface.material.uniforms.tColor.value = maps.color
      surface.material.uniforms.tRelief.value = maps.relief
      surface.visible = true
    },
    update(time, dt) {
      surface.material.uniforms.uTime.value = time
      surface.rotateY(dt * 0.018)
      group.getWorldPosition(air.material.uniforms.uCenter.value)
      for (const moon of moons) {
        const a = moon.userData.at + time * moon.userData.speed
        moon.position.set(Math.cos(a) * moon.userData.reach, Math.sin(a * 0.7) * radius * 0.3, Math.sin(a) * moon.userData.reach)
      }
    },
    dispose() { surface.material.dispose(); air.material.dispose() },
  }
}

const RING_F = /* glsl */`precision highp float;precision highp int;precision highp sampler3D;varying vec3 vP,vW;uniform vec3 uSun,uCenter,uTint;uniform float uKind,uRadius;
${NOISE}
void main(){float r=length(vP.xy),a=atan(vP.y,vP.x);float c=0.;vec3 col=uTint;
  if(uKind<.5){c=.35+.65*fbm(vec3(r*26.,3.,1.),5)+.3*gnoise(vec3(r*90.,1.,4.));c*=smoothstep(1.35,1.5,r)*smoothstep(2.35,2.1,r)*(1.-.85*smoothstep(.03,.0,abs(r-1.86)));}
  else{float n=gnoise(vec3(cos(a)*70.,sin(a)*70.,r*44.));float k=hash3(floor(vec3(cos(a)*160.,sin(a)*160.,r*80.))).x;c=smoothstep(.72,.95,k)*(.55+n)*1.3+.12*fbm(vec3(cos(a)*9.,sin(a)*9.,r*9.),4);c*=smoothstep(1.4,1.55,r)*smoothstep(2.1,1.8,r);}
  vec3 L=normalize(uSun),q=vW-uCenter;float along=dot(q,L);float off=length(q-L*along);float shadow=along<0.?smoothstep(uRadius*.93,uRadius*1.04,off):1.;
  gl_FragColor=vec4(col*(shadow*1.5+.05),clamp(c,0.,1.)*.85);}`

function makeRing(world, radius, sun) {
  if (world.ring === 'iron') {
    // Shipyards that circle Anvil Reach.
    const ring = new THREE.Group(), metal = new THREE.MeshStandardMaterial({ color: '#6b5a50', metalness: 0.85, roughness: 0.42 })
    const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.5, 0.6) })
    const band = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.42, radius * 0.022, 6, 120), metal)
    const inner = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.36, radius * 0.008, 4, 120), metal)
    ring.add(band, inner)
    const docks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), metal, 90), lamps = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), lamp, 90)
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), z = new THREE.Vector3(0, 0, 1)
    for (let i = 0; i < 90; i++) {
      const a = i / 90 * Math.PI * 2, tall = radius * (0.05 + 0.09 * (((i * 7919) % 13) / 13)), at = new THREE.Vector3(Math.cos(a), Math.sin(a), 0).multiplyScalar(radius * 1.42)
      q.setFromAxisAngle(z, a)
      docks.setMatrixAt(i, m.compose(at, q, new THREE.Vector3(radius * 0.05, radius * 0.035, tall)))
      lamps.setMatrixAt(i, m.compose(at.multiplyScalar(1.02), q, new THREE.Vector3(radius * 0.012, radius * 0.012, tall * 0.7)))
    }
    ring.add(docks, lamps)
    ring.rotation.set(1.25, 0.25, 0)
    ring.onBeforeRender = () => {}
    return ring
  }
  const material = new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false,
    vertexShader: 'varying vec3 vP,vW;void main(){vP=position;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: RING_F,
    uniforms: { ...noiseUniforms(), uSun: { value: sun }, uCenter: { value: new THREE.Vector3() }, uTint: { value: color(world.ring === 'dust' ? '#d8b48a' : '#a8927c') },
      uKind: { value: world.ring === 'dust' ? 0 : 1 }, uRadius: { value: radius } } })
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.3, 2.4, 128, 1), material)
  ring.scale.setScalar(radius)
  ring.rotation.set(1.28, 0.32, 0)
  ring.onBeforeRender = () => ring.parent?.getWorldPosition(material.uniforms.uCenter.value)
  return ring
}
