/* ============================================================
   IRVORA · Capacitor Native Android Bridge
   Configures status bar, splash screen, and safe Android hardware
   back-button navigation. On web browsers, every API is a no-op.
   No online authentication callbacks.
   ============================================================ */

import { Capacitor } from "@capacitor/core";
import { App as CapApp } from "@capacitor/app";
import { StatusBar, Style } from "@capacitor/status-bar";

export function isNativeApp(): boolean {
  return typeof window !== "undefined" && Capacitor.isNativePlatform();
}

export function initNativeBridge(onBackPressed?: () => boolean): () => void {
  if (!isNativeApp()) return () => undefined;

  void StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
  void StatusBar.setBackgroundColor({ color: "#050816" }).catch(() => {});

  const backListener = CapApp.addListener("backButton", () => {
    if (onBackPressed && onBackPressed()) return;
    const hash = window.location.hash || "";
    if (hash && hash !== "#/" && hash !== "#/dashboard") {
      window.history.back();
    } else {
      void CapApp.exitApp();
    }
  });

  return () => {
    void backListener.then((l) => l.remove()).catch(() => {});
  };
}
