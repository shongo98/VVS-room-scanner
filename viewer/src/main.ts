import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { SparkRenderer, SplatMesh } from "@sparkjsdev/spark";
import { searchCatalog, type CatalogItem } from "./catalog";
import { createBoxRoom, type Surface } from "./room";
import { buildMesh, poseOnSurface, type Placed } from "./components";

// ---------- scene ----------
const app = document.getElementById("app")!;
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
app.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1d1f22);
scene.add(new SparkRenderer({ renderer })); // required for SplatMesh to draw
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.01, 100);
camera.position.set(0, 1.6, 2);

scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 1.2));
const sun = new THREE.DirectionalLight(0xffffff, 1.2);
sun.position.set(1, 2.3, 1.5);
sun.castShadow = true;
scene.add(sun);

let surfaces: Surface[] = [];

// ---------- state ----------
let mode: "3d" | "2d" = "3d";
let activeItem: CatalogItem | null = null;
let selectedSurface: Surface | null = null;
let selectedObject: Placed | null = null;
const placed: Placed[] = [];
let saved3dView: { pos: THREE.Vector3; target: THREE.Vector3 } | null = null;

// ---------- camera controls ----------
let controls = makeControls(new THREE.Vector3(0, 1.2, 0));

function makeControls(target: THREE.Vector3): OrbitControls {
  const c = new OrbitControls(camera, renderer.domElement);
  c.target.copy(target);
  c.enableDamping = true;
  if (mode === "2d") {
    // Flat view of one surface: one finger / left mouse pans, pinch / wheel zooms.
    c.enableRotate = false;
    c.touches.ONE = THREE.TOUCH.PAN;
    c.mouseButtons.LEFT = THREE.MOUSE.PAN;
    c.screenSpacePanning = true;
  } else {
    c.maxDistance = 6;
  }
  c.update();
  return c;
}

// ---------- UI ----------
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const hint = $("hint");
const modeBtn = $<HTMLButtonElement>("mode-btn");
const rotateBtn = $<HTMLButtonElement>("rotate-btn");
const deleteBtn = $<HTMLButtonElement>("delete-btn");
const catalogPanel = $("catalog");
const list = $("catalog-list");
const search = $<HTMLInputElement>("search");

function updateUi(): void {
  modeBtn.disabled = !selectedSurface;
  modeBtn.textContent = mode === "2d" ? "3D" : "2D";
  modeBtn.classList.toggle("active", mode === "2d");
  rotateBtn.disabled = deleteBtn.disabled = !selectedObject;

  for (const s of surfaces) {
    const m = s.mesh.material as THREE.MeshStandardMaterial;
    m.emissive.set(s === selectedSurface && mode === "3d" ? 0x224488 : 0x000000);
  }
  for (const p of placed) {
    (p.mesh.material as THREE.MeshStandardMaterial).emissive.set(p === selectedObject ? 0x444400 : 0x000000);
  }

  if (activeItem) hint.textContent = `Tryck på ${mode === "2d" ? "ytan" : "en yta"} för att placera: ${activeItem.name}`;
  else if (selectedObject) hint.textContent = `${selectedObject.item.name}: dra för att flytta`;
  else if (mode === "2d") hint.textContent = `2D: ${selectedSurface!.name}. Dra för att panorera, nyp för zoom`;
  else if (selectedSurface) hint.textContent = `${selectedSurface.name} vald. Tryck 2D för platt vy`;
  else hint.textContent = "Dra för att titta runt. Tryck på en vägg/golv för att välja den";
}

function renderCatalog(): void {
  list.replaceChildren(
    ...searchCatalog(search.value).map((item) => {
      const li = document.createElement("li");
      li.classList.toggle("active", item === activeItem);
      li.innerHTML = `<span class="swatch" style="background:${item.color}"></span><span></span><span class="cat"></span>`;
      li.children[1].textContent = item.name;
      li.children[2].textContent = item.category;
      li.onclick = () => {
        activeItem = activeItem === item ? null : item;
        selectedObject = null;
        renderCatalog();
        if (activeItem) catalogPanel.classList.add("hidden"); // get out of the way so the user can tap a surface
        updateUi();
      };
      return li;
    }),
  );
}

search.oninput = renderCatalog;
$("catalog-btn").onclick = () => catalogPanel.classList.toggle("hidden");
modeBtn.onclick = () => (mode === "3d" ? enter2d() : exit2d());
rotateBtn.onclick = () => {
  if (!selectedObject) return;
  selectedObject.angle += Math.PI / 4;
  poseOnSurface(selectedObject, selectedObject.mesh.position.clone());
};
deleteBtn.onclick = () => {
  if (!selectedObject) return;
  scene.remove(selectedObject.mesh);
  placed.splice(placed.indexOf(selectedObject), 1);
  selectedObject = null;
  updateUi();
};

