import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { bus } from "@/core/EventBus";
import { config } from "@/core/config";
import { layerManager } from "@/layers/LayerManager";
import { CameraController } from "./CameraController";
import { buildMesh } from "./extrude";

/**
 * Escena three.js. Es una vista del GeoStore: reconstruye la geometría cuando
 * el modelo cambia. Aloja también los assets urbanos instanciados.
 */
export class Scene3D {
  readonly scene = new THREE.Scene();
  readonly renderer: THREE.WebGLRenderer;
  /** Cámara activa, expuesta para raycasting/colocación de assets. */
  camera!: THREE.PerspectiveCamera;
  private cam: CameraController;
  /** Grupo con la geometría derivada del GIS (se reconstruye al cambiar). */
  private gisGroup = new THREE.Group();
  /** Grupo persistente de assets urbanos colocados por el usuario. */
  readonly assetGroup = new THREE.Group();
  private running = false;
  private raycaster = new THREE.Raycaster();
  /** Objeto resaltado actualmente y su emissive original. */
  private highlighted: THREE.Mesh | null = null;
  private prevEmissive = new THREE.Color();
  /** Fusiona edificios en una sola malla (menos draw calls, sin selección individual). */
  private mergeBuildings = false;

  constructor(private container: HTMLElement) {
    this.scene.background = new THREE.Color(config.background);
    this.scene.add(this.gisGroup, this.assetGroup);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.shadowMap.enabled = true;
    this.container.appendChild(this.renderer.domElement);

    this.cam = new CameraController(this.container);
    this.setupLights();
    this.setupGround();
    this.resize();

    window.addEventListener("resize", () => this.resize());
    this.camera = this.cam.camera;
    const rebuild = () => this.rebuild();
    bus.on("gis:loaded", rebuild);
    bus.on("gis:featureAdded", rebuild);
    bus.on("gis:featureUpdated", rebuild);
    bus.on("gis:featureRemoved", rebuild);
    bus.on("layer:visibilityChanged", rebuild);
  }

  private setupLights(): void {
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x556677, 1.0));
    const sun = new THREE.DirectionalLight(0xffffff, 1.4);
    sun.position.set(300, 500, 200);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.far = 2000;
    (sun.shadow.camera as THREE.OrthographicCamera).left = -800;
    (sun.shadow.camera as THREE.OrthographicCamera).right = 800;
    (sun.shadow.camera as THREE.OrthographicCamera).top = 800;
    (sun.shadow.camera as THREE.OrthographicCamera).bottom = -800;
    this.scene.add(sun);
  }

  private setupGround(): void {
    const grid = new THREE.GridHelper(4000, 80, 0xcccccc, 0xe0e0e0);
    this.scene.add(grid);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(4000, 4000),
      new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 1 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.01;
    ground.receiveShadow = true;
    this.scene.add(ground);
  }

  /** Reconstruye la geometría GIS desde las features visibles. */
  private rebuild(): void {
    this.clearHighlight();
    disposeChildren(this.gisGroup);
    this.gisGroup.clear();
    const buildingGeos: THREE.BufferGeometry[] = [];
    let buildingColor = 0xb0bec5;

    for (const f of layerManager.visibleFeatures()) {
      const color = layerManager.get(f.type)?.color ?? 0x888888;
      const mesh = buildMesh(f, color);
      if (!mesh) continue;

      if (this.mergeBuildings && f.type === "building" && mesh instanceof THREE.Mesh) {
        buildingColor = color;
        buildingGeos.push(mesh.geometry as THREE.BufferGeometry);
        continue;
      }
      mesh.userData.featureId = f.id;
      this.gisGroup.add(mesh);
    }

    if (buildingGeos.length) {
      const merged = mergeGeometries(buildingGeos, false);
      if (merged) {
        const mesh = new THREE.Mesh(
          merged,
          new THREE.MeshStandardMaterial({ color: buildingColor, roughness: 0.85 })
        );
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.gisGroup.add(mesh);
      }
    }
  }

  /** Activa/desactiva la fusión de edificios (optimización de render). */
  setMergeBuildings(value: boolean): void {
    this.mergeBuildings = value;
    this.rebuild();
  }

  /** Elimina todos los assets colocados, liberando su geometría. */
  clearAssets(): void {
    disposeChildren(this.assetGroup);
    this.assetGroup.clear();
  }

  /** Raycast en NDC sobre geometría GIS y assets; resalta y emite selección. */
  selectAt(ndc: THREE.Vector2): void {
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects(
      [this.gisGroup, this.assetGroup],
      true
    );
    const hit = hits.find((h) => (h.object as THREE.Mesh).isMesh);
    this.clearHighlight();
    if (!hit) {
      bus.emit("selection:changed", { id: null });
      return;
    }
    const obj = hit.object as THREE.Mesh;
    this.highlight(obj);
    const id =
      this.findUserData(obj, "featureId") ?? this.findUserData(obj, "instanceId");
    bus.emit("selection:changed", { id: id ?? null });
  }

  /** Busca un dato en el objeto o sus ancestros. */
  private findUserData(obj: THREE.Object3D, key: string): string | null {
    let o: THREE.Object3D | null = obj;
    while (o) {
      if (o.userData[key]) return String(o.userData[key]);
      o = o.parent;
    }
    return null;
  }

  /** featureId de la geometría GIS bajo un NDC (para validar colocación). */
  pickFeatureId(ndc: THREE.Vector2): string | null {
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects([this.gisGroup], true);
    const hit = hits.find((h) => (h.object as THREE.Mesh).isMesh);
    return hit ? this.findUserData(hit.object, "featureId") : null;
  }

  private highlight(mesh: THREE.Mesh): void {
    const mat = mesh.material as THREE.MeshStandardMaterial;
    if (!mat || !mat.emissive) return;
    this.highlighted = mesh;
    this.prevEmissive.copy(mat.emissive);
    mat.emissive.setHex(0x464feb);
    mat.emissiveIntensity = 0.6;
  }

  private clearHighlight(): void {
    if (!this.highlighted) return;
    const mat = this.highlighted.material as THREE.MeshStandardMaterial;
    if (mat && mat.emissive) mat.emissive.copy(this.prevEmissive);
    this.highlighted = null;
  }

  setVisible(visible: boolean): void {
    // Oculta el contenedor completo para que no intercepte eventos en 2D.
    this.container.style.display = visible ? "block" : "none";
    this.running = visible;
    if (visible) {
      this.resize();
      this.loop();
    }
  }

  private resize(): void {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w === 0 || h === 0) return;
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.cam.resize(w, h);
  }

  private loop = (): void => {
    if (!this.running) return;
    this.cam.update();
    this.renderer.render(this.scene, this.cam.camera);
    requestAnimationFrame(this.loop);
  };
}

/** Libera geometrías de los hijos de un grupo (evita fugas de memoria).
 *  No libera materiales: algunos se comparten entre instancias del catálogo. */
function disposeChildren(group: THREE.Object3D): void {
  group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
  });
}
