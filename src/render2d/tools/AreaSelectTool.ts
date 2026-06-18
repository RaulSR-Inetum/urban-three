import { toGeo } from "@/gis/projection";
import type { LocalCoord } from "@/gis/types";
import type { Renderer2D } from "../Renderer2D";

/**
 * Herramienta de selección de área: el usuario arrastra un rectángulo en 2D;
 * al soltar, convierte las esquinas a geo (lon/lat) y entrega una bbox
 * Overpass [s, w, n, e] al callback para cargar la zona.
 */
export class AreaSelectTool {
  private active = false;
  private start: LocalCoord | null = null;

  constructor(
    private canvas: HTMLCanvasElement,
    private renderer: Renderer2D,
    private onSelect: (bbox: [number, number, number, number]) => void
  ) {}

  enable(): void {
    this.active = true;
    this.renderer.panEnabled = false;
    this.canvas.addEventListener("pointerdown", this.onDown);
    this.canvas.addEventListener("pointermove", this.onMove);
    this.canvas.addEventListener("pointerup", this.onUp);
  }

  disable(): void {
    this.active = false;
    this.start = null;
    this.renderer.panEnabled = true;
    this.renderer.setBBox(null);
    this.canvas.removeEventListener("pointerdown", this.onDown);
    this.canvas.removeEventListener("pointermove", this.onMove);
    this.canvas.removeEventListener("pointerup", this.onUp);
  }

  private onDown = (e: PointerEvent): void => {
    if (!this.active) return;
    this.start = this.renderer.clientToWorld(e.clientX, e.clientY);
  };

  private onMove = (e: PointerEvent): void => {
    if (!this.active || !this.start) return;
    const cur = this.renderer.clientToWorld(e.clientX, e.clientY);
    this.renderer.setBBox(this.localBox(this.start, cur), "Nueva zona");
  };

  private onUp = (e: PointerEvent): void => {
    if (!this.active || !this.start) return;
    const cur = this.renderer.clientToWorld(e.clientX, e.clientY);
    const box = this.localBox(this.start, cur);
    this.start = null;
    // Descarta selecciones diminutas (clicks accidentales).
    if (box[2] - box[0] < 20 || box[3] - box[1] < 20) {
      this.renderer.setBBox(null);
      return;
    }
    // Esquinas locales → geo. SW = (minX, minY), NE = (maxX, maxY).
    const [w, s] = toGeo([box[0], box[1]]);
    const [eLon, n] = toGeo([box[2], box[3]]);
    this.onSelect([s, w, n, eLon]); // [s, w, n, e]
  };

  private localBox(
    a: LocalCoord,
    b: LocalCoord
  ): [number, number, number, number] {
    return [
      Math.min(a[0], b[0]),
      Math.min(a[1], b[1]),
      Math.max(a[0], b[0]),
      Math.max(a[1], b[1]),
    ];
  }
}
