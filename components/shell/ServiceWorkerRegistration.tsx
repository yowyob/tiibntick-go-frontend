"use client";

import { useEffect } from "react";

/**
 * Enregistre le service worker (fichiers statiques et page de repli hors ligne) en production, ou avec
 * NEXT_PUBLIC_ENABLE_SW=1. En développement il est désactivé et retiré, pour ne pas servir de vieux fichiers.
 */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const enabled = process.env.NODE_ENV === "production" || process.env.NEXT_PUBLIC_ENABLE_SW === "1";
    if (!enabled) {
      void navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => void r.unregister()));
      return;
    }
    void navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch((e) => console.warn("[sw]", e));
  }, []);
  return null;
}
