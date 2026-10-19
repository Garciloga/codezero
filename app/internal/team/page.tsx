import {notFound} from 'next/navigation';
import {internalCenterEnabled} from '../../../lib/internal-feature';
import {redirect} from 'next/navigation';
import {createAdminSupabase,requireOwner} from '../../../lib/admin';
import {getServerUser} from '../../../lib/supabase-server';
import {INTERNAL_ROLES,PERMISSIONS} from '../../../lib/internal-access';
import {localeContext} from '../../../lib/localization/server';
import {internalCopy} from '../../../lib/localization/internal';
export default async function InternalTeam(){
 if(!internalCenterEnabled())notFound();
 const {data:{user}}=await getServerUser();if(!user)redirect('/login');
 try{await requireOwner(user.id)}catch{redirect('/internal')}
 const t=internalCopy((await localeContext()).locale);
 const roleNames:Record<keyof typeof INTERNAL_ROLES,string>={
 general_admin:t.general_admin,finance:t.financeRole,support:t.supportRole,
 customer_success:t.csRole,sales:t.salesRole,marketing:t.marketingRole,
 academic:t.academicRole,engineering:t.engineeringRole,security:t.securityRole
 };
 const db=createAdminSupabase();
 const [staffResult,usersResult,overridesResult,extraRolesResult]=await Promise.all([
 db.from('platform_staff').select('user_id,role_key,active').limit(200),
 db.from('profiles').select('id,full_name,email,role').is('deleted_at',null).limit(200),
 db.from('platform_permission_overrides').select('user_id,permission_key,effect').limit(500),
 db.from('platform_staff_role_grants').select('user_id,role_key').limit(500)
 ]);
 // A partial administrator response must never look like an empty, editable roster.
 // Do not render mutation forms unless every source has loaded successfully.
 if([staffResult,usersResult,overridesResult,extraRolesResult].some(result=>result.error||!result.data))
   return <main className="wrap"><h1>{t.teamTitle}</h1>
     <p className="card" role="alert">{t.loadError}</p>
     <a className="btn secondary" href="/internal/team">{t.retry}</a>
   </main>;
 const staff=staffResult.data,users=usersResult.data,overrides=overridesResult.data,extraRoles=extraRolesResult.data;
 const names=new Map(users.map(p=>[p.id,(p.full_name?.trim()?p.full_name.trim()+' · ':'')+(p.email||p.id)]));
 return <main className="wrap">
 <div className="nav"><div><span className="pill">{t.ownerOnly}</span><h1>{t.teamTitle}</h1><p className="muted">{t.teamIntro}</p></div><a href="/internal" className="btn secondary">{t.center}</a></div>
 <section className="card"><h2>{t.inviteTitle}</h2><form method="post" action="/api/internal/staff" style={{display:'grid',gap:12,maxWidth:540}}>
 <input type="hidden" name="action" value="invite"/><label>{t.fullName}<input name="full_name" required minLength={2} maxLength={100}/></label><label>{t.email}<input name="email" required type="email"/></label>
 <label>{t.role}<select name="role_key">{Object.keys(INTERNAL_ROLES).map(key=><option key={key} value={key}>{roleNames[key as keyof typeof INTERNAL_ROLES]}</option>)}</select></label><button className="btn">{t.inviteAction}</button>
 </form></section>
 <section className="card"><h2>{t.teamStaff}</h2>{(staff??[]).map(s=><article className="admin-user" key={s.user_id}>
 <div><b>{names.get(s.user_id)||s.user_id}</b><p className="muted">{s.active?t.active:t.revoked} · {s.role_key}</p></div>
 <form method="post" action="/api/internal/staff"><input type="hidden" name="action" value="role"/><input type="hidden" name="user_id" value={s.user_id}/><select name="role_key" defaultValue={s.role_key}>{Object.keys(INTERNAL_ROLES).map(key=><option value={key} key={key}>{roleNames[key as keyof typeof INTERNAL_ROLES]}</option>)}</select><button className="btn secondary">{s.active?t.saveRole:t.saveReactivate}</button></form>
 {s.active&&<details className="ops-revoke-confirm">
 <summary>{t.revoke} · {names.get(s.user_id)||s.user_id}</summary>
 <p className="muted">{t.revokeWarning}</p>
 <form method="post" action="/api/internal/staff">
   <input type="hidden" name="action" value="revoke"/>
   <input type="hidden" name="user_id" value={s.user_id}/>
   <button type="submit" className="btn secondary">{t.confirmRevoke}</button>
 </form>
 </details>}
 </article>)}{!staff?.length&&<p>{t.noStaff}</p>}</section>
 <section className="card"><h2>{t.extraRoles}</h2><p>{t.roleExplain}</p>
 <form method="post" action="/api/internal/staff" style={{display:'grid',gap:12,maxWidth:600}}>
 <input type="hidden" name="action" value="grant_role"/>
 <label>{t.user}<select name="user_id">{(staff??[]).filter(m=>m.active).map(m=><option key={m.user_id} value={m.user_id}>{names.get(m.user_id)||m.user_id}</option>)}</select></label>
 <label>{t.role}<select name="role_key">{Object.keys(INTERNAL_ROLES).map(key=><option value={key} key={key}>{roleNames[key as keyof typeof INTERNAL_ROLES]}</option>)}</select></label>
 <button className="btn">{t.addRole}</button></form>
 {(extraRoles??[]).map(g=><form key={g.user_id+g.role_key} method="post" action="/api/internal/staff" style={{display:'flex',gap:12,flexWrap:'wrap'}}>
 <input type="hidden" name="action" value="revoke_role"/><input type="hidden" name="user_id" value={g.user_id}/><input type="hidden" name="role_key" value={g.role_key}/>
 <span>{names.get(g.user_id)||g.user_id} · {roleNames[g.role_key as keyof typeof INTERNAL_ROLES]||g.role_key}</span><button className="btn secondary">{t.removeRole}</button></form>)}
 </section>
 <section className="card"><h2>{t.overrideTitle}</h2><p>{t.overrideIntro}</p>
 <form method="post" action="/api/internal/staff" style={{display:'grid',gap:12,maxWidth:600}}><input type="hidden" name="action" value="permission"/>
 <label>{t.user}<select name="user_id">{(users??[]).filter(p=>p.role!=='owner').map(p=><option value={p.id} key={p.id}>{p.email}</option>)}</select></label>
 <label>{t.permission}<select name="permission_key">{PERMISSIONS.map(p=><option value={p} key={p}>{p}</option>)}</select></label>
 <label>{t.apply}<select name="effect"><option value="allow">{t.allow}</option><option value="deny">{t.deny}</option><option value="inherit">{t.inherit}</option></select></label><button className="btn">{t.savePermission}</button>
 </form><h3>{t.overrideList}</h3>{(overrides??[]).map((p,i)=><p className="muted" key={i}>{names.get(p.user_id)||p.user_id} · {p.permission_key} → {p.effect}</p>)}
 <p className="muted">{t.limitedUsers}</p></section>
 </main>;
}
