# Modelado Urbano Sostenible — Contexto del proyecto

> Documento vivo. Sirve como contexto para crear prompts y entender el estado de la app.
> **Última actualización:** 2026-06-18 (zona geográfica: geocoding + bbox + selección de área; coherencia asset↔capa; Multi*)

## 1. Resumen

App **local-first** de modelado urbano sostenible con **three.js + GIS**. Carga mapas reales de España (GeoJSON / OSM), permite editar en **2D** (plano) y visualizar/poblar en **3D** con mobiliario urbano modular. Enfoque: zonas verdes, movilidad sostenible, urbanismo no agresivo.

- **Stack:** TypeScript, Vite, three.js, proj4, @turf/turf, earcut, osmtogeojson, idb
- **Arranque:** `npm install` → `npm run dev` → http://localhost:5173
- **Build:** `npm run build` · **Typecheck:** `npx tsc --noEmit`

## 2. Principio de arquitectura

**GIS = modelo único de verdad. 2D y 3D son vistas.** La edición muta el `GeoStore`, que emite eventos por el `EventBus`; las vistas se reconstruyen al reaccionar. Separación estricta: **datos GIS / lógica / render**.

```
mapa (GeoJSON/OSM) → projection (WGS84→UTM metros) → GeoStore
   → LayerManager → Renderer2D (Canvas2D)
   → Scene3D (extrusión three.js) + AssetRegistry
   → ProjectStore (IndexedDB / JSON)
```

## 3. Estructura de carpetas

```
src/
├── core/         EventBus.ts · config.ts · App.ts (orquestador)
├── gis/          projection.ts · types.ts · GeoStore.ts · cache.ts · geocode.ts · loaders/{geojson,osm}.ts
├── layers/       types.ts · LayerManager.ts
├── render2d/     Renderer2D.ts · tools/{RouteTool,EditTool,DrawTool,AreaSelectTool}.ts
├── render3d/     Scene3D.ts · CameraController.ts · extrude.ts
├── assets/       UrbanObject.ts · AssetRegistry.ts · placement.ts · gltf.ts · catalog/index.ts
├── analysis/     metrics.ts
├── plugins/      PluginAPI.ts · examplePlugin.ts
├── persistence/  ProjectStore.ts
├── ui/           UI.ts · styles.css
└── main.ts       entrypoint
public/data/      demo.geojson (zona Madrid)
```

## 4. Módulos y API pública

| Módulo | Símbolo | Responsabilidad / API clave |
|--------|---------|------------------------------|
| EventBus | `bus` | `on(evt, h)`, `emit(evt, payload)`. Eventos en `AppEvents` |
| config | `config` | Proyección (EPSG:25830 UTM 30N), `center`, `background` |
| App | `App` | Orquesta vistas, modo 2D/3D, colocación de assets |
| projection | `toLocal`, `toGeo` | Conversión geo ↔ metros locales centrados en `center` |
| projection | `toLocal`, `toGeo`, `setOrigin` | Conversión geo ↔ metros; origen re-centrable por zona |
| GeoStore | `geoStore` | `load`, `add`, `update`, `remove`, `clear`, `get`, `all`, `byType` |
| cache | `getCached`, `setCached`, `bboxKey` | Cache IndexedDB (TTL 7d) de respuestas Overpass |
| geocode | `geocode` | Nominatim: nombre de lugar → centro + bbox |
| loaders | `loadGeoJSON`, `classify`, `subtypeOf`, `loadFromOverpass`, `loadFromLocation`, `bboxAround` | Normalizan a `GeoFeature[]` (incl. Multi*) |
| LayerManager | `layerManager` | `list`, `addLayer`, `setVisible`, `isVisible`, `visibleFeatures` |
| Renderer2D | `Renderer2D` | Vista Canvas2D. `featureAt`, `vertexAt`, `setSelected`, `setBBox`, `clientToWorld`, `panEnabled` |
| RouteTool / EditTool / DrawTool / AreaSelectTool | clases | Rutas · edición de vértices · dibujo · selección de área (bbox) |
| Scene3D | `Scene3D` | Escena three.js. `camera`, `assetGroup`, `setVisible`, `selectAt`, `pickFeatureId`, `setMergeBuildings`, `clearAssets` |
| extrude | `buildMesh`, `extrudeFootprint`, `flatPolygon`, `tubeLine`, `lineFeature` | Footprint → geometría (validada) |
| gltf | `loadGLTF`, `fallbackBox` | Carga GLTF lazy + cache + escalado a metros |
| placement | `canPlaceCategoryOn`, `allowedCategories`, `FEATURE_ASSET_RULES` | Reglas de coherencia capa↔asset |
| AssetRegistry | `assetRegistry` | `register`, `registerFromJSON`, `catalog`, `getAssetsForLayer`, `canPlaceOn`, `build`, `place`, `restore` |
| metrics | `computeMetrics` | Cobertura verde, densidad, accesibilidad a transporte |
| PluginAPI | `loadPlugin`, `toolRegistry` | `registerAsset/AssetDef/Layer/Tool`, `onEvent` |
| ProjectStore | `projectStore` | `save`, `load`, `list`, `exportFile`, `importFile`, `setContext`, `onRestoreContext` (features + assets + defs + zona) |
| UI | `UI` | Toolbar + sidebar + paneles vivos (zona, métricas, selección) |

