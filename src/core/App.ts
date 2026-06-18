import * as THREE from "three";
import { bus } from "./EventBus";
import { config } from "./config";
import { geoStore } from "@/gis/GeoStore";
import { layerManager } from "@/layers/LayerManager";
import { loadGeoJSON } from "@/gis/loaders/geojson";
import {
  bboxAround,
  loadFromLocation,
  loadFromOverpass,
  type AreaLoad,
} from "@/gis/loaders/osm";
import { setOrigin, toLocal } from "@/gis/projection";
import { Renderer2D } from "@/render2d/Renderer2D";
import { RouteTool } from "@/render2d/tools/RouteTool";
import { EditTool } from "@/render2d/tools/EditTool";
import { DrawTool } from "@/render2d/tools/DrawTool";
import { AreaSelectTool } from "@/render2d/tools/AreaSelectTool";
import { Scene3D } from "@/render3d/Scene3D";
import { assetRegistry } from "@/assets/AssetRegistry";
import { registerDefaultCatalog } from "@/assets/catalog";
import { projectStore, type GeoContext } from "@/persistence/ProjectStore";
import { computeMetrics } from "@/analysis/metrics";
import { loadPlugin } from "@/plugins/PluginAPI";
import { examplePlugin } from "@/plugins/examplePlugin";
import { UI, type ToolId } from "@/ui/UI";
import type { AssetDef } from "@/assets/UrbanObject";

export type ViewMode = "2d" | "3d";

/** Orquestador: inicializa módulos, gestiona modo de vista, herramientas,
 *  selección, métricas, zona geográfica y colocación de assets. */
export class App {
  private renderer2d: Renderer2D;
  private scene3d: Scene3D;
  private routeTool: RouteTool;
  private editTool: EditTool;
  private drawTool: DrawTool;
  private areaTool: AreaSelectTool;
  private ui: UI;
  private mode: ViewMode = "2d";
  private activeTool: ToolId = "none";
  /** Asset pendiente de colocar con el siguiente click en 3D. */
  private pendingAsset: string | null = null;
  private raycaster = new THREE.Raycaster();
  private ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  /** Contexto geográfico de la zona activa. */
  private geoCtx: GeoContext = { locationName: "", center: null, bbox: null };

  constructor() {
    const canvas2d = document.getElementById("canvas2d") as HTMLCanvasElement;
    const canvas3d = document.getElementById("canvas3d") as HTMLElement;

    this.renderer2d = new Renderer2D(canvas2d);
    this.scene3d = new Scene3D(canvas3d);
    this.routeTool = new RouteTool(canvas2d, this.renderer2d);
    this.editTool = new EditTool(canvas2d, this.renderer2d);
    this.drawTool = new DrawTool(canvas2d, this.renderer2d);
    this.areaTool = new AreaSelectTool(canvas2d, this.renderer2d, (bbox) =>
      this.loadArea(bbox)
    );

    registerDefaultCatalog();
    loadPlugin(examplePlugin);

    // Restaurar contexto geográfico al cargar un proyecto.
    projectStore.onRestoreContext = (ctx) => this.applyRestoredContext(ctx);

    this.ui = new UI({
      onModeChange: (m) => this.setMode(m),
      onToggleLayer: (t, v) => layerManager.setVisible(t, v),
      onSelectTool: (t) => this.setTool(t),
      onPickAsset: (id) => (this.pendingAsset = id),
      onAddAssetDef: (def: AssetDef) => assetRegistry.registerFromJSON(def),
      onLoadDemo: () => this.loadDemo(),
      onLoadLocation: (q) => this.loadLocation(q),
      onToggleMerge: (v) => this.scene3d.setMergeBuildings(v),
      onSave: () => projectStore.save("default"),
      onLoad: () => projectStore.load("default", this.scene3d.assetGroup),
      onExport: () => projectStore.exportFile("default"),
      onImport: (f) => projectStore.importFile(f, this.scene3d.assetGroup),
    });

    this.bind3DPointer(canvas3d);
    this.bindMetrics();
    this.setMode("2d");
  }

  async init(): Promise<void> {
    await this.loadDemo();
    this.ui.render();
  }

  private async loadDemo(): Promise<void> {
    setOrigin(config.center);
    const features = await loadGeoJSON("/data/demo.geojson");
    this.applyZone({
      features,
      bbox: bboxAround(config.center, 400),
      center: config.center,
      name: "Demo (Madrid)",
    });
  }

  /** Carga una zona por nombre (Nominatim → Overpass). */
  private async loadLocation(query: string): Promise<void> {
    if (!query.trim()) return;
    try {
      const area = await loadFromLocation(query);
      if (!area) {
        alert(`No se encontró la ubicación: ${query}`);
        return;
      }
      this.applyZone(area);
    } catch (err) {
      console.error("Error cargando ubicación:", err);
      alert("No se pudo cargar la ubicación (geocoding/Overpass).");
    }
  }

  /** Carga una zona a partir de una bbox geo [s, w, n, e] (selección de área). */
  private async loadArea(bbox: [number, number, number, number]): Promise<void> {
    try {
      const center: [number, number] = [
        (bbox[1] + bbox[3]) / 2,
        (bbox[0] + bbox[2]) / 2,
      ];
      setOrigin(center);
      const features = await loadFromOverpass(bbox);
      this.applyZone({ features, bbox, center, name: "Zona seleccionada" });
      this.setTool("none");
    } catch (err) {
      console.error("Error cargando área:", err);
      alert("No se pudo cargar el área seleccionada (Overpass).");
    }
  }

