// Centro Global de Comunicados: catálogo y validación de formularios (sin dependencias de servidor).
export const ANNOUNCEMENT_KINDS={maintenance:'Mantenimiento',incident:'Incidente',feature:'Novedad',update:'Actualización',general:'Comunicado general'};
export const ANNOUNCEMENT_PRIORITIES={info:'Informativa',warning:'Importante',critical:'Crítica'};
export const ANNOUNCEMENT_STATUSES={draft:'Borrador',published:'Publicado',inactive:'Desactivado',cancelled:'Cancelado'};
export const ANNOUNCEMENT_ROLES={owner:'Propietario',admin:'Administrador',manager:'Gerente',supervisor:'Supervisor',learner:'Colaborador'};
export const ANNOUNCEMENT_ACTIONS={created:'Creado',updated:'Editado',published:'Publicado',inactivated:'Desactivado',reactivated:'Reactivado',cancelled:'Cancelado',authorization_granted:'Autorización global otorgada',authorization_revoked:'Autorización global revocada'};
export const STATUS_TRANSITIONS={draft:['published','cancelled'],published:['inactive','cancelled'],inactive:['published','cancelled'],cancelled:[]};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const isUuid=v=>typeof v==='string'&&UUID.test(v);
const list=v=>String(v??'').split(/[\s,;]+/).map(s=>s.trim()).filter(Boolean);
/** datetime-local (hora del Centro de México) o ISO → ISO; vacío → null. */
export function parseInstant(value,offset='-06:00'){
 const s=String(value??'').trim();if(!s)return null;
 const iso=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)?s+':00'+offset:s;
 const t=Date.parse(iso);return Number.isFinite(t)?new Date(t).toISOString():undefined;
}
/** Convierte el formulario del editor en el payload del RPC. Devuelve {error} con un código si no es válido. */
export function announcementPayload(form,now=Date.now()){
 const get=k=>typeof form.get(k)==='string'?form.get(k):'';
 const kind=get('kind'),priority=get('priority')||'info',title=get('title').trim(),body=get('body').trim();
 if(!Object.hasOwn(ANNOUNCEMENT_KINDS,kind))return {error:'INVALID_KIND'};
 if(!Object.hasOwn(ANNOUNCEMENT_PRIORITIES,priority))return {error:'INVALID_PRIORITY'};
 if(title.length<3||title.length>140)return {error:'INVALID_TITLE'};
 if(body.length<3||body.length>2000)return {error:'INVALID_BODY'};
 const scope=get('scope')||'global';
 if(!['global','organization'].includes(scope))return {error:'INVALID_SCOPE'};
 const organization_id=scope==='organization'?get('organization_id').trim():null;
 if(scope==='organization'&&!isUuid(organization_id))return {error:'INVALID_ORGANIZATION'};
 const audience_roles=form.getAll('audience_roles').map(String);
 if(audience_roles.some(r=>!Object.hasOwn(ANNOUNCEMENT_ROLES,r)))return {error:'INVALID_ROLE'};
 const audience_team_ids=list(get('audience_team_ids')),audience_user_ids=list(get('audience_user_ids'));
 if(!audience_team_ids.every(isUuid)||audience_team_ids.length>100)return {error:'INVALID_TEAM'};
 if(!audience_user_ids.every(isUuid)||audience_user_ids.length>500)return {error:'INVALID_USER'};
 if(audience_team_ids.length&&!organization_id)return {error:'TEAM_REQUIRES_ORGANIZATION'};
 const start=parseInstant(get('starts_at')),expires_at=parseInstant(get('expires_at'));
 const starts_at=start===null?new Date(now).toISOString():start;
 if(starts_at===undefined||expires_at===undefined)return {error:'INVALID_DATE'};
 if(expires_at&&Date.parse(expires_at)<=Date.parse(starts_at))return {error:'EXPIRES_BEFORE_START'};
 return {payload:{kind,priority,title,body,mandatory:get('mandatory')==='on',organization_id,audience_roles:[...new Set(audience_roles)],audience_team_ids:[...new Set(audience_team_ids)],audience_user_ids:[...new Set(audience_user_ids)],starts_at,expires_at}};
}
/** Estado efectivo para el historial (un publicado puede estar programado o expirado). */
export function effectiveStatus(a,now=Date.now()){
 if(a.status!=='published')return a.status;
 if(Date.parse(a.starts_at)>now)return 'scheduled';
 if(a.expires_at&&Date.parse(a.expires_at)<=now)return 'expired';
 return 'live';
}
export const EFFECTIVE_LABELS={...ANNOUNCEMENT_STATUSES,scheduled:'Programado',expired:'Expirado',live:'En vigor'};
export function audienceSummary(a,orgName){
 const parts=[a.organization_id?'Empresa '+(orgName??a.organization_id.slice(0,8)):'Todos los usuarios'];
 if(a.audience_roles?.length)parts.push('Roles: '+a.audience_roles.map(r=>ANNOUNCEMENT_ROLES[r]??r).join(', '));
 if(a.audience_team_ids?.length)parts.push(a.audience_team_ids.length+' grupo(s)');
 if(a.audience_user_ids?.length)parts.push(a.audience_user_ids.length+' usuario(s)');
 return parts.join(' · ');
}
const ERRORS={FORBIDDEN:'No tienes permiso para este ámbito. Los anuncios globales están reservados al propietario y a administradores autorizados.',VERSION_CONFLICT:'Otra persona editó el comunicado. Recarga e intenta de nuevo.',ANNOUNCEMENT_CANCELLED:'El comunicado está cancelado y no puede modificarse.',INVALID_TRANSITION:'Ese cambio de estado no está permitido.',ANNOUNCEMENT_EXPIRED:'El comunicado ya expiró; ajusta la expiración antes de publicarlo.',TEAM_OUTSIDE_ORGANIZATION:'Algún grupo no pertenece a la empresa seleccionada.',USER_OUTSIDE_ORGANIZATION:'Algún usuario no pertenece a la empresa seleccionada.',ADMIN_REQUIRED:'Solo se puede autorizar a administradores activos de la plataforma.',EXPIRES_BEFORE_START:'La expiración debe ser posterior al inicio.'};
export const announcementErrorMessage=code=>ERRORS[code]??'Revisa los datos del comunicado.';
/** Extrae el código de negocio del error de Postgres/PostgREST. */
export function announcementErrorCode(message){const codes=(String(message??'').match(/\b[A-Z][A-Z_]{3,}\b/g)??[]).filter(c=>c!=='ERROR');return codes.at(-1)??'UNEXPECTED';}
