import Link from 'next/link';
import {redirect} from 'next/navigation';
import {accountNavigation} from '../../lib/organization-server';
import {situationSimulatorEnabled} from '../../lib/situation-simulator';
import {toolLabsEnabled} from '../../lib/tool-labs';
import LocalizedContent from '../components/localization/server';
import "../design-system/tokens.css";
import "../design-system/app-components.css";
import LineIcon from '../components/line-icon';
import LearnSwitcher from '../components/learn-switcher';

export const metadata={title:'Practicar',robots:{index:false,follow:false}};
export default async function PracticeHome(){
  const account=await accountNavigation();
  if(!account)redirect('/login');
  const org=account.organization?.organization_id;
  const orgQuery=org?'?organization_id='+encodeURIComponent(org):'';
  return <LocalizedContent><main className="wrap gx-page gds-app" data-experience="practicar" data-hz-clean="secciones"><LearnSwitcher current="practice"/>
    <header className="gx-heading"><p className="gx-eyebrow">TU ESPACIO DE PRÁCTICA</p><h1>Aprende tomando decisiones.</h1><p>Elige una situación, pon a prueba tu criterio y descubre qué puedes mejorar.</p></header>
    {situationSimulatorEnabled()&&<section className="gx-mission gx-practice-hero"><span className="gx-mission-icon"><LineIcon kind="task"/></span><p className="gx-eyebrow">EMPRESA DE PRÁCTICA</p><h2>Una situación. Varias decisiones.</h2><p>Atiende incidentes, negocia y coordina proyectos con casos ficticios. Revisa las consecuencias y vuelve a decidir.</p><Link prefetch={false} className="gx-button" href="/simulator">Entrar al simulador <span aria-hidden="true">→</span></Link><small>Práctica guiada. No acredita competencias ni modifica tus evaluaciones.</small></section>}
    <div className="gx-destinations"><Link prefetch={false} href={'/weekly-cases'+orgQuery}><span className="gx-icon"><LineIcon kind="task"/></span><div><h2>Casos prácticos</h2><p>Trabaja un caso completo y construye tu respuesta.</p></div><span aria-hidden="true">↗</span></Link><Link prefetch={false} href={'/positions'+orgQuery}><span className="gx-icon"><LineIcon kind="learning"/></span><div><h2>Práctica de mi ruta</h2><p>Aplica lo que estás aprendiendo en tu programa.</p></div><span aria-hidden="true">↗</span></Link>{toolLabsEnabled()&&<Link href="/tool-labs"><span className="gx-icon"><LineIcon kind="settings"/></span><div><h2>Laboratorios de herramientas</h2><p>Practica con datos ficticios y comprueba tus resultados.</p></div><span aria-hidden="true">↗</span></Link>}</div>
    <section className="gx-panel"><h2>De la práctica a la evidencia</h2><p>Las simulaciones te ayudan a ensayar. Las actividades evaluadas y revisadas de tu ruta construyen tu perfil de habilidades.</p><Link className="gx-text-link" href="/pasaporte">Ver mi pasaporte profesional →</Link></section>
  </main></LocalizedContent>;
}
