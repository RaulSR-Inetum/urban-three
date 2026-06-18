/** Tipos GIS normalizados: única forma de los datos dentro de la app. */

export type FeatureType =
  | "road"
  | "transit"
  | "green"
  | "building"
  | "water"
  | "cycleway"
  | "pedestrian"
  | "parking"
  | "buslane"
  | "garden"
  | "shade"
  | "solar";

export type GeometryKind = "point" | "line" | "polygon";

/** Coordenadas en metros, proyectadas al sistema local (no lon/lat). */
export type LocalCoord = [number, number];

export interface GeoFeature {
  id: string;
  type: FeatureType;
  geometry: GeometryKind;
  /** Anillo/línea/punto en coordenadas locales (metros). */
  coords: LocalCoord[];
  /** Propiedades originales (OSM tags, etc.). */
  props: Record<string, unknown>;
  /** Subtipo (p. ej. jerarquía de viario: primary, secondary…). */
  subtype?: string;
  /** Altura en metros para extrusión 3D (edificios). */
  height?: number;
}
