"use client";
import LocalizedContent from "../../components/localization/client";
import BrandLogo from "../../components/brand-logo";
import publishedPositions from "../../../lib/position-curricula/published.json";


import Link from "next/link";
import { FormEvent, Suspense, useEffect, useRef, useState } from "react";
import { createBrowserSupabase } from "../../../lib/supabase";
import { registrationDetails, validRegistrationAge } from "../../../lib/registration-details";
import { useLanguage } from "../../components/localization/provider";
import { useRouter, useSearchParams } from "next/navigation";

type Field = "full_name" | "age" | "email" | "password" | "confirm_password" | "eligibility" | "legal";
function LoginForm() {
  const { locale } = useLanguage();
  const searchParams = useSearchParams();
  const supabase = createBrowserSupabase();
  const router = useRouter();
  const requestedMode = searchParams.get("modo");
  const talentOnly = searchParams.get("next")==="/talent/on-demand/portal";
  const candidateConsent = /^\/talent\/on-demand\/consentimiento\?token=[A-Za-z0-9_-]{32}$/.test(searchParams.get("next")??"");
  const candidateEvaluation = /^\/talent\/on-demand\/evaluacion\?token=[A-Za-z0-9_-]{32}$/.test(searchParams.get("next")??"");
  const privateTalentInvitation = candidateConsent||candidateEvaluation;
  const freeOrganizationInvitation = /^\/organizations\/free\/join\?id=[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(searchParams.get("next")??"");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [age, setAge] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [mode, setMode] = useState<"login" | "signup">(requestedMode === "registro" ? "signup" : "login");
  const [msg, setMsg] = useState("");
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [confirmationEmail, setConfirmationEmail] = useState<string | null>(null);
  const [eligibilityConfirmed, setEligibilityConfirmed] = useState(false);
  const [legalAccepted, setLegalAccepted] = useState(false);
  const requestedPosition=searchParams.get("position");
  const [position, setPosition] = useState(()=>publishedPositions.some(p=>p.key===requestedPosition)?requestedPosition!:publishedPositions[0].key);
  useEffect(()=>{if(publishedPositions.some(p=>p.key===requestedPosition))setPosition(requestedPosition!);},[requestedPosition]);

  function changeMode(next: "login" | "signup") {
    setMode(next); setMsg(""); setErrors({}); setShowPassword(false); setConfirmationEmail(null);
  }
  useEffect(() => {
    setMode(requestedMode === "registro" ? "signup" : "login");
    setMsg(""); setErrors({}); setShowPassword(false); setConfirmationEmail(null);
  }, [requestedMode]);

  function clearError(field: Field) { setErrors(previous => ({ ...previous, [field]: undefined })); }
  function fieldError(field: Field) {
    return errors[field] ? <LocalizedContent><p className="public-field-error" id={field + "-error"}>{errors[field]}</p></LocalizedContent> : null;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    setMsg("");
    const nextErrors: Partial<Record<Field, string>> = {};
    if (!email || !(event.currentTarget.elements.namedItem("email") as HTMLInputElement).validity.valid) nextErrors.email = "Escribe un correo válido, como nombre@ejemplo.com.";
    // This is validation copy, not a credential. Reviewed false positive for Secret Keyword.
    if (password.length < 8) nextErrors.password = "Escribe una contraseña de al menos 8 caracteres."; // pragma: allowlist secret
    if (mode === "signup") {
      if (password !== confirmPassword) nextErrors.confirm_password = "Las contraseñas no coinciden.";
      if (fullName.trim().length < 2 || fullName.trim().length > 100) nextErrors.full_name = "Escribe tu nombre, entre 2 y 100 caracteres.";
      if (!validRegistrationAge(age)) nextErrors.age = "Escribe tu edad en años completos o deja el campo vacío.";
      if (!eligibilityConfirmed) nextErrors.eligibility = "Confirma que eres mayor de 18 años o que tienes autorización de tu madre, padre o tutor.";
      if (!legalAccepted) nextErrors.legal = "Acepta los Términos y confirma que leíste el Aviso de privacidad.";
    }
    setErrors(nextErrors);
    const fieldOrder: Field[] = mode === "signup" ? ["full_name", "age", "email", "password", "confirm_password", "eligibility", "legal"] : ["email", "password"];
    const firstError = fieldOrder.find(field => nextErrors[field]);
    if (firstError) { event.currentTarget.querySelector<HTMLInputElement>("#" + firstError)?.focus(); return; }
    submitting.current = true;
    setBusy(true);
    try {
      if (mode === "login") {
        const form=new FormData();form.set("email",email);form.set("password",password);
        const result = await fetch("/api/auth/login",{method:"POST",body:form,credentials:"same-origin"});
        if (!result.ok) return setMsg("No pudimos iniciar sesión. Revisa tus datos o restablece tu contraseña.");
        // Only fixed internal return destinations are accepted; never redirect to an arbitrary URL.
        if(freeOrganizationInvitation)router.push(searchParams.get("next")!);
        else if(privateTalentInvitation)router.push(searchParams.get("next")!);
        else if(searchParams.get("next")==="/talent/on-demand/portal")router.push("/talent/on-demand/portal");
        else if(searchParams.get("next")==="/talent/planes")router.push("/talent/planes");
        else if(searchParams.get("next")==="/help/tickets")router.push("/help/tickets");
        else if(searchParams.get("next")==="/admin/crm/comunicaciones")router.push("/admin/crm/comunicaciones");
        else if(/^\/talent\/(?:candidate|candidato)\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(searchParams.get("next")??""))router.push(searchParams.get("next")!);
        else if(/^\/talento\/invitacion\?token=[A-Za-z0-9_-]{32}$/.test(searchParams.get("next")??""))router.push(searchParams.get("next")!);
        else if(/^\/talent\/consentimiento\?token=[A-Za-z0-9_-]{32}$/.test(searchParams.get("next")??""))router.push(searchParams.get("next")!);
        else router.push("/inicio");
        router.refresh(); return;
      }
      const result = await supabase.auth.signUp({
        email, password,
        options: { data: {
          ...registrationDetails(fullName, age),
          locale,
          ...(talentOnly||privateTalentInvitation ? {} : {learning_position_key: position}),
          signup_terms_version: "2026-10-06",
          signup_terms_accepted_at: new Date().toISOString(),
          age_or_guardian_authorization_confirmed: true,
        } },
      });
      if (result.error) return setMsg("No pudimos crear tu cuenta. Revisa tus datos e intenta de nuevo. Si ya tienes cuenta, entra o restablece tu contraseña.");
      if (!result.data.session) {
        setPassword(""); setConfirmPassword(""); setShowPassword(false); setConfirmationEmail(email); return;
      }
      // Save the chosen position now that a session exists; the page still lets them change it.
      if(!talentOnly&&!privateTalentInvitation) { try { const form = new FormData(); form.set("action", "position"); form.set("position", position); await fetch("/api/positions", { method: "POST", body: form, redirect: "manual" }); } catch {} }
      if(freeOrganizationInvitation)router.push(searchParams.get("next")!);
      else if(privateTalentInvitation)router.push(searchParams.get("next")!);
      else if(searchParams.get("next")==="/talent/on-demand/portal")router.push("/talent/on-demand/portal");
      else router.push("/positions?diagnostic=1&position=" + encodeURIComponent(position)); router.refresh();
    } catch {
      setMsg("No pudimos conectar. Intenta de nuevo en unos momentos.");
    } finally { submitting.current = false; setBusy(false); }
  }

  async function resetPassword() {
    if (submitting.current) return;
    if (!email) { setErrors({ email: "Escribe primero tu correo para enviar el enlace." }); document.getElementById("email")?.focus(); return; }
    submitting.current = true;
    setBusy(true); setMsg("");
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });
      setMsg(error ? "No pudimos enviar el correo de recuperación." : "Te enviamos un enlace para restablecer tu contraseña.");
    } catch { setMsg("No pudimos conectar. Intenta de nuevo en unos momentos."); }
    finally { submitting.current = false; setBusy(false); }
  }

  return <LocalizedContent><main className="wrap">
    <div className="card public-login public-login-orbit">
      <p className="document-brand" aria-label="Garciloga"><BrandLogo /></p>
      {confirmationEmail ? <section aria-labelledby="confirmation-title">
        <h1 id="confirmation-title">Revisa tu correo</h1>
        <p role="status">Revisa <b>{confirmationEmail}</b> y sigue las instrucciones de confirmación para continuar.</p>
        <p className="muted">Si no ves el mensaje, revisa la carpeta de spam. Después vuelve para iniciar sesión.</p>
        <button className="btn" type="button" onClick={() => changeMode("login")}>Volver a Entrar</button>
      </section> : <>
        <div className="public-login-tabs" role="tablist" aria-label="Acceso a Garciloga">
          {(["login", "signup"] as const).map(tab => <button key={tab} id={tab + "-tab"} type="button" role="tab"
            aria-selected={mode === tab} aria-controls="account-panel" tabIndex={mode === tab ? 0 : -1}
            className="btn secondary" disabled={busy} onClick={() => changeMode(tab)}
            onKeyDown={event => {
              if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
              event.preventDefault();
              const next = event.key === "Home" ? "login" : event.key === "End" ? "signup" : mode === "login" ? "signup" : "login";
              changeMode(next);
              event.currentTarget.parentElement?.querySelector<HTMLButtonElement>("#" + next + "-tab")?.focus();
            }}>{tab === "login" ? "Entrar" : "Crear cuenta"}</button>)}
        </div>
        <div id="account-panel" role="tabpanel" aria-labelledby={mode + "-tab"}>
          <p className="auth-orbit-eyebrow">{talentOnly ? "GARCILOGA TALENT · EMPRESAS" : mode === "login" ? "BIENVENIDO DE NUEVO" : "EMPIEZA TU DESARROLLO"}</p>
          <h1>{mode === "login" ? "Iniciar sesión" : "Crea tu cuenta"}</h1>
          <p className="muted">{talentOnly ? "Tu cuenta empresarial es gratuita y se usa para solicitar Talent o HeadHunting sin adquirir una suscripción de Garciloga." : mode === "login" ? "Continúa tu ruta de aprendizaje en Garciloga." : "Únete y desarrolla tus habilidades con aprendizaje y práctica profesional."}</p>

          <form onSubmit={submit} className="grid" noValidate aria-busy={busy}>
            {mode === "signup" && <>
              <div><label htmlFor="full_name"><b>Nombre</b></label>
                <input id="full_name" name="full_name" autoComplete="name" value={fullName} onChange={e => { setFullName(e.target.value); clearError("full_name"); }} required minLength={2} maxLength={100} disabled={busy} aria-invalid={!!errors.full_name} aria-describedby={errors.full_name ? "full_name-error" : undefined} />
                {fieldError("full_name")}
              </div>
              {!talentOnly&&!privateTalentInvitation&&<div><label htmlFor="learning_position_key"><b>Puesto con el que quieres empezar</b></label>
                <select id="learning_position_key" name="learning_position_key" value={position} onChange={e => setPosition(e.target.value)} disabled={busy} aria-describedby="position-help">{publishedPositions.map(p => <option key={p.key} value={p.key} translate="no">{p.title}</option>)}</select>
                <p id="position-help" className="public-field-help">Empiezas con su diagnóstico inicial. Puedes cambiar de puesto cuando quieras; ninguna ruta se bloquea.</p>
              </div>}
              <div><label htmlFor="age"><b>Edad en años (opcional)</b></label>
                <input id="age" name="age" type="text" inputMode="numeric" value={age} onChange={e => { setAge(e.target.value); clearError("age"); }} disabled={busy} aria-invalid={!!errors.age} aria-describedby={errors.age ? "age-help age-error" : "age-help"} />
                <p id="age-help" className="public-field-help">Es un dato de registro. La autorización se confirma abajo.</p>{fieldError("age")}
              </div>
            </>}
            <div><label htmlFor="email"><b>Correo</b></label>
              <input id="email" name="email" placeholder="tu@email.com" type="email" autoComplete="email" value={email} onChange={e => { setEmail(e.target.value); clearError("email"); }} required disabled={busy} aria-invalid={!!errors.email} aria-describedby={errors.email ? "email-error" : undefined} />
              {fieldError("email")}
            </div>
            <div><label htmlFor="password"><b>Contraseña</b></label>
              <div className="public-password"><input id="password" name="password" type={showPassword ? "text" : "password"} autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={e => { setPassword(e.target.value); clearError("password"); }} minLength={8} required disabled={busy} aria-invalid={!!errors.password} aria-describedby={errors.password ? "password-help password-error" : "password-help"} />
                <button className="btn secondary" type="button" disabled={busy} aria-controls="password" aria-pressed={showPassword} onClick={() => setShowPassword(value => !value)}>{showPassword ? "Ocultar" : "Mostrar"}</button>
              </div>
              <p id="password-help" className="public-field-help">{mode === "signup" ? (password.length >= 8 ? "Cumple: al menos 8 caracteres." : "Requisito: al menos 8 caracteres.") : "Usa la contraseña de tu cuenta."}</p>{fieldError("password")}
            </div>
            {mode === "signup" && <div>
              <label htmlFor="confirm_password"><b>Confirmar contraseña</b></label>
              <input id="confirm_password" name="confirm_password" type={showPassword ? "text" : "password"}
                autoComplete="new-password" value={confirmPassword}
                onChange={e => { setConfirmPassword(e.target.value); clearError("confirm_password"); }}
                required minLength={8} disabled={busy}
                aria-invalid={!!errors.confirm_password}
                aria-describedby={errors.confirm_password ? "confirm_password-error" : undefined}/>
              {fieldError("confirm_password")}
            </div>}
            {mode === "signup" && <>
              <div><label className="public-checkbox" htmlFor="eligibility"><input id="eligibility" type="checkbox" checked={eligibilityConfirmed} onChange={e => { setEligibilityConfirmed(e.target.checked); clearError("eligibility"); }} required disabled={busy} aria-invalid={!!errors.eligibility} aria-describedby={errors.eligibility ? "eligibility-error" : undefined} />
                <span>Soy mayor de 18 años o cuento con autorización de mi madre, padre o tutor legal para usar Garciloga.</span></label>{fieldError("eligibility")}
              </div>
              <div><label className="public-checkbox" htmlFor="legal"><input id="legal" type="checkbox" checked={legalAccepted} onChange={e => { setLegalAccepted(e.target.checked); clearError("legal"); }} required disabled={busy} aria-invalid={!!errors.legal} aria-describedby={errors.legal ? "legal-error" : undefined} />
                <span>Acepto los <Link prefetch={false} href="/terms">Términos</Link> y confirmo que leí el <Link prefetch={false} href="/privacy">Aviso de privacidad</Link>.</span></label>{fieldError("legal")}
              </div>
            </>}
            <button className="btn" type="submit" disabled={busy}>{busy ? "Procesando..." : mode === "login" ? "Entrar" : "Crear cuenta"}</button>
          </form>
          {msg && <p className="public-form-message" role="status" aria-live="polite">{msg}</p>}
          {mode === "login" && <button className="btn secondary public-forgot" type="button" disabled={busy} onClick={resetPassword}>Olvidé mi contraseña</button>}
          <p className="public-field-help">Al crear una cuenta aceptas los <Link prefetch={false} href="/terms">Términos</Link> y el <Link prefetch={false} href="/privacy">Aviso de privacidad</Link>.</p>
        </div>
      </>}
    </div>
  </main></LocalizedContent>;
}

export default function Login() {
  return <LocalizedContent><Suspense fallback={<main className="wrap"><p role="status">Preparando acceso…</p></main>}><LoginForm /></Suspense></LocalizedContent>;
}

