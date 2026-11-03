"use client";

import Link from "next/link";
import {usePathname} from "next/navigation";
import {useEffect, useRef} from "react";
import LineIcon from "./line-icon";
import {useLanguage} from "./localization/provider";

const SECTIONS = [
  {key:"learn", icon:"academy", href:"/soluciones#academia"},
  {key:"decide", icon:"prisma", href:"/soluciones#prisma"},
  {key:"develop", icon:"progress", href:"/soluciones#desarrollo"},
  {key:"hire", icon:"people", href:"/garciloga-talent"},
] as const;

const LINKS = [
  {key:"overview", href:"/overview"},
  {key:"solutions", href:"/soluciones"},
  {key:"products", href:"/productos"},
  {key:"positions", href:"/posiciones"},
  {key:"plans", href:"/planes"},
  {key:"contact", href:"/contact"},
] as const;

const COPY = {
  es:{
    toggle:"Suite Garciloga", eyebrow:"UNA SUITE · SOLUCIONES CONECTADAS",
    description:"Explora los productos y servicios que acompañan a personas, equipos y empresas.",
    quick:"Conoce la plataforma",
    cards:{
      learn:["Aprender","Academia y formación por puesto"],
      decide:["Decidir","Prisma y escenarios conectados"],
      develop:["Desarrollar","Competencias y evolución de equipos"],
      hire:["Contratar","Garciloga Talent y selección especializada"],
    },
    links:{overview:"Overview",solutions:"Soluciones",products:"Productos",positions:"Posiciones",plans:"Planes",contact:"Contacto"},
  },
  en:{
    toggle:"Garciloga Suite",eyebrow:"ONE SUITE · CONNECTED SOLUTIONS",
    description:"Explore products and services for individuals, teams and companies.",
    quick:"Explore the platform",
    cards:{learn:["Learn","Role-based academy and training"],decide:["Decide","Prisma and connected scenarios"],develop:["Develop","Skills and team growth"],hire:["Hire","Garciloga Talent and specialist recruitment"]},
    links:{overview:"Overview",solutions:"Solutions",products:"Products",positions:"Roles",plans:"Plans",contact:"Contact"},
  },
  pt:{
    toggle:"Suite Garciloga",eyebrow:"UMA SUITE · SOLUÇÕES CONECTADAS",
    description:"Explore produtos e serviços para pessoas, equipes e empresas.",
    quick:"Conheça a plataforma",
    cards:{learn:["Aprender","Academia e formação por cargo"],decide:["Decidir","Prisma e cenários conectados"],develop:["Desenvolver","Competências e evolução das equipes"],hire:["Contratar","Garciloga Talent e recrutamento especializado"]},
    links:{overview:"Visão geral",solutions:"Soluções",products:"Produtos",positions:"Cargos",plans:"Planos",contact:"Contato"},
  },
  fr:{
    toggle:"Suite Garciloga",eyebrow:"UNE SUITE · SOLUTIONS CONNECTÉES",
    description:"Découvrez les produits et services pour les personnes, équipes et entreprises.",
    quick:"Découvrir la plateforme",
    cards:{learn:["Apprendre","Académie et formation par métier"],decide:["Décider","Prisma et scénarios connectés"],develop:["Développer","Compétences et évolution des équipes"],hire:["Recruter","Garciloga Talent et recrutement spécialisé"]},
    links:{overview:"Vue d'ensemble",solutions:"Solutions",products:"Produits",positions:"Métiers",plans:"Offres",contact:"Contact"},
  },
} as const;

/** One compact, keyboard-accessible menu in the existing public header. */
export default function PublicSuiteMenu(){
  const {locale}=useLanguage();
  const copy=COPY[locale as keyof typeof COPY]??COPY.es;
  const path=usePathname();
  const disclosure=useRef<HTMLDetailsElement>(null);

  useEffect(()=>{
    if(disclosure.current)disclosure.current.open=false;
  },[path]);

  useEffect(()=>{
    const onPointer=(event:PointerEvent)=>{
      if(disclosure.current?.open && !disclosure.current.contains(event.target as Node))
        disclosure.current.open=false;
    };
    document.addEventListener("pointerdown",onPointer,{passive:true});
    return ()=>document.removeEventListener("pointerdown",onPointer);
  },[]);

  return <details className="suite-mega" ref={disclosure} onKeyDown={event=>{
    if(event.key==="Escape" && disclosure.current?.open){
      event.preventDefault();event.stopPropagation();
      disclosure.current.open=false;
      disclosure.current.querySelector("summary")?.focus();
    }
  }}>
    <summary aria-label={copy.toggle}><LineIcon kind="modules" size={20}/><span>{copy.toggle}</span><span className="suite-mega-chevron"><LineIcon kind="navigate" size={16}/></span></summary>
    <div className="suite-mega-panel" onClick={event=>{
      if((event.target as Element).closest("a") && disclosure.current)disclosure.current.open=false;
    }}>
      <p className="suite-mega-eyebrow">{copy.eyebrow}</p>
      <p className="suite-mega-intro">{copy.description}</p>
      <div className="suite-mega-cards">
        {SECTIONS.map(item=><Link prefetch={false} className="suite-mega-card" key={item.key} href={item.href}>
          <span className="suite-mega-card-icon"><LineIcon kind={item.icon} size={20}/></span>
          <span><strong>{copy.cards[item.key][0]}</strong><small>{copy.cards[item.key][1]}</small></span>
          <LineIcon kind="navigate" size={16}/>
        </Link>)}
      </div>
      <p className="suite-mega-section-heading">{copy.quick}</p>
      <div className="suite-mega-links">{LINKS.map(item=><Link prefetch={false} key={item.href}
        href={item.href} aria-current={path===item.href?"page":undefined}>{copy.links[item.key]}</Link>)}</div>
    </div>
  </details>;
}
