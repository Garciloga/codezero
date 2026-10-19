import Link from "next/link";
import {localeContext} from "../../../lib/localization/server";
import curriculumCopy from "../../../lib/position-curricula/ui.json";
import published from "../../../lib/position-curricula/published.json";
import {POSITION_PROGRAMS,positionProgramTotals} from "../../../lib/position-curriculum";
import LocalizedContent from "../../components/localization/server";
import PublicProgramExplorer from "../../components/public-program-explorer";
import {translatedMetadata} from "../../../lib/localization/metadata";
import {publicMetadata} from "../../../lib/public-metadata";
import {publicDiagnosticEnabled} from "../../../lib/public-diagnostic";
const searchTermsByPosition: Record<string,string> = {
  customer_success: "éxito del cliente retención cs",
  onboarding: "incorporación implementación bienvenida",
  account_manager: "gestión de cuentas clientes comercial ventas",
  customer_support: "atención al cliente soporte ayuda tickets",
  tech_support_l3: "soporte técnico incidencias helpdesk",
  key_account_manager: "cuentas estratégicas cartera kam",
  product_specialist: "producto especialización",
  project_manager: "proyectos planificación coordinación",
  manager_team_lead: "gerencia liderazgo supervisión equipo",
};
export async function generateMetadata(){return translatedMetadata(publicMetadata("Programas por puesto","Explora los programas profesionales de Garciloga y sus temarios.","/programas"));}
export default async function ProgramsIndex(){const {locale}=await localeContext();
const programs=published.map(item=>({...item,...positionProgramTotals(POSITION_PROGRAMS[item.key]),searchTerms:searchTermsByPosition[item.key]??""}));
return <LocalizedContent><main className="wrap program-catalog">
<header className="program-catalog-header"><span className="pill">Formación por puesto</span><h1>Aprende las decisiones que exige tu trabajo</h1><p>Consulta el temario de cada programa antes de registrarte. Practica situaciones, competencias y proyectos ligados a tu puesto.</p></header>
<p className="program-beta-notice" role="note">{curriculumCopy[locale].languageBeta}</p>
{publicDiagnosticEnabled()&&<p className="program-diagnostic-link"><Link href="/diagnostico">¿No sabes por dónde empezar? Haz el diagnóstico inicial</Link></p>}
<PublicProgramExplorer programs={programs} locale={locale}/>
<section className="card program-catalog-cta"><h2>Programación es opcional</h2><p>Formarte para tu puesto no requiere comprar el complemento de Programación e Integraciones.</p><Link className="btn" href="/login?modo=registro">Empezar gratis</Link></section>
</main></LocalizedContent>}
