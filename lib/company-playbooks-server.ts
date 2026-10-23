import 'server-only';
import {createAdminSupabase} from './admin';
import {organizationView} from './organization-server';
import {parsePlaybookContent,playbookProgress} from './company-playbooks';
import type {CourseContent} from './course-editorial';
export type PlaybookRow={id:string;state:string;version:number;updated_at:string;content:CourseContent|null};
/**
 * Members read published playbooks with their own RLS client. Editors (owner/admin/can_brand) also
 * see drafts through the service client after the membership check; SQL re-checks every write.
 */
export async function playbookContext(org:string){
 const d=await organizationView(org);if(!d)return null;
 const admin=createAdminSupabase();
 const m=await admin.from('organization_memberships').select('can_brand').eq('organization_id',org).eq('user_id',d.user.id).eq('active',true).maybeSingle();
 if(m.error)throw Error('PLAYBOOKS_UNAVAILABLE');
 const editor=['owner','admin'].includes(d.own.role)||Boolean(m.data?.can_brand);
 const list=editor
  ?await admin.from('organization_playbooks').select('id,state,version,updated_at,content').eq('organization_id',org).neq('state','archived').order('updated_at',{ascending:false}).limit(100)
  :await d.supabase.from('organization_playbooks').select('id,state,version,updated_at,content').eq('organization_id',org).eq('state','published').order('updated_at',{ascending:false}).limit(100);
 if(list.error)throw Error('PLAYBOOKS_UNAVAILABLE');
 const playbooks:PlaybookRow[]=(list.data??[]).map(r=>({...r,content:parsePlaybookContent(r.content)}));
 return {...d,admin,editor,playbooks};
}
/** Read counts per visible person for one playbook version; never step by step for others. */
export async function playbookTeamProgress(c:NonNullable<Awaited<ReturnType<typeof playbookContext>>>,playbook:PlaybookRow){
 if(!playbook.content||playbook.version<1)return [];
 const people=c.people.filter(p=>p.user_id!==c.user.id);if(!people.length)return [];
 const reads=await c.admin.from('organization_playbook_reads').select('user_id,version,module_index,lesson_index').eq('playbook_id',playbook.id).eq('version',playbook.version).in('user_id',people.map(p=>p.user_id)).limit(20000);
 if(reads.error)throw Error('PLAYBOOKS_UNAVAILABLE');
 return people.map(p=>{const pr=playbookProgress(playbook.content!,playbook.version,(reads.data??[]).filter(r=>r.user_id===p.user_id).map(r=>({version:r.version,module:r.module_index,lesson:r.lesson_index})));
  return {user_id:p.user_id,name:p.display_name,read:pr.read,total:pr.total,percent:pr.percent};}).sort((a,b)=>a.name.localeCompare(b.name,'es'));
}
