/**
 * Bus de eventos tipado para comunicación desacoplada entre módulos.
 * GIS → vistas (2D/3D) → UI se comunican exclusivamente por aquí.
 */
export type AppEvents = {
  "gis:loaded": { count: number };
  "gis:featureAdded": { id: string };
  "gis:featureUpdated": { id: string };
  "gis:featureRemoved": { id: string };
  "gis:cleared": void;
  "layer:visibilityChanged": { layer: string; visible: boolean };
  "view:modeChanged": { mode: "2d" | "3d" };
  "selection:changed": { id: string | null };
  "asset:placed": { assetId: string; instanceId: string };
  "project:saved": { name: string };
  "project:loaded": { name: string };
  "metrics:updated": {
    greenCoveragePct: number;
    buildingDensityPct: number;
    avgTransitDistanceM: number;
  };
  "tool:changed": { tool: string };
  "location:changed": {
    name: string;
    center: [number, number];
    bbox: [number, number, number, number];
    areaKm2: number;
    featureCount: number;
  };
};

type Handler<T> = (payload: T) => void;

export class EventBus<E extends Record<string, unknown> = AppEvents> {
  private handlers = new Map<keyof E, Set<Handler<unknown>>>();

  on<K extends keyof E>(event: K, handler: Handler<E[K]>): () => void {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    set.add(handler as Handler<unknown>);
    return () => set!.delete(handler as Handler<unknown>);
  }

  emit<K extends keyof E>(event: K, payload: E[K]): void {
    this.handlers.get(event)?.forEach((h) => (h as Handler<E[K]>)(payload));
  }
}

export const bus = new EventBus<AppEvents>();
