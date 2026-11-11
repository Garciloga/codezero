
const QA='https://lfbviwinvgcydgcpfezp.supabase.co';
const BUCKET='qa-leave-evidence';
const PAGE="<!doctype html><html lang=\"es\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta name=\"robots\" content=\"noindex,nofollow\"><title>Garciloga · Expediente de ausencias QA</title><style>\n:root{color-scheme:dark;--bg:#0a1720;--card:#162d37e8;--ink:#f0f9f9;--muted:#b6d0d3;--stroke:#385c60;--mint:#58e1b5}\n*{box-sizing:border-box}body{background:radial-gradient(ellipse at 12% 9%,#154840,transparent 46%),radial-gradient(ellipse at 92% 90%,#183349,transparent 50%),var(--bg);color:var(--ink);margin:0;font:14px/1.55 system-ui,Arial,sans-serif;min-height:100vh}.shell{max-width:1110px;margin:auto;padding:22px}.head{display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;margin-bottom:24px}.eyebrow{font-size:11px;color:var(--mint);text-transform:uppercase;letter-spacing:.14em}h1{font-size:clamp(26px,4vw,41px);letter-spacing:-.04em;margin:5px 0}h2{font-size:20px;margin:0 0 14px}h3{font-size:16px;margin:0 0 10px}p{color:var(--muted)}.glass{background:var(--card);border:1px solid var(--stroke);border-radius:23px;padding:22px;backdrop-filter:blur(16px);box-shadow:0 22px 65px #0004;margin:18px 0}.login{max-width:500px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:18px}.form{display:grid;gap:13px}.row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}label{display:grid;gap:6px;color:#d3e8e8;font-size:13px}input,select,textarea{font:inherit;min-width:0;width:100%;color:var(--ink);background:#0d2430;border:1px solid #4b7275;padding:11px 12px;border-radius:10px}textarea{resize:vertical;min-height:78px}button{border:1px solid #4fac97;background:linear-gradient(125deg,#1cae8f,#147469);border-radius:11px;padding:11px 17px;cursor:pointer;color:white;font-weight:700}button:disabled{opacity:.5;cursor:not-allowed}.mutedbtn{background:#274047;border-color:#578079}.note{padding:12px 14px;background:#18413f;border:1px solid #407265;color:#c0eee0;border-radius:11px;font-size:12px}.status{min-height:23px;color:#a2e1c9;font-size:13px;white-space:pre-wrap;overflow-wrap:anywhere}.hidden{display:none!important}a{color:#85eaca}.list{display:grid;gap:10px}.entry{background:#0b2630;border:1px solid #3b6466;border-radius:14px;padding:13px}.entry .small{font-size:12px;color:var(--muted)}.tag{border-radius:9px;background:#214c45;color:#c0f2dc;padding:3px 7px;font-size:11px}@media(max-width:720px){.shell{padding:12px}.grid{grid-template-columns:1fr}.glass{padding:17px}}@media(prefers-color-scheme:light){:root{color-scheme:light;--bg:#edf5f4;--card:#ffffffe8;--ink:#19353a;--muted:#4c666b;--stroke:#afcfca;--mint:#0b7962}body{background:radial-gradient(ellipse at top left,#d2f0e3,transparent 45%),var(--bg)}label{color:#285050}input,select,textarea{background:white;color:#18393e;border-color:#a0c6be}.note{background:#e0f3ec;color:#236957;border-color:#b5ded0}.entry{background:#f6fbfa;border-color:#cae0dc}.tag{background:#daf3e9;color:#286d51}}\n</style></head><body><main class=\"shell\"><header class=\"head\"><div><div class=\"eyebrow\">Garciloga · Time Off · Laboratorio QA</div><h1>Expediente privado de ausencias</h1></div><span class=\"tag\">Sin nómina · Sin producción</span></header>\n<p>Adjunta documentos de una solicitud existente o reporta una incapacidad. Los archivos se almacenan en un depósito privado y solo podrán consultarlos su titular o administradores de RR. HH. autorizados.</p>\n<section id=\"login\" class=\"glass login\"><h2>Acceso con cuenta QA</h2><form id=\"loginForm\" class=\"form\"><label>Correo<input id=\"email\" type=\"email\" required autocomplete=\"username\"></label><label>Contraseña<input id=\"password\" type=\"password\" required autocomplete=\"current-password\"></label><button>Acceder</button></form><p class=\"status\" id=\"loginStatus\"></p></section>\n<section id=\"portal\" class=\"hidden\"><div class=\"glass\"><div class=\"row\" style=\"justify-content:space-between\"><h2>Organización QA</h2><button id=\"logout\" class=\"mutedbtn\">Salir</button></div><label>Identificador de empresa (UUID)<input id=\"org\" autocomplete=\"off\" placeholder=\"UUID de la organización\"></label><div class=\"row\"><button type=\"button\" id=\"loadPolicies\" class=\"mutedbtn\">Buscar políticas de incapacidad</button><a href=\"https://lfbviwinvgcydgcpfezp.supabase.co/functions/v1/garciloga-qa-timeoff-employee\" rel=\"noopener noreferrer\">Mis ausencias</a></div><p class=\"status\" id=\"policyStatus\"></p></div>\n<div class=\"grid\">\n<section class=\"glass\"><h2>Reportar incapacidad IMSS</h2><p class=\"note\">Este registro solo abre una solicitud pendiente en QA. No verifica el IMSS ni calcula subsidios. Posteriormente debes adjuntar el certificado para revisión de RR. HH.</p>\n<form id=\"imssForm\" class=\"form\"><label>Política de incapacidad<select id=\"imssPolicy\" required><option value=\"\">Consulta las políticas primero</option></select></label><label>Primer día<input id=\"from\" type=\"date\" required></label><label>Último día<input id=\"to\" type=\"date\" required></label><button id=\"imssSubmit\">Crear solicitud pendiente</button></form><p class=\"status\" id=\"imssStatus\"></p></section>\n<section class=\"glass\"><h2>Adjuntar evidencia</h2><p class=\"note\">PDF, PNG o JPG, hasta 5 MB. No envíes expedientes médicos reales al entorno de pruebas.</p>\n<form id=\"uploadForm\" class=\"form\"><label>ID de solicitud de QA<input id=\"requestId\" required placeholder=\"UUID\"></label><label>Tipo de evidencia<select id=\"kind\"><option value=\"IMSS_CERTIFICATE\">Certificado de incapacidad IMSS</option><option value=\"MEDICAL_SUPPORT\">Documento médico de soporte</option><option value=\"GENERAL_SUPPORT\">Justificante general</option></select></label><label id=\"folioLabel\">Folio del certificado<input id=\"folio\" maxlength=\"64\" placeholder=\"Folio del documento\"></label><label>Archivo<input id=\"file\" type=\"file\" accept=\".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg\" required></label><button id=\"uploadSubmit\">Cargar documento privado</button></form><p class=\"status\" id=\"uploadStatus\"></p></section></div>\n<section class=\"glass\"><h2>Consultar expediente de una solicitud</h2><p>Introduce el ID de la solicitud anterior. El servidor comprueba si eres titular o tienes facultades de RR. HH.</p><div class=\"row\"><button id=\"list\" class=\"mutedbtn\">Actualizar documentos</button></div><div id=\"documents\" class=\"list\"></div><p id=\"listStatus\" class=\"status\"></p></section>\n<section class=\"glass\"><h2>Revisión de RR. HH.</h2><p>Solo propietarios y administradores activos de la empresa pueden aceptar o rechazar documentos. No se permite revisar documentos propios.</p><form id=\"reviewForm\" class=\"form\"><label>ID de documento<input id=\"docId\" placeholder=\"UUID del documento\" required></label><label>Decisión<select id=\"reviewAction\"><option value=\"ACCEPT\">Aceptar evidencia</option><option value=\"REJECT\">Rechazar evidencia</option></select></label><label>Justificación (8–500 caracteres)<textarea id=\"reviewNotes\" minlength=\"8\" maxlength=\"500\" required></textarea></label><button id=\"reviewSubmit\">Registrar revisión de RR. HH.</button></form><p class=\"status\" id=\"reviewStatus\"></p></section>\n<p class=\"note\">QA independiente: ningún archivo se envía al IMSS y ninguna revisión equivale a una validación oficial. La aprobación de la ausencia sigue siendo un proceso separado.</p></section></main>\n<script>\n(()=>{'use strict';const QA='https://lfbviwinvgcydgcpfezp.supabase.co',pub='__ANON_KEY__',e=id=>document.getElementById(id);let jwt=null,imssKey=crypto.randomUUID();const UUID=/^[a-f\\d]{8}-(?:[a-f\\d]{4}-){3}[a-f\\d]{12}$/i;\nconst set=(id,t)=>{e(id).textContent=String(t)};const org=()=>{const v=e('org').value.trim();if(!UUID.test(v))throw Error('Ingresa el UUID de organización QA');return v};\nasync function api(route,method='GET',payload){if(!jwt)throw Error('Inicia sesión en QA');const headers={authorization:'Bearer '+jwt,accept:'application/json'};let body;if(payload!==undefined){headers['content-type']='application/json';body=JSON.stringify(payload)}\nconst r=await fetch(location.pathname.replace(/\\/$/,'')+'/'+route,{method,headers,body,cache:'no-store'});const data=await r.json().catch(()=>({error:'Respuesta inválida'}));if(!r.ok)throw Error(data.error||'No autorizado o solicitud inválida');return data;}\ne('loginForm').addEventListener('submit',async ev=>{ev.preventDefault();set('loginStatus','Autenticando QA…');try{const r=await fetch(QA+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:pub,'content-type':'application/json'},body:JSON.stringify({email:e('email').value.trim(),password:e('password').value})});const j=await r.json();if(!r.ok||!j.access_token)throw Error('Acceso rechazado');jwt=j.access_token;e('password').value='';e('portal').classList.remove('hidden');e('login').classList.add('hidden');}catch(err){set('loginStatus',err.message||'Error QA')}});\ne('logout').onclick=()=>{jwt=null;imssKey=crypto.randomUUID();e('portal').classList.add('hidden');e('login').classList.remove('hidden');e('password').value='';};\ne('kind').onchange=()=>e('folioLabel').classList.toggle('hidden',e('kind').value!=='IMSS_CERTIFICATE');e('kind').onchange();\ne('loadPolicies').onclick=async()=>{set('policyStatus','Consultando políticas…');try{const r=await api('policies?organization='+encodeURIComponent(org()));const list=(r.employee?.policies??r.policies??[]).filter(x=>x.category==='SICK_LEAVE_SOCIAL_SECURITY');e('imssPolicy').replaceChildren();const first=document.createElement('option');first.value='';first.textContent='Selecciona política IMSS';e('imssPolicy').append(first);for(const p of list){const opt=document.createElement('option');opt.value=p.policyId;opt.textContent=p.name;e('imssPolicy').append(opt)}set('policyStatus','Políticas encontradas: '+list.length)}catch(err){set('policyStatus',err.message)}};\n['imssPolicy','from','to'].forEach(id=>e(id).addEventListener('change',()=>imssKey=crypto.randomUUID()));\ne('imssForm').addEventListener('submit',async ev=>{ev.preventDefault();if(!confirm('¿Crear solicitud de incapacidad únicamente en QA?'))return;e('imssSubmit').disabled=true;set('imssStatus','Registrando…');try{const d=await api('imss','POST',{organization:org(),policyId:e('imssPolicy').value,startDate:e('from').value,endDate:e('to').value,idempotencyKey:imssKey});set('imssStatus','Solicitud QA: '+d.requestId+' · '+d.status+'. Adjunta el certificado para revisión.');e('requestId').value=d.requestId;imssKey=crypto.randomUUID()}catch(err){set('imssStatus','No se confirmó: '+err.message+'. La clave se conserva para reintentar.')}finally{e('imssSubmit').disabled=false}});\ne('uploadForm').addEventListener('submit',async ev=>{ev.preventDefault();const file=e('file').files?.[0];if(!file) return;const kind=e('kind').value;const folio=kind==='IMSS_CERTIFICATE'?e('folio').value.trim():'';if(!UUID.test(e('requestId').value.trim())||file.size>5242880||file.size<1){set('uploadStatus','Revisa el ID, tamaño y archivo.');return}if(!confirm('¿Cargar este documento en el depósito privado de QA?'))return;e('uploadSubmit').disabled=true;set('uploadStatus','Cargando archivo…');try{const q=new URLSearchParams({organization:org(),requestId:e('requestId').value.trim(),kind});if(folio)q.set('folio',folio);const res=await fetch(location.pathname.replace(/\\/$/,'')+'/upload?'+q,{method:'POST',headers:{authorization:'Bearer '+jwt,'content-type':file.type||'application/octet-stream'},body:file,cache:'no-store'});const d=await res.json();if(!res.ok)throw Error(d.error||'No se pudo cargar');set('uploadStatus','Archivo QA registrado. Documento: '+d.documentId+' · Pendiente de RR. HH.');e('docId').value=d.documentId;e('file').value='';await listDocs();}catch(err){set('uploadStatus','No se confirmó la carga: '+err.message)}finally{e('uploadSubmit').disabled=false}});\nasync function listDocs(){set('listStatus','Consultando expediente…');e('documents').replaceChildren();try{const q=new URLSearchParams({organization:org(),requestId:e('requestId').value.trim()});const d=await api('documents?'+q);const docs=d.documents||[];for(const x of docs){const box=document.createElement('div');box.className='entry';const title=document.createElement('div');title.textContent=x.kind+' · '+x.review+' · '+Math.ceil(x.bytes/1024)+' KB';box.append(title);const sub=document.createElement('div');sub.className='small';sub.textContent='Documento '+x.documentId;box.append(sub);const btn=document.createElement('button');btn.className='mutedbtn';btn.textContent='Descargar';btn.onclick=async()=>{try{const rsp=await fetch(location.pathname.replace(/\\/$/,'')+'/file?'+new URLSearchParams({organization:org(),documentId:x.documentId}),{headers:{authorization:'Bearer '+jwt},cache:'no-store'});if(!rsp.ok)throw Error('Acceso no permitido');const blob=await rsp.blob();const u=URL.createObjectURL(blob);const a=document.createElement('a');a.href=u;a.download='evidencia-'+x.documentId+'.'+(blob.type==='application/pdf'?'pdf':blob.type==='image/png'?'png':'jpg');a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}catch(err){set('listStatus',err.message)}};box.append(btn);e('documents').append(box)}set('listStatus','Documentos: '+docs.length)}catch(err){set('listStatus',err.message)}}\ne('list').onclick=listDocs;\ne('reviewForm').addEventListener('submit',async ev=>{ev.preventDefault();if(!confirm('¿Registrar decisión de RR. HH. en QA?'))return;e('reviewSubmit').disabled=true;set('reviewStatus','Guardando revisión…');try{const x=await api('review','POST',{organization:org(),documentId:e('docId').value.trim(),decision:e('reviewAction').value,notes:e('reviewNotes').value});set('reviewStatus','Revisión '+x.decision+' registrada en QA.');await listDocs()}catch(err){set('reviewStatus',err.message)}finally{e('reviewSubmit').disabled=false}});\n})();\n</script></body></html>";
const HEADERS={'Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex,nofollow'};
const json=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers:{...HEADERS,'content-type':'application/json; charset=utf-8'}});
const safeId=(x:unknown)=>typeof x==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(x);
const safeDate=(x:unknown)=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&
 Number.isFinite(Date.parse(x+'T12:00:00Z'))&&new Date(x+'T12:00:00Z').toISOString().slice(0,10)===x;
