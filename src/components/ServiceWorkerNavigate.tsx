import { useEffect } from "react";
import { useNavigate } from "react-router-dom";

/** Abre a rota do aviso quando o corretor toca na notificação. */
export function ServiceWorkerNavigate() {
  const navigate = useNavigate();

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    const onMessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data || data.type !== "NAVIGATE") return;
      const url = typeof data.url === "string" ? data.url : "";
      if (!url.startsWith("/")) return;
      navigate(url);
    };

    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => {
      navigator.serviceWorker.removeEventListener("message", onMessage);
    };
  }, [navigate]);

  return null;
}
