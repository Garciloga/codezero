import {notFound} from 'next/navigation';
import {requireOrganization} from '../../../../../lib/organization-server';
import {loadOrganizationCommand} from '../../../../../lib/organization-command-server';
import {loadPersonProvenance} from '../../../../../lib/enterprise-provenance-atlas-server';
import {isUuid,workspaceEnabled} from '../../../../../lib/workspace-sandbox';
import LocalizedContent from '../../../../components/localization/server';
import EnterpriseProvenanceGraph from '../../../../components/enterprise/enterprise-provenance-graph';
import "../../../../design-system/tokens.css";
import "../../../../design-system/app-components.css";
import "../../team-governance.css";

export const dynamic='force-dynamic';
export const metadata={title:'Atlas de trazabilidad empresarial · Garciloga',robots:{index:false,follow:false}};
const LEADERS=['owner','admin','manager','supervisor'];
const ATTEMPT=/^[A-Za-z0-9_-]{1,100}$/;

/** Never accepts tenant membership or sharing via URL claims; both are rechecked. */
export default async function EnterpriseAtlasPage({params,searchParams}:{
  params:Promise<{organizationId:string}>;
  searchParams:Promise<{integrante?:string;intento?:string}>;
}){
  const {organizationId:org}=await params;
  const {integrante,intento}=await searchParams;
  if(!workspaceEnabled()||!isUuid(org)||typeof integrante!=='string'||!isUuid(integrante)||
    (intento!==undefined&&(typeof intento!=='string'||!ATTEMPT.test(intento))))notFound();
  const session=await requireOrganization(org,LEADERS);
  const command=await loadOrganizationCommand(session,'all').catch(()=>null);
  if(!command||!command.people.some(p=>p.id===integrante&&Boolean(p.href)))notFound();
  const result=await loadPersonProvenance(session,command,integrante,intento??null,new Date().toISOString());
  if(!result)notFound();
  return <LocalizedContent><main className="wrap team-development-page gx-page gds-app team-governance team-suite-wide team-suite-atlas">
    <EnterpriseProvenanceGraph
      organizationId={org}
      member={result.member}
      attempts={result.attempts}
      selectedAttempt={result.selectedAttempt}
      atlas={result.atlas}
    />
  </main></LocalizedContent>;
}
