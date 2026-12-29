/* The 3D room. Units: the board is 3.2 x 2, centred on 0,0, on a wall at z=0.
   app.js talks to it only through window.Room. */
window.Room = (() => {
const SS = 'float ss(float a,float b,float x){float t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);}\n';
const T = THREE, U = 500, TAU = Math.PI * 2;
const GEO = { w: 1600, h: 1000, l: 70, t: 150, sw: 1790, sh: 1280 };          /* item x,y are fractions of this area */
const toX = x => (x * GEO.sw - GEO.l - GEO.w / 2) / U, toY = y => -(y * GEO.sh - GEO.t - GEO.h / 2) / U;
const frX = X => (X * U + GEO.l + GEO.w / 2) / GEO.sw, frY = Y => (-Y * U + GEO.t + GEO.h / 2) / GEO.sh;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const R = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 };
const CALM = matchMedia('(prefers-reduced-motion:reduce)').matches;
const uT = { value: 0 }, uG = { value: 0 }, uN = { value: 0 }, uW = { value: CALM ? 0 : 1 };   /* time, gust, night, wind */
let ren, scene, cam, tex = {}, W = 1, H = 1, dprCap = 2;
const hot = [];                                                                /* things a tap can wake */
const tag = (o, k) => { o.userData.hot = k; hot.push(o); return o };
const hotOf = o => { while (o && !o.userData.hot) o = o.parent; return o?.userData.hot };

/* ---------- materials ---------- */
const std = o => new T.MeshStandardMaterial({ roughness: .8, metalness: 0, ...o });
const rep = (n, x, y, r = 0) => { const t = tex[n].clone(); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(x, y); t.rotation = r; t.needsUpdate = true; return t };
const shade = (m, cast = 1, recv = 1) => { m.traverse(o => { if (o.isMesh) { o.castShadow = !!cast; o.receiveShadow = !!recv } }); return m };
const at = (o, x, y, z, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o };
const mesh = (g, m) => new T.Mesh(g, m);

/* paper: hangs from its top edge, curls at the corners and lifts in the breeze */
const BEND = `uniform float uT,uG,uW;uniform vec4 uC;uniform vec2 uS;
float bz(vec2 p){float t=clamp(p.y,0.,1.),s=p.x*p.x;
 float c=uC.x*(t*t*.07+t*t*t*s*.12+(1.-t)*(1.-t)*s*s*.03);
 float k=ss(.55,1.75,t+p.x*uC.w);c+=k*k*.17*uC.x;
 float g=uW*uC.y*(.45+uG*2.2);
 float w=g*t*t*(sin(uT*1.7+uC.z+p.x*1.3-t*2.)*.035+.03+sin(uT*4.3+uC.z*2.3+p.x*2.6-t*4.5)*.013+k*sin(uT*7.+uC.z)*.03);
 return max(0.,c+w)*uS.y;}`;
const bendN = `vec2 bp=vec2(uv.x*2.-1.,1.-uv.y);float bx=(bz(bp+vec2(.03,0.))-bz(bp-vec2(.03,0.)))/(.03*uS.x),by=-(bz(bp+vec2(0.,.03))-bz(bp-vec2(0.,.03)))/(.06*uS.y);vec3 objectNormal=normalize(vec3(-bx,-by,1.));
#ifdef USE_TANGENT
vec3 objectTangent=vec3(tangent.xyz);
#endif`;
function bendy(m, uC, uS) {
  const f = (depth) => sh => {
    Object.assign(sh.uniforms, { uT, uG, uW, uC, uS });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + SS + BEND);
    if (!depth) sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', bendN);
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=position;transformed.z+=bz(vec2(uv.x*2.-1.,1.-uv.y));');
  };
  m.onBeforeCompile = f(0); m.customProgramCacheKey = () => 'bend';
  const d = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, map: m.alphaTest ? m.map : null, alphaTest: m.alphaTest, side: T.DoubleSide });
  d.onBeforeCompile = f(1); d.customProgramCacheKey = () => 'bendd' + (m.alphaTest ? 1 : 0);
  return d;
}

/* ---------- geometry helpers ---------- */
/* a moulding run round a rectangle, mitred at the corners; profile = [inset, height] */
function sweep(w, h, prof, us = 1, vs = 4) {
  const P = [], V = [], I = []; let len = [0];
  for (let i = 1; i < prof.length; i++) len[i] = len[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]);
  for (let s = 0; s < 4; s++) {
    const L = s % 2 ? h : w, D = (s % 2 ? w : h) / 2, a = -s * Math.PI / 2, c = Math.cos(a), n = Math.sin(a), o = P.length / 3;
    prof.forEach(([d, z], i) => { for (const e of [-1, 1]) { const x = e * (L / 2 - d), y = D - d; P.push(x * c - y * n, x * n + y * c, z); V.push(x * us / 3.4 + s * .37, len[i] * vs * us + s * .23) } });
    for (let i = 0; i < prof.length - 1; i++) { const q = o + i * 2; I.push(q, q + 2, q + 1, q + 1, q + 2, q + 3) }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(V, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
function rbox(w, h, d, r = .01, seg = 5) {
  const g = new T.BoxGeometry(1, 1, 1, seg, seg, seg).toNonIndexed(), p = g.attributes.position, nn = g.attributes.normal, uv = g.attributes.uv, v = new T.Vector3(), n = new T.Vector3(), bx = w / 2 - r, by = h / 2 - r, bz = d / 2 - r;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const fx = nn.getX(i), fy = nn.getY(i); n.copy(v).multiplyScalar(2);
    const q = a => Math.abs(a) > .999 ? Math.sign(a) : Math.sign(a) * Math.pow(Math.abs(a), 1);
    const e = 1 - 2 / seg, k = a => Math.abs(a) > e + .001 ? Math.sign(a) : 0;          /* only the outer ring of cells bends */
    n.set(k(n.x) * Math.abs(q(n.x)), k(n.y) * Math.abs(q(n.y)), k(n.z) * Math.abs(q(n.z))).normalize();
    const s = a => Math.abs(a) > e / 2 + .001 ? Math.sign(a) : a / (e / 2);
    const X = s(v.x) * bx + n.x * r, Y = s(v.y) * by + n.y * r, Z = s(v.z) * bz + n.z * r; p.setXYZ(i, X, Y, Z);
    nn.setXYZ(i, n.x, n.y, n.z);
    Math.abs(fx) > .5 ? uv.setXY(i, Z, Y) : Math.abs(fy) > .5 ? uv.setXY(i, X, Z) : uv.setXY(i, X, Y);
  }
  return g;
}
const lathe = (pts, s = 48) => new T.LatheGeometry(new T.CatmullRomCurve3(pts.map(p => new T.Vector3(p[0], p[1], 0)), false, 'centripetal').getPoints(pts.length * 6).map(p => new T.Vector2(Math.max(0, p.x), p.y)), s);
const curve = p => new T.CatmullRomCurve3(p.map(q => new T.Vector3(...q)), false, 'centripetal');
const tube = (p, r, n = 60, m = 6) => new T.TubeGeometry(p.getPointAt ? p : curve(p), n, r, m);
const cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c };
const ctex = (c, srgb = 1) => { const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t };
let blobT, rectT, glowT, contact;
function soft(w, d, a = .5, rect) { const m = mesh(new T.PlaneGeometry(w, d), new T.MeshBasicMaterial({ map: rect ? rectT : blobT, transparent: true, opacity: a, depthWrite: false, color: 0x2a1508, toneMapped: false })); m.renderOrder = 1; return m }

