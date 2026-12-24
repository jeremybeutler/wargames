/** Paint for minis and scenery: one material reads a slot per vertex, then adds edge highlights, wash and wear. */
import { Color, Data3DTexture, LinearFilter, MeshDepthMaterial, MeshStandardMaterial, RedFormat, RepeatWrapping, RGBADepthPacking, Vector2, Vector3 } from 'three'
import { hash } from './kit.js'

const lin = hex => new Color(hex)
const surf = (metal, rough, glow = 0) => new Vector3(metal, rough, glow)
/** Slot order matches SLOT in kit.js. */
export function palette(paint, over = {}) {
  const p = { ...paint, ...over }, iron = Boolean(paint.hazard)
  return {
    colors: [p.armour, p.armour2, p.trim, p.metal, p.accent, p.visor, p.casing, p.leather, p.glow, '#2b2726', '#4b4541', '#17181a', '#cfc3a0', '#d4dade', p.hazard ? '#d8a019' : p.armour2, '#0d0d0e'].map(lin),
    surfs: [iron ? surf(0.72, 0.42) : surf(0.12, 0.42), surf(0.12, 0.5), surf(0.86, 0.34), surf(0.88, 0.36), surf(0.02, 0.72), surf(0, 0.25, 1.5), surf(0.35, 0.46), surf(0, 0.78), surf(0, 0.3, 1.35), surf(0, 0.96), surf(0, 0.9), surf(0.1, 0.7), surf(0, 0.8), surf(0.9, 0.24), surf(0.1, 0.5), surf(0.1, 0.5)],
  }
}
/** Scenery uses the same slots with other colours: concrete, dark steel, brass, steel, painted stripe, lamp, casing, rust, glow, ash, rock, soot, plaster, bright steel, hazard, black. */
export const SCENERY = {
  colors: ['#5d5750', '#3a3835', '#8c6a34', '#5f6265', '#7a2a20', '#ff6a30', '#34373a', '#4d3527', '#ff7a2a', '#2a2625', '#3f3a37', '#161616', '#8b8272', '#8f9599', '#a87a1c', '#0f0f10'].map(lin),
  surfs: [surf(0, 0.93), surf(0.55, 0.6), surf(0.8, 0.45), surf(0.75, 0.52), surf(0.15, 0.66), surf(0, 0.3, 3), surf(0.5, 0.55), surf(0.35, 0.86), surf(0, 0.3, 4), surf(0, 0.98), surf(0, 0.92), surf(0, 0.95), surf(0, 0.9), surf(0.85, 0.35), surf(0.15, 0.62), surf(0.2, 0.6)],
}

/** A block of random values the shaders look noise up in: far cheaper per pixel than working it out. */
export const grain = (() => {
  const n = 32, data = new Uint8Array(n * n * n); for (let i = 0; i < data.length; i += 1) data[i] = hash(i * 1.618 + 0.5) * 255
  const map = new Data3DTexture(data, n, n, n); map.format = RedFormat; map.minFilter = map.magFilter = LinearFilter; map.wrapS = map.wrapT = map.wrapR = RepeatWrapping; map.unpackAlignment = 1; map.needsUpdate = true
  return { value: map }
})()
const NOISE = `
uniform highp sampler3D uGrain3;
float n3(vec3 x){ vec3 f=fract(x); return texture(uGrain3,(floor(x)+f*f*(3.-2.*f)+.5)/32.).r; }
float fbm(vec3 p){ return n3(p)*.55+n3(p*2.1+7.)*.3+n3(p*4.3+3.)*.15; }`

