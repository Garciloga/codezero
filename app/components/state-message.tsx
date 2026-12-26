import LocalizedClient from "./localization/client";
import Link from "next/link";
import type {ReactNode} from "react";
import LineIcon from "./line-icon";

type Action = { href: string; label: string };

/** Shared loading, empty, offline and error presentation; actions remain page-owned. */
export default function StateMessage({kind,title,detail,actions=[],headingLevel=2,icon,children}:{
  kind:"loading"|"empty"|"error";title:string;detail?:string;actions?:Action[];
  headingLevel?:1|2;icon?:string;children?:ReactNode;
}){
  const Heading=headingLevel===1?"h1":"h2";
  return <LocalizedClient><section className="ds-state" data-kind={kind} role={kind === "error" ? "alert" : "status"} aria-busy={kind === "loading" || undefined}>
    {kind!=="loading"&&<span className="ds-state-icon" aria-hidden="true"><LineIcon kind={icon??(kind==="error"?"error":"empty")} size={24}/></span>}
    <Heading>{title}</Heading>
    {detail&&<p>{detail}</p>}
    {kind==="loading"&&<div className="ds-skeleton" aria-hidden="true"><span/><span/><span/></div>}
    {actions.length>0&&<div className="ds-state-actions">{actions.map((a,i)=><Link prefetch={false} key={a.href} className={i===0?"btn":"btn secondary"} href={a.href}>{a.label}</Link>)}</div>}
    {children}
  </section></LocalizedClient>;
}
