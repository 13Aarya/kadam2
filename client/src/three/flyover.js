import * as THREE from 'three';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

/* Value noise, added up in octaves, gives slopes that look eroded rather than drawn. */
const hash = (x, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
function value(x, z) {
  const xi = Math.floor(x); const zi = Math.floor(z);
  const u = smooth(0, 1, x - xi); const v = smooth(0, 1, z - zi);
  return mix(mix(hash(xi, zi), hash(xi + 1, zi), u), mix(hash(xi, zi + 1), hash(xi + 1, zi + 1), u), v);
}
function fbm(x, z, octaves = 5) {
  let sum = 0; let amp = 0.5; let f = 1;
  for (let i = 0; i < octaves; i += 1) { sum += amp * value(x * f + i * 17.3, z * f - i * 9.1); amp *= 0.5; f *= 2.03; }
  return sum;
}
const ridge = (x, z) => { const n = 1 - Math.abs(fbm(x, z, 5) * 2 - 1); return n * n; };

const PEAK = 24;
const dome = (r) => PEAK * Math.exp(-((r / 23) ** 2));
function ground(x, z) {
  const r = Math.hypot(x, z);
  const far = smooth(46, 105, r);
  return dome(r) + ridge(x * 0.045, z * 0.045) * (2.6 + 15 * far) + (fbm(x * 0.16, z * 0.16, 4) - 0.5) * (2 + 1.4 * smooth(6, 26, r)) - 2.2;
}

function roadCurve() {
  const pts = [];
  for (let i = 0; i <= 110; i += 1) {
    const t = i / 110;
    const angle = 0.6 + t * Math.PI * 2 * 1.7;
    const r = 35 * (1 - t) ** 0.9 + 4.5 + Math.sin(t * 34) * 1.5 * (1 - t) + Math.sin(t * 61) * 0.5 * (1 - t);
    pts.push(new THREE.Vector3(Math.cos(angle) * r, dome(r) - 0.75, Math.sin(angle) * r));
  }
  return new THREE.CatmullRomCurve3(pts);
}

/** Nearest road sample, using a grid so that a fine terrain stays quick to build. */
function roadIndex(samples) {
  const cells = new Map();
  samples.forEach((p) => {
    const [cx, cz] = [Math.floor(p.x / 4), Math.floor(p.z / 4)];
    for (let i = -1; i <= 1; i += 1) for (let j = -1; j <= 1; j += 1) { const k = `${cx + i},${cz + j}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(p); }
  });
  return (x, z) => {
    let best = Infinity; let y = 0;
    for (const p of cells.get(`${Math.floor(x / 4)},${Math.floor(z / 4)}`) ?? []) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < best) { best = d; y = p.y; } }
    return [Math.sqrt(best), y];
  };
}

function grainTexture() {
  const size = 256;
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  for (let i = 0; i < size * size; i += 1) {
    const n = 185 + (hash(i % size, (i / size) | 0) - 0.5) * 75 + (hash(((i % size) / 4) | 0, ((i / size) / 4) | 0) - 0.5) * 60;
    img.data.set([n, n, n, 255], i * 4);
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(70, 70);
  t.anisotropy = 8;
  return t;
}

function makeTerrain(nearRoad, small) {
  const seg = small ? 230 : 380;
  const geo = new THREE.PlaneGeometry(2, 2, seg, seg).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colours = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 1) {
    const [a, b] = [pos.getX(i), pos.getZ(i)];
    const x = 150 * a * (0.42 + 0.58 * Math.abs(a)); const z = 150 * b * (0.42 + 0.58 * Math.abs(b));
    const [d, roadY] = nearRoad(x, z);
    const k = 1 - smooth(0.6, 3.9, d);
    pos.setXYZ(i, x, mix(ground(x, z), roadY - 0.07, k), z);
  }
  geo.computeVertexNormals();
  const n = geo.attributes.normal;
  const [scrub, forest, dry, rock, soil] = [0x5d7a3a, 0x2b4a26, 0x9a8f58, 0x8d857a, 0x9a6f4c].map((h) => new THREE.Color(h));
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i += 1) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const wet = fbm(x * 0.09 + 40, z * 0.09, 4);
    c.copy(dry).lerp(scrub, smooth(0.28, 0.5, wet)).lerp(forest, smooth(0.45, 0.66, wet));
    c.lerp(rock, Math.max(smooth(0.2, 0.42, 1 - n.getY(i)), smooth(PEAK - 8, PEAK - 1, y) * smooth(0.35, 0.6, fbm(x * 0.3, z * 0.3, 3))));
    c.lerp(soil, (1 - smooth(0.6, 1.5, nearRoad(x, z)[0])) * 0.85);
    c.toArray(colours, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  const grain = grainTexture();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, map: grain, bumpMap: grain, bumpScale: 1.1, roughness: 1 }));
  mesh.receiveShadow = true; mesh.castShadow = true;
  return mesh;
}

function makeForest(nearRoad, small) {
  const leaves = grainTexture();
  leaves.repeat.set(2, 2);
  const count = small ? 8000 : 23000;
  const crown = new THREE.IcosahedronGeometry(1, 1);
  const p = crown.attributes.position;
  const normals = crown.attributes.normal;
  for (let i = 0; i < p.count; i += 1) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const k = 0.7 + 0.55 * value(x * 2.6 + 9, z * 2.6 + y * 3.1);
    // Round shading with a little disorder reads as leaves instead of facets.
    normals.setXYZ(i, x + (value(x * 7, z * 7 + y * 5) - 0.5) * 0.9, y + 0.25, z + (value(z * 7 + 5, x * 7 + y * 5) - 0.5) * 0.9);
    p.setXYZ(i, x * k, y * k * 0.9, z * k);
  }
  crown.normalizeNormals();
  const trees = new THREE.InstancedMesh(crown, new THREE.MeshStandardMaterial({ roughness: 1, map: leaves }), count);
  const m = new THREE.Matrix4(); const q = new THREE.Quaternion(); const c = new THREE.Color(); const up = new THREE.Vector3(0, 1, 0);
  let placed = 0;
  for (let i = 0; placed < count && i < 220000; i += 1) {
    const a = hash(i, 3) * 6.2832; const r = 4 + hash(i, 7) ** 0.65 * 92;
    const x = Math.cos(a) * r; const z = Math.sin(a) * r;
    if (fbm(x * 0.09 + 40, z * 0.09, 4) < 0.47 + hash(i, 11) * 0.12 || nearRoad(x, z)[0] < 1.7) continue;
    const y = ground(x, z);
    if (y > PEAK - 4) continue;
    const s = 0.13 + hash(i, 13) ** 2 * 0.34;
    q.setFromAxisAngle(up, hash(i, 17) * 6.28);
    m.compose(new THREE.Vector3(x, y + s * 0.5, z), q, new THREE.Vector3(s, s * (0.85 + hash(i, 19) * 0.5), s));
    trees.setMatrixAt(placed, m);
    trees.setColorAt(placed, c.setHSL(0.24 + hash(i, 23) * 0.08, 0.32 + hash(i, 29) * 0.16, 0.2 + hash(i, 31) * 0.14));
    placed += 1;
  }
  trees.count = placed;
  trees.castShadow = true; trees.receiveShadow = true;
  return trees;
}

function strip(curve, width, lift, material, steps = 1200) {
  const v = []; const n = []; const index = [];
  for (let i = 0; i <= steps; i += 1) {
    const p = curve.getPointAt(i / steps); const t = curve.getTangentAt(i / steps);
    const s = new THREE.Vector3(-t.z, 0, t.x).normalize().multiplyScalar(width / 2);
    v.push(p.x + s.x, p.y + lift, p.z + s.z, p.x - s.x, p.y + lift, p.z - s.z); n.push(0, 1, 0, 0, 1, 0);
    if (i < steps) { const a = i * 2; index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); geo.setIndex(index);
  return new THREE.Mesh(geo, material);
}

function soft(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'); const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  stops.forEach(([at, colour]) => grad.addColorStop(at, colour));
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function makeSky(sunDir) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: sunDir } },
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 sun;
      void main(){ vec3 n = normalize(d); float h = max(n.y, 0.); float s = max(dot(n, sun), 0.);
        vec3 c = mix(vec3(.93,.80,.66), vec3(.40,.60,.78), smoothstep(0., .42, h));
        c = mix(c, vec3(.20,.40,.62), smoothstep(.35, 1., h));
        c += vec3(1.,.72,.40) * (pow(s, 7.) * .32 + pow(s, 60.) * .5) + vec3(1.,.94,.8) * smoothstep(.9992, .9997, s) * 1.6;
        gl_FragColor = vec4(c, 1.); #include <colorspace_fragment>
      }`.replace('#include <colorspace_fragment>', '\n#include <colorspace_fragment>\n'),
  });
  return new THREE.Mesh(new THREE.SphereGeometry(260, 32, 20), mat);
}

/**
 * A drone's view of one climb. setProgress(0..1) moves along the road; onMove reports the rider's numbers.
 * The hill is modelled: 18 km long and rising 500 m, about the size of the ride to Nandi Hills.
 */
export function createFlyover(canvas, { still, onMove }) {
  const small = window.innerWidth < 760;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, small ? 1.5 : 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xd9c6ae, 45, 165);
  const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 600);

  const sunDir = new THREE.Vector3(-0.78, 0.36, -0.5).normalize();
  scene.add(makeSky(sunDir), new THREE.HemisphereLight(0xbdd7ea, 0x56603f, 1.5));
  const sun = new THREE.DirectionalLight(0xffd7a3, 4.2);
  sun.position.copy(sunDir).multiplyScalar(110);
  sun.castShadow = true;
  sun.shadow.mapSize.set(small ? 2048 : 4096, small ? 2048 : 4096);
  Object.assign(sun.shadow.camera, { left: -62, right: 62, top: 62, bottom: -62, near: 10, far: 220 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.06;
  scene.add(sun);

  const curve = roadCurve();
  const nearRoad = roadIndex(curve.getSpacedPoints(1400));
  scene.add(makeTerrain(nearRoad, small), makeForest(nearRoad, small));
  const road = strip(curve, 0.85, 0.02, new THREE.MeshStandardMaterial({ color: 0x55585a, roughness: 0.95 }));
  road.receiveShadow = true;
  const STEPS = 1200;
  const trace = strip(curve, 0.3, 0.1, new THREE.MeshBasicMaterial({ color: 0xffb703, toneMapped: false }), STEPS);
  scene.add(road, trace);

  const dot = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft([[0, '#fff'], [0.3, '#fff'], [0.34, '#ffb703'], [0.5, '#ffb703'], [0.56, 'rgba(255,183,3,.35)'], [1, 'rgba(255,183,3,0)']]), depthTest: false, fog: false, toneMapped: false }));
  dot.scale.setScalar(2);
  scene.add(dot);

  const mistMap = soft([[0, 'rgba(255,244,230,.55)'], [0.5, 'rgba(255,244,230,.2)'], [1, 'rgba(255,244,230,0)']]);
  const mist = Array.from({ length: small ? 14 : 26 }, (_, i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistMap, transparent: true, depthWrite: false, fog: false, opacity: 0.7 }));
    const a = i * 2.4; const r = 44 + (i % 6) * 9;
    s.userData = { x: Math.cos(a) * r, i };
    s.position.set(s.userData.x, 2 + (i % 4) * 1.2, Math.sin(a) * r);
    s.scale.set(46, 11, 1);
    scene.add(s);
    return s;
  });

  let target = 0; let current = 0; let running = false; let frame = 0; let width = 1; let height = 1; let built = false;
  const eye = new THREE.Vector3(); const look = new THREE.Vector3(); const wide = new THREE.Vector3(); const ahead = new THREE.Vector3();
  const total = curve.getLength();

  function draw(ms) {
    const time = ms / 1000;
    current += (target - current) * (still ? 1 : 0.06);
    const u = 0.015 + current * 0.955;
    const p = curve.getPointAt(u);
    const t = curve.getTangentAt(u);
    trace.geometry.setDrawRange(0, Math.floor(u * STEPS) * 6);
    dot.position.copy(p); dot.position.y += 0.35;
    dot.scale.setScalar(still ? 2 : 1.9 + Math.sin(time * 3) * 0.18);

    const out = new THREE.Vector3(p.x, 0, p.z).normalize();
    eye.copy(p).addScaledVector(out, 12.5).addScaledVector(t, -8);
    eye.y = p.y + 6.4;
    eye.y = Math.max(eye.y, ground(eye.x, eye.z) + 3.2);
    look.copy(p).lerp(curve.getPointAt(Math.min(1, u + 0.035), ahead), 0.6); look.y += 0.8;
    // Starts and ends with the whole hill in view.
    const far = Math.max(1 - smooth(0, 0.13, current), smooth(0.9, 1, current) * 0.8);
    const a = 1.15 + current * 5.2 + (still ? 0 : time * 0.008);
    wide.set(Math.cos(a) * 68, 27, Math.sin(a) * 68);
    eye.lerp(wide, far); look.lerp(new THREE.Vector3(0, 9, 0), far);
    camera.position.copy(eye);
    camera.lookAt(look);
    if (!still) mist.forEach((s) => { s.position.x = s.userData.x + Math.sin(time * 0.06 + s.userData.i) * 6; });
    renderer.render(scene, camera);
    if (!built) { built = true; canvas.dataset.ready = 'true'; }
    const climb = (p.y - curve.getPointAt(0).y) / (curve.getPointAt(1).y - curve.getPointAt(0).y);
    onMove({ km: u * 18, altitude: 920 + Math.max(0, climb) * 500, grade: (t.y * total / (curve.getPointAt(1).y - curve.getPointAt(0).y)) * (500 / 18000) * 100 });
  }
  const loop = (ms) => { if (!running) return; draw(ms); frame = requestAnimationFrame(loop); };
  return {
    resize(w, h) { width = w; height = h; renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 62 : 46; camera.updateProjectionMatrix(); if (w < h) camera.setViewOffset(width, height, 0, height * 0.12, width, height); else camera.setViewOffset(width, height, -width * 0.1, 0, width, height); if (!running) draw(0); },
    setProgress(v) { target = v; },
    play(on) { if (on === running) return; running = on; cancelAnimationFrame(frame); if (on) frame = requestAnimationFrame(loop); },
    dispose() {
      running = false; cancelAnimationFrame(frame);
      scene.traverse((o) => { o.geometry?.dispose(); [o.material].flat().forEach((x) => { x?.map?.dispose(); x?.dispose(); }); });
      sun.shadow.map?.dispose(); renderer.dispose();
    },
  };
}
