// Sky, sun, ground and air.
import * as THREE from 'three';
import { TIMES, GROUNDS } from './catalog.js';
const C = s => new THREE.Color(s);
function groundTexture(g) {
  const n = 512, c = Object.assign(document.createElement('canvas'), { width: n, height: n }), x = c.getContext('2d'), b = C(g.c), hex = `#${b.getHexString()}`; x.fillStyle = hex; x.fillRect(0, 0, n, n);
  let sd = 7; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  if (g.wood) for (let i = 0; i < 8; i++) { x.fillStyle = `rgba(${R() > .5 ? '255,220,180' : '0,0,0'},${R() * .16})`; x.fillRect(i * 64, 0, 64, n); x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(i * 64, 0, 2, n); x.fillRect(i * 64, R() * n, 64, 2); for (let k = 0; k < 26; k++) { x.fillStyle = `rgba(30,12,0,${R() * .16})`; x.fillRect(i * 64 + R() * 62, 0, 1, n); } }
  if (g.tile) for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.fillStyle = `rgba(${R() > .5 ? '255,250,235' : '0,0,0'},${R() * .13})`; x.fillRect(i * 128 + 2, j * 128 + 2, 124, 124); x.strokeStyle = 'rgba(0,0,0,.4)'; x.lineWidth = 3; x.strokeRect(i * 128, j * 128, 128, 128); }
  const blot = (m, r0, r1, a) => { for (let i = 0; i < m; i++) { const r = r0 + R() * (r1 - r0), px = R() * n, py = R() * n, d = R() > .5 ? 255 : 0; for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) { if (px + ox < -r || px + ox > n + r || py + oy < -r || py + oy > n + r) continue; const gr = x.createRadialGradient(px + ox, py + oy, 0, px + ox, py + oy, r); gr.addColorStop(0, `rgba(${d},${d},${d},${a * R()})`); gr.addColorStop(1, `rgba(${d},${d},${d},0)`); x.fillStyle = gr; x.fillRect(px + ox - r, py + oy - r, 2 * r, 2 * r); } } };
  blot(40, 40, 130, g.s < 5 ? .03 : .1);
  const im = x.getImageData(0, 0, n, n), D = im.data; for (let i = 0; i < D.length; i += 4) { const k = (R() - .5) * g.s; D[i] += k; D[i + 1] += k; D[i + 2] += k; } x.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(150, 150); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export class World {
  constructor(scene, renderer) {
    this.scene = scene; this.r = renderer; this.pm = new THREE.PMREMGenerator(renderer); this.tex = {};
    this.skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { top: { value: C(0) }, hor: { value: C(0) }, bot: { value: C(0) }, sun: { value: C(0) }, dir: { value: new THREE.Vector3() }, pw: { value: 1 }, stars: { value: 0 } },
      vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 d;uniform vec3 top,hor,bot,sun,dir;uniform float pw,stars;
        float h(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}
        void main(){vec3 n=normalize(d);float y=n.y;vec3 c=y>0.?mix(hor,top,pow(clamp(y,0.,1.),.45)):mix(hor,bot,clamp(-y*6.,0.,1.));
        float s=max(dot(n,dir),0.);c+=sun*pw*(pow(s,900.)*2.5+pow(s,24.)*.07+pow(s,5.)*.035)*step(-.05,y);
        if(stars>0.&&y>0.){vec3 g=floor(n*170.);float k=h(g);vec3 f=fract(n*170.)-.5;c+=stars*step(.9965,k)*smoothstep(.35,.0,length(f))*smoothstep(0.,.35,y)*vec3(.8,.9,1.);}
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }` });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 20), this.skyMat); this.sky.renderOrder = -10; this.sky.frustumCulled = false; scene.add(this.sky);
    this.sun = new THREE.DirectionalLight(); this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -.0004; this.sun.shadow.normalBias = .03;
    Object.assign(this.sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 160 }); scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(); scene.add(this.hemi);
    this.ground = new THREE.Mesh(new THREE.CircleGeometry(300, 48), new THREE.MeshStandardMaterial()); this.ground.rotation.x = -Math.PI / 2; this.ground.receiveShadow = true; this.ground.name = 'Ground'; scene.add(this.ground);
    scene.fog = new THREE.Fog(0, 10, 100);
  }
  set(env) {
    const T = TIMES[env.time] || TIMES.day, G = GROUNDS[env.ground] || GROUNDS.studio, u = this.skyMat.uniforms, el = (env.sunEl ?? T.el) * Math.PI / 180, az = (env.sunAz ?? T.az) * Math.PI / 180;
    u.top.value.set(T.top); u.hor.value.set(T.hor); u.bot.value.set(T.bot); u.sun.value.set(T.sun); u.pw.value = env.time === 'studio' || env.time === 'interior' ? 0 : Math.min(T.p, 2.6); u.stars.value = T.stars || 0;
    this.dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)); u.dir.value.copy(this.dir);
    this.sun.color.set(T.sun); this.sun.intensity = T.p * (env.sun ?? 1); this.hemi.color.set(T.hor); this.hemi.groundColor.set(T.bot); this.hemi.intensity = T.amb * .55;
    const thick = env.fog ?? .3, far = T.far * (1.6 - 1.45 * thick); this.scene.fog.color.set(T.fog); this.scene.fog.far = far; this.scene.fog.near = far * .12 * (1 - thick);
    u.hor.value.lerp(C(T.fog), .35 + thick * .6); if (thick > .55) u.top.value.lerp(C(T.fog), (thick - .55) * 1.6);
    this.r.toneMappingExposure = T.exp * (env.exposure ?? 1); this.lamp = T.lamp;
    const gk = env.ground in GROUNDS ? env.ground : 'studio', m = this.ground.material; m.map = this.tex[gk] ??= groundTexture(G); m.roughness = G.r; m.metalness = 0; m.envMapIntensity = gk === 'wet' ? 1.6 : 1; m.needsUpdate = true;
    const s = new THREE.Scene(), sky = this.sky.clone(); s.add(sky); const old = this.scene.environment, tm = this.r.toneMapping; this.r.toneMapping = THREE.NoToneMapping; this.scene.environment = this.pm.fromScene(s, .02, 1, 1000).texture; this.r.toneMapping = tm; old?.dispose(); this.scene.environmentIntensity = T.amb * .75;
  }
  follow(p) { const s = this.sun, k = 48 / 2048 * 4; s.target.position.set(Math.round(p.x / k) * k, 0, Math.round(p.z / k) * k); s.position.copy(s.target.position).addScaledVector(this.dir, 70); this.sky.position.set(p.x, 0, p.z); }
}
