import type { FeatureType } from "@/gis/types";
import type { AssetCategory } from "./UrbanObject";

/**
 * Reglas de coherencia semántica capa (FeatureType) → categorías de assets.
 * Define qué mobiliario puede colocarse sobre cada tipo de superficie y qué
 * categorías se auto-sugieren al usuario. GIS sigue siendo la fuente de verdad:
 * estas reglas solo filtran/validan, no mutan datos.
 */
export const FEATURE_ASSET_RULES: Partial<
  Record<FeatureType, AssetCategory[]>
> = {
  green: ["tree", "bench", "court"],
  garden: ["tree", "bench"],
  parking: ["car", "shade", "ev_charger"],
  pedestrian: ["bench", "lamp", "tree"],
  shade: ["shade", "bench"],
  solar: ["solar"],
  transit: ["shelter", "lamp"],
  buslane: ["shelter"],
};

/** Tipos sobre los que NO se permite colocar mobiliario. */
const FORBIDDEN: FeatureType[] = ["water", "building"];

/** Categorías permitidas sobre una capa (vacío = todas salvo prohibidas). */
export function allowedCategories(type: FeatureType): AssetCategory[] | "all" {
  if (FORBIDDEN.includes(type)) return [];
  return FEATURE_ASSET_RULES[type] ?? "all";
}

/** ¿Puede colocarse un asset de esta categoría sobre este tipo de capa? */
export function canPlaceCategoryOn(
  category: AssetCategory,
  type: FeatureType
): boolean {
  const allowed = allowedCategories(type);
  if (allowed === "all") return true;
  return allowed.includes(category);
}
