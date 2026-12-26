import { redirect } from "next/navigation";
import {
  accountNavigation,
  organizationView,
} from "../../lib/organization-server";
import { getPassedLevelNumbers } from "../../lib/learning";
import LocalizedContent from "../components/localization/server";
import { SkillBars } from "../components/enterprise/person-card";
import {roleTrainingEnabled,trainingPerson} from '../../lib/role-training-server';
import CompetencyPanel from '../components/enterprise/competency-panel';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import {suggestedUnits} from '../../lib/role-training-content';
import {localeContext} from '../../lib/localization/server';
import "../design-system/tokens.css";
import "../design-system/app-components.css";
import CompetencyProvenance from '../components/enterprise/competency-provenance';
const SkillsUniverse=dynamic(()=>import('../components/skills-universe'));
export default async function Competencies() {
  const account = await accountNavigation();
  if (!account) redirect("/login");
  const d = account.organization
    ? await organizationView(account.organization.organization_id)
    : null;
  const own = d?.people.find((p) => p.user_id === account.user.id);
  const training=roleTrainingEnabled()?await trainingPerson(account.user.id,account.organization?.organization_id??null):null;
  const {locale}=await localeContext();
  const passed = await getPassedLevelNumbers(account.user.id);
  const level =
    Array.from({ length: 15 }, (_, i) => i + 1).find((n) => !passed.has(n)) ??
    15;
  return (
    <LocalizedContent>
      <main className="wrap g26-skills-page gx-page gds-app">
        <header className="gx-heading gds-app-heading-row"><div><p className="gx-eyebrow">SKILLS INTELLIGENCE</p><h1>Mis competencias</h1></div>{training&&<Link className="btn" href={'/role-training'+(account.organization?'?organization_id='+account.organization.organization_id:'')}>Formación por puesto · piloto</Link>}</header>
        {training&&<CompetencyProvenance view={training.competencyView} locale={locale} evidencePath=""/>}
        {training&&<><CompetencyPanel summary={training.summary} evidence={training.evidence} profile={training.profile} org={account.organization?.organization_id??null} userId={account.user.id}/></>}
        {training&&<SkillsUniverse skills={training.summary.competencies.map(c=>({key:c.key,name:c.name,level:c.level,expected:c.expected,count:c.count,label:c.label,weight:c.weight,evidence:c.evidence.slice(0,5).map(e=>({id:e.id,activity:e.activity_key,date:e.observed_at,score:e.competency_scores[c.key]??null})),units:suggestedUnits(c.key).map(u=>({title:u.title,href:'/role-training?'+(account.organization?'organization_id='+encodeURIComponent(account.organization.organization_id)+'&':'')+'activity='+encodeURIComponent(u.key)}))}))}/>}
        <p>Nivel {level} de 15</p>
        <section className="card">
          <SkillBars skills={own?.competencies ?? []} />
        </section>
      </main>
    </LocalizedContent>
  );
}
