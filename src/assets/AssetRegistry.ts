import * as THREE from "three";
import { bus } from "@/core/EventBus";
import type { AssetDef, PlacedAsset, UrbanAsset } from "./UrbanObject";
import { fallbackBox, loadGLTF } from "./gltf";
import { canPlaceCategoryOn } from "./placement";
import type { FeatureType } from "@/gis/types";

/**
 * Registro central de assets urbanos. Punto de extensión para plugins:
 * basta con llamar a register() para ampliar el catálogo sin tocar el core.
 * Soporta assets procedurales y data-driven (GLTF/box) registrables en runtime.
 */
export class AssetRegistry {
  private items = new Map<string, UrbanAsset>();
  private placed = new Map<string, PlacedAsset>();

  register(asset: UrbanAsset): void {
    this.items.set(asset.id, asset);
  }

  /** Registra un asset desde una definición serializable (GLTF/box). */
  registerFromJSON(def: AssetDef): void {
    const factory = (): THREE.Object3D => {
      const group = new THREE.Group();
      if (def.source === "gltf" && def.url) {
        loadGLTF(def.url, def.targetHeight ?? 3)
          .then((model) => group.add(model.clone(true)))
          .catch(() => group.add(fallbackBox(def.color)));
      } else {
        group.add(fallbackBox(def.color ?? 0x90a4ae, def.targetHeight ?? 2));
      }
      if (def.defaultScale) group.scale.setScalar(def.defaultScale);
      if (def.defaultRotationY) group.rotation.y = def.defaultRotationY;
      return group;
    };
    this.register({
      id: def.id,
      label: def.label,
      category: def.category,
      factory,
      def,
    });
  }

  catalog(): UrbanAsset[] {
    return [...this.items.values()];
  }

  /** Assets sugeridos para una capa según las reglas de coherencia semántica. */
  getAssetsForLayer(type: FeatureType): UrbanAsset[] {
    return this.catalog().filter((a) => canPlaceCategoryOn(a.category, type));
  }

  /** Valida si un asset puede colocarse sobre una capa concreta. */
  canPlaceOn(assetId: string, type: FeatureType): boolean {
    const asset = this.items.get(assetId);
    if (!asset) return false;
    return canPlaceCategoryOn(asset.category, type);
  }

  /** Definiciones data-driven registradas (para persistencia). */
  customDefs(): AssetDef[] {
    return this.catalog()
      .map((a) => a.def)
      .filter((d): d is AssetDef => !!d);
  }

  /** Crea un Object3D para un asset registrado. */
  build(assetId: string, params?: Record<string, unknown>): THREE.Object3D {
    const asset = this.items.get(assetId);
    if (!asset) throw new Error(`Asset no registrado: ${assetId}`);
    const obj = asset.factory(params);
    obj.userData.assetId = assetId;
    return obj;
  }

  /** Instancia un asset en una posición y lo añade al grupo destino. */
  place(
    assetId: string,
    parent: THREE.Object3D,
    position: THREE.Vector3,
    rotationY = 0,
    scale = 1
  ): string {
    const obj = this.build(assetId);
    obj.position.copy(position);
    obj.rotation.y = rotationY;
    if (scale !== 1) obj.scale.multiplyScalar(scale);
    const instanceId = `inst_${Date.now()}_${Math.floor(Math.random() * 1e4)}`;
    obj.userData.instanceId = instanceId;
    parent.add(obj);
    this.placed.set(instanceId, {
      instanceId,
      assetId,
      position: [position.x, position.y, position.z],
      rotationY,
      scale,
    });
    bus.emit("asset:placed", { assetId, instanceId });
    return instanceId;
  }

  placedAssets(): PlacedAsset[] {
    return [...this.placed.values()];
  }

  /** Restaura instancias serializadas (carga de proyecto). */
  restore(parent: THREE.Object3D, placed: PlacedAsset[]): void {
    this.placed.clear();
    for (const p of placed) {
      if (!this.items.has(p.assetId)) continue; // asset no disponible
      const obj = this.build(p.assetId);
      obj.position.set(...p.position);
      obj.rotation.y = p.rotationY;
      if (p.scale && p.scale !== 1) obj.scale.multiplyScalar(p.scale);
      obj.userData.instanceId = p.instanceId;
      parent.add(obj);
      this.placed.set(p.instanceId, p);
    }
  }
}

export const assetRegistry = new AssetRegistry();
