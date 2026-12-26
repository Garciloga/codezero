import PublicLink from '../../components/public-link';
import LocalizedContent from "../../components/localization/server";
import PublicHeader from "../../components/public-header";
import {COMPANY_HELP as h} from "../../../lib/company-help-content";
import {translatedMetadata} from "../../../lib/localization/metadata";
import {publicMetadata} from "../../../lib/public-metadata";
import '../../design-system/tokens.css';
import '../../design-system/public-components.css';
export async function generateMetadata(){return translatedMetadata(publicMetadata(h.title,h.intro,"/guides/companies"));}
export default function CompanyGuide(){return <div className="public-site"><PublicHeader authenticated={false}/><LocalizedContent><main className="wrap gds-page company-manual">
 <header className="company-manual-hero"><span className="pill">{h.eyebrow}</span><h1>{h.title}</h1><p>{h.intro}</p>
 <div className="grid grid2"><aside className="card"><strong>Disponible según permisos y contrato</strong><p>{h.current}</p></aside><aside className="card"><strong>Consulta la evolución del producto</strong><p>{h.upcoming}</p><PublicLink href="/roadmap">Ver Próximamente</PublicLink></aside></div></header>
 <section><h2>Cómo asignar aprendizaje · procedimiento paso a paso</h2><p>Ejemplo ilustrado de la navegación. La ubicación exacta de botones puede variar según el plan y la configuración.</p>
 <ol className="company-manual-steps">{h.steps.map(step=><li className="card" key={step.number}><div className="company-manual-step-count">{step.number}</div><div><h3>{step.title}</h3><div className="company-manual-mini" role="img" aria-label={step.screen}>{step.screen.split(" → ").map((segment,i)=><span key={i}>{i>0&&<b aria-hidden="true">→</b>}<em>{segment}</em></span>)}</div><p>{step.detail}</p><PublicLink href={step.link}>Ver sección relacionada</PublicLink></div></li>)}</ol>
 </section>
 <section className="card" id="rutas-completas"><h2>Asignar cursos publicados a personas o equipos</h2><p>La función está implementada y su acceso depende de la configuración, el plan y los permisos de tu organización. Asignar un curso no publica un currículo nuevo ni acredita competencias.</p>
 <div className="company-manual-preview" aria-label="Campos de una asignación de curso">{h.assignmentSteps.map((v,i)=><div className="company-manual-preview-row" key={v.title}><span>{i+1}</span><div><strong>{v.title}</strong><p>{v.value}</p><small>{v.explain}</small></div></div>)}</div>
 <PublicLink href="/teams">Abrir mis equipos</PublicLink></section>
 <section id="preguntas"><h2>Preguntas frecuentes para responsables y clientes</h2><div className="company-manual-faq">{h.faqs.map(({q,a})=><details className="card" key={q}><summary>{q}</summary><p>{a}</p></details>)}</div></section>
 <section className="gds-block card"><h2>¿Necesitas apoyo con tu equipo?</h2><p>La configuración y la formación deben ajustarse a los roles y condiciones reales de tu organización.</p><div className="public-actions"><PublicLink className="btn" href="/help">Centro de ayuda</PublicLink><PublicLink className="btn secondary" href="/contact">Contacto empresarial</PublicLink><PublicLink className="btn secondary" href="/roadmap">Ver próximos módulos</PublicLink></div></section>
 </main></LocalizedContent></div>}
