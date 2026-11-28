/** Enterprise 860 · bloque 11: operaciones de personal en Pocket según el perfil.
 * Solo navegación: cada pantalla vuelve a validar sesión, empresa, rol y permisos. */
export function pocketTeamRole(role){
 if(role==='owner'||role==='admin')return 'admin';
 if(role==='manager')return 'manager';
 if(role==='supervisor')return 'supervisor';
 return null;
}
const RANK={supervisor:1,manager:2,admin:3};
const q=org=>'?empresa='+encodeURIComponent(org);
const t=org=>'/teams/'+encodeURIComponent(org);
/** Same minimum role as each screen's own guard. */
export function pocketTeamModules({organizationId,teamRole,canViewTimeTracking,canEditTimeTracking}){
 if(!organizationId||!teamRole||!RANK[teamRole])return [];
 const rank=RANK[teamRole],org=organizationId,out=[];
 const add=(min,needs,entry)=>{if(rank>=RANK[min]&&needs)out.push({...entry,category:'Mi equipo'});};
 add('supervisor',canViewTimeTracking,{id:'team-attendance',name:'Asistencia del equipo',description:'Marcas, incidencias, recuperación sin conexión y reportes de tu equipo.',icon:'team',href:'/asistencia/equipo'+q(org)});
 add('supervisor',canEditTimeTracking,{id:'kiosk',name:'Quiosco',description:'Checada compartida con número de empleado.',icon:'clock',href:'/asistencia/quiosco'+q(org)});
 add('manager',canEditTimeTracking,{id:'transfers',name:'Transferencias',description:'Solicita cambios de sucursal o departamento.',icon:'route',href:'/asistencia/transferencias'+q(org)});
 add('manager',canEditTimeTracking,{id:'rotations',name:'Turnos rotativos',description:'Planes de rotación y cobertura.',icon:'hierarchy',href:'/asistencia/rotaciones'+q(org)});
 add('admin',canEditTimeTracking,{id:'no-email',name:'Personal sin correo',description:'Fichas de asistencia para quien no tiene correo.',icon:'person',href:'/asistencia/personal-sin-correo'+q(org)});
 add('admin',true,{id:'licenses',name:'Licencias y bajas',description:'Cupo de licencias, bajas y su historial.',icon:'permissions',href:t(org)+'/licenses'});
 add('admin',true,{id:'rehire',name:'Recontratación',description:'Reincorpora a quien ya trabajó en la empresa.',icon:'invite',href:t(org)+'/recontratacion'});
 add('admin',true,{id:'rotation-report',name:'Rotación de personal',description:'Altas, bajas y rotación por departamento.',icon:'analytics',href:t(org)+'/rotacion'});
 return out;
}