/* ---------- ivy ---------- */
function leafGeo() {
  const B = [[0, 6, -10, -8, -26, -14, -40, -4], [-40, -4, -43, 10, -52, 20, -64, 30], [-64, 30, -50, 38, -38, 42, -28, 52], [-28, 52, -22, 70, -10, 88, 0, 104]], out = [];
  B.forEach(b => { for (let i = 0; i < 7; i++) { const t = i / 7, u = 1 - t; out.push([0, 1].map(k => u * u * u * b[k] + 3 * u * u * t * b[2 + k] + 3 * u * t * t * b[4 + k] + t * t * t * b[6 + k])) } }); out.push([0, 104]);
  const P = [], V = [], I = [], M = 5, N = out.length;
  for (const s of [1, -1]) {
    const o = P.length / 3;
    out.forEach(([x, y], i) => { const my = mix(6, 104, Math.pow(i / (N - 1), 1.15)); for (let j = 0; j <= M; j++) { const f = j / M, X = x * f * s, Y = mix(my, y, f), a = Math.abs(X) / 64, z = -a * a * 13 + a * 13 * (1 - Y / 150) - Math.pow(Math.max(0, Y - 40) / 64, 2) * 15 + Math.sin(Y * .16 + a * 3) * a * 4; P.push(X, -Y, z); V.push((X + 70) / 140, 1 - (Y + 16) / 140) } });
    for (let i = 0; i < N - 1; i++) for (let j = 0; j < M; j++) { const a = o + i * (M + 1) + j, b = a + M + 1; s > 0 ? I.push(a, a + 1, b, a + 1, b + 1, b) : I.push(a, b, a + 1, a + 1, b, b + 1) }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(V, 2)); g.setIndex(I); g.computeVertexNormals(); g.scale(.00165, .00165, .00165); return g;
}
let ivy, ivyG, leafM;
const LEAFSH = sh => {
  Object.assign(sh.uniforms, { uT, uG, uW });
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT,uG,uW;')
    .replace('#include <begin_vertex>', `vec3 transformed=position;
 #ifdef USE_INSTANCING
 float ph=instanceMatrix[3].x*3.1+instanceMatrix[3].y*2.3+instanceMatrix[3].z*9.;float ln=-position.y*6.;
 float a=uW*((.3+uG*1.5)*sin(uT*1.5+ph)+(.12+uG*1.3)*sin(uT*5.1+ph*2.7));transformed.z+=a*ln*.05;transformed.x+=a*ln*.032;
 #endif`);
};
function buildIvy(dens) {
  if (ivy) { scene.remove(ivy); ivy.traverse(o => { if (o.isInstancedMesh || o.isMesh) o.geometry !== ivyG && o.geometry.dispose() }) } ivy = hang = null; if (dens === 'none') return;
  ivy = new T.Group(); hang = new T.Group(); let into = ivy; const r = R(12), full = dens !== 'light', M = [], C = [], stem = std({ color: 0x6d6a3a, roughness: .7 });
  const grow = (pts, step, s0, rad = .0085) => {
    const c = curve(pts), L = c.getLength(), n = Math.round(L / step); into.add(mesh(tube(c, rad, Math.round(L * 22), 5), stem));
    for (let i = 1; i <= n; i++) {
      const u = Math.min(1, (i - .4 * r()) / n), p = c.getPointAt(u), tn = c.getTangentAt(u), sd = i % 2 ? 1 : -1, an = Math.atan2(tn.y, tn.x) + sd * (.7 + r() * 1), l = .045 + r() * .075;
      const q = p.clone().add(new T.Vector3(Math.cos(an) * l, Math.sin(an) * l * .8, .02 + r() * .055)); into.add(mesh(tube([[p.x, p.y, p.z], [(p.x + q.x) / 2 + .004, (p.y + q.y) / 2 + .012, (p.z + q.z) / 2 + .012], [q.x, q.y, q.z]], .0032, 5, 4), stem));
      const s = s0 * (.42 + Math.pow(r(), 1.4) * .85) * (u > .85 ? .7 : 1), m = new T.Matrix4(), e = new T.Euler(-.15 - r() * .55, (r() - .5) * 1.1, (an + Math.PI / 2) * .55 + (r() - .5) * .9, 'ZYX');
      m.compose(q, new T.Quaternion().setFromEuler(e), new T.Vector3(s, s, s)); M.push(m); const y = r(); C.push(new T.Color().setHSL(.17 + r() * .09, .16 + r() * .18, y > .88 ? .78 : .34 + r() * .34));
    }
  };
  const top = (y0, z, a, b, k) => { const p = []; for (let i = 0; i <= k; i++) { const t = i / k; p.push([mix(a, b, t), y0 + Math.sin(i * 2.1 + a * 5) * .06 + (r() - .5) * .05, z + Math.sin(i * 1.7) * .025]) } return p };
  grow(top(1.06, .13, 1.68, full ? -1.4 : -.1, 11), full ? .098 : .13, 1); if (full) { grow(top(1.1, .09, 1.7, -.35, 8), .105, .9); grow(top(1.02, .17, 1.5, .55, 5), .11, .78) }
  grow([[1.62, 1.1, .12], [1.7, .8, .15], [1.61, .5, .17], [1.71, .18, .14], [1.63, -.15, .18], [1.7, -.42, .16], ...(full ? [[1.65, -.7, .19], [1.7, -.95, .2], [1.66, -1.16, .22]] : [])], full ? .085 : .12, .95);
  if (full) { grow([[1.7, 1.06, .1], [1.78, .7, .07], [1.7, .3, .08], [1.79, -.05, .07], [1.72, -.35, .1]], .11, .8); grow([[-1.4, 1.04, .15], [-1.58, 1.0, .17], [-1.63, .8, .18], [-1.6, .58, .2], [-1.65, .38, .2]], .062, .82); grow([[1.2, 1.02, .17], [1.17, .88, .19], [1.21, .74, .2]], .07, .7); grow([[-.55, 1.05, .16], [-.6, .93, .19], [-.57, .82, .2]], .07, .66) }
  const cut = M.length; into = hang;
  grow([[1.28, 2.72, .3], [1.5, 2.6, .48], [1.6, 2.2, .46], [1.52, 1.85, .4], [1.64, 1.5, .3], [1.62, 1.12, .15]], .085, 1); grow([[1.1, 2.72, .32], [.88, 2.62, .5], [.8, 2.25, .5], [.9, 1.95, .46], [.84, 1.72, .46]], .075, .9); grow([[1.34, 2.72, .25], [1.78, 2.72, .42], [1.95, 2.35, .42], [1.9, 2.0, .4]], .08, .9);
  const foliage = (g, a, b) => { const im = new T.InstancedMesh(ivyG, leafM, b - a); for (let i = a; i < b; i++) { im.setMatrixAt(i - a, M[i]); im.setColorAt(i - a, C[i]) } im.frustumCulled = false; im.raycast = () => { }; g.add(im) };
  foliage(ivy, 0, cut); foliage(hang, cut, M.length); ivy.add(hang); shade(ivy); ivy.leaves = M.map(m => new T.Vector3().setFromMatrixPosition(m)); scene.add(ivy);
}

/* ---------- light through the tree ---------- */
let sun, cookie, ckScene, ckCam, ckU, hemi, lampL, candL, fill;
function buildLight() {
  cookie = new T.WebGLRenderTarget(512, 512, { depthBuffer: false }); ckU = { t: { value: tex.tree }, uT, uG, uW, uN };
  ckScene = new T.Scene(); ckCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  ckScene.add(mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: ckU, depthTest: false, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: SS + `uniform sampler2D t;uniform float uT,uG,uW,uN;varying vec2 v;
 float bar(float x,float c,float w){return ss(w,w+.018,abs(x-c));}
 void main(){vec2 p=v;p.x+=(p.y-.5)*.16;float e=.03;float w=ss(.15,.15+e,p.x)*ss(.87,.87-e,p.x)*ss(.13,.13+e,p.y)*ss(.9,.9-e,p.y);
 w*=bar(p.x,.51,.012)*bar(p.y,.385,.006)*bar(p.y,.645,.006);
 float s=uW*(1.+uG*2.5);vec2 a=vec2(sin(uT*.55)+.5*sin(uT*1.3+p.y*4.),cos(uT*.47)*.6)*.011*s,b=vec2(sin(uT*.8+1.7+p.x*5.),cos(uT*.7+p.y*6.)*.7)*.013*s,c=vec2(sin(uT*.37+4.),cos(uT*.31))*.016*s;
 float r=texture2D(t,v*.62+a+vec2(.1,.2)).r,g=texture2D(t,v*.55+b+vec2(.43,.1)).g,d=texture2D(t,v*.42+c).b;
 float k=ss(.1,.95,v.x*.55+v.y*.75);float l=1.-clamp(r*.7*k+g*.8*(.35+k*.65)+d*.45,0.,.95);
 vec3 col=mix(vec3(1.,.86,.66),vec3(1.),l*l);gl_FragColor=vec4(col*w*l,1.);}` })));
  sun = new T.SpotLight(0xffc98c, 0, 0, .43, .25, 0); sun.position.set(-5.2, 4.1, 6.6); sun.target.position.set(.1, -.15, 0); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.camera.near = 4; sun.shadow.camera.far = 14; sun.shadow.bias = -.0004; sun.shadow.normalBias = .008; sun.shadow.radius = 4.5; sun.map = cookie.texture; scene.add(sun, sun.target);
  hemi = new T.HemisphereLight(0xfff0dc, 0xb98f6c, .5); fill = new T.DirectionalLight(0xffe2c4, .35); fill.position.set(3, 2, 6); scene.add(hemi, fill);
  lampL = new T.PointLight(0xffb469, 0, 7, 1.7); lampL.position.set(-1.98, -.85, .55); candL = new T.PointLight(0xff9b45, 0, 2.6, 1.8); candL.position.set(-.86, -1.0, .6); scene.add(lampL, candL);
}