const storageUrl=(path:string,download=false)=>QA+'/storage/v1/object/'+(download?'authenticated/':'')+BUCKET+'/'+path.split('/').map(encodeURIComponent).join('/');
function mimeFor(bytes:Uint8Array,header:string):string|null{
 if(header==='application/pdf'&&bytes.length>5&&String.fromCharCode(...bytes.slice(0,5))==='%PDF-')return header;
 if(header==='image/png'&&bytes.length>8&&[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))return header;
 if(header==='image/jpeg'&&bytes.length>3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return header;
 return null;
}
async function readLimited(req:{body:ReadableStream<Uint8Array>|null},limit:number):Promise<Uint8Array|null>{
 const reader=req.body?.getReader();if(!reader)return null;
 let total=0;const chunks:Uint8Array[]=[];
 while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>limit){await reader.cancel();return null}chunks.push(value)}
 const data=new Uint8Array(total);let offset=0;for(const c of chunks){data.set(c,offset);offset+=c.length}
 return data;
}
async function readJson(req:Request):Promise<any|null>{
 if(!req.headers.get('content-type')?.startsWith('application/json'))return null;
 const raw=await readLimited(req,16384);if(!raw)return null;
 try{const x=JSON.parse(new TextDecoder().decode(raw));return x&&typeof x==='object'&&!Array.isArray(x)?x:null}catch{return null}
}
async function rpc(key:string,service:string,values:unknown):Promise<{ok:boolean;data:any}>{
 const r=await fetch(QA+'/rest/v1/rpc/'+key,{method:'POST',headers:{
  apikey:service,authorization:'Bearer '+service,'content-type':'application/json','accept':'application/json'
 },body:JSON.stringify(values),cache:'no-store',signal:AbortSignal.timeout(8000)});
 if(!r.ok)return {ok:false,data:null};
 return {ok:true,data:await r.json()};
}
Deno.serve(async(req:Request)=>{
 const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
 const anon=Deno.env.get('SUPABASE_ANON_KEY')||'';
 let configured=false;try{configured=new URL(Deno.env.get('SUPABASE_URL')||'').origin===QA}catch{}
 if(!service||!anon||!configured)return json(503,{error:'QA_NOT_CONFIGURED'});
 const url=new URL(req.url);
 if(req.headers.has('origin')&&req.headers.get('origin')!==url.origin)return json(403,{error:'INVALID_ORIGIN'});
 const path=url.pathname.split('/').filter(Boolean).at(-1)||'';
 if(path==='garciloga-qa-leave-evidence'&&req.method==='GET')
  return new Response(PAGE.replace('__ANON_KEY__',anon),{headers:{...HEADERS,
   'Content-Type':'text/html; charset=utf-8','X-Frame-Options':'DENY',
   'Content-Security-Policy':"default-src 'none'; connect-src 'self' "+QA+
    "; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"
  }});
 if(!['upload','documents','review','file','imss','policies'].includes(path))return json(404,{error:'NOT_FOUND'});
 const bearer=req.headers.get('authorization')||'';
 if(!/^Bearer [A-Za-z0-9._-]{30,}$/.test(bearer))return json(401,{error:'UNAUTHORIZED'});
 let actor:string;
 try{
  const a=await fetch(QA+'/auth/v1/user',{headers:{apikey:anon,authorization:bearer,accept:'application/json'},signal:AbortSignal.timeout(6000)});
  if(!a.ok)return json(401,{error:'UNAUTHORIZED'});
  const who=await a.json();if(!safeId(who?.id)||who?.is_anonymous===true)return json(401,{error:'UNAUTHORIZED'});
  actor=who.id;
 }catch{return json(503,{error:'QA_AUTH_UNAVAILABLE'})}
 const org=url.searchParams.get('organization');
 if(path==='upload'){
  if(req.method!=='POST')return json(405,{error:'METHOD_NOT_ALLOWED'});
  const request=url.searchParams.get('requestId'),kind=url.searchParams.get('kind');
  const folio=url.searchParams.get('folio')||null;
  const contentType=req.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase()||'';
  if(!safeId(org)||!safeId(request)||!['IMSS_CERTIFICATE','MEDICAL_SUPPORT','GENERAL_SUPPORT'].includes(kind||'')||
    (kind==='IMSS_CERTIFICATE'?!folio:folio!==null)||
    !['application/pdf','image/png','image/jpeg'].includes(contentType)||
    Number(req.headers.get('content-length')||0)>5242880)
     return json(400,{error:'INVALID_UPLOAD'});
  const bytes=await readLimited(req,5242880);
  if(!bytes||bytes.byteLength<1||!mimeFor(bytes,contentType))return json(400,{error:'INVALID_FILE_FORMAT_OR_SIZE'});
  const pre=await rpc('qa_leave_evidence_preflight',service,{
    p_org:org,p_actor:actor,p_request:request,p_kind:kind,p_mime:contentType,
    p_bytes:bytes.byteLength,p_folio:folio
  });
  if(!pre.ok||pre.data?.allowed!==true)return json(403,{error:'UPLOAD_NOT_ALLOWED'});
  const extension=contentType==='application/pdf'?'pdf':contentType==='image/png'?'png':'jpg';
  const objectPath=org+'/'+request+'/'+crypto.randomUUID()+'.'+extension;
  const body=new Blob([bytes],{type:contentType});
  let uploaded=false;
  try{
   const up=await fetch(storageUrl(objectPath),{method:'POST',headers:{apikey:service,authorization:'Bearer '+service,
     'content-type':contentType,'x-upsert':'false','cache-control':'no-store'},body,signal:AbortSignal.timeout(18000)});
   if(!up.ok)return json(503,{error:'PRIVATE_STORAGE_UPLOAD_FAILED'});
   uploaded=true;
   const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
   const sha=Array.from(digest).map(x=>x.toString(16).padStart(2,'0')).join('');
   const record=await rpc('qa_leave_evidence_register',service,{
      p_org:org,p_actor:actor,p_request:request,p_kind:kind,p_mime:contentType,p_bytes:bytes.byteLength,
      p_folio:folio,p_key:objectPath,p_sha256:sha
   });
   if(!record.ok)throw Error('REGISTRATION_FAILED');
   return json(201,record.data);
  }catch{
   if(uploaded)try{await fetch(storageUrl(objectPath),{method:'DELETE',headers:{apikey:service,authorization:'Bearer '+service},signal:AbortSignal.timeout(6000)})}catch{}
   return json(503,{error:'DOCUMENT_REGISTRATION_NOT_CONFIRMED'});
  }
 }
 if(path==='file'){
  if(req.method!=='GET')return json(405,{error:'READ_ONLY'});
  const doc=url.searchParams.get('documentId');
  if(!safeId(org)||!safeId(doc))return json(400,{error:'INVALID_DOCUMENT'});
  const found=await rpc('qa_leave_evidence_file_access',service,{p_org:org,p_actor:actor,p_document:doc});
  if(!found.ok||!found.data?.objectKey)return json(403,{error:'NOT_AUTHORIZED'});
  try{
   const r=await fetch(storageUrl(found.data.objectKey,true),{
    headers:{apikey:service,authorization:'Bearer '+service},signal:AbortSignal.timeout(9000),cache:'no-store'
   });
   if(!r.ok)return json(503,{error:'PRIVATE_FILE_UNAVAILABLE'});
   const bytes=await readLimited(r,5242880);
   if(!bytes)return json(503,{error:'PRIVATE_FILE_TOO_LARGE'});
   const mime=found.data.mimeType==='application/pdf'?'application/pdf':
     found.data.mimeType==='image/png'?'image/png':'image/jpeg';
   return new Response(bytes,{headers:{...HEADERS,'Content-Type':mime,
    'Content-Disposition':'attachment; filename="evidencia-qa.'+(mime==='application/pdf'?'pdf':mime==='image/png'?'png':'jpg')+'"',
    'Content-Security-Policy':"sandbox; default-src 'none'"}});
  }catch{return json(503,{error:'PRIVATE_FILE_UNAVAILABLE'})}
 }
 if(path==='policies'&&req.method==='GET'){
  if(!safeId(org))return json(400,{error:'INVALID_ORGANIZATION'});
  const r=await rpc('qa_leave_employee_policies',service,{p_org:org,p_actor:actor});
  return r.ok?json(200,r.data):json(403,{error:'POLICIES_NOT_AUTHORIZED'});
 }
 if(path==='documents'&&req.method==='GET'){
  const reqId=url.searchParams.get('requestId');
  if(!safeId(org)||!safeId(reqId))return json(400,{error:'INVALID_DOCUMENT_LIST'});
  const r=await rpc('qa_leave_evidence_list',service,{p_org:org,p_actor:actor,p_request:reqId});
  return r.ok?json(200,r.data):json(403,{error:'DOCUMENT_LIST_NOT_AUTHORIZED'});
 }
 if(path==='review'&&req.method==='POST'){
  const d=await readJson(req);
  if(!d||!safeId(d.organization)||!safeId(d.documentId)||!['ACCEPT','REJECT'].includes(d.decision)||
    typeof d.notes!=='string'||d.notes.trim().length<8||d.notes.trim().length>500)
    return json(400,{error:'INVALID_HR_REVIEW'});
  const r=await rpc('qa_leave_evidence_hr_review',service,{
    p_org:d.organization,p_actor:actor,p_document:d.documentId,p_decision:d.decision,p_notes:d.notes
  });
  return r.ok?json(200,r.data):json(403,{error:'HR_REVIEW_NOT_ALLOWED'});
 }
 if(path==='imss'&&req.method==='POST'){
  const d=await readJson(req);
  if(!d||!safeId(d.organization)||!safeId(d.policyId)||!safeId(d.idempotencyKey)||
    !safeDate(d.startDate)||!safeDate(d.endDate))return json(400,{error:'INVALID_IMSS_REQUEST'});
  const r=await rpc('qa_leave_employee_submit_imss',service,{
    p_org:d.organization,p_actor:actor,p_policy:d.policyId,p_start:d.startDate,
    p_end:d.endDate,p_idempotency:d.idempotencyKey
  });
  return r.ok?json(200,r.data):json(403,{error:'IMSS_REQUEST_NOT_ALLOWED'});
 }
 return json(405,{error:'METHOD_NOT_ALLOWED'});
});
