import { App } from "./core/App";

const app = new App();
app.init().catch((err) => {
  console.error("Error al iniciar la aplicación:", err);
});
