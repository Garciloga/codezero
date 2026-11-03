export const ANNOUNCEMENT_KINDS={maintenance:'Mantenimiento programado',incident:'Incidencia general',restored:'Servicio restablecido',update:'Actualización importante',operational:'Aviso operativo',commercial:'Mensaje comercial',administrative:'Comunicado administrativo'} as const;
export const ANNOUNCEMENT_SCOPES={global:'Toda la plataforma',organization:'Empresa',team:'Grupo',role:'Rol de empresa',users:'Usuarios específicos'} as const;
export type Announcement={id:string;title:string;body:string;kind:keyof typeof ANNOUNCEMENT_KINDS;priority:number;tone:'info'|'success'|'warning'|'danger';scope:keyof typeof ANNOUNCEMENT_SCOPES;organization_id:string|null;team_id:string|null;target_role:string|null;target_users:string[];starts_at:string;ends_at:string|null;state:'draft'|'published'|'canceled';dismissible:boolean};
export function parseAnnouncement(form:FormData){
 const text=(key:string)=>String(form.get(key)??'').trim(), uuid=(v:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
 const title=text('title'),body=text('body'),scope=text('scope'),kind=text('kind'),tone=text('tone'),priority=Number(text('priority')),state=text('state');
 const org=text('organization_id'),team=text('team_id'),role=text('target_role'),users=text('target_users').split(/[\s,]+/).filter(Boolean);
 const starts=text('starts_at'),ends=text('ends_at');
 if(title.length<3||title.length>160||body.length<3||body.length>4000||!Object.hasOwn(ANNOUNCEMENT_SCOPES,scope)||!Object.hasOwn(ANNOUNCEMENT_KINDS,kind)||!['info','success','warning','danger'].includes(tone)||!Number.isInteger(priority)||priority<0||priority>3||!['draft','published','canceled'].includes(state)||!Number.isFinite(Date.parse(starts))||(ends&&(!Number.isFinite(Date.parse(ends))||Date.parse(ends)<=Date.parse(starts))))return null;
 if(['organization','team','role'].includes(scope)&&!uuid(org))return null;
 if(scope==='team'&&!uuid(team))return null;
 if(scope==='role'&&!['owner','admin','manager','supervisor','learner'].includes(role))return null;
 if(scope==='users'&&(!users.length||users.length>100||users.some(v=>!uuid(v))))return null;
 return {title,body,kind,scope,tone,priority,state,organization_id:['organization','team','role'].includes(scope)?org:null,team_id:scope==='team'?team:null,target_role:scope==='role'?role:null,target_users:scope==='users'?[...new Set(users)]:[],starts_at:new Date(starts).toISOString(),ends_at:ends?new Date(ends).toISOString():null,dismissible:form.get('dismissible')==='on'};
}

/** Audience responses never serialize segmentation or recipient identities. */
export type AnnouncementDisplay=Pick<Announcement,'id'|'title'|'body'|'kind'|'priority'|'tone'|'dismissible'>;
