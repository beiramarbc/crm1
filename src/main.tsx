import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { ServiceWorkerNavigate } from "./components/ServiceWorkerNavigate";
import { ensureServiceWorker } from "./crm/pushNotifications";
import "./index.css";

void ensureServiceWorker();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <ServiceWorkerNavigate />
      <App />
    </BrowserRouter>
  </StrictMode>,
);
