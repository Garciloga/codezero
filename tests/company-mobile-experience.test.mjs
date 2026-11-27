import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const migration=()=>read('supabase/migrations/20261105081000_company_mobile_experience.sql');

test('tenant choice defaults to CLASSIC and never becomes a commercial entitlement',()=>{
 const src=read('lib/company-mobile-experience.ts');
 assert.match(src,/return value==='pocket'\?'pocket':'classic'/);
 assert.match(src,/if\(!organizationId\)return 'pocket'/);
 assert.match(src,/if\(!isUuid\(organizationId\)\)return 'classic'/);
 assert.match(src,/if\(error\)return 'classic'/);
 assert.match(src,/organization_mobile_experience/);
 assert.doesNotMatch(src,/has_module_access|createAdminSupabase|stripe|update\(|insert\(/);
 const sql=migration();
 assert.match(sql,/experience text not null default 'classic'/);
 assert.match(sql,/check \(experience in \('classic','pocket'\)\)/);
 assert.match(sql,/organization_id uuid primary key references public.organizations\(id\) on delete cascade/);
});

test('RLS allows only active members to read, only owner/admin to insert and update',()=>{
 const sql=migration();
 assert.match(sql,/alter table public.organization_mobile_experience enable row level security/);
 assert.match(sql,/revoke all on table public.organization_mobile_experience from anon, authenticated/);
 assert.match(sql,/grant select, insert, update on table public.organization_mobile_experience to authenticated/);
 assert.match(sql,/for select to authenticated/);
 assert.match(sql,/m.user_id=\(select auth.uid\(\)\) and m.active=true/);
 assert.match(sql,/p.id=\(select auth.uid\(\)\) and p.status='active'/);
 assert.match(sql,/for insert to authenticated/);
 assert.match(sql,/for update to authenticated/);
 assert.match(sql,/m.role in \('owner','admin'\)/);
 assert.match(sql,/updated_by=\(select auth.uid\(\)\)/);
 assert.doesNotMatch(sql,/grant.*delete|for delete to authenticated/);
});

test('mode change audit is append-only and cannot move preferences across companies',()=>{
 const sql=migration();
 assert.match(sql,/organization_mobile_experience_audit \(/);
 assert.match(sql,/organization_mobile_experience_audit enable row level security/);
 assert.match(sql,/revoke all on table public.organization_mobile_experience_audit from anon, authenticated/);
 assert.match(sql,/grant select on table public.organization_mobile_experience_audit to authenticated/);
 assert.match(sql,/before insert or update on public.organization_mobile_experience/);
 assert.match(sql,/new.organization_id is distinct from old.organization_id/);
 assert.match(sql,/COMPANY_SCOPE_IMMUTABLE/);
 assert.match(sql,/new.experience is distinct from old.experience/);
 assert.match(sql,/security definer set search_path=''/);
 assert.doesNotMatch(sql,/grant insert on table public.organization_mobile_experience_audit to authenticated/);
});

test('API uses exact tenant context, CSRF, bounded form, rate limit and authenticated RLS write',()=>{
 const src=read('app/api/company/mobile-experience/route.ts');
 assert.match(src,/trustedWorkspaceMutation\(req,process.env.NEXT_PUBLIC_APP_URL\)/);
 assert.match(src,/boundedForm\(req,2500\)/);
 assert.match(src,/companyContext\(org\)/);
 assert.match(src,/!ctx.manager\|\|ctx.profile.status!=='active'/);
 assert.match(src,/consumeRateLimit/);
 assert.match(src,/ctx.supabase.from\('organization_mobile_experience'\).upsert/);
 assert.match(src,/updated_by:ctx.user.id/);
 assert.match(src,/onConflict:'organization_id'/);
 assert.match(src,/return_to'\)==='profile'/);
 assert.match(src,/new URL\(returnTo==='profile'\?'\/profile'/);
 assert.doesNotMatch(src,/createAdminSupabase|redirect\(String\(form|get\('redirect'\)|user_metadata|service_role/);
});

test('profile and enterprise settings show the same control only to a company owner/admin',()=>{
 const profile=read('app/profile/page.tsx');
 const settings=read('app/teams/[organizationId]/settings/page.tsx');
 const component=read('app/components/enterprise/company-mobile-mode-setting.tsx');
 assert.match(profile,/\["owner","admin"\].includes\(org.role\)/);
 assert.match(profile,/readCompanyMobileExperience\(supabase,org.organization_id\)/);
 assert.match(profile,/returnTo="profile"/);
 assert.match(settings,/session.manager&&<div id="experiencia-movil"/);
 assert.match(settings,/readCompanyMobileExperience\(session.supabase,org\)/);
 // Rediseño fase 3: RadioGroup de app/ui publica el mismo campo experience con ambos valores.
 assert.match(component,/<RadioGroup[^>]*name="experience"[^>]*isRequired/);
 assert.match(component,/id: 'classic'/);
 assert.match(component,/id: 'pocket'/);
 assert.match(component,/name="organization_id"/);
 assert.match(component,/type="submit">Guardar experiencia móvil/);
 assert.match(component,/Pocket obligatorio para empleados/);
 assert.match(component,/No modifica permisos, licencias, datos ni cobros/);
});

test('selected company controls only MOBILE nav; individual account unaffected and global pause still wins',()=>{
 const layout=read('app/layout.tsx');
 const nav=read('app/components/mobile-tabs.tsx');
 const css=read('app/inicio/pocket-entry.module.css');
 assert.match(layout,/readCompanyMobileExperience\(supabase,selectedPerfOrg\)/);
 assert.match(layout,/!mobileToolboxPaused\(\)&&mobileExperience==='pocket'/);
 assert.match(layout,/data-mobile-experience=\{pocketEnabled\?"pocket":"classic"\}/);
 assert.match(layout,/mobileCenterEnabled=\{pocketEnabled\}/);
 assert.match(nav,/const personal=mobileCenterEnabled\?\[/);
 assert.match(nav,/href:"\/mobile\/jornada"/);
 assert.match(nav,/href:"\/mobile\/modulos"/);
 assert.match(read('app/mobile/pocket-modules.tsx'),/href:"\/mobile\/decisiones"/);
 assert.match(read('app/mobile/pocket-modules.tsx'),/href:"\/mobile\/progreso"/);
 assert.match(nav,/href:routeHref/);
 assert.match(css,/html\[data-mobile-experience="classic"\]/);
});
