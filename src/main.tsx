import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Capacitor } from "@capacitor/core";
import "./index.css";
import App from "./App";

if (
  typeof window !== "undefined" &&
  "serviceWorker" in navigator &&
  !Capacitor.isNativePlatform() &&
  (window.location.protocol === "https:" || window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")
) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}

// Sync --app-vh so mobile browsers (and old ones without dvh units) get a
// correct full-height layout that follows URL-bar show/hide and rotation.
if (typeof window !== "undefined") {
  const syncViewportHeight = () => {
    try {
      const vv = window.visualViewport;
      const h = vv && typeof vv.height === "number" ? vv.height : window.innerHeight;
      if (h && Number.isFinite(h)) {
        document.documentElement.style.setProperty("--app-vh", `${h / 100}px`);
      }
    } catch {
      // ignore — CSS vh/dvh fallbacks still apply
    }
  };
  syncViewportHeight();
  window.addEventListener("resize", syncViewportHeight);
  window.addEventListener("orientationchange", syncViewportHeight);
  try {
    window.visualViewport?.addEventListener("resize", syncViewportHeight);
  } catch {
    // older browsers without visualViewport
  }
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
