import { bus } from "@/core/EventBus";
import type { GeoFeature } from "./types";

/**
 * Fuente única de verdad de los datos GIS. Las vistas 2D/3D leen de aquí;
 * la edición muta este store y emite eventos para re-renderizar.
 */
export class GeoStore {
  private features = new Map<string, GeoFeature>();

  load(features: GeoFeature[]): void {
    this.features.clear();
    for (const f of features) this.features.set(f.id, f);
    bus.emit("gis:loaded", { count: this.features.size });
  }

  add(feature: GeoFeature): void {
    this.features.set(feature.id, feature);
    bus.emit("gis:featureAdded", { id: feature.id });
  }

  update(id: string, patch: Partial<GeoFeature>): void {
    const f = this.features.get(id);
    if (!f) return;
    this.features.set(id, { ...f, ...patch, id });
    bus.emit("gis:featureUpdated", { id });
  }

  remove(id: string): void {
    if (this.features.delete(id)) bus.emit("gis:featureRemoved", { id });
  }

  clear(): void {
    this.features.clear();
    bus.emit("gis:cleared", undefined);
  }

  get(id: string): GeoFeature | undefined {
    return this.features.get(id);
  }

  all(): GeoFeature[] {
    return [...this.features.values()];
  }

  byType(type: GeoFeature["type"]): GeoFeature[] {
    return this.all().filter((f) => f.type === type);
  }
}

export const geoStore = new GeoStore();
