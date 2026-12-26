/** Public-only, fictional prompts. No persistence or grading. */
export const ENTRY_PATHS = {
  professional: {title:'Desarrollar mi carrera',detail:'Practica tu puesto, revisa competencias y reúne evidencias.',href:'/programas',action:'Explorar programas por puesto'},
  leader: {title:'Desarrollar mi equipo',detail:'Asigna formación y acompaña el progreso con permisos.',href:'/teams',action:'Abrir mis equipos'},
  company: {title:'Conocer Garciloga para mi empresa',detail:'Explora cómo funcionan el desarrollo y los reportes empresariales.',href:'/companies',action:'Explorar soluciones para empresas'},
} as const;
export const REFLECTION_SKILLS = [
  {key:'diagnosis',title:'Descubrimiento',prompt:'Antes de actuar, distingo hechos, supuestos y necesidades.'},
  {key:'communication',title:'Comunicación',prompt:'Puedo explicar límites, compromisos y siguientes pasos con claridad.'},
  {key:'deescalation',title:'Manejo de conflictos',prompt:'Puedo acompañar una conversación difícil sin prometer lo que no sé.'},
  {key:'documentation',title:'Documentación',prompt:'Dejo evidencia suficiente para que otra persona continúe el caso.'},
] as const;
export type SkillKey=typeof REFLECTION_SKILLS[number]['key'];
export type ReflectionAnswer=0|1|2|3;
export const SELF_RATING_LABELS=['No lo he practicado','Necesito acompañamiento','Lo hago con autonomía','Puedo explicarlo a otra persona'] as const;
export function reflectionResult(ratings:Partial<Record<SkillKey,number>>) {
 const answered=REFLECTION_SKILLS.filter(s=>Number.isInteger(ratings[s.key])&&
   (ratings[s.key] as number)>=0&&(ratings[s.key] as number)<=3);
 if(answered.length!==REFLECTION_SKILLS.length)return {ready:false,focus:null,answered:answered.length};
 const focus=[...REFLECTION_SKILLS].sort((a,b)=>(ratings[a.key] as number)-(ratings[b.key] as number))[0];
 return {ready:true,focus:{key:focus.key,title:focus.title},answered:answered.length};
}
export const EXAMPLE_TEAM=[
 {name:'Mariana',position:'Customer Support',progress:82,reviewed:4,help:'Escalaciones'},
 {name:'Carlos',position:'Customer Support',progress:73,reviewed:3,help:'Documentación'},
 {name:'Elena',position:'Account Manager',progress:65,reviewed:3,help:'Negociación'},
 {name:'Diego',position:'Customer Support',progress:63,reviewed:2,help:'Diagnóstico'},
 {name:'Sofía',position:'Team Leader',progress:57,reviewed:3,help:'Delegación'},
] as const;