  /** Cambio de zona seguro: limpia modelo y escena, carga y publica contexto. */
  private applyZone(area: AreaLoad): void {
    this.renderer2d.setSelected(null);
    this.scene3d.clearAssets(); // libera assets de la zona anterior
    geoStore.load(area.features); // clear + load → rebuild de vistas por evento

    this.geoCtx = {
      locationName: area.name,
      center: area.center,
      bbox: area.bbox,
    };
    projectStore.setContext(this.geoCtx);
    this.updateZoneOverlay();
    this.emitLocation();
  }

  /** Aplica un contexto geográfico restaurado desde un proyecto guardado. */
  private applyRestoredContext(ctx: GeoContext): void {
    this.geoCtx = ctx;
    if (ctx.center) setOrigin(ctx.center);
    this.updateZoneOverlay();
    this.emitLocation();
  }

  /** Dibuja el bbox de la zona activa en el plano 2D. */
  private updateZoneOverlay(): void {
    const { bbox, locationName } = this.geoCtx;
    if (!bbox) {
      this.renderer2d.setBBox(null);
      return;
    }
    const [s, w, n, e] = bbox;
    const sw = toLocal([w, s]);
    const ne = toLocal([e, n]);
    this.renderer2d.setBBox(
      [
        Math.min(sw[0], ne[0]),
        Math.min(sw[1], ne[1]),
        Math.max(sw[0], ne[0]),
        Math.max(sw[1], ne[1]),
      ],
      locationName
    );
  }

  /** Calcula área (km²) del bbox y emite location:changed. */
  private emitLocation(): void {
    const { bbox, center, locationName } = this.geoCtx;
    if (!bbox || !center) return;
    const [s, w, n, e] = bbox;
    const midLat = ((s + n) / 2) * (Math.PI / 180);
    const widthKm = (e - w) * 111.32 * Math.cos(midLat);
    const heightKm = (n - s) * 110.57;
    bus.emit("location:changed", {
      name: locationName,
      center,
      bbox,
      areaKm2: Math.abs(widthKm * heightKm),
      featureCount: geoStore.all().length,
    });
  }

  /** Recalcula métricas urbanas en cada cambio del modelo y las publica. */
  private bindMetrics(): void {
    const recompute = () =>
      bus.emit("metrics:updated", computeMetrics(geoStore.all()));
    bus.on("gis:loaded", recompute);
    bus.on("gis:featureAdded", recompute);
    bus.on("gis:featureUpdated", recompute);
    bus.on("gis:featureRemoved", recompute);
    bus.on("gis:cleared", recompute);
  }

  private setMode(mode: ViewMode): void {
    this.mode = mode;
    this.renderer2d.setVisible(mode === "2d");
    this.scene3d.setVisible(mode === "3d");
    if (mode === "2d") this.applyTool(this.activeTool);
    else this.disableTools();
    bus.emit("view:modeChanged", { mode });
    this.ui.render();
  }

  /** Selecciona la herramienta 2D activa (desactiva las demás). */
  private setTool(tool: ToolId): void {
    this.activeTool = tool;
    if (this.mode === "2d") this.applyTool(tool);
  }

  private disableTools(): void {
    this.routeTool.disable();
    this.editTool.disable();
    this.drawTool.disable();
    this.areaTool.disable();
  }

  private applyTool(tool: ToolId): void {
    this.disableTools();
    this.renderer2d.setSelected(null);
    switch (tool) {
      case "edit":
        this.editTool.enable();
        break;
      case "route-bus":
        this.routeTool.enable("bus");
        break;
      case "route-tram":
        this.routeTool.enable("tram");
        break;
      case "draw-green":
        this.drawTool.enable("polygon", "green");
        break;
      case "draw-building":
        this.drawTool.enable("polygon", "building");
        break;
      case "draw-cycleway":
        this.drawTool.enable("line", "cycleway");
        break;
      case "draw-pedestrian":
        this.drawTool.enable("polygon", "pedestrian");
        break;
      case "area-select":
        this.areaTool.enable();
        break;
    }
    bus.emit("tool:changed", { tool });
  }

  /** Click en 3D: coloca asset pendiente o selecciona la geometría/objeto. */
  private bind3DPointer(dom: HTMLElement): void {
    let downPos: [number, number] | null = null;
    dom.addEventListener("pointerdown", (e) => {
      downPos = [e.clientX, e.clientY];
    });
    dom.addEventListener("pointerup", (e) => {
      if (this.mode !== "3d" || !downPos) return;
      const moved = Math.hypot(e.clientX - downPos[0], e.clientY - downPos[1]);
      downPos = null;
      if (moved > 5) return; // fue rotación/drag de cámara

      const rect = dom.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );

      if (this.pendingAsset) {
        // Valida coherencia semántica: respeta las reglas capa→asset.
        const featId = this.scene3d.pickFeatureId(ndc);
        const featType = featId ? geoStore.get(featId)?.type : undefined;
        if (featType && !assetRegistry.canPlaceOn(this.pendingAsset, featType)) {
          alert(`Ese asset no puede colocarse sobre una capa "${featType}".`);
          return;
        }
        this.raycaster.setFromCamera(ndc, this.scene3d.camera);
        const point = new THREE.Vector3();
        if (this.raycaster.ray.intersectPlane(this.ground, point)) {
          assetRegistry.place(this.pendingAsset, this.scene3d.assetGroup, point);
          this.pendingAsset = null;
        }
      } else {
        this.scene3d.selectAt(ndc);
      }
    });
  }
}
