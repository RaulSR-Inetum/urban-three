import type { Plugin } from "./PluginAPI";

/**
 * Plugin de ejemplo: demuestra los cuatro puntos de extensión de la API.
 * Registra una capa, un asset data-driven (box como sustituto de GLTF) y una
 * herramienta que muestra el número de features cargadas.
 */
export const examplePlugin: Plugin = {
  name: "example-energy",
  setup(ctx) {
    // 1) Nueva capa lógica.
    ctx.registerLayer({
      type: "solar",
      label: "Solar (plugin)",
      color: 0x1e88e5,
      zOrder: 20,
      visible: true,
    });

    // 2) Asset data-driven (sustituye url por un .glb real para GLTF).
    ctx.registerAssetDef({
      id: "solar.panel.plugin",
      label: "Panel solar (plugin)",
      category: "solar",
      source: "box",
      color: 0x1565c0,
      targetHeight: 1.5,
    });

    // 3) Herramienta/acción en la toolbar.
    ctx.registerTool({
      id: "count-features",
      label: "Contar features",
      run: () => alert(`Features cargadas: ${ctx.geoStore.all().length}`),
    });

    // 4) Reacción a eventos del dominio.
    ctx.onEvent("gis:loaded", ({ count }) =>
      console.info(`[example-energy] GIS cargado: ${count} features`)
    );
  },
};
