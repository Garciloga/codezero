"use client";

import { useState } from "react";
import styles from "./showcase.module.css";

type LinkKind = "area" | "etapa";
type CopyState = "idle" | "copied" | "manual";

/** A link to a public, fictitious scenario; never include unrelated query data. */
export default function SharePreviewLink({ kind, value }: { kind: LinkKind; value: string }) {
  const [copyState, setCopyState] = useState<CopyState>("idle");
  const [manualUrl, setManualUrl] = useState("");

  async function copyLink() {
    const pathname = kind === "area" ? "/garciloga/demo" : "/garciloga/recorrido";
    const url = new URL(pathname, window.location.origin);
    url.searchParams.set(kind, value);
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(url.toString());
      setManualUrl("");
      setCopyState("copied");
    } catch {
      // No clipboard permission? Offer a selectable link instead.
      setManualUrl(url.toString());
      setCopyState("manual");
    }
  }

  return <div className={styles.shareControl}>
    <button type="button" onClick={copyLink}>Copiar enlace de esta vista <span aria-hidden="true">↗</span></button>
    <p role="status" aria-live="polite" className={styles.shareStatus}>
      {copyState === "copied" ? "Enlace copiado." :
       copyState === "manual" ? "Selecciona y copia este enlace manualmente." : ""}
    </p>
    {copyState === "manual" && <label className={styles.shareFallback}>
      Enlace público de ejemplo
      <input type="text" readOnly value={manualUrl}
        onFocus={event => event.currentTarget.select()}
        aria-label="Enlace de ejemplo para copiar" />
    </label>}
  </div>;
}
