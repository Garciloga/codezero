'use server';
import {redirect,notFound} from 'next/navigation';
import {revalidatePath} from 'next/cache';
import {createServerSupabase} from '../../../lib/supabase-server';
import {createAdminSupabase,requireOwner} from '../../../lib/admin';
import {isUuid} from '../../../lib/workspace-sandbox';

/** Only the Garciloga owner authorizes module access. No billing or Stripe mutation. */
export async function saveBusinessModuleAccess(form:FormData){
 const session=await createServerSupabase();
 const {data:{user}}=await session.auth.getUser();
 if(!user)redirect('/login');
 try{await requireOwner(user.id);}catch{notFound();}
 const id=form.get('organization_id');
 if(typeof id!=='string'||!isUuid(id))redirect('/admin/business-modules?error=invalid');
 const reason=form.get('reason');
 if(typeof reason!=='string'||reason.trim().length<8||reason.length>500)redirect('/admin/business-modules?error=reason');
 const ops=form.get('operations_enabled')==='on',bi=form.get('intelligence_enabled')==='on';
 const admin=createAdminSupabase();
 const {data:org,error:orgError}=await admin.from('organizations').select('id,active').eq('id',id).maybeSingle();
 if(orgError||!org||!org.active)redirect('/admin/business-modules?error=organization');
 const now=new Date().toISOString();
 const {error}=await admin.from('business_module_entitlements').upsert({
  organization_id:org.id,operations_enabled:ops,intelligence_enabled:bi,
  approved_at:now,approved_by:user.id,note:reason.trim(),updated_at:now
 },{onConflict:'organization_id'});
 if(error)redirect('/admin/business-modules?error=save');
 revalidatePath('/admin/business-modules');
 redirect('/admin/business-modules?saved=1');
}
