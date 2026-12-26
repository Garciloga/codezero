"use client";
import { useEffect, useRef, useState } from "react";
import { readPresenceToken } from "../../lib/time-tracking/presence-qr";
import { Button } from "../ui";
import { useLanguage } from "../components/localization/provider";
import { clockPanelText } from "../../lib/horizonte/clock-panel";
import s from "./presence-camera.module.css";

type Detector = { detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]> };
type DetectorClass = { new(options: { formats: string[] }): Detector; getSupportedFormats?: () => Promise<string[]> };
type Reader = (video: HTMLVideoElement) => Promise<string[]>;

/** Lector del navegador si existe; si no (iPhone, Firefox, WebView), lee los cuadros en el propio dispositivo. */
async function createReader(): Promise<Reader> {
  const fallback = async (): Promise<Reader> => {
    const { default: jsQR } = await import("jsqr");
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("CANVAS_UNAVAILABLE");
    return async video => {
      const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const image = context.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(image.data, image.width, image.height, { inversionAttempts: "dontInvert" });
      return code?.data ? [code.data] : [];
    };
  };
  const Native = (window as Window & { BarcodeDetector?: DetectorClass }).BarcodeDetector;
  const supported = Native ? await Native.getSupportedFormats?.().catch(() => []) : undefined;
  if (!Native || (supported && !supported.includes("qr_code"))) return fallback();
  const detector = new Native({ formats: ["qr_code"] });
  let local: Reader | null = null;
  return async video => {
    if (local) return local(video);
    try { return (await detector.detect(video)).map(code => code.rawValue); }
    catch { local = await fallback(); return local(video); }
  };
}

function cameraError(error: unknown) {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "No diste permiso para usar la cámara. Actívalo en los ajustes del navegador para este sitio e inténtalo de nuevo.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "Este dispositivo no tiene una cámara disponible. Checa desde un teléfono.";
  if (name === "NotReadableError" || name === "AbortError") return "Otra aplicación está usando la cámara. Ciérrala e inténtalo de nuevo.";
  return "No se pudo abrir la cámara. Inténtalo de nuevo.";
}

export function PresenceCamera({ action, onRead, onCancel, onSkip }: {
  action: "CLOCK_IN" | "CLOCK_OUT";
  onRead: (token: string) => void;
  onCancel: () => void;
  /** Solo para la salida: nadie se queda con la jornada abierta por no poder escanear. */
  onSkip?: () => void;
}) {
  const t = clockPanelText(useLanguage().locale);
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const handlers = useRef({ onRead, onCancel });
  const [message, setMessage] = useState("Abriendo la cámara…");
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => { handlers.current = { onRead, onCancel }; }, [onRead, onCancel]);
  useEffect(() => { const element = dialog.current; if (element && !element.open) element.showModal(); return () => element?.close(); }, []);

  useEffect(() => {
    let active = true;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const element = video.current;
    function stop() {
      active = false;
      clearTimeout(timer);
      stream?.getTracks().forEach(track => track.stop());
      if (element) element.srcObject = null;
    }
    function fail(text: string) { if (!active) return; stop(); setFailed(true); setMessage(text); }
    function visibility() { if (document.hidden) { stop(); handlers.current.onCancel(); } }
    document.addEventListener("visibilitychange", visibility);
    async function start() {
      if (!element || !navigator.mediaDevices?.getUserMedia) return fail("Este navegador no permite usar la cámara. Abre Garciloga en Chrome o Safari desde tu teléfono.");
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
        if (!active) { stream.getTracks().forEach(track => track.stop()); return; }
        element.srcObject = stream;
        await element.play();
      } catch (error) { return fail(cameraError(error)); }
      let read: Reader;
      try { read = await createReader(); } catch { return fail("No se pudo cargar el lector de QR. Revisa tu conexión e inténtalo de nuevo."); }
      if (!active) return;
      setMessage("Apunta al QR de la pantalla de tu sucursal.");
      const inspect = async () => {
        if (!active) return;
        try {
          if (element.readyState >= 2 && element.videoWidth > 0) {
            const codes = await read(element);
            if (!active) return;
            for (const code of codes) {
              const token = readPresenceToken(code, window.location.origin);
              if (token) { stop(); handlers.current.onRead(token); return; }
            }
            if (codes.length) setMessage("Ese QR no es de presencia. Escanea el que muestra la pantalla de tu sucursal.");
          }
        } catch { return fail("No se pudo leer el QR. Inténtalo de nuevo."); }
        if (active) timer = setTimeout(inspect, 180);
      };
      void inspect();
    }
    void start();
    return () => { document.removeEventListener("visibilitychange", visibility); stop(); };
  }, [attempt]);

  return <dialog ref={dialog} className={s.dialog} aria-labelledby="presence-camera-title" onCancel={event => { event.preventDefault(); onCancel(); }}>
    <h2 id="presence-camera-title">{action === "CLOCK_IN" ? t("Escanea para registrar tu entrada") : t("Escanea para registrar tu salida")}</h2>
    <div className={s.frame} data-failed={failed || undefined}><video ref={video} autoPlay muted playsInline aria-label={t("Vista de la cámara")} /></div>
    <p role="status">{t(message)}</p>
    <div className={s.actions}>
      {failed && <Button onClick={() => { setFailed(false); setMessage("Abriendo la cámara…"); setAttempt(value => value + 1); }}>{t("Intentar de nuevo")}</Button>}
      {onSkip && <Button variant="secondary" onClick={onSkip}>{t("Registrar salida sin QR")}</Button>}
      <Button variant="secondary" onClick={onCancel}>{t("Cancelar")}</Button>
    </div>
    {onSkip && <small>{t("Sin QR, tu salida queda registrada y RR. HH. la revisa.")}</small>}
  </dialog>;
}
