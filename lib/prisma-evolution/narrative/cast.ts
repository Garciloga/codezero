/** Persistent fictional cast. Relations start at 0 and move only through carried consequences. */
import type {Organisation,Persona} from './types.ts';

export const ORGANISATIONS: readonly Organisation[] = Object.freeze<Organisation[]>([
  {id:'nexo', name:'Nexo Servicios (ficticia)', kind:'employer', baseline:{process:0, controls:0}},
  {id:'lumen', name:'Lumen Logística (ficticia)', kind:'client', baseline:{health:0, exposure:0}},
  {id:'orion', name:'Orión Retail (ficticia)', kind:'client', baseline:{health:0, exposure:0}},
  {id:'vela', name:'Vela Systems (ficticia)', kind:'competitor', baseline:{pressure:0}},
]);

export const PERSONAS: readonly Persona[] = Object.freeze<Persona[]>([
  {id:'marina', name:'Marina Ortega', org:'lumen', role:{'es-MX':'Directora de operaciones de Lumen', en:'Lumen operations director'}, baseline:0},
  {id:'hector', name:'Héctor Salas', org:'lumen', role:{'es-MX':'Director general de Lumen', en:'Lumen CEO'}, baseline:0},
  {id:'raul', name:'Raúl Méndez', org:'nexo', role:{'es-MX':'Ejecutivo comercial', en:'Account executive'}, baseline:0},
  {id:'ines', name:'Inés Calderón', org:'nexo', role:{'es-MX':'Líder de soporte', en:'Support team lead'}, baseline:0},
  {id:'paula', name:'Paula Ríos', org:'orion', role:{'es-MX':'Gerente de compras de Orión', en:'Orion procurement manager'}, baseline:0},
  {id:'tomas', name:'Tomás Vidal', org:'nexo', role:{'es-MX':'Controller de finanzas', en:'Finance controller'}, baseline:0},
]);
