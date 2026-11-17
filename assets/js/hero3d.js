// Hero scene: a three-phase, four-pole surface-PM machine.
// 12 slots, q = 1, winding sequence A, -C, B, -A, C, -B (twice). The slot currents form a travelling
// wave cos(wt - 2*theta), so coil brightness sweeps round the stator and the rotor turns at w/2 with
// its north pole centred on the peak-current slot (current on the q-axis: maximum torque per ampere).
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Color, Shape, Path, Object3D,
  ExtrudeGeometry, EdgesGeometry, CylinderGeometry, BoxGeometry,
  MeshStandardMaterial, MeshBasicMaterial, LineBasicMaterial,
  Mesh, LineSegments, InstancedMesh, HemisphereLight, DirectionalLight,
  SRGBColorSpace, ACESFilmicToneMapping, DynamicDrawUsage,
} from "three";

const SLOTS = 12;
const POLE_PAIRS = 2;
const ELECTRICAL_HZ = 0.32;          // electrical frequency of the animation
const R_OUT = 2.0, R_BORE = 1.18, R_SLOT_BOTTOM = 1.66, R_TIP = 1.25;
const R_ROTOR = 0.9, R_MAGNET = 1.1, STACK = 0.9;
const PHASE_COLOURS = [0x5aa9f0, 0x35c79a, 0xedb04f]; // A, B, C
const SLOT_PHASE = [0, 2, 1];                           // A, C, B, A, C, B ... (sign carried by the wave)
const MAX_PIXEL_RATIO = 2;
const MAX_STEP_S = 0.05;

const rad = (deg) => (deg * Math.PI) / 180;

function statorShape() {
  const shape = new Shape();
  shape.absarc(0, 0, R_OUT, 0, Math.PI * 2, false);
  const hole = new Path();
  const pitch = (Math.PI * 2) / SLOTS;
  const open = rad(3.2), wide = rad(8.6);
  const p = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
  for (let k = 0; k < SLOTS; k++) {
    const c = k * pitch;
    const pts = [
      p(R_BORE, c - open), p(R_TIP, c - open), p(R_TIP + 0.04, c - wide),
      p(R_SLOT_BOTTOM, c - wide), p(R_SLOT_BOTTOM, c + wide),
      p(R_TIP + 0.04, c + wide), p(R_TIP, c + open), p(R_BORE, c + open),
    ];
    pts.forEach(([x, y], i) => (k === 0 && i === 0 ? hole.moveTo(x, y) : hole.lineTo(x, y)));
    // tooth face: follow the bore to the next slot opening
    hole.absarc(0, 0, R_BORE, c + open, c + pitch - open, false);
  }
  shape.holes.push(hole);
  return shape;
}

function magnetShape(spanDeg) {
  const half = rad(spanDeg / 2);
  const s = new Shape();
  s.absarc(0, 0, R_MAGNET, -half, half, false);
  s.absarc(0, 0, R_ROTOR, half, -half, true);
  s.closePath();
  return s;
}

