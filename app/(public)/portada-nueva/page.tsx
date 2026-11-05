// Portada v2 · propuesta en vista previa (noindex). Combina taste (estructura), impeccable (acabado) y emil (movimiento).
// Para activarla como portada, mover este contenido a app/(public)/page.tsx y actualizar las pruebas que fijan la portada anterior.
import Link from 'next/link';
import type { Metadata } from 'next';
import LocalizedContent from '../../components/localization/server';
import PrismaHero from '../../components/portada/prisma-hero';
import { PUBLIC_PROGRAM_GUIDE } from '../../../lib/public-program-guide';
import './portada-v2.css';

export const metadata: Metadata = {
  title: 'Garciloga · Practica tu puesto antes de vivirlo',
  robots: { index: false, follow: false },
};

const AREAS: { title: string; keys: string[] }[] = [
  { title: 'Experiencia de cliente y soporte', keys: ['customer_success', 'onboarding', 'customer_support', 'tech_support_l3'] },
  { title: 'Cuentas, producto y proyectos', keys: ['account_manager', 'key_account_manager', 'product_specialist', 'project_manager'] },
  { title: 'Liderazgo y equipos', keys: ['manager_team_lead'] },
];

const STEPS = [
  { title: 'Elige un puesto', text: 'Conoce sus procesos, sus métricas y las situaciones que enfrenta cada semana.' },
  { title: 'Toma la decisión', text: 'Cada caso te pone frente a alternativas reales del puesto, con información incompleta.' },
  { title: 'Ve la consecuencia y corrige', text: 'Prisma simula el efecto de tu decisión, la compara con otras rutas y te muestra qué reforzar.' },
];

const FAQ = [
  { q: '¿Necesito saber programar?', a: 'No. Empiezas por un puesto y sus situaciones. La programación es una ruta técnica opcional.' },
  { q: '¿Cuánto cuesta?', a: 'El Nivel 1 es gratis y no pide tarjeta. Los planes y sus límites están en Precios.' },
  { q: '¿Sirve para mi equipo?', a: 'Sí. Los managers ven fortalezas y brechas por competencia, sin exponer las respuestas individuales a compañeros.' },
  { q: '¿Puedo cancelar cuando quiera?', a: 'Sí. Conservas tu plan hasta el final del periodo pagado.' },
  { q: '¿Dónde pido ayuda?', a: 'En el Centro de ayuda o en Contacto.' },
];

