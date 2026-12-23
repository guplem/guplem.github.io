// Draws the portfolio picture: the Moon, the Earth and Mars as printed models
// on one table. The web-project's own worker builds every mesh from real
// height data, so the picture shows what the tool makes.

import * as THREE from "three";
import { colourAt } from "../../../../../web-projects/terrain-print/colourPlan.js";
import { defaultSettings, filamentHex } from "../../../../../web-projects/terrain-print/settings.js";

const WORKER_URL = new URL("../../../../../web-projects/terrain-print/worker.js", import.meta.url);
const BED = { width: 256, height: 256 };

// `at` is the place on the table: mm to the right, mm towards the camera.
const MODELS = [
  { at: [-162, -66], settings: { ...defaultSettings("moon"), sizeMm: 150, reliefMm: 17, km: 135 } },
  { at: [162, -66], settings: { ...defaultSettings("mars"), sizeMm: 150, reliefMm: 24, km: 760, terrainColour: "terracotta" } },
  {
    at: [0, 34],
    // The piece whose centre is nearest to this point (mm east, mm north) is lifted.
    lift: { near: [63, 0], by: [60, -58, 24], tilt: [0.22, 0.12, -0.2] },
    settings: {
      ...defaultSettings("earth"),
      sizeMm: 190,
      reliefMm: 30,
      split: "puzzle",
      pieces: 9,
      gap: "loose",
      frame: "tray",
      seaLevel: 45, // hides the shallow specks that the height data has along the shore
      snowOn: true,
      snowLine: 2300,
    },
  },
];

function build(settings) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(WORKER_URL, { type: "module" });
    worker.onmessage = ({ data }) => {
      if (data.type === "error") reject(new Error(data.message));
      if (data.type === "result") resolve(data);
      if (data.type !== "progress") worker.terminate();
    };
    worker.onerror = (event) => reject(new Error(event.message));
    worker.postMessage({ type: "build", id: 1, settings, bed: BED });
  });
}

function meshOf(part, bands) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(part.positions, 3));
  geometry.setIndex(new THREE.BufferAttribute(part.indices, 1));
  geometry.computeVertexNormals();
  const colours = new Float32Array(part.positions.length);
  for (let k = 0; k < colours.length; k += 3) {
    const hex = part.kind === "piece" ? filamentHex(colourAt(bands, part.positions[k + 2])) : part.colour;
    new THREE.Color(hex).toArray(colours, k);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colours, 3));
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 }));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Turn a mesh about its own centre, then move it (mm east, north, up). */
function liftPiece(mesh, bounds, { by, tilt }) {
  const centre = [0, 1, 2].map((axis) => (bounds[axis] + bounds[axis + 3]) / 2);
  mesh.geometry.translate(-centre[0], -centre[1], -centre[2]);
  mesh.position.set(centre[0] + by[0], centre[1] + by[1], centre[2] + by[2]);
  mesh.rotation.set(...tilt);
}

function groupOf(model, result) {
  const group = new THREE.Group();
  group.rotation.x = -Math.PI / 2; // the model has z up, three.js has y up
  group.position.set(model.at[0], 0, model.at[1]);
  const floor = model.settings.frame === "tray" ? model.settings.floorMm : 0;
  const distance = ({ bounds: b, kind }) =>
    kind === "piece" ? Math.hypot((b[0] + b[3]) / 2 - model.lift.near[0], (b[1] + b[4]) / 2 - model.lift.near[1]) : Infinity;
  const lifted = model.lift ? result.parts.reduce((a, b) => (distance(b) < distance(a) ? b : a)) : null;
  for (const part of result.parts) {
    const mesh = meshOf(part, result.colours.bands);
    if (part === lifted) liftPiece(mesh, part.bounds, model.lift);
    else if (part.kind === "piece") mesh.position.z = floor;
    group.add(mesh);
  }
  return group;
}

const scene = new THREE.Scene();
scene.background = new THREE.Color("#0b1322");
scene.fog = new THREE.Fog("#0b1322", 620, 1050);

const table = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({ color: "#18233c", roughness: 0.9 }));
table.rotation.x = -Math.PI / 2;
table.receiveShadow = true;
scene.add(table);

scene.add(new THREE.HemisphereLight("#cfe0ff", "#33415c", 1.1));
// The light comes from the upper left: light from the camera side makes a
// crater look like a dome.
const sun = new THREE.DirectionalLight("#fff1dc", 4.2);
sun.position.set(-330, 300, -190);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -300, right: 300, top: 260, bottom: -260, near: 50, far: 900 });
sun.shadow.normalBias = 0.35;
sun.shadow.radius = 5;
scene.add(sun);

const camera = new THREE.PerspectiveCamera(30, 1280 / 800, 10, 3000);
camera.position.set(0, 372, 424);
camera.lookAt(0, 0, -22);

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(2); // drawn at twice the size, for smooth edges
renderer.setSize(1280, 800);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const results = await Promise.all(MODELS.map((model) => build(model.settings)));
results.forEach((result, index) => scene.add(groupOf(MODELS[index], result)));
renderer.render(scene, camera);
