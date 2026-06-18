import { bus } from "@/core/EventBus";
import { assetRegistry } from "@/assets/AssetRegistry";
import { geoStore } from "@/gis/GeoStore";
import { layerManager } from "@/layers/LayerManager";
import type { AssetDef, UrbanAsset } from "@/assets/UrbanObject";
import type { LayerDef } from "@/layers/types";

/** Herramienta/acción registrada por un plugin (aparece en la toolbar). */
export interface PluginTool {
  id: string;
  label: string;
  run(): void;
}

/** Registro de herramientas de plugins, consumido por la UI. */
class ToolRegistry {
  private tools: PluginTool[] = [];
  add(tool: PluginTool): void {
    this.tools.push(tool);
  }
  list(): PluginTool[] {
    return [...this.tools];
  }
}
export const toolRegistry = new ToolRegistry();

/** API estable expuesta a plugins externos cargados en runtime. */
export interface PluginContext {
  registerAsset(asset: UrbanAsset): void;
  registerAssetDef(def: AssetDef): void;
  registerLayer(layer: LayerDef): void;
  registerTool(tool: PluginTool): void;
  onEvent: typeof bus.on;
  geoStore: typeof geoStore;
  layers: typeof layerManager;
}

export interface Plugin {
  name: string;
  setup(ctx: PluginContext): void;
}

const context: PluginContext = {
  registerAsset: (a) => assetRegistry.register(a),
  registerAssetDef: (d) => assetRegistry.registerFromJSON(d),
  registerLayer: (l) => layerManager.addLayer(l),
  registerTool: (t) => toolRegistry.add(t),
  onEvent: bus.on.bind(bus),
  geoStore,
  layers: layerManager,
};

/** Carga y activa un plugin con la API restringida. */
export function loadPlugin(plugin: Plugin): void {
  plugin.setup(context);
}
