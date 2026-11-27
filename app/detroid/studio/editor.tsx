'use client';
import {useEffect,useMemo,useState} from 'react';
import type {ApprovedScenarioTemplate} from '../../../lib/detroid/enterprise/editor';
import type {ManagementCommand} from '../../../lib/detroid/enterprise/management';
import {addChoice,addDelayed,delayedTargets,draftFromSaved,removeDelayed,addNode,diagnose,draftFromTemplate,layout,preview,removeChoice,removeNode,saveCommand,setNodeActors,updateChoice,updateNode,upsertActor,workflowCommand,type StudioDraft} from '../../../lib/evolution/scenario-studio';
import type {StudioCopy} from '../../../lib/localization/scenario-studio';
import styles from './page.module.css';
import { Button } from "../../ui";

const fill=(s:string,...v:(string|number)[])=>s.replace(/\{(\d+)\}/g,(_,i)=>String(v[Number(i)]??''));
const reqId=()=>crypto.randomUUID().replace(/-/g,'');
type Org={id:string;name:string};

export default function StudioEditor({organizations,templates,copy:t,orgTemplates=false}:{organizations:Org[];templates:ApprovedScenarioTemplate[];copy:StudioCopy;orgTemplates?:boolean}){
 const [org,setOrg]=useState(organizations[0]?.id??''),[teams,setTeams]=useState<Org[]>([]),[team,setTeam]=useState('');
 // Global templates plus the selected organization's own (server already filtered rows with RLS).
 const available=templates.filter(x=>x.scope.kind==='global'||x.scope.organizationId===org);
 const keyOf=(x:ApprovedScenarioTemplate)=>x.id+':'+x.version;
 const [templateKey,setTemplateKey]=useState(available[0]?keyOf(available[0]):'');
 const template=available.find(x=>keyOf(x)===templateKey)??available[0];
 const [promoteId,setPromoteId]=useState(''),[promoteVersion,setPromoteVersion]=useState(1),[promoteMsg,setPromoteMsg]=useState('');
 const [caseId,setCaseId]=useState('');
 const [draft,setDraft]=useState<StudioDraft|null>(null),[selected,setSelected]=useState<string|null>(null);
 const [revision,setRevision]=useState(0),[busy,setBusy]=useState(false),[message,setMessage]=useState<{kind:'ok'|'error';text:string}|null>(null);
 const [path,setPath]=useState<string[]>([]),[editError,setEditError]=useState('');
 const [openId,setOpenId]=useState(''),[openVersion,setOpenVersion]=useState(1);
 const [laterAt,setLaterAt]=useState<Record<string,string>>({}),[laterMetric,setLaterMetric]=useState<Record<string,string>>({}),[laterValue,setLaterValue]=useState<Record<string,number>>({});
 useEffect(()=>{setTeams([]);setTeam('');if(!org)return;const c=new AbortController();
  fetch('/api/detroid/management?'+new URLSearchParams({kind:'context',organizationId:org}),{cache:'no-store',credentials:'same-origin',signal:c.signal})
   .then(r=>r.ok?r.json():null).then(d=>{if(d&&Array.isArray(d.teams))setTeams(d.teams);}).catch(()=>{});return()=>c.abort();},[org]);
 const diag=useMemo(()=>draft?diagnose(draft,template):null,[draft,template]);
 const graph=useMemo(()=>draft?layout(draft.scenario,template):null,[draft,template]);
 const run=useMemo(()=>{if(!draft||!diag||diag.issues.some(i=>['CYCLE','MISSING_TARGET','DUPLICATE_ID','INVALID_ID','DEAD_END','TERMINAL_WITH_CHOICES','UNREACHABLE'].includes(i.code)))return null;try{return preview(draft,path);}catch{return null;}},[draft,diag,path]);
 const edit=(fn:(d:StudioDraft)=>StudioDraft)=>{if(!draft)return;try{setDraft(fn(draft));setEditError('');setPath([]);}catch(e){setEditError(e instanceof Error&&e.message==='TEMPLATE_ANCHOR'?t.locked:t.error);}};
 const anchored=(nodeId:string,choiceId?:string)=>{const n=template.scenario.nodes.find(x=>x.id===nodeId);return !!n&&(choiceId===undefined||n.choices.some(c=>c.id===choiceId));};
 const scope={organizationId:org,...(team?{teamId:team}:{})};
 async function send(command:ManagementCommand){
  setBusy(true);setMessage(null);
  try{const r=await fetch('/api/detroid/management',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',credentials:'same-origin',body:JSON.stringify(command)});
   const body=await r.json().catch(()=>null);
   if(!r.ok){setMessage({kind:'error',text:body?.error==='REVISION_CONFLICT'?t.conflict:t.error});return;}
   const next=Number(body?.receipt?.aggregateRevision);if(Number.isSafeInteger(next))setRevision(next);
   setMessage({kind:'ok',text:fill(t.saved,Number.isSafeInteger(next)?next:revision)});
  }catch{setMessage({kind:'error',text:t.error});}finally{setBusy(false);}
 }
 async function openSaved(){
  setMessage(null);
  try{const r=await fetch('/api/detroid/management?'+new URLSearchParams({kind:'scenario',organizationId:org,resourceId:openId,version:String(openVersion),...(team?{teamId:team}:{})}),{cache:'no-store',credentials:'same-origin'});
   if(!r.ok)throw Error();const body=await r.json();const d=draftFromSaved(body?.version?.content);const match=d&&available.find(x=>x.id===d.templateId&&x.version===d.templateVersion);if(!d||!match)throw Error();setTemplateKey(keyOf(match));
   setDraft(d);setRevision(Number(body.revision)||0);setSelected(d.scenario.start);setCaseId(d.id);
  }catch{setMessage({kind:'error',text:t.error});}
 }
 if(!template)return <section className={styles.card}><p className={styles.alert}>{t.error}</p></section>;
 if(!draft)return <section className={styles.card}>
  <div className={styles.fields}>
   <label>{t.organization}<select value={org} onChange={e=>setOrg(e.target.value)}>{organizations.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
   <label>{t.team}<select value={team} onChange={e=>setTeam(e.target.value)}><option value="">{t.noTeam}</option>{teams.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
   <label>{t.template}<select value={templateKey} onChange={e=>setTemplateKey(e.target.value)}>{available.map(x=><option key={keyOf(x)} value={keyOf(x)}>{x.scope.kind==='global'?t.globalTemplate:`${t.companyTemplate} · ${x.id.replace(/^org-[0-9a-f]{12}-/,'')} v${x.version}`}</option>)}</select></label>
   <label>{t.caseId}<input value={caseId} onChange={e=>setCaseId(e.target.value.replace(/[^a-zA-Z0-9_-]/g,'').slice(0,100))} placeholder="mi-caso-1"/></label>
  </div>
  <Button disabled={!org||!caseId} onClick={()=>{setDraft(draftFromTemplate(template,caseId));setSelected(template.scenario.start);}}>{t.create}</Button>
  <details><summary>{t.openSaved}</summary><div className={styles.fields}>
   <label>{t.caseId}<input value={openId} onChange={e=>setOpenId(e.target.value.replace(/[^a-zA-Z0-9_-]/g,'').slice(0,100))}/></label>
   <label>{t.version}<input type="number" min={1} max={100} value={openVersion} onChange={e=>setOpenVersion(Math.max(1,Math.min(100,Number(e.target.value)||1)))}/></label>
   <Button variant="secondary" disabled={!org||!openId} onClick={openSaved}>{t.open}</Button></div></details>
  {message&&<p role="alert" className={styles.alert}>{message.text}</p>}
  {orgTemplates&&<details><summary>{t.promoteTitle}</summary><p className={styles.muted}>{t.promoteHint}</p><div className={styles.fields}>
   <label>{t.caseId}<input value={promoteId} onChange={e=>setPromoteId(e.target.value.replace(/[^a-zA-Z0-9_-]/g,'').slice(0,100))}/></label>
   <label>{t.version}<input type="number" min={1} max={100} value={promoteVersion} onChange={e=>setPromoteVersion(Math.max(1,Math.min(100,Number(e.target.value)||1)))}/></label>
   <button type="button" disabled={!org||!promoteId} onClick={async()=>{setPromoteMsg('');try{const r=await fetch('/api/prisma/templates',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'promote',organizationId:org,scenarioId:promoteId,version:promoteVersion})});setPromoteMsg(r.ok?t.promoted:t.promoteError);}catch{setPromoteMsg(t.promoteError);}}}>{t.promote}</button></div>
   {promoteMsg&&<p role="status" className={styles.muted}>{promoteMsg}</p>}
   <ul className={styles.issues}>{available.filter(x=>x.scope.kind==='organization').map(x=><li key={keyOf(x)} className={styles.inline}>{x.id.replace(/^org-[0-9a-f]{12}-/,'')} v{x.version}
    <Button variant="secondary" onClick={async()=>{const r=await fetch('/api/prisma/templates',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'retire',templateId:x.id,version:x.version})});setPromoteMsg(r.ok?t.retired:t.promoteError);}}>{t.retire}</Button></li>)}</ul>
  </details>}
 </section>;
 const node=draft.scenario.nodes.find(n=>n.id===selected)??null;
 const metricKeys=Object.keys(template.scenario.initial);
 const nodeIssues=new Set(diag!.issues.filter(i=>i.node).map(i=>i.node));
 return <div className={styles.studio}>
  <section className={`${styles.card} ${styles.canvas}`} aria-label={t.graph}>
   <div className={styles.row}><h2>{t.graph}</h2><span className={styles.muted}>{t.graphHint}</span>
    <Button variant="secondary" onClick={()=>edit(d=>{const r=addNode(d,t.extension);setSelected(r.id);return r.draft;})}>{t.addScene}</Button>
    <Button variant="secondary" onClick={()=>edit(d=>{const r=addNode(d,t.ending,true);setSelected(r.id);return r.draft;})}>{t.addEnding}</Button></div>
   <div className={styles.svgWrap}><svg viewBox={`0 0 ${graph!.width} ${graph!.height}`} width={graph!.width} height={graph!.height} role="group" aria-label={t.graph}>
    <defs><marker id="arrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L10,5 L0,10 z" className={styles.arrow}/></marker></defs>
    {graph!.edges.map(e=>{const a=graph!.nodes.find(n=>n.id===e.from)!,b=graph!.nodes.find(n=>n.id===e.to)!;return <path key={e.from+'/'+e.choice} className={styles.edge} d={`M${a.x+160},${a.y+30} C${a.x+190},${a.y+30} ${b.x-30},${b.y+30} ${b.x},${b.y+30}`} markerEnd="url(#arrow)"/>;})}
    {graph!.nodes.map(n=><g key={n.id} transform={`translate(${n.x},${n.y})`} className={styles.node} data-selected={n.id===selected} data-terminal={n.terminal} data-anchored={n.anchored} data-issue={nodeIssues.has(n.id)}
     tabIndex={0} role="button" aria-pressed={n.id===selected} onClick={()=>setSelected(n.id)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' ')setSelected(n.id);}}>
     <rect width="160" height="60" rx="12"/><text x="12" y="24">{n.id===draft.scenario.start?t.start:n.terminal?t.ending:n.anchored?t.template:n.orphan?t.orphan:t.extension}</text>
     <text x="12" y="44" className={styles.nodeId}>{n.id.slice(0,20)}</text></g>)}
   </svg></div>
  </section>
  <aside className={styles.side}>
   {node&&<section className={styles.card}>
    <h2>{t.scene}: {node.id}</h2>
    {editError&&<p role="alert" className={styles.alert}>{editError}</p>}
    <label>{t.sceneText}<textarea rows={3} maxLength={1600} value={node.title} onChange={e=>edit(d=>updateNode(d,node.id,{title:e.target.value}))}/></label>
    {!anchored(node.id)&&<label className={styles.inline}><input type="checkbox" checked={!!node.terminal} onChange={e=>edit(d=>updateNode(d,node.id,{terminal:e.target.checked}))}/>{t.isEnding}</label>}
    <fieldset><legend>{t.whoDecides}</legend>{draft.actors.map(a=><label key={a.id} className={styles.inline}><input type="checkbox" checked={!!draft.bindings.nodeActors[node.id]?.includes(a.id)}
     onChange={e=>edit(d=>setNodeActors(d,node.id,e.target.checked?[...(d.bindings.nodeActors[node.id]??[]),a.id]:(d.bindings.nodeActors[node.id]??[]).filter(x=>x!==a.id)))}/>{a.fictionalRole}</label>)}</fieldset>
    {!node.terminal&&<><h3>{t.choices}</h3>{node.choices.map(c=>{const locked=anchored(node.id,c.id);return <div key={c.id} className={styles.choice} data-locked={locked}>
     <label>{t.choiceText}<input maxLength={400} value={c.label} onChange={e=>edit(d=>updateChoice(d,template,node.id,c.id,{label:e.target.value}))}/></label>
     <label>{t.goesTo}<select value={c.next} disabled={locked} onChange={e=>edit(d=>updateChoice(d,template,node.id,c.id,{next:e.target.value}))}>{draft.scenario.nodes.filter(n=>n.id!==node.id).map(n=><option key={n.id} value={n.id}>{n.id}</option>)}</select></label>
     <div className={styles.metrics}><span>{t.effects}</span>{metricKeys.map(k=><label key={k}>{t.metricNames[k]??k}<input type="number" step={1} disabled={locked} value={c.delta[k]??0} onChange={e=>edit(d=>{const delta={...c.delta,[k]:Number(e.target.value)};if(!delta[k])delete delta[k];return updateChoice(d,template,node.id,c.id,{delta});})}/></label>)}</div>
     {(c.later??[]).map((l,i)=><p key={i} className={styles.muted}>{t.delayed} {t.at} {l.at}: {Object.entries(l.delta).map(([k,v])=>`${t.metricNames[k]??k} ${v>0?'+':''}${v}`).join(' · ')}
      {!locked&&<Button variant="secondary" onClick={()=>edit(d=>removeDelayed(d,template,node.id,c.id,i))}>{t.remove}</Button>}</p>)}
     {!locked&&(()=>{const k=node.id+'/'+c.id,targets=delayedTargets(draft.scenario,c.next);return targets.length>0&&<div className={styles.metrics}><span>{t.addDelayed}</span>
      <label>{t.at}<select value={laterAt[k]??targets[0]} onChange={e=>setLaterAt(x=>({...x,[k]:e.target.value}))}>{targets.map(n=><option key={n} value={n}>{n}</option>)}</select></label>
      <label>{t.metric}<select value={laterMetric[k]??metricKeys[0]} onChange={e=>setLaterMetric(x=>({...x,[k]:e.target.value}))}>{metricKeys.map(m=><option key={m} value={m}>{t.metricNames[m]??m}</option>)}</select></label>
      <label>{t.change}<input type="number" step={1} value={laterValue[k]??0} onChange={e=>setLaterValue(x=>({...x,[k]:Number(e.target.value)}))}/></label>
      <Button variant="secondary" disabled={!laterValue[k]} onClick={()=>edit(d=>addDelayed(d,template,node.id,c.id,laterAt[k]??targets[0],{[laterMetric[k]??metricKeys[0]]:laterValue[k]}))}>{t.addDelayed}</Button></div>;})()}
     {locked?<small className={styles.muted}>{t.locked}</small>:<Button variant="secondary" onClick={()=>edit(d=>removeChoice(d,template,node.id,c.id))}>{t.remove}</Button>}
    </div>;})}
    {node.choices.length<8&&<Button variant="secondary" onClick={()=>edit(d=>addChoice(d,node.id,draft.scenario.nodes.find(n=>n.terminal)?.id??node.id,t.choiceText))}>{t.addChoice}</Button>}</>}
    {!anchored(node.id)&&<button type="button" className={styles.danger} onClick={()=>{edit(d=>removeNode(d,template,node.id));setSelected(draft.scenario.start);}}>{t.remove}</button>}
   </section>}
   <section className={styles.card}><h2>{t.roles}</h2>
    {draft.actors.map(a=><div key={a.id} className={styles.role}><code>{a.id}</code>
     <input aria-label={t.roleName} maxLength={120} value={a.fictionalRole} onChange={e=>edit(d=>upsertActor(d,{...a,fictionalRole:e.target.value}))}/>
     <input aria-label={t.roleGoal} maxLength={500} value={a.goal} onChange={e=>edit(d=>upsertActor(d,{...a,goal:e.target.value}))}/></div>)}
    {draft.actors.length<20&&<Button variant="secondary" onClick={()=>edit(d=>upsertActor(d,{id:'role-'+(d.actors.length+1),fictionalRole:t.roleName+' '+(d.actors.length+1),goal:t.roleGoal}))}>{t.addRole}</Button>}
   </section>
   <section className={styles.card} aria-live="polite"><h2>{t.checks}</h2>
    <p className={styles.muted}>{fill(t.statsText,diag!.stats.nodes,diag!.stats.choices,diag!.stats.endings,diag!.stats.delayed,diag!.stats.depth)}</p>
    {diag!.ok?<p className={styles.ok}>✓ {t.checksOk}</p>:<ul className={styles.issues}>{diag!.issues.map((i,k)=><li key={k}><Button variant="secondary" onClick={()=>i.node&&setSelected(i.node)}>{t.issues[i.code]}{i.node?` · ${i.node}`:''}{i.choice?`/${i.choice}`:''}</Button></li>)}</ul>}
    {diag!.warnings.length>0&&<><h3>{t.warnings}</h3><ul className={styles.issues}>{diag!.warnings.map((i,k)=><li key={k} data-warning><Button variant="secondary" onClick={()=>i.node&&setSelected(i.node)}>{t.issues[i.code]} · {i.node}</Button></li>)}</ul></>}
    <div className={styles.actions}>
     <Button disabled={busy||!diag!.ok} onClick={()=>send(saveCommand(draft,scope,revision,reqId()))}>{busy?t.saving:t.save}</Button>
     <Button variant="secondary" disabled={busy||revision===0} onClick={()=>send(workflowCommand(draft,scope,'validate',revision,reqId()))}>{t.validate}</Button>
     <Button variant="secondary" disabled={busy||revision===0} onClick={()=>send(workflowCommand(draft,scope,'submit_review',revision,reqId()))}>{t.submit}</Button>
    </div>
    {message&&<p role={message.kind==='error'?'alert':'status'} className={message.kind==='error'?styles.alert:styles.ok}>{message.text}</p>}
   </section>
   <section className={styles.card}><h2>{t.preview}</h2><p className={styles.muted}>{t.previewHint}</p>
    {run&&<><p className={styles.previewScene}>{run.title}</p>
     <dl className={styles.previewMetrics}>{Object.entries(run.metrics).map(([k,v])=><div key={k}><dt>{t.metricNames[k]??k}</dt><dd>{v}</dd></div>)}</dl>
     {run.finished?<p className={styles.ok}>{t.previewEnd}</p>:<div className={styles.options}>{run.options.map(o=><Button variant="secondary" key={o.id} onClick={()=>setPath(p=>[...p,o.id])}>{o.label}</Button>)}</div>}
     {path.length>0&&<Button variant="secondary" onClick={()=>setPath([])}>{t.restart}</Button>}</>}
   </section>
  </aside>
 </div>;
}
