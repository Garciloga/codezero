// Narrow equivalence of literal field-entry instructions, not semantic similarity.
import {normalizeText} from './site-brain.mjs';
function instruction(answer){
 const text=normalizeText(answer);
 if(/\b(?:no|nunca|sin|solo|solamente|si|cuando|antes|despues|excepto|salvo|hasta|maximo|minimo|limite)\b|\d/.test(text))return null;
 const fields=new Set(text.match(/\b(?:fecha|hora|motivo|nombre|correo|tipo|archivo|puesto|jornada|ubicacion)\b/g)??[]);
 if(fields.size<3)return null;
 const start=text.search(/\b(?:elige|selecciona|ingresa|escribe|indica|introduce)\b/);
 const button=/\bpulsa\s+«([^»]+)»/i.exec(answer);
 if(start<0||!button)return null;
 const end=text.indexOf('pulsa '+normalizeText(button[1]),start);
 if(end<0)return null;
 const words=text.slice(start,end).trim().split(' ');
 return words.length>=12?{words,fields,button:normalizeText(button[1])}:null;
}
const subsequence=(shorter,longer)=>{let i=0;for(const word of longer)if(word===shorter[i])i++;return i===shorter.length;};
export function equivalentFieldInstructions(left,right){
 const a=instruction(left.answer),b=instruction(right.answer);
 if(!a||!b||a.button!==b.button)return false;
 const [shorter,longer]=a.words.length<=b.words.length?[a,b]:[b,a];
 return [...shorter.fields].every(field=>longer.fields.has(field))&&subsequence(shorter.words,longer.words);
}
