"use client";
import Link from "next/link";
import {usePathname} from "next/navigation";
import {useLanguage} from "./localization/provider";
import LineIcon from "./line-icon";
import {focusTabLabels,mobileNavigationLabels} from "../../lib/localization/mobile-experience";

export default function MobileTabs({orgId,roleTrainingActive}:{orgId:string|null;roleTrainingActive:boolean}) {
  const pathname=usePathname();
  const {locale}=useLanguage();
  const words=focusTabLabels[locale]??focusTabLabels.es;
  const paths=["/inicio?vista=alumno","/practicar","/pasaporte","/profile"];
  // Preserve the full translated accessible label; the visible dock label must fit 320px.
  const shortPassport={es:"Ruta",en:"Path",pt:"Rota",fr:"Parcours"}[locale]??"Ruta";
  const active=(index:number)=>{
    if(index===0)return pathname==="/inicio"||pathname==="/dashboard";
    if(index===1)return ["/practicar","/simulator","/weekly-cases","/decisions","/tool-labs"].some(p=>pathname===p||pathname.startsWith(p+"/"));
    if(index===2)return ["/pasaporte","/portfolio","/positions","/learn","/role-training","/competencies","/certificates","/growth","/diplomas","/role-skills"].some(p=>pathname===p||pathname.startsWith(p+"/"));
    return pathname==="/profile"||pathname.startsWith("/profile/");
  };
  return <nav className="garciloga-mobile-tabs" aria-label={mobileNavigationLabels[locale]}>
    {paths.map((href,i)=><Link prefetch={false} key={i} href={href} aria-label={words[i]} title={words[i]} aria-current={active(i)?"page":undefined}>
      <LineIcon kind={["home","task","certificate","settings"][i]}/>
      <span>{i===2?shortPassport:words[i]}</span>
    </Link>)}
  </nav>;
}

