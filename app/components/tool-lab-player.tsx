"use client";
import {useState} from "react";
import {checkLab,type LabAnswer,type ToolLab,TOOL_LABS_COPY} from "../../lib/tool-labs";

type Copy={[K in keyof typeof TOOL_LABS_COPY]:string};
type Cell={text:string;name:boolean};
const format=(template:string,...values:(string|number)[])=>template.replace(/\{(\d+)\}/g,(token,i)=>String(values[Number(i)]??token));

/** Receives an already-translated lab and pre-formatted cells; answers never leave the browser. */
export default function ToolLabPlayer({lab,cells,copy,report}:{lab:ToolLab;cells:Cell[][];copy:Copy;report:{label:string;href:string}}){
 const empty=()=>lab.tasks.map(():LabAnswer=>null);
 const [answers,setAnswers]=useState<LabAnswer[]>(empty);
 const [checked,setChecked]=useState(false);
 const result=checked?checkLab(lab,answers):null;
 const update=(i:number,value:LabAnswer)=>{setAnswers(a=>a.map((x,j)=>j===i?value:x));setChecked(false);};
 return <article className="card" aria-labelledby={`lab-${lab.key}`}>
  <span className="pill">{copy.tool}: {lab.tool}</span><h2 id={`lab-${lab.key}`}>{lab.title}</h2><p>{lab.intro}</p>
  <h3>{copy.data}</h3>
  <div style={{overflowX:"auto"}}><table><thead><tr>{lab.columns.map(c=><th key={c.label} scope="col">{c.label}</th>)}</tr></thead>
   <tbody>{cells.map((row,r)=><tr key={r}>{row.map((cell,c)=><td key={c} translate={cell.name?"no":undefined}>{cell.text}</td>)}</tr>)}</tbody></table></div>
  <h3>{copy.tasks}</h3>
  <ol>{lab.tasks.map((task,i)=>{const state=result?.results[i];return <li key={i}>
   {task.kind==="number"?<label><span style={{display:"block"}}>{task.prompt}</span><input inputMode="decimal" placeholder={copy.numberPlaceholder} value={typeof answers[i]==="string"?answers[i] as string:""} onChange={e=>update(i,e.target.value)}/></label>
    :<fieldset><legend>{task.prompt}</legend>{task.options.map((option,j)=><label key={j} style={{display:"block"}}><input type="radio" name={`${lab.key}-${i}`} checked={answers[i]===j} onChange={()=>update(i,j)}/> {option}</label>)}</fieldset>}
   {checked&&<p role="status"><strong>{state===true?copy.correct:state===false?copy.incorrect:copy.unanswered}.</strong> {state!==null&&<>{copy.explanation}: {task.explanation}</>}</p>}
  </li>;})}</ol>
  {result&&<p role="status"><strong>{format(copy.result,result.correct,result.total)}</strong></p>}
  <div className="public-actions"><button type="button" className="btn" onClick={()=>setChecked(true)}>{copy.check}</button> <button type="button" className="btn secondary" onClick={()=>{setAnswers(empty());setChecked(false);}}>{copy.reset}</button></div>
  <p className="muted"><a href={report.href}>{report.label}</a></p>
 </article>;
}
