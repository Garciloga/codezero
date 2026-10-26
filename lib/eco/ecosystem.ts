/**
 * Garciloga 360° · Ecosistema de aprendizaje (Prompt 1). Contrato puro compartido por web, API y móvil.
 * Una sola capa (tabla eco_items) para los módulos 1, 6, 8, 9, 11, 12, 15, 26, 27 y 28; la autorización
 * real vive en SQL (supabase/migrations/20261026090000_learning_ecosystem_360.sql). Aquí solo validamos
 * entradas, describimos módulos y calculamos vistas derivadas sin efectos.
 */
export const ecosystemEnabled=(env:Record<string,string|undefined>=process.env)=>env.GARCILOGA_ECOSYSTEM==="1";

export type Locale="es"|"en"|"pt"|"fr";
export type ModuleKey="studio"|"knowledge"|"partner"|"ai_readiness"|"launchpad"|"pulse"|"live"|"language"|"offline"|"guilds";
export type ItemState="draft"|"in_review"|"published"|"retired";
export type Plan="starter"|"pro"|"enterprise";
export type ModuleInfo={key:ModuleKey;number:number;plan:Plan;kinds:readonly string[];name:Record<Locale,string>;tagline:string};

/** El orden es el de dependencias del prompt. Los nombres ES/EN/PT/FR son de producto; el resto de la UI está en español. */
export const MODULES:readonly ModuleInfo[]=[
 {key:"studio",number:1,plan:"pro",kinds:["academy","program","course","module","lesson"],name:{es:"Garciloga Studio",en:"Garciloga Studio",pt:"Garciloga Studio",fr:"Garciloga Studio"},tagline:"Academias, programas, cursos, módulos y lecciones de tu empresa."},
 {key:"knowledge",number:6,plan:"starter",kinds:["article","manual","procedure"],name:{es:"Centro de conocimiento",en:"Knowledge Hub",pt:"Central de conhecimento",fr:"Centre de connaissances"},tagline:"Artículos, manuales y procedimientos con revisión editorial."},
 {key:"launchpad",number:11,plan:"starter",kinds:["template"],name:{es:"Launchpad 30/60/90",en:"Launchpad 30/60/90",pt:"Launchpad 30/60/90",fr:"Launchpad 30/60/90"},tagline:"Planes de incorporación por puesto con hitos, responsables y dependencias."},
 {key:"pulse",number:12,plan:"starter",kinds:["micro"],name:{es:"Pulse",en:"Pulse",pt:"Pulse",fr:"Pulse"},tagline:"Microlecciones diarias con repaso espaciado."},
 {key:"partner",number:8,plan:"enterprise",kinds:["portal","cohort"],name:{es:"Academia de partners",en:"Partner Academy",pt:"Academia de parceiros",fr:"Académie partenaires"},tagline:"Portales privados para clientes y socios externos."},
 {key:"live",number:15,plan:"pro",kinds:["session"],name:{es:"Academy Live",en:"Academy Live",pt:"Academy Live",fr:"Academy Live"},tagline:"Sesiones guiadas con cupo, calendario y asistencia."},
 {key:"ai_readiness",number:9,plan:"pro",kinds:["diagnostic","path","case"],name:{es:"Preparación en IA",en:"AI Readiness",pt:"Prontidão em IA",fr:"Préparation à l’IA"},tagline:"Uso responsable de IA por puesto, con rúbricas revisadas por personas."},
 {key:"language",number:26,plan:"pro",kinds:["path","scenario"],name:{es:"Language Pro",en:"Language Pro",pt:"Language Pro",fr:"Language Pro"},tagline:"Idiomas para situaciones de trabajo reales en ES/EN/PT/FR."},
 {key:"offline",number:27,plan:"starter",kinds:[],name:{es:"Sin conexión",en:"Offline",pt:"Offline",fr:"Hors ligne"},tagline:"Descarga controlada, cola de sincronización y caducidad."},
 {key:"guilds",number:28,plan:"pro",kinds:["guild"],name:{es:"Guilds",en:"Guilds",pt:"Guilds",fr:"Guilds"},tagline:"Comunidades de práctica por especialidad con moderación."},
];
export const moduleInfo=(key:string)=>MODULES.find(m=>m.key===key)??null;
const RANK:Record<Plan,number>={starter:1,pro:2,enterprise:3};
export const planAllows=(plan:string|null|undefined,module:ModuleKey)=>Boolean(plan&&plan in RANK&&RANK[plan as Plan]>=RANK[moduleInfo(module)!.plan]);

