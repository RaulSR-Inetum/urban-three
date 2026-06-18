import { bus } from "@/core/EventBus";
import { layerManager } from "@/layers/LayerManager";
import { assetRegistry } from "@/assets/AssetRegistry";
import { geoStore } from "@/gis/GeoStore";
import { toolRegistry } from "@/plugins/PluginAPI";
import type { FeatureType } from "@/gis/types";
import type { AssetDef } from "@/assets/UrbanObject";
import type { UrbanMetrics } from "@/analysis/metrics";
import type { ViewMode } from "@/core/App";

/** Identificadores de herramienta del editor 2D. */
export type ToolId =
  | "none"
  | "edit"
  | "route-bus"
  | "route-tram"
  | "draw-green"
  | "draw-building"
  | "draw-cycleway"
  | "draw-pedestrian"
  | "area-select";

export interface UIHandlers {
  onModeChange(mode: ViewMode): void;
  onToggleLayer(type: FeatureType, visible: boolean): void;
  onSelectTool(tool: ToolId): void;
  onPickAsset(assetId: string): void;
  onAddAssetDef(def: AssetDef): void;
  onLoadDemo(): void;
  onLoadLocation(query: string): void;
  onToggleMerge(value: boolean): void;
  onSave(): void;
  onLoad(): void;
  onExport(): void;
  onImport(file: File): void;
}

/** Construye toolbar y sidebar y conecta acciones a los handlers de App. */
export class UI {
  private mode: ViewMode = "2d";
  private activeTool: ToolId = "none";
  private metrics: UrbanMetrics | null = null;
  private selectedId: string | null = null;
  private zone: {
    name: string;
    center: [number, number];
    areaKm2: number;
    featureCount: number;
  } | null = null;

  constructor(private h: UIHandlers) {
    bus.on("metrics:updated", (m) => {
      this.metrics = m;
      this.renderMetrics();
    });
    bus.on("selection:changed", ({ id }) => {
      this.selectedId = id;
      this.renderSelection();
    });
    bus.on("tool:changed", ({ tool }) => {
      this.activeTool = tool as ToolId;
      this.renderToolbar();
    });
    bus.on("location:changed", (loc) => {
      this.zone = {
        name: loc.name,
        center: loc.center,
        areaKm2: loc.areaKm2,
        featureCount: loc.featureCount,
      };
      this.renderZone();
    });
  }

  render(): void {
    this.renderToolbar();
    this.renderSidebar();
  }

  private renderToolbar(): void {
    const bar = document.getElementById("toolbar")!;
    bar.innerHTML = "";

    const mk = (label: string, onClick: () => void, active = false) => {
      const b = document.createElement("button");
      b.textContent = label;
      if (active) b.classList.add("active");
      b.onclick = onClick;
      return b;
    };
    const tool = (label: string, id: ToolId) =>
      mk(label, () => this.h.onSelectTool(id), this.activeTool === id);

    bar.append(
      mk("2D", () => this.switchMode("2d"), this.mode === "2d"),
      mk("3D", () => this.switchMode("3d"), this.mode === "3d"),
      this.spacer()
    );

    if (this.mode === "2d") {
      bar.append(
        tool("Editar", "edit"),
        tool("Dibujar zona", "draw-green"),
        tool("Dibujar edificio", "draw-building"),
        tool("Ciclovía", "draw-cycleway"),
        tool("Ruta bus", "route-bus"),
        tool("Ruta tranvía", "route-tram"),
        tool("Seleccionar área", "area-select"),
        this.spacer()
      );
    } else {
      const merge = document.createElement("label");
      merge.style.cssText = "color:#fff;display:flex;align-items:center;gap:4px";
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.onchange = () => this.h.onToggleMerge(cb.checked);
      merge.append(cb, document.createTextNode("Fusionar edificios"));
      bar.append(merge, this.spacer());
    }

    bar.append(
      mk("Cargar demo", () => this.h.onLoadDemo()),
      this.locationInput(),
      mk("Guardar", () => this.h.onSave()),
      mk("Cargar", () => this.h.onLoad()),
      mk("Exportar", () => this.h.onExport()),
      this.importButton()
    );

    for (const t of toolRegistry.list()) {
      bar.append(mk(t.label, () => t.run()));
    }
  }

  private switchMode(mode: ViewMode): void {
    this.mode = mode;
    this.h.onModeChange(mode);
    this.render();
  }

