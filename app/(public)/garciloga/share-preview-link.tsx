"use client";

import { useState } from "react";
import { PRODUCT_AREAS } from "./content";
import { STORY_STEPS } from "./recorrido/content";
import styles from "./showcase.module.css";

type LinkKind = "area" | "etapa";
type CopyState = "idle" | "copied" | "manual" | "invalid";

const ALLOWED_SHARE_IDS: Record<LinkKind, ReadonlySet<string>> = {
  area: new Set(PRODUCT_AREAS.map(item => item.id)),
  etapa: new Set(STORY_STEPS.map(item => item.id))
};

/** A link to a public, fictitious scenario; never include unrelated query data. */
export default function SharePreviewLink({ kind, value }: { kind: LinkKind; value: string }) {
  const [copyState, setCopyState] = useState<CopyState>("idle");
  const [manualUrl, setManualUrl] = useState("");

  async function copyLink() {
    // Enforce known fictitious IDs even if a future caller passes unsanitized props.
    if (!ALLOWED_SHARE_IDS[kind].has(value)) {
      setManualUrl("");
      setCopyState("invalid");
      return;
    }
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
       copyState === "manual" ? "Selecciona y copia este enlace manualmente." :
       copyState === "invalid" ? "Esta vista no tiene un enlace compartible." : ""}
    </p>
    {copyState === "manual" && <label className={styles.shareFallback}>
      Enlace público de ejemplo
      <input type="text" readOnly value={manualUrl}
        onFocus={event => event.currentTarget.select()}
        aria-label="Enlace de ejemplo para copiar" />
    </label>}
  </div>;
}
