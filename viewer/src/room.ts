import * as THREE from "three";

// A splat has no surfaces you can click on, so we keep a set of simple
// planes (floor, walls, ceiling) for picking and placing. For now they're a
// fixed box. Later the server should send the planes it finds in the scan.

export interface Surface {
  name: string;
  mesh: THREE.Mesh;
  /** Unit normal pointing into the room. */
  normal: THREE.Vector3;
  center: THREE.Vector3;
  width: number;
  height: number;
}

export function createBoxRoom(w = 4, h = 2.5, d = 5): Surface[] {
  const defs: { name: string; normal: [number, number, number]; center: [number, number, number]; size: [number, number] }[] = [
    { name: "Golv", normal: [0, 1, 0], center: [0, 0, 0], size: [w, d] },
    { name: "Tak", normal: [0, -1, 0], center: [0, h, 0], size: [w, d] },
    { name: "Vägg N", normal: [0, 0, 1], center: [0, h / 2, -d / 2], size: [w, h] },
    { name: "Vägg S", normal: [0, 0, -1], center: [0, h / 2, d / 2], size: [w, h] },
    { name: "Vägg V", normal: [1, 0, 0], center: [-w / 2, h / 2, 0], size: [d, h] },
    { name: "Vägg Ö", normal: [-1, 0, 0], center: [w / 2, h / 2, 0], size: [d, h] },
  ];

  return defs.map((def) => {
    const normal = new THREE.Vector3(...def.normal);
    const center = new THREE.Vector3(...def.center);
    const mat = new THREE.MeshStandardMaterial({ color: 0xd9d4c7, side: THREE.FrontSide, transparent: true, opacity: 1 });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(def.size[0], def.size[1]), mat);
    mesh.position.copy(center);
    mesh.lookAt(center.clone().add(normal)); // plane's +Z faces into the room
    mesh.receiveShadow = true;
    mesh.userData.surfaceName = def.name;
    return { name: def.name, mesh, normal, center, width: def.size[0], height: def.size[1] };
  });
}
