/**
 * Configuración global. La proyección por defecto es UTM 30N (ETRS89),
 * adecuada para el centro de la península. Configurable por zona.
 */
export interface AppConfig {
  /** Código EPSG de la proyección métrica local. */
  projection: string;
  /** Definición proj4 de la proyección. */
  projectionDef: string;
  /** Centro geográfico inicial [lon, lat]. */
  center: [number, number];
  /** Color de fondo del render 3D. */
  background: number;
}

export const config: AppConfig = {
  projection: "EPSG:25830",
  projectionDef:
    "+proj=utm +zone=30 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs",
  // Madrid (Puerta del Sol) como demo por defecto.
  center: [-3.70325, 40.41678],
  background: 0xeef1f5,
};
