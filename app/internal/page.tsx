import {notFound} from 'next/navigation';
import {internalCenterEnabled} from '../../lib/internal-feature';
import {redirect} from 'next/navigation';
import {getServerUser} from '../../lib/supabase-server';
import {getInternalAccess} from '../../lib/internal-access';
import {localeContext} from '../../lib/localization/server';
import {internalCopy} from '../../lib/localization/internal';
export default async function InternalHome(){
 if(!internalCenterEnabled())notFound();
 const {data:{user}}=await getServerUser();if(!user)redirect('/login');
 const access=await getInternalAccess(user.id);if(!access.staff)redirect('/dashboard');
 const t=internalCopy((await localeContext()).locale);
 const cards=[
  {permission:'finance.view',href:'/internal/finance',title:t.financeModule,detail:t.financeDesc},
  {permission:'staff.view',href:'/internal/team',title:t.teamModule,detail:t.teamDesc},
  {permission:'support.view',href:'/internal/support',title:t.supportModule,detail:t.supportDesc},
  {permission:'cs.view',href:'/internal/cs',title:t.csModule,detail:t.csDesc},
  {permission:'sales.view',href:'/internal/sales',title:t.salesModule,detail:t.salesDesc},
  {permission:'marketing.view',href:'/internal/marketing',title:t.marketingModule,detail:t.marketingDesc},
  {permission:'academic.view',href:process.env.GARCILOGA_COURSE_EDITOR==='1'?'/internal/academic/courses':'',title:t.academicModule,detail:process.env.GARCILOGA_COURSE_EDITOR==='1'?t.academicDesc:t.modulePending},
  {permission:'engineering.view',href:'/internal/operations',title:t.engineeringModule,detail:t.engineeringDesc},
  {permission:'security.audit',href:'/internal/audit',title:t.auditModule,detail:t.auditDesc}
 ] as const;
 return <main className="wrap"><div className="nav"><div><span className="pill">{t.internal}</span><h1>{t.center}</h1><p className="muted">{t.homeIntro}</p></div><a className="btn secondary" href="/dashboard">{t.myAccount}</a></div>
 {access.owner&&<section className="card"><h2>{t.commandCenter}</h2><p>{t.commandCenterDesc}</p><a className="btn" href="/internal/command-center">{t.openCommandCenter}</a></section>}
 <section className="grid grid3">{cards.filter(c=>access.permissions.has(c.permission)).map(c=><article className="card" key={c.title}><h2>{c.title}</h2><p>{c.detail}</p>{c.href&&(c.href!=='/internal/team'||access.owner)?<a className="btn secondary" href={c.href}>{t.open}</a>:<p className="muted">{t.soon}</p>}</article>)}</section>
 {access.owner&&<p className="muted">{t.ownerNote}</p>}
 </main>;
}
