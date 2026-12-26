/**
 * PRISMA 2.0: deterministic, synthetic enterprise fixture for PRIVATE demos only.
 * No customer data, no employment scoring and no persisted/certified outcomes.
 * Decision paths are replayed by the same Detroid engine used for PRISMA cases.
 */
import { replay, type Command } from "./detroid/engine.ts";
import {
  PUBLIC_EXPANDED_SCENARIO, PUBLIC_CHOICE_COMPETENCY_IMPACTS,
} from "./prisma-public-expanded.ts";

export type DemoPerson = { id: string; name: string; team: number; department: string; position: string; isLeader: boolean; seed: number };
export type DemoAssignment = { personId: string; skill: string; kind: string; month: number };
export type DemoMission = {
  id: string; title: string; situation: string; department: string; team: number;
  competence: string; module: string; priority: "Alta" | "Media"; expected: string;
};
type DemoGroup = {name: string; department: string; position: string; names: readonly string[]};

export const DEMO_COMPETENCIES = [
  "Comunicación", "Gestión de clientes", "Análisis", "Resolución",
  "Negociación", "Liderazgo", "Colaboración", "Datos y evidencia",
] as const;

export const DEMO_GROUPS: readonly DemoGroup[] = [
  {name:"Customer Success A",department:"Customer Success",position:"Customer Success Specialist",names:["Alejandro Ruiz","Mariana Vega","Daniel Ortega","Sofía Luna","Paola Navarro","Bruno Salas","Nadia Flores","Ernesto Díaz","Mónica Ramos","Gabriel Lara"]},
  {name:"Customer Success B",department:"Customer Success",position:"Customer Success Specialist",names:["Elena Vargas","Julia Moreno","Carlos Rivera","Gina Torres","Luis Campos","Violeta Prado","Samuel Ponce","Ángela Soto","Rocío Maldonado","Ángel Mercado"]},
  {name:"Cuentas comerciales",department:"Comercial",position:"Account Manager",names:["Lucía Romero","Iván Paredes","Sara Jiménez","Andrés Molina","Teresa Vega","David Rivas","Celia Rojas","Mario Fuentes","Nicolás Aranda","Ariadna Solís"]},
  {name:"Soporte especializado",department:"Soporte",position:"Support Specialist",names:["Pablo Ortega","Raquel Serrano","Diego López","Adriana Cruz","Noé González","Isabel Luna","Hugo Arias","Diana Reyes","Yahir Nava","Griselda Gil"]},
  {name:"Producto y datos",department:"Producto",position:"Product Analyst",names:["Gabriela Cortés","Álvaro Pérez","Marina Solís","Tomás León","Silvia Carrillo","Mateo Gil","Renata Ruiz","Jorge Castillo","Olivia León","Cristian Santos"]},
  {name:"Operaciones",department:"Operaciones",position:"Operations Analyst",names:["Valeria Hernández","Fernanda Neri","Ricardo Mora","Karla Medina","Emilio Castro","Andrea Vidal","Fabián Lara","Patricia Rosales","Rubén Mejía","Verónica Duarte"]},
  {name:"Inteligencia empresarial",department:"Producto",position:"Business Intelligence Analyst",names:["Santiago Luna","Carolina Nieves","Alonso Aguirre","Regina Lozano","Mateo Luna","Paola Espinoza","Lorenzo Salinas","Camila Peña","Adrián Vélez","Eva Marín"]},
  {name:"Academia adaptativa",department:"Personas",position:"Learning Specialist",names:["Rebeca Rojas","Rodrigo Sosa","Jimena Sandoval","Simón Barrios","Emilia Navarro","Mauricio Lara","Bárbara Ayala","Alfredo Mora","Irene Cisneros","Esteban Delgado"]},
  {name:"Atracción de talento",department:"Personas",position:"Talent Operations Specialist",names:["Vanessa Ávila","Marcos Juárez","Natalia Ochoa","Sebastián Beltrán","Alejandra Cárdenas","Miguel Quezada","Paloma Duarte","Óscar Reyna","Dafne Barrera","Gerardo Fuentes"]},
  {name:"Desarrollo comercial",department:"Comercial",position:"Sales Development Representative",names:["Paula Zamora","Javier Méndez","Daniela Romero","Julián Rosas","Vera Olmos","Luisana Trejo","Jesús Márquez","Claudia Ibarra","Maribel Sánchez","Franco Vidal"]},
  {name:"Calidad y evaluación",department:"Soporte",position:"Quality Assurance Analyst",names:["Teresa Soria","Marco Villanueva","Nuria Campos","Aarón Estrada","Montserrat Vega","Roberto Arce","Inés Bautista","Leonardo Prado","Alma Serrano","Ezequiel Cruz"]},
  {name:"Programas estratégicos",department:"Operaciones",position:"Project Manager",names:["Mariana Salgado","Felipe Montoya","Adela Ponce","Juan Pablo Díaz","Aitana Ramos","Axel Figueroa","Valentina Ojeda","Pablo Carranza","María Belén Costa","Héctor Galván"]},
];

