import type {organizationView} from './organization-server';
import type {HomeInsights} from './home-insights';

/** Per-render lookup over already authorized rows; keep the original first match. */
export function toTeamPeople(people: NonNullable<Awaited<ReturnType<typeof organizationView>>>['people'],insight:HomeInsights) {
  if(!people.length||!insight.rows.length)return [];
  const rowsByUser=new Map<string,HomeInsights['rows'][number]>();
  for(const row of insight.rows){
    const id=row.user_id;
    if(!rowsByUser.has(id))rowsByUser.set(id,row);
  }
  return people.filter(p=>rowsByUser.has(p.user_id)).map(p => {const r=rowsByUser.get(p.user_id)!;return ({
    user_id: p.user_id,
    display_name: p.display_name,
    job_title: p.job_title ?? null,
    percent: r.percent,
    total: r.total,
    completed: r.completed,
    pending: r.pending.length,
    overdue: insight.errors.some(e=>['assignments','results'].includes(e))?0:r.overdue.length,
    alert: p.alert,
    strongest: r.strengths[0]?.name??null,
    weakest: r.gaps[0]?.name??null,
    competencies: r.competencies.filter(c=>c.count>=3).map(c=>({name:c.name,score:c.level*25})),
  });});
}
