/**
 * RV-3 · Contenido de Marketing ligado a interruptores. Cada bloque se anuncia como disponible solo cuando
 * su flag está encendido en el entorno que sirve la página; mientras tanto aparece en el roadmap como
 * «Próximamente». Así el contenido público cambia en cuanto se activa, sin editar copy a mano.
 */
import {talentCoreEnabled} from './talent-core.ts';
import {integrationsEnabled,ssoEnabled} from './integrations-core.ts';
type Env=Record<string,string|undefined>;
export type ShowcaseGroup='talent'|'integrations'|'sso';
export const SHOWCASE_GATES:Record<ShowcaseGroup,(env:Env)=>boolean>={talent:talentCoreEnabled,integrations:integrationsEnabled,sso:env=>integrationsEnabled(env)&&ssoEnabled(env)};
export const ENTERPRISE_SHOWCASE=[
 {key:'compliance',group:'talent',title:'Formación obligatoria por rol',text:'Define requisitos por rol o puesto ligados a credenciales internas con vigencia y consulta la cobertura del equipo. Ayuda a dar seguimiento; no sustituye la validación jurídica de cada norma.'},
 {key:'schedule',group:'talent',title:'Agenda de formación',text:'Programa sesiones con cupo y facilitador, evita choques de horario con la disponibilidad que declara cada persona y registra asistencia. Cada quien puede suscribir su calendario.'},
 {key:'projects',group:'talent',title:'Proyectos internos voluntarios',text:'Publica misiones internas para desarrollar habilidades. La participación es voluntaria y la evaluación la hace otra persona con base en evidencia. No es una bolsa de trabajo.'},
 {key:'passport',group:'talent',title:'Skill Passport verificable',text:'Cada persona elige qué credenciales y proyectos evaluados comparte mediante un enlace con QR, caducidad y revocación. El estado se consulta en vivo.'},
 {key:'connect',group:'talent',title:'Avisos en Slack y Microsoft Teams',text:'Publica nuevas sesiones, proyectos y resúmenes de cumplimiento en los canales de la organización, sin datos personales y con bitácora de envíos.'},
 {key:'scim',group:'integrations',title:'Altas y bajas automáticas con SCIM 2.0',text:'Conecta Okta, Microsoft Entra ID, Google Workspace o JumpCloud para invitar y dar de baja personas automáticamente, dentro de los asientos del contrato.'},
 {key:'webhooks',group:'integrations',title:'Webhooks firmados para RR. HH. y CRM',text:'Envía altas, bajas, credenciales, asistencia y proyectos evaluados a tus sistemas o a Zapier y Make, con firma HMAC y registro de entregas.'},
 {key:'hris_crm',group:'integrations',title:'BambooHR y HubSpot',text:'Sincroniza el directorio de BambooHR y lleva a HubSpot las credenciales vigentes de socios y distribuidores de Partner Academy. Credenciales cifradas y revocables.'},
 {key:'sso',group:'sso',title:'Inicio de sesión único (SSO)',text:'Las personas entran con la cuenta de su empresa mediante SAML, en dominios verificados por la organización.'},
] as const satisfies readonly {key:string;group:ShowcaseGroup;title:string;text:string}[];
export const enabledShowcase=(env:Env=process.env)=>ENTERPRISE_SHOWCASE.filter(x=>SHOWCASE_GATES[x.group](env));
export const pendingShowcase=(env:Env=process.env)=>ENTERPRISE_SHOWCASE.filter(x=>!SHOWCASE_GATES[x.group](env));
/** Release note per active group; shown at the top of Novedades while the group is on. */
export const SHOWCASE_NOTES:Record<ShowcaseGroup,{id:string;tag:string;title:string;body:string}>={
 talent:{id:'rv3-talent',tag:'Empresas',title:'Desarrollo del talento interno para organizaciones',body:'Las organizaciones pueden usar formación obligatoria por rol, agenda de formación, proyectos internos voluntarios, Skill Passport verificable y avisos en Slack o Teams, según su contrato y permisos.'},
 integrations:{id:'rv3-integrations',tag:'Integraciones',title:'SCIM, webhooks firmados, BambooHR y HubSpot',body:'Owners y admins pueden conectar su proveedor de identidad, su sistema de RR. HH. y su CRM con autorización explícita, credenciales cifradas, bitácora y revocación inmediata.'},
 sso:{id:'rv3-sso',tag:'Seguridad',title:'Inicio de sesión único para empresas',body:'Las organizaciones con dominio verificado pueden entrar con la cuenta de su empresa mediante SAML.'},
};
export const activeShowcaseNotes=(env:Env=process.env)=>(Object.keys(SHOWCASE_NOTES) as ShowcaseGroup[]).filter(g=>SHOWCASE_GATES[g](env)).map(g=>SHOWCASE_NOTES[g]);