export const DEMO_PEOPLE: readonly DemoPerson[] = DEMO_GROUPS.flatMap((group,team)=>
  group.names.map((name,index)=>({
    id:"p"+(team*10+index+1),name,team,department:group.department,
    position:index===0?"Team Leader":group.position,isLeader:index===0,seed:team*10+index,
  }))
);

export const DEMO_POSITION_CATALOG = Array.from(new Set(DEMO_PEOPLE.map(person=>person.position)));
export const DEMO_MONTHS = 24;
export const DEMO_DEPARTMENTS = Array.from(new Set(DEMO_GROUPS.map(g=>g.department)));
export const DEMO_MISSIONS: readonly DemoMission[] = [
 {id:"cliente-riesgo",title:"Recuperar una cuenta estratégica",situation:"La renovación está en riesgo tras un compromiso sin validar; dos equipos deben coordinar una respuesta.",department:"Customer Success",team:0,competence:"Negociación",module:"Detroid + Academia",priority:"Alta",expected:"Comparar rutas de recuperación y practicar una negociación"},
 {id:"movilidad",title:"Mariana: transición a Account Manager",situation:"Se abre una posición comercial y se necesitan evidencias de desarrollo antes de considerar movilidad interna.",department:"Comercial",team:0,competence:"Gestión de clientes",module:"Radar + Pasaporte",priority:"Alta",expected:"Construir ruta de transición y revisar brechas"},
 {id:"capacidad",title:"Concentración de conocimiento crítico",situation:"Tres especialistas soportan incidentes complejos y el equipo depende de su disponibilidad.",department:"Soporte",team:3,competence:"Resolución",module:"Inteligencia empresarial",priority:"Alta",expected:"Simular redistribución y planes de cobertura"},
 {id:"academia",title:"Programa de desarrollo regional",situation:"El director solicita diseñar un curso para desarrollar capacidades compartidas entre áreas.",department:"Personas",team:7,competence:"Colaboración",module:"Academia + Plan 90",priority:"Media",expected:"Asignar rutas y seguir progreso por período"},
 {id:"calidad",title:"Evaluación de casos prácticos",situation:"Los equipos reportan criterios distintos para valorar evidencia de la misma posición.",department:"Soporte",team:10,competence:"Datos y evidencia",module:"Evaluaciones + Certificaciones",priority:"Alta",expected:"Comparar evidencias y criterios revisados"},
 {id:"retencion",title:"Retención de talento especializado",situation:"Una persona clave plantea cambiar de función y el equipo tiene una brecha de cobertura.",department:"Personas",team:8,competence:"Liderazgo",module:"Radar + Movilidad",priority:"Alta",expected:"Preparar escenarios de sucesión con revisión humana"},
 {id:"ventas",title:"Reorganizar un equipo comercial",situation:"Aumenta la demanda de nuevas cuentas y hay que revisar habilidades y capacidad.",department:"Comercial",team:9,competence:"Negociación",module:"Inteligencia + Academia",priority:"Media",expected:"Contrastar necesidades de formación y cobertura"},
 {id:"producto",title:"Lanzamiento de nueva funcionalidad",situation:"Soporte, Producto y Customer Success requieren un plan coordinado de adopción.",department:"Producto",team:4,competence:"Colaboración",module:"Proyectos + Nara",priority:"Alta",expected:"Evaluar decisiones interdepartamentales"},
 {id:"datos",title:"Indicadores ejecutivos inconsistentes",situation:"Dos departamentos calculan progreso con supuestos distintos; dirección solicita trazabilidad.",department:"Producto",team:6,competence:"Análisis",module:"Business Intelligence",priority:"Alta",expected:"Rastrear origen y calidad de los indicadores"},
 {id:"onboarding",title:"Incorporación de nuevos empleados",situation:"Llegan colaboradores a distintas áreas y se requiere un proceso de bienvenida medible.",department:"Personas",team:7,competence:"Comunicación",module:"Bienvenida inteligente",priority:"Media",expected:"Planificar prácticas y seguimiento"},
 {id:"escalacion",title:"Escalamiento tardío de incidentes",situation:"Una decisión diferida cambia prioridades y requiere revisar el árbol original.",department:"Soporte",team:3,competence:"Resolución",module:"Detroid",priority:"Alta",expected:"Encontrar decisiones previas con efectos diferidos"},
 {id:"rol",title:"Actualizar competencias por posición",situation:"El catálogo evoluciona y las brechas deben diferenciarse entre puestos.",department:"Operaciones",team:11,competence:"Datos y evidencia",module:"Mapa de competencias",priority:"Media",expected:"Revisar la comparación entre posición actual y destino"},
 {id:"planeacion",title:"Presupuesto para la formación",situation:"Dirección compara opciones de inversión y necesidades de aprendizaje sin prometer ROI.",department:"Operaciones",team:5,competence:"Análisis",module:"Inteligencia + Finanzas",priority:"Alta",expected:"Explorar presupuesto hipotético y seguimiento de evidencia"},
 {id:"headhunting",title:"Cubrir una vacante especializada",situation:"Una empresa necesita perfiles evaluados y solicita un servicio de búsqueda privada.",department:"Personas",team:8,competence:"Gestión de clientes",module:"Talent + Harkat",priority:"Media",expected:"Mostrar sourcing privado, evaluación y presentación autorizada"},
 {id:"comite",title:"Comité de talento trimestral",situation:"Líderes deben discutir planes, sucesión y evidencia sin rankings automáticos.",department:"Personas",team:8,competence:"Liderazgo",module:"Inteligencia + Radar",priority:"Media",expected:"Preparar recomendaciones sujetas a revisión humana"},
];

