import * as THREE from "three";
import { assetRegistry } from "../AssetRegistry";

const wood = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.9 });
const metal = new THREE.MeshStandardMaterial({ color: 0x546e7a, metalness: 0.6 });

/** Catálogo base de mobiliario urbano (geometría procedural ligera). */
export function registerDefaultCatalog(): void {
  assetRegistry.register({
    id: "bench.basic",
    label: "Banco",
    category: "bench",
    factory: () => {
      const g = new THREE.Group();
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.1, 0.5), wood);
      seat.position.y = 0.45;
      const back = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.5, 0.1), wood);
      back.position.set(0, 0.7, -0.2);
      for (const x of [-0.8, 0.8]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.45, 0.5), metal);
        leg.position.set(x, 0.22, 0);
        g.add(leg);
      }
      g.add(seat, back);
      g.traverse((o) => (o.castShadow = true));
      return g;
    },
  });

  assetRegistry.register({
    id: "tree.basic",
    label: "Árbol",
    category: "tree",
    factory: () => {
      const g = new THREE.Group();
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.15, 0.2, 2, 8),
        wood
      );
      trunk.position.y = 1;
      const crown = new THREE.Mesh(
        new THREE.IcosahedronGeometry(1.4, 1),
        new THREE.MeshStandardMaterial({ color: 0x4caf50, roughness: 1 })
      );
      crown.position.y = 2.8;
      g.add(trunk, crown);
      g.traverse((o) => (o.castShadow = true));
      return g;
    },
  });

  assetRegistry.register({
    id: "court.basic",
    label: "Cancha",
    category: "court",
    factory: () => {
      const court = new THREE.Mesh(
        new THREE.BoxGeometry(15, 0.1, 28),
        new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 1 })
      );
      court.position.y = 0.05;
      court.receiveShadow = true;
      return court;
    },
  });

  assetRegistry.register({
    id: "shelter.basic",
    label: "Marquesina",
    category: "shelter",
    factory: () => {
      const g = new THREE.Group();
      const roof = new THREE.Mesh(
        new THREE.BoxGeometry(4, 0.1, 1.6),
        new THREE.MeshStandardMaterial({ color: 0x90a4ae, metalness: 0.4 })
      );
      roof.position.y = 2.4;
      for (const x of [-1.8, 1.8]) {
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.06, 0.06, 2.4, 8),
          metal
        );
        post.position.set(x, 1.2, -0.7);
        g.add(post);
      }
      g.add(roof);
      g.traverse((o) => (o.castShadow = true));
      return g;
    },
  });

  assetRegistry.register({
    id: "lamp.basic",
    label: "Farola",
    category: "lamp",
    factory: () => {
      const g = new THREE.Group();
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.1, 4, 8),
        metal
      );
      pole.position.y = 2;
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.25, 12, 8),
        new THREE.MeshStandardMaterial({ color: 0xfff59d, emissive: 0xfff176 })
      );
      head.position.y = 4;
      g.add(pole, head);
      g.traverse((o) => (o.castShadow = true));
      return g;
    },
  });

  assetRegistry.register({
    id: "car.basic",
    label: "Coche",
    category: "car",
    factory: () => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(2, 0.6, 4.2),
        new THREE.MeshStandardMaterial({ color: 0x3949ab, metalness: 0.4 })
      );
      body.position.y = 0.6;
      const cabin = new THREE.Mesh(
        new THREE.BoxGeometry(1.8, 0.6, 2),
        new THREE.MeshStandardMaterial({ color: 0x90caf9, metalness: 0.3 })
      );
      cabin.position.set(0, 1.1, -0.2);
      g.add(body, cabin);
      g.traverse((o) => (o.castShadow = true));
      return g;
    },
  });

  assetRegistry.register({
    id: "charger.ev",
    label: "Cargador EV",
    category: "ev_charger",
    factory: () => {
      const g = new THREE.Group();
      const post = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 1.4, 0.3),
        new THREE.MeshStandardMaterial({ color: 0x2e7d32 })
      );
      post.position.y = 0.7;
      const screen = new THREE.Mesh(
        new THREE.BoxGeometry(0.3, 0.4, 0.05),
        new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0x004d40 })
      );
      screen.position.set(0, 1, 0.18);
      g.add(post, screen);
      g.traverse((o) => (o.castShadow = true));
      return g;
    },
  });

  assetRegistry.register({
    id: "shade.pergola",
    label: "Pérgola sombra",
    category: "shade",
    factory: () => {
      const g = new THREE.Group();
      const canopy = new THREE.Mesh(
        new THREE.BoxGeometry(4, 0.15, 4),
        new THREE.MeshStandardMaterial({ color: 0x8d6e63, roughness: 1 })
      );
      canopy.position.y = 2.6;
      for (const [x, z] of [[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8]]) {
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.08, 2.6, 8),
          wood
        );
        post.position.set(x, 1.3, z);
        g.add(post);
      }
      g.add(canopy);
      g.traverse((o) => (o.castShadow = true));
      return g;
    },
  });

  assetRegistry.register({
    id: "solar.panel",
    label: "Panel solar",
    category: "solar",
    factory: () => {
      const g = new THREE.Group();
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(3, 0.1, 1.8),
        new THREE.MeshStandardMaterial({ color: 0x1565c0, metalness: 0.5, roughness: 0.3 })
      );
      panel.position.y = 1.4;
      panel.rotation.x = -0.5;
      const stand = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.4, 0.1), metal);
      stand.position.y = 0.7;
      g.add(panel, stand);
      g.traverse((o) => (o.castShadow = true));
      return g;
    },
  });
}
