import {competencyProfile, validScores, type CompetencyEvidence, type JobProfile, COMPETENCIES} from './competency-matrix.ts';
import {csvCell} from './team-report.ts';

type Person = {user_id:string;display_name:string;profile:JobProfile|null};
type Assignment = {user_id:string;activity_key:string;due_at:string|null};
type LegacyEvidence = {user_id:string;activity_key:string;completed:boolean;observed_at:string};
type CatalogEntry = {id:number;content_key:string};
const human = (e:CompetencyEvidence) => e.review_source === 'manager' || e.review_source === 'admin';
const passed = (e:CompetencyEvidence) => validScores(e.competency_scores) &&
  e.critical_errors.length === 0 && Object.values(e.competency_scores).every(score => score >= 3);

export function monthlyBounds(month:string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw Error('INVALID_MONTH');
  const [y,m] = month.split('-').map(Number);
  if (y < 2020 || y > 2100) throw Error('INVALID_MONTH');
  return {start:new Date(Date.UTC(y,m-1,1)),end:new Date(Date.UTC(y,m,1)),previous:new Date(Date.UTC(y,m-2,1))};
}

/** Latest human review wins over legacy completion snapshots, regardless of input order.
 * At an identical timestamp a failed review wins. Legacy-only activities retain their
 * historical completion semantics; self/automatic reviews never close a reviewed task.
 */
export function monthlyCompletions(
  userId:string, history:CompetencyEvidence[], legacy:LegacyEvidence[],
  assignments:Assignment[], catalog:CatalogEntry[], start:number, cutoff:number,
) {
  const keys = new Map(catalog.map(a => [String(a.id), a.content_key]));
  const canonical = (key:string) => key.startsWith('route_unit:') ? (keys.get(key.slice(11)) ?? key) : key;
  type Result = {at:number;completed:boolean;human:boolean};
  const latest = new Map<string,Result>();
  const add = (key:string, observed:string, completed:boolean, reviewed:boolean) => {
    const at = Date.parse(observed);
    if (!Number.isFinite(at) || at > cutoff) return;
    const k = canonical(key), old = latest.get(k);
    if (!old || (reviewed && !old.human) || (reviewed === old.human &&
      (at > old.at || (at === old.at && !completed && old.completed)))) {
      latest.set(k, {at,completed,human:reviewed});
    }
  };
  for (const e of history) if (e.user_id === userId && human(e)) add(e.activity_key,e.observed_at,passed(e),true);
  for (const e of legacy) if (e.user_id === userId) add(e.activity_key,e.observed_at,e.completed,false);
  const overdue = new Set(assignments.filter(a => a.user_id === userId && a.due_at &&
    Date.parse(a.due_at) < cutoff && !latest.get(canonical(a.activity_key))?.completed).map(a => canonical(a.activity_key)));
  return {completed:[...latest.values()].filter(e => e.completed && e.at >= start).length,overdue:overdue.size};
}

export function monthlyReport(
  month:string, people:Person[], history:CompetencyEvidence[], assignments:Assignment[],
  now = new Date(),
) {
  const {start,end} = monthlyBounds(month);
  const cutoff = new Date(Math.min(now.getTime(),end.getTime()-1));
  const rows = people.map(p => {
    // Monthly management summaries use human-reviewed evidence only. The individual
    // learning profile can still show provisional automatic/self-reviewed practice.
    const h = history.filter(e => e.user_id === p.user_id && human(e) && Date.parse(e.observed_at) <= cutoff.getTime());
    const current = competencyProfile(h,p.profile,cutoff);
    const previous = competencyProfile(h.filter(e => Date.parse(e.observed_at) < start.getTime()),p.profile,new Date(start.getTime()-1));
    return {...p,current,previous,goalsMet:0,goalsOverdue:0,
      ...monthlyCompletions(p.user_id,h,[],assignments,[],start.getTime(),cutoff.getTime())};
  });
  const competencies = (Object.keys(COMPETENCIES) as (keyof typeof COMPETENCIES)[]).map(key => {
    const current = rows.map(r => r.current.competencies.find(c => c.key === key)!);
    const eligible = current.filter(c => c.count >= 3);
    const paired = rows.flatMap(r => {
      const a = r.current.competencies.find(c => c.key === key)!;
      const b = r.previous.competencies.find(c => c.key === key)!;
      return a.count >= 3 && b.count >= 3 ? [{now:a.level,before:b.level}] : [];
    });
    const average = eligible.length ? Math.round(eligible.reduce((sum,c) => sum+c.level,0)/eligible.length*100)/100 : null;
    return {key,name:COMPETENCIES[key],average,
      change:paired.length ? Math.round(paired.reduce((sum,p) => sum+p.now-p.before,0)/paired.length*100)/100 : null,
      evidencePeople:eligible.length, comparedPeople:paired.length,
      gapPeople:eligible.filter(c => c.expected !== null && c.level < c.expected).length};
  });
  return {month,rows,competencies,goalsMet:0,goalsOverdue:0,
    strengths:competencies.filter(c => c.average !== null && c.average >= 3).sort((a,b) => b.average!-a.average!).slice(0,3),
    gaps:competencies.filter(c => c.gapPeople > 0).sort((a,b) => b.gapPeople-a.gapPeople).slice(0,3),
    completed:rows.reduce((sum,r) => sum+r.completed,0),overdue:rows.reduce((sum,r) => sum+r.overdue,0)};
}

export function monthlyCsv(report:ReturnType<typeof monthlyReport>,t:(s:string)=>string) {
  const data:unknown[][] = [[t('Persona'),t('Competencias'),t('Nivel actual'),t('Cambio mensual'),t('Actividades completadas'),t('Asignaciones vencidas'),t('Objetivos cumplidos'),t('Objetivos vencidos')]];
  for (const r of report.rows) for (const c of r.current.competencies) {
    const old = r.previous.competencies.find(o => o.key === c.key);
    data.push([r.display_name,t(c.name),c.count >= 3 ? c.level : t('Sin evidencia suficiente'),
      c.count >= 3 && old && old.count >= 3 ? c.level-old.level : '',r.completed,r.overdue,r.goalsMet,r.goalsOverdue]);
  }
  return '\ufeff'+data.map(row => row.map(csvCell).join(',')).join('\r\n')+'\r\n';
}
