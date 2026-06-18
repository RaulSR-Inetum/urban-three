import * as THREE from "three";
import type { FeatureType, GeoFeature, LocalCoord } from "@/gis/types";

/** Offset vertical (m) para superficies planas por tipo, evita z-fighting. */
const FLAT_Y: Partial<Record<FeatureType, number>> = {
  water: 0.02,
  green: 0.04,
  garden: 0.05,
  parking: 0.06,
  pedestrian: 0.07,
  shade: 0.08,
  solar: 0.09,
};

/** Radio (m) del tubo para features lineales. */
function lineRadius(f: GeoFeature): number {
  if (f.type === "transit") return 1.2;
  if (f.type === "cycleway") return 0.7;
  if (f.type === "buslane") return 1.4;
  switch (f.subtype) {
    case "motorway":
    case "trunk":
      return 4;
    case "primary":
      return 3;
    case "secondary":
      return 2.2;
    case "tertiary":
      return 1.6;
    case "service":
      return 1;
    default:
      return 1.4;
  }
}

/** Elimina vértices coincidentes consecutivos y el cierre redundante. */
function cleanRing(coords: LocalCoord[], closeRing: boolean): LocalCoord[] {
  const out: LocalCoord[] = [];
  for (const c of coords) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(c[0] - last[0], c[1] - last[1]) > 1e-6) out.push(c);
  }
  if (closeRing && out.length > 1) {
    const a = out[0];
    const b = out[out.length - 1];
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6) out.pop();
  }
  return out;
}

/** Área absoluta (m²) de un anillo por la fórmula del cordón. */
function polygonArea(ring: LocalCoord[]): number {
  let area = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % ring.length];
    area += x1 * y2 - x2 * y1;
  }
  return Math.abs(area) / 2;
}

/** Convierte un footprint (anillo en metros) en una malla extruida. */
export function extrudeFootprint(
  coords: LocalCoord[],
  height: number,
  color = 0xb0bec5
): THREE.Mesh {
  const shape = new THREE.Shape();
  coords.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.5, height),
    bevelEnabled: false,
  });
  // El shape está en plano XY; lo tumbamos a XZ con Y = altura.
  geo.rotateX(-Math.PI / 2);

  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0 })
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Crea una superficie plana (parques, agua…) a partir de un polígono. */
export function flatPolygon(
  coords: LocalCoord[],
  color: number,
  y = 0.05
): THREE.Mesh {
  const shape = new THREE.Shape();
  coords.forEach(([x, yy], i) => (i ? shape.lineTo(x, yy) : shape.moveTo(x, yy)));
  const geo = new THREE.ShapeGeometry(shape); // triangula con earcut internamente
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ color, roughness: 1, side: THREE.DoubleSide })
  );
  mesh.position.y = y;
  mesh.receiveShadow = true;
  return mesh;
}

/** Línea fina (fallback) cuando el tubo no es viable. */
export function lineFeature(
  coords: LocalCoord[],
  color: number,
  y = 0.1
): THREE.Line {
  const pts = coords.map(([x, z]) => new THREE.Vector3(x, y, z));
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  return new THREE.Line(geo, new THREE.LineBasicMaterial({ color }));
}

/** Tubo con grosor real para viario/rutas. Devuelve null si no es viable. */
export function tubeLine(
  coords: LocalCoord[],
  color: number,
  radius: number,
  y = 0.1
): THREE.Mesh | null {
  if (coords.length < 2) return null;
  const pts = coords.map(([x, z]) => new THREE.Vector3(x, y, z));
  try {
    const curve = new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0);
    const segments = Math.max(8, (pts.length - 1) * 8);
    const geo = new THREE.TubeGeometry(curve, segments, radius, 6, false);
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ color, roughness: 0.9 })
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  } catch {
    return null;
  }
}

/**
 * Despacha la feature al constructor de geometría adecuado.
 * Valida la geometría y maneja casos degenerados devolviendo null.
 */
export function buildMesh(f: GeoFeature, color: number): THREE.Object3D | null {
  if (f.geometry === "polygon") {
    const ring = cleanRing(f.coords, true);
    if (ring.length < 3 || polygonArea(ring) < 0.5) return null; // degenerada
    if (f.type === "building") {
      try {
        return extrudeFootprint(ring, f.height ?? 9, color);
      } catch {
        return flatPolygon(ring, color, 0.05); // fallback seguro
      }
    }
    return flatPolygon(ring, color, FLAT_Y[f.type] ?? 0.05);
  }

  if (f.geometry === "line") {
    const line = cleanRing(f.coords, false);
    if (line.length < 2) return null;
    return tubeLine(line, color, lineRadius(f)) ?? lineFeature(line, color);
  }

  return null; // point: sin geometría 3D dedicada
}
