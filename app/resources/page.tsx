import Link from 'next/link';
import {redirect} from 'next/navigation';
import {translatedMetadata} from '../../lib/localization/metadata';
import {localeContext} from '../../lib/localization/server';
import {workspaceUser} from '../../lib/workspace-server';
import {RESOURCE_GROUPS, searchResources} from '../../lib/expansion/resource-catalog.mjs';

export async function generateMetadata() {
  return translatedMetadata({title:'Centro de recursos profesionales',robots:{index:false,follow:false}});
}

type Language = 'es'|'en'|'pt'|'fr';
const COPY = {
  es:{title:'Centro de recursos profesionales',intro:'Explora recursos de Garciloga reunidos por tema.',query:'Buscar recursos',find:'Buscar',clear:'Limpiar',group:'Categoría',empty:'No hay coincidencias. Prueba otra palabra.',results:'recursos encontrados',open:'Abrir recurso',note:'Este buscador examina únicamente el catálogo editorial, nunca documentos privados. Cada recurso conserva permisos y límites de plan.',categories:{all:'Todas',learn:'Aprendizaje',career:'Carrera',collaborate:'Comunidad',support:'Ayuda'},access:{public:'Consulta pública',session:'Requiere sesión',conditional:'Según habilitación',plan:'Según plan',optin:'Participación voluntaria'}},
  en:{title:'Professional resource center',intro:'Explore Garciloga resources grouped by topic.',query:'Search resources',find:'Search',clear:'Clear',group:'Category',empty:'No matches. Try another term.',results:'resources found',open:'Open resource',note:'Search covers only editorial catalog metadata, never private documents. Each destination enforces its own permissions and plan limits.',categories:{all:'All',learn:'Learning',career:'Career',collaborate:'Community',support:'Help'},access:{public:'Public resource',session:'Sign-in required',conditional:'When enabled',plan:'Plan-dependent',optin:'Optional participation'}},
  pt:{title:'Central de recursos profissionais',intro:'Explore recursos Garciloga organizados por tema.',query:'Buscar recursos',find:'Buscar',clear:'Limpar',group:'Categoria',empty:'Nenhum resultado. Tente outro termo.',results:'recursos encontrados',open:'Abrir recurso',note:'A busca examina somente os metadados do catálogo, nunca documentos privados. Cada destino valida suas permissões e limites do plano.',categories:{all:'Todas',learn:'Aprendizagem',career:'Carreira',collaborate:'Comunidade',support:'Ajuda'},access:{public:'Recurso público',session:'Requer login',conditional:'Quando habilitado',plan:'Conforme plano',optin:'Participação voluntária'}},
  fr:{title:'Centre de ressources professionnelles',intro:'Explorez les ressources Garciloga classées par thème.',query:'Rechercher des ressources',find:'Rechercher',clear:'Effacer',group:'Catégorie',empty:'Aucun résultat. Essayez un autre terme.',results:'ressources trouvées',open:'Ouvrir la ressource',note:'La recherche porte uniquement sur le catalogue éditorial, jamais sur des documents privés. Chaque destination applique ses propres droits et limites.',categories:{all:'Toutes',learn:'Formation',career:'Carrière',collaborate:'Communauté',support:'Aide'},access:{public:'Ressource publique',session:'Connexion requise',conditional:'Si activé',plan:'Selon l’offre',optin:'Participation volontaire'}},
} as const;

export default async function ResourcesPage({searchParams}:{searchParams:Promise<{q?:string;group?:string}>}) {
  const session=await workspaceUser();
  if(!session) redirect('/login');
  const params=await searchParams;
  const {locale}=await localeContext();
  const language:Language=locale in COPY ? locale as Language : 'es';
  const c=COPY[language];
  const q=typeof params.q==='string'?params.q.trim().slice(0,120):'';
  const group=typeof params.group==='string'&&RESOURCE_GROUPS.includes(params.group as typeof RESOURCE_GROUPS[number])?params.group:'all';
  const items=searchResources({q,group,locale:language});
  return <main className="wrap workplace-route" style={{maxWidth:1100}}>
    <header><span className="pill">GARCILOGA · BLOQUE 5</span><h1>{c.title}</h1><p>{c.intro}</p></header>
    <section className="card">
      <form method="get" action="/resources" style={{display:'flex',flexWrap:'wrap',gap:12,alignItems:'end'}}>
        <label htmlFor="resources-query" style={{flex:'2 1 220px',minWidth:0}}>{c.query}
          <input id="resources-query" type="search" name="q" maxLength={120} defaultValue={q} style={{width:'100%',maxWidth:'100%'}}/>
        </label>
        <label htmlFor="resources-group" style={{flex:'1 1 180px',minWidth:0}}>{c.group}
          <select id="resources-group" name="group" defaultValue={group} style={{width:'100%'}}>
            {RESOURCE_GROUPS.map(g=><option value={g} key={g}>{c.categories[g]}</option>)}
          </select>
        </label>
        <button type="submit" className="btn">{c.find}</button>
        {(q||group!=='all')&&<Link href="/resources" className="btn secondary">{c.clear}</Link>}
      </form>
      <p className="muted" role="status" style={{marginBottom:0}}>{items.length} {c.results}</p>
    </section>
    {items.length===0?<section className="card"><p>{c.empty}</p></section>:
      <section className="grid grid2" aria-label={c.results} style={{marginTop:16}}>
        {items.map(item=><article className="card" key={item.id} style={{minWidth:0,display:'flex',flexDirection:'column',gap:8}}>
          <div style={{display:'flex',flexWrap:'wrap',gap:8}}>
            <span className="pill">{c.categories[item.group]}</span><span className="pill">{c.access[item.access]}</span>
          </div>
          <h2 style={{margin:0}}>{item.title}</h2>
          <p style={{flex:1,overflowWrap:'anywhere'}}>{item.summary}</p>
          <Link className="btn secondary" prefetch={false} href={item.href} aria-label={c.open+': '+item.title}>{c.open}</Link>
        </article>)}
      </section>}
    <p className="muted" style={{marginTop:20}}>{c.note}</p>
  </main>;
}