export function initHero3D(canvas, { startPaused = false } = {}) {
  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  } catch (err) {
    return null; // WebGL unavailable: the CSS placeholder stays
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  const camera = new PerspectiveCamera(32, 1, 0.5, 40);
  camera.position.set(0, 0.15, 8.6);

  scene.add(new HemisphereLight(0xcfe2ff, 0x1a2450, 1.9));
  const key = new DirectionalLight(0xffffff, 2.4);
  key.position.set(3, 4, 6);
  scene.add(key);
  const rim = new DirectionalLight(0x6db6f7, 1.6);
  rim.position.set(-6, -1, -2);
  scene.add(rim);

  const machine = new Group();
  scene.add(machine);

  // Stator core + outline (2 draw calls)
  const extrude = { depth: STACK, bevelEnabled: false, curveSegments: 48 };
  const statorGeo = new ExtrudeGeometry(statorShape(), extrude);
  statorGeo.translate(0, 0, -STACK / 2);
  const steel = new MeshStandardMaterial({ color: 0x202e63, metalness: 0.25, roughness: 0.55 });
  machine.add(new Mesh(statorGeo, steel));
  const edgeGeo = new EdgesGeometry(statorGeo, 30);
  const edgeMat = new LineBasicMaterial({ color: 0x7cc0ff, transparent: true, opacity: 0.85 });
  machine.add(new LineSegments(edgeGeo, edgeMat));

  // Coils: one instanced mesh, colour per instance driven by the phase currents (1 draw call)
  const coilGeo = new BoxGeometry(0.34, 0.3, STACK + 0.22);
  const coilMat = new MeshBasicMaterial({ toneMapped: false });
  const coils = new InstancedMesh(coilGeo, coilMat, SLOTS);
  coils.instanceMatrix.setUsage(DynamicDrawUsage);
  const dummy = new Object3D();
  const slotAngle = new Float32Array(SLOTS);
  for (let k = 0; k < SLOTS; k++) {
    const a = (k * Math.PI * 2) / SLOTS;
    slotAngle[k] = a;
    dummy.position.set(1.47 * Math.cos(a), 1.47 * Math.sin(a), 0);
    dummy.rotation.set(0, 0, a);
    dummy.updateMatrix();
    coils.setMatrixAt(k, dummy.matrix);
    coils.setColorAt(k, new Color(PHASE_COLOURS[SLOT_PHASE[k % 3]]));
  }
  machine.add(coils);
  const phaseColour = PHASE_COLOURS.map((c) => new Color(c));
  const scratch = new Color();

  // Rotor: core, shaft and four magnets
  const rotor = new Group();
  machine.add(rotor);
  const rotorGeo = new CylinderGeometry(R_ROTOR, R_ROTOR, STACK, 48);
  rotorGeo.rotateX(Math.PI / 2);
  rotor.add(new Mesh(rotorGeo, new MeshStandardMaterial({ color: 0x1c2957, metalness: 0.2, roughness: 0.6 })));
  const shaftGeo = new CylinderGeometry(0.26, 0.26, STACK + 1.3, 24);
  shaftGeo.rotateX(Math.PI / 2);
  rotor.add(new Mesh(shaftGeo, new MeshStandardMaterial({ color: 0xb9c8e6, metalness: 0.3, roughness: 0.35 })));
  const magnetGeo = new ExtrudeGeometry(magnetShape(72), { depth: STACK, bevelEnabled: false, curveSegments: 12 });
  magnetGeo.translate(0, 0, -STACK / 2);
  const north = new MeshStandardMaterial({ color: 0xe8eefb, metalness: 0.2, roughness: 0.45 });
  const south = new MeshStandardMaterial({ color: 0x56678f, metalness: 0.2, roughness: 0.45 });
  for (let m = 0; m < POLE_PAIRS * 2; m++) {
    const magnet = new Mesh(magnetGeo, m % 2 === 0 ? north : south);
    magnet.rotation.z = (m * Math.PI) / POLE_PAIRS;
    rotor.add(magnet);
  }

  const BASE_TILT_X = -0.46, BASE_TILT_Y = 0.42;
  machine.rotation.set(BASE_TILT_X, BASE_TILT_Y, 0);

  let electricalAngle = 0.6;
  let pointerX = 0, pointerY = 0, swayX = 0, swayY = 0;

  function applyState() {
    for (let k = 0; k < SLOTS; k++) {
      const current = Math.cos(electricalAngle - POLE_PAIRS * slotAngle[k]);
      const level = 0.07 + 0.93 * Math.pow(Math.abs(current), 2.4);
      scratch.copy(phaseColour[SLOT_PHASE[k % 3]]).multiplyScalar(level);
      coils.setColorAt(k, scratch);
    }
    coils.instanceColor.needsUpdate = true;
    rotor.rotation.z = electricalAngle / POLE_PAIRS;
    machine.rotation.x = BASE_TILT_X + swayY;
    machine.rotation.y = BASE_TILT_Y + swayX;
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (!running) { applyState(); renderer.render(scene, camera); }
  }

  let last = 0, running = false;
  function frame(now) {
    const dt = Math.min((now - last) / 1000 || 0, MAX_STEP_S);
    last = now;
    electricalAngle = (electricalAngle + dt * ELECTRICAL_HZ * Math.PI * 2) % (Math.PI * 2 * POLE_PAIRS);
    const ease = 1 - Math.exp(-dt * 4);
    swayX += (pointerX * 0.22 - swayX) * ease;
    swayY += (pointerY * 0.16 - swayY) * ease;
    applyState();
    renderer.render(scene, camera);
  }

  let paused = startPaused, visible = true, tabVisible = !document.hidden;
  function sync() {
    const shouldRun = !paused && visible && tabVisible;
    if (shouldRun === running) return;
    running = shouldRun;
    if (running) { last = performance.now(); renderer.setAnimationLoop(frame); }
    else renderer.setAnimationLoop(null);
  }

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  const viewObserver = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); });
  viewObserver.observe(canvas);
  const onVisibility = () => { tabVisible = !document.hidden; sync(); };
  document.addEventListener("visibilitychange", onVisibility);
  const onPointer = (e) => {
    pointerX = (e.clientX / window.innerWidth) * 2 - 1;
    pointerY = (e.clientY / window.innerHeight) * 2 - 1;
  };
  window.addEventListener("pointermove", onPointer, { passive: true });
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); renderer.setAnimationLoop(null); running = false; });
  canvas.addEventListener("webglcontextrestored", () => { resize(); sync(); });

  resize();
  applyState();
  renderer.render(scene, camera);
  sync();

  return {
    setPaused(value) { paused = value; sync(); },
    info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
    dispose() {
      renderer.setAnimationLoop(null);
      resizeObserver.disconnect();
      viewObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointermove", onPointer);
      [statorGeo, edgeGeo, coilGeo, rotorGeo, shaftGeo, magnetGeo].forEach((g) => g.dispose());
      [steel, edgeMat, coilMat, north, south].forEach((m) => m.dispose());
      rotor.children.forEach((c) => c.material && c.material.dispose());
      coils.dispose();
      renderer.dispose();
    },
  };
}
