import {notFound} from 'next/navigation';
import {internalCenterEnabled} from '../../../lib/internal-feature';
import {redirect} from 'next/navigation';
import {createAdminSupabase,requireOwner} from '../../../lib/admin';
import {getServerUser} from '../../../lib/supabase-server';
import {INTERNAL_ROLES,PERMISSIONS} from '../../../lib/internal-access';
import {localeContext} from '../../../lib/localization/server';
import {internalCopy} from '../../../lib/localization/internal';
import {parseStaffPage,staffPageWindow,STAFF_PAGE_SIZE} from '../../../lib/internal-staff-pagination.mjs';
import {completeStaffScope,editableStaffOnPage} from '../../../lib/internal-staff-scope.mjs';
import { Button, Select, TextField } from "../../ui";
export default async function InternalTeam({searchParams}:{searchParams:Promise<{page?:string;updated?:string}>}){
 if(!internalCenterEnabled())notFound();
 const {data:{user}}=await getServerUser();if(!user)redirect('/login');
 try{await requireOwner(user.id)}catch{redirect('/internal')}
 const t=internalCopy((await localeContext()).locale);
 const roleNames:Record<keyof typeof INTERNAL_ROLES,string>={
 general_admin:t.general_admin,finance:t.financeRole,support:t.supportRole,
 customer_success:t.csRole,sales:t.salesRole,marketing:t.marketingRole,
 academic:t.academicRole,engineering:t.engineeringRole,security:t.securityRole
 };
 const params=await searchParams;
 const requestedPage=parseStaffPage(params.page);
 const db=createAdminSupabase();
 const unavailable=<main className="wrap"><h1>{t.teamTitle}</h1>
   <p className="card" role="alert">{t.loadError}</p>
   <a className="btn secondary" href="/internal/team">{t.retry}</a>
 </main>;
 // Resolve total first so invalid/out-of-range pages never hit a 416 from a stale range.
 const countResult=await db.from('platform_staff').select('user_id',{count:'exact',head:true});
 if(countResult.error||!Number.isSafeInteger(countResult.count)||countResult.count===null||countResult.count<0)return unavailable;
 const pager=staffPageWindow(requestedPage,countResult.count);
 if(pager.page!==requestedPage)redirect('/internal/team?page='+pager.page);
 const staffResult=await db.from('platform_staff')
   .select('user_id,role_key,active')
   .order('user_id',{ascending:true})
   .range(pager.offset,pager.offset+STAFF_PAGE_SIZE-1);
 if(staffResult.error||!staffResult.data)return unavailable;
 const staff=staffResult.data;
 if(staff.length!==Math.max(0,pager.last-pager.first+1))return unavailable;
 const staffIds=staff.map(s=>s.user_id);
 const [usersResult,overridesResult,extraRolesResult]=await Promise.all([
   staffIds.length
     ? db.from('profiles').select('id,full_name,email,role,deleted_at').in('id',staffIds)
     : Promise.resolve({data:[] as {id:string;full_name:string|null;email:string|null;role:string;deleted_at:string|null}[],error:null}),
   staffIds.length
     ? db.from('platform_permission_overrides').select('user_id,permission_key,effect').in('user_id',staffIds)
     : Promise.resolve({data:[] as {user_id:string;permission_key:string;effect:string}[],error:null}),
   staffIds.length
     ? db.from('platform_staff_role_grants').select('user_id,role_key').in('user_id',staffIds)
     : Promise.resolve({data:[] as {user_id:string;role_key:string}[],error:null})
 ]);
 if([usersResult,overridesResult,extraRolesResult].some(result=>result.error||!result.data))return unavailable;
 const users=usersResult.data!,overrides=overridesResult.data!,extraRoles=extraRolesResult.data!;
 // Missing profile data means the administrator must not change an ambiguous identity.
 if(!completeStaffScope(staff,users))return unavailable;
 const names=new Map(users.map(p=>[p.id,(p.full_name?.trim()?p.full_name.trim()+' · ':'')+(p.email||p.id)]));
 const activeStaff=editableStaffOnPage(staff,users);
 const permissionTargets=users.filter(p=>p.role!=='owner'&&activeStaff.some(s=>s.user_id===p.id));
 return <main className="wrap">
 <div className="nav"><div><header className="gx-heading"><p className="gx-eyebrow">{t.ownerOnly}</p><h1>{t.teamTitle}</h1></header><p className="muted">{t.teamIntro}</p></div><a href="/internal" className="btn secondary">{t.center}</a></div>
 {params.updated==='1'&&<p role="status" className="card">{t.updatedMessage}</p>}
 <section className="card"><h2>{t.inviteTitle}</h2><form method="post" action="/api/internal/staff" style={{display:'grid',gap:12,maxWidth:540}}>
 <input type="hidden" name="action" value="invite"/><TextField label={t.fullName} name="full_name" maxLength={100} minLength={2} isRequired /><TextField label={t.email} name="email" isRequired type="email" />
 <Select label={t.role} name="role_key" options={[...Object.keys(INTERNAL_ROLES).map((key) => ({ id: String(key), label: String(roleNames[key as keyof typeof INTERNAL_ROLES]) }))]} /><Button type="submit">{t.inviteAction}</Button>
 </form></section>
 <section className="card"><h2>{t.teamStaff}</h2>
 <p className="muted">{t.staffRange} {pager.first}–{pager.last} / {countResult.count}</p>
 {(staff??[]).map(s=><article className="admin-user" key={s.user_id}>
 <div><b>{names.get(s.user_id)||s.user_id}</b><p className="muted">{s.active?t.active:t.revoked} · {s.role_key}</p></div>
 <form method="post" action="/api/internal/staff"><input type="hidden" name="action" value="role"/><input type="hidden" name="user_id" value={s.user_id}/><label>{t.role}<select name="role_key" defaultValue={s.role_key}>{Object.keys(INTERNAL_ROLES).map(key=><option value={key} key={key}>{roleNames[key as keyof typeof INTERNAL_ROLES]}</option>)}</select></label><Button variant="secondary" type="submit">{s.active?t.saveRole:t.saveReactivate}</Button></form>
 {s.active&&<details className="ops-revoke-confirm">
 <summary>{t.revoke} · {names.get(s.user_id)||s.user_id}</summary>
 <p className="muted">{t.revokeWarning}</p>
 <form method="post" action="/api/internal/staff">
   <input type="hidden" name="action" value="revoke"/>
   <input type="hidden" name="user_id" value={s.user_id}/>
   <Button variant="secondary" type="submit">{t.confirmRevoke}</Button>
 </form>
 </details>}
 </article>)}{!staff?.length&&<p>{t.noStaff}</p>}
 <nav aria-label={t.paginationLabel} style={{display:'flex',gap:12,alignItems:'center',flexWrap:'wrap'}}>
   {pager.hasPrevious&&<a className="btn secondary" href={`/internal/team?page=${pager.page-1}`}>{t.previousPage}</a>}
   <span>{t.pageLabel} {pager.page} / {pager.pages}</span>
   {pager.hasNext&&<a className="btn secondary" href={`/internal/team?page=${pager.page+1}`}>{t.nextPage}</a>}
 </nav></section>
 <section className="card"><h2>{t.extraRoles}</h2><p>{t.roleExplain}</p>
 {activeStaff.length>0 ? <form method="post" action="/api/internal/staff" style={{display:'grid',gap:12,maxWidth:600}}>
 <input type="hidden" name="action" value="grant_role"/>
 <Select label={t.user} name="user_id" options={[...activeStaff.map((m) => ({ id: String(m.user_id), label: String(names.get(m.user_id)||m.user_id) }))]} />
 <label>{t.role}<select name="role_key">{Object.keys(INTERNAL_ROLES).map(key=><option value={key} key={key}>{roleNames[key as keyof typeof INTERNAL_ROLES]}</option>)}</select></label>
 <Button type="submit">{t.addRole}</Button></form> : <p className="muted">{t.noActiveStaffOnPage}</p>}
 {(extraRoles??[]).map(g=><form key={g.user_id+g.role_key} method="post" action="/api/internal/staff" style={{display:'flex',gap:12,flexWrap:'wrap'}}>
 <input type="hidden" name="action" value="revoke_role"/><input type="hidden" name="user_id" value={g.user_id}/><input type="hidden" name="role_key" value={g.role_key}/>
 <span>{names.get(g.user_id)||g.user_id} · {roleNames[g.role_key as keyof typeof INTERNAL_ROLES]||g.role_key}</span><Button variant="secondary" type="submit">{t.removeRole}</Button></form>)}
 </section>
 <section className="card"><h2>{t.overrideTitle}</h2><p>{t.overrideIntro}</p>
 {permissionTargets.length>0 ? <form method="post" action="/api/internal/staff" style={{display:'grid',gap:12,maxWidth:600}}><input type="hidden" name="action" value="permission"/>
 <label>{t.user}<select name="user_id">{permissionTargets.map(p=><option value={p.id} key={p.id}>{names.get(p.id)}</option>)}</select></label>
 <label>{t.permission}<select name="permission_key">{PERMISSIONS.map(p=><option value={p} key={p}>{p}</option>)}</select></label>
 <label>{t.apply}<select name="effect"><option value="allow">{t.allow}</option><option value="deny">{t.deny}</option><option value="inherit">{t.inherit}</option></select></label><Button type="submit">{t.savePermission}</Button>
 </form> : <p className="muted">{t.noActiveStaffOnPage}</p>}<h3>{t.overrideList}</h3>{(overrides??[]).map((p,i)=><p className="muted" key={i}>{names.get(p.user_id)||p.user_id} · {p.permission_key} → {p.effect}</p>)}
 <p className="muted">{t.scopedStaffInfo}</p></section>
 </main>;
}
