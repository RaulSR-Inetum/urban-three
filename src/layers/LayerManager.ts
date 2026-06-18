import { bus } from "@/core/EventBus";
import type { FeatureType, GeoFeature } from "@/gis/types";
import { geoStore } from "@/gis/GeoStore";
import { DEFAULT_LAYERS, type LayerDef } from "./types";

/** Gestiona visibilidad, orden y estilo de las capas lógicas. */
export class LayerManager {
  private layers = new Map<FeatureType, LayerDef>();

  constructor(defs: LayerDef[] = DEFAULT_LAYERS) {
    for (const d of defs) this.layers.set(d.type, { ...d });
  }

  list(): LayerDef[] {
    return [...this.layers.values()].sort((a, b) => a.zOrder - b.zOrder);
  }

  /** Registra una capa nueva (punto de extensión para plugins). */
  addLayer(def: LayerDef): void {
    this.layers.set(def.type, { ...def });
  }

  get(type: FeatureType): LayerDef | undefined {
    return this.layers.get(type);
  }

  isVisible(type: FeatureType): boolean {
    return this.layers.get(type)?.visible ?? false;
  }

  setVisible(type: FeatureType, visible: boolean): void {
    const l = this.layers.get(type);
    if (!l) return;
    l.visible = visible;
    bus.emit("layer:visibilityChanged", { layer: type, visible });
  }

  /** Features visibles de una capa, en orden de pintado. */
  visibleFeatures(): GeoFeature[] {
    const result: GeoFeature[] = [];
    for (const layer of this.list()) {
      if (layer.visible) result.push(...geoStore.byType(layer.type));
    }
    return result;
  }
}

export const layerManager = new LayerManager();
