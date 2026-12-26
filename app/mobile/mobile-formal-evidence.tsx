"use client";
import {useState} from "react";
import { Button, Checkbox, FileDrop, RadioGroup, Select, TextArea } from "../ui";
import {useLanguage} from "../components/localization/provider";
import {LANGUAGE_TAGS,type Locale} from "../../lib/localization/shared";
type Evidence={id:string;kind:string;created_at:string};
export type EvidenceSubmission={id:string;title:string;created_at:string;reviewed:boolean;evidence:Evidence[]};
const KINDS:[string,string,string][]=[["photo","Foto","image/*"],["audio","Nota de voz","audio/*"],["video","Video corto","video/*"]];
const ERRORS:Record<string,string>={FILE_TOO_LARGE:"El archivo es demasiado grande (fotos hasta 8 MB, audio y video hasta 25 MB).",UNSUPPORTED_FILE:"Ese tipo de archivo no se admite. Usa JPG, PNG, WebP, WebM, MP4 u OGG.",EMPTY_FILE:"El archivo está vacío.",ALREADY_REVIEWED:"Esta entrega ya tiene revisión; ya no admite evidencias nuevas.",EVIDENCE_LIMIT:"Cada entrega admite hasta 5 evidencias.",SUBMISSION_NOT_FOUND:"No encontramos esa entrega.",CONSENT_REQUIRED:"Confirma el consentimiento para enviar.",UPLOAD_NOT_FOUND:"La subida no terminó. Inténtalo de nuevo."};
const dateIn=(locale:Locale,iso:string)=>new Intl.DateTimeFormat(LANGUAGE_TAGS[locale],{dateStyle:"medium",timeZone:"America/Mexico_City"}).format(new Date(iso));

/**
 * M3/M12: adjunta foto, audio o video a una entrega propia de práctica que aún no tiene revisión.
 * El archivo sube directo al almacenamiento privado; el servidor lo verifica antes de adjuntarlo.
 * Adjuntar no aprueba la actividad: la revisión humana decide.
 */
export default function MobileFormalEvidence({submissions}:{submissions:EvidenceSubmission[]}){
 const {t,locale}=useLanguage();
 const fmt=(iso:string)=>dateIn(locale,iso);
 const open=submissions.filter(s=>!s.reviewed);
 const [submission,setSubmission]=useState(open[0]?.id??"");
 const [kind,setKind]=useState("photo");
 const [file,setFile]=useState<File|null>(null);
 const [note,setNote]=useState("");
 const [consent,setConsent]=useState(false);
 const [busy,setBusy]=useState(false);
 const [status,setStatus]=useState("");
 const [list,setList]=useState(submissions);
 const post=(body:object,method="POST")=>fetch("/api/mobile/evidence",{method,credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
 async function send(){
  if(!file||!submission||!consent||busy)return;
  setBusy(true);setStatus(t("Subiendo…"));
  try{
   const prep=await post({action:"prepare",submissionId:submission,kind});const p=await prep.json();
   if(!prep.ok)throw Error(p.error);
   const up=await fetch(p.signedUrl,{method:"PUT",headers:{"Content-Type":file.type||"application/octet-stream","x-upsert":"false"},body:file});
   if(!up.ok)throw Error("UPLOAD_NOT_FOUND");
   const fin=await post({action:"finalize",submissionId:submission,kind,path:p.path,note:note.trim()||null,consent:true});const f=await fin.json();
   if(!fin.ok)throw Error(f.error);
   setList(l=>l.map(s=>s.id===submission?{...s,evidence:[...s.evidence,{id:f.id,kind,created_at:new Date().toISOString()}]}:s));
   setFile(null);setNote("");setConsent(false);setStatus(t("Evidencia adjuntada. La persona revisora la verá junto con tu entrega."));
  }catch(e){setStatus(t(ERRORS[e instanceof Error?e.message:""]??"No pudimos enviar la evidencia. Inténtalo de nuevo."));}
  finally{setBusy(false);}
 }
 async function withdraw(id:string){
  const res=await post({evidenceId:id},"DELETE").catch(()=>null);
  const b=res?await res.json().catch(()=>({})):{};
  if(res?.ok){setList(l=>l.map(s=>({...s,evidence:s.evidence.filter(e=>e.id!==id)})));setStatus(t("Evidencia retirada y borrada del servidor."));}
  else setStatus(t(ERRORS[(b as {error?:string}).error??""]??"No pudimos retirarla."));
 }
 return <section className="card mobile-formal-evidence" aria-labelledby="evidence-title"><h2 id="evidence-title">{t("Entregar evidencia de una práctica")}</h2>
  <p>{t("Adjunta una foto, nota de voz o video corto a una entrega que hiciste y que aún no tiene revisión. Se guarda en privado: solo la ves tú y quien puede revisar tu trabajo en tu organización. Se borra a los 12 meses o cuando la retires.")}</p>
  {!open.length?<p className="muted">{t("No tienes entregas pendientes de revisión. Envía primero tu práctica desde Formación por puesto.")}</p>:<form className="mobile-evidence-form" onSubmit={e=>{e.preventDefault();send();}}>
   <Select label={t("Entrega")} value={submission} onChange={e=>setSubmission(e)} options={[...open.map((s) => ({ id: String(s.id), label: String(`${s.title} · ${fmt(s.created_at)}`) }))]} />
   <RadioGroup className="mobile-evidence-kind" label={t("Tipo")} orientation="horizontal" name="evidence-kind" value={kind} onChange={k=>{setKind(k as typeof kind);setFile(null);}} options={KINDS.map(([k,l])=>({ id: k, label: t(l) }))} />
   <FileDrop key={kind} label={t("Archivo")} accept={[KINDS.find(x=>x[0]===kind)![2]]} capture="environment" maxBytes={(kind==="photo"?8:25)*1024*1024} files={file?[{id:'evidence',name:file.name}]:[]} onRemove={()=>setFile(null)} onFiles={files=>setFile(files[0]??null)} />
   <TextArea label={t("Nota para quien revisa (opcional)")} maxLength={500} value={note} onChange={e=>setNote(e)} rows={3} />
   <Checkbox className="mobile-evidence-consent" isSelected={consent} onChange={e=>setConsent(e)}>{t("Confirmo que el archivo es mío, no muestra datos de terceros sin su permiso y acepto que se guarde 12 meses para revisión.")}</Checkbox>
   <Button type="submit" disabled={!file||!consent||busy}>{busy?t("Enviando…"):t("Enviar evidencia")}</Button>
  </form>}
  <p role="status" aria-live="polite">{status}</p>
  {list.some(s=>s.evidence.length)&&<div className="mobile-evidence-list"><h3>{t("Evidencias enviadas")}</h3><ul>{list.flatMap(s=>s.evidence.map(e=><li key={e.id}>
   <a href={"/api/mobile/evidence/"+e.id} target="_blank" rel="noopener">{t(KINDS.find(k=>k[0]===e.kind)?.[1]??e.kind)}</a> · {s.title} · {fmt(e.created_at)}
   {!s.reviewed&&<> <Button variant="secondary" onClick={()=>withdraw(e.id)}>{t("Retirar")}</Button></>}</li>))}</ul></div>}
 </section>;
}
