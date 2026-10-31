"use client";
import {orbitNavigation,activeDestination,orbitItemIcon} from "../../lib/orbit-navigation";
import {OrbitModule} from "./orbit-navigation";
import FocusModeToggle from "./focus-mode-toggle";
import { FOCUS_MODE_STORAGE_KEY, focusModeAvailable } from "../../lib/focus-mode.mjs";
import AnimatedBrand from "./animated-brand";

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
const publicHeaderPaths = ["/descargas", "/buscar-trabajo", "/", "/about", "/pricing", "/roadmap", "/login", "/terms", "/privacy", "/refunds", "/contact", "/experience-preview", "/practice-preview", "/modular-preview", "/companies", "/help", "/news", "/como-funciona", "/programas", "/ruta", "/diagnostico"];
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
];
const MOBILE_SHELL_QUERY = "(max-width:900px), ((pointer:coarse) and (hover:none) and (max-width:1250px))";
export default function VivoShell({
  children,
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
  avatarVersion,
  userId,
  operatorRole,
}: {
  children: ReactNode;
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
  avatarVersion?:string|null;
  userId?:string;
  operatorRole?:string;
}) {
  const path = usePathname();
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
  if (
    publicPaths.some(
      (p) => path === p || (p === "/verify" && path.startsWith("/verify/")),
    ) ||
    path.startsWith("/auth/") || path.startsWith('/portfolio/share/') || !authenticated
  )
    return (
      <div id="main-content" tabIndex={-1}>
        {!publicHeaderPaths.includes(path) && <div className="vivo-toolbar">{authenticated&&<NotificationBell/>}<LanguageSelector /></div>}
        {focusAvailable && <div className="ox3-focus-mobile-control" role="group" aria-label="Concentración en aprendizaje"><FocusModeToggle active={focusActive} onToggle={toggleFocusMode}/></div>}
        <PageMotion>{children}</PageMotion>
      </div>
    );
  const requested = path.match(/^\/teams\/([0-9a-f-]{36})(?:\/|$)/)?.[1];
  const org =
    organizations.find((o) => o.organization_id === (requested ?? selected)) ??
    organizations[0];
  const role = org?.role;
  const base = org ? "/teams/" + org.organization_id : "";
  const team = role && (role !== "learner" || org?.can_view_teams),
    company = role === "owner" || role === "admin";
  const home = "/inicio";
  const legacyGroups = [
    ...(['owner','admin'].includes(operatorRole??'') ? [{title:'PLATAFORMA',items:[['Panel de control','/admin','settings'],['Clientes','/admin/clients','people'],...(operatorRole==='owner'?[['Uso por persona','/admin/usage','learning'],['Enlaces de demo','/admin/demo-links','invite'],['Descuentos comerciales','/admin/p0-discounts','billing']]:[])]}] : []),
    {
      title: "YO APRENDO",
      items: [
        ["Inicio", "/inicio", "home"],
        ["Practicar", "/practicar", "task"],
        ["Mi pasaporte", "/pasaporte", "certificate"],
        ["Mi ruta", roleTrainingActive?"/positions"+(org?"?organization_id="+org.organization_id:""):"/dashboard?view=learning#my-learning-path", "learning"],
        ...(org ? [["Mis tareas", base + "/tasks", "task"]] : []),
        ...(org&&academyLinks.playbooks ? [["Playbooks de la empresa", base + "/playbooks", "learning"]] : []),
        ...(org&&academyLinks.ecosystem ? [["Academia 360°", base + "/eco", "learning"]] : []),
        ...(org&&academyLinks.league ? [["Reto semanal y liga", base + "/league", "people"]] : []),
        ["Mis competencias", "/competencies", "learning"],
        ...(roleTrainingActive?[["Mapa de carrera", "/role-training/career-map"+(org?"?organization_id="+org.organization_id:""), "learning"],["Formación por puesto", "/role-training"+(org?"?organization_id="+org.organization_id:""), "learning"],...(org?[["Revisar proyectos", "/role-training/review?organization_id="+org.organization_id, "task"]]:[])]:[]),
        ...(academyLinks.courses?[["Cursos publicados", "/courses", "learning"]]:[]),
        ...(academyLinks.workshops?[["Talleres guiados", "/workshops", "people"]]:[]),
        ["Mis certificados", "/certificates", "certificate"],
        ["Comunidad", "/community", "people"],
        ["Mentorías", "/mentoring", "people"],
      ],
    },
    {title:"COMPLEMENTOS",items:[["Mis oportunidades","/oportunidades","task"],["Programación · ruta técnica","/technical-addon","learning"],["Módulos opcionales","/modules","learning"]]},
    ...(team
      ? [
          {
            title: "MI EQUIPO",
            items: [
              ["Personas", base + "/people", "people"],
              ["Organigrama", base + "/organization", "people"],
              ["Avance", base + "/progress", "learning"],
              ["Fortalezas y áreas de mejora", base + "/skills", "learning"],
              ["Asignar aprendizaje", base + "/assign", "task"],
              ...(academyLinks.courseAssignments?[["Asignar cursos", base + "/courses", "task"]]:[]),
              ...(roleTrainingActive?[["Aprobación de proyectos", "/role-training/approval-flow?organization_id="+org.organization_id, "task"]]:[]),
            ],
          },
        ]
      : []),
    ...(company
      ? [
          {
            title: "MI EMPRESA",
            items: [
              ["Invitar personas", base + "/invite", "people"],
              ["Puestos y permisos", base + "/permissions", "people"],
              ["Datos y continuidad", base + "/continuity", "task"],
              ["Módulos", base + "/modules", "learning"],
              ["Historial de cambios", base + "/history", "task"],
              ...(role === "owner"
                ? [["Facturación", base + "/billing", "settings"]]
                : []),
            ],
          },
        ]
      : []),
    {
      title: "AYUDA",
      items: [
        ...(org?[["Compañía y equipos",base+"/settings","settings"],["Comunicador",base+"/messages","people"],...(!company&&org.can_invite?[["Invitar personas",base+"/invite","people"]]:[])]:[]),
        ["Novedades", "/news", "help"],
        ["Recursos", "/resources", "help"],
        ["Soporte", "/help", "help"],
        ["Ajustes", "/profile", "settings"],
      ],
    },
  ];
  const groups=orbitNavigation(legacyGroups,[
    ...(team?[["Panel de equipos",base,"people"]]:[]),
    ["Centro de análisis","/analytics","learning"],
    ["Notificaciones","/notifications","help"],
    ["Descargas móviles","/descargas","help"],
    ...(prismaActive?[["Panel Prisma","/detroid","learning"],["Capítulos y escenarios","/detroid/capitulos","learning"]]:[]),
    ...(prismaExperienceActive?[["Árbol, retrospectivas y comparador","/detroid/experiencia","learning"]]:[]),
    ...(prismaAcademyActive?[["Evidencia académica Prisma","/detroid/academia","certificate"]]:[]),
  ]);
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
          <Link prefetch={false} className="vivo-logo g-brand-interactive" href={home} aria-label="Garciloga"><AnimatedBrand key={path}/><span className="vivo-compact-mark" aria-hidden="true"><AnimatedBrand key={path} compact/></span></Link>
          <div className="vivo-search-slot"><NavigationSearch groups={groups}/></div>
          <div className="vivo-mobile-header-actions"><NotificationBell/></div>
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
                // Route transitions keep the shell mounted; move focus to its
                // stable main landmark instead of leaving it in hidden navigation.
                document.getElementById("main-content")?.focus({preventScroll:true});
              }
            }}>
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
        <div className="vivo-toolbar" aria-label="Herramientas de escritorio">{focusAvailable && <FocusModeToggle active={focusActive} onToggle={toggleFocusMode}/>}<NotificationBell/><LanguageSelector /><Link className="ox22-desktop-account" prefetch={false} href="/profile" aria-label="Abrir mi perfil y ajustes"><ProfileAvatar name={name} version={avatarVersion} userId={userId}/><span>Mi perfil</span></Link></div>
        <PageMotion>{children}</PageMotion>
      </div>
      <MobileTabs orgId={org?.organization_id??null} roleTrainingActive={roleTrainingActive} coursesEnabled={academyLinks.courses} prismaActive={prismaActive} teamTabAllowed={Boolean(team)} />
    </div>
  );
}