/* ---------- the room ---------- */
let drawer, tray, bulbs, bulbG, flame, steam, lampShade, curtain, beams, dust, blow = 1, butterfly;
function buildRoom() {
  const wallN = rep('walln', 5, 4), wall = std({ color: 0xead9c4, roughness: .93, normalMap: wallN, normalScale: new T.Vector2(.22, .22) }), oak = tex.oak;
  const w = mesh(new T.PlaneGeometry(16, 12), wall); wallM = wall; w.position.y = 1; w.receiveShadow = true; scene.add(w);
  const mould = [[0, 0], [.004, .02], [.016, .032], [.03, .03], [.036, .018], [.05, .016], [.06, .026], [.072, .022], [.08, 0]], trim = std({ color: 0xeedfcc, roughness: .6 });
  [[4.35, 5.1, 0, .82], [2.2, 5.1, 3.55, .82], [2.2, 5.1, -3.55, .82]].forEach(([a, b, x, y]) => scene.add(shade(at(mesh(sweep(a, b, mould), trim), x, y, 0))));
  scene.add(shade(at(mesh(rbox(16, .3, .05, .012), trim), 0, -3.25, .02)));
  /* board */
  const cork = mesh(new T.PlaneGeometry(3.06, 1.86), std({ map: tex.cork, normalMap: tex.corkn, normalScale: new T.Vector2(.42, .42), roughness: .96, color: 0xe6dccb })); cork.position.z = .042; cork.receiveShadow = true; scene.add(cork);
  frameM = std({ map: rep('oak', 1, 1), roughness: .5, color: 0xffffff }); frameM.bumpMap = frameM.map; frameM.bumpScale = 1.2; frameM.color.set(FR.oak);
  const pr = [[-.002, 0], [-.002, .072], [.004, .086], [.014, .094], [.03, .098], [.05, .097], [.062, .09], [.07, .08], [.078, .078], [.086, .074], [.094, .062], [.1, .042]];
  scene.add(shade(mesh(sweep(3.2, 2, pr), frameM))); { const a = soft(3.95, 2.75, .5, 1); at(a, .06, -.1, .004); scene.add(a) } { const i = mesh(new T.PlaneGeometry(3.02, 1.82), new T.MeshBasicMaterial({ map: innerShade(), transparent: true, depthWrite: false, toneMapped: false })); i.position.z = .044; scene.add(i) }
  /* fairy lights, wound along the top and sides */
  const P = []; for (let i = 0; i <= 26; i++) { const t = i / 26; P.push(t < .2 ? [-1.64 + Math.sin(i * 2) * .03, mix(-.55, 1.0, t / .2), .13] : [mix(-1.62, 1.62, (t - .2) / .8), 1.02 + (i % 4 === 2 ? -.12 : i % 2 ? -.04 : .035), .15 + (i % 3) * .015]) }
  const wc = curve(P); scene.add(shade(mesh(tube(wc, .0028, 300, 4), std({ color: 0xc79a5a, metalness: .8, roughness: .35 }))));
  const NB = 34; bulbs = new T.InstancedMesh(new T.SphereGeometry(.0105, 10, 8), new T.MeshBasicMaterial({ color: 0xffe2a8 }), NB); const gp = [], m4 = new T.Matrix4(); for (let i = 0; i < NB; i++) { const q = wc.getPointAt((i + .5) / NB); q.z += .012; q.y -= .008; m4.makeTranslation(q.x, q.y, q.z); bulbs.setMatrixAt(i, m4); gp.push(q.x, q.y, q.z + .03) } scene.add(bulbs);
  const gg = new T.BufferGeometry(); gg.setAttribute('position', new T.Float32BufferAttribute(gp, 3)); bulbG = new T.Points(gg, new T.ShaderMaterial({ uniforms: { uT, uN, s: { value: 1 }, m: { value: glowT } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexShader: 'uniform float uT,s,uN;varying float k;void main(){k=.6+.4*sin(uT*1.3+position.x*17.+position.y*11.);vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=s*(.2+uN*.16)/-p.z;}', fragmentShader: SS + 'uniform sampler2D m;uniform float uN;varying float k;void main(){gl_FragColor=vec4(vec3(1.,.66,.3)*texture2D(m,gl_PointCoord).r*k*(.38+uN*.5),1.);}' })); scene.add(bulbG);
  /* table with a real drawer */
  const wood = (x, y, c = 0xffffff, r = .48) => { const t = rep('oak', x, y); return std({ map: t, bumpMap: t, bumpScale: .8, roughness: r, color: c }) }, W1 = wood(.3, 1.3, 0xe3cbb2), W2 = wood(.3, .9, 0xd9bfa4);
  const tb = new T.Group(); tb.add(at(mesh(rbox(4.7, .065, 1.0, .02), W1), 0, -1.66, .5), at(mesh(rbox(4.5, .46, .04, .008), W2), 0, -1.92, .05));
  for (const s of [-1, 1]) { tb.add(at(mesh(rbox(.62, .46, .9, .012), W2), s * 1.93, -1.922, .5)); for (const z of [.12, .86]) { const l = lathe([[0, 0], [.028, 0], [.032, .1], [.045, .7], [.05, 1.1], [.035, 1.16], [.055, 1.2], [.055, 1.3], [0, 1.3]], 24); tb.add(at(mesh(l, W2), s * 2.1, -3.4, z)) } } scene.add(shade(tb)); { const a = soft(4.4, .9, .5, 1); at(a, 0, -2.1, .012); scene.add(a) }
  drawer = new T.Group(); const lin = rep('linenn', 16, 8), liner = std({ color: 0xeccfc8, normalMap: lin, normalScale: new T.Vector2(.5, .5), roughness: .95 }), D = 1.5, DW = 3.14;
  const put = (g, m, ...p) => { const o = at(mesh(g, m), ...p); drawer.add(o); return o };
  put(rbox(DW, .02, D, .004), W2, 0, -.2, -D / 2); const bed = put(new T.PlaneGeometry(DW - .06, D - .04), liner, 0, -.186, -D / 2, -Math.PI / 2); put(rbox(.035, .26, D, .008), W2, -DW / 2, -.075, -D / 2); put(rbox(.035, .26, D, .008), W2, DW / 2, -.075, -D / 2); put(rbox(DW, .26, .035, .008), W2, 0, -.075, -D + .01);
  put(rbox(DW + .06, .42, .045, .014), W1, 0, -.035, .02); { const f = put(sweep(DW - .1, .3, [[0, 0], [.008, .012], [.02, .014], [.03, .004], [.034, 0]]), W1, 0, -.035, .043) }
  const brass = std({ color: 0xd2a45c, metalness: 1, roughness: .28 }), pearl = new T.MeshPhysicalMaterial({ color: 0xf3cfc9, roughness: .18, clearcoat: 1, clearcoatRoughness: .1 });
  for (const x of [-.85, .85]) { put(lathe([[0, 0], [.05, 0], [.05, .008], [.02, .016], [.018, .04], [0, .04]], 28), brass, x, -.035, .042, Math.PI / 2); put(new T.SphereGeometry(.044, 28, 20), pearl, x, -.035, .11) }
  shade(drawer); drawer.position.set(0, -1.9, .955); tray = new T.Group(); drawer.add(tray); scene.add(tag(drawer, 'drawer')); bed.receiveShadow = true;
  /* on the table */
  const Y = -1.627, S = new T.Group(); scene.add(S); const sh0 = (x, z, a, b, o = .55) => { const q = soft(a, b, o); at(q, x, Y + .0015, z, -Math.PI / 2); S.add(q) };
  const bk = tag(new T.Group(), 'books'); let by = 0;[[.78, .085, .5, 0xc99a92, .05], [.72, .07, .47, 0xefe3d2, -.09], [.62, .06, .42, 0x9a7a5e, .12]].forEach(([a, b, c, col, rot], i) => { const g = new T.Group(), cl = std({ color: col, normalMap: rep('linenn', 5, 4), normalScale: new T.Vector2(.45, .45), roughness: .85 }); g.add(at(mesh(rbox(a, .008, c, .003), cl), 0, b / 2 - .004, 0), at(mesh(rbox(a, .008, c, .003), cl), 0, -b / 2 + .004, 0), at(mesh(rbox(a, b, .012, .005), cl), 0, 0, c / 2 - .004), at(mesh(rbox(a - .03, b - .016, c - .03, .002), std({ map: pages(), roughness: .95 })), 0, 0, -.004)); const t = at(mesh(new T.PlaneGeometry(a * .5, .012), brass), 0, 0, c / 2 + .0035); g.add(t); at(g, 0, by + b / 2, 0, 0, rot); by += b + .001; bk.add(g) }); at(bk, -.92, Y, .5); S.add(shade(bk)); sh0(-.92, .52, 1.15, .82, .7);
  const cd = tag(new T.Group(), 'candle'), glass = new T.MeshPhysicalMaterial({ color: 0xfff3ea, roughness: .08, transparent: true, opacity: .24, clearcoat: 1, side: T.DoubleSide, depthWrite: false }); const jar = mesh(lathe([[0, 0], [.098, 0], [.108, .02], [.108, .21], [.106, .24], [.1, .24], [.1, .03]], 40), glass); jar.renderOrder = 3; cd.add(jar, at(mesh(new T.CylinderGeometry(.099, .099, .13, 40), std({ color: 0xf7e6da, roughness: .5, emissive: 0xff9a55, emissiveIntensity: .12 })), 0, .075, 0), at(mesh(new T.CylinderGeometry(.003, .003, .045, 6), std({ color: 0x33231a })), 0, .16, 0)); { const l = mesh(new T.PlaneGeometry(.115, .08), std({ map: ctex(label()), roughness: .8 })); at(l, 0, .1, .1095); cd.add(l) } flame = new T.Mesh(new T.PlaneGeometry(.06, .115), new T.ShaderMaterial({ uniforms: { uT, on: { value: 1 } }, transparent: true, depthWrite: false, vertexShader: 'uniform float uT;varying vec2 v;void main(){v=uv;vec3 p=position;p.x+=sin(uT*7.)*.004*uv.y+sin(uT*13.)*.002*uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}', fragmentShader: SS + 'uniform float uT,on;varying vec2 v;void main(){vec2 p=vec2((v.x-.5)*2.,v.y);float w=.62*sqrt(max(0.,p.y))*pow(max(0.,1.-p.y),.75)*1.5;float a=ss(w,w*.35,abs(p.x));float f=.92+.08*sin(uT*11.);gl_FragColor=vec4(mix(vec3(1.,.5,.1),vec3(1.,.95,.72),ss(.8,.2,p.y))*f,a*on);}' })); flame.renderOrder = 4; at(flame, 0, .222, 0); cd.add(flame); { const g = new T.Sprite(new T.SpriteMaterial({ map: glowT, color: 0xff8a3a, transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity: .5, toneMapped: false })); g.scale.set(.75, .75, 1); g.position.set(0, .2, -.12); cd.add(g); flame.glow = g } at(cd, -.86, Y + by, .5); S.add(shade(cd)); jar.castShadow = false; flame.castShadow = false;
  const mug = tag(new T.Group(), 'mug'), cer = new T.MeshPhysicalMaterial({ color: 0xf4e9dc, roughness: .32, clearcoat: .5, clearcoatRoughness: .25 }); mug.add(mesh(lathe([[0, 0], [.075, 0], [.092, .015], [.105, .09], [.106, .19], [.103, .197], [.098, .19], [.095, .1], [.08, .03], [0, .025]], 44), cer), at(mesh(new T.TorusGeometry(.055, .013, 12, 30, Math.PI * 1.15), cer), .103, .1, 0, 0, 0, -Math.PI / 2 - .2), at(mesh(new T.CircleGeometry(.097, 40), std({ map: ctex(latte()), roughness: .35 })), 0, .168, 0, -Math.PI / 2), at(mesh(lathe([[0, 0], [.1, 0], [.17, .018], [.175, .026], [.1, .012], [0, .012]], 44), cer), 0, -.004, 0)); at(mug, .62, Y + .005, .6, 0, -.5); S.add(shade(mug)); sh0(.63, .62, .55, .5, .6);
  steam = mesh(new T.PlaneGeometry(.3, .55, 1, 12), new T.ShaderMaterial({ uniforms: { uT, uG }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, vertexShader: 'uniform float uT,uG;varying vec2 v;void main(){v=uv;vec3 p=position;p.x+=(sin(uT*.9+uv.y*4.)*.03+uG*.12*uv.y)*uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}', fragmentShader: SS + `uniform float uT;varying vec2 v;float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}void main(){float a=n(vec2(v.x*4.,v.y*3.-uT*.55))*.6+n(vec2(v.x*8.,v.y*6.-uT*.9))*.4;a=ss(.42,.85,a)*ss(.5,.12,abs(v.x-.5))*ss(0.,.15,v.y)*ss(1.,.3,v.y);gl_FragColor=vec4(vec3(1.,.93,.84)*a*.3,1.);}` })); at(steam, .62, Y + .46, .6); S.add(steam);
  /* vase of pampas */
  const vs = tag(new T.Group(), 'pampas'); vs.add(mesh(lathe([[0, 0], [.1, 0], [.17, .05], [.205, .17], [.18, .3], [.1, .39], [.068, .44], [.075, .49], [.085, .5], [.07, .49], [.055, .44], [0, .4]], 48), std({ color: 0xe6d2bf, roughness: .9, normalMap: rep('walln', 1.5, 1), normalScale: new T.Vector2(.6, .6) })));
  { const r = R(5), pl = new T.PlaneGeometry(.008, .13, 1, 3); pl.translate(0, .06, 0); { const p = pl.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / .12; p.setX(i, p.getX(i) * (1 - y * .8)); p.setZ(i, y * y * .02) } } const M = [], C = [], st = std({ color: 0xc9ab80, roughness: .8 }), up = new T.Vector3(0, 1, 0);
    [[-.32, 1.18, .1], [-.13, 1.42, -.05], [.1, 1.5, .08], [.3, 1.22, .02], [.02, 1.2, .2], [-.24, 1.0, .22]].forEach(([dx, h, dz]) => { const c = curve([[0, .3, 0], [dx * .15, .6, dz * .2], [dx * .5, h * .72, dz * .6], [dx * 1.05, h, dz]]); vs.add(mesh(tube(c, .0045, 24, 5), st)); for (let i = 0; i < 620; i++) { const u = .5 + .5 * Math.pow(r(), .85), p = c.getPointAt(Math.min(u, 1)), t = c.getTangentAt(Math.min(u, 1)), k = (u - .5) * 2, sp = .35 + .55 * (1 - k), d = new T.Vector3(r() - .5, r() - .5, r() - .5).cross(t).normalize().multiplyScalar(sp).add(t).normalize(), s = (.55 + Math.sin(k * Math.PI * .85 + .3) * .75) * (.8 + r() * .5); M.push(new T.Matrix4().compose(p, new T.Quaternion().setFromUnitVectors(up, d).multiply(new T.Quaternion().setFromAxisAngle(up, r() * 6.28)), new T.Vector3(1.3, s, 1))); C.push(new T.Color().setHSL(.085 + r() * .02, .38, .66 + r() * .16)) } });
    const pm = std({ side: T.DoubleSide, roughness: 1, emissive: 0x7a5a3c, emissiveIntensity: .22 }); pm.onBeforeCompile = sh => { Object.assign(sh.uniforms, { uT, uG, uW }); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT,uG,uW;').replace('#include <begin_vertex>', 'vec3 transformed=position;\n#ifdef USE_INSTANCING\nfloat ph=instanceMatrix[3].x*4.+instanceMatrix[3].y*5.;transformed.x+=uW*(.4+uG*2.)*sin(uT*1.9+ph)*position.y*.22;transformed.z+=uW*(.3+uG)*sin(uT*2.7+ph)*position.y*.2;\n#endif') };
    const im = new T.InstancedMesh(pl, pm, M.length); M.forEach((m, i) => { im.setMatrixAt(i, m); im.setColorAt(i, C[i]) }); im.frustumCulled = false; vs.add(im) }
  at(vs, 2.03, Y, .42); S.add(shade(vs)); sh0(2.03, .44, .8, .62, .65);
  /* lamp: tap it for the evening */
  const lp = tag(new T.Group(), 'lamp'); lp.add(mesh(lathe([[0, 0], [.13, 0], [.135, .018], [.05, .035], [.035, .07], [.07, .15], [.085, .22], [.06, .3], [.022, .36], [.018, .5], [0, .5]], 40), new T.MeshPhysicalMaterial({ color: 0xe9c3ba, roughness: .3, clearcoat: .6 }))); lampShade = std({ color: 0xf7ead9, side: T.DoubleSide, roughness: 1, normalMap: rep('linenn', 10, 3), normalScale: new T.Vector2(.5, .5), emissive: 0xffb870, emissiveIntensity: 0 }); lp.add(at(mesh(new T.CylinderGeometry(.17, .27, .34, 48, 1, true), lampShade), 0, .62, 0)); at(lp, -1.98, Y, .42); S.add(shade(lp)); sh0(-1.98, .44, .7, .55, .6);
  /* shelf above, home of the ivy pot */
  const sf = new T.Group(); sf.add(at(mesh(rbox(3.0, .06, .42, .012), W1), .1, 2.4, .22)); for (const x of [-1, 1.2]) sf.add(at(mesh(tube([[0, 0, 0], [0, -.16, .02], [0, -.1, .2], [0, -.02, .34]], .011, 24, 8), brass), x, 2.37, .02)); sf.add(at(mesh(lathe([[0, 0], [.12, 0], [.15, .1], [.17, .24], [.185, .26], [.18, .29], [.16, .28], [.15, .2], [0, .22]], 44), std({ color: 0xe9cfc2, roughness: .85, normalMap: rep('walln', 2, 1), normalScale: new T.Vector2(.5, .5) })), 1.2, 2.43, .24));
  let bx = -1.12;[[.07, .46, 0xd9b3a8], [.09, .52, 0xf0e4d4], [.06, .42, 0xa98a6d], [.08, .48, 0xe6cfc0], [.055, .44, 0xc58d84]].forEach(([a, h, c], i) => { sf.add(at(mesh(rbox(a, h, .3, .008), std({ color: c, roughness: .85, normalMap: rep('linenn', 3, 6), normalScale: new T.Vector2(.4, .4) })), bx + a / 2 + (i === 4 ? .05 : 0), 2.43 + h / 2, .22, 0, 0, i === 4 ? -.13 : 0)); bx += a + .003 }); sf.add(at(mesh(lathe([[0, 0], [.09, 0], [.13, .07], [.12, .16], [.05, .22], [.045, .27], [.055, .29], [.04, .28], [0, .24]], 40), cer), -.32, 2.43, .24), at(mesh(new T.SphereGeometry(.1, 32, 24), new T.MeshPhysicalMaterial({ color: 0xecc4bd, roughness: .25, clearcoat: 1 })), .2, 2.53, .24)); high = sf; low = new T.Group(); scene.add(shade(sf), low); low.keep = [tb, S];
  /* floor and rug */
  const fl = mesh(new T.PlaneGeometry(16, 8), std({ map: rep('floor', 3, 6), roughness: .55 })); at(fl, 0, -3.4, 4, -Math.PI / 2); fl.receiveShadow = true; scene.add(fl); const rug = at(mesh(new T.CylinderGeometry(2.1, 2.1, .03, 80), std({ color: 0xf1e2d4, normalMap: rep('linenn', 14, 14), roughness: 1 })), .2, -3.385, 1.9); rug.receiveShadow = true; scene.add(rug);
  { const g = new T.SphereGeometry(.62, 64, 40), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), a = Math.atan2(z, x), k = 1 + Math.pow(Math.abs(Math.sin(a * 6)), .5) * .045 * (1 - Math.pow(Math.abs(y) / .62, 3)); q.setXYZ(i, x * k, Math.sign(y) * Math.pow(Math.abs(y) / .62, .62) * .27, z * k) } g.computeVertexNormals(); scene.add(shade(at(mesh(g, std({ color: 0xdfb0a6, roughness: 1, normalMap: rep('linenn', 9, 4), normalScale: new T.Vector2(.9, .9) })), -.92, -3.1, 2.35))); const a = soft(1.9, 1.6, .6); at(a, -.88, -3.366, 2.4, -Math.PI / 2); scene.add(a) }
  { const c = document.createElement('canvas'), n = 256; c.width = c.height = n; const x = c.getContext('2d'); x.fillStyle = '#efe0d0'; x.fillRect(0, 0, n, n); for (let i = 0; i < n; i += 8) for (let j = 0; j < n; j += 8) { x.fillStyle = `rgba(120,80,55,${.05 + Math.random() * .16})`; x.fillRect(i + (j / 8 % 2) * 4, j, 5, 6) } const t = ctex(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(5, 5); rug.material = [std({ color: 0xe6d3c0 }), std({ map: t, bumpMap: t, bumpScale: 3, roughness: 1 }), std({ color: 0xe6d3c0 })] }
  [...scene.children].forEach(o => { if (low.keep.includes(o) || !o.isLight && o.position.y < -1.6) low.add(o) }); /* furniture that leaves in the board-only view */
  /* window with sheer curtains, seen on wide screens */
  const wn = new T.Group(); wn.add(at(mesh(new T.PlaneGeometry(1.7, 3.7), new T.MeshBasicMaterial({ map: tex.view, color: new T.Color(2.1, 1.9, 1.55) })), 0, 0, .012)); viewM = wn.children[0].material; const wf = trim; wn.add(mesh(sweep(1.9, 3.9, [[0, 0], [0, .1], [.02, .12], [.09, .12], [.11, .1], [.12, .02]]), wf)); wn.add(at(mesh(rbox(.05, 3.7, .06, .01), wf), 0, 0, .05)); for (const y of [-.62, .62]) wn.add(at(mesh(rbox(1.7, .04, .05, .01), wf), 0, y, .05)); at(wn, -3.55, .55, 0); shade(wn); scene.add(wn);
  const cm = new T.MeshPhysicalMaterial({ color: 0xfff6ea, roughness: 1, side: T.DoubleSide, transparent: true, opacity: .86, emissive: 0xffdcb0, emissiveIntensity: .28 }); curtM = cm; cm.onBeforeCompile = sh => { Object.assign(sh.uniforms, { uT, uG, uW }); sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nuniform float uT,uG,uW;float cz(vec2 q){float d=1.-q.y;return sin(q.x*52.+sin(q.y*3.+q.x*9.)*.7)*.045*(.6+d*.6)+sin(q.x*23.+1.)*.03+uW*(.5+uG*2.)*d*d*(sin(uT*.9+q.x*3.-d*2.)*.13+.1+sin(uT*2.1+q.x*7.-d*4.)*.035);}`).replace('#include <beginnormal_vertex>', 'float ex=.004;vec3 objectNormal=normalize(vec3(-(cz(uv+vec2(ex,0.))-cz(uv-vec2(ex,0.)))/(2.*ex*1.15),-(cz(uv+vec2(0.,.01))-cz(uv-vec2(0.,.01)))/(.02*4.9),1.));').replace('#include <begin_vertex>', 'vec3 transformed=position;transformed.z+=cz(uv);') };
  curtain = tag(new T.Group(), 'curtain'); for (const x of [-4.35, -2.72]) { const c = at(mesh(new T.PlaneGeometry(1.15, 5, 130, 34), cm), x, .2, .3); c.receiveShadow = true; curtain.add(c) } scene.add(curtain, shade(at(mesh(new T.CylinderGeometry(.022, .022, 3.4, 16), brass), -3.55, 2.72, .3, 0, 0, Math.PI / 2)));
  /* sun rays and dust */
  beams = mesh(new T.PlaneGeometry(13, 11), new T.ShaderMaterial({ uniforms: { uT, uN, uW }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexShader: 'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: SS + `uniform float uT,uN,uW;varying vec2 p;float h(float x){return fract(sin(x*91.7)*4375.5);}float n(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h(i),h(i+1.),f);}
 void main(){vec2 o=p-vec2(-4.2,4.4);float an=atan(-o.y,o.x),r=length(o);float a=an*9.;float s=n(a*1.7+uT*.03*uW)*.55+n(a*4.3-uT*.05*uW)*.3+n(a*9.+uT*.06*uW)*.15;s=ss(.36,.8,s);float m=ss(.36,.62,an)*ss(1.32,.9,an)*ss(.5,2.,r)*ss(9.,2.5,r);gl_FragColor=vec4(vec3(1.,.77,.5)*(s*.21+.035)*m*(1.-uN),1.);}` })); beams.position.z = 1.05; beams.renderOrder = 8; beams.raycast = () => { }; scene.add(beams);
  { const r = R(3), n = 260, a = new Float32Array(n * 3), s = new Float32Array(n * 2); for (let i = 0; i < n; i++) { a[i * 3] = (r() - .5) * 6.5; a[i * 3 + 1] = (r() - .5) * 6.6; a[i * 3 + 2] = .3 + r() * 2.6; s[i * 2] = r(); s[i * 2 + 1] = r() } const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(a, 3)); g.setAttribute('k', new T.BufferAttribute(s, 2));
    dust = new T.Points(g, new T.ShaderMaterial({ uniforms: { uT, uN, uG, uW, s: { value: 1 }, m: { value: glowT } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexShader: SS + `uniform float uT,s,uN,uG,uW;attribute vec2 k;varying float b;void main(){vec3 p=position;float t=uT*uW;p.x=mod(p.x+3.25+t*(.018+.03*k.x)+sin(t*.3+k.y*20.)*.16,6.5)-3.25;p.y=mod(p.y+3.3-t*.012*(k.y-.3)+cos(t*.23+k.x*30.)*.14,6.6)-3.3;p.z+=sin(t*.2+k.x*9.)*.2;float l=ss(1.9,.2,abs(p.y+p.x*.62-.25));b=(.12+l)*(.35+.65*pow(.5+.5*sin(t*(.5+k.x)+k.y*40.),2.))*(1.-uN*.75);vec4 q=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*q;gl_PointSize=s*(.012+.034*k.y*k.y*k.y*k.y+.012*k.x)/-q.z;}`, fragmentShader: SS + 'uniform sampler2D m;varying float b;void main(){gl_FragColor=vec4(vec3(1.,.83,.58)*texture2D(m,gl_PointCoord).r*b*1.1,1.);}' })); dust.frustumCulled = false; dust.renderOrder = 9; scene.add(dust) }
  /* a satin bow on the corner of the frame */
  const b = bow(0xe9b3b1, .42); at(b, -1.5, .985, .125, 0, 0, .12); scene.add(tag(b, 'bow')); cornerBow = b;
}
const FR = { oak: 0xe9d3bd, walnut: 0x8f6248, white: 0xfff3e4 }; let low, high, bare = 0, bareT = 0, hang; let wallM, frameM, viewM, curtM, cornerBow;
const pages = () => { const t = ctex(cv(64, 128, (x, w, h) => { x.fillStyle = '#f1e6d3'; x.fillRect(0, 0, w, h); for (let i = 0; i < h; i += 2) { x.fillStyle = `rgba(120,90,60,${.1 + Math.random() * .22})`; x.fillRect(0, i, w, 1) } })); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(1, 8); return t };
const label = () => cv(256, 180, (x, w, h) => { x.fillStyle = '#fbf4ea'; x.fillRect(0, 0, w, h); x.strokeStyle = '#b48b6a'; x.lineWidth = 3; x.strokeRect(12, 12, w - 24, h - 24); x.fillStyle = '#6b4a39'; x.textAlign = 'center'; x.font = '44px "Cormorant Garamond",serif'; x.fillText('golden', w / 2, 86); x.fillText('hour', w / 2, 130) });
const latte = () => cv(256, 256, (x, w) => { const g = x.createRadialGradient(128, 128, 20, 128, 128, 128); g.addColorStop(0, '#b67a4a'); g.addColorStop(.8, '#a0653a'); g.addColorStop(1, '#6f4022'); x.fillStyle = g; x.fillRect(0, 0, w, w); x.filter = 'blur(2px)'; x.strokeStyle = '#f3ddc0'; x.lineCap = 'round'; for (let i = 0; i < 6; i++) { x.lineWidth = 13 - i; x.beginPath(); const y = 70 + i * 21, s = 58 - i * 9; x.moveTo(128 - s, y); x.quadraticCurveTo(128, y + 34, 128 + s, y); x.stroke() } x.lineWidth = 4; x.beginPath(); x.moveTo(128, 60); x.lineTo(128, 206); x.stroke() });
const innerShade = () => ctex(cv(512, 320, (x, w, h) => { const g = (a, b, c, d, k) => { const q = x.createLinearGradient(a, b, c, d); q.addColorStop(0, `rgba(45,20,5,${k})`); q.addColorStop(1, 'rgba(45,20,5,0)'); x.fillStyle = q; x.fillRect(0, 0, w, h) }; g(0, 0, 0, 34, .55); g(0, 0, 30, 0, .5); g(0, h, 0, h - 18, .3); g(w, 0, w - 20, 0, .32) }));

/* ---------- ornaments ---------- */
/* a flat ribbon along a curve; width direction turns from a to b */
function ribbon(c, wid, dir, n = 46) {
  const P = [], V = [], I = [], k = 8; for (let i = 0; i <= n; i++) { const u = i / n, p = c.getPointAt(u), d = dir(u), w = wid(u); for (let j = 0; j <= k; j++) { const s = j / k - .5; const f = Math.sin(j * 1.9 + u * 7) * .006 * Math.min(1, w * 6); P.push(p.x + d.x * w * s, p.y + d.y * w * s, p.z + d.z * w * s + f); V.push(u, j / k) } }
  for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { const a = i * (k + 1) + j, b = a + k + 1; I.push(a, b, a + 1, a + 1, b, b + 1) } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(V, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
function bow(col, s) {
  const g = new T.Group(), m = new T.MeshPhysicalMaterial({ color: col, roughness: .42, side: T.DoubleSide, sheen: 1, sheenRoughness: .35, sheenColor: new T.Color(0xfff0ee) }), v = (x, y, z) => new T.Vector3(x, y, z).normalize(); g.tails = [];
  for (const k of [-1, 1]) {
    g.add(mesh(ribbon(curve([[0, 0, .03], [k * .16, .05, .13], [k * .36, .1, .15], [k * .47, .1, .07], [k * .36, .06, .015], [k * .15, .02, .012], [0, 0, .02]]), u => mix(.07, .3, Math.pow(Math.sin(Math.PI * clamp(u * 1.04 - .02, 0, 1)), .8)), u => v(-k * .18, 1, .12)), m));
    const t = new T.Group(); t.add(mesh(ribbon(curve([[0, 0, .02], [k * .06, -.14, .045], [k * .15, -.34, .02], [k * .17, -.56, .05], [k * .25, -.76, .035]]), u => mix(.06, .17, u), u => v(1, k * .35, .25 * Math.sin(u * 6))), m)); g.add(t); g.tails.push(t);
  }
  const kn = mesh(new T.SphereGeometry(.062, 24, 18), m); kn.scale.set(1, 1.15, .75); kn.position.z = .045; g.add(kn); g.scale.setScalar(s); return shade(g);
}
const shp = f => { const s = new T.Shape(); f(s); return s };
function wings(c1, c2, c3) { const g = new T.Group(), t = ctex(wing(c1, c2, c3)), m = std({ map: t, alphaTest: .5, side: T.DoubleSide, roughness: .75, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .12 }); g.wings = [-1, 1].map(k => { const p = new T.Group(), q = mesh(new T.PlaneGeometry(.5, .8), m); q.position.x = .25; if (k < 0) p.scale.x = -1; p.add(q); g.add(p); return p }); const b = mesh(new T.SphereGeometry(.03, 14, 12), std({ color: 0x5a4034 })); b.scale.set(.75, 6, .8); b.position.set(0, -.02, .015); g.add(b); g.position.z = .05; return g }
const ORN = {
  bow: ['فيونكة وردية', () => bow(0xe5a8ab, 1)], bowb: ['فيونكة كريمية', () => bow(0xf3e6d2, 1)],
  heart: ['قلب خزف', () => { const g = new T.ExtrudeGeometry(shp(s => { s.moveTo(0, -.36); s.bezierCurveTo(-.2, -.2, -.42, -.02, -.38, .2); s.bezierCurveTo(-.34, .4, -.1, .42, 0, .22); s.bezierCurveTo(.1, .42, .34, .4, .38, .2); s.bezierCurveTo(.42, -.02, .2, -.2, 0, -.36) }), { depth: .02, bevelEnabled: true, bevelThickness: .085, bevelSize: .075, bevelSegments: 12, curveSegments: 30 }); g.computeVertexNormals(); return at(mesh(g, new T.MeshPhysicalMaterial({ color: 0xdf9a9c, roughness: .22, clearcoat: 1, clearcoatRoughness: .08 })), 0, 0, .08) }],
  star: ['نجمة ذهبية', () => at(mesh(new T.ExtrudeGeometry(shp(s => { for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .18 : .43; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r) } }), { depth: .015, bevelEnabled: true, bevelThickness: .06, bevelSize: .04, bevelSegments: 5 }), std({ color: 0xdfb468, metalness: 1, roughness: .3 })), 0, 0, .06)],
  butter: ['فراشة ورق', () => wings('#f7dcd4', '#eeb9b4', '#c98a86')],
  disco: ['كرة ديسكو', () => { const g = new T.Group(), n = [], M = [], q = new T.Quaternion(); for (let i = 1; i < 18; i++) { const f = Math.PI * i / 18, c = Math.max(3, Math.round(34 * Math.sin(f))); for (let j = 0; j < c; j++) { const a = TAU * j / c, d = new T.Vector3(Math.sin(f) * Math.cos(a), Math.cos(f), Math.sin(f) * Math.sin(a)); const e = d.clone().add(new T.Vector3(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(.09)).normalize(); q.setFromUnitVectors(new T.Vector3(0, 0, 1), e); M.push(new T.Matrix4().compose(d.multiplyScalar(.36), q, new T.Vector3(1, 1, 1))) } } const im = new T.InstancedMesh(new T.PlaneGeometry(.063, .061), std({ color: 0xffffff, metalness: 1, roughness: .06, envMapIntensity: 2.4 }), M.length); M.forEach((m, i) => im.setMatrixAt(i, m)); im.frustumCulled = false; const s = new T.Group(); s.add(mesh(new T.SphereGeometry(.355, 32, 24), std({ color: 0x9b8f86, metalness: .6, roughness: .5 })), im); g.spin = s; g.add(s, at(mesh(new T.CylinderGeometry(.05, .06, .06, 20), std({ color: 0xd2a45c, metalness: 1, roughness: .3 })), 0, .385, 0), mesh(tube([[0, .4, 0], [0, .5, -.1]], .006, 6, 5), std({ color: 0xc9a06a }))); g.position.z = .4; return g }],
  flower: ['وردة مجففة', () => { const g = new T.Group(), pm = std({ color: 0xf5e4d6, roughness: .9, side: T.DoubleSide }), st = std({ color: 0x9b8b5a, roughness: .8 }); const pt = new T.SphereGeometry(.1, 14, 10); pt.scale(.42, 1, .14); pt.translate(0, .125, 0);[[0, .22, 1, 0], [-.2, .02, .72, .5], [.19, -.02, .66, -.45]].forEach(([x, y, s, rz]) => { const f = new T.Group(); for (let l = 0; l < 2; l++) for (let i = 0; i < 13; i++) f.add(at(mesh(pt, pm), 0, 0, l * .012, .3 + l * .22, 0, i * TAU / 13 + l * .24)); const c = mesh(new T.SphereGeometry(.05, 18, 14), std({ color: 0xc08a3c, roughness: 1 })); c.scale.z = .6; c.position.z = .03; f.add(c); f.scale.setScalar(s); at(f, x, y, .06, 0, 0, rz); g.add(f, mesh(tube([[x, y, .035], [x * .6, y - .25, .03], [0, -.5, .02]], .008, 16, 6), st)) }); return g }],
};
const wing = (c1, c2, c3) => cv(320, 512, (x, w, h) => { const up = new Path2D('M4 250C20 120 130 10 250 14 330 22 320 130 250 200 190 250 90 262 4 262Z'), lo = new Path2D('M4 256C90 258 190 268 220 330 246 400 190 500 130 490 70 474 20 350 4 256Z'); const g = x.createLinearGradient(0, 260, 280, 40); g.addColorStop(0, c1); g.addColorStop(.6, c2); g.addColorStop(1, c3); x.fillStyle = g; x.fill(up); x.fill(lo); for (const p of [up, lo]) { x.save(); x.clip(p); x.strokeStyle = '#9c6560'; x.lineWidth = 3; for (let i = 0; i < 9; i++) { x.beginPath(); x.moveTo(4, 256); const a = p === up ? -1.35 + i * .16 : .1 + i * .17; x.quadraticCurveTo(4 + Math.cos(a) * 150, 256 + Math.sin(a) * 140, 4 + Math.cos(a) * 380, 256 + Math.sin(a) * 340); x.stroke() } x.lineWidth = 16; x.strokeStyle = '#8f5a55'; x.stroke(p); x.fillStyle = '#fff3ea'; x.restore() } });

/* ---------- pins ---------- */
let PM; const pinMat = () => PM ||= { gold: std({ color: 0xd9a95f, metalness: 1, roughness: .25 }), rose: std({ color: 0xe6a99b, metalness: 1, roughness: .3 }), pearl: new T.MeshPhysicalMaterial({ color: 0xf8ece4, roughness: .16, clearcoat: 1, sheen: 1, sheenColor: new T.Color(0xffd9e0) }) }; let clipG, pinG;
function fixings(kind, w, h) {
  const g = new T.Group(), P = pinMat(); pinG ||= lathe([[0, 0], [.007, 0], [.007, .012], [.03, .018], [.034, .026], [.026, .036], [0, .041]], 26);
  const pin = (x, y, m) => { const o = at(mesh(pinG, m), x, y, .004, Math.PI / 2 - .12, 0, .1); g.add(o) };
  if (kind === 'pin') { pin(0, h / 2 - (h < .45 ? .016 : .03), P.gold); if (h < .45) g.children[0].scale.setScalar(.78) } if (kind === 'four') for (const a of [-1, 1]) for (const b of [-1, 1]) pin(a * (w / 2 - .03), b * (h / 2 - .03), P.pearl);
  if (kind === 'clip') { if (!clipG) { const s = shp(q => { q.moveTo(-.022, 0); q.lineTo(.022, 0); q.lineTo(.006, .085); q.lineTo(-.006, .085) }); clipG = new T.ExtrudeGeometry(s, { depth: .13, bevelEnabled: true, bevelSize: .004, bevelThickness: .004, bevelSegments: 3 }); clipG.translate(0, 0, -.065); clipG.rotateY(Math.PI / 2); clipG.rotateX(Math.PI) } g.add(at(mesh(clipG, P.rose), 0, h / 2 + .03, .016)); for (const s of [-1, 1]) g.add(mesh(tube([[s * .045, h / 2 + .02, .036], [s * .046, h / 2 + .055, .043], [s * .032, h / 2 + .095, .046], [s * .012, h / 2 + .09, .046], [s * .012, h / 2 + .05, .043], [s * .014, h / 2 + .02, .036]], .0042, 26, 7), P.gold)) }
  if (kind === 'tape') { const t = mesh(new T.PlaneGeometry(Math.min(.24, w * .55), .062, 8, 1), std({ map: ctex(washi()), transparent: true, opacity: .88, roughness: .8 })); const p = t.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.abs(Math.sin(p.getX(i) * 40)) * .002); at(t, 0, h / 2, .012, 0, 0, -.05); g.add(t) }
  return shade(g);
}
const washi = () => cv(256, 66, (x, w, h) => { x.fillStyle = '#eecbc3'; x.beginPath(); x.moveTo(0, 0); for (let i = 0; i <= 6; i++) x.lineTo(i % 2 ? 7 : 0, h * i / 6); for (let i = 6; i >= 0; i--) x.lineTo(w - (i % 2 ? 7 : 0), h * i / 6); x.fill(); x.globalCompositeOperation = 'source-atop'; x.fillStyle = '#ffffff66'; for (let i = -40; i < w; i += 26) { x.beginPath(); x.moveTo(i, h); x.lineTo(i + 40, 0); x.lineTo(i + 50, 0); x.lineTo(i + 10, h); x.fill() } });

/* ---------- things on the board ---------- */
const live = new Map(), trayM = new Map(); let picker = null, paperBase;
/* opts: {canvas, w, h, alpha, gloss} from app.js */
function sheet(o, seed) {
  const t = ctex(o.canvas), w = o.w / U, h = o.h / U, uC = { value: new T.Vector4(o.stiff ? .55 : 1, o.stiff ? .7 : 1, seed * 6.28, seed > .5 ? 1 : -1) }, uS = { value: new T.Vector2(w, h) };
  const m = std({ map: t, color: o.gloss ? 0xd2cdc8 : 0xe6e0da, roughness: o.gloss ? .5 : .88, normalMap: tex.papern, normalScale: new T.Vector2(o.gloss ? .06 : .3, o.gloss ? .06 : .3), side: T.DoubleSide, alphaTest: o.alpha ? .5 : 0 }), p = mesh(new T.PlaneGeometry(w, h, 14, 14), m); p.customDepthMaterial = bendy(m, uC, uS); p.castShadow = p.receiveShadow = true; p.uC = uC; return p;
}
const hash = s => { let h = 7; for (const c of String(s)) h = Math.imul(h, 31) + c.charCodeAt(0) | 0; return (h >>> 0) % 997 / 997 };
function freeG(g) { g.traverse(o => { if (o.isMesh && o.customDepthMaterial) { o.geometry.dispose(); o.material.map?.dispose(); o.material.dispose(); o.customDepthMaterial.dispose() } }) }
let rank = [];
function paint(i, o) {
  let q = live.get(i.id); const old = q; if (q) { scene.remove(q.root); freeG(q.root) }
  const root = new T.Group(), sw = new T.Group(), body = new T.Group(); root.add(sw); sw.add(body); q = { id: i.id, i, root, sw, body, w: o.w / U, h: o.h / U, a: old?.a || 0, v: old?.v || 0, lift: old?.lift || 0, liftT: old?.liftT || 0, k: old?.k ?? 1, kT: 1, hash: hash(i.id) };
  sw.position.y = q.h / 2; body.position.y = -q.h / 2;
  if (i.t === 'sticker') { const m = (ORN[i.k] || ORN.heart)[1](); q.orn = m; const b = new T.Group(); b.add(m); b.scale.setScalar(q.w); body.add(shade(b)); const hit = mesh(new T.PlaneGeometry(q.w, q.h), new T.MeshBasicMaterial({ visible: false })); hit.position.z = .05; body.add(hit) }
  else { q.paper = sheet(o, q.hash); body.add(q.paper); const ao = soft(q.w * 1.2, q.h * 1.2, .42, 1); at(ao, .008, -.018, -.004); q.ao = ao; body.add(ao); q.fix = fixings(i.pin || 'clip', q.w, q.h); body.add(q.fix) }
  q.mats = []; body.traverse(m => { m.userData.id = i.id; if (m.material?.isMeshStandardMaterial) { m.material.userData.e ??= m.material.envMapIntensity; q.mats.push(m.material) } }); live.set(i.id, q); scene.add(root); place(i); return q;
}
/* papers stack: whatever lies under another sheet is pressed flat, and the upper one rests on it */
function order() {
  rank = [...live.values()].sort((a, b) => (a.i.z || 0) - (b.i.z || 0)); rank.forEach(q => { q.press = 0; q.base = .049 });
  rank.forEach((q, n) => { for (let k = 0; k < n; k++) { const u = rank[k]; if (Math.abs(toX(q.i.x) - toX(u.i.x)) < (q.w + u.w) * .47 && Math.abs(toY(q.i.y) - toY(u.i.y)) < (q.h + u.h) * .47) { u.press = 1; q.base = Math.max(q.base, u.base + (u.orn ? .05 : .012 + u.h * .012)) } } q.base = Math.min(q.base, .3) });
}
function place(i) { const q = live.get(i.id); if (!q) return; q.i = i; order(); q.root.position.set(toX(i.x), toY(i.y), q.base + q.lift); q.root.rotation.z = -(i.r || 0) }
function drop(id) { const q = live.get(id); if (!q) return; live.delete(id); scene.remove(q.root); freeG(q.root); order() }
function carry(id, x, y, dx = 0, dy = 0) {
  const q = live.get(id), b = toBoard(x - dx, y - dy, .1); if (!q || !b) return null; const t = clamp((-1.02 - b.Y) / .5, 0, 1), z = mix(.24, 2.15, t * t * (3 - 2 * t)); cast(x - dx, y - dy); pl.set(new T.Vector3(0, 0, 1), -z); const p = ray.ray.intersectPlane(pl, v3); if (!p) return null;
  const s = (cam.position.z - z) / (cam.position.z - .1); q.free = { x: p.x, y: p.y, z, s }; q.liftT = 0; return b;
}
const settle = id => { const q = live.get(id); if (q) { q.free = null; place(q.i) } };
const swing = (id, v) => { const q = live.get(id); if (q && !CALM) q.v = clamp(q.v + v, -7, 7) };
function land(i, kick) { const q = live.get(i.id); if (!q) return; if (CALM) return; q.lift = .34; q.liftT = 0; q.land = 0; q.kick = kick || 1; if (q.fix) q.fix.visible = false; q.k = 1.08 }
function lift(id, on) { const q = live.get(id); if (q) q.liftT = on ? .2 : 0 }
/* a thing leaving the board: it falls, or slides away into the drawer */
const flying = []; function leave(id, how) { const q = live.get(id); if (!q) return; live.delete(id); order(); if (CALM) { scene.remove(q.root); return } flying.push({ q, how, t: 0, x: q.root.position.x, y: q.root.position.y, r: q.root.rotation.z, d: q.hash > .5 ? 1 : -1 }) }

/* ---------- the drawer ---------- */
let open = 0, openT = 0; const TRAY = { w: 2.98, d: 1.4 };
function trayPut(key, o, p, born) {
  let q = trayM.get(key); if (!q) { const m = sheet({ ...o, stiff: 1 }, hash(key)); m.uC.value.y = .12; const g = new T.Group(); g.add(m); m.rotation.x = -Math.PI / 2; q = { key, g, m, w: o.w / U, h: o.h / U, x: 0, z: -.6, r: 0, y: 0, d: 0 }; m.userData.tray = key; m.userData.hot = null; tray.add(g); trayM.set(key, q); if (born) { q.x = (hash(key) - .5) * .5; q.z = -TRAY.d + .2; q.r = 0; g.position.set(q.x, -.1, q.z) } }
  q.to = p; q.wait = p.wait || 0;
}
function trayDrop(key) { const q = trayM.get(key); if (q) { tray.remove(q.g); freeG(q.g); trayM.delete(key) } }

/* ---------- camera ---------- */
const view = { cx: 0, cy: 0, w: 3.6, h: 3, top: 0, bot: 0 }, cur = { cx: 0, cy: 2.2, d: 7, yaw: -.2, pit: .12, off: 0 }, aim = { yaw: 0, pit: 0, zoom: 1, px: 0, py: 0 }, ptr = { x: 0, y: 0 }; let still = 0;
function goal() {
  const asp = W / H, tn = Math.tan(cam.fov * Math.PI / 360), use = Math.max(.35, 1 - (view.top + view.bot) / H), d = Math.max(view.h / 2 / tn / use, view.w / 2 / (tn * asp)) / aim.zoom;
  return { cx: view.cx + aim.px, cy: view.cy + aim.py, d: d + .12, yaw: aim.yaw, pit: aim.pit + view.pit, off: (view.bot - view.top) / 2 };
}
function setView(o) { Object.assign(view, o) }
function aimCam(k) {
  const g = goal(); for (const n in g) cur[n] += (g[n] - cur[n]) * k; const m = CALM ? 0 : still ? 0 : 1; ptr.sx = (ptr.sx || 0) + ((ptr.x + Math.sin(uT.value * .21) * .35) * m - (ptr.sx || 0)) * k * .5; ptr.sy = (ptr.sy || 0) + ((ptr.y + Math.cos(uT.value * .17) * .3) * m - (ptr.sy || 0)) * k * .5;
  const y = cur.yaw + ptr.sx * .035, p = cur.pit + ptr.sy * .02; cam.position.set(cur.cx + Math.sin(y) * Math.cos(p) * cur.d, cur.cy + Math.sin(p) * cur.d, Math.cos(y) * Math.cos(p) * cur.d + .1); cam.lookAt(cur.cx, cur.cy, .1); cam.setViewOffset(W, H, 0, cur.off, W, H); cam.updateMatrixWorld();
}
const ray = new T.Raycaster(), v2 = new T.Vector2(), pl = new T.Plane(), v3 = new T.Vector3();
const cast = (x, y) => { const b = ren.domElement.getBoundingClientRect(); v2.set((x - b.left) / b.width * 2 - 1, -((y - b.top) / b.height * 2 - 1)); ray.setFromCamera(v2, cam); return ray };
function toBoard(x, y, z = .06) { cast(x, y); pl.set(new T.Vector3(0, 0, 1), -z); const p = ray.ray.intersectPlane(pl, v3); return p ? { x: frX(p.x), y: frY(p.y), X: p.x, Y: p.y } : null }
function toTray(x, y) { cast(x, y); drawer.updateMatrixWorld(); const n = new T.Vector3(0, 1, 0).transformDirection(drawer.matrixWorld), o = new T.Vector3(0, -.17, 0).applyMatrix4(drawer.matrixWorld); pl.setFromNormalAndCoplanarPoint(n, o); const p = ray.ray.intersectPlane(pl, v3); if (!p) return null; const l = drawer.worldToLocal(p.clone()); return { x: l.x, z: l.z, in: Math.abs(l.x) < 1.56 && l.z < .1 && l.z > -1.52 } }
function pick(x, y) {
  cast(x, y); const L = ray.intersectObjects([...[...live.values()].map(q => q.body), ...(open > .5 ? [tray] : []), ...hot], true).filter(h => h.object.isMesh && !h.object.isInstancedMesh && !(h.object.material.isMeshBasicMaterial && h.object.material.map === rectT)); const h = L[0], u = h?.object.userData;
  const b = toBoard(x, y, .14); if (ivy && b && (!h || h.point.z < .3)) { let m = 9; ivy.leaves.forEach(p => { m = Math.min(m, Math.hypot(p.x - b.X, p.y - .07 - b.Y)) }); if (m < .075 && !(u?.id)) return { kind: 'ivy', X: b.X, Y: b.Y } }
  if (!h) return null; return u.id ? { kind: 'item', id: u.id } : u.tray ? { kind: 'tray', key: u.tray } : hotOf(h.object) ? { kind: hotOf(h.object) } : null;
}
function corner(id) { const q = live.get(id); if (!q) return null; q.body.updateWorldMatrix(true, false); const f = (x, y) => { v3.set(x, y, .03).applyMatrix4(q.body.matrixWorld).project(cam); return { x: (v3.x + 1) / 2 * W, y: (1 - v3.y) / 2 * H } }; return { c: f(0, 0), br: f(q.w / 2 + .03, -q.h / 2 - .03) } }

/* selection glow */
let halo; function select(id) { halo.id = id || null }
/* falling leaves, puffs */
const fall = []; function leafFall(X, Y) { if (CALM || fall.length > 12) return; const m = mesh(ivyG, leafS); m.scale.setScalar(.6 + Math.random() * .4); m.position.set(X, Y, .3); m.castShadow = true; scene.add(m); fall.push({ m, t: 0, x: X, y: Y, s: Math.random() * 6 }) } let leafS;
const gust = v => { if (!CALM) uG.value = Math.min(1.4, uG.value + v) };
let night = 0, nightT = 0, candle = 1, puff = 0;
function poke(k) {
  if (k === 'candle') { candle = candle ? 0 : 1 } else if (k === 'mug') puff = 1; else if (k === 'curtain' || k === 'pampas') gust(.9); else if (k === 'bow') cornerBow.w = 1; else if (k === 'books') { gust(.3) }
}

/* ---------- loop ---------- */
let frame = null, last = 0, slow = 0, fr = 0, ready = false; const tail = (b, t, k) => b.tails?.forEach((s, i) => { s.rotation.z = (i ? 1 : -1) * .02 + uW.value * Math.sin(t * 1.6 + i * 1.3 + k) * (.05 + uG.value * .2); s.rotation.x = uW.value * (-.06 + Math.sin(t * 2.1 + i + k) * (.05 + uG.value * .2)) });
function step(now) {
  requestAnimationFrame(step); if (document.hidden) { last = now; return } const raw = now - last, dt = Math.min(.04, raw / 1000 || .016); last = now; tickAll(dt); render(); frame && frame();
  if (ready && raw < 400) { slow = slow * .95 + raw * .05; if (++fr > 90 && slow > 30 && dprCap > 1) { dprCap = Math.max(1, dprCap - .35); if (dprCap < 1.4) sun.shadow.mapSize.set(1024, 1024), sun.shadow.map?.dispose(), sun.shadow.map = null; resize(); fr = 0; slow = 16 } }
}
function render() { ren.setRenderTarget(cookie); ren.render(ckScene, ckCam); ren.setRenderTarget(null); ren.render(scene, cam) }
function tickAll(dt) {
  uT.value += dt; const t = uT.value; uG.value *= Math.exp(-dt * 1.1); if (!CALM && Math.random() < dt * .09) uG.value = Math.max(uG.value, .35 + Math.random() * .3);
  night += (nightT - night) * (1 - Math.exp(-dt * 2.2)); uN.value = night; const n = night, breathe = CALM ? 0 : Math.sin(t * .13) * .05;
  sun.intensity = mix(7.6 + breathe * 5, .5, n); sun.color.setRGB(mix(1, .42, n), mix(.74, .55, n), mix(.45, 1, n)); hemi.intensity = mix(.4, .2, n); fill.intensity = mix(.22, .03, n); scene.environmentIntensity = 1; envs.forEach(m => { m.envMapIntensity = (m.userData.e ||= m.envMapIntensity || 1) * mix(.47, .19, n) });
  const fl = CALM ? 1 : .86 + Math.sin(t * 11) * .05 + Math.sin(t * 7.3) * .06 + Math.sin(t * 23) * .03; flame.on = (flame.on ?? 1) + (candle - (flame.on ?? 1)) * Math.min(1, dt * 7); flame.material.uniforms.on.value = flame.on; flame.glow.material.opacity = flame.on * fl * mix(.16, .3, n); candL.intensity = flame.on * fl * mix(.25, .8, n); lampL.intensity = n * 5.2; lampShade.emissiveIntensity = n * 1.5; viewM.color.setRGB(mix(2.1, .1, n), mix(1.85, .14, n), mix(1.45, .3, n)); curtM.emissiveIntensity = mix(.3, .02, n); bulbs.material.color.setRGB(mix(1.3, 2.6, n), mix(1., 1.9, n), mix(.62, 1, n));
  bare += (bareT - bare) * (1 - Math.exp(-dt * (ready ? 3.2 : 60))); { const e = bare * bare * (3 - 2 * bare); low.position.y = -4.6 * e; high.position.y = 3.2 * e; low.visible = high.visible = e < .995; if (hang) { hang.position.y = 3.2 * e; hang.visible = low.visible } }
  puff *= Math.exp(-dt * .8); steam.scale.set(1 + puff * .6, 1 + puff * .7, 1);
  open += (openT - open) * (1 - Math.exp(-dt * 6.5)); const o = open, e = o * o * (3 - 2 * o); drawer.position.set(0, mix(-1.9, -2.72, e), mix(.955, 1.62, e) + Math.sin(e * Math.PI) * .45); drawer.rotation.x = e * .98; tray.visible = o > .02;
  trayM.forEach(q => { q.g.visible = !q.held; if (q.wait > 0) { q.wait -= dt; return } const k = 1 - Math.exp(-dt * 8), p = q.to; q.x += (p.x - q.x) * k; q.z += (p.z - q.z) * k; q.r += (p.r - q.r) * k; q.d += ((q.over ? .09 : 0) - q.d) * k; const far = Math.hypot(p.x - q.x, p.z - q.z); q.g.position.set(q.x, -.18 + p.n * .0042 + far * .22 + q.d, q.z); q.g.rotation.y = q.r });
  const E = mix(.47, .19, n); trayM.forEach(q => q.m.material.envMapIntensity = E);
  live.forEach(q => {
    q.mats.forEach(m => m.envMapIntensity = m.userData.e * E);
    q.v += (-q.a * 88 - q.v * 3.1) * dt; q.a += q.v * dt; q.a = clamp(q.a, -.5, .5); const idle = q.paper && !CALM ? Math.sin(t * 1.1 + q.hash * 20) * .006 * (1 + uG.value * 3) : 0; q.sw.rotation.z = q.a + idle; q.sw.rotation.x = -Math.abs(q.a) * .1 - (q.lift > .02 ? q.lift * .35 : 0);
    if (q.land != null) { q.land += dt; q.lift = q.land < .17 ? .34 * (1 - Math.pow(q.land / .17, 2)) : 0; if (q.fix) { const s = clamp((q.land - .2) / .16, 0, 1); q.fix.visible = s > 0; q.fix.position.set(0, (1 - s) * .16, (1 - s) * .3); q.fix.scale.setScalar(1 + (1 - s) * .5) } if (q.land > .37) { q.land = null; q.v += Math.sign(q.kick) * 2.5; gust(.35); if (q.fix) { q.fix.position.set(0, 0, 0); q.fix.scale.setScalar(1); q.fix.visible = true } } } else q.lift += (q.liftT - q.lift) * (1 - Math.exp(-dt * 14));
    if (q.paper) { const c = q.paper.uC.value, e = 1 - Math.exp(-dt * 6), f = q.press && !q.free; c.x += ((f ? .1 : 1) - c.x) * e; c.y += ((f ? .12 : 1) - c.y) * e }
    q.k += (q.kT - q.k) * (1 - Math.exp(-dt * 12)); if (q.free) { const k = 1 - Math.exp(-dt * 26); q.root.position.x += (q.free.x - q.root.position.x) * k; q.root.position.y += (q.free.y - q.root.position.y) * k; q.fz = (q.fz ?? q.base) + (q.free.z - (q.fz ?? q.base)) * k; q.root.position.z = q.fz; q.root.scale.setScalar(q.k * q.free.s); if (q.ao) q.ao.visible = false } else { q.fz = null; q.root.scale.setScalar(q.k); q.root.position.z = q.base + q.lift; if (q.ao) { q.ao.visible = true; q.ao.material.opacity = .42 * clamp(1 - q.lift * 6, 0, 1) } }
    const m = q.orn; if (m) { if (m.tails) tail(m, t, q.hash * 9); if (m.spin) m.spin.rotation.y += dt * .35 * uW.value + Math.abs(q.v) * dt; if (m.wings) { const f = CALM ? .5 : .55 + Math.sin(t * (1.5 + Math.abs(q.v) * 4) + q.hash * 9) * .38 * (.5 + uG.value * .5 + .5); m.wings.forEach((w, i) => w.rotation.y = (i ? -1 : 1) * f) } }
  });
  for (let i = flying.length; i--;) { const f = flying[i]; f.t += dt; const u = f.t, p = f.q.root.position; if (f.how === 'drawer') { const s = Math.min(1, u / .5), e = s * s; p.set(mix(f.x, 0, e), mix(f.y, openT ? -2.1 : -1.9, e), mix(.35, 1.2, e)); f.q.root.scale.setScalar(1 - s * .75) } else { p.set(f.x + f.d * u * .35, f.y + .5 * u - 5.5 * u * u, .15 + u * .9); f.q.root.rotation.z = f.r - f.d * u * 1.4; f.q.root.rotation.x = -u * 1.5 } if (u > (f.how === 'drawer' ? .5 : 1.1)) { scene.remove(f.q.root); freeG(f.q.root); flying.splice(i, 1) } }
  for (let i = fall.length; i--;) { const f = fall[i]; f.t += dt; f.m.position.set(f.x + Math.sin(f.t * 2.1 + f.s) * .18 + f.t * .07, f.y - f.t * .5, .3 + f.t * .12); f.m.rotation.set(Math.sin(f.t * 2.6 + f.s) * .9, f.t * 1.3, Math.cos(f.t * 2.1) * .9); if (f.t > 6.5) { scene.remove(f.m); fall.splice(i, 1) } } if (ivy && !CALM && Math.random() < dt * .05) { const l = ivy.leaves[Math.random() * ivy.leaves.length | 0]; leafFall(l.x, l.y) }
  cornerBow.w = (cornerBow.w || 0) * Math.exp(-dt * 2); cornerBow.rotation.z = .12 + Math.sin(t * 9) * .12 * cornerBow.w; tail(cornerBow, t, 0);
  const s = live.get(halo.id); halo.visible = !!s; if (s) { s.body.updateWorldMatrix(true, false); halo.matrix.copy(s.body.matrixWorld).multiply(new T.Matrix4().makeTranslation(0, 0, -.003)).scale(new T.Vector3(s.w + .09, s.h + .09, 1)); halo.material.opacity = .75 + Math.sin(t * 3) * .15 }
  aimCam(1 - Math.exp(-dt * (ready ? 5 : 2.2)));
}
function resize() { const c = ren.domElement, p = c.parentNode; W = p.clientWidth || 1; H = p.clientHeight || 1; ren.setPixelRatio(Math.min(devicePixelRatio || 1, dprCap)); ren.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); const k = H * ren.getPixelRatio() / (2 * Math.tan(cam.fov * Math.PI / 360)); dust.material.uniforms.s.value = k; bulbG.material.uniforms.s.value = k }
const envs = [];
async function init(canvas, base, prog) {
  ren = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); ren.toneMapping = T.ACESFilmicToneMapping; ren.toneMappingExposure = .96; ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap;
  scene = new T.Scene(); scene.background = new T.Color(0xd9c4aa); cam = new T.PerspectiveCamera(27, 1, .5, 40);
  const L = new T.TextureLoader(), srgb = ['cork', 'oak', 'floor', 'leaf', 'paper', 'env', 'view'], names = [...srgb, 'corkn', 'linenn', 'walln', 'papern', 'tree']; let n = 0;
  await Promise.all(names.map(k => L.loadAsync(base + k + '.jpg').then(t => { if (srgb.includes(k)) t.colorSpace = T.SRGBColorSpace; t.anisotropy = Math.min(8, ren.capabilities.getMaxAnisotropy()); t.wrapS = t.wrapT = T.RepeatWrapping; tex[k] = t; prog(++n / names.length) })));
  blobT = ctex(cv(128, 128, x => { const g = x.createRadialGradient(64, 64, 6, 64, 64, 63); g.addColorStop(0, '#ffff'); g.addColorStop(.45, '#fff9'); g.addColorStop(1, '#fff0'); x.fillStyle = g; x.fillRect(0, 0, 128, 128) }), 0); rectT = ctex(cv(128, 128, x => { x.filter = 'blur(7px)'; x.fillStyle = '#fff'; x.fillRect(16, 16, 96, 96) }), 0); glowT = ctex(cv(64, 64, x => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(.18, '#aaa'); g.addColorStop(.5, '#2b2b2b'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, 64, 64) }), 0);
  tex.env.mapping = T.EquirectangularReflectionMapping; const pm = new T.PMREMGenerator(ren); scene.environment = pm.fromEquirectangular(tex.env).texture; pm.dispose();
  ivyG = leafGeo(); leafM = std({ map: tex.leaf, roughness: .48, side: T.DoubleSide, emissive: 0x9fb65a, emissiveMap: tex.leaf, emissiveIntensity: .1 }); leafM.onBeforeCompile = LEAFSH; leafS = std({ map: tex.leaf, roughness: .5, side: T.DoubleSide });
  buildLight(); buildRoom(); buildIvy('full');
  halo = mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: rectT, color: 0xfff3dc, transparent: true, depthWrite: false, toneMapped: false })); halo.matrixAutoUpdate = false; halo.visible = false; halo.raycast = () => { }; scene.add(halo);
  scene.traverse(o => { if (o.isMesh) [].concat(o.material).forEach(m => { if (m.isMeshStandardMaterial && !envs.includes(m)) envs.push(m) }) });
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { ptr.x = e.clientX / innerWidth * 2 - 1; ptr.y = -(e.clientY / innerHeight * 2 - 1) } }); resize(); new ResizeObserver(resize).observe(canvas.parentNode); Object.assign(cur, { cx: -.5, cy: 1.1, d: 6, yaw: -.32, pit: .1 }); last = performance.now(); requestAnimationFrame(step);
}
/* a still of the board for saving */
function snapshot(w, h) { const k = { W, H, r: ren.getPixelRatio(), v: { ...view }, c: { ...cur }, a: { ...aim } }; const hv = halo.visible; halo.id = null; ren.setPixelRatio(1); ren.setSize(w, h, false); W = w; H = h; cam.aspect = w / h; cam.updateProjectionMatrix(); Object.assign(view, { cx: 0, cy: -.02, w: 3.75, h: 2.62, top: 0, bot: 0, pit: 0 }); Object.assign(aim, { yaw: 0, pit: 0, zoom: 1, px: 0, py: 0 }); ptr.sx = ptr.sy = 0; const m = still; still = 1; aimCam(1); render(); const p = new Promise(r => ren.domElement.toBlob(r, 'image/jpeg', .93)); still = m; Object.assign(view, k.v); Object.assign(cur, k.c); Object.assign(aim, k.a); resize(); aimCam(0); render(); return p }
/* pictures of the ornaments for the picker */
function thumbs(px = 160) { const s = new T.Scene(), c = new T.PerspectiveCamera(24, 1, .1, 20), l = new T.DirectionalLight(0xffdfb8, 2.1); l.position.set(-2, 2.5, 3); s.add(l, new T.HemisphereLight(0xffffff, 0xe5c7b5, .35)); s.environment = scene.environment; s.background = new T.Color(0xf4e8db); c.position.set(.35, .15, 3.1); c.lookAt(0, -.02, 0); const rt = new T.WebGLRenderTarget(px, px, { samples: 4 }), out = {}, buf = new Uint8Array(px * px * 4); rt.texture.colorSpace = T.SRGBColorSpace; for (const k in ORN) { const g = new T.Group(); g.add(ORN[k][1]()); if (k.startsWith('bow')) g.position.y = .24; s.add(g); ren.setRenderTarget(rt); ren.render(s, c); ren.readRenderTargetPixels(rt, 0, 0, px, px, buf); s.remove(g); out[k] = cv(px, px, x => { const d = x.createImageData(px, px); for (let y = 0; y < px; y++) d.data.set(buf.subarray((px - 1 - y) * px * 4, (px - y) * px * 4), y * px * 4); for (let i = 3; i < d.data.length; i += 4) d.data[i] = 255; x.putImageData(d, 0, 0) }).toDataURL('image/jpeg', .9) } ren.setRenderTarget(null); rt.dispose(); return out }
return { init, kit: { shade, at, mesh, std, tube, lathe, rbox, curve, bow, wings, ORN }, GEO, ORN, live, trayM, TRAY, paint, place, order, drop, swing, land, lift, leave, trayPut, trayDrop, pick, toBoard, toTray, corner, select, setView, aim, view, gust, poke, leafFall, upp: () => 2 * cur.d * Math.tan(cam.fov * Math.PI / 360) / H, bare: v => { bareT = v ? 1 : 0 }, snapshot, carry, settle, thumbs, buildIvy, resize, paper: () => tex.paper.image,
  ready: v => { ready = v }, hold: v => { still = v }, setOpen: v => { openT = v ? 1 : 0 }, setNight: v => { nightT = v ? 1 : 0 }, isNight: () => nightT > .5,
  held: (key, v) => { const q = trayM.get(key); if (q) q.held = v }, over: key => trayM.forEach(q => { q.over = q.key === key }), zoomAt: () => cur.d, onFrame: f => { frame = f }, isReady: () => ready,
  wood: k => { frameM.color.set(FR[k] || FR.oak); frameM.map = k === 'white' ? null : frameM.bumpMap; frameM.needsUpdate = true },
  wall: k => wallM.color.set({ cream: 0xead9c4, pink: 0xecccc4, sage: 0xcdd0b6, sky: 0xc6d2d8 }[k] || 0xead9c4),
  debug: { get cur() { return cur }, get scene() { return scene }, get cam() { return cam }, tick: tickAll, render } };
})();
