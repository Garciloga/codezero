import {notFound, redirect} from 'next/navigation';
import {getServerUser} from '../../../../lib/supabase-server';
import {resolveBusinessContext} from '../../../../lib/features/business-intelligence/server/context';
import {Shell, MODULES, Form} from '../../../../lib/features/business-intelligence/ui/shell';
import s from '../../../../lib/features/business-intelligence/ui/bi.module.css';
export const dynamic = 'force-dynamic';
const DESC: Record<string, string> = {quality: 'Auditorías, plantillas ponderadas, apelaciones y tendencias.', health: 'Salud de cuentas, compromisos, renovaciones y alertas explicables.', talent: 'Competencias demostradas, brechas y movilidad interna.', process: 'Indicadores, cuellos de botella, causas raíz y antes/después.', voice: 'Feedback, reglas de clasificación y priorización.'};
export default async function Hub({params, searchParams}: {params: Promise<{organizationId: string}>; searchParams: Promise<Record<string, string | string[] | undefined>>}) {
 const {organizationId: org} = await params; const sp = await searchParams;
 const {data: {user}} = await getServerUser(); if (!user) redirect('/login');
 const r = await resolveBusinessContext(org); if (!r) notFound();
 let settings: any = null;
 if (r.ctx.capabilities.includes('bi.settings')) settings = (await r.supabase.from('business_intel_settings').select('*').eq('organization_id', org).maybeSingle()).data;
 return <Shell org={org} orgName={r.organizationName} active="hub" status={typeof sp.status === 'string' ? sp.status.slice(0, 60) : undefined}>
  <p className={s.muted}>Datos reales de tu organización. Las muestras se marcan explícitamente; las demostraciones viven en entornos separados.</p>
  <div className={s.grid}>{MODULES.map(m => <a key={m.key} href={`/business/intelligence/${org}/${m.key}`} className={s.card} style={{textDecoration: 'none', color: 'inherit'}}><h2>{m.label}</h2><p>{DESC[m.key]}</p></a>)}
   <a href={`/business/services/${org}`} className={s.card} style={{textDecoration: 'none', color: 'inherit'}}><h2>Business Services</h2><p>Catálogo, cotizaciones, proyectos y entregables.</p></a></div>
  {r.ctx.capabilities.includes('bi.settings') && <section className={s.card} style={{marginTop: 16}}><h2>Retención y exportaciones</h2>
   <Form org={org} action="settings.save"><label>Retención (días, 90-3650)<input name="retention_days" type="number" min={90} max={3650} defaultValue={settings?.retention_days ?? 730}/></label>
    <fieldset><legend>Roles con exportación</legend>{['admin', 'manager', 'supervisor'].map(x => <label key={x} className={s.inline}><input type="checkbox" name={'export_' + x} defaultChecked={(settings?.export_roles ?? ['owner', 'admin']).includes(x)}/>{x}</label>)}</fieldset></Form></section>}
  <section className={s.card} style={{marginTop: 16}}><h2>Nara Operational Intelligence</h2><p className={s.muted}>Desactivada. Todos los módulos funcionan sin IA; cualquier asistencia futura será opcional, revisada por personas y sin envío externo de datos sin autorización.</p></section>
 </Shell>;
}
