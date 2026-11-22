"use client";
import {activeDestination,orbitItemIcon} from "../../lib/orbit-navigation";
import {availableWorkspaces,navigationForWorkspace,permittedWorkspace,workspaceFromRoute,publicTalentRoute,workspaceOrganizationFromRoute,type WorkspaceId} from "../../lib/navigation-workspaces";
import WorkspaceSwitcher from "./workspace-switcher";
import {IntroMobileMenu} from "./intro-guides";
import PublicHeader from "./public-header";
import { WorkspaceSurfaceProvider } from "./workspace-surface";
import {useLanguage} from "./localization/provider";
import {OrbitModule} from "./orbit-navigation";
import FocusModeToggle from "./focus-mode-toggle";
import { FOCUS_MODE_STORAGE_KEY, focusModeAvailable } from "../../lib/focus-mode.mjs";
import AnimatedBrand from "./animated-brand";
import {composeLayout,layoutRoleFor,orderHomeLinks,toSuiteGroups,type LayoutContext} from "../../lib/plan-layout-composer";
import AdaptiveContextBar from "./adaptive-context-bar";
import type {PlanLayoutServerContext} from "../../lib/plan-layout-context";
import PocketEmployeeShell from "./pocket-employee-shell";

import {LATEST_RELEASE} from "../../lib/release-notes";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ORGANIZATION_ROLES,
  type OrganizationRole,
} from "../../lib/organization-metrics";
import LineIcon from "./line-icon";
import LocalizedContent from "./localization/client";
import ProfileAvatar from "./profile-avatar";
import NotificationBell from './notification-bell';
import PageMotion from './page-motion';
import LanguageSelector from "./localization/language-selector";
import MobileTabs from "./mobile-tabs";
import SignOutButton from "./signout-button";
import NavigationSearch from "./navigation-search";
import OnboardingNavigation from "./onboarding-navigation";
const publicHeaderPaths = ["/descargas", "/buscar-trabajo", "/", "/about", "/pricing", "/roadmap", "/login", "/terms", "/privacy", "/refunds", "/contact", "/experience-preview", "/practice-preview", "/modular-preview", "/companies", "/help", "/news", "/como-funciona", "/programas", "/ruta", "/diagnostico"];
// Routes that already render <PublicHeader/> (app/(public) plus standalone public pages).
// The shell must not add a second language selector there: it duplicated the
// control and its id="codezero-language" on /planes, /soluciones, /faq, etc.
const publicHeaderSections = ["/buscar-trabajo", "/como-funciona", "/companies", "/confianza", "/contact", "/demo", "/descargas", "/diagnostico", "/experience-preview", "/experiencia", "/garciloga-talent", "/login", "/modular-preview", "/overview", "/planes", "/posiciones", "/practice-preview", "/pricing", "/privacy", "/productos", "/programas", "/refunds", "/roadmap", "/ruta", "/social", "/soluciones", "/talento", "/terms", "/about", "/faq", "/news", "/guides/companies", "/guias"];
const rendersPublicHeader = (path: string) => publicHeaderPaths.includes(path) || publicHeaderSections.some((p) => path === p || path.startsWith(p + "/"));
type Organization = {
  organization_id: string;
  name: string;
  role: OrganizationRole;
  job_title: string | null;
  can_invite?: boolean;can_view_teams?:boolean;logo_version?:string|null;cover_version?:string|null;
};
const publicPaths = [
  "/buscar-trabajo",
  "/como-funciona",
  "/programas",
  "/ruta",
  "/diagnostico",
  "/",
  "/pricing",
  "/roadmap",
  "/descargas",
  "/login",
  "/terms",
  "/privacy",
  "/refunds",
  "/contact",
  "/faq",
  "/news",
  "/about",
  "/reset-password",
  "/experience-preview",
  "/practice-preview",
  "/modular-preview",
  "/companies",
  "/verify",
  "/guias",
];
const MOBILE_SHELL_QUERY = "(max-width:900px), ((pointer:coarse) and (hover:none) and (max-width:1250px))";
export default function VivoShell({
  children,
  announcements,
  newsRead=null,
  name,
  plan,
  organizations,
  selected,
  authenticated,
  roleTrainingActive=false,
  academyLinks={workshops:false,courses:false,courseAssignments:false,playbooks:false,league:false,ecosystem:false},
  prismaActive=false,
  prismaExperienceActive=false,
  prismaAcademyActive=false,
  growthAdvancedActive=false,
  talentActive=false,
  performanceActive=false,
  timeTrackingActive=false,
  mobileCenterEnabled=false,
  pocketEmployeeOnly=false,
  avatarVersion,
  userId,
  operatorRole,
  adaptiveNavigation=false,
  planContext=null,
  screeningActive=false,
}: {
  children: ReactNode;
  announcements?: ReactNode;
  newsRead?:string|null;
  name: string;
  plan: string;
  organizations: Organization[];
  selected: string | null;
  authenticated: boolean;
  roleTrainingActive?:boolean;
  academyLinks?:{workshops:boolean;courses:boolean;courseAssignments?:boolean;playbooks?:boolean;league?:boolean;ecosystem?:boolean};
  prismaActive?:boolean;
  prismaExperienceActive?:boolean;
  prismaAcademyActive?:boolean;
  growthAdvancedActive?:boolean;
  talentActive?:boolean;
  performanceActive?:boolean;
  timeTrackingActive?:boolean;
  mobileCenterEnabled?:boolean;
  pocketEmployeeOnly?:boolean;
  avatarVersion?:string|null;
  userId?:string;
  operatorRole?:string;
  /** Server flag GARCILOGA_ADAPTIVE_NAV. Off by default: menu stays exactly as today. */
  adaptiveNavigation?:boolean;
  /** Server-read (RLS) plan context for the selected organization; null = keep legacy rights. */
  planContext?:PlanLayoutServerContext|null;
  /** Verified Screening entitlement and release flag; navigation is only presentation. */
  screeningActive?:boolean;
}) {
  const path = usePathname();
  const {locale}=useLanguage();
  const [preferredSpace,setPreferredSpace]=useState<WorkspaceId>('personal');
  // Hooks run before public-page early return; never conditionally read persisted workspace.
  useEffect(()=>{
    const directOrg=workspaceOrganizationFromRoute(path);
    const activeOrg=organizations.find(o=>o.organization_id===(directOrg??selected))??organizations[0]??null;
    const options=availableWorkspaces({organizationId:activeOrg?.organization_id??null,
      role:activeOrg?.role??null,canViewTeams:Boolean(activeOrg?.can_view_teams),operatorRole:operatorRole??null});
    const key='garciloga.workspace.navigation.v1:'+(userId??'session')+':'+(activeOrg?.organization_id??'personal');
    let saved:WorkspaceId|null=null;
    try{const value=localStorage.getItem(key);if(value==='personal'||value==='team'||value==='company'||value==='platform')saved=value;}catch{}
    const requested=workspaceFromRoute(path,window.location.search);
    setPreferredSpace(permittedWorkspace(requested??saved,options));
  },[path,selected,userId,operatorRole,organizations]);

  const [read,setRead]=useState(newsRead);
  useEffect(()=>setRead(newsRead),[userId,newsRead]);
  useEffect(()=>{if(path==='/news'&&read!==LATEST_RELEASE){fetch('/api/news/read',{method:'POST'}).then(r=>{if(r.ok)setRead(LATEST_RELEASE);}).catch(()=>{});}},[path,read]);
  const [desktopCompact, setDesktopCompact] = useState(false);
  useEffect(() => {
    try { setDesktopCompact(window.localStorage.getItem("garciloga.sidebar.compact.v1") === "1"); }
    catch { /* Private browsing must not break navigation. */ }
  }, []);
  const toggleDesktopMenu = () => {
    const next = !desktopCompact;
    setDesktopCompact(next);
    try { window.localStorage.setItem("garciloga.sidebar.compact.v1", next ? "1" : "0"); }
    catch { /* The preference remains usable for this session. */ }
  };
  const [focusMode, setFocusMode] = useState(false);
  useEffect(() => {
    try { setFocusMode(window.localStorage.getItem(FOCUS_MODE_STORAGE_KEY) === "1"); }
    catch { /* Private browsing must not break navigation. */ }
  }, []);
  const toggleFocusMode = () => {
    const next = !focusMode;
    setFocusMode(next);
    try { window.localStorage.setItem(FOCUS_MODE_STORAGE_KEY, next ? "1" : "0"); }
    catch { /* The preference remains usable for this session. */ }
  };
  const focusAvailable = focusModeAvailable(path);
  const focusActive = focusAvailable && focusMode;
  useEffect(() => {
    if (!focusActive) return;
    const exit = (event: KeyboardEvent) => { if (event.key === "Escape") toggleFocusMode(); };
    document.addEventListener("keydown", exit);
    return () => document.removeEventListener("keydown", exit);
  });
  const [compactHeader,setCompactHeader]=useState(false);
  useEffect(()=>{
    let frame=0;
    const onScroll=()=>{if(!frame)frame=requestAnimationFrame(()=>{setCompactHeader(window.scrollY>64);frame=0;});};
    onScroll();window.addEventListener("scroll",onScroll,{passive:true});
    return ()=>{window.removeEventListener("scroll",onScroll);cancelAnimationFrame(frame);};
  },[]);
  const menu = useRef<HTMLDetailsElement>(null);
  const menuNavigationFromPath = useRef<string | null>(null);
  // Wait for route commit before moving focus out of mobile navigation.
  useEffect(() => {
    if (menuNavigationFromPath.current !== null && menuNavigationFromPath.current !== path) {
      menuNavigationFromPath.current = null;
      document.getElementById("main-content")?.focus({preventScroll:true});
    }
  }, [path]);
  useEffect(() => {
    const media = matchMedia(MOBILE_SHELL_QUERY);
    const apply = () => {
      if (menu.current) {
        menu.current.open = !media.matches;
        menu.current.dataset.navigationReady = "true";
      }
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [path]);
  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      if (matchMedia(MOBILE_SHELL_QUERY).matches && menu.current?.open &&
          !menu.current.contains(event.target as Node)) {
        // Do not strand keyboard/screen-reader focus inside a collapsed panel.
        const focusWasInside = menu.current.contains(document.activeElement);
        menu.current.open = false;
        if (focusWasInside) menu.current.querySelector("summary")?.focus({preventScroll:true});
      }
    };
    document.addEventListener("pointerdown", closeOutside, { passive: true });
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, []);
  if(publicTalentRoute(path))return <div className="public-site"><PublicHeader authenticated={authenticated}/><div id="main-content" tabIndex={-1}>{children}</div></div>;
  if (
    publicPaths.some(
      (p) => path === p || ((p === "/verify" || p === "/guias") && path.startsWith(p + "/")),
    ) ||
    path.startsWith("/auth/") || path.startsWith('/portfolio/share/') || !authenticated
  )
    return (
      <div id="main-content" tabIndex={-1}>
        {path.startsWith("/talent/")&&<div className="public-site"><PublicHeader authenticated={authenticated}/></div>}
        {!path.startsWith("/talent/")&&!rendersPublicHeader(path) && <div className="vivo-toolbar">{authenticated&&<NotificationBell userId={userId}/>}<LanguageSelector /></div>}
        {focusAvailable && <div className="ox3-focus-mobile-control" role="group" aria-label="Concentración en aprendizaje"><FocusModeToggle active={focusActive} onToggle={toggleFocusMode}/></div>}
        <PageMotion>{children}</PageMotion>
      </div>
    );
  const requested = workspaceOrganizationFromRoute(path);
  // Employees receive Pocket exclusively; the reusable Classic chrome stays
  // unchanged and company/platform administrators keep its management views.
  if(pocketEmployeeOnly)return <PocketEmployeeShell
    path={path} organizationId={selected} roleTrainingActive={roleTrainingActive} userId={userId??null}
    announcements={announcements}>{children}</PocketEmployeeShell>;
  const org =
    organizations.find((o) => o.organization_id === (requested ?? selected)) ??
    organizations[0];
  const role = org?.role;
  const base = org ? "/teams/" + org.organization_id : "";
  const team = role && (role !== "learner" || org?.can_view_teams),
    company = role === "owner" || role === "admin";
  const home = "/inicio";
  const config={
    organizationId:org?.organization_id??null,role:role??null,
    canViewTeams:Boolean(org?.can_view_teams),operatorRole:operatorRole??null,
    courses:academyLinks.courses,workshops:academyLinks.workshops,
    courseAssignments:Boolean(academyLinks.courseAssignments),playbooks:Boolean(academyLinks.playbooks),
    league:Boolean(academyLinks.league),ecosystem:Boolean(academyLinks.ecosystem),
    roleTraining:roleTrainingActive,prisma:prismaActive,
    prismaExperience:prismaExperienceActive,prismaAcademy:prismaAcademyActive,
    advanced:growthAdvancedActive,talent:talentActive,performance:performanceActive,timeTracking:timeTrackingActive,screening:screeningActive,locale
  };
  const workspaces=availableWorkspaces(config);
  const currentSpace=permittedWorkspace(preferredSpace,workspaces);
  // Adaptive layout only reorders/filters destinations the server already authorized.
  // planContext is read server-side with RLS; legacy plans never lose destinations, only reorder.
  const layoutCtx:LayoutContext={
    session:'resolved',organizationId:org?.organization_id??null,
    // Context only applies to the organization it was read for; any other org keeps legacy rights.
    ...(planContext&&org?.organization_id===selected?{plan:planContext.plan,contract:planContext.contract,entitlements:planContext.entitlements,seats:planContext.seats}
      :{plan:null,contract:'verified' as const,entitlements:[],seats:{purchased:0,assigned:0,userHasSeat:true}}),
    role:org?.can_view_teams&&layoutRoleFor(role,true)==='employee'?'manager':layoutRoleFor(role,Boolean(org)),flags:{screening:screeningActive},
    locale:locale.startsWith('en')?'en':locale.startsWith('pt')?'pt':locale.startsWith('fr')?'fr':'es-MX',
    theme:'system',proposedPlansActive:false};
  const adapt=(space:WorkspaceId,input:ReturnType<typeof navigationForWorkspace>)=>
   !adaptiveNavigation||space==='platform'?input:toSuiteGroups(composeLayout(input,layoutCtx));
  // Mobile tabs keep their fixed positions; the composer may only drop a tab, never add one.
  const adaptTabs=adaptiveNavigation&&currentSpace!=='platform'?<T extends {href:string;label:string}>(tabs:T[])=>{
   const kept=new Set(orderHomeLinks(tabs,layoutCtx).map(t=>t.href));
   return tabs.filter(t=>t.href.startsWith('/inicio')||kept.has(t.href));
  }:undefined;
  // Same composed layout feeds the Inicio shortcuts and breadcrumbs (never the platform workspace).
  const adaptiveLayout=adaptiveNavigation&&currentSpace!=='platform'?composeLayout(navigationForWorkspace(config,currentSpace),layoutCtx):null;
  const groups=adapt(currentSpace,navigationForWorkspace(config,currentSpace));
  const searchGroups=workspaces.flatMap(space=>adapt(space.id,navigationForWorkspace(config,space.id))
    .map(g=>({title:space.id.toUpperCase()+' · '+g.title,items:g.items})));
  const switchSpace=(space:WorkspaceId)=>{
    if(!workspaces.some(option=>option.id===space))return;
    setPreferredSpace(space);
    try{localStorage.setItem('garciloga.workspace.navigation.v1:'+(userId??'session')+':'+(org?.organization_id??'personal'),space);}catch{}
  };
  const currentDestination=activeDestination(groups,path);
  const scopes = {
    owner: "Ves toda la organización, incluida la facturación.",
    admin: "Ves toda la organización. Sin acceso a facturación.",
    manager: "Ves tu rama completa: reportes directos e indirectos.",
    supervisor: "Ves solo a tus reportes directos.",
    learner: "Ves solo tu propio avance y tus competencias.",
  };
  return (
    <div className="vivo-shell" data-mobile-compact={compactHeader?"true":undefined} data-menu-density={desktopCompact ? "compact" : "expanded"} data-focus-mode={focusActive ? "on" : undefined}>
      <LocalizedContent>
        <aside className="vivo-sidebar">
          <Link prefetch={false} className="vivo-logo g-brand-interactive" href={home} aria-label="Garciloga"><AnimatedBrand/><span className="vivo-compact-mark" aria-hidden="true"><AnimatedBrand compact/></span></Link>
          <div className="vivo-search-slot"><NavigationSearch groups={searchGroups}/></div>
          <div className="vivo-mobile-header-actions"><NotificationBell userId={userId}/><Link prefetch={false} className="gx-mobile-header-avatar" href="/profile" aria-label="Mi perfil"><ProfileAvatar name={name} version={avatarVersion} userId={userId}/></Link></div>
          <button type="button" className="vivo-menu-toggle" onClick={toggleDesktopMenu}
            aria-label={desktopCompact ? "Expandir menú lateral" : "Compactar menú lateral"}
            title={desktopCompact ? "Expandir menú" : "Compactar menú"}
            aria-expanded={!desktopCompact}>
            <LineIcon kind={desktopCompact ? "expand-sidebar" : "collapse-sidebar"} size={20}/>
          </button>
          {org?.logo_version&&<img decoding="async" alt={org.name} width={64} height={64} style={{objectFit:"contain"}} src={`/api/company/${org.organization_id}/brand?kind=logo&v=${org.logo_version}`}/>}
          {org?.cover_version&&<img loading="lazy" decoding="async" alt="Imagen de compañía" width={220} height={80} style={{objectFit:"cover",maxWidth:"100%"}} src={`/api/company/${org.organization_id}/brand?kind=cover&v=${org.cover_version}`}/>}
          {org && <section className="vivo-position">
            {org ? (
              <>
                <small>
                  Tu puesto en <span translate="no">{org.name}</span>
                </small>
                <strong>
                  {org.job_title ? (
                    <span translate="no">{org.job_title}</span>
                  ) : (
                    ORGANIZATION_ROLES[org.role]
                  )}
                </strong>
                <p>{scopes[org.role]}</p>
              </>
            ) : null}
          </section>}
          <details
            ref={menu}
            open
            className="vivo-mobile-navigation"
            onKeyDown={(event) => {
              if (
                event.key === "Escape" &&
                menu.current?.open &&
                matchMedia(MOBILE_SHELL_QUERY).matches
              ) {
                // Dismiss only the open disclosure; don't also trigger global
                // Escape shortcuts such as exiting focus mode.
                event.preventDefault();
                event.stopPropagation();
                menu.current.open = false;
                menu.current.querySelector("summary")?.focus();
              }
            }}
          >
            <summary aria-label="Abrir menú de navegación, ajustes y perfil de usuario"><span className="vivo-mobile-menu-short">Menú</span><span className="vivo-mobile-menu-long">Menú de Garciloga</span><span className="vivo-mobile-menu-avatar"><ProfileAvatar name={name} version={avatarVersion} userId={userId}/></span></summary>
            <nav aria-label="Navegación de Garciloga" onClick={event => {
              // New-tab/download gestures must not collapse the current menu or
              // steal its focus. Keyboard activation still has button === 0.
              if (event.defaultPrevented || event.button !== 0 ||
                  event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              const target = event.target;
              if (matchMedia(MOBILE_SHELL_QUERY).matches &&
                  target instanceof Element && target.closest("a") && menu.current) {
                menu.current.open = false;
                // Do not interrupt the first tap before Next handles link activation.
                menuNavigationFromPath.current = path;
              }
            }}>
              <WorkspaceSwitcher options={workspaces} selected={currentSpace} onSelect={switchSpace} organizationName={org?.name} organizations={organizations.map(o=>({organization_id:o.organization_id,name:o.name}))}/>
              {userId&&<IntroMobileMenu userId={userId}/>}
              {groups.map((g) => (
                <OrbitModule key={g.title} group={g} active={currentDestination?.group===g.title} path={path} accountKey={(userId??"session")+":"+(org?.organization_id??"personal")} compact={desktopCompact} onExpand={()=>{
                  setDesktopCompact(false);
                  try{window.localStorage.setItem("garciloga.sidebar.compact.v1","0");}catch{}
                }}>
                  {g.items.map(([label, href, icon]) => {
                    // A sub-page keeps its section highlighted unless another menu entry matches the address more closely.
                    const active=currentDestination?.item[1]===href;
                    return (
                      <Link
                        prefetch={false}
                        title={label}
                        key={label}
                        href={href}
                        aria-current={active ? "page" : undefined}
                      >
                        <LineIcon kind={orbitItemIcon(label,icon)} />
                        <span>{label}</span>{href==="/news"&&read!==LATEST_RELEASE&&<span className="news-dot" aria-label="Hay novedades">●</span>}
                      </Link>
                    );
                  })}
                </OrbitModule>
              ))}
              <details className="vivo-suite-explore" onKeyDown={event=>{
                if(event.key==="Escape" && event.currentTarget.open){
                  event.preventDefault();event.stopPropagation();
                  event.currentTarget.open=false;
                  event.currentTarget.querySelector("summary")?.focus();
                }
              }}>
                <summary title="Explorar la suite Garciloga" aria-label="Explorar la suite Garciloga" onClick={()=>{
                  if(desktopCompact && window.matchMedia("(min-width: 901px)").matches)toggleDesktopMenu();
                }}>
                  <LineIcon kind="modules" size={20}/>
                  <span>{locale==="en"?"Explore the suite":locale==="pt"?"Explorar a suite":locale==="fr"?"Découvrir la suite":"Explorar la suite"}</span>
                  <span className="vivo-suite-explore-chevron"><LineIcon kind="navigate" size={16}/></span>
                </summary>
                <div className="vivo-suite-explore-links">
                  <Link prefetch={false} href="/overview">Overview</Link>
                  <Link prefetch={false} href="/soluciones">{locale==="en"?"Solutions":locale==="pt"?"Soluções":locale==="fr"?"Solutions":"Soluciones"}</Link>
                  <Link prefetch={false} href="/productos">{locale==="en"?"Products":locale==="pt"?"Produtos":locale==="fr"?"Produits":"Productos"}</Link>
                  <Link prefetch={false} href="/garciloga-talent">Garciloga Talent</Link>
                  <Link prefetch={false} href="/posiciones">{locale==="en"?"Positions":locale==="pt"?"Cargos":locale==="fr"?"Métiers":"Posiciones"}</Link>
                  <Link prefetch={false} href="/planes">{locale==="en"?"Plans":locale==="pt"?"Planos":locale==="fr"?"Offres":"Planes"}</Link>
                </div>
              </details>
              <OnboardingNavigation userId={userId}/>
              <div className="vivo-mobile-menu-account">
                <Link prefetch={false} className="vivo-mobile-profile-shortcut" href="/profile" aria-label="Abrir ajustes y mi perfil">
                  <ProfileAvatar name={name} version={avatarVersion} userId={userId}/>
                  <span><strong>Ajustes y mi perfil</strong><small translate="no">{name}</small></span>
                  <LineIcon kind="navigate" size={20}/>
                </Link>
                <small>{org ? org.name + " · " : ""}{plan.charAt(0).toUpperCase() + plan.slice(1)}</small>
                <SignOutButton placement="mobile"/>
              </div>
              <div className="vivo-mobile-menu-language"><LanguageSelector id="codezero-language-mobile"/></div>
            </nav>
          </details>
          <div className="vivo-account">
            <ProfileAvatar name={name} version={avatarVersion} userId={userId}/>
            <div>
              <strong translate="no">{name}</strong>
              <small>{plan.charAt(0).toUpperCase() + plan.slice(1)}</small>
            </div>
          </div>
          <SignOutButton placement="desktop"/>
        </aside>
      </LocalizedContent>
      <div className="vivo-content" id="main-content" tabIndex={-1} data-brand-aurora={path === "/inicio" ? "inicio" : "global"}>
        <div className="vivo-toolbar" aria-label="Herramientas de escritorio">{focusAvailable && <FocusModeToggle active={focusActive} onToggle={toggleFocusMode}/>}<NotificationBell userId={userId}/><LanguageSelector /><Link className="ox22-desktop-account" prefetch={false} href="/profile" aria-label="Abrir mi perfil y ajustes"><ProfileAvatar name={name} version={avatarVersion} userId={userId}/><span>Mi perfil</span></Link></div>
        <div className="vivo-announcement-region">{announcements}</div>
        {adaptiveLayout&&<AdaptiveContextBar layout={adaptiveLayout} path={path}/>}
        <WorkspaceSurfaceProvider><PageMotion>{children}</PageMotion></WorkspaceSurfaceProvider>
      </div>
      <MobileTabs mobileCenterEnabled={mobileCenterEnabled} workspace={currentSpace} companyTabAllowed={Boolean(company)} platformTabAllowed={workspaces.some(w=>w.id==='platform')} adaptTabs={adaptTabs} orgId={org?.organization_id??null} roleTrainingActive={roleTrainingActive} coursesEnabled={academyLinks.courses} prismaActive={prismaActive} teamTabAllowed={Boolean(team)} />
    </div>
  );
}





