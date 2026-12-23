import type {NavigationGroup} from './orbit-navigation';

/**
 * Order and names of the desktop side menu. Presentation only: groups arrive
 * already authorized and this file never adds, hides or rewrites a destination.
 */
export const GLASS_ACCOUNT_GROUP='CUENTA Y AYUDA';
type Copy=Readonly<Record<string,string>>;
const SECTIONS:readonly {id:string;title:Copy;groups:readonly string[]}[]=[
 {id:'learn',title:{es:'Aprender',en:'Learn',pt:'Aprender',fr:'Apprendre'},groups:['INICIO','ACADEMY','PRISMA']},
 {id:'grow',title:{es:'Crecer',en:'Grow',pt:'Crescer',fr:'Progresser'},groups:['SKILLS INTELLIGENCE','GROWTH & CAREER']},
 {id:'work',title:{es:'Trabajar',en:'Work',pt:'Trabalhar',fr:'Travailler'},groups:['PEOPLE & TEAMS','CLOCK IN · TIME TRACKING','TIME OFF','BUSINESS INTELLIGENCE']},
];
/** Anything not listed above, including future modules, stays visible here. */
const REST={id:'services',title:{es:'Servicios',en:'Services',pt:'Serviços',fr:'Services'} as Copy};
const NAMES:Readonly<Record<string,Copy>>={
 'INICIO':{es:'Inicio',en:'Home',pt:'Início',fr:'Accueil'},
 'ACADEMY':{es:'Academy'},'PRISMA':{es:'Prisma'},'SKILLS INTELLIGENCE':{es:'Skills Intelligence'},
 'GROWTH & CAREER':{es:'Growth & Career'},'PEOPLE & TEAMS':{es:'People & Teams'},
 'CLOCK IN · TIME TRACKING':{es:'Clock In'},'TIME OFF':{es:'Time Off'},
 'BUSINESS INTELLIGENCE':{es:'Business Intelligence'},'TALENT':{es:'Talent'},
 'OPERACIÓN GARCILOGA':{es:'Operación Garciloga',en:'Garciloga operations',pt:'Operação Garciloga',fr:'Opérations Garciloga'},
 'OTRAS HERRAMIENTAS':{es:'Otras herramientas',en:'Other tools',pt:'Outras ferramentas',fr:'Autres outils'},
};
export function glassModuleName(title:string,locale:string='es'):string{
 const names=NAMES[title];
 return names?.[locale]??names?.es??title;
}
export function glassSections(groups:NavigationGroup[],locale:string='es'){
 const known=new Set(SECTIONS.flatMap(section=>section.groups));
 const placed=SECTIONS.map(section=>({id:section.id,title:section.title[locale]??section.title.es,
  groups:groups.filter(group=>section.groups.includes(group.title))}));
 const rest=groups.filter(group=>group.title!==GLASS_ACCOUNT_GROUP&&!known.has(group.title));
 return {
  sections:[...placed,{id:REST.id,title:REST.title[locale]??REST.title.es,groups:rest}].filter(section=>section.groups.length>0),
  account:groups.find(group=>group.title===GLASS_ACCOUNT_GROUP)??null,
 };
}
