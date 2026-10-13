"use client";

import { useEffect, useRef, useState } from "react";

/** Reading position only. Never a graded score, lesson completion or diploma. */
export default function LessonCheckpoint({
  lessonId, initialPercent,
}: { lessonId: number; initialPercent: number }) {
  const [percent, setPercent] = useState(initialPercent);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(initialPercent > 0
    ? "Punto de lectura recuperado de tu cuenta." : "Tu punto de lectura aún no se ha guardado.");
  const started = useRef(false);

  async function saveReading(nextPercent: number) {
    setSaving(true);
    try {
      const result = await fetch("/api/lessons/checkpoint", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          lesson_id: String(lessonId), reading_percent: String(nextPercent),
        }),
      });
      const payload = await result.json().catch(() => null);
      if (!result.ok || typeof payload?.saved_percent !== "number") {
        throw new Error("checkpoint failed");
      }
      setPercent(payload.saved_percent);
      setMessage("Punto de lectura guardado en tu cuenta.");
    } catch {
      setMessage("No se pudo guardar el punto de lectura. Inténtalo de nuevo.");
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    // Opening a lesson records a durable checkpoint, never verified progress.
    void saveReading(0);
    // No unmount flush or navigator beacon; only confirmed server writes count.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonId]);

  return (
    <section className="card" aria-label="Punto de lectura" style={{ marginTop: 20 }}>
      <h3>Tu punto de lectura</h3>
      <p className="muted">Se conserva al cerrar sesión o cambiar de dispositivo. No equivale a una actividad aprobada.</p>
      <div className="bar" role="progressbar" aria-label="Lectura guardada" aria-valuemin={0} aria-valuemax={99} aria-valuenow={percent}>
        <i style={{ width: `${percent}%` }} />
      </div>
      <p className="muted">{percent}% de lectura registrada</p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {[25, 50, 75, 99].map(value => (
          <button key={value} className="btn secondary" type="button"
            disabled={saving || value <= percent} onClick={() => void saveReading(value)}>
            Guardar {value}%
          </button>
        ))}
      </div>
      <p aria-live="polite" role="status" className="muted" style={{ marginBottom: 0, marginTop: 12 }}>
        {saving ? "Guardando…" : message}
      </p>
    </section>
  );
}
