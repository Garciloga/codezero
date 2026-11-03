"use client";
import LocalizedContent from "../components/localization/client";


import Link from "next/link";
import { FormEvent, useState } from "react";
import { createBrowserSupabase } from "../../lib/supabase";
import { useRouter } from "next/navigation";

export default function ResetPasswordPage() {
  const supabase = createBrowserSupabase();
  const router = useRouter();
  const [password,setPassword]=useState("");
  const [confirm,setConfirm]=useState("");
  const [msg,setMsg]=useState("");
  const [busy,setBusy]=useState(false);

  async function submit(e:FormEvent) {
    e.preventDefault();
    setMsg("");

    if (password.length < 8) {
      setMsg("Usa una contraseña de al menos 8 caracteres.");
      return;
    }

    if (password !== confirm) {
      setMsg("Las contraseñas no coinciden.");
      return;
    }

    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);

    if (error) {
      if (error.code === "same_password") {
        setMsg("La nueva contraseña debe ser distinta de la anterior. Elige otra e inténtalo de nuevo.");
      } else if (error.code === "weak_password") {
        setMsg("La contraseña no cumple los requisitos de seguridad. Utiliza una opción más segura.");
      } else if (error.code === "session_not_found" || error.status === 401 || error.status === 403) {
        setMsg("Tu sesión de recuperación ya no está activa. Solicita un nuevo enlace desde Iniciar sesión.");
      } else {
        setMsg("No pudimos actualizar la contraseña. Intenta con una diferente o solicita un nuevo enlace.");
      }
      return;
    }

    router.push("/dashboard");
    router.refresh();
  }

  return (
    <LocalizedContent><main className="wrap">
      <div className="card" style={{maxWidth:480,margin:"70px auto"}}>
        <span className="pill">SEGURIDAD</span>
        <h1>Nueva contraseña</h1>
        <form onSubmit={submit} className="grid">
          <input type="password" placeholder="Nueva contraseña" minLength={8} value={password} onChange={e=>setPassword(e.target.value)} required />
          <input type="password" placeholder="Confirmar contraseña" minLength={8} value={confirm} onChange={e=>setConfirm(e.target.value)} required />
          <button className="btn" disabled={busy}>{busy ? "Guardando..." : "Guardar contraseña"}</button>
        </form>
        {msg && <p className="muted" role="status" aria-live="polite">{msg}</p>}
        <Link className="btn secondary" href="/login">Volver a iniciar sesión</Link>
      </div>
    </main></LocalizedContent>
  );
}