  private renderSidebar(): void {
    const side = document.getElementById("sidebar")!;
    side.innerHTML = "";

    // Panel de zona geográfica activa.
    const zone = document.createElement("div");
    zone.id = "panel-zone";
    side.append(this.title("Zona activa"), zone);

    side.append(this.title("Capas"));
    for (const layer of layerManager.list()) {
      const label = document.createElement("label");
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = layer.visible;
      cb.onchange = () => this.h.onToggleLayer(layer.type, cb.checked);
      const swatch = document.createElement("span");
      swatch.style.cssText = `width:12px;height:12px;border-radius:2px;background:#${layer.color
        .toString(16)
        .padStart(6, "0")}`;
      label.append(cb, swatch, document.createTextNode(layer.label));
      side.append(label);
    }

    side.append(this.title("Mobiliario urbano (3D)"));
    for (const asset of assetRegistry.catalog()) {
      const b = document.createElement("button");
      b.className = "asset-btn";
      b.textContent = asset.label;
      b.onclick = () => this.h.onPickAsset(asset.id);
      side.append(b);
    }
    const add = document.createElement("button");
    add.className = "asset-btn";
    add.textContent = "+ Añadir asset (GLTF/box)";
    add.onclick = () => this.promptAssetDef();
    side.append(add);

    const hint = document.createElement("p");
    hint.style.cssText = "color:#7b8794;font-size:12px;margin-top:8px";
    hint.textContent =
      "3D: elige un objeto y haz click en el suelo para colocarlo. Click en geometría para seleccionar.";
    side.append(hint);

    // Paneles vivos (se actualizan por eventos).
    const metrics = document.createElement("div");
    metrics.id = "panel-metrics";
    side.append(this.title("Métricas"), metrics);

    const selection = document.createElement("div");
    selection.id = "panel-selection";
    side.append(this.title("Selección"), selection);

    this.renderMetrics();
    this.renderSelection();
    this.renderZone();
  }

  private renderZone(): void {
    const el = document.getElementById("panel-zone");
    if (!el) return;
    if (!this.zone) {
      el.textContent = "—";
      return;
    }
    const z = this.zone;
    const [lon, lat] = z.center;
    el.innerHTML = `
      <div style="font-weight:600">${z.name}</div>
      <div>Centro: <b>${lat.toFixed(4)}, ${lon.toFixed(4)}</b></div>
      <div>Extensión: <b>${z.areaKm2.toFixed(2)} km²</b></div>
      <div>Features: <b>${z.featureCount}</b></div>`;
  }

  private renderMetrics(): void {
    const el = document.getElementById("panel-metrics");
    if (!el) return;
    if (!this.metrics) {
      el.textContent = "—";
      return;
    }
    const m = this.metrics;
    el.innerHTML = `
      <div>Cobertura verde: <b>${m.greenCoveragePct.toFixed(1)}%</b></div>
      <div>Densidad edificada: <b>${m.buildingDensityPct.toFixed(1)}%</b></div>
      <div>Dist. media a transporte: <b>${m.avgTransitDistanceM.toFixed(0)} m</b></div>`;
  }

  private renderSelection(): void {
    const el = document.getElementById("panel-selection");
    if (!el) return;
    if (!this.selectedId) {
      el.textContent = "Nada seleccionado";
      return;
    }
    const f = geoStore.get(this.selectedId);
    if (!f) {
      el.textContent = this.selectedId;
      return;
    }
    const props = Object.entries(f.props)
      .slice(0, 6)
      .map(([k, v]) => `<div>${k}: <b>${String(v)}</b></div>`)
      .join("");
    el.innerHTML = `<div>id: <b>${f.id}</b></div><div>tipo: <b>${f.type}${
      f.subtype ? "/" + f.subtype : ""
    }</b></div>${props}`;
  }

  private promptAssetDef(): void {
    const label = window.prompt("Nombre del asset:", "Mi asset");
    if (!label) return;
    const url = window.prompt(
      "URL del modelo GLTF (vacío = caja de prueba):",
      ""
    );
    const def: AssetDef = url
      ? {
          id: `custom.${Date.now()}`,
          label,
          category: "custom",
          source: "gltf",
          url,
          targetHeight: 3,
        }
      : {
          id: `custom.${Date.now()}`,
          label,
          category: "custom",
          source: "box",
          color: 0x7e57c2,
          targetHeight: 2,
        };
    this.h.onAddAssetDef(def);
    this.renderSidebar();
  }

  private title(text: string): HTMLElement {
    const h3 = document.createElement("h3");
    h3.textContent = text;
    return h3;
  }

  /** Input de ubicación + botón de carga por nombre (geocoding). */
  private locationInput(): HTMLElement {
    const wrap = document.createElement("span");
    wrap.style.cssText = "display:inline-flex;gap:4px;align-items:center";
    const input = document.createElement("input");
    input.type = "text";
    input.placeholder = "Ciudad/barrio…";
    input.style.cssText =
      "height:26px;border-radius:4px;border:0;padding:0 8px;font-size:13px;width:130px";
    const go = () => this.h.onLoadLocation(input.value);
    input.onkeydown = (e) => {
      if (e.key === "Enter") go();
    };
    const btn = document.createElement("button");
    btn.textContent = "Ir";
    btn.onclick = go;
    wrap.append(input, btn);
    return wrap;
  }

  private importButton(): HTMLElement {
    const wrap = document.createElement("label");
    wrap.className = "asset-btn";
    wrap.style.cssText = "display:inline-block;width:auto;margin:0";
    wrap.textContent = "Importar";
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/json";
    input.style.display = "none";
    input.onchange = () => {
      const file = input.files?.[0];
      if (file) this.h.onImport(file);
    };
    wrap.append(input);
    return wrap;
  }

  private spacer(): HTMLElement {
    const s = document.createElement("span");
    s.style.cssText = "width:1px;height:24px;background:#52606d;margin:0 4px";
    return s;
  }
}
