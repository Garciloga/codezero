'use client';
// Portada v2 · Prisma interactivo del hero. Caso de práctica con consecuencias simuladas; no guarda datos.
import { useState } from 'react';
import LocalizedClient from '../localization/client';

type Option = { key: string; label: string; result: string; tone: 'good' | 'mixed' | 'risk'; signal: string };

const OPTIONS: Option[] = [
  { key: 'a', label: 'Ofrecer un descuento para asegurar la renovación', tone: 'risk', signal: 'Retención en riesgo',
    result: 'El cliente acepta, pero el uso sigue cayendo. El problema de adopción reaparece en la siguiente renovación y con menos margen.' },
  { key: 'b', label: 'Agendar una revisión de adopción con el sponsor', tone: 'good', signal: 'Salud de la cuenta mejora',
    result: 'Descubres que dos equipos nunca terminaron el onboarding. Con un plan de 30 días, el uso se recupera antes de la fecha de renovación.' },
  { key: 'c', label: 'Escalar a ventas para que negocie el contrato', tone: 'mixed', signal: 'Relación tensa',
    result: 'Ventas cierra el trato, pero el cliente siente que nadie entendió su problema. Pierdes visibilidad de la cuenta.' },
];

export default function PrismaHero() {
  const [picked, setPicked] = useState<Option | null>(null);
  return <LocalizedClient>
    <div className="pv2-prisma" aria-live="polite">
      <div className="pv2-prisma-bar"><span>Prisma</span><span>Customer Success · Caso de práctica</span></div>
      <div className="pv2-prisma-case">
        <h2>Renovación en 45 días y el uso cayó 40%</h2>
        <p>Tu cuenta más grande dejó de usar dos módulos. El sponsor no responde correos desde hace tres semanas.</p>
      </div>
      <ul className="pv2-prisma-options">
        {OPTIONS.map(option => <li key={option.key}>
          <button type="button" aria-pressed={picked?.key === option.key} onClick={() => setPicked(option)}>
            <span className="pv2-key" aria-hidden="true">{option.key.toUpperCase()}</span>{option.label}
          </button>
        </li>)}
      </ul>
      <div className={'pv2-prisma-result' + (picked ? ' is-shown pv2-' + picked.tone : '')}>
        {picked
          ? <><strong>{picked.signal}</strong><p>{picked.result}</p></>
          : <p>Elige una decisión para ver su consecuencia simulada.</p>}
      </div>
    </div>
  </LocalizedClient>;
}
