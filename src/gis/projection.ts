import proj4 from "proj4";
import { config } from "@/core/config";
import type { LocalCoord } from "./types";

/**
 * Conversión geo ↔ coordenadas locales en metros, centradas en un origen
 * para mantener las coordenadas pequeñas (mejor precisión en three.js).
 * El origen es re-centrable para permitir cambiar de zona geográfica.
 */
proj4.defs(config.projection, config.projectionDef);
const transform = proj4("EPSG:4326", config.projection);

let origin = transform.forward(config.center) as [number, number];

/** Recoloca el origen local en un nuevo centro geográfico [lon, lat]. */
export function setOrigin(center: [number, number]): void {
  origin = transform.forward(center) as [number, number];
}

/** lon/lat (WGS84) → metros locales centrados en el origen. */
export function toLocal([lon, lat]: [number, number]): LocalCoord {
  const [x, y] = transform.forward([lon, lat]) as [number, number];
  return [x - origin[0], y - origin[1]];
}

/** metros locales → lon/lat (WGS84). */
export function toGeo([x, y]: LocalCoord): [number, number] {
  return transform.inverse([x + origin[0], y + origin[1]]) as [number, number];
}
