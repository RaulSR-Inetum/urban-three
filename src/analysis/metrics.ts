import type { FeatureType, GeoFeature, LocalCoord } from "@/gis/types";

export interface UrbanMetrics {
  /** % de superficie verde (parques + huertos) sobre el área de estudio. */
  greenCoveragePct: number;
  /** % de huella edificada sobre el área de estudio. */
  buildingDensityPct: number;
  /** Distancia media (m) de cada edificio a la ruta de transporte más cercana. */
  avgTransitDistanceM: number;
}

const GREEN_TYPES: FeatureType[] = ["green", "garden"];
const TRANSIT_TYPES: FeatureType[] = ["transit", "buslane"];

/** Área absoluta (m²) de un anillo (coordenadas en metros). */
function area(ring: LocalCoord[]): number {
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % ring.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) / 2;
}

function centroid(ring: LocalCoord[]): LocalCoord {
  let x = 0;
  let y = 0;
  for (const [px, py] of ring) {
    x += px;
    y += py;
  }
  return [x / ring.length, y / ring.length];
}

function distSegment(
  [px, py]: LocalCoord,
  [ax, ay]: LocalCoord,
  [bx, by]: LocalCoord
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(px - ax, py - ay);
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function distToLines(p: LocalCoord, lines: LocalCoord[][]): number {
  let min = Infinity;
  for (const line of lines) {
    for (let i = 0; i < line.length - 1; i++) {
      min = Math.min(min, distSegment(p, line[i], line[i + 1]));
    }
  }
  return min;
}

/** bbox [minX, minY, maxX, maxY] de todas las features. */
function bbox(features: GeoFeature[]): [number, number, number, number] {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const f of features) {
    for (const [x, y] of f.coords) {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
  return [minX, minY, maxX, maxY];
}

/** Calcula métricas urbanas básicas a partir de las features del GeoStore. */
export function computeMetrics(features: GeoFeature[]): UrbanMetrics {
  if (features.length === 0)
    return { greenCoveragePct: 0, buildingDensityPct: 0, avgTransitDistanceM: 0 };

  const [minX, minY, maxX, maxY] = bbox(features);
  const studyArea = Math.max(1, (maxX - minX) * (maxY - minY));

  let greenArea = 0;
  let builtArea = 0;
  const buildings: LocalCoord[] = [];
  const transit: LocalCoord[][] = [];

  for (const f of features) {
    if (f.geometry === "polygon" && GREEN_TYPES.includes(f.type))
      greenArea += area(f.coords);
    if (f.geometry === "polygon" && f.type === "building") {
      builtArea += area(f.coords);
      buildings.push(centroid(f.coords));
    }
    if (f.geometry === "line" && TRANSIT_TYPES.includes(f.type))
      transit.push(f.coords);
  }

  const avgTransitDistanceM =
    buildings.length && transit.length
      ? buildings.reduce((sum, c) => sum + distToLines(c, transit), 0) /
        buildings.length
      : 0;

  return {
    greenCoveragePct: (greenArea / studyArea) * 100,
    buildingDensityPct: (builtArea / studyArea) * 100,
    avgTransitDistanceM,
  };
}