export const KIND_LABELS:Record<string,string>={academy:"Academia",program:"Programa",course:"Curso",module:"Módulo",lesson:"Lección",article:"Artículo",manual:"Manual",procedure:"Procedimiento",
 portal:"Portal",cohort:"Cohorte",diagnostic:"Diagnóstico",path:"Ruta",case:"Caso práctico",template:"Plantilla",micro:"Microlección",session:"Sesión",scenario:"Situación",guild:"Comunidad"};
export const STATE_LABELS:Record<ItemState,string>={draft:"Borrador",in_review:"En revisión",published:"Publicado",retired:"Retirado"};
export const ERROR_LABELS:Record<string,string>={FORBIDDEN:"No tienes permiso para esta acción.",MODULE_DISABLED:"El módulo no está activo para tu organización.",PLAN_REQUIRED:"Tu plan no incluye este módulo.",
 INVALID_ITEM:"Revisa los campos del formulario.",INVALID_PARENT:"El elemento superior no existe en tu organización.",INVALID_PREREQUISITE:"Un prerrequisito no existe.",NOT_FOUND:"No encontramos el elemento.",
 INVALID_TRANSITION:"Ese cambio de estado no está permitido.",SELF_APPROVAL:"Otra persona editora debe aprobar este contenido.",PREREQUISITES_PENDING:"Completa primero los prerrequisitos.",
 SESSION_STARTED:"La sesión ya empezó.",NOT_REGISTERED:"No estás inscrito.",NOT_PARTNER:"Solo personas marcadas como partner pueden entrar a un portal.",INVALID_COHORT:"La cohorte no pertenece a este portal.",
 PLAN_EXISTS:"La persona ya tiene un plan activo.",INVALID_TEMPLATE:"La plantilla necesita al menos una tarea.",DEPENDENCY_PENDING:"Completa antes la tarea de la que depende.",REASON_REQUIRED:"Explica el bloqueo.",
 PRIVATE_GUILD:"Comunidad privada: pide a una persona moderadora que te agregue.",RATE_LIMITED:"Demasiadas publicaciones seguidas. Intenta en unos minutos.",OFFLINE_NOT_ALLOWED:"Este contenido no se puede descargar.",
 INVALID_TARGET:"La persona o equipo no es válido.",ITEM_LIMIT:"Llegaste al límite de elementos.",INVALID_QUALITY:"Respuesta no válida.",SAVE_FAILED:"No pudimos guardar. Intenta de nuevo.",SEAT_LIMIT:"No hay asientos disponibles en el contrato.",ALREADY_MEMBER:"Esa persona ya es miembro de la organización.",INVITATION_EXISTS:"Ya existe una invitación vigente para ese correo.",NO_ACTIVE_CONTRACT:"No hay un contrato vigente.",NOT_ATTENDED:"La evaluación es solo para quienes asistieron a la sesión.",NO_CREDENTIAL:"Este curso no tiene una credencial interna activa vinculada.",NOT_ELIGIBLE:"La persona aún no completa todas las lecciones del curso.",SELF_AWARD:"No puedes otorgarte una credencial.",FORBIDDEN_TARGET:"No gestionas a esta persona.",PUBLIC_GUILD_ADMIN_ONLY:"Solo owner o admin pueden hacer pública una comunidad.",INVALID_FILE:"Archivo no permitido: usa PDF sin scripts o una imagen de hasta 4 MB."};
export const KNOWN_ERRORS=Object.keys(ERROR_LABELS);
export const errorCode=(message:string|undefined)=>KNOWN_ERRORS.find(k=>message?.includes(k))??"SAVE_FAILED";

