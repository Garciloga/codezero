import type {ReactNode} from 'react';
import s from './bi.module.css';
export const MODULES = [
 {key: 'quality', label: 'Quality'}, {key: 'health', label: 'Customer Health'}, {key: 'talent', label: 'Talent Match'},
 {key: 'process', label: 'Process Intelligence'}, {key: 'voice', label: 'Voice'},
] as const;
const STATUS: Record<string, string> = {ok: 'Cambios guardados.', forbidden: 'No tienes permiso para esta acción.', state: 'La acción no es válida en el estado actual.', not_found: 'Registro no encontrado en tu organización.', unavailable: 'Servicio no disponible. Intenta de nuevo.', no_mobility_consent: 'La persona no ha autorizado revisiones de movilidad.', reviewer_must_differ: 'La revisión debe hacerla otra persona.', approver_must_differ: 'La aprobación debe hacerla otra persona.', profile: 'La persona no tiene perfil profesional.'};
export function Shell({org, orgName, active, children, status}: {org: string; orgName: string; active: string; children: ReactNode; status?: string}) {
 const msg = status ? STATUS[status] ?? (status.startsWith('invalid_') ? `Dato inválido: ${status.slice(8)}` : 'Error: ' + status) : null;
 return <main className={s.page} lang="es">
  <header className={s.head}><h1>Garciloga Business Intelligence</h1><span className={s.muted}>{orgName}</span></header>
  <nav aria-label="Business Intelligence"><ul className={s.nav}>
   <li><a href={`/business/intelligence/${org}`} aria-current={active === 'hub' ? 'page' : undefined}>Resumen</a></li>
   {MODULES.map(m => <li key={m.key}><a href={`/business/intelligence/${org}/${m.key}`} aria-current={active === m.key ? 'page' : undefined}>{m.label}</a></li>)}
   <li><a href={`/business/services/${org}`} aria-current={active === 'services' ? 'page' : undefined}>Business Services</a></li>
  </ul></nav>
  {msg && <p className={s.alert} role={status === 'ok' ? 'status' : 'alert'}>{msg}</p>}
  {children}
 </main>;
}
export function Form({org, action, children, label = 'Guardar'}: {org: string; action: string; children?: ReactNode; label?: string}) {
 return <form className={s.form} method="post" action={`/api/business-intel/${org}`}><input type="hidden" name="action" value={action}/>{children}<button className={s.btn} type="submit">{label}</button></form>;
}
export function Empty({children}: {children: ReactNode}) { return <p className={s.muted} role="note">{children}</p>; }
export function Table({cols, rows}: {cols: string[]; rows: ReactNode[][]}) {
 return <div className={s.tableWrap}><table className={s.table}><thead><tr>{cols.map(c => <th key={c} scope="col">{c}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table></div>;
}
export function Bars({items}: {items: {label: string; value: number; max: number}[]}) {
 return <ul style={{listStyle: 'none', padding: 0, display: 'grid', gap: 8}}>{items.map(i => <li key={i.label}><div className={s.inline}><span>{i.label}</span><strong>{i.value}</strong></div><div className={s.bar} role="img" aria-label={`${i.label}: ${i.value}`}><span style={{width: `${i.max ? Math.min(100, i.value / i.max * 100) : 0}%`}}/></div></li>)}</ul>;
}
export function ActionsPanel({org, module, actions, resourceOptions}: {org: string; module: string; actions: any[]; resourceOptions?: {id: string; label: string}[]}) {
 return <section className={s.card}><h2>Acciones correctivas y seguimiento</h2>
  {actions.length ? <Table cols={['Acción', 'Estado', 'Vence', 'Base → Resultado', 'Actualizar']} rows={actions.map(a => [a.title, a.status, a.due_on ?? '—', a.metric ? `${a.metric}: ${a.baseline ?? '—'} → ${a.result ?? '—'}` : '—',
   <Form key="u" org={org} action="action.update" label="Actualizar"><input type="hidden" name="id" value={a.id}/>
    <select name="status" defaultValue={a.status} aria-label="Estado"><option value="open">Abierta</option><option value="in_progress">En curso</option><option value="done">Completada</option><option value="cancelled">Cancelada</option></select>
    <input name="result" type="number" step="any" placeholder="Resultado medido" aria-label="Resultado"/><input name="outcome" placeholder="Resultado / nota" aria-label="Nota"/></Form>])}/> : <Empty>Sin acciones registradas.</Empty>}
  <details><summary>Nueva acción</summary><Form org={org} action="action.create"><input type="hidden" name="module" value={module}/>
   {resourceOptions && <label>Vinculada a<select name="resource_id"><option value="">—</option>{resourceOptions.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}</select></label>}
   <label>Título<input name="title" required minLength={3} maxLength={160}/></label><label>Detalle<textarea name="detail" maxLength={2000}/></label>
   <label>Vence<input name="due_on" type="date"/></label><label>Métrica (opcional)<input name="metric" pattern="[a-z0-9_]{2,60}"/></label><label>Valor base<input name="baseline" type="number" step="any"/></label></Form></details>
 </section>;
}
