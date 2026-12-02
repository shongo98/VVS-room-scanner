import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { SplatMesh } from "@sparkjsdev/spark";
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
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.01, 100);
camera.position.set(0, 1.6, 2);

scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 1.2));
const sun = new THREE.DirectionalLight(0xffffff, 1.2);
sun.position.set(1, 2.3, 1.5);
sun.castShadow = true;
scene.add(sun);

const surfaces = createBoxRoom();
for (const s of surfaces) scene.add(s.mesh);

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

// ---------- splat loading ----------
// Splat placement relative to the box room is a guess until the server sends
// the room planes along with the splat.
let splat: SplatMesh | null = null;

function showSplat(mesh: SplatMesh): void {
  if (splat) scene.remove(splat);
  splat = mesh;
  scene.add(mesh);
  // Keep the planes for picking but make them nearly invisible.
  for (const s of surfaces) (s.mesh.material as THREE.MeshStandardMaterial).opacity = 0.08;
}

const splatUrl = new URLSearchParams(location.search).get("splat");
if (splatUrl) showSplat(new SplatMesh({ url: splatUrl }));

$<HTMLInputElement>("file-input").onchange = async (e) => {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (!file) return;
  showSplat(new SplatMesh({ fileBytes: await file.arrayBuffer(), fileName: file.name }));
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
updateUi();