export const DEMO_SUITE = [
 {name:"Academia adaptativa",href:"/courses",focus:"acciones",description:"Rutas, prácticas, formación por puesto y asignaciones",signal:"Plan de formación"},
 {name:"Detroid · PRISMA",href:"/decisions",focus:"decisiones",description:"Consecuencias conectadas, evidencia y escenarios",signal:"Árbol causal"},
 {name:"Competencias",href:"/competencies",focus:"competencias",description:"Brechas por persona, equipo, posición y momento",signal:"Mapa de calor"},
 {name:"Radar profesional",href:"/radar-profesional",focus:"estrategia",description:"Transición profesional, movilidad y oportunidades",signal:"Rutas de crecimiento"},
 {name:"Talent · Headhunting",href:"/talent",focus:"misiones",description:"Sourcing propietario y propuesta privada de candidatos",signal:"Proceso B2B"},
 {name:"Harkat · Negocios",href:"/admin/crm",focus:"misiones",description:"Contratos, facturas, cotizaciones y rentabilidad",signal:"Operación comercial"},
 {name:"Nara",href:"/nara",focus:"reporte",description:"Orientación y apoyo contextual, con control humano",signal:"Recomendación"},
 {name:"Business Intelligence",href:"/bi",focus:"reporte",description:"Indicadores por área y reportes",signal:"Visión directiva"},
 {name:"Pasaporte profesional",href:"/pasaporte/evidencias",focus:"equipo",description:"Evidencia de desarrollo y certificaciones",signal:"Trayectoria"},
 {name:"Plan 90 días",href:"/plan-90",focus:"acciones",description:"Hitos y seguimiento",signal:"Plan de acción"},
] as const;

