import { openDB, type IDBPDatabase } from "idb";

const DB_NAME = "urban-modeler-cache";
const STORE = "overpass";
/** TTL del cache de Overpass (7 días). */
const TTL_MS = 7 * 24 * 60 * 60 * 1000;

interface CacheEntry {
  key: string;
  raw: unknown;
  ts: number;
}

let dbp: Promise<IDBPDatabase> | null = null;
function db(): Promise<IDBPDatabase> {
  if (!dbp) {
    dbp = openDB(DB_NAME, 1, {
      upgrade(d) {
        d.createObjectStore(STORE, { keyPath: "key" });
      },
    });
  }
  return dbp;
}

/** Lee una respuesta cacheada si existe y no ha caducado. */
export async function getCached(key: string): Promise<unknown | null> {
  const entry = (await (await db()).get(STORE, key)) as CacheEntry | undefined;
  if (!entry) return null;
  if (Date.now() - entry.ts > TTL_MS) return null;
  return entry.raw;
}

/** Guarda una respuesta en cache. */
export async function setCached(key: string, raw: unknown): Promise<void> {
  await (await db()).put(STORE, { key, raw, ts: Date.now() } satisfies CacheEntry);
}

/** Clave estable a partir de una bbox (redondeada para mejorar aciertos). */
export function bboxKey(bbox: [number, number, number, number]): string {
  return bbox.map((n) => n.toFixed(4)).join(",");
}
