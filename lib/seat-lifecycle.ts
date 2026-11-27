/** BILL-SEAT-01 · LIC-02 · OFF-01: licenses, reassignment and safe offboarding.
 * A seat is one active member or one live invitation (see company_seat_usage). */
export type SeatSnapshot={seatLimit:number;used:number;active:boolean;validUntil:string|null};
export function seatStatus(s:SeatSnapshot,now=Date.now()){
 const valid=s.active&&!!s.validUntil&&Date.parse(s.validUntil)>now;
 const available=valid?Math.max(0,s.seatLimit-s.used):0;
 const daysLeft=s.validUntil?Math.ceil((Date.parse(s.validUntil)-now)/86400000):null;
 return {valid,available,overLimit:s.used>s.seatLimit,utilization:s.seatLimit>0?Math.min(1,s.used/s.seatLimit):0,daysLeft};
}
/** Steps the RPC performs atomically; listed so the UI can explain the consequences. */
export const OFFBOARDING_STEPS=[
 'Se desactiva la membresía y el asiento queda libre de inmediato.',
 'Sus reportes directos pasan a la persona sucesora o a su propio jefe.',
 'Se retiran sus equipos, permisos de equipo y permiso de marca.',
 'Si tiene una jornada de asistencia abierta, se detiene la baja hasta que Recursos Humanos la revise y cierre.',
 'Su ficha de asistencia vinculada queda inactiva; las jornadas anteriores se conservan.',
 'Su historial de aprendizaje y certificados se conserva; no se borra ninguna evidencia.',
 'La acción queda en la bitácora de la compañía.',
] as const;
export type OffboardTarget={user_id:string;role:string;active:boolean};
export type OffboardCheck={ok:true}|{ok:false;code:'SELF'|'OWNER'|'INACTIVE'|'SUCCESSOR_INVALID'};
/** Client-side pre-check mirroring offboard_company_member. */
export function canOffboard(actor:{user_id:string;role:string},target:OffboardTarget,successor:OffboardTarget|null):OffboardCheck{
 if(actor.user_id===target.user_id)return {ok:false,code:'SELF'};
 if(!target.active)return {ok:false,code:'INACTIVE'};
 if(target.role==='owner'||!['owner','admin'].includes(actor.role))return {ok:false,code:'OWNER'};
 if(successor&&(!successor.active||successor.role==='learner'||successor.user_id===target.user_id))return {ok:false,code:'SUCCESSOR_INVALID'};
 return {ok:true};
}
export const SEAT_ERROR_LABELS:Record<string,string>={
 SELF:'No puedes darte de baja a ti mismo.',OWNER:'La persona responsable de la compañía no se puede dar de baja desde aquí.',INACTIVE:'Esa persona ya no está activa.',
 SUCCESSOR_INVALID:'La persona sucesora debe estar activa y tener rol de supervisión.',NO_CAPACITY:'No hay asientos disponibles para reasignar.',FAILED:'No se pudo completar. Revisa permisos y datos.',
 ATTENDANCE_SESSION_OPEN:'La persona tiene una jornada abierta. Recursos Humanos debe revisarla y cerrarla antes de la baja.',
};
