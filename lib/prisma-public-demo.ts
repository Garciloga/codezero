/** Deliberately public, fictional teaching case. Never used for graded attempts. */
import {replay, type Command, type Scenario} from './detroid/engine.ts';

export const PUBLIC_TREE_SCENARIO: Scenario = {
 id:'public-prisma-preview',version:1,start:'brief',initial:{trust:50,capacity:60,risk:20},
 nodes:[
  {id:'brief',title:'Una cuenta pide una solución antes de renovar.',choices:[
   {id:'listen',label:'Investigar antes de comprometer',next:'diagnose',delta:{capacity:-5}},
   {id:'promise',label:'Prometer una fecha sin confirmar',next:'pressure',delta:{trust:10},later:[{at:'review',delta:{trust:-15,capacity:-20,risk:20}}]},
   {id:'escalate',label:'Coordinar apoyo para validar alcance',next:'coordinate',delta:{capacity:-10,risk:-5}},
  ]},
  {id:'diagnose',title:'El uso cayó tras un cambio de responsables.',choices:[
   {id:'ask',label:'Escuchar al nuevo responsable',next:'coordinate',delta:{trust:10,risk:-5}},
   {id:'train',label:'Proponer formación antes de validar la causa',next:'plan',delta:{capacity:-10}},
  ]},
  {id:'pressure',title:'La fecha prometida aún no tiene respaldo.',choices:[
   {id:'validate',label:'Pedir una estimación al equipo',next:'coordinate',delta:{capacity:-5,risk:-5}},
   {id:'confirm',label:'Confirmar sin comprobar capacidad',next:'plan',delta:{risk:10}},
  ]},
  {id:'coordinate',title:'Cliente y equipo necesitan un objetivo compartido.',choices:[
   {id:'scope',label:'Acordar alcance y responsables',next:'plan',delta:{trust:5,capacity:-5,risk:-5}},
   {id:'temporary',label:'Ofrecer una medida temporal y volver a revisar',next:'plan',delta:{capacity:-10}},
  ]},
  {id:'plan',title:'Es momento de convertir la conversación en un compromiso.',choices:[
   {id:'verify',label:'Verificar capacidad y acordar seguimiento',next:'review',delta:{trust:5,capacity:-5,risk:-5}},
   {id:'sell',label:'Ofrecer una ampliación antes de resolver',next:'review',delta:{trust:-10,risk:10}},
  ]},
  {id:'review',title:'La revisión reúne los efectos de decisiones anteriores.',choices:[
   {id:'recover',label:'Reconocer desvíos y recuperar la relación',next:'recovery',delta:{trust:5,capacity:-5,risk:-5}},
   {id:'explore',label:'Explorar necesidades de la cuenta',next:'grow',delta:{},minimumMetrics:{trust:55}},
   {id:'document',label:'Cerrar documentando lo que falta reforzar',next:'close',delta:{}},
  ]},
  {id:'recovery',title:'Corregir también abre caminos.',choices:[
   {id:'check',label:'Comprobar la solución y cerrar',next:'close',delta:{trust:5,risk:-5}},
   {id:'strengthen',label:'Preparar un plan de cuenta con el cliente',next:'grow',delta:{trust:5,capacity:-5},minimumMetrics:{trust:40}},
  ]},
  {id:'close',title:'Cierre: documentar aprendizajes y reforzar el seguimiento.',terminal:true,choices:[]},
  {id:'grow',title:'Cierre: explorar gestión de cuentas con nuevas evidencias.',terminal:true,choices:[]},
 ],
};

/** Stable public layout; labels and rules live in the scenario above. */
export const PUBLIC_TREE_LAYOUT: Record<string,{x:number;y:number;title:string}> = {
 brief:{x:24,y:260,title:'Punto de partida'},
 diagnose:{x:244,y:100,title:'Escuchar y diagnosticar'},
 pressure:{x:244,y:420,title:'Una promesa pendiente'},
 coordinate:{x:464,y:100,title:'Coordinar con contexto'},
 plan:{x:684,y:260,title:'Acordar el compromiso'},
 review:{x:904,y:260,title:'Observar consecuencias'},
 recovery:{x:1124,y:420,title:'Recuperar confianza'},
 close:{x:1344,y:420,title:'Reforzar y continuar'},
 grow:{x:1344,y:100,title:'Explorar otro camino'},
};

export const PUBLIC_TREE_PRESETS = {
 investigate:['listen','ask','scope','verify','explore'],
 promise:['promise','confirm','sell','document'],
 recover:['promise','validate','scope','verify','recover','strengthen'],
} as const;

export function publicDemoCommands(scenario:Scenario, choices:readonly string[]): Command[] {
 const commands:Command[]=[];
 for(const choice of choices){
  const state=replay(scenario,commands);
  const command:Command={requestId:'public-'+commands.length,node:state.node,choice,
   reason:'Recorrido de demostración pública con datos ficticios.',confidence:60,assistance:'independent'};
  // Validate every transition with the same engine used by personal attempts.
  replay(scenario,[...commands,command]);commands.push(command);
 }
 return commands;
}

export function publicTreeCounts(scenario:Scenario=PUBLIC_TREE_SCENARIO){
 return {situations:scenario.nodes.length,alternatives:scenario.nodes.reduce((n,s)=>n+s.choices.length,0),
  endings:scenario.nodes.filter(n=>n.terminal).length};
}
