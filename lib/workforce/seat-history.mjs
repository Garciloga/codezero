/** Enterprise 860 · bloque 3: what each audit action means for the shared seat pool. */
export const SEAT_HISTORY_ACTIONS={
 invitation_created:{label:'Invitación enviada',effect:'ocupa'},
 invitations_imported:{label:'Invitaciones importadas',effect:'ocupa'},
 import_queue_approved:{label:'Lote de importación aprobado',effect:'ocupa'},
 invitation_accepted:{label:'Invitación aceptada',effect:'sin cambio'},
 invitation_revoked:{label:'Invitación revocada',effect:'libera'},
 reserved_seat_changed:{label:'Reserva de licencia actualizada',effect:'cambia'},
 member_offboarded:{label:'Baja de miembro',effect:'libera'},
 rehire_started:{label:'Recontratación iniciada',effect:'ocupa'},
 rehire_completed:{label:'Recontratación completada',effect:'sin cambio'},
 rehire_cancelled:{label:'Recontratación cancelada',effect:'libera'},
 staff_without_email_imported:{label:'Fichas sin correo dadas de alta',effect:'ocupa'},
 employee_account_linked:{label:'Ficha vinculada a una cuenta',effect:'sin cambio'},
 onboarding_assignment_applied:{label:'Expediente asignado al aceptar',effect:'sin cambio'},
 onboarding_assignment_skipped:{label:'Expediente pendiente de revisar',effect:'sin cambio'},
 contract_updated:{label:'Contrato actualizado',effect:'cambia'},
};
export const SEAT_HISTORY_ACTION_KEYS=Object.keys(SEAT_HISTORY_ACTIONS);
/** Count shown next to an event, when its metadata carries one. */
export function seatHistoryDetail(action,metadata){
 const m=metadata&&typeof metadata==='object'?metadata:{};
 if(action==='staff_without_email_imported'&&Number.isInteger(m.rows))return `${m.rows} fichas`;
 if((action==='invitations_imported'||action==='import_queue_approved')&&Number.isInteger(m.rows??m.count))return `${m.rows??m.count} personas`;
 if(action==='onboarding_assignment_applied')return m.mode==='linked'?'vinculó una ficha existente':'creó un expediente nuevo';
 if(action==='onboarding_assignment_skipped')return m.mode==='number_taken'?'el número de empleado ya tenía cuenta':m.mode==='already_has_file'?'la persona ya tenía expediente':'revisa la ficha manualmente';
 return '';
}
/** Seats used by each source; the total equals company_seat_usage. */
export function seatBreakdownRows(b){
 const n=v=>Number.isFinite(Number(v))?Number(v):0;
 return [['Miembros activos',n(b?.members)],['Invitaciones vigentes',n(b?.invitations)],['Reservas',n(b?.reserved)],['Fichas sin cuenta',n(b?.withoutAccount)]];
}
