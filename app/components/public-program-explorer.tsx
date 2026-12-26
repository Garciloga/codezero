"use client";
import Link from "next/link";
import {useMemo,useState} from "react";
import {filterProgramCatalog} from "./public-program-search.mjs";
import { Button } from "../ui";
type Program = {key:string;title:string;levels:number;lessons:number;projects:number;searchTerms:string};
type Copy = {heading:string;label:string;placeholder:string;clear:string;results:string;of:string;card:string;units:string;lessons:string;projects:string;syllabus:string;emptyTitle:string;emptyHelp:string;summaryPlural:string};
const translations:Record<"es"|"en"|"pt"|"fr",Copy>={
 es:{heading:"Encuentra tu programa",label:"Buscar por puesto o habilidad",placeholder:"Ej. soporte, liderazgo, cuentas",clear:"Limpiar búsqueda",results:"Mostrando",of:"de",card:"Programa disponible",units:"niveles",lessons:"lecciones",projects:"proyectos",syllabus:"Ver el temario",emptyTitle:"No encontramos programas con ese término",emptyHelp:"Prueba otro puesto o palabra, o limpia la búsqueda para ver todo el catálogo.",summaryPlural:"programas disponibles"},
 en:{heading:"Find your program",label:"Search by role or skill",placeholder:"E.g. support, leadership, accounts",clear:"Clear search",results:"Showing",of:"of",card:"Available program",units:"levels",lessons:"lessons",projects:"projects",syllabus:"View syllabus",emptyTitle:"No programs match your search",emptyHelp:"Try another role or keyword, or clear your search to see all programs.",summaryPlural:"available programs"},
 pt:{heading:"Encontre seu programa",label:"Buscar por cargo ou habilidade",placeholder:"Ex.: suporte, liderança, contas",clear:"Limpar busca",results:"Mostrando",of:"de",card:"Programa disponível",units:"níveis",lessons:"aulas",projects:"projetos",syllabus:"Ver conteúdo",emptyTitle:"Nenhum programa corresponde à busca",emptyHelp:"Tente outro cargo ou termo, ou limpe a busca para ver todos os programas.",summaryPlural:"programas disponíveis"},
 fr:{heading:"Trouvez votre programme",label:"Rechercher par poste ou compétence",placeholder:"Ex. assistance, leadership, comptes",clear:"Effacer la recherche",results:"Affichage de",of:"sur",card:"Programme disponible",units:"niveaux",lessons:"leçons",projects:"projets",syllabus:"Voir le programme",emptyTitle:"Aucun programme ne correspond",emptyHelp:"Essayez un autre poste ou mot-clé, ou effacez la recherche pour tout voir.",summaryPlural:"programmes disponibles"}
};
export default function PublicProgramExplorer({programs,locale}:{programs:Program[];locale:string}){
 const [query,setQuery]=useState("");
 const copy=translations[locale as keyof typeof translations]??translations.es;
 const visible=useMemo(()=>filterProgramCatalog(programs,query),[programs,query]);
 return <section className="public-program-explorer" aria-labelledby="program-explorer-heading">
  <div className="public-program-explorer__toolbar">
   <div className="public-program-explorer__search">
    <h2 id="program-explorer-heading">{copy.heading}</h2>
    <label htmlFor="public-program-query">{copy.label}</label>
    <input id="public-program-query" type="search" placeholder={copy.placeholder} value={query}
      onChange={event=>setQuery(event.target.value)} autoComplete="off" aria-controls="public-program-results"/>
   </div>
   {query.length>0&&<button type="button" className="public-program-explorer__clear" onClick={()=>setQuery("")}>{copy.clear}</button>}
  </div>
  <p className="public-program-explorer__summary" aria-live="polite" aria-atomic="true">
   {copy.results} {visible.length} {copy.of} {programs.length} {copy.summaryPlural}.
  </p>
  <div id="public-program-results" role="region" className="program-catalog-grid" aria-label={copy.heading}>
   {visible.map(program=><article className="card" key={program.key}>
    <span className="pill">{copy.card}</span><h2>{program.title}</h2>
    <p>{program.levels} {copy.units} · {program.lessons} {copy.lessons} · {program.projects} {copy.projects}</p>
    <Link className="btn secondary" prefetch={false} href={"/programas/"+program.key}>{copy.syllabus}</Link>
   </article>)}
  </div>
  {visible.length===0&&<div className="card public-program-explorer__empty" role="status">
   <h3>{copy.emptyTitle}</h3><p>{copy.emptyHelp}</p>
   <Button variant="secondary" onClick={()=>setQuery("")}>{copy.clear}</Button>
  </div>}
 </section>;
}
