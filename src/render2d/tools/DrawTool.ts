import { geoStore } from "@/gis/GeoStore";
import type { FeatureType, GeometryKind, LocalCoord } from "@/gis/types";
import type { Renderer2D } from "../Renderer2D";

const PREVIEW_ID = "__draw_preview__";

/**
 * Herramienta de dibujo: añade vértices con click, muestra preview en vivo y
 * finaliza con doble click / Enter (Esc cancela). Crea polígonos o líneas y
 * los persiste en el GeoStore.
 */
export class DrawTool {
  private active = false;
  private mode: GeometryKind = "polygon";
  private featureType: FeatureType = "green";
  private points: LocalCoord[] = [];

  constructor(
    private canvas: HTMLCanvasElement,
    private renderer: Renderer2D
  ) {}

  enable(mode: "polygon" | "line", featureType: FeatureType): void {
    this.active = true;
    this.mode = mode;
    this.featureType = featureType;
    this.points = [];
    this.renderer.panEnabled = false;
    this.canvas.addEventListener("click", this.onClick);
    this.canvas.addEventListener("dblclick", this.onFinish);
    window.addEventListener("keydown", this.onKey);
  }

  disable(): void {
    if (geoStore.get(PREVIEW_ID)) geoStore.remove(PREVIEW_ID);
    this.active = false;
    this.points = [];
    this.renderer.panEnabled = true;
    this.canvas.removeEventListener("click", this.onClick);
    this.canvas.removeEventListener("dblclick", this.onFinish);
    window.removeEventListener("keydown", this.onKey);
  }

  private onClick = (e: MouseEvent): void => {
    if (!this.active) return;
    this.points.push(this.renderer.clientToWorld(e.clientX, e.clientY));
    this.refreshPreview();
  };

  private refreshPreview(): void {
    const coords = this.points.slice();
    if (geoStore.get(PREVIEW_ID)) {
      geoStore.update(PREVIEW_ID, { coords });
    } else {
      geoStore.add({
        id: PREVIEW_ID,
        type: this.featureType,
        geometry: this.mode,
        coords,
        props: { draft: true },
      });
    }
  }

  private onFinish = (): void => {
    if (!this.active) return;
    const min = this.mode === "polygon" ? 3 : 2;
    const coords = dedupe(this.points);
    geoStore.remove(PREVIEW_ID);
    this.points = [];
    if (coords.length < min) return;
    geoStore.add({
      id: `${this.featureType}_${Date.now()}`,
      type: this.featureType,
      geometry: this.mode,
      coords,
      props: {},
    });
  };

  private onKey = (e: KeyboardEvent): void => {
    if (!this.active) return;
    if (e.key === "Enter") this.onFinish();
    if (e.key === "Escape") {
      geoStore.remove(PREVIEW_ID);
      this.points = [];
    }
  };
}

function dedupe(coords: LocalCoord[]): LocalCoord[] {
  const out: LocalCoord[] = [];
  for (const c of coords) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(c[0] - last[0], c[1] - last[1]) > 1e-6) out.push(c);
  }
  return out;
}
