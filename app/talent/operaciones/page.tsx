import Link from 'next/link';
import {notFound} from 'next/navigation';
import {createServerSupabase,getServerUser} from '../../../lib/supabase-server';
import {requireTalent} from '../../../lib/talent/server/authz';
import {operationsEnabled} from '../../../lib/talent/operations/workspace';
import {localeContext} from '../../../lib/localization/server';
import {operationsCopy} from '../../../lib/talent/operations/copy';
export default async function OrganizationsPage(){
 if(!operationsEnabled())notFound();
 const {data:{user}}=await getServerUser();if(!user)notFound();
 const db=await createServerSupabase(),{locale}=await localeContext(),t=operationsCopy(locale);
 const {data,error}=await db.from('organization_memberships').select('organization_id').eq('user_id',user.id).eq('active',true).limit(100);
 if(error)throw Error('TALENT_UNAVAILABLE');
 const allowed=await Promise.all((data??[]).map(async m=>{try{await requireTalent(m.organization_id,'vacancies.read','talent.pipeline');return m.organization_id as string;}catch{return null;}}));
 const ids=allowed.filter((id):id is string=>id!==null);
 const names=ids.length?await db.from('organizations').select('id,name').in('id',ids):{data:[],error:null};
 if(names.error)throw Error('TALENT_UNAVAILABLE');
 return <main className="wrap"><h1>{t.title}</h1><h2>{t.workspace}</h2><ul>{ids.map(id=><li key={id}><Link prefetch={false} href={'/talent/operaciones/'+id}>{names.data?.find(n=>n.id===id)?.name??t.workspace}</Link></li>)}</ul>{!ids.length&&<p>{t.empty}</p>}</main>;
}
