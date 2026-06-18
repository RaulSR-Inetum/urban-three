import osmtogeojson from "osmtogeojson";
import type { GeoFeature } from "../types";
import { parseGeoJSON } from "./geojson";
import { bboxKey, getCached, setCached } from "../cache";
import { geocode } from "../geocode";
import { setOrigin } from "../projection";

const OVERPASS_URL = "https://overpass-api.de/api/interpreter";

/** Construye la query Overpass para una bbox con cobertura urbana amplia. */
function buildQuery(bbox: [number, number, number, number]): string {
  const b = bbox.join(",");
  return `
    [out:json][timeout:30];
    (
      way["building"](${b});
      relation["building"]["type"="multipolygon"](${b});
      way["highway"](${b});
      way["railway"~"tram|subway|light_rail|rail"](${b});
      way["cycleway"](${b});
      way["highway"="cycleway"](${b});
      way["highway"~"pedestrian|footway|path"](${b});
      way["amenity"="parking"](${b});
      way["leisure"~"park|garden|pitch|recreation_ground"](${b});
      way["landuse"~"grass|forest|allotments|recreation_ground"](${b});
      way["natural"~"water|wood|scrub"](${b});
      way["man_made"~"solar_panel|canopy"](${b});
      way["generator:source"="solar"](${b});
    );
    out body geom;`;
}

/**
 * Consulta Overpass para una bbox [s, w, n, e], con cache en IndexedDB.
 * Normaliza el resultado a GeoFeature[]. Uso opcional (online).
 */
export async function loadFromOverpass(
  bbox: [number, number, number, number],
  opts: { useCache?: boolean } = {}
): Promise<GeoFeature[]> {
  const useCache = opts.useCache ?? true;
  const key = bboxKey(bbox);

  let osm = useCache ? await getCached(key) : null;
  if (!osm) {
    const res = await fetch(OVERPASS_URL, {
      method: "POST",
      body: "data=" + encodeURIComponent(buildQuery(bbox)),
    });
    if (!res.ok) throw new Error(`Overpass error: ${res.status}`);
    osm = await res.json();
    if (useCache) await setCached(key, osm);
  }

  const gj = osmtogeojson(osm) as GeoJSON.FeatureCollection;
  return parseGeoJSON(gj);
}

/** bbox [s, w, n, e] alrededor de un centro [lon, lat] con radio en metros. */
export function bboxAround(
  center: [number, number],
  radiusM: number
): [number, number, number, number] {
  const [lon, lat] = center;
  const dLat = radiusM / 111_320;
  const dLon = radiusM / (111_320 * Math.cos((lat * Math.PI) / 180));
  return [lat - dLat, lon - dLon, lat + dLat, lon + dLon];
}

/** Resultado de cargar una zona: features + contexto geográfico. */
export interface AreaLoad {
  features: GeoFeature[];
  bbox: [number, number, number, number];
  center: [number, number];
  name: string;
}

/** Lado máximo (grados) de bbox antes de acotar a un radio razonable. */
const MAX_BBOX_DEG = 0.03; // ~3 km

/** Acota una bbox demasiado grande alrededor de su centro. */
function clampBBox(
  bbox: [number, number, number, number]
): { bbox: [number, number, number, number]; center: [number, number] } {
  const [s, w, n, e] = bbox;
  const center: [number, number] = [(w + e) / 2, (s + n) / 2];
  if (n - s > MAX_BBOX_DEG || e - w > MAX_BBOX_DEG) {
    return { bbox: bboxAround(center, 1500), center };
  }
  return { bbox, center };
}

/**
 * Carga una zona a partir de un nombre de lugar (Nominatim → bbox → Overpass).
 * Acota bboxes muy grandes para no saturar Overpass.
 */
export async function loadFromLocation(query: string): Promise<AreaLoad | null> {
  const geo = await geocode(query);
  if (!geo) return null;
  const { bbox, center } = clampBBox(geo.bbox);
  // Re-centra el origen local ANTES de proyectar para mantener coords pequeñas.
  setOrigin(center);
  const features = await loadFromOverpass(bbox);
  return { features, bbox, center, name: geo.displayName };
}