## 5. Modelo de datos

```ts
// src/gis/types.ts
FeatureType =
  | "road" | "transit" | "green" | "building" | "water"
  | "cycleway" | "pedestrian" | "parking" | "buslane"
  | "garden" | "shade" | "solar"
GeometryKind = "point" | "line" | "polygon"
LocalCoord = [number, number]            // metros, no lon/lat

interface GeoFeature {
  id: string;
  type: FeatureType;
  geometry: GeometryKind;
  coords: LocalCoord[];                   // proyectadas a metros
  props: Record<string, unknown>;         // tags OSM originales
  subtype?: string;                       // jerarquía viario / modo transporte
  height?: number;                        // edificios (extrusión)
}
```

Clasificación automática ampliada (`classify()`): jerarquía de viario (motorway…residential), ciclovías, peatonal, parking, carril bus, huertos (allotments/garden), sombra, solar, verde y agua. Altura de edificios: `height` o `building:levels × 3 m` (fallback 9 m).

## 6. Eventos (EventBus)

`gis:loaded` · `gis:featureAdded` · `gis:featureUpdated` · `gis:featureRemoved` · `gis:cleared` · `layer:visibilityChanged` · `view:modeChanged` · `selection:changed` · `asset:placed` · `project:saved` · `project:loaded` · `metrics:updated` · `tool:changed` · `location:changed`

## 7. Capas por defecto

verde, huertos, agua, sombra, aparcamiento, solar, edificios, peatonal, viario, ciclovías, carril bus, transporte (cada una con color, z-order y visibilidad). Definidas en [src/layers/types.ts](src/layers/types.ts). Plugins pueden añadir capas vía `layerManager.addLayer`.

## 8. Catálogo de assets 3D

`bench.basic` (Banco), `tree.basic` (Árbol), `court.basic` (Cancha), `shelter.basic` (Marquesina), `lamp.basic` (Farola), `car.basic` (Coche), `charger.ev` (Cargador EV), `shade.pergola` (Pérgola), `solar.panel` (Panel solar). Categorías alineadas con `FeatureType`; cada asset implementa `UrbanAsset { id, label, category, factory }`.

**Coherencia capa↔asset** ([src/assets/placement.ts](src/assets/placement.ts)): `FEATURE_ASSET_RULES` mapea cada tipo a categorías permitidas (green→tree/bench/court, parking→car/shade/ev_charger, pedestrian→bench/lamp/tree, solar→solar…). `getAssetsForLayer(type)` filtra y `canPlaceOn(id, type)` valida (no se permite mobiliario sobre `water`/`building`).

## 9. Funcionalidad operativa

- [x] Carga de GeoJSON real y proyección a metros (origen re-centrable por zona)
- [x] Carga OSM vía Overpass con cache IndexedDB (bbox dinámico, TTL 7d)
- [x] Geometrías Multi* (MultiPolygon/MultiLineString/MultiPoint) en loaders
- [x] Zona geográfica: geocoding Nominatim (`loadFromLocation`), selección de área por rectángulo, bbox dibujado en 2D, panel de zona (nombre/centro/km²/features)
- [x] Cambio de zona seguro: `geoStore.clear` + `clearAssets` + disposición de geometrías
- [x] Clasificación OSM ampliada (12 tipos + jerarquía de viario)
- [x] Vista 2D Canvas2D con pan/zoom y capas
- [x] Edición 2D: selección, arrastre de vértices, borrado, dibujo de polígonos/líneas
- [x] Creación de rutas de transporte (bus/tranvía/metro)
- [x] Vista 3D robusta: validación de geometría, edificios extruidos, superficies planas, viario como Tube, fallback seguro
- [x] Navegación orbital (OrbitControls)
- [x] Selección 3D por raycasting con highlight y panel de propiedades
- [x] Colocación de mobiliario urbano con validación de coherencia capa↔asset
- [x] Assets dinámicos: registro desde JSON, GLTFLoader (lazy + cache + escalado), caja de fallback
- [x] Métricas urbanas (cobertura verde, densidad, accesibilidad a transporte)
- [x] Optimización opcional: fusión de geometría de edificios
- [x] Toggle de capas en 2D y 3D
- [x] Persistencia IndexedDB + export/import JSON (features + assets + defs + zona)
- [x] Sistema de plugins (assets, capas, herramientas, eventos) + plugin de ejemplo

## 10. Cómo extender (recetas para prompts)

