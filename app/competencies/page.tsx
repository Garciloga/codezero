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
import CompetencyProvenance from '../components/enterprise/competency-provenance';
import CompetencyRecommendations from '../components/enterprise/competency-recommendations';
import {readOwnRecommendations} from '../../lib/learning-recommendations-reader';
import {competencyIntelligenceCopy,competencyProvenanceCopy} from '../../lib/localization/competency-provenance';
import {LANGUAGE_TAGS} from '../../lib/localization/shared';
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
  const org=account.organization?.organization_id??null;
  // A failed suggestion read never blocks the competency page.
  const recommended=training?await readOwnRecommendations(training,account.user.id,org,locale).catch(()=>null):null;
  const passed = await getPassedLevelNumbers(account.user.id);
  const level =
    Array.from({ length: 15 }, (_, i) => i + 1).find((n) => !passed.has(n)) ??
    15;
  return (
    <LocalizedContent>
      <main className="wrap g26-skills-page">
        <h1>Mis competencias</h1>
        {training&&<CompetencyProvenance view={training.competencyView} locale={locale} evidencePath=""/>}
        {recommended&&<CompetencyRecommendations lang={LANGUAGE_TAGS[locale]} copy={competencyIntelligenceCopy(locale).recommendations}
          storageKey={'garciloga:recommendations:'+recommended.version+':'+account.user.id+':'+(org??'individual')}
          durable={recommended.durableControls} organizationId={org}
          items={recommended.recommendations.map(r=>({id:r.id,activityKey:r.activityKey,title:r.title,href:r.href,competencyName:competencyProvenanceCopy(locale).names[r.targetCompetency],reasonCodes:r.reasonCodes,uncertainty:r.uncertainty,requiresReview:r.requiresReview,languageNotice:r.languageNotice}))}/>}
        {training&&<SkillsUniverse skills={training.summary.competencies.map(c=>({key:c.key,name:c.name,level:c.level,expected:c.expected,count:c.count,label:c.label,weight:c.weight,evidence:c.evidence.slice(0,5).map(e=>({id:e.id,activity:e.activity_key,date:e.observed_at,score:e.competency_scores[c.key]??null})),units:suggestedUnits(c.key).map(u=>({title:u.title,href:'/role-training?'+(account.organization?'organization_id='+encodeURIComponent(account.organization.organization_id)+'&':'')+'activity='+encodeURIComponent(u.key)}))}))}/>}
        {training&&<><Link className="btn" href={'/role-training'+(account.organization?'?organization_id='+account.organization.organization_id:'')}>Formación por puesto · piloto</Link><CompetencyPanel summary={training.summary} evidence={training.evidence} profile={training.profile} org={account.organization?.organization_id??null} userId={account.user.id}/></>}
        <p>Nivel {level} de 15</p>
        <section className="card">
          <SkillBars skills={own?.competencies ?? []} />
        </section>
      </main>
    </LocalizedContent>
  );
}
