"use client";

import LocalizedContent from "../components/localization/client";
import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { createBrowserSupabase } from "../../lib/supabase";
import { useRouter } from "next/navigation";

type LinkStatus = "checking" | "ready" | "unavailable";

export default function ResetPasswordPage() {
  const supabase = useMemo(() => createBrowserSupabase(), []);
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [linkStatus, setLinkStatus] = useState<LinkStatus>("checking");

  useEffect(() => {
    let active = true;
    const url = new URL(window.location.href);
    const fragment = new URLSearchParams(url.hash.slice(1));
    const linkError = url.searchParams.has("error") || url.searchParams.has("error_code") ||
      fragment.has("error") || fragment.has("error_code");

    if (linkError) {
      setLinkStatus("unavailable");
      setMsg("Este enlace ya no es válido. Solicita uno nuevo para configurar tu contraseña.");
      return;
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setLinkStatus(session ? "ready" : "unavailable");
    });
    void supabase.auth.getSession().then(({ data, error }) => {
      if (active) setLinkStatus(!error && data.session ? "ready" : "unavailable");
    }).catch(() => {
      if (active) setLinkStatus("unavailable");
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [supabase]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMsg("");

    if (linkStatus !== "ready") {
      setMsg("El enlace no tiene una sesión activa. Solicita uno nuevo abajo.");
      return;
    }
    if (password.length < 8) {
      setMsg("Usa una contraseña de al menos 8 caracteres.");
      return;
    }
    if (password !== confirm) {
      setMsg("Las contraseñas no coinciden.");
      return;
    }

    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        if (error.status === 401 || error.status === 403 || error.code === "session_not_found") {
          setLinkStatus("unavailable");
          setMsg("Tu sesión de activación terminó. Solicita un nuevo enlace abajo.");
        } else {
          setMsg("No pudimos guardar esa contraseña. Prueba otra que cumpla los requisitos e inténtalo de nuevo.");
        }
        return;
      }
      router.replace("/dashboard");
      router.refresh();
    } catch {
      setMsg("No pudimos conectar para guardar la contraseña. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  async function requestNewLink(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const address = email.trim().toLowerCase();
    if (!address) return;
    setRequesting(true);
    setMsg("");
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(address, {
        redirectTo: window.location.origin + "/reset-password",
      });
      setMsg(error
        ? "No pudimos procesar la solicitud. Espera un momento y vuelve a intentarlo."
        : "Si el correo tiene una cuenta, recibirás un enlace nuevo. Abre solo el mensaje más reciente.");
    } catch {
      setMsg("No pudimos conectar para solicitar el enlace. Inténtalo más tarde.");
    } finally {
      setRequesting(false);
    }
  }

  return (
    <LocalizedContent><main className="wrap">
      <div className="card" style={{ maxWidth: 480, margin: "70px auto" }}>
        <span className="pill">SEGURIDAD</span>
        <h1>Nueva contraseña</h1>
        {linkStatus === "checking" ? (
          <p className="muted" role="status">Verificando tu enlace de activación…</p>
        ) : linkStatus === "ready" ? (
          <form onSubmit={submit} className="grid" aria-busy={busy}>
            <input type="password" placeholder="Nueva contraseña" aria-label="Nueva contraseña"
              autoComplete="new-password" minLength={8} value={password}
              onChange={e => setPassword(e.target.value)} required disabled={busy} />
            <input type="password" placeholder="Confirmar contraseña" aria-label="Confirmar contraseña"
              autoComplete="new-password" minLength={8} value={confirm}
              onChange={e => setConfirm(e.target.value)} required disabled={busy} />
            <button className="btn" disabled={busy}>{busy ? "Guardando..." : "Guardar contraseña"}</button>
          </form>
        ) : (
          <>
            <p className="muted">La invitación pudo haberse usado o expirado. No es necesario crear otra cuenta: solicita un enlace nuevo.</p>
            <form onSubmit={requestNewLink} className="grid" aria-busy={requesting}>
              <label htmlFor="recovery-email">Correo de la cuenta invitada</label>
              <input id="recovery-email" type="email" autoComplete="email"
                placeholder="tu@correo.com" value={email}
                onChange={e => setEmail(e.target.value)} required disabled={requesting} />
              <button className="btn" disabled={requesting}>{requesting ? "Enviando..." : "Enviar nuevo enlace"}</button>
            </form>
          </>
        )}
        {msg && <p className="muted" role="status" aria-live="polite">{msg}</p>}
        <Link className="btn secondary" href="/login">Volver a iniciar sesión</Link>
      </div>
    </main></LocalizedContent>
  );
}