export function demoClamp(value:number) {return Math.max(8,Math.min(98,Math.round(value)));}
export function demoMean(values: readonly number[]) {return values.length?Math.round(values.reduce((total,value)=>total+value,0)/values.length):0;}
const stateCache=new WeakMap<readonly Command[],ReturnType<typeof replay>>();
const impactCache=new WeakMap<readonly Command[],Map<number,ReturnType<typeof computeImpact>>>();
export function demoDecisionState(commands:readonly Command[]){
  const found=stateCache.get(commands);if(found)return found;
  const result=replay(PUBLIC_EXPANDED_SCENARIO,[...commands]);stateCache.set(commands,result);return result;
}
function computeImpact(commands:readonly Command[],month:number){
 // For a 24-month exhibition, each chosen step appears at a distinct simulated month.
 // Delayed effects only count if the actual Detroid replay has triggered them.
 const state=demoDecisionState(commands);
 const applicable=state.events.filter((event,index)=>month>=Math.min(23,1+index*2));
 const skills:Record<string,number>={};
 for(const event of applicable){
  for(const [name,delta] of Object.entries(PUBLIC_CHOICE_COMPETENCY_IMPACTS[event.node+":"+event.choice]??{}))skills[name]=(skills[name]??0)+delta;
 }
 const effectCount=applicable.reduce((n,event)=>n+event.triggered.length,0);
 return {skills,events:applicable.length,triggered:effectCount,
  trust:state.metrics.trust,capacity:state.metrics.capacity,risk:state.metrics.risk,
  pending:state.pending.length,completed:state.finished,position:state.node};
}
export function demoImpact(commands:readonly Command[],month:number){
 let months=impactCache.get(commands);
 if(!months){months=new Map();impactCache.set(commands,months);}
 const found=months.get(month);if(found)return found;
 const impact=computeImpact(commands,month);months.set(month,impact);return impact;
}
export function demoSkillAt(person:DemoPerson, skill:number,month:number,commands:readonly Command[]=[],assignments:readonly DemoAssignment[]=[]) {
 const base=44+(person.seed*7+skill*13+person.team*5)%35+(month-12)*1.35;
 // Public engine practice signals influence this fictional employee's related discipline.
 const corresponding=["Colaboración","Colaboración","Análisis","Criterio","Criterio","Aprendizaje","Colaboración","Análisis"][skill]??"Criterio";
 const decision=demoImpact(commands,month);
 const teamFactor=person.team===0?1:person.department==="Customer Success" ? .35 : .12;
 const practice=(decision.skills[corresponding]??0)*teamFactor*.32;
 const learning=assignments.filter(a=>a.personId===person.id&&a.skill===DEMO_COMPETENCIES[skill]&&month>a.month).length*4;
 return demoClamp(base+practice+learning);
}
export function demoProgressAt(person:DemoPerson,month:number,assignments:readonly DemoAssignment[]=[]) {
 const base=32+(person.seed*11+19)%38+(month-12)*2;
 const practice=assignments.filter(a=>a.personId===person.id&&month>a.month).length*3;
 return demoClamp(base+practice);
}
export function demoTeamStats(team:number,month:number,commands:readonly Command[]=[],assignments:readonly DemoAssignment[]=[]) {
 const people=DEMO_PEOPLE.filter(p=>p.team===team);
 return {team,employees:people.length,progress:demoMean(people.map(p=>demoProgressAt(p,month,assignments))),
  skills:demoMean(people.map(p=>demoMean(DEMO_COMPETENCIES.map((_,s)=>demoSkillAt(p,s,month,commands,assignments)))) )};
}
export function demoEvidence(person:DemoPerson,month:number,commands:readonly Command[]) {
 const events=demoDecisionState(commands).events.filter((event,index)=>month>=1+index*2);
 return [{label:"Ruta de formación",value:"M"+Math.max(1,month-3)+" · práctica simulada"},
  {label:"Caso de decisión",value:events.length+" decisiones de ejemplo"},
  {label:"Revisión humana",value:"Pendiente de validación real"},
  {label:"Certificaciones",value:(1+person.seed%4)+" ejemplos sintéticos"}];
}