const POSE = `
attribute vec4 iAnim; attribute vec4 iState;
uniform vec3 uPivot[8]; uniform float uTime; uniform vec4 uPose; uniform vec2 uMood;
vec3 turnX(vec3 p, float a){ float c=cos(a), s=sin(a); return vec3(p.x, c*p.y-s*p.z, s*p.y+c*p.z); }
vec3 turnY(vec3 p, float a){ float c=cos(a), s=sin(a); return vec3(c*p.x+s*p.z, p.y, -s*p.x+c*p.z); }
vec3 turnZ(vec3 p, float a){ float c=cos(a), s=sin(a); return vec3(c*p.x-s*p.y, s*p.x+c*p.y, p.z); }
void strikePose(inout vec3 p, inout vec3 n){
  float b=aData.z; if(b>5.5&&b<6.5) return;
  float ph=iAnim.x, walk=iAnim.y, aim=iAnim.z, kick=iAnim.w, swing=iState.x, seed=iState.y, big=uPose.w;
  float idle=(1.-walk)*uMood.x;
  if(b>3.5&&b<5.5){
    int i=int(b+.5); float side=b<4.5?0.:3.14159, a=sin(ph+side)*(big>1.5?.3:.46)*walk;
    p=turnX(p-uPivot[i],a)+uPivot[i]; n=turnX(n,a); p.y+=max(0.,cos(ph+side))*(big>.5?.09:.07)*walk; return;
  }
  if(b>6.5){ float a=iAnim.w>0.?uTime*22.:0.; p=turnZ(p-uPivot[7],a)+uPivot[7]; n=turnZ(n,a); b=2.; }
  if(b>.5&&b<1.5){ float a=sin(uTime*.31+seed*40.)*smoothstep(.1,.9,sin(uTime*.17+seed*23.)*.5+.5)*.5*idle; p=turnY(p-uPivot[1],a)+uPivot[1]; n=turnY(n,a); }
  if(b>1.5&&b<3.5){
    int i=int(b+.5); float a=b<2.5?uPose.x*(1.-aim):0.;
    a+=sin(uTime*1.1+seed*30.)*.018*idle;
    bool hitArm=uPose.z>1.5?b>2.5:b<2.5;
    if(hitArm&&uPose.z>.5){ a+=swing<0.?swing*1.15:swing*1.35; }
    p=turnX(p-uPivot[i],a)+uPivot[i]; n=turnX(n,a);
    if(!(hitArm&&uPose.z>.5)) p.z-=kick*.075*uPose.y;
  }
  float lean=walk*.09+max(swing,0.)*.16-kick*.045*uPose.y;
  p=turnX(p-uPivot[0],lean)+uPivot[0]; n=turnX(n,lean);
  p.y+=abs(sin(ph))*(big>.5?.07:.05)*walk+sin(uTime*1.4+seed*20.)*.005*idle;
}`

