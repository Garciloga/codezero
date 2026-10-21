"use client";
import {useState} from "react";
import {type LabAnswer,type ToolLab,TOOL_LABS_COPY} from "../../lib/tool-labs";

type Copy={[K in keyof typeof TOOL_LABS_COPY]:string};
type Cell={text:string;name:boolean};
type Progress={attempts:number;best:number;total:number;mastered:boolean}|null;
type Result={results:(boolean|null)[];correct:number;total:number};
const format=(template:string,...values:(string|number)[])=>template.replace(/\{(\d+)\}/g,(token,i)=>String(values[Number(i)]??token));

/** Receives an already-translated lab and pre-formatted cells; the server grades and stores each attempt. */
export default function ToolLabPlayer({lab,cells,copy,report,progress,organizationId}:{lab:ToolLab;cells:Cell[][];copy:Copy;report:{label:string;href:string};progress:Progress;organizationId:string|null}){
 const empty=()=>lab.tasks.map(():LabAnswer=>null);
 const [answers,setAnswers]=useState<LabAnswer[]>(empty);
 const [result,setResult]=useState<Result|null>(null);
 const [state,setState]=useState<"idle"|"saving"|"failed">("idle");
 const [mine,setMine]=useState<Progress>(progress);
 const update=(i:number,value:LabAnswer)=>{setAnswers(a=>a.map((x,j)=>j===i?value:x));setResult(null);};
 async function submit(){
  setState("saving");
  try{
   const res=await fetch("/api/tool-labs/attempt",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({lab:lab.key,answers,request_id:crypto.randomUUID(),organization_id:organizationId})});
   if(!res.ok)throw Error();
   const r=await res.json() as Result;setResult(r);setState("idle");
   setMine(p=>({attempts:(p?.attempts??0)+1,best:Math.max(p?.best??0,r.correct),total:r.total,mastered:Boolean(p?.mastered)||r.correct===r.total}));
  }catch{setState("failed");}
 }
 return <article className="card" aria-labelledby={`lab-${lab.key}`}>
  <span className="pill">{copy.tool}: {lab.tool}</span><h2 id={`lab-${lab.key}`}>{lab.title}</h2><p>{lab.intro}</p>
  <p className="muted">{mine?<>{mine.mastered&&<strong>{copy.mastered} · </strong>}{format(copy.best,mine.best,mine.total)} · {format(copy.attempts,mine.attempts)}</>:copy.notStarted}</p>
  <h3>{copy.data}</h3>
  <div style={{overflowX:"auto"}}><table><thead><tr>{lab.columns.map(c=><th key={c.label} scope="col">{c.label}</th>)}</tr></thead>
   <tbody>{cells.map((row,r)=><tr key={r}>{row.map((cell,c)=><td key={c} translate={cell.name?"no":undefined}>{cell.text}</td>)}</tr>)}</tbody></table></div>
  <h3>{copy.tasks}</h3>
  <ol>{lab.tasks.map((task,i)=>{const s=result?.results[i];return <li key={i}>
   {task.kind==="number"?<label><span style={{display:"block"}}>{task.prompt}</span><input inputMode="decimal" maxLength={40} placeholder={copy.numberPlaceholder} value={typeof answers[i]==="string"?answers[i] as string:""} onChange={e=>update(i,e.target.value)}/></label>
    :<fieldset><legend>{task.prompt}</legend>{task.options.map((option,j)=><label key={j} style={{display:"block"}}><input type="radio" name={`${lab.key}-${i}`} checked={answers[i]===j} onChange={()=>update(i,j)}/> {option}</label>)}</fieldset>}
   {result&&<p role="status"><strong>{s===true?copy.correct:s===false?copy.incorrect:copy.unanswered}.</strong> {s!==null&&<>{copy.explanation}: {task.explanation}</>}</p>}
  </li>;})}</ol>
  {result&&<p role="status"><strong>{format(copy.result,result.correct,result.total)}</strong> · {copy.saved}</p>}
  {state==="failed"&&<p role="alert">{copy.saveFailed}</p>}
  <div className="public-actions"><button type="button" className="btn" disabled={state==="saving"} onClick={submit}>{state==="saving"?copy.saving:copy.check}</button> <button type="button" className="btn secondary" onClick={()=>{setAnswers(empty());setResult(null);setState("idle");}}>{copy.reset}</button></div>
  <p className="muted"><a href={report.href}>{report.label}</a></p>
 </article>;
}