// ---------- 2D / 3D ----------
function enter2d(): void {
  if (!selectedSurface) return;
  const s = selectedSurface;
  saved3dView = { pos: camera.position.clone(), target: controls.target.clone() };
  mode = "2d";

  // Stand in front of the surface, far enough to see all of it.
  const fit = Math.max(s.height, s.width / camera.aspect) / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  camera.position.copy(s.center).addScaledVector(s.normal, fit * 1.1);
  // Floors and ceilings need a different "up" so the view isn't degenerate.
  camera.up.set(0, 1, 0);
  if (Math.abs(s.normal.y) > 0.9) camera.up.set(0, 0, -1);
  for (const o of surfaces) o.mesh.visible = o === s;

  controls.dispose();
  controls = makeControls(s.center);
  activeItem = null;
  updateUi();
}

function exit2d(): void {
  mode = "3d";
  camera.up.set(0, 1, 0);
  for (const o of surfaces) o.mesh.visible = true;
  if (saved3dView) camera.position.copy(saved3dView.pos);
  controls.dispose();
  controls = makeControls(saved3dView?.target ?? new THREE.Vector3(0, 1.2, 0));
  updateUi();
}

// ---------- picking ----------
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();

function rayFrom(e: PointerEvent): THREE.Raycaster {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  return raycaster;
}

function hitSurface(e: PointerEvent): { surface: Surface; point: THREE.Vector3 } | null {
  const candidates = mode === "2d" ? [selectedSurface!] : surfaces;
  const hit = rayFrom(e).intersectObjects(candidates.map((s) => s.mesh), false)[0];
  if (!hit) return null;
  return { surface: candidates.find((s) => s.mesh === hit.object)!, point: hit.point };
}

function hitPlaced(e: PointerEvent): Placed | null {
  const hit = rayFrom(e).intersectObjects(placed.map((p) => p.mesh), false)[0];
  return hit ? placed.find((p) => p.mesh === hit.object)! : null;
}

// Capture phase on the parent runs before OrbitControls' own listener, so a
// drag that starts on a component moves the component, not the camera.
let down: { x: number; y: number } | null = null;
let dragging: { p: Placed; plane: THREE.Plane } | null = null;

app.addEventListener(
  "pointerdown",
  (e) => {
    if (e.target !== renderer.domElement) return;
    down = { x: e.clientX, y: e.clientY };
    const p = hitPlaced(e);
    if (p && !activeItem) {
      selectedObject = p;
      dragging = { p, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(p.surface.normal, p.surface.center) };
      controls.enabled = false;
      renderer.domElement.setPointerCapture(e.pointerId);
      updateUi();
    }
  },
  { capture: true },
);

app.addEventListener("pointermove", (e) => {
  if (!dragging) return;
  const point = rayFrom(e).ray.intersectPlane(dragging.plane, new THREE.Vector3());
  if (point) poseOnSurface(dragging.p, point);
});

app.addEventListener("pointerup", (e) => {
  const wasTap = down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8;
  down = null;
  if (dragging) {
    dragging = null;
    controls.enabled = true;
    return;
  }
  if (!wasTap || e.target !== renderer.domElement) return;

  const hit = hitSurface(e);
  if (activeItem && hit) {
    const p: Placed = { mesh: buildMesh(activeItem), item: activeItem, surface: hit.surface, angle: 0 };
    poseOnSurface(p, hit.point);
    scene.add(p.mesh);
    placed.push(p);
    selectedObject = p;
    activeItem = null; // one placement per selection; pick again to add another
    renderCatalog();
  } else if (mode === "3d") {
    selectedSurface = hit?.surface ?? null;
    selectedObject = null;
  } else {
    selectedObject = null;
  }
  updateUi();
});

// ---------- room + splat alignment ----------
// Until the server sends the room's planes, the user lines the splat up with
// the box room by eye. Settings are saved per file name.
interface Align { flip: boolean; rotY: number; scale: number; x: number; y: number; z: number; w: number; h: number; d: number }
const DEFAULT_ALIGN: Align = { flip: false, rotY: 0, scale: 1, x: 0, y: 0, z: 0, w: 4, h: 2.5, d: 5 };
// Measured for the sample room (Mip-NeRF 360 "room"): it is stored upside
// down; floor at -1.8, ceiling ~2.8, side walls at x -2.75 / 3.25, window
// wall at z -5 (scene units, after flipping). Scale 0.56 gives a 2.6 m ceiling.
const PRESETS: Record<string, Partial<Align>> = {
  "room.splat": { flip: true, scale: 0.56, x: -0.14, y: 1.0, z: 0.3, w: 3.4, h: 2.6, d: 5 },
};

let splat: SplatMesh | null = null;
let splatName = "";
let align: Align = { ...DEFAULT_ALIGN };

