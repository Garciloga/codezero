"use client";
import { useState } from "react";
import s from "../asistencia.module.css";
import { Button } from "../../ui";

type Format = "xlsx" | "pdf";

export function HistoryDownloads({ href, stem }: { href: string; stem: string }) {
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
            throw new Error("El archivo supera el límite. Selecciona un periodo más corto.");
          case 422:
            throw new Error("El PDF contiene caracteres no compatibles. Usa «Exportar Excel».");
          case 429:
            throw new Error("Se alcanzó el límite de solicitudes. Espera antes de volver a intentar.");
          case 401:
          case 403:
          case 404:
            throw new Error("El historial ya no está disponible para tu cuenta. Actualiza la página.");
          default:
            throw new Error("No se pudo generar el archivo. Vuelve a intentar.");
        }
      }
      const expected = format === "pdf" ? "application/pdf" :
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
      if (response.headers.get("content-type") !== expected) {
        throw new Error("No se recibió el archivo esperado. Actualiza la página y vuelve a intentar.");
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = stem + "." + format;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage("Se inició la descarga.");
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error && !(error instanceof TypeError) ? error.message :
        "No se pudo conectar. Vuelve a intentar cuando recuperes la conexión.");
    } finally {
      setPending(null);
    }
  }

  return <>
    <Button variant="secondary" disabled={pending !== null} onClick={() => void download("xlsx")}>
      {pending === "xlsx" ? "Generando Excel…" : "Exportar Excel"}
    </Button>
    <Button variant="secondary" disabled={pending !== null} onClick={() => void download("pdf")}>
      {pending === "pdf" ? "Generando PDF…" : "Exportar PDF"}
    </Button>
    {message && <span className={s.muted} role={failed ? "alert" : "status"}>{message}</span>}
  </>;
}
