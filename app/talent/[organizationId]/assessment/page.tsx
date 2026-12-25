import LocalizedServer from "../../../components/localization/server";
import Link from 'next/link';
import {assessmentContext} from "../../../../lib/talent/assessment/server";
import {OFFICIAL_TEMPLATES} from "../../../../lib/talent/assessment/domain.ts";
import {TalentError,talentErrorFromDb} from "../../../../lib/talent/core/index.ts";
import Workbench from "./workbench";
import TalentNavigation from '../../../components/talent-navigation';

export const dynamic="force-dynamic";
export default async function AssessmentPage({params}:{params:Promise<{organizationId:string}>}) {
  const {organizationId:org}=await params;
  try {
    const {ctx,db}=await assessmentContext(org);
    const [apps,candidates,runs,rubrics]=await Promise.all([
      db.from("talent_applications").select("id,candidate_id,vacancy_id,created_at").eq("organization_id",org).order("created_at",{ascending:false}).limit(100),
      db.from("talent_candidates").select("id,full_name").eq("organization_id",org).limit(1000),
      db.from("talent05_runs").select("id,application_id,rubric_id,created_at").eq("organization_id",org).order("created_at",{ascending:false}).limit(100),
      db.from("talent05_rubrics").select("id,program,version").eq("organization_id",org).order("created_at",{ascending:false}).limit(100),
    ]);
    for(const r of [apps,candidates,runs,rubrics]) if(r.error) throw new TalentError(talentErrorFromDb(r.error.message));
    return <LocalizedServer><><TalentNavigation org={org} role={ctx.role} flags={ctx.flags}/><Workbench org={org} role={ctx.role} templates={[...OFFICIAL_TEMPLATES]}
      applications={(apps.data??[]).map(a=>({...a,name:candidates.data?.find(c=>c.id===a.candidate_id)?.full_name??a.candidate_id}))}
      runs={runs.data??[]} rubrics={rubrics.data??[]}/></></LocalizedServer>;
  } catch(e) {
    const code=e instanceof TalentError?e.code:"TALENT_INVALID_INPUT";
    return <LocalizedServer><main className="wrap"><section className="gds-empty"><h1>Interview OS</h1><p role="status">{code==="TALENT_DISABLED"?"Este módulo todavía no está habilitado para la empresa.":code==="TALENT_FORBIDDEN"?"Tu sesión no tiene acceso a este espacio.":"El espacio no está disponible. Contacta al administrador."}</p><Link className="btn secondary" href="/teams">Ir a mis empresas</Link></section></main></LocalizedServer>;
  }
}
