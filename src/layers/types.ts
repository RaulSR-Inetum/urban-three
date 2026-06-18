import type { FeatureType } from "@/gis/types";

/** Definición visual y de orden de una capa lógica. */
export interface LayerDef {
  type: FeatureType;
  label: string;
  /** Color de relleno/trazo en 2D y 3D. */
  color: number;
  /** Orden de pintado en 2D (mayor = encima). */
  zOrder: number;
  visible: boolean;
}

export const DEFAULT_LAYERS: LayerDef[] = [
  { type: "green", label: "Zonas verdes", color: 0x7cb342, zOrder: 1, visible: true },
  { type: "garden", label: "Huertos urbanos", color: 0x9ccc65, zOrder: 2, visible: true },
  { type: "water", label: "Agua", color: 0x4fc3f7, zOrder: 3, visible: true },
  { type: "shade", label: "Zonas de sombra", color: 0x8d6e63, zOrder: 4, visible: true },
  { type: "parking", label: "Aparcamiento", color: 0xbdbdbd, zOrder: 5, visible: true },
  { type: "solar", label: "Energía solar", color: 0x1565c0, zOrder: 6, visible: true },
  { type: "building", label: "Edificios", color: 0xb0bec5, zOrder: 7, visible: true },
  { type: "pedestrian", label: "Peatonal", color: 0xffb74d, zOrder: 8, visible: true },
  { type: "road", label: "Viario", color: 0x9e9e9e, zOrder: 9, visible: true },
  { type: "cycleway", label: "Ciclovías", color: 0x26a69a, zOrder: 10, visible: true },
  { type: "buslane", label: "Carril bus", color: 0xef6c00, zOrder: 11, visible: true },
  { type: "transit", label: "Transporte", color: 0xe53935, zOrder: 12, visible: true },
];
