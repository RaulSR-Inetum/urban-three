import { geoStore } from "@/gis/GeoStore";
import type { LocalCoord } from "@/gis/types";
import type { Renderer2D } from "../Renderer2D";

/**
 * Herramienta de creación de rutas de transporte: cada click añade un vértice;
 * doble click finaliza y persiste una feature 'transit' en el GeoStore.
 */
export class RouteTool {
  private active = false;
  private points: LocalCoord[] = [];

  constructor(
    private canvas: HTMLCanvasElement,
    private renderer: Renderer2D,
    private mode: "bus" | "tram" | "subway" = "bus"
  ) {}

  enable(mode: "bus" | "tram" | "subway" = "bus"): void {
    this.active = true;
    this.mode = mode;
    this.points = [];
    this.canvas.addEventListener("click", this.onClick);
    this.canvas.addEventListener("dblclick", this.onFinish);
  }

  disable(): void {
    this.active = false;
    this.points = [];
    this.canvas.removeEventListener("click", this.onClick);
    this.canvas.removeEventListener("dblclick", this.onFinish);
  }

  private onClick = (e: MouseEvent): void => {
    if (!this.active) return;
    const rect = this.canvas.getBoundingClientRect();
    this.points.push(
      this.renderer.screenToWorld(e.clientX - rect.left, e.clientY - rect.top)
    );
  };

  private onFinish = (): void => {
    if (!this.active || this.points.length < 2) return;
    geoStore.add({
      id: `route_${Date.now()}`,
      type: "transit",
      geometry: "line",
      coords: this.points.slice(),
      props: { route: this.mode },
    });
    this.points = [];
    this.renderer.invalidate();
  };
}
