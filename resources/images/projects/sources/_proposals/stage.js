// A small studio shared by the 3D pictures: camera, sun, soft shadows, table.
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js";
export { THREE };
export function stage({ bg, table, eye, look, fov = 30, sun = [-330, 420, 190], area = 420, sunPower = 3.4, sky = 1.4 }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(bg);
  const camera = new THREE.PerspectiveCamera(fov, 1.6, 1, 5000);
  camera.position.set(...eye);
  camera.lookAt(...look);
  scene.add(new THREE.HemisphereLight("#ffffff", "#8a7f78", sky));
  const light = new THREE.DirectionalLight("#fff3e0", sunPower);
  light.position.set(...sun);
  light.castShadow = true;
  light.shadow.mapSize.set(4096, 4096);
  Object.assign(light.shadow.camera, { left: -area, right: area, top: area, bottom: -area, near: 10, far: 2000 });
  light.shadow.normalBias = 0.5;
  light.shadow.radius = 6;
  scene.add(light);
  if (table) {
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshStandardMaterial({ color: table, roughness: 1 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
  }
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(2);
  renderer.setSize(1280, 800);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.appendChild(renderer.domElement);
  return { scene, add: (m) => { m.castShadow = m.receiveShadow = true; scene.add(m); return m; }, done() { renderer.render(scene, camera); } };
}
