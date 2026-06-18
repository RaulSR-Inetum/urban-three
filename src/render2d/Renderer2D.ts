import { bus } from "@/core/EventBus";
import { layerManager } from "@/layers/LayerManager";
import { geoStore } from "@/gis/GeoStore";
import type { GeoFeature, LocalCoord } from "@/gis/types";

interface Camera {
  /** Centro de la vista en coordenadas locales (metros). */
  x: number;
  y: number;
  /** Píxeles por metro. */
  scale: number;
}

/**
 * Renderer 2D (plano) sobre Canvas2D. Lee features visibles del LayerManager
 * y soporta pan/zoom. Es una vista pura: no muta el modelo.
 */
export class Renderer2D {
  private ctx: CanvasRenderingContext2D;
  private cam: Camera = { x: 0, y: 0, scale: 0.5 };
  private dragging = false;
  private last: [number, number] = [0, 0];
  private dirty = true;
  /** Pan habilitado; las herramientas lo desactivan al manipular geometría. */
  panEnabled = true;
  /** Radio (px) de los handles de vértice. */
  private readonly handleR = 6;
  private selectedId: string | null = null;
  /** bbox de la zona activa en coordenadas locales [minX, minY, maxX, maxY]. */
  private bboxLocal: [number, number, number, number] | null = null;
  /** Etiqueta de la zona activa (mostrada junto al bbox). */
  private bboxLabel = "";

  constructor(private canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas2D no disponible");
    this.ctx = ctx;
    this.bindEvents();
    this.resize();
    const invalidate = () => (this.dirty = true);
    bus.on("gis:loaded", invalidate);
    bus.on("gis:featureAdded", invalidate);
    bus.on("gis:featureUpdated", invalidate);
    bus.on("gis:featureRemoved", invalidate);
    bus.on("layer:visibilityChanged", invalidate);
    this.loop();
  }

  /** Convierte pantalla → coordenadas locales (metros). */
  screenToWorld(px: number, py: number): LocalCoord {
    return [
      this.cam.x + (px - this.canvas.width / 2) / this.cam.scale,
      this.cam.y - (py - this.canvas.height / 2) / this.cam.scale,
    ];
  }

  worldToScreen([x, y]: LocalCoord): [number, number] {
    return [
      this.canvas.width / 2 + (x - this.cam.x) * this.cam.scale,
      this.canvas.height / 2 - (y - this.cam.y) * this.cam.scale,
    ];
  }

  /** Coordenadas de cliente (evento) → mundo (metros). */
  clientToWorld(clientX: number, clientY: number): LocalCoord {
    const r = this.canvas.getBoundingClientRect();
    return this.screenToWorld(clientX - r.left, clientY - r.top);
  }

  /** Metros por píxel (umbral de selección dependiente del zoom). */
  get metersPerPixel(): number {
    return 1 / this.cam.scale;
  }

  setSelected(id: string | null): void {
    this.selectedId = id;
    this.dirty = true;
  }

  getSelected(): string | null {
    return this.selectedId;
  }

  /** Define el bbox de zona a dibujar (coordenadas locales) y su etiqueta. */
  setBBox(
    bbox: [number, number, number, number] | null,
    label = ""
  ): void {
    this.bboxLocal = bbox;
    this.bboxLabel = label;
    this.dirty = true;
  }

  setVisible(visible: boolean): void {
    this.canvas.style.display = visible ? "block" : "none";
    if (visible) this.dirty = true;
  }

  invalidate(): void {
    this.dirty = true;
  }

