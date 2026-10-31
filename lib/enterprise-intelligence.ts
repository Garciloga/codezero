import type {CommandPerson, OrganizationCommand} from './organization-command.ts';

export type EnterpriseSignal = {
  personId: string;
  personName: string;
  position: string | null;
  href: string | null;
  competency: string;
  level: number;
  expected: number | null;
  evidenceCount: number;
};

export type EnterpriseIntelligence = {
  status: 'ready' | 'unavailable' | 'forbidden';
  people: number;
  assessed: number;
  needEvidence: number;
  strengths: EnterpriseSignal[];
  development: EnterpriseSignal[];
  withoutEvidence: {id:string;name:string;href:string|null}[];
};

/**
 * Read-only observations from the ALREADY-AUTHORIZED organization projection.
 * Scores are assessed competencies, not performance, suitability or promotion decisions.
 * Never infer a gap when a role-specific expected level is missing.
 */
export function enterpriseIntelligence(data: Pick<OrganizationCommand, 'viewerRole' | 'people' | 'errors'>): EnterpriseIntelligence {
  const empty: EnterpriseIntelligence = {status:'ready', people:0,assessed:0,needEvidence:0,strengths:[],development:[],withoutEvidence:[]};
  if (!data.viewerRole || !(['owner','admin','manager','supervisor'] as string[]).includes(data.viewerRole)) {
    return {...empty,status:'forbidden'};
  }
  // Missing provenance or expected-level profiles should never be interpreted as zero proficiency.
  if (data.errors.some(error=>['history','profiles','members'].includes(error))) {
    return {...empty,status:'unavailable'};
  }

  const strengths: EnterpriseSignal[] = [];
  const development: EnterpriseSignal[] = [];
  const withoutEvidence: EnterpriseIntelligence['withoutEvidence'] = [];
  let assessed = 0;

  // Do not use an organization-wide query or add a privileged read here.
  for (const person of data.people) {
    const measured = (person.skills ?? []).filter(skill=>
      Number.isInteger(skill.count) && skill.count >= 3 &&
      Number.isInteger(skill.level) && skill.level >= 1 && skill.level <= 4 &&
      typeof skill.name === 'string' && Boolean(skill.name.trim()));
    if (measured.length === 0) {
      withoutEvidence.push({id:person.id,name:person.name,href:person.href});
      continue;
    }
    assessed += 1;
    const makeSignal = (skill:typeof measured[number]): EnterpriseSignal => ({
      personId:person.id,personName:person.name,position:person.position,href:person.href,
      competency:skill.name,level:skill.level,expected:skill.expected,evidenceCount:skill.count,
    });
    const best = measured.filter(skill=>skill.level>=3)
      .sort((a,b)=>b.level-a.level || b.count-a.count || a.name.localeCompare(b.name,'es'))[0];
    if (best) strengths.push(makeSignal(best));

    // A development gap requires a valid target from a real role competency profile.
    const gap = measured.filter(skill=>
      skill.expected !== null && Number.isInteger(skill.expected) &&
      skill.expected >= 1 && skill.expected <= 4 && skill.level < skill.expected)
      .sort((a,b)=>(b.expected!-b.level)-(a.expected!-a.level) || b.count-a.count || a.name.localeCompare(b.name,'es'))[0];
    if (gap) development.push(makeSignal(gap));
  }
  // Alphabetical: not an employee leaderboard.
  strengths.sort((a,b)=>a.personName.localeCompare(b.personName,'es')||a.personId.localeCompare(b.personId));
  development.sort((a,b)=>a.personName.localeCompare(b.personName,'es')||a.personId.localeCompare(b.personId));
  withoutEvidence.sort((a,b)=>a.name.localeCompare(b.name,'es')||a.id.localeCompare(b.id));
  return {status:'ready',people:data.people.length,assessed,needEvidence:withoutEvidence.length,
    strengths,development,withoutEvidence};
}
