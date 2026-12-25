import * as THREE from 'three'

// Noise shared by every shader. It is read from two small tables, because working it out in the shader takes
// Windows graphics drivers many seconds to compile. The tables are seeded, so worlds look the same everywhere.
export const NOISE = /* glsl */`
precision highp sampler3D;
uniform sampler3D tNoise,tHash;
vec3 hash3(vec3 p){return texelFetch(tHash,ivec3(floor(p))&31,0).rgb;}
float gnoise(vec3 p){return textureLod(tNoise,p*.0625,0.).r;}
float fbm(vec3 p,int n){float a=.5,s=0.;for(int i=0;i<n;i++){s+=a*gnoise(p);p=p*2.03+vec3(17.1,9.7,3.3);a*=.5;}return s;}
float ridged(vec3 p,int n){float a=.5,s=0.,w=1.;for(int i=0;i<n;i++){float r=1.-abs(gnoise(p))*1.7;r*=r;s+=a*r*w;w=clamp(r*1.4,0.,1.);p=p*2.07+vec3(3.7,21.1,8.9);a*=.5;}return s;}
vec2 cells(vec3 p){vec3 i=floor(p),f=p-i;vec2 d=vec2(9.);for(int k=0;k<27;k++){vec3 g=vec3(k%3,(k/3)%3,k/9)-1.,r=g+hash3(i+g)-f;float e=dot(r,r);d=e<d.x?vec2(e,d.x):vec2(d.x,min(d.y,e));}return sqrt(d);}
`
export const FULLSCREEN = /* glsl */`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`

let tables
/** The uniforms NOISE needs. Spread them into any material that uses it. */
export function noiseUniforms() {
  if (tables) return tables
  let state = 0x2545f491
  const random = () => { state ^= state << 13; state ^= state >>> 17; state ^= state << 5; return (state >>> 0) / 4294967296 }
  const hash = new Uint8Array(32 * 32 * 32 * 4)
  for (let i = 0; i < hash.length; i++) hash[i] = random() * 256
  // Gradient noise on a 16-cell lattice that wraps, with 8 samples a cell.
  const cells = 16, size = 128, gradients = new Float32Array(cells ** 3 * 3), noise = new Uint16Array(size ** 3)
  for (let i = 0; i < gradients.length; i += 3) {
    const z = random() * 2 - 1, a = random() * Math.PI * 2, r = Math.sqrt(1 - z * z)
    gradients.set([r * Math.cos(a) * 1.3, r * Math.sin(a) * 1.3, z * 1.3], i)
  }
  const step = size / cells, curve = Array.from({ length: step }, (_, i) => { const f = i / step; return f * f * f * (f * (f * 6 - 15) + 10) })
  const half = THREE.DataUtils.toHalfFloat, mix = (a, b, t) => a + (b - a) * t, corner = new Float64Array(8)
  for (let z = 0, at = 0; z < size; z++) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const cx = x / step | 0, cy = y / step | 0, cz = z / step | 0, fx = x % step, fy = y % step, fz = z % step
    for (let c = 0; c < 8; c++) {
      const ox = c & 1, oy = c >> 1 & 1, oz = c >> 2
      const g = (((cz + oz) % cells * cells + (cy + oy) % cells) * cells + (cx + ox) % cells) * 3
      corner[c] = gradients[g] * (fx / step - ox) + gradients[g + 1] * (fy / step - oy) + gradients[g + 2] * (fz / step - oz)
    }
    const u = curve[fx], v = curve[fy]
    noise[at++] = half(mix(mix(mix(corner[0], corner[1], u), mix(corner[2], corner[3], u), v),
      mix(mix(corner[4], corner[5], u), mix(corner[6], corner[7], u), v), curve[fz]))
  }
  const table = (data, width, format, type, filter) => {
    const t = new THREE.Data3DTexture(data, width, width, width)
    Object.assign(t, { format, type, minFilter: filter, magFilter: filter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, unpackAlignment: 1, needsUpdate: true })
    return t
  }
  return tables = { tNoise: { value: table(noise, size, THREE.RedFormat, THREE.HalfFloatType, THREE.LinearFilter) },
    tHash: { value: table(hash, 32, THREE.RGBAFormat, THREE.UnsignedByteType, THREE.NearestFilter) } }
}
