// Component catalog. For now: hand-written list of VVS parts drawn as simple
// primitives. Later this list comes from the server (scraped supplier data).

export type Shape = "box" | "cylinder" | "sphere";

export interface CatalogItem {
  id: string;
  name: string;
  category: string;
  shape: Shape;
  /** Size in metres: box = [w, h, d], cylinder = [radius, length], sphere = [radius]. */
  size: number[];
  color: string;
  /** Cylinders lie along the surface by default; upright ones stand on it. */
  upright?: boolean;
}

export const CATALOG: CatalogItem[] = [
  { id: "pipe-cu-15", name: "Kopparrör 15 mm (1 m)", category: "Rör", shape: "cylinder", size: [0.0075, 1], color: "#b87333" },
  { id: "pipe-cu-22", name: "Kopparrör 22 mm (1 m)", category: "Rör", shape: "cylinder", size: [0.011, 1], color: "#b87333" },
  { id: "pipe-pex-16", name: "PEX-rör 16 mm (1 m)", category: "Rör", shape: "cylinder", size: [0.008, 1], color: "#e8e8e8" },
  { id: "drain-110", name: "Avloppsrör 110 mm (1 m)", category: "Avlopp", shape: "cylinder", size: [0.055, 1], color: "#7a7f86" },
  { id: "elbow-90", name: "Böj 90°", category: "Kopplingar", shape: "sphere", size: [0.02], color: "#c9a227" },
  { id: "tee", name: "T-koppling", category: "Kopplingar", shape: "sphere", size: [0.022], color: "#c9a227" },
  { id: "valve", name: "Kulventil", category: "Ventiler", shape: "box", size: [0.05, 0.05, 0.08], color: "#d33f3f" },
  { id: "floor-drain", name: "Golvbrunn", category: "Avlopp", shape: "box", size: [0.2, 0.02, 0.2], color: "#9aa0a6" },
  { id: "mixer", name: "Blandare", category: "Armatur", shape: "box", size: [0.15, 0.1, 0.08], color: "#cfd6dc" },
  { id: "water-heater", name: "Varmvattenberedare", category: "Värme", shape: "cylinder", size: [0.25, 1.2], color: "#f2f2f2", upright: true },
];

export function searchCatalog(query: string): CatalogItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return CATALOG;
  return CATALOG.filter((i) => `${i.name} ${i.category}`.toLowerCase().includes(q));
}
