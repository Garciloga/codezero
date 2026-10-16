'use client';
import { useState } from 'react';
export default function SessionControls() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function signOutEverywhere() {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const result = await fetch('/api/identity-access/sessions', {
        method: 'POST', credentials: 'same-origin', cache: 'no-store',
      });
      if (result.status === 204) { window.location.assign('/login'); return; }
      setError('No pudimos cerrar las sesiones. Inténtalo más tarde.');
    } catch { setError('No pudimos conectar. Inténtalo de nuevo.'); }
    finally { setBusy(false); }
  }
  return <div>
    <button className="btn secondary" type="button" disabled={busy} onClick={signOutEverywhere}>
      {busy ? 'Cerrando sesiones…' : 'Cerrar sesiones en todos mis dispositivos'}
    </button>
    {error && <p role="alert">{error}</p>}
  </div>;
}
