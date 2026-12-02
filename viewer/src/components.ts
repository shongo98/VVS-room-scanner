import * as THREE from "three";
import type { CatalogItem } from "./catalog";
import type { Surface } from "./room";

const UP = new THREE.Vector3(0, 1, 0);

/** Builds a mesh with local +Y as "away from the surface". */
export function buildMesh(item: CatalogItem): THREE.Mesh {
  let geo: THREE.BufferGeometry;
  const [a, b = a, c = a] = item.size;
  switch (item.shape) {
    case "box":
      geo = new THREE.BoxGeometry(a, b, c);
      break;
    case "sphere":
      geo = new THREE.SphereGeometry(a, 24, 16);
      break;
    case "cylinder":
      geo = new THREE.CylinderGeometry(a, a, b, 24);
      if (!item.upright) geo.rotateZ(Math.PI / 2); // lie along the surface (local X)
      break;
  }
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: item.color, metalness: 0.3, roughness: 0.5 }));
  mesh.castShadow = true;
  return mesh;
}

/** Distance from the object's origin to the surface it rests on. */
function heightAboveSurface(item: CatalogItem): number {
  const [a, b = a] = item.size;
  if (item.shape === "box") return b / 2;
  if (item.shape === "cylinder") return item.upright ? b / 2 : a;
  return a;
}

export interface Placed {
  mesh: THREE.Mesh;
  item: CatalogItem;
  surface: Surface;
  /** Rotation around the surface normal, radians. */
  angle: number;
}

/** Puts a placed object at `point` on its surface, facing out of it. */
export function poseOnSurface(p: Placed, point: THREE.Vector3): void {
  const s = p.surface;
  // Keep the object inside the surface rectangle.
  const local = s.mesh.worldToLocal(point.clone());
  local.x = THREE.MathUtils.clamp(local.x, -s.width / 2, s.width / 2);
  local.y = THREE.MathUtils.clamp(local.y, -s.height / 2, s.height / 2);
  const onPlane = s.mesh.localToWorld(new THREE.Vector3(local.x, local.y, 0));

  p.mesh.position.copy(onPlane).addScaledVector(s.normal, heightAboveSurface(p.item));
  p.mesh.quaternion.setFromUnitVectors(UP, s.normal);
  p.mesh.rotateY(p.angle);
}