  private bindEvents(): void {
    window.addEventListener("resize", () => this.resize());

    this.canvas.addEventListener("pointerdown", (e) => {
      this.dragging = true;
      this.last = [e.clientX, e.clientY];
    });
    this.canvas.addEventListener("pointerup", () => (this.dragging = false));
    this.canvas.addEventListener("pointermove", (e) => {
      if (!this.dragging || !this.panEnabled) return;
      const dx = e.clientX - this.last[0];
      const dy = e.clientY - this.last[1];
      this.cam.x -= dx / this.cam.scale;
      this.cam.y += dy / this.cam.scale;
      this.last = [e.clientX, e.clientY];
      this.dirty = true;
    });
    this.canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.1 : 0.9;
        this.cam.scale = Math.min(20, Math.max(0.05, this.cam.scale * factor));
        this.dirty = true;
      },
      { passive: false }
    );
  }

  private resize(): void {
    this.canvas.width = this.canvas.clientWidth;
    this.canvas.height = this.canvas.clientHeight;
    this.dirty = true;
  }

  private loop = (): void => {
    if (this.dirty) {
      this.render();
      this.dirty = false;
    }
    requestAnimationFrame(this.loop);
  };

  private render(): void {
    const { ctx, canvas } = this;
    ctx.fillStyle = "#eef1f5";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (const f of layerManager.visibleFeatures()) {
      const color = layerManager.get(f.type)?.color ?? 0x888888;
      this.drawFeature(f, color);
    }

    this.drawBBox();
    this.drawSelection();
  }

  /** Dibuja el rectángulo de la zona activa y su etiqueta. */
  private drawBBox(): void {
    if (!this.bboxLocal) return;
    const { ctx } = this;
    const [minX, minY, maxX, maxY] = this.bboxLocal;
    const [x1, y1] = this.worldToScreen([minX, maxY]);
    const [x2, y2] = this.worldToScreen([maxX, minY]);

    ctx.save();
    ctx.strokeStyle = "#464feb";
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
    ctx.setLineDash([]);
    if (this.bboxLabel) {
      ctx.fillStyle = "#464feb";
      ctx.font = "12px system-ui, sans-serif";
      ctx.fillText(this.bboxLabel, x1 + 6, y1 + 16);
    }
    ctx.restore();
  }

  /** Resalta la feature seleccionada y dibuja handles en sus vértices. */
  private drawSelection(): void {
    if (!this.selectedId) return;
    const f = geoStore.get(this.selectedId);
    if (!f) return;
    const { ctx } = this;
    const pts = f.coords.map((c) => this.worldToScreen(c));

    ctx.strokeStyle = "#464feb";
    ctx.lineWidth = 2;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    if (f.geometry === "polygon") ctx.closePath();
    ctx.stroke();

    for (const [x, y] of pts) {
      ctx.beginPath();
      ctx.arc(x, y, this.handleR, 0, Math.PI * 2);
      ctx.fillStyle = "#fff";
      ctx.fill();
      ctx.strokeStyle = "#464feb";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  /** Devuelve {id, index} del handle de vértice bajo el cursor (feature seleccionada). */
  vertexAt(clientX: number, clientY: number): { id: string; index: number } | null {
    if (!this.selectedId) return null;
    const f = geoStore.get(this.selectedId);
    if (!f) return null;
    const r = this.canvas.getBoundingClientRect();
    const px = clientX - r.left;
    const py = clientY - r.top;
    for (let i = 0; i < f.coords.length; i++) {
      const [sx, sy] = this.worldToScreen(f.coords[i]);
      if (Math.hypot(sx - px, sy - py) <= this.handleR + 3)
        return { id: f.id, index: i };
    }
    return null;
  }

  /** Hit-test de feature en coordenadas de mundo (recorre de arriba abajo). */
  featureAt(world: LocalCoord): string | null {
    const tol = this.metersPerPixel * 6; // 6 px de tolerancia
    const features = layerManager.visibleFeatures().reverse();
    for (const f of features) {
      if (f.geometry === "polygon" && pointInPolygon(world, f.coords)) return f.id;
      if (f.geometry === "line" && distanceToPolyline(world, f.coords) <= tol)
        return f.id;
      if (f.geometry === "point" && Math.hypot(
        world[0] - f.coords[0][0], world[1] - f.coords[0][1]) <= tol)
        return f.id;
    }
    return null;
  }

  private drawFeature(f: GeoFeature, color: number): void {
    const { ctx } = this;
    const hex = "#" + color.toString(16).padStart(6, "0");
    const pts = f.coords.map((c) => this.worldToScreen(c));

    if (f.geometry === "point") {
      const [x, y] = pts[0];
      ctx.fillStyle = hex;
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));

    if (f.geometry === "polygon") {
      ctx.closePath();
      ctx.fillStyle = hex + "99";
      ctx.fill();
      ctx.strokeStyle = hex;
      ctx.lineWidth = 1;
      ctx.stroke();
    } else {
      ctx.strokeStyle = hex;
      ctx.lineWidth = lineWidthFor(f);
      ctx.stroke();
    }
  }
}

/** Ancho de trazo 2D según tipo/subtipo de vía. */
function lineWidthFor(f: GeoFeature): number {
  if (f.type === "transit") return 3;
  if (f.type === "buslane") return 2.5;
  if (f.type === "cycleway") return 1.5;
  switch (f.subtype) {
    case "motorway":
    case "trunk":
      return 3.5;
    case "primary":
      return 3;
    case "secondary":
      return 2.2;
    case "tertiary":
      return 1.8;
    default:
      return 1.2;
  }
}

/** Punto dentro de polígono (ray casting). */
function pointInPolygon([px, py]: LocalCoord, ring: LocalCoord[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersect =
      yi > py !== yj > py &&
      px < ((xj - xi) * (py - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/** Distancia mínima de un punto a una polilínea (metros). */
function distanceToPolyline(p: LocalCoord, line: LocalCoord[]): number {
  let min = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    min = Math.min(min, distanceToSegment(p, line[i], line[i + 1]));
  }
  return min;
}

function distanceToSegment(
  [px, py]: LocalCoord,
  [ax, ay]: LocalCoord,
  [bx, by]: LocalCoord
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(px - ax, py - ay);
  let t = ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