function rebuildRoom(): void {
  for (const s of surfaces) scene.remove(s.mesh);
  surfaces = createBoxRoom(align.w, align.h, align.d);
  for (const s of surfaces) {
    scene.add(s.mesh);
    (s.mesh.material as THREE.MeshStandardMaterial).opacity = splat ? 0.08 : 1;
    s.mesh.visible = mode === "3d" || s.name === selectedSurface?.name;
  }
  // Keep selections and placed parts attached to the surface with the same name.
  const byName = (n?: string) => surfaces.find((s) => s.name === n) ?? null;
  selectedSurface = byName(selectedSurface?.name);
  for (const p of placed) {
    p.surface = byName(p.surface.name)!;
    poseOnSurface(p, p.mesh.position.clone());
  }
  updateUi();
}

function applyAlign(): void {
  if (splat) {
    splat.rotation.order = "YXZ"; // flip first, then turn around the vertical axis
    splat.rotation.set(align.flip ? Math.PI : 0, THREE.MathUtils.degToRad(align.rotY), 0);
    splat.scale.setScalar(align.scale);
    splat.position.set(align.x, align.y, align.z);
  }
  if (splatName) localStorage.setItem(`vvs-align:${splatName}`, JSON.stringify(align));
}

function showSplat(mesh: SplatMesh, name: string): void {
  if (splat) scene.remove(splat);
  splat = mesh;
  splatName = name;
  scene.add(mesh);
  const stored = localStorage.getItem(`vvs-align:${name}`);
  align = { ...DEFAULT_ALIGN, ...PRESETS[name], ...(stored ? JSON.parse(stored) : {}) };
  applyAlign();
  rebuildRoom();
  syncAlignPanel();
  hint.textContent = "Laddar rummet…";
  mesh.initialized.then(() => updateUi());
}


$<HTMLInputElement>("file-input").onchange = async (e) => {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (!file) return;
  showSplat(new SplatMesh({ fileBytes: await file.arrayBuffer(), fileName: file.name }), file.name);
};

$("sample-btn").onclick = async () => {
  const url = "samples/room.splat";
  const ok = await fetch(url, { method: "HEAD" }).then((r) => r.ok && !r.headers.get("content-type")?.includes("html"), () => false);
  if (!ok) {
    hint.textContent = "Exempelrummet saknas. Kör: npm run sample";
    return;
  }
  showSplat(new SplatMesh({ url }), "room.splat");
};

// Alignment panel: one slider per field.
const alignPanel = $("align");
const SLIDERS: [keyof Align, string, number, number, number][] = [
  ["rotY", "Vrid (°)", -180, 180, 1],
  ["scale", "Skala", 0.01, 2, 0.005],
  ["x", "Flytta X", -10, 10, 0.05],
  ["y", "Flytta Y", -10, 10, 0.05],
  ["z", "Flytta Z", -10, 10, 0.05],
  ["w", "Rum bredd (m)", 1, 15, 0.1],
  ["h", "Rum höjd (m)", 1.8, 5, 0.05],
  ["d", "Rum djup (m)", 1, 15, 0.1],
];
const inputs = new Map<keyof Align, HTMLInputElement>();
for (const [key, label, min, max, step] of SLIDERS) {
  const row = document.createElement("label");
  row.textContent = label;
  const input = Object.assign(document.createElement("input"), { type: "range", min, max, step });
  const out = document.createElement("output");
  input.oninput = () => {
    (align[key] as number) = Number(input.value);
    out.textContent = input.value;
    applyAlign();
    if (key === "w" || key === "h" || key === "d") rebuildRoom();
  };
  row.append(input, out);
  alignPanel.append(row);
  inputs.set(key, input);
}
const flipBox = $<HTMLInputElement>("flip");
flipBox.onchange = () => {
  align.flip = flipBox.checked;
  applyAlign();
};

function syncAlignPanel(): void {
  flipBox.checked = align.flip;
  for (const [key, input] of inputs) {
    input.value = String(align[key]);
    (input.nextElementSibling as HTMLOutputElement).textContent = input.value;
  }
}

$("align-btn").onclick = () => alignPanel.classList.toggle("hidden");
$("align-reset").onclick = () => {
  align = { ...DEFAULT_ALIGN, ...PRESETS[splatName] };
  applyAlign();
  rebuildRoom();
  syncAlignPanel();
};

// ---------- loop ----------
window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

renderer.setAnimationLoop(() => {
  controls.update();
  renderer.render(scene, camera);
});

renderCatalog();
rebuildRoom();
syncAlignPanel();

const splatUrl = new URLSearchParams(location.search).get("splat");
if (splatUrl) showSplat(new SplatMesh({ url: splatUrl }), splatUrl.split("/").pop()!);

// Dev-only handle for automated checks (scripts/phone-sim.mjs).
if (import.meta.env.DEV) Object.assign(window, { __viewer: { THREE, scene, camera, getControls: () => controls, getSplat: () => splat, getSurfaces: () => surfaces } });
