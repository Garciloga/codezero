import LocalizedContent from '../localization/server';
import type {ReviewRun,ReviewVote} from '../../../lib/project-review-flow';
export default function ProjectReviewProgress({runs,votes=[]}:{runs:ReviewRun[];votes?:ReviewVote[]}){
 if(!runs.length)return null;
 const votesBySubmission=new Map<string,Map<number,ReviewVote[]>>();
 for(const vote of votes){
  const submissionId=vote.submission_id;
  let stages=votesBySubmission.get(submissionId);
  if(!stages){stages=new Map();votesBySubmission.set(submissionId,stages);}
  const stage=vote.stage_index,bucket=stages.get(stage);
  if(bucket)bucket.push(vote);else stages.set(stage,[vote]);
 }
 return <LocalizedContent><section className="card"><h2>Aprobación de mis proyectos</h2>{runs.map(run=><article key={run.submission_id}><h3>Entrega {run.submission_id}</h3><p>{run.state==='approved'?'Aprobación completa':run.state==='changes_requested'?'Cambios solicitados':'En revisión'}</p><ol>{run.snapshot.map((s,i)=><li key={i}>{s.name} · {run.progress[String(i)]?.approved??0}/{s.required} aprobaciones · {run.state==='approved'||i<run.current_stage?'completado':i===run.current_stage?'paso actual':'en espera'}<p>Revisores: {s.reviewers.map(r=>r.name||r.id).join(', ')}</p>{(votesBySubmission.get(run.submission_id)?.get(i)??[]).map(v=><p key={v.id}>{v.observed_at.slice(0,10)} · {s.reviewers.find(r=>r.id===v.user_id)?.name??v.user_id} · {v.decision==='approve'?'Aprobó':'Solicitó cambios'}: {v.feedback}</p>)}</li>)}</ol></article>)}</section></LocalizedContent>;
}
