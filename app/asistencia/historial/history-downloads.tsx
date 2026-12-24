"use client";
import LocalizedClient from "../../components/localization/client";
import { useState } from "react";
import s from "../asistencia.module.css";
import { Button } from "../../ui";

type Format = "xlsx" | "pdf";

/** `copy` llega ya traducido del servidor para no enviar toda la tabla al navegador. */
export function HistoryDownloads({ href, stem, copy }: { href: string; stem: string; copy: Readonly<Record<string, string>> }) {
  const t = (key: string) => copy[key] ?? key;
  const [pending, setPending] = useState<Format | null>(null);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);

  async function download(format: Format) {
    setPending(format);
    setMessage("");
    setFailed(false);
    try {
      const response = await fetch(href + "&format=" + format, { cache: "no-store" });
      if (!response.ok) {
        switch (response.status) {
          case 413:
            throw new Error(t("El archivo supera el límite. Selecciona un periodo más corto."));
          case 422:
            throw new Error(t("El PDF contiene caracteres no compatibles. Usa «Exportar Excel»."));
          case 429:
            throw new Error(t("Se alcanzó el límite de solicitudes. Espera antes de volver a intentar."));
          case 401:
          case 403:
          case 404:
            throw new Error(t("El historial ya no está disponible para tu cuenta. Actualiza la página."));
          default:
            throw new Error(t("No se pudo generar el archivo. Vuelve a intentar."));
        }
      }
      const expected = format === "pdf" ? "application/pdf" :
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
      if (response.headers.get("content-type") !== expected) {
        throw new Error(t("No se recibió el archivo esperado. Actualiza la página y vuelve a intentar."));
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = stem + "." + format;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage(t("Se inició la descarga."));
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error && !(error instanceof TypeError) ? error.message :
        t("No se pudo conectar. Vuelve a intentar cuando recuperes la conexión."));
    } finally {
      setPending(null);
    }
  }

  return <LocalizedClient><>
    <Button variant="secondary" disabled={pending !== null} onClick={() => void download("xlsx")}>
      {pending === "xlsx" ? t("Generando Excel…") : t("Exportar Excel")}
    </Button>
    <Button variant="secondary" disabled={pending !== null} onClick={() => void download("pdf")}>
      {pending === "pdf" ? t("Generando PDF…") : t("Exportar PDF")}
    </Button>
    {message && <span className={s.muted} role={failed ? "alert" : "status"}>{message}</span>}
  </></LocalizedClient>;
}
