import { bus } from "@/core/EventBus";
import { geoStore } from "@/gis/GeoStore";
import type { LocalCoord } from "@/gis/types";
import type { Renderer2D } from "../Renderer2D";

/**
 * Herramienta de edición: selección por click, arrastre de vértices (handles)
 * y borrado de la feature seleccionada (Supr). Muta el GeoStore; el render se
 * actualiza solo por eventos. No rompe el pan (lo desactiva solo al arrastrar).
 */
export class EditTool {
  private active = false;
  private dragging: { id: string; index: number } | null = null;

  constructor(
    private canvas: HTMLCanvasElement,
    private renderer: Renderer2D
  ) {}

  enable(): void {
    this.active = true;
    this.canvas.addEventListener("pointerdown", this.onDown);
    this.canvas.addEventListener("pointermove", this.onMove);
    this.canvas.addEventListener("pointerup", this.onUp);
    window.addEventListener("keydown", this.onKey);
  }

  disable(): void {
    this.active = false;
    this.dragging = null;
    this.renderer.panEnabled = true;
    this.canvas.removeEventListener("pointerdown", this.onDown);
    this.canvas.removeEventListener("pointermove", this.onMove);
    this.canvas.removeEventListener("pointerup", this.onUp);
    window.removeEventListener("keydown", this.onKey);
  }

  private onDown = (e: PointerEvent): void => {
    if (!this.active) return;
    const handle = this.renderer.vertexAt(e.clientX, e.clientY);
    if (handle) {
      this.dragging = handle;
      this.renderer.panEnabled = false; // bloquea pan durante el drag
      return;
    }
    const id = this.renderer.featureAt(
      this.renderer.clientToWorld(e.clientX, e.clientY)
    );
    this.renderer.setSelected(id);
    bus.emit("selection:changed", { id });
  };

  private onMove = (e: PointerEvent): void => {
    if (!this.active || !this.dragging) return;
    const world: LocalCoord = this.renderer.clientToWorld(e.clientX, e.clientY);
    const f = geoStore.get(this.dragging.id);
    if (!f) return;
    const coords = f.coords.map((c) => [c[0], c[1]] as LocalCoord);
    coords[this.dragging.index] = world;
    geoStore.update(this.dragging.id, { coords }); // emite gis:featureUpdated
  };

  private onUp = (): void => {
    this.dragging = null;
    this.renderer.panEnabled = true;
  };

  private onKey = (e: KeyboardEvent): void => {
    if (!this.active) return;
    if (e.key === "Delete" || e.key === "Backspace") {
      const id = this.renderer.getSelected();
      if (!id) return;
      geoStore.remove(id);
      this.renderer.setSelected(null);
      bus.emit("selection:changed", { id: null });
    }
  };
}
