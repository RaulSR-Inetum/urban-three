import type { FeatureType, GeoFeature, GeometryKind, LocalCoord } from "../types";
import { toLocal } from "../projection";

const s = (v: unknown): string => String(v ?? "").toLowerCase();

/** Jerarquía de viario para anchura de render. */
const ROAD_RANK: Record<string, string> = {
  motorway: "motorway",
  trunk: "trunk",
  primary: "primary",
  secondary: "secondary",
  tertiary: "tertiary",
  residential: "residential",
  living_street: "residential",
  service: "service",
  unclassified: "residential",
};

/** Deriva el tipo de feature a partir de tags OSM/GeoJSON. */
export function classify(props: Record<string, unknown>): FeatureType {
  const highway = s(props.highway);
  const railway = s(props.railway);

  // Transporte (relaciones de ruta).
  const route = s(props.route);
  if (route === "bus" || route === "tram" || route === "subway" || route === "train")
    return "transit";
  if (railway === "tram" || railway === "subway" || railway === "light_rail")
    return "transit";

  // Carril bus.
  if (
    s(props["bus:lanes"]) ||
    s(props.busway) ||
    s(props["lanes:psv"]) ||
    props.psv === "yes"
  )
    return "buslane";

  // Ciclovía.
  if (highway === "cycleway" || s(props.cycleway) || props.bicycle === "designated")
    return "cycleway";

  // Zona peatonal.
  if (
    highway === "pedestrian" ||
    highway === "footway" ||
    highway === "path" ||
    s(props.foot) === "designated"
  )
    return "pedestrian";

  // Viario.
  if (highway || railway) return "road";

  // Parking.
  if (s(props.amenity) === "parking" || s(props.parking)) return "parking";

  // Energía solar / fotovoltaica.
  if (
    s(props["generator:source"]) === "solar" ||
    s(props.power) === "plant" && s(props["plant:source"]) === "solar" ||
    s(props.man_made) === "solar_panel"
  )
    return "solar";

  // Huerto urbano.
  if (
    s(props.landuse) === "allotments" ||
    s(props.leisure) === "garden" ||
    s(props.garden) === "community"
  )
    return "garden";

  // Zona de sombra (pérgolas, arbolado tabular — marcado explícito).
  if (s(props.shade) === "yes" || s(props.man_made) === "canopy") return "shade";

  // Zonas verdes.
  const leisure = s(props.leisure);
  const landuse = s(props.landuse);
  const natural = s(props.natural);
  if (
    leisure === "park" ||
    leisure === "pitch" ||
    landuse === "grass" ||
    landuse === "forest" ||
    landuse === "recreation_ground" ||
    natural === "wood" ||
    natural === "scrub"
  )
    return "green";

  // Agua.
  if (natural === "water" || s(props.water) || props.waterway) return "water";

  return "building";
}

/** Subtipo para viario/transporte (jerarquía o modo). */
export function subtypeOf(type: FeatureType, props: Record<string, unknown>): string | undefined {
  if (type === "road") return ROAD_RANK[s(props.highway)] ?? "residential";
  if (type === "transit") return s(props.route) || s(props.railway) || "bus";
  return undefined;
}

/** Altura estimada para edificios (levels → metros, ~3 m por planta). */
function estimateHeight(props: Record<string, unknown>): number | undefined {
  const h = Number(props.height ?? props["building:height"]);
  if (!Number.isNaN(h) && h > 0) return h;
  const levels = Number(props["building:levels"]);
  if (!Number.isNaN(levels) && levels > 0) return levels * 3;
  return undefined;
}

function ringToLocal(ring: number[][]): LocalCoord[] {
  return ring.map(([lon, lat]) => toLocal([lon, lat]));
}

/** Elimina vértices consecutivos duplicados (geometría degenerada). */
function dedupe(coords: LocalCoord[]): LocalCoord[] {
  const out: LocalCoord[] = [];
  for (const c of coords) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(c[0] - last[0], c[1] - last[1]) > 1e-6) out.push(c);
  }
  return out;
}

/** Parsea un FeatureCollection GeoJSON a GeoFeature[] normalizado. */
export function parseGeoJSON(gj: GeoJSON.FeatureCollection): GeoFeature[] {
  const out: GeoFeature[] = [];
  gj.features.forEach((f, i) => {
    const props = (f.properties ?? {}) as Record<string, unknown>;
    const type = classify(props);
    const id = String(f.id ?? `f${i}`);
    const g = f.geometry;
    if (!g) return;

    /** Parte normalizada → GeoFeature, validando degeneradas. */
    const push = (
      suffix: string,
      geometry: GeometryKind,
      coords: LocalCoord[]
    ): void => {
      if (geometry === "line" && coords.length < 2) return;
      if (geometry === "polygon" && coords.length < 3) return;
      if (geometry === "point" && coords.length < 1) return;
      out.push({
        id: suffix ? `${id}#${suffix}` : id,
        type,
        geometry,
        coords,
        props,
        subtype: subtypeOf(type, props),
        height: type === "building" ? estimateHeight(props) ?? 9 : undefined,
      });
    };

    switch (g.type) {
      case "Point":
        push("", "point", [toLocal(g.coordinates as [number, number])]);
        break;
      case "MultiPoint":
        (g.coordinates as number[][]).forEach((c, k) =>
          push(String(k), "point", [toLocal(c as [number, number])])
        );
        break;
      case "LineString":
        push("", "line", dedupe(ringToLocal(g.coordinates as number[][])));
        break;
      case "MultiLineString":
        (g.coordinates as number[][][]).forEach((line, k) =>
          push(String(k), "line", dedupe(ringToLocal(line)))
        );
        break;
      case "Polygon":
        // Solo el anillo exterior (índice 0); huecos no soportados aún.
        push("", "polygon", dedupe(ringToLocal((g.coordinates as number[][][])[0])));
        break;
      case "MultiPolygon":
        (g.coordinates as number[][][][]).forEach((poly, k) =>
          push(String(k), "polygon", dedupe(ringToLocal(poly[0])))
        );
        break;
      default:
        return; // GeometryCollection y otros no soportados.
    }
  });
  return out;
}

/** Carga un GeoJSON desde una URL y lo normaliza. */
export async function loadGeoJSON(url: string): Promise<GeoFeature[]> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`No se pudo cargar ${url}: ${res.status}`);
  return parseGeoJSON(await res.json());
}