/** Material for a set of identical minis. `info` comes from buildMini. */
export function miniMaterial(paint, info, shared) {
  const { colors, surfs } = palette(paint), pivots = ['body', 'head', 'right', 'left', 'legR', 'legL', 'body', 'spin'].map(key => new Vector3(...(info.pivot?.[key] || [0, 0, 0])))
  const uniforms = { uGrain3: grain, uPaint: { value: colors }, uSurf: { value: surfs }, uPivot: { value: pivots }, uTime: shared.time, uMood: shared.mood, uHazard: { value: paint.hazard ? 1 : 0 }, uPose: { value: { x: info.rest, y: info.kick, z: info.melee ? (info.swingLeft ? 2 : 1) : 0, w: info.heavy, isVector4: true } }, uRim: { value: new Color('#ffffff') }, uTilt: shared.tilt }
  const material = new MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 1, envMapIntensity: 1 })
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aData;\nflat varying float vSlot; varying vec3 vObj; varying vec3 vFlat; varying vec2 vEdge; varying vec4 vState;\n${POSE}`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normal; vec3 posed=position; strikePose(posed,objectNormal);')
      .replace('#include <begin_vertex>', 'vec3 transformed=posed; vSlot=aData.x; vEdge=vec2(aData.y,aData.w); vObj=position; vFlat=normal; vState=iState;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nflat varying float vSlot; varying vec3 vObj; varying vec3 vFlat; varying vec2 vEdge; varying vec4 vState; uniform vec3 uPaint[16]; uniform vec3 uSurf[16]; uniform float uHazard; uniform vec3 uRim;\n${NOISE}`)
      .replace('#include <color_fragment>', `
        int slot=int(vSlot+.5); vec3 paint=uPaint[slot]; vec3 surf=uSurf[slot]; float seed=vState.y;
        if(slot==14&&uHazard>.5){ float s=fract((vObj.x+vObj.y)*4.2); paint=mix(paint,vec3(.012),smoothstep(.46,.5,s)-smoothstep(.96,1.,s)); }
        float wear=fbm(vObj*9.+seed*31.), fineWear=n3(vObj*38.+seed*17.);
        float lum=dot(paint,vec3(.3,.59,.11));
        vec3 light=paint*1.9+vec3(.035)+lum*.25;
        paint=mix(paint*.72,paint*1.12,smoothstep(-.6,.9,vFlat.y));
        paint*=.86+wear*.26;
        paint=mix(paint,light,vEdge.x*(slot<2||slot==6||slot==14?.62:.34)*(.55+wear*.7));
        paint*=mix(vec3(.2,.19,.2),vec3(1.),smoothstep(.12,.95,vEdge.y));
        if(slot<2||slot==6||slot==14){ float chip=smoothstep(.735,.77,wear*.42+n3(vObj*64.+seed*17.)*.38+vEdge.x*.2); paint=mix(paint,vec3(.075,.07,.066),chip*.7); surf.xy=mix(surf.xy,vec2(.75,.45),chip*.5); }
        float dust=smoothstep(.5,.02,vObj.y-.1)*(.35+wear*.65)*(slot==9||slot==10||slot==15||slot==5||slot==8?0.:1.);
        paint=mix(paint,vec3(.058,.049,.043),dust*.6); surf.y=mix(surf.y,.95,dust*.8); surf.x*=1.-dust*.7;
        if(slot==9){ paint*=.65+fbm(vObj*14.+seed*9.)*.95; }
        if(vState.w>1.){ if(n3(vObj*13.+seed*5.)<(vState.w-1.)*1.08) discard; }
        diffuseColor.rgb=paint;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(surf.y+(wear-.5)*.16,.08,1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=surf.x;')
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance+=uPaint[slot]*surf.z*(.82+.18*sin(vObj.z*9.+seed*50.));
        float rim=pow(1.-abs(dot(normalize(vViewPosition),normal)),2.4);
        totalEmissiveRadiance+=uRim*rim*min(vState.w,1.)*(slot==9||slot==15?0.:.32)+vec3(1.,.42,.16)*max(vState.z,0.)*(.35+rim);
        if(vState.w>1.) totalEmissiveRadiance+=vec3(1.,.3,.05)*smoothstep(.12,0.,n3(vObj*13.+seed*5.)-(vState.w-1.)*1.08)*2.;`)
  }
  material.customProgramCacheKey = () => 'saturnine-mini'
  const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking })
  depth.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aData;\n${POSE}`).replace('#include <begin_vertex>', 'vec3 transformed=position; vec3 spare=normal; strikePose(transformed,spare);')
  }
  depth.customProgramCacheKey = () => 'saturnine-mini-depth'
  return { material, depth, uniforms }
}

/** Material for terrain pieces, with soot, streaks, ash settling on top, and a dithered fade for seeing through. */
export function sceneryMaterial(shared, { tint = null, scale = 1 } = {}) {
  const colors = SCENERY.colors.map(c => c.clone())
  if (tint) for (const [slot, hex] of Object.entries(tint)) colors[slot] = lin(hex)
  const uniforms = { uGrain3: grain, uPaint: { value: colors }, uSurf: { value: SCENERY.surfs }, uFade: { value: 0 }, uTime: shared.time, uScale: { value: scale }, uFocus: shared.focus }
  const material = new MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 1 })
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aData; flat varying float vSlot; varying vec3 vObj; varying vec3 vWorld; varying vec3 vUp; varying vec2 vEdge;')
      .replace('#include <begin_vertex>', 'vec3 transformed=position; vSlot=aData.x; vEdge=vec2(aData.y,aData.w); vObj=position; vWorld=(modelMatrix*vec4(position,1.)).xyz; vUp=normalize(mat3(modelMatrix)*normal);')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nflat varying float vSlot; varying vec3 vObj; varying vec3 vWorld; varying vec3 vUp; varying vec2 vEdge; uniform vec3 uPaint[16]; uniform vec3 uSurf[16]; uniform float uFade, uTime, uScale;\n${NOISE}`)
      .replace('#include <color_fragment>', `
        if(uFade>.01){ vec2 q=floor(mod(gl_FragCoord.xy,4.)); float d=fract((q.x*2.+q.y*3.+floor(q.y*.5)*5.)*.1875+.03); if(d<uFade) discard; }
        int slot=int(vSlot+.5); vec3 paint=uPaint[slot]; vec3 surf=uSurf[slot]; vec3 w=vWorld*uScale;
        float big=fbm(w*.55), mid=fbm(w*2.6+4.), small=n3(w*15.);
        paint*=.62+mid*.5+small*.24; paint=mix(paint,paint*vec3(.5,.47,.46),smoothstep(.5,.72,big));
        float streak=n3(vec3(w.x*5.,w.y*.6,w.z*5.)); paint*=mix(1.,.62+streak*.5,1.-abs(vUp.y));
        vec3 light=paint*1.65+vec3(.03); paint=mix(paint,light,vEdge.x*.55*(.4+mid));
        if(slot==1||slot==3||slot==4||slot==6){ float rust=smoothstep(.56,.72,mid*.7+small*.34); paint=mix(paint,vec3(.085,.042,.024)*(.6+small*.8),rust*.7); surf.xy=mix(surf.xy,vec2(.12,.94),rust); }
        paint*=mix(vec3(.24,.23,.24),vec3(1.),smoothstep(.12,.95,vEdge.y));
        float ash=smoothstep(.45,.95,vUp.y)*smoothstep(.3,.62,fbm(w*1.7+2.)); if(slot!=5&&slot!=8){ paint=mix(paint,vec3(.052,.047,.045),ash*.72); surf.y=mix(surf.y,.97,ash); surf.x*=1.-ash; }
        float low=smoothstep(.9,0.,vObj.y*uScale); if(slot!=5&&slot!=8) paint=mix(paint,vec3(.034,.03,.028),low*.45*(.5+mid));
        diffuseColor.rgb=paint;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(surf.y+(small-.5)*.14,.1,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=surf.x;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=uPaint[slot]*surf.z*(slot==5?.55+.45*step(.12,fract(sin(floor(uTime*7.)+vObj.x)*43.)):1.);')
  }
  material.customProgramCacheKey = () => 'saturnine-scenery'
  material.userData.fade = uniforms.uFade
  return material
}
export { NOISE, Vector2 }
