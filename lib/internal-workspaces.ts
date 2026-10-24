import type {Permission} from './internal-access';
export const WORKSPACES = {
 support:{title:'Soporte',permission:'support.view',description:'Tickets, conversaciones, prioridades y resolución.',source:'support_tickets',states:{open:'Abierto',in_progress:'En atención',waiting_user:'Esperando al usuario',resolved:'Resuelto',closed:'Cerrado'}},
 cs:{title:'Customer Success',permission:'cs.view',description:'Planes de acompañamiento, clientes y alertas de continuidad.',source:'internal_work_items',states:{pending:'Pendiente',in_progress:'En seguimiento',done:'Completado',cancelled:'Cancelado'}},
 sales:{title:'Ventas',permission:'sales.view',description:'Prospectos, seguimiento y etapas comerciales.',source:'crm_accounts',states:{lead:'Prospecto',contacted:'Contactado',demo:'Demostración',proposal:'Propuesta',won:'Ganado',lost:'Perdido'}},
 marketing:{title:'Marketing',permission:'marketing.view',description:'Campañas, canales, calendario y seguimiento de resultados.',source:'internal_work_items',states:{pending:'Borrador',in_progress:'En ejecución',done:'Finalizada',cancelled:'Cancelada'}},
 audit:{title:'Auditoría',permission:'security.audit',description:'Historial de operaciones, responsables y trazabilidad.',source:'admin_audit_log',states:{}}
} satisfies Record<string,{title:string;permission:Permission;description:string;source:string;states:Record<string,string>}>;
export type WorkspaceKey=keyof typeof WORKSPACES;
export function isWorkspace(value:string):value is WorkspaceKey{return Object.hasOwn(WORKSPACES,value);}
export const PRIORITIES={low:'Baja',normal:'Normal',high:'Alta',urgent:'Urgente'};
