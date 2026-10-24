// Presentation-only rows for local browser QA. No customer data or real Auth.
import {RELEASE_PERSONAS} from './release-supabase-fixture.mjs';
export function supportReleaseTables(){
 const created='2026-10-01T12:00:00.000Z';
 return {
  support_tickets:Array.from({length:31},(_,i)=>({id:i+1,user_id:RELEASE_PERSONAS.learner.id,subject:'Caso sintético '+(i+1),description:'Descripción ficticia para validar presentación y paginación.',category:'tecnico',affected_module:'web',evidence_path:null,status:i===29?'resolved':i===28?'closed':'open',priority:'normal',assigned_to:null,created_at:created,updated_at:created,first_response_at:null,first_response_due_at:'2026-10-02T12:00:00Z',resolution_due_at:'2026-10-06T12:00:00Z',resolved_at:null,closed_at:null,reopened_count:0,resolution_summary:null})),
  support_ticket_messages:[{id:1,ticket_id:31,sender_role:'user',body:'Consulta ficticia del usuario.',created_at:created}],
  support_ticket_events:[{id:1,ticket_id:31,event_type:'created',created_at:created,is_public:true}],
  support_ticket_internal_notes:[{id:1,ticket_id:31,author_id:RELEASE_PERSONAS.owner.id,body:'Nota interna sintética.',created_at:created}]
 };
}
