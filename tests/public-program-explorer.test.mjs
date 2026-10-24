import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import {filterProgramCatalog,normalizeProgramQuery} from "../app/components/public-program-search.mjs";
const programs=[
 {key:"customer_success",title:"Customer Success",searchTerms:"éxito del cliente retención"},
 {key:"customer_support",title:"Customer Support",searchTerms:"atención al cliente soporte"},
 {key:"manager_team_lead",title:"Managers y Team Leads",searchTerms:"gerencia liderazgo"}
];
test("catálogo: búsqueda insensible a acentos, mayúsculas y espacios",()=>{
 assert.equal(normalizeProgramQuery("  ATENCIÓN   AL Cliente "),"atencion al cliente");
 assert.deepEqual(filterProgramCatalog(programs,"ATENCION").map(x=>x.key),["customer_support"]);
 assert.deepEqual(filterProgramCatalog(programs,"éxito cliente").map(x=>x.key),["customer_success"]);
 assert.deepEqual(filterProgramCatalog(programs,"team LEAD").map(x=>x.key),["manager_team_lead"]);
});
test("catálogo: sin coincidencias, sin mutar la lista y reseteable",()=>{
 assert.equal(filterProgramCatalog(programs,"no_existe").length,0);
 assert.deepEqual(filterProgramCatalog(programs," "),programs);
 assert.notEqual(filterProgramCatalog(programs,""),programs);
 assert.equal(programs.length,3);
});
test("catálogo: interfaz y ruta conectadas con resultados accesibles",()=>{
 const page=readFileSync(new URL("../app/(public)/programas/page.tsx",import.meta.url),"utf8");
 const component=readFileSync(new URL("../app/components/public-program-explorer.tsx",import.meta.url),"utf8");
 const css=readFileSync(new URL("../app/public-portal-finish.css",import.meta.url),"utf8");
 const global=readFileSync(new URL("../app/globals.css",import.meta.url),"utf8");
 const pricing=readFileSync(new URL("../app/(public)/pricing/page.tsx",import.meta.url),"utf8");
 assert.match(page,/<PublicProgramExplorer programs=\{programs\}/);
 assert.match(component,/type="search"/);
 assert.match(component,/aria-live="polite"/);
 assert.match(component,/href=\{"\/programas\/"\+program.key\}/);
 assert.match(component,/visible.length===0/);
 assert.match(component,/filterProgramCatalog\(programs,query\)/);
 assert.doesNotMatch(component,/dangerouslySetInnerHTML/);
 assert.match(css,/@media \(max-width: 639px\)/);
 assert.match(global,/@import "\.\/public-portal-finish\.css"/);
 assert.doesNotMatch(pricing,/Consultar lista de espera/);
});

test("temario de 15 niveles: índice accesible y destinos enlazados",()=>{
 const detail=readFileSync(new URL("../app/(public)/programas/[position]/page.tsx",import.meta.url),"utf8");
 const css=readFileSync(new URL("../app/public-portal-finish.css",import.meta.url),"utf8");
 assert.match(detail,/className="program-level-jump"/);
 assert.match(detail,/aria-label="Ir directamente a un nivel"/);
 assert.match(detail,/href=\{"#nivel-"\+l.number\}/);
 assert.match(detail,/id=\{"nivel-"\+l.number\}/);
 assert.match(css,/min-height:44px/);
 assert.match(css,/:target/);
});

test("catálogo: contador plural legible en los cuatro idiomas",()=>{
 const source=readFileSync(new URL("../app/components/public-program-explorer.tsx",import.meta.url),"utf8");
 assert.match(source,/summaryPlural:string/);
 for(const copy of ["programas disponibles","available programs","programas disponíveis","programmes disponibles"])
  assert.ok(source.includes('summaryPlural:"'+copy+'"'),copy);
 assert.match(source,/\{copy.summaryPlural\}/);
});

test("resultados de búsqueda tienen un landmark accesible con nombre",()=>{
 const code=readFileSync(new URL("../app/components/public-program-explorer.tsx",import.meta.url),"utf8");
 assert.match(code,/id="public-program-results" role="region"/);
 assert.match(code,/aria-label=\{copy.heading\}/);
});
