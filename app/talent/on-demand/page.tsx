import LocalizedServer from "../../components/localization/server";
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {publicMetadata} from '../../../lib/public-metadata';
export const metadata=publicMetadata('Talent On Demand · Garciloga','Reclutamiento y evaluaciones por uso, sin obligación de suscribirse a la suite.','/talent/on-demand');
export default function TalentOnDemand(){
 if(process.env.TALENT_ON_DEMAND_ENABLED!=='1')notFound();
 const paidAvailable=process.env.VERCEL_ENV==='production'
  ? process.env.TALENT_OD_STRIPE_LIVE_ENABLED==='1'&&
    process.env.TALENT_OD_LIVE_LEGAL_APPROVED==='1'&&
    process.env.TALENT_OD_LIVE_FINANCE_APPROVED==='1'&&
    process.env.TALENT_OD_LIVE_TAX_APPROVED==='1'&&
    /^(sk|rk)_live_[A-Za-z0-9]+$/.test(process.env.STRIPE_SECRET_KEY??'')&&
    /^whsec_[A-Za-z0-9]+$/.test(process.env.TALENT_OD_STRIPE_LIVE_WEBHOOK_SECRET??'')
  : process.env.TALENT_OD_STRIPE_TEST_ENABLED==='1';
 return <LocalizedServer><main className="wrap public-home suite-page">
  <section className="public-section">
   <p className="public-eyebrow">GARCILOGA TALENT · SERVICIOS PARA EMPRESAS</p>
   <header className="gx-heading"><h1>Tu próxima contratación, a tu manera.</h1></header>
   <p>Solicita una búsqueda de talento gestionada por Garciloga{paidAvailable?', contrata evaluaciones por uso':''} o elige Talent empresarial. La cuenta On Demand es independiente y no requiere una suscripción a la suite.</p>
   <div className="public-actions">
    <Link className="btn accent" href="/talent/on-demand/portal">Abrir mi cuenta Talent</Link>
    <Link className="btn secondary" href="/login?modo=registro&amp;next=%2Ftalent%2Fon-demand%2Fportal">Crear cuenta gratuita</Link>
   </div>
  </section>
  <section className="public-section">
   <h2>Elige cómo quieres contratar</h2>
   <div className="suite-card-grid">
    <article className="card"><h3>HeadHunting On Demand</h3><p>Garciloga realiza personalmente la búsqueda, entrevistas, evaluación y presentación. Una orden firmada establece honorarios por contratación exitosa, alcance y entrega objetivo de 3–5 perfiles en 30 días por vacante viable.</p><Link href="/talent/on-demand/portal">Solicitar búsqueda</Link></article>
    {paidAvailable&&<article className="card"><h3>Talent On Demand</h3><p>Solicita herramientas y servicios específicos por vacante: evaluaciones, scorecards, entrevistas estructuradas y comparación de competencias. Sin mensualidad; el precio se confirma antes de contratar.</p><Link href="/talent/on-demand/portal">Solicitar Talent por uso</Link></article>}
    <article className="card"><h3>Talent Empresarial</h3><p>Para organizaciones con reclutamiento recurrente y planes de suscripción integrables a Prisma, formación y otros módulos autorizados.</p><Link href="/talent/planes">Ver planes empresariales</Link></article>
   </div>
  </section>
  <section className="public-section"><h2>Condiciones transparentes</h2>
   <p>El plazo de entrega empieza al confirmar Garciloga el inicio operativo de una orden viable, después de aceptar sus honorarios; no se garantiza la contratación. No somos una bolsa de trabajo: las personas candidatas se contactan por Garciloga y sus datos se comparten únicamente con autorización.</p>
   <p>Los clientes On Demand no pagan anticipos por HeadHunting de éxito. Cualquier pago por herramientas de Talent se cotiza y autoriza por separado.</p>
  </section>
 </main></LocalizedServer>;
}