'use client';
import Link from 'next/link';
import { FormEvent, useState } from 'react';

export default function ChangePasswordPage() {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [success, setSuccess] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setStatus(''); setSuccess(false);
    if (next.length < 12 || next.length > 256 || next === current) {
      setStatus('Utiliza una contraseña distinta de entre 12 y 256 caracteres.'); return;
    }
    if (next !== confirmation) { setStatus('La confirmación no coincide.'); return; }
    setBusy(true);
    try {
      const result = await fetch('/api/identity-access/password', {
        method: 'POST', credentials: 'same-origin', cache: 'no-store',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({currentPassword: current, newPassword: next}),
      });
      if (result.status === 204) {
        setCurrent(''); setNext(''); setConfirmation('');
        setSuccess(true); setStatus('La contraseña se cambió correctamente.');
      } else if (result.status === 401) setStatus('Inicia sesión para continuar.');
      else if (result.status === 403) setStatus('No se pudo verificar la contraseña actual.');
      else if (result.status === 429) setStatus('Demasiados intentos. Espera antes de volver a intentarlo.');
      else if (result.status === 400 || result.status === 422) setStatus('No se pudo cambiar la contraseña. Revisa los requisitos e inténtalo de nuevo.');
      else setStatus('El servicio no está disponible en este momento. Inténtalo más tarde.');
    } catch { setStatus('No pudimos conectar. Inténtalo de nuevo.'); }
    finally { setBusy(false); }
  }
  return <main className="wrap"><section className="card" style={{maxWidth:520,margin:'48px auto'}}>
    <h1>Cambiar contraseña</h1>
    <p className="muted">Necesitas tu contraseña actual y una nueva de al menos 12 caracteres.</p>
    <form method="post" action="/identity-access/change-password" onSubmit={submit} className="grid" aria-busy={busy}>
      <label htmlFor="current-password">Contraseña actual</label>
      <input id="current-password" name="current-password" type="password" autoComplete="current-password" required
        value={current} onChange={event=>setCurrent(event.target.value)} disabled={busy} maxLength={256} />
      <label htmlFor="new-password">Nueva contraseña</label>
      <input id="new-password" name="new-password" type="password" autoComplete="new-password" required minLength={12} maxLength={256}
        value={next} onChange={event=>setNext(event.target.value)} disabled={busy} />
      <label htmlFor="new-password-confirmation">Confirmar nueva contraseña</label>
      <input id="new-password-confirmation" name="new-password-confirmation" type="password" autoComplete="new-password" required minLength={12} maxLength={256}
        value={confirmation} onChange={event=>setConfirmation(event.target.value)} disabled={busy} />
      <button className="btn" type="submit" disabled={busy}>{busy ? 'Actualizando…' : 'Guardar contraseña'}</button>
    </form>
    {status && <p role={success ? 'status' : 'alert'} aria-live="polite">{status}</p>}
    <p><Link href="/identity-access">Volver a seguridad de la cuenta</Link></p>
    <p><Link href="/recover-access">Olvidé mi contraseña actual</Link></p>
  </section></main>;
}
