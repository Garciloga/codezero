"use client";
import Link from "next/link";
import type {ReactNode} from "react";
import AnimatedBrand from "./animated-brand";
import NotificationBell from "./notification-bell";
import SignOutButton from "./signout-button";
import MobileTabs from "./mobile-tabs";
import {MobileOperationalBoundary} from "./mobile-operational-boundary";
import {WorkspaceSurfaceProvider} from "./workspace-surface";
import PageMotion from "./page-motion";
import LocalizedContent from "./localization/client";

/** Exclusive presentation for an employee of a company assigned to Pocket.
 * Navigation never grants a business entitlement or bypasses backend permissions.
 */
export default function PocketEmployeeShell({
 path,organizationId,roleTrainingActive,userId,announcements,children,
}:{
 path:string;organizationId:string|null;roleTrainingActive:boolean;userId:string|null;
 announcements?:ReactNode;children:ReactNode;
}){
 return (
  <div className="pocket-employee-shell" data-pocket-exclusive="true">
   <LocalizedContent>
    <header className="pocket-employee-header">
     <Link prefetch={false} href="/mobile" className="pocket-employee-brand" aria-label="Ir a Garciloga Pocket">
      <AnimatedBrand compact/><span>GARCILOGA POCKET</span>
     </Link>
     <nav className="pocket-employee-nav" aria-label="Navegación Pocket">
      <Link prefetch={false} href="/mobile" aria-current={path==="/mobile"?"page":undefined}>Inicio</Link>
      <Link prefetch={false} href="/mobile/jornada" aria-current={path==="/mobile/jornada"?"page":undefined}>Mi jornada</Link>
      <Link prefetch={false} href="/mobile/modulos" aria-current={path==="/mobile/modulos"?"page":undefined}>Módulos</Link>
      <Link prefetch={false} href="/profile" aria-current={path==="/profile"?"page":undefined}>Perfil</Link>
     </nav>
     <div className="pocket-employee-actions"><NotificationBell userId={userId}/><SignOutButton placement="desktop"/></div>
    </header>
    <div className="pocket-employee-content" id="main-content" tabIndex={-1}>
     {announcements}
     <WorkspaceSurfaceProvider><PageMotion><MobileOperationalBoundary path={path} home="/mobile">{children}</MobileOperationalBoundary></PageMotion></WorkspaceSurfaceProvider>
    </div>
    <MobileTabs orgId={organizationId} roleTrainingActive={roleTrainingActive} mobileCenterEnabled workspace="personal"/>
   </LocalizedContent>
  </div>
 );
}
