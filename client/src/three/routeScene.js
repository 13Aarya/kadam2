import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/** The route as a standing ribbon: its height is the altitude, exaggerated so that hills are visible. */
export function createRouteScene(canvas, { latlng, altitude, still }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xcfe3ee);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  const squash = Math.cos((latlng[0][0] * Math.PI) / 180);
  const xs = latlng.map((p) => p[1] * squash);
  const zs = latlng.map((p) => -p[0]);
  const mid = (v) => (Math.min(...v) + Math.max(...v)) / 2;
  const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) || 1;
  const [low, high] = [Math.min(...altitude), Math.max(...altitude)];
  const tall = Math.min(3.6, 0.9 + (high - low) / 160);
  const pts = xs.map((x, i) => new THREE.Vector3(((x - mid(xs)) / size) * 10, 0.35 + ((altitude[i] - low) / (high - low || 1)) * tall, ((zs[i] - mid(zs)) / size) * 10));
  const pos = [];
  const colour = [];
  const index = [];
  const [bottom, top] = [new THREE.Color(0x17705a), new THREE.Color(0x8fcfa9)];
  pts.forEach((p, i) => {
    pos.push(p.x, 0, p.z, p.x, p.y, p.z);
    const c = bottom.clone().lerp(top, (p.y - 0.35) / tall);
    colour.push(...bottom.toArray(), ...c.toArray());
    if (i) { const a = (i - 1) * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  });
  const wall = new THREE.BufferGeometry();
  wall.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  wall.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  wall.setIndex(index);
  scene.add(new THREE.Mesh(wall, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
  const line = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, 0.055, 8), new THREE.MeshBasicMaterial({ color: 0xffb703 }));
  scene.add(line);
  scene.add(new THREE.Mesh(new THREE.CircleGeometry(8.2, 64).rotateX(-Math.PI / 2).translate(0, -0.02, 0), new THREE.MeshBasicMaterial({ color: 0xdcebe3 })));
  const marker = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 16), new THREE.MeshBasicMaterial({ color: 0xa63d24 }));
  marker.position.copy(pts[0]);
  scene.add(marker);

  const controls = new OrbitControls(camera, canvas);
  camera.position.set(9, 8.5, 12);
  controls.target.set(0, 0.9, 0);
  Object.assign(controls, { enablePan: false, enableZoom: false, enableDamping: true, autoRotate: !still, autoRotateSpeed: 0.7, maxPolarAngle: 1.45 });
  controls.addEventListener('start', () => { controls.autoRotate = false; });
  canvas.style.touchAction = 'pan-y';
  renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene, camera); });
  return {
    resize(w, h) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w / h < 1.1 ? 56 : 38; camera.updateProjectionMatrix(); },
    mark(i) { marker.position.copy(pts[Math.min(pts.length - 1, Math.max(0, i))]); },
    dispose() { renderer.setAnimationLoop(null); controls.dispose(); scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); renderer.dispose(); },
  };
}
