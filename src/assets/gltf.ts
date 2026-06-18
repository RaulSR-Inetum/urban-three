import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const loader = new GLTFLoader();
/** Cache de modelos cargados por URL (carga lazy, una sola petición). */
const cache = new Map<string, Promise<THREE.Object3D>>();

/** Escala un modelo uniformemente para que su altura sea `targetH` metros. */
function fitHeight(obj: THREE.Object3D, targetH: number): void {
  const box = new THREE.Box3().setFromObject(obj);
  const size = new THREE.Vector3();
  box.getSize(size);
  const h = size.y || size.length() || 1;
  const k = targetH / h;
  if (Number.isFinite(k) && k > 0) obj.scale.multiplyScalar(k);
}

/** Caja de fallback si el GLTF falla. */
export function fallbackBox(color = 0xff5252, h = 2): THREE.Object3D {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(1, h, 1),
    new THREE.MeshStandardMaterial({ color })
  );
  mesh.position.y = h / 2;
  mesh.castShadow = true;
  return mesh;
}

/**
 * Carga un GLTF con cache y escalado automático a metros. Devuelve una copia
 * clonable; el llamante debe clonar por instancia.
 */
export function loadGLTF(url: string, targetHeight = 3): Promise<THREE.Object3D> {
  let p = cache.get(url);
  if (!p) {
    p = loader
      .loadAsync(url)
      .then((gltf) => {
        const root = gltf.scene;
        fitHeight(root, targetHeight);
        root.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) {
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });
        return root;
      })
      .catch((err) => {
        console.warn(`GLTF fallo (${url}):`, err);
        return fallbackBox();
      });
    cache.set(url, p);
  }
  return p;
}
