/** Geocoding con Nominatim (OSM). Convierte un nombre de lugar en bbox/centro. */

const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";

export interface GeocodeResult {
  displayName: string;
  center: [number, number]; // [lon, lat]
  /** bbox en formato Overpass [s, w, n, e]. */
  bbox: [number, number, number, number];
}

/**
 * Geocodifica una consulta ("Madrid", "Oviedo", "Asturias"). Devuelve el
 * primer resultado con su bbox. Nominatim limita a baja frecuencia: usar
 * de forma interactiva, no en bucle.
 */
export async function geocode(query: string): Promise<GeocodeResult | null> {
  const url = `${NOMINATIM_URL}?q=${encodeURIComponent(
    query
  )}&format=json&limit=1&polygon_geojson=0`;
  const res = await fetch(url, {
    headers: { "Accept-Language": "es" },
  });
  if (!res.ok) throw new Error(`Nominatim error: ${res.status}`);
  const data = (await res.json()) as Array<{
    display_name: string;
    lat: string;
    lon: string;
    boundingbox: [string, string, string, string]; // [s, n, w, e]
  }>;
  if (!data.length) return null;

  const r = data[0];
  const [s, n, w, e] = r.boundingbox.map(Number) as [
    number,
    number,
    number,
    number
  ];
  return {
    displayName: r.display_name,
    center: [Number(r.lon), Number(r.lat)],
    bbox: [s, w, n, e], // reordenado a [s, w, n, e]
  };
}
