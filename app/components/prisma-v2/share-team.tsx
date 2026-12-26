'use client';
import LocalizedClient from '../localization/client';
import {useEffect, useState} from 'react';
import styles from './simulator.module.css';

type Org = {id: string; name: string; enabled: boolean};
const COPY = {
  es: {title: 'Compartir con mi equipo', hint: 'Tú decides. Tu líder verá cómo terminó esta simulación, tu punto de no retorno y las competencias que practicaste; no ve cada respuesta. Puedes dejar de compartir cuando quieras.',
    on: 'Compartida', off: 'Compartir', stop: 'Dejar de compartir', error: 'No se pudo cambiar. Inténtalo de nuevo.'},
  en: {title: 'Share with my team', hint: 'Your choice. Your lead will see how this simulation ended, your point of no return and the competencies you practiced; not each answer. You can stop sharing anytime.',
    on: 'Shared', off: 'Share', stop: 'Stop sharing', error: 'Could not change it. Try again.'},
} as const;

/** Solo aparece si el guardado y el compartir están activos y la persona pertenece a alguna organización. */
export default function ShareWithTeam({attemptId, locale}: {attemptId: string; locale: 'es' | 'en'}) {
  const c = COPY[locale];
  const [orgs, setOrgs] = useState<Org[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    fetch('/api/prisma-v2/team-share?attempt=' + encodeURIComponent(attemptId)).then(r => r.json())
      .then(d => setOrgs(d.enabled && Array.isArray(d.organizations) ? d.organizations : [])).catch(() => setOrgs([]));
  }, [attemptId]);
  if (!orgs || orgs.length === 0) return null;
  const toggle = async (o: Org) => {
    setBusy(o.id); setError(false);
    try {
      const res = await fetch('/api/prisma-v2/team-share', {method: 'POST', headers: {'content-type': 'application/json'},
        body: JSON.stringify({attempt: attemptId, organization: o.id, enabled: !o.enabled})});
      const d = await res.json();
      if (!res.ok) throw new Error();
      setOrgs(orgs.map(x => (x.id === o.id ? {...x, enabled: d.enabled === true} : x)));
    } catch { setError(true); } finally { setBusy(null); }
  };
  return <LocalizedClient><section className={styles.share} aria-label={c.title}>
    <h3>{c.title}</h3>
    <p className={styles.help}>{c.hint}</p>
    <ul>{orgs.map(o => <li key={o.id}>
      <span>{o.name}</span>
      <button type="button" className={styles.chip} aria-pressed={o.enabled} disabled={busy === o.id} onClick={() => toggle(o)}>
        {o.enabled ? `${c.on} · ${c.stop}` : c.off}</button>
    </li>)}</ul>
    {error && <p className={styles.error} role="alert">{c.error}</p>}
  </section></LocalizedClient>;
}
