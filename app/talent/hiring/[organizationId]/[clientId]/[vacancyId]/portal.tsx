'use client';
import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import type {
  Room,
  Candidate,
} from '../../../../../../lib/talent/hiring/types';
import type { HiringAction } from '../../../../../../lib/talent/hiring/input';
import s from './portal.module.css';
const stateLabels: Record<string, string> = {
  open: 'Activa',
  on_hold: 'En pausa',
  filled: 'Cubierta',
  cancelled: 'Cancelada',
  sourced: 'Identificado',
  screening: 'Filtro inicial',
  interview: 'Entrevista',
  assessment: 'Evaluación',
  shortlisted: 'Finalista',
  offer: 'Oferta',
  hired: 'Contratado',
  rejected: 'Descartado',
  withdrawn: 'Retirada',
  draft: 'Borrador',
  sent: 'Enviada',
  accepted: 'Aceptada',
  declined: 'Rechazada',
  expired: 'Vencida',
  scheduled: 'Programada',
  completed: 'Completada',
  active: 'Activa',
  claimed: 'En revisión',
  void: 'Anulada',
  closed: 'Cerrada',
  fulfilled: 'Cumplida',
};
const labels: Partial<Record<HiringAction, string>> = {
  comment: 'Comentario',
  message: 'Mensaje al reclutador',
  shortlist: 'Añadir a shortlist',
  evaluation: 'Evaluación del comité',
  assessment_request: 'Solicitar evaluación',
  incident: 'Registrar incidencia',
  negotiation: 'Registrar negociación',
  interview: 'Programar entrevista',
  offer: 'Preparar propuesta',
  placement: 'Registrar contratación efectiva',
  approval: 'Decisión sobre oferta',
  claim_warranty: 'Solicitar revisión de garantía',
};
export default function Portal({
  initial,
  endpoint,
  back,
}: {
  initial: Room;
  endpoint: string;
  back: string;
}) {
  const [room, setRoom] = useState(initial),
    [selected, setSelected] = useState(
      initial.candidates[0]?.applicationId ?? '',
    ),
    [action, setAction] = useState<HiringAction>('comment'),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState('');
  const candidate = room.candidates.find((c) => c.applicationId === selected);
  const staff = room.role === 'staff',
    editable = room.role !== 'viewer' && !room.cancelled;
  async function mutate(a: HiringAction, values: Record<string, unknown>) {
    setBusy(true);
    setNotice('');
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: a,
          applicationId: selected,
          expectedVersion: room.version,
          requestId: crypto.randomUUID(),
          ...values,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.error);
      const fresh = await fetch(endpoint, { cache: 'no-store' });
      if (!fresh.ok) throw Error('No se pudo actualizar el proceso');
      setRoom(await fresh.json());
      setNotice('Cambio guardado.');
    } catch (e) {
      setNotice(
        e instanceof Error && e.message === 'TALENT_VERSION_CONFLICT'
          ? 'El proceso cambió. Actualiza la página antes de continuar.'
          : e instanceof Error && e.message === 'TALENT_FORBIDDEN'
            ? 'Tu rol o las condiciones del servicio no permiten esta acción.'
            : e instanceof Error && e.message === 'TALENT_INVALID_TRANSITION'
              ? 'El estado actual del proceso no permite este cambio.'
              : 'No se pudo guardar. Revisa los datos y actualiza el proceso.',
      );
    } finally {
      setBusy(false);
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    const values: Record<string, unknown> = { ...data };
    for (const k of ['score', 'duration'])
      if (k in values) values[k] = Number(values[k]);
    for (const [field, target] of [
      ['salaryAmount', 'salaryCents'],
      ['feeAmount', 'feeCents'],
    ])
      if (values[field] !== undefined) {
        values[target] = Math.round(Number(values[field]) * 100);
        delete values[field];
      }
    if (values.scheduledAt)
      values.scheduledAt = new Date(String(values.scheduledAt)).toISOString();
    if (values.expiresAt)
      values.expiresAt = new Date(String(values.expiresAt)).toISOString();
    void mutate(action, values);
  }
  const eventLabels = {
    ...labels,
    cancel_interview: 'Entrevista cancelada',
    accept_offer: 'Oferta aceptada',
    decline_offer: 'Oferta rechazada',
    send_offer: 'Oferta enviada',
    publish: 'Perfil autorizado',
    activate_warranty: 'Garantía activada',
    cancel_placement: 'Colocación cerrada',
    revoke: 'Perfil retirado',
  };
  const money = (o: Candidate['offers'][number]) =>
    new Intl.NumberFormat('es-MX', {
      style: 'currency',
      currency: o.currency,
    }).format(o.salary_cents / 100);
  return (
    <main className={s.root}>
      <header className={s.header}>
        <div>
          <Link href={back}>← Vacantes</Link>
          <p className={s.eyebrow}>GARCILOGA TALENT / HIRING ROOM</p>
          <h1>{room.title}</h1>
          <p>
            {room.cancelled
              ? 'Proceso cancelado'
              : (stateLabels[room.status] ?? room.status)}{' '}
            · Comité, finalistas y contratación
          </p>
        </div>
        {room.exportAllowed && (
          <a className={s.button} href={`${endpoint}?export=1`}>
            Exportar reporte autorizado
          </a>
        )}
      </header>
      <div className={s.metrics}>
        <div>
          <strong>{room.candidates.length}</strong>Finalistas autorizados
        </div>
        <div>
          <strong>{room.approvers.length}</strong>Responsables de aprobación
        </div>
        <div>
          <strong>
            {room.candidates.reduce(
              (n, c) =>
                n + c.placements.filter((p) => p.status === 'active').length,
              0,
            )}
          </strong>
          Contrataciones activas
        </div>
      </div>
      <p role="status" aria-live="polite">
        {notice}
      </p>
      {!room.candidates.length ? (
        <section className={s.panel}>
          <h2>Sin candidatos compartidos</h2>
          <p>
            El equipo de reclutamiento publicará los perfiles autorizados para
            esta vacante.
          </p>
        </section>
      ) : (
        <>
          <section className={s.panel}>
            <h2>Comparación de competencias</h2>
            <div className={s.scroll}>
              <table>
                <thead>
                  <tr>
                    <th>Finalista</th>
                    <th>Etapa</th>
                    <th>Competencias autorizadas</th>
                  </tr>
                </thead>
                <tbody>
                  {room.candidates.map((c) => (
                    <tr key={c.applicationId}>
                      <td>
                        <button
                          onClick={() => setSelected(c.applicationId)}
                          aria-pressed={selected === c.applicationId}
                        >
                          {c.profile.name}
                        </button>
                      </td>
                      <td>
                        {stateLabels[c.stage] ?? c.stage}
                        <br />
                        <small>{c.lists?.join(' · ')}</small>
                      </td>
                      <td>
                        {c.profile.competencies
                          .map((v) => `${v.name}: ${v.score}/100`)
                          .join(' · ') || 'Sin resultados compartidos'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          {candidate && (
            <div className={s.columns}>
              <section className={s.panel}>
                <h2>{candidate.profile.name}</h2>
                <p>{candidate.profile.summary}</p>
                <h3>Evidencias y entrevistas autorizadas</h3>
                {candidate.profile.evidence.map((v, i) => (
                  <article key={i}>
                    <small>{v.kind}</small>
                    <h4>{v.title}</h4>
                    <p>{v.summary}</p>
                  </article>
                ))}
                <h3>Agenda de entrevistas</h3>
                {candidate.interviews.map((i) => (
                  <article key={i.id}>
                    <p>
                      {new Date(i.scheduled_at).toLocaleString('es-MX')} ·{' '}
                      {stateLabels[i.status] ?? i.status}
                    </p>
                    {editable && i.status === 'scheduled' && (
                      <button
                        disabled={busy}
                        onClick={() =>
                          void mutate('cancel_interview', { interviewId: i.id })
                        }
                      >
                        Cancelar entrevista
                      </button>
                    )}
                  </article>
                ))}
                <h3>Offer Desk</h3>
                {candidate.offers.map((o) => (
                  <article key={o.id}>
                    <p>
                      {money(o)} · {stateLabels[o.status] ?? o.status} · Inicio
                      propuesto: {o.start_date}
                    </p>
                    <small>Oferta {o.id}</small>
                    {staff && editable && (
                      <div className={s.actions}>
                        {o.status === 'draft' && (
                          <button
                            disabled={busy}
                            onClick={() =>
                              void mutate('send_offer', { offerId: o.id })
                            }
                          >
                            Enviar tras aprobaciones
                          </button>
                        )}
                        {['draft', 'sent'].includes(o.status) && (
                          <button
                            disabled={busy}
                            onClick={() =>
                              void mutate('withdraw_offer', { offerId: o.id })
                            }
                          >
                            Retirar oferta
                          </button>
                        )}
                      </div>
                    )}
                  </article>
                ))}
                {staff &&
                  editable &&
                  candidate.offers.some((o) => o.status === 'sent') && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const d = Object.fromEntries(
                          new FormData(e.currentTarget),
                        );
                        void mutate(
                          d.decision === 'accepted'
                            ? 'accept_offer'
                            : 'decline_offer',
                          d,
                        );
                      }}
                    >
                      <h4>Registrar respuesta documentada del candidato</h4>
                      <label>
                        Oferta
                        <select name="offerId">
                          {candidate.offers
                            .filter((o) => o.status === 'sent')
                            .map((o) => (
                              <option key={o.id} value={o.id}>
                                {money(o)}
                              </option>
                            ))}
                        </select>
                      </label>
                      <label>
                        Respuesta
                        <select name="decision">
                          <option value="accepted">Aceptada</option>
                          <option value="declined">Rechazada</option>
                        </select>
                      </label>
                      <label>
                        Referencia de confirmación
                        <input
                          name="responseReference"
                          required
                          maxLength={500}
                        />
                      </label>
                      <button disabled={busy}>Registrar respuesta</button>
                    </form>
                  )}
                <h3>Colocaciones y garantía</h3>
                <p>
                  La reposición requiere revisión de las condiciones del
                  contrato.
                </p>
                {candidate.placements.map((p) => (
                  <article key={p.id}>
                    <p>
                      Inicio efectivo: {p.start_date} ·{' '}
                      {stateLabels[p.status] ?? p.status}
                    </p>
                    {candidate.warranties
                      .filter((w) => w.placement_id === p.id)
                      .map((w) => (
                        <p key={w.id}>
                          Garantía: {stateLabels[w.status] ?? w.status} · hasta{' '}
                          {w.ends_on}
                        </p>
                      ))}
                    {room.canPlace && editable && p.status === 'active' && (
                      <div className={s.actions}>
                        <button
                          disabled={busy}
                          onClick={() =>
                            void mutate('activate_warranty', {
                              placementId: p.id,
                            })
                          }
                        >
                          Verificar y activar garantía
                        </button>
                        <button
                          disabled={busy}
                          onClick={() =>
                            void mutate('cancel_placement', {
                              placementId: p.id,
                            })
                          }
                        >
                          Cerrar colocación y anular garantía
                        </button>
                      </div>
                    )}
                  </article>
                ))}
              </section>
              <section className={s.panel}>
                <h2>Hiring Committee</h2>
                <p>
                  Las decisiones se registran con participante y fecha. Cada
                  responsable aprueba la propuesta concreta.
                </p>
                {editable && (
                  <form onSubmit={submit}>
                    <label>
                      Acción
                      <select
                        aria-label="Acción"
                        value={action}
                        onChange={(e) =>
                          setAction(e.target.value as HiringAction)
                        }
                      >
                        {Object.entries(labels)
                          .filter(
                            ([key]) =>
                              ![
                                'offer',
                                'placement',
                                'claim_warranty',
                              ].includes(key) || staff,
                          )
                          .filter(
                            ([key]) =>
                              !['placement', 'claim_warranty'].includes(key) ||
                              room.canPlace,
                          )
                          .filter(
                            ([key]) =>
                              key !== 'approval' || room.role === 'approver',
                          )
                          .map(([key, label]) => (
                            <option key={key} value={key}>
                              {label}
                            </option>
                          ))}
                      </select>
                    </label>
                    {[
                      'comment',
                      'message',
                      'shortlist',
                      'evaluation',
                      'assessment_request',
                      'incident',
                      'negotiation',
                      'approval',
                      'claim_warranty',
                    ].includes(action) && (
                      <label>
                        Detalle
                        <textarea name="text" required maxLength={2000} />
                      </label>
                    )}
                    {action === 'shortlist' && (
                      <label>
                        Lista
                        <select name="list">
                          <option value="shortlist">Shortlist</option>
                          <option value="terna">Terna</option>
                        </select>
                      </label>
                    )}
                    {action === 'evaluation' && (
                      <>
                        <label>
                          Competencia
                          <input name="competency" required maxLength={120} />
                        </label>
                        <label>
                          Resultado / 100
                          <input
                            name="score"
                            type="number"
                            min={0}
                            max={100}
                            required
                          />
                        </label>
                      </>
                    )}
                    {action === 'approval' && (
                      <>
                        <label>
                          Oferta
                          <select name="offerId" required>
                            {candidate.offers
                              .filter((o) => o.status === 'draft')
                              .map((o) => (
                                <option key={o.id} value={o.id}>
                                  {money(o)} · {o.start_date}
                                </option>
                              ))}
                          </select>
                        </label>
                        <label>
                          Decisión
                          <select name="decision">
                            <option value="approve">Aprobar</option>
                            <option value="reject">Rechazar</option>
                          </select>
                        </label>
                      </>
                    )}
                    {action === 'interview' && (
                      <>
                        <label>
                          Fecha y hora local
                          <input
                            name="scheduledAt"
                            type="datetime-local"
                            required
                          />
                        </label>
                        <label>
                          Duración (minutos)
                          <input
                            name="duration"
                            type="number"
                            defaultValue={60}
                            min={15}
                            max={240}
                            required
                          />
                        </label>
                      </>
                    )}
                    {['offer', 'placement'].includes(action) && (
                      <label>
                        Fecha de inicio
                        <input name="startDate" type="date" required />
                      </label>
                    )}
                    {action === 'offer' && (
                      <>
                        <label>
                          Salario mensual bruto
                          <input
                            name="salaryAmount"
                            type="number"
                            min={0.01}
                            step="0.01"
                            required
                          />
                        </label>
                        <label>
                          Moneda
                          <input
                            name="currency"
                            defaultValue="MXN"
                            pattern="[A-Z]{3}"
                            required
                          />
                        </label>
                        <label>
                          Vencimiento
                          <input
                            name="expiresAt"
                            type="datetime-local"
                            required
                          />
                        </label>
                      </>
                    )}
                    {action === 'claim_warranty' && (
                      <>
                        <label>
                          Colocación
                          <select name="placementId" required>
                            {candidate.placements
                              .filter((p) => p.status === 'active')
                              .map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.start_date} · {p.id}
                                </option>
                              ))}
                          </select>
                        </label>
                        <label>
                          Causa contractual
                          <input name="reason" required maxLength={120} />
                        </label>
                      </>
                    )}
                    {action === 'placement' && (
                      <>
                        <label>
                          Oferta aceptada
                          <select name="offerId" required>
                            {candidate.offers
                              .filter((o) => o.status === 'accepted')
                              .map((o) => (
                                <option key={o.id} value={o.id}>
                                  {money(o)}
                                </option>
                              ))}
                          </select>
                        </label>
                        <label>
                          Honorario contractual
                          <input
                            name="feeAmount"
                            type="number"
                            min={0}
                            step="0.01"
                            required
                          />
                        </label>
                      </>
                    )}
                    <button className={s.primary} disabled={busy}>
                      Guardar {labels[action]?.toLowerCase()}
                    </button>
                  </form>
                )}
                <h3>Historial de decisiones y comunicación</h3>
                <ol className={s.timeline}>
                  {room.events
                    .filter((e) => e.applicationId === selected)
                    .map((e) => (
                      <li key={e.id}>
                        <strong>
                          {eventLabels[e.kind as keyof typeof eventLabels] ??
                            'Registro del proceso'}
                        </strong>
                        <p>
                          {String(
                            e.payload.text ??
                              e.payload.decision ??
                              'Registro de proceso',
                          )}
                        </p>
                        <small>
                          {new Date(e.at).toLocaleString('es-MX')} ·
                          Participante {e.actor}
                        </small>
                      </li>
                    ))}
                </ol>
              </section>
            </div>
          )}
        </>
      )}
      {staff && editable && (
        <button
          disabled={busy}
          onClick={() =>
            void mutate('cancel_room', { applicationId: undefined })
          }
        >
          Cancelar proceso y retirar ofertas pendientes
        </button>
      )}
    </main>
  );
}
