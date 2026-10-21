import {notFound} from 'next/navigation';
import {internalCenterEnabled} from '../../lib/internal-feature';
import {redirect} from 'next/navigation';
import {getServerUser} from '../../lib/supabase-server';
import {getInternalAccess} from '../../lib/internal-access';
import {localeContext} from '../../lib/localization/server';
import {internalCopy} from '../../lib/localization/internal';
import {launchCopy} from '../../lib/localization/launch';
export default async function InternalHome(){
 if(!internalCenterEnabled())notFound();
 const {data:{user}}=await getServerUser();if(!user)redirect('/login');
 const access=await getInternalAccess(user.id);if(!access.staff)redirect('/dashboard');
 const locale=(await localeContext()).locale;
 const t=internalCopy(locale),launch=launchCopy(locale);
 const cards=[
  {permission:'finance.view',href:'/internal/finance',title:t.financeModule,detail:t.financeDesc},
  {permission:'staff.view',href:'/internal/team',title:t.teamModule,detail:t.teamDesc},
  {permission:'support.view',href:'',title:t.supportModule,detail:t.supportDesc},
  {permission:'cs.view',href:'',title:t.csModule,detail:t.modulePending},
  {permission:'sales.view',href:'',title:t.salesModule,detail:t.modulePending},
  {permission:'marketing.view',href:'',title:t.marketingModule,detail:t.modulePending},
  {permission:'academic.view',href:'',title:t.academicModule,detail:t.modulePending},
  {permission:'engineering.view',href:'/internal/launch',title:launch.module,detail:launch.moduleDesc},
  {permission:'engineering.view',href:'',title:t.engineeringModule,detail:t.modulePending},
  {permission:'security.audit',href:'',title:t.auditModule,detail:t.modulePending}
 ] as const;
 return <main className="wrap"><div className="nav"><div><span className="pill">{t.internal}</span><h1>{t.center}</h1><p className="muted">{t.homeIntro}</p></div><a className="btn secondary" href="/dashboard">{t.myAccount}</a></div>
 <section className="grid grid3">{cards.filter(c=>access.permissions.has(c.permission)).map(c=><article className="card" key={c.title}><h2>{c.title}</h2><p>{c.detail}</p>{c.href&&(c.href!=='/internal/team'||access.owner)?<a className="btn secondary" href={c.href}>{t.open}</a>:<p className="muted">{t.soon}</p>}</article>)}</section>
 {access.owner&&<p className="muted">{t.ownerNote}</p>}
 </main>;
}