- **Nuevo asset procedural:** `assetRegistry.register({ id, label, category, factory: () => Object3D })` en [src/assets/catalog/index.ts](src/assets/catalog/index.ts).
- **Asset GLTF/data-driven:** `assetRegistry.registerFromJSON({ id, label, category, source:"gltf", url, targetHeight })` (carga lazy con cache y escalado).
- **Nuevo tipo de feature:** ampliar `FeatureType` en [types.ts](src/gis/types.ts), reglas en `classify()`/`subtypeOf()` de [loaders/geojson.ts](src/gis/loaders/geojson.ts), capa en [layers/types.ts](src/layers/types.ts) y render en `buildMesh()` de [render3d/extrude.ts](src/render3d/extrude.ts) + ancho 2D en [Renderer2D.ts](src/render2d/Renderer2D.ts).
- **Nueva herramienta 2D:** crear clase en [src/render2d/tools/](src/render2d/tools) que mute `geoStore` y use `renderer.featureAt`/`vertexAt`/`clientToWorld`; cablear en `App.applyTool` y `UI` (ToolId).
- **Plugin externo:** implementar `Plugin { name, setup(ctx) }` y `loadPlugin(plugin)`; `ctx` ofrece `registerAsset/AssetDef/Layer/Tool` y `onEvent`. Ver [src/plugins/examplePlugin.ts](src/plugins/examplePlugin.ts).
- **Métricas nuevas:** añadir función pura en [src/analysis/metrics.ts](src/analysis/metrics.ts) y exponer en `UrbanMetrics` + panel de [UI.ts](src/ui/UI.ts).
- **Coherencia capa↔asset:** ajustar `FEATURE_ASSET_RULES` en [src/assets/placement.ts](src/assets/placement.ts); usar `assetRegistry.getAssetsForLayer(type)`/`canPlaceOn(id, type)`.
- **Cargar otra zona:** `loadFromLocation("Oviedo")` (geocoding) o herramienta "Seleccionar área" (rectángulo → bbox → Overpass); el origen se re-centra con `setOrigin` automáticamente.
- **Cambiar zona/proyección:** editar `config.center` y `config.projectionDef` en [src/core/config.ts](src/core/config.ts).

🧊 Edición y coherencia de interacción

 Edición directa en 3D con TransformControls (mover/rotar/escalar features y assets) sincronizada al GeoStore
 EditController común que unifique lógica de edición 2D/3D
 Sincronización total de ediciones 2D ↔ 3D (una única fuente de interacción)


✏️ Edición geométrica avanzada (2D)

 Inserción de vértices en segmentos
 Eliminación de vértices con validación de geometría
 Snapping:

a vértices
a segmentos
a cuadrícula (opcional configurable)




🌍 Gestión de mapa real (CRÍTICO UX)

 Búsqueda de ubicación real (dirección/postal) vía geocoding (Nominatim)
 Selección de zona por nombre (ciudad, barrio, etc.)
 Selector de área interactivo (drag bbox en 2D)
 Visualización de zona activa:

bounding box
nombre de ubicación
centro geográfico


 Panel de contexto geográfico (UI):

coordenadas
tamaño
nº features


 Persistencia de zona en ProjectStore
 Cambio dinámico de zona sin reiniciar app
 Ampliación de límites de renderizado (gestión de bounding extents grandes)


🧱 GIS y geometría avanzada

 Soporte completo de geometrías:

MultiPolygon
MultiLineString


 Polígonos con huecos (anillos interiores)
 Validaciones geométricas robustas (anti-corruption layer en loaders)


🧩 Assets y sistema urbano

 Alineación completa Assets ↔ Capas (FeatureType)
 Reglas de colocación por capa (context-aware assets)
 Transformación interactiva de assets (mover/rotar/escalar persistente)
 Instancing real (InstancedMesh) para assets repetidos
 Sistema LOD básico para distancia


🏗️ Modelo urbano extendido

 Nuevas entidades urbanas:

estaciones de transporte
puntos de recarga EV (como feature)
barreras acústicas
zonas inundables
infraestructura ciclista avanzada
mobiliario inteligente (IoT)




📊 Análisis y métricas

 Métricas avanzadas:

sombra solar por hora
isocronas de transporte
ratio verde/habitante


 Actualización incremental (no recalcular todo en cada cambio)


🧠 Adaptatividad del sistema

 Adaptación automática según densidad urbana:

visibilidad de capas
sugerencias de assets


 Perfil de zona:

urbana densa
suburbana
rural




💾 Persistencia y proyectos

 Multi-proyecto real:

múltiples IDs
metadata (nombre, ubicación, fecha)


 Selector de proyecto en UI
 Preview de proyecto (bbox + resumen)


⚡ Rendimiento y bundle

 Code-splitting:

three.js
GLTFLoader
controls


 Lazy loading de escenas 3D
 Optimización de reconstrucción tras cambios en GeoStore


🔌 Arquitectura y extensibilidad

 Expansión PluginAPI:

herramientas 2D
reglas de edición
análisis personalizados


 Hooks avanzados de EventBus (middleware opcional)

## 12. Convenciones

- TS estricto (`noUnusedLocals`, `noImplicitReturns`...). Alias `@/*` → `src/*`.
- Coordenadas internas **siempre en metros locales**; convertir en los bordes (loaders/persistencia).
- Las vistas **no mutan** el modelo salvo vía herramientas que escriben en `geoStore`.
- Comunicación entre módulos **solo** por `EventBus` (sin acoplar render con datos).

---
**Mantenimiento:** actualizar las secciones 9 y 11 al añadir/terminar funcionalidad, y la 4/5/6 al cambiar APIs o el modelo.