const clean=(v:unknown,max:number)=>String(v??"").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,"").trim().slice(0,max);
const list=(v:unknown,max:number)=>[...new Set(String(v??"").split(",").map(s=>s.trim().toLowerCase().replace(/[^a-z0-9_ áéíóúñü-]/g,"")).filter(s=>s.length>=2&&s.length<=60))].slice(0,max);
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const isId=(v:unknown):v is string=>typeof v==="string"&&UUID.test(v);
export const safeHttps=(v:unknown)=>{const s=clean(v,500);if(!s)return null;try{const u=new URL(s);return u.protocol==="https:"&&!u.username&&!u.password&&/^https:\/\/[A-Za-z0-9.-]+(\/[^\s<>"]*)?$/.test(u.href)?u.href:null;}catch{return null;}};

export type ItemFields={title:string;summary:string;parent_id:string;audience:"employees"|"partners"|"all";team_id:string;tags:string[];competency_keys:string[];position_keys:string[];
 prerequisites:string[];review_due:string;starts_at:string;duration_minutes:string;capacity:string;meeting_url:string|null;content:Record<string,unknown>};

/** Valida el formulario genérico de un elemento. Devuelve null si algo obligatorio falta o es inseguro. */
export function itemFieldsFromForm(module:ModuleKey,kind:string,get:(k:string)=>unknown):ItemFields|null{
 const info=moduleInfo(module);if(!info||!info.kinds.includes(kind))return null;
 const title=clean(get("title"),200);if(title.length<3)return null;
 const body=clean(get("body"),60000);
 const audienceRaw=String(get("audience")??"employees");const audience=(["employees","partners","all"].includes(audienceRaw)?audienceRaw:"employees") as ItemFields["audience"];
 const meetingRaw=clean(get("meeting_url"),500),meeting_url=meetingRaw?safeHttps(meetingRaw):null;if(meetingRaw&&!meeting_url)return null;
 const prerequisites=String(get("prerequisites")??"").split(",").map(s=>s.trim()).filter(isId).slice(0,20);
 const parent=String(get("parent_id")??""),team=String(get("team_id")??"");
 const review=String(get("review_due")??""),startsLocal=String(get("starts_at")??"");
 const starts=startsLocal&&!Number.isNaN(Date.parse(startsLocal))?new Date(startsLocal).toISOString():"";
 const num=(k:string,min:number,max:number)=>{const n=Number(get(k));return Number.isInteger(n)&&n>=min&&n<=max?String(n):"";};
 const content:Record<string,unknown>={body};
 if(get("high_integrity")==="on")content.high_integrity=true;
 if(module==="knowledge"){const cat=categoryPath(String(get("category")??""));if(cat)content.category=cat;
  const pb=String(get("playbook_ids")??"").split(",").map(x=>x.trim()).filter(isId).slice(0,10);if(pb.length)content.playbook_ids=pb;}
 if(module==="studio"){const acts=[...new Set(String(get("activity_keys")??"").split(",").map(x=>x.trim()).filter(x=>/^[a-z0-9_:.-]{2,80}$/.test(x)))].slice(0,10);if(acts.length)content.activity_keys=acts;}
 const credential=String(get("credential_id")??"");if(module==="studio"&&isId(credential))content.credential_id=credential;
 const accent=String(get("accent")??"");if(/^#[0-9a-fA-F]{6}$/.test(accent))content.accent=accent.toLowerCase();
 if(get("offline_allowed")==="off")content.offline_allowed=false;
 if(module==="guilds"){const v=String(get("visibility"));content.visibility=v==="private"||v==="public"?v:"corporate";}
 if(module==="pulse"){content.question=clean(get("question"),500);content.options=clean(get("options"),1000).split("\n").map(s=>s.trim()).filter(Boolean).slice(0,6);content.answer=Number(get("answer"))||0;}
 if(module==="launchpad"){const tasks=parseLaunchTasks(clean(get("tasks"),20000));if(!tasks)return null;content.tasks=tasks;}
 if(module==="ai_readiness"||module==="language"){const rubric=parseRubric(clean(get("rubric"),8000));if(rubric.length)content.rubric=rubric;if(module==="language")content.language=["es","en","pt","fr"].includes(String(get("language")))?String(get("language")):"en";}
 if(module==="live"&&(!starts||!num("duration_minutes",5,600)))return null;
 return {title,summary:clean(get("summary"),2000),parent_id:isId(parent)?parent:"",audience,team_id:isId(team)?team:"",tags:list(get("tags"),20),
  competency_keys:list(get("competency_keys"),30),position_keys:list(get("position_keys"),30),prerequisites,
  review_due:/^\d{4}-\d{2}-\d{2}$/.test(review)?review:"",starts_at:starts,duration_minutes:num("duration_minutes",5,600),capacity:num("capacity",1,5000),meeting_url,content};
}

export type LaunchTask={title:string;phase:30|60|90;day:number;owner:"person"|"manager";depends_on?:number};
/** Una tarea por línea: «30 | día 3 | manager | Título [depende: 1]». La dependencia es el número de línea (1..n) anterior. */
export function parseLaunchTasks(text:string):LaunchTask[]|null{
 const lines=text.split("\n").map(l=>l.trim()).filter(Boolean);if(!lines.length||lines.length>200)return null;
 const out:LaunchTask[]=[];
 for(const [i,line] of lines.entries()){
  const m=line.match(/^(30|60|90)\s*\|\s*d[ií]a\s*(\d{1,3})\s*\|\s*(persona|manager)\s*\|\s*(.+?)(?:\s*\[depende:\s*(\d{1,3})\])?$/i);if(!m)return null;
  const day=Number(m[2]),phase=Number(m[1]) as 30|60|90;if(day>phase)return null;
  const title=m[4].trim();if(title.length<2||title.length>200)return null;
  const dep=m[5]?Number(m[5])-1:undefined;if(dep!==undefined&&(dep<0||dep>=i))return null;
  out.push({title,phase,day,owner:m[3].toLowerCase()==="manager"?"manager":"person",...(dep!==undefined?{depends_on:dep}:{})});
 }
 return out;
}
export const launchTasksToText=(t:readonly LaunchTask[])=>t.map(x=>`${x.phase} | día ${x.day} | ${x.owner==="manager"?"manager":"persona"} | ${x.title}${x.depends_on!==undefined?` [depende: ${x.depends_on+1}]`:""}`).join("\n");

/** Indicadores de preparación: avance por fase y tareas vencidas o bloqueadas. Es orientativo, no una evaluación laboral. */
export function launchReadiness(tasks:readonly {phase:number;status:string;due_on:string}[],today=new Date().toISOString().slice(0,10)){
 const by=(p:number)=>{const t=tasks.filter(x=>x.phase===p);return t.length?Math.round(100*t.filter(x=>x.status==="done").length/t.length):null;};
 const overdue=tasks.filter(t=>t.status!=="done"&&t.due_on<today).length,blocked=tasks.filter(t=>t.status==="blocked").length;
 const done=tasks.filter(t=>t.status==="done").length,percent=tasks.length?Math.round(100*done/tasks.length):0;
 return {percent,phase30:by(30),phase60:by(60),phase90:by(90),overdue,blocked,level:blocked||overdue>2?"atención":percent>=80?"lista":"en curso"};
}

export type RubricCriterion={name:string;max:number;descriptor:string};
/** Una línea por criterio: «Nombre | puntos | descriptor». Máximo 10 criterios de 1..10 puntos. */
export function parseRubric(text:string):RubricCriterion[]{
 return text.split("\n").map(l=>l.split("|").map(s=>s.trim())).filter(p=>p.length>=3&&p[0].length>=2).slice(0,10)
  .map(p=>({name:p[0].slice(0,120),max:Math.min(10,Math.max(1,Math.round(Number(p[1])||1))),descriptor:p.slice(2).join(" | ").slice(0,500)}));
}
/** Calificación humana con rúbrica explícita. Sin IA: una persona asigna los puntos y aquí solo se normaliza. */
export function scoreRubric(rubric:readonly RubricCriterion[],points:readonly number[]){
 if(!rubric.length||points.length!==rubric.length)return null;
 let got=0,max=0;for(const [i,c] of rubric.entries()){const p=points[i];if(!Number.isFinite(p)||p<0||p>c.max)return null;got+=p;max+=c.max;}
 const percent=Math.round(1000*got/max)/10;
 return {got,max,percent,band:percent>=85?"dominio":percent>=70?"competente":percent>=50?"en desarrollo":"inicial"};
}

/** Recomendaciones Pulse: primero lo vencido, luego lo nuevo, respetando la meta diaria. */
export function pulseQueue<T extends {id:string}>(items:readonly T[],cards:readonly {item_id:string;due_on:string}[],goal:number,today=new Date().toISOString().slice(0,10)){
 const card=new Map(cards.map(c=>[c.item_id,c]));
 const due=items.filter(i=>card.has(i.id)&&card.get(i.id)!.due_on<=today).sort((a,b)=>card.get(a.id)!.due_on.localeCompare(card.get(b.id)!.due_on));
 const fresh=items.filter(i=>!card.has(i.id));
 return {due:due.length,fresh:fresh.length,next:[...due,...fresh].slice(0,Math.max(1,Math.min(20,goal)))};
}
export function studyStreak(days:readonly string[],today=new Date().toISOString().slice(0,10)){
 const set=new Set(days.map(d=>d.slice(0,10)));let n=0;const d=new Date(today+"T00:00:00Z");
 if(!set.has(today))d.setUTCDate(d.getUTCDate()-1);
 while(set.has(d.toISOString().slice(0,10))){n++;d.setUTCDate(d.getUTCDate()-1);}
 return n;
}

/** Invitación ICS (RFC 5545) sin enlace de reunión: el enlace solo se muestra a personas inscritas dentro de la app. */
export function sessionIcs(s:{id:string;title:string;summary:string;starts_at:string;duration_minutes:number;url:string},now=new Date()){
 const f=(d:Date)=>d.toISOString().replace(/[-:]/g,"").replace(/\.\d{3}/,"");
 const esc=(t:string)=>t.replace(/\\/g,"\\\\").replace(/;/g,"\\;").replace(/,/g,"\\,").replace(/\r?\n/g,"\\n");
 const start=new Date(s.starts_at),end=new Date(start.getTime()+s.duration_minutes*60000);
 const fold=(line:string)=>{const out:string[]=[];let l=line;while(l.length>73){out.push(l.slice(0,73));l=" "+l.slice(73);}out.push(l);return out.join("\r\n");};
 return ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Garciloga 360//Academy Live//ES","CALSCALE:GREGORIAN","METHOD:PUBLISH","BEGIN:VEVENT",
  `UID:${s.id}@garciloga360`,`DTSTAMP:${f(now)}`,`DTSTART:${f(start)}`,`DTEND:${f(end)}`,`SUMMARY:${esc(s.title)}`,`DESCRIPTION:${esc(s.summary)}`,`URL:${s.url}`,"END:VEVENT","END:VCALENDAR"].map(fold).join("\r\n")+"\r\n";
}

export type QueuedOp={op_id:string;item_id:string;status:"in_progress"|"completed";score:number|null;answers:Record<string,unknown>;recorded_at:string};
/**
 * Resolución de conflictos de la cola offline: por elemento gana 'completed' sobre 'in_progress' y,
 * entre iguales, el mayor puntaje; el op_id del ganador garantiza idempotencia en el servidor.
 */
export function collapseQueue(ops:readonly QueuedOp[]):QueuedOp[]{
 const best=new Map<string,QueuedOp>();
 for(const op of ops){if(!isId(op.op_id)||!isId(op.item_id))continue;const b=best.get(op.item_id);
  const rank=(o:QueuedOp)=>(o.status==="completed"?1000:0)+(o.score??0);
  if(!b||rank(op)>rank(b)||(rank(op)===rank(b)&&op.recorded_at>b.recorded_at))best.set(op.item_id,op);}
 return [...best.values()].slice(0,100);
}
export type OfflineGrant={item_id:string;version:number;expires_at:string;revoked_at:string|null};
/** Qué copias locales siguen válidas: permiso vigente, sin revocar y misma versión publicada. */
export function offlineStatus(grant:OfflineGrant|null,publishedVersion:number,now=Date.now()){
 if(!grant)return "sin_descarga";
 if(grant.revoked_at)return "revocada";
 if(Date.parse(grant.expires_at)<=now)return "caducada";
 if(grant.version!==publishedVersion)return "desactualizada";
 return "vigente";
}

export type TreeNode<T>={item:T;children:TreeNode<T>[]};
export function buildTree<T extends {id:string;parent_id:string|null}>(rows:readonly T[]):TreeNode<T>[]{
 const map=new Map(rows.map(r=>[r.id,{item:r,children:[] as TreeNode<T>[]}]));const roots:TreeNode<T>[]=[];
 for(const n of map.values()){const p=n.item.parent_id&&map.get(n.item.parent_id);if(p&&p!==n)p.children.push(n);else roots.push(n);}
 return roots;
}
export function searchItems<T extends {title:string;summary:string;tags:string[]}>(rows:readonly T[],query:string,tag=""){
 const norm=(s:string)=>s.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase();const terms=norm(query).split(/\s+/).filter(Boolean);
 return rows.filter(r=>(!tag||r.tags.includes(tag))&&terms.every(t=>norm(r.title+" "+r.summary+" "+r.tags.join(" ")).includes(t)));
}

/**
 * Nivel orientativo de idioma (escala MCER) a partir de entregas calificadas por personas. Necesita al menos
 * tres calificaciones; no es una certificación oficial.
 */
export function languageLevel(scores:readonly number[]){
 const s=scores.filter(n=>Number.isFinite(n)&&n>=0&&n<=100);if(s.length<3)return null;
 const recent=s.slice(-5),avg=Math.round(recent.reduce((a,b)=>a+b,0)/recent.length);
 return {average:avg,samples:s.length,level:avg>=90?"C1":avg>=78?"B2":avg>=62?"B1":avg>=45?"A2":"A1"};
}
/** Recomienda la ruta de IA por puesto y nivel del diagnóstico; sin diagnóstico calificado, la ruta del puesto. */
export function aiRecommendation<T extends {id:string;kind:string;position_keys:string[]}>(items:readonly T[],position:string|null,diagnosticScore:number|null){
 const paths=items.filter(i=>i.kind==="path");
 const path=paths.find(p=>position&&p.position_keys.includes(position))??paths.find(p=>!p.position_keys.length)??paths[0]??null;
 const stage=diagnosticScore==null?"diagnóstico pendiente":diagnosticScore<50?"fundamentos":diagnosticScore<80?"práctica guiada":"casos avanzados";
 return {path,stage,cases:diagnosticScore!=null&&diagnosticScore>=50};
}
/** Búsqueda en conversaciones de Guilds: un hilo coincide si su publicación o alguna respuesta contiene todos los términos. */
export function searchThreads<T extends {id:string;parent_id:string|null;title?:string|null;body:string}>(posts:readonly T[],query:string){
 const norm=(s:string)=>s.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase();
 const terms=norm(query).split(/\s+/).filter(t=>t.length>=2).slice(0,8);
 if(!terms.length)return new Set(posts.filter(p=>!p.parent_id).map(p=>p.id));
 const text=new Map<string,string>();
 for(const p of posts){const root=p.parent_id??p.id;text.set(root,(text.get(root)??"")+" "+norm((p.title??"")+" "+p.body));}
 return new Set([...text].filter(([,t])=>terms.every(x=>t.includes(x))).map(([id])=>id));
}

/** Categoría jerárquica «Finanzas / Reembolsos / Excepciones»: hasta 4 niveles de 2–60 caracteres. */
export function categoryPath(raw:string){
 const parts=raw.split("/").map(x=>x.replace(/[\u0000-\u001f<>]/g,"").trim()).filter(Boolean);
 if(!parts.length||parts.length>4||parts.some(x=>x.length<2||x.length>60))return null;
 return parts.join(" / ");
}
/** Árbol de categorías con conteo (incluye niveles intermedios) para navegar el Centro de conocimiento. */
export function categoryTree(paths:readonly (string|undefined|null)[]){
 const count=new Map<string,number>();
 for(const p of paths){if(!p)continue;const parts=p.split(" / ");for(let i=1;i<=parts.length;i++){const k=parts.slice(0,i).join(" / ");count.set(k,(count.get(k)??0)+1);}}
 return [...count].sort((a,b)=>a[0].localeCompare(b[0],"es")).map(([path,n])=>({path,depth:path.split(" / ").length-1,label:path.split(" / ").at(-1)!,count:n}));
}
export const inCategory=(path:string|undefined|null,selected:string)=>!selected||path===selected||Boolean(path?.startsWith(selected+" / "));
