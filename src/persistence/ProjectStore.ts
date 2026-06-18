import { openDB, type IDBPDatabase } from "idb";
import type * as THREE from "three";
import { geoStore } from "@/gis/GeoStore";
import { assetRegistry } from "@/assets/AssetRegistry";
import { bus } from "@/core/EventBus";
import type { GeoFeature } from "@/gis/types";
import type { AssetDef, PlacedAsset } from "@/assets/UrbanObject";

interface ProjectData {
  name: string;
  features: GeoFeature[];
  assets: PlacedAsset[];
  customAssets: AssetDef[];
  locationName: string;
  center: [number, number] | null;
  bbox: [number, number, number, number] | null;
  savedAt: number;
}

const DB_NAME = "urban-modeler";
const STORE = "projects";

/** Contexto geográfico de la zona activa, inyectado por App. */
export interface GeoContext {
  locationName: string;
  center: [number, number] | null;
  bbox: [number, number, number, number] | null;
}

/** Persistencia local-first: IndexedDB + import/export de archivo JSON. */
export class ProjectStore {
  private dbp: Promise<IDBPDatabase>;
  /** Contexto geográfico actual (lo provee App). */
  private geoCtx: GeoContext = { locationName: "", center: null, bbox: null };
  /** Callback para restaurar contexto geográfico al cargar. */
  onRestoreContext: ((ctx: GeoContext) => void) | null = null;

  constructor() {
    this.dbp = openDB(DB_NAME, 1, {
      upgrade(db) {
        db.createObjectStore(STORE, { keyPath: "name" });
      },
    });
  }

  /** Registra el contexto geográfico activo para incluirlo en el snapshot. */
  setContext(ctx: GeoContext): void {
    this.geoCtx = ctx;
  }

  private snapshot(name: string): ProjectData {
    return {
      name,
      features: geoStore.all(),
      assets: assetRegistry.placedAssets(),
      customAssets: assetRegistry.customDefs(),
      locationName: this.geoCtx.locationName,
      center: this.geoCtx.center,
      bbox: this.geoCtx.bbox,
      savedAt: Date.now(),
    };
  }

  async save(name: string): Promise<void> {
    const db = await this.dbp;
    await db.put(STORE, this.snapshot(name));
    bus.emit("project:saved", { name });
  }

  async load(name: string, assetParent: THREE.Object3D): Promise<boolean> {
    const db = await this.dbp;
    const data = (await db.get(STORE, name)) as ProjectData | undefined;
    if (!data) return false;
    for (const def of data.customAssets ?? []) assetRegistry.registerFromJSON(def);
    geoStore.load(data.features);
    assetRegistry.restore(assetParent, data.assets);
    this.applyContext(data);
    bus.emit("project:loaded", { name });
    return true;
  }

  /** Restaura el contexto geográfico de un proyecto cargado. */
  private applyContext(data: ProjectData): void {
    const ctx: GeoContext = {
      locationName: data.locationName ?? "",
      center: data.center ?? null,
      bbox: data.bbox ?? null,
    };
    this.geoCtx = ctx;
    this.onRestoreContext?.(ctx);
  }

  async list(): Promise<string[]> {
    const db = await this.dbp;
    return (await db.getAllKeys(STORE)) as string[];
  }

  /** Exporta el proyecto como descarga JSON. */
  exportFile(name: string): void {
    const blob = new Blob([JSON.stringify(this.snapshot(name), null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${name}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  /** Importa un proyecto desde un File JSON. */
  async importFile(file: File, assetParent: THREE.Object3D): Promise<void> {
    const data = JSON.parse(await file.text()) as ProjectData;
    for (const def of data.customAssets ?? []) assetRegistry.registerFromJSON(def);
    geoStore.load(data.features);
    assetRegistry.restore(assetParent, data.assets ?? []);
    this.applyContext(data);
    bus.emit("project:loaded", { name: data.name });
  }
}

export const projectStore = new ProjectStore();
