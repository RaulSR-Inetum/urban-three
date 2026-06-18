import * as THREE from "three";

/** Categorías base del mobiliario urbano (alineadas con FeatureType). */
export type AssetCategory =
  | "bench"
  | "tree"
  | "lamp"
  | "court"
  | "shelter"
  | "car"
  | "ev_charger"
  | "shade"
  | "solar"
  | "custom"
  | (string & {});

/** Contrato de un asset urbano modular y reutilizable. */
export interface UrbanAsset {
  id: string;
  label: string;
  category: AssetCategory;
  /** Construye una nueva instancia (geometría procedural o GLTF cargado). */
  factory: (params?: Record<string, unknown>) => THREE.Object3D;
  /** Definición serializable (presente en assets data-driven: GLTF/box). */
  def?: AssetDef;
}

/** Definición data-driven de un asset, persistible en proyecto/JSON. */
export interface AssetDef {
  id: string;
  label: string;
  category: AssetCategory;
  source: "gltf" | "box";
  /** URL del modelo (source = gltf). */
  url?: string;
  /** Altura objetivo en metros para escalado automático. */
  targetHeight?: number;
  /** Color (source = box). */
  color?: number;
  defaultRotationY?: number;
  defaultScale?: number;
}

/** Instancia colocada en la escena, serializable para persistencia. */
export interface PlacedAsset {
  instanceId: string;
  assetId: string;
  position: [number, number, number];
  rotationY: number;
  /** Escala uniforme aplicada (1 por defecto). */
  scale?: number;
}
