import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

/** Control de cámara orbital con límites razonables para escala urbana. */
export class CameraController {
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;

  constructor(dom: HTMLElement) {
    this.camera = new THREE.PerspectiveCamera(
      60,
      dom.clientWidth / dom.clientHeight,
      0.1,
      10000
    );
    this.camera.position.set(0, 250, 350);

    this.controls = new OrbitControls(this.camera, dom);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI / 2.05;
    this.controls.maxDistance = 3000;
    this.controls.minDistance = 5;
  }

  resize(w: number, h: number): void {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  update(): void {
    this.controls.update();
  }
}
