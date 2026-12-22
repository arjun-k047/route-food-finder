import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/overpass";
import App from "./App";
import { registerServiceWorker } from "./pwa";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if (import.meta.env.PROD) registerServiceWorker();