export default function PortadaNueva() {
  return <LocalizedContent><main className="pv2">

    <section className="pv2-screen pv2-hero" aria-labelledby="pv2-title">
      <div className="pv2-wrap pv2-hero-grid">
        <div className="pv2-hero-copy">
          <h1 id="pv2-title">Practica tu puesto antes de vivirlo</h1>
          <p className="pv2-lead">Formación por puesto para Customer Success, soporte, cuentas, proyectos y liderazgo. Tomas decisiones reales del trabajo y ves sus consecuencias antes de enfrentarlas.</p>
          <p className="pv2-fact"><strong>9 programas por puesto</strong> · Nivel 1 gratis, sin tarjeta</p>
          <div className="pv2-actions">
            <Link prefetch={false} className="pv2-btn pv2-btn-primary" href="/login?modo=registro">Empezar gratis</Link>
            <Link prefetch={false} className="pv2-btn pv2-btn-ghost" href="#como-funciona">Ver cómo funciona</Link>
          </div>
        </div>
        <PrismaHero/>
      </div>
    </section>

    <section id="como-funciona" className="pv2-screen" aria-labelledby="pv2-how">
      <div className="pv2-wrap">
        <h2 id="pv2-how">Decide, observa la consecuencia y corrige</h2>
        <ol className="pv2-steps">
          {STEPS.map((step, i) => <li key={step.title} style={{ '--i': i } as React.CSSProperties}>
            <span className="pv2-step-dot" aria-hidden="true"/>
            <h3>{step.title}</h3><p>{step.text}</p>
          </li>)}
        </ol>
      </div>
    </section>

    <section className="pv2-screen pv2-tint" aria-labelledby="pv2-roles">
      <div className="pv2-wrap">
        <h2 id="pv2-roles">Nueve programas, tres áreas</h2>
        <div className="pv2-areas">
          {AREAS.map(area => <div key={area.title} className="pv2-area">
            <h3>{area.title}</h3>
            <ul>{area.keys.map(key => <li key={key}>
              <Link prefetch={false} href="/programas"><strong>{PUBLIC_PROGRAM_GUIDE[key].name}</strong><span>{PUBLIC_PROGRAM_GUIDE[key].goal}</span></Link>
            </li>)}</ul>
          </div>)}
        </div>
      </div>
    </section>

    <section className="pv2-screen pv2-diag" aria-labelledby="pv2-diag">
      <div className="pv2-wrap pv2-split">
        <div>
          <h2 id="pv2-diag">Descubre por dónde empezar en minutos</h2>
          <p className="pv2-lead">El diagnóstico revisa tus competencias para el puesto que te interesa, te recomienda el primer paso y te muestra cómo podrías verte al terminar el programa.</p>
          <div className="pv2-actions"><Link prefetch={false} className="pv2-btn pv2-btn-primary" href="/diagnostico">Hacer mi diagnóstico</Link></div>
        </div>
        <div className="pv2-meter-card" aria-hidden="true">
          {[['Descubrimiento', 72], ['Manejo de riesgos', 48], ['Comunicación con sponsor', 61], ['Métricas SaaS', 35]].map(([label, value]) =>
            <div key={label as string} className="pv2-meter"><span>{label}</span><i style={{ '--v': value } as React.CSSProperties}/></div>)}
          <p>Tu primer paso: <strong>Métricas SaaS y retención</strong></p>
        </div>
      </div>
    </section>

    <section className="pv2-screen pv2-dark" aria-labelledby="pv2-teams">
      <div className="pv2-wrap pv2-split">
        <div className="pv2-team-board" aria-hidden="true">
          <div className="pv2-team-head"><span>Equipo de Customer Success</span><span>6 personas</span></div>
          {[['Adopción y valor', 'fuerte'], ['Renovaciones', 'fuerte'], ['Escalaciones', 'reforzar'], ['Negociación', 'reforzar'], ['Métricas', 'en curso']].map(([label, state]) =>
            <div key={label} className="pv2-team-row"><span>{label}</span><em className={'pv2-tag pv2-tag-' + state.replace(' ', '-')}>{state}</em></div>)}
        </div>
        <div>
          <h2 id="pv2-teams">Ve dónde crece tu equipo y dónde reforzarlo</h2>
          <p className="pv2-lead">Managers y supervisores ven fortalezas y brechas por competencia, asignan programas por puesto y siguen el avance sin exponer respuestas individuales.</p>
          <div className="pv2-actions"><Link prefetch={false} className="pv2-btn pv2-btn-coral" href="/companies">Llevar Garciloga a mi equipo</Link></div>
        </div>
      </div>
    </section>

    <section className="pv2-screen" aria-labelledby="pv2-mobile">
      <div className="pv2-wrap pv2-split">
        <div>
          <h2 id="pv2-mobile">Tu práctica también en el teléfono</h2>
          <p className="pv2-lead">Instala la versión web oficial en Android y sigue tus casos desde donde estés.</p>
          <div className="pv2-actions"><Link prefetch={false} className="pv2-btn pv2-btn-primary" href="/descargas">Instalar versión web oficial</Link></div>
        </div>
        <div className="pv2-phone" aria-hidden="true">
          <div className="pv2-phone-screen">
            <span className="pv2-phone-chip">Hoy</span>
            <strong>Caso: cliente molesto por un retraso</strong>
            <div className="pv2-phone-bar"><i/></div>
            <span className="pv2-phone-chip pv2-chip-coral">2 decisiones pendientes</span>
          </div>
        </div>
      </div>
    </section>

    <section className="pv2-screen pv2-tint" aria-labelledby="pv2-faq">
      <div className="pv2-wrap pv2-faq-grid">
        <div>
          <h2 id="pv2-faq">Preguntas frecuentes</h2>
          <div className="pv2-actions"><Link prefetch={false} className="pv2-btn pv2-btn-primary" href="/login?modo=registro">Empezar gratis</Link><Link prefetch={false} className="pv2-btn pv2-btn-ghost" href="/pricing">Ver precios</Link></div>
        </div>
        <div className="pv2-faq">
          {FAQ.map(item => <details key={item.q}><summary>{item.q}</summary><p>{item.a}</p></details>)}
          <p className="pv2-note">Los casos y sus consecuencias son simulaciones de práctica. Los indicadores de aprendizaje no equivalen por sí solos a resultados ni desempeño laboral reales.</p>
        </div>
      </div>
    </section>

  </main></LocalizedContent>;
}
