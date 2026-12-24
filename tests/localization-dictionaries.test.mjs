import test from 'node:test';import assert from 'node:assert/strict';
import {authoredStringAnalysis} from '../scripts/localization-audit.mjs';
import {dictionaryLookups} from '../scripts/localization-dictionaries.mjs';
const found=(source,file='lib/x.ts',lookup)=>authoredStringAnalysis(file,source,lookup);
const ROW='type Row=readonly [en:string,pt:string,fr:string];';
test('typed dictionaries with the three translations are complete copies',()=>{
 for(const source of [
  "const a:Record<string,{en:string;pt:string;fr:string}>={'Cerrar sesión':{en:'Sign out',pt:'Terminar sessão',fr:'Se déconnecter'}}",
  "const a:Record<string,{en:string;pt:string;fr:string}>={};Object.assign(a,{'Cerrar sesión':{en:'Sign out',pt:'Terminar sessão',fr:'Se déconnecter'}})",
  ROW+"export const A:Readonly<Record<string,Row>>={'Cerrar sesión':['Sign out','Terminar sessão','Se déconnecter']}",
  "export const A={'Cerrar sesión':['Sign out','Terminar sessão','Se déconnecter']} as const satisfies Record<string,readonly [string,string,string]>",
  "type Row=readonly [es:string,en:string,pt:string,fr:string];const A:readonly Row[]=[['Cerrar sesión','Sign out','Terminar sessão','Se déconnecter']]",
 ])assert.deepEqual(found(source),{strings:[],inlineProblems:[]},source);
});
test('the shape alone never exempts text: type, languages and entries must be complete',()=>{
 for(const source of [
  "const a={'Cerrar sesión':['Sesión','Contraseña','Dirección']}",
  "const a:Record<string,string[]>={'Cerrar sesión':['Sign out','Sair','Déconnexion']}",
  "const a:Record<string,{en:string;pt:string;fr:string}>={'Cerrar sesión':{en:'Sign out',pt:'Sair'}}",
  "import type {Row} from './otro.ts';const a:Record<string,Row>={'Cerrar sesión':['Sign out','Sair','Déconnexion']}",
 ])assert.ok(found(source).strings.includes('Cerrar sesión')||found(source).inlineProblems.length,source);
});
test('empty translations and changed placeholders inside a dictionary are problems',()=>{
 assert.deepEqual(found(ROW+"const A:Record<string,Row>={'Faltan {x} días':['{x} days left','','Il reste des jours']}").inlineProblems,['EMPTY_TEXT:pt/Faltan {x} días','PLACEHOLDERS:fr/Faltan {x} días']);
});
test('a screen is covered only for texts its own dictionary really has',()=>{
 const files={
  'lib/a.ts':ROW+"export const A:Record<string,Row>={'Cerrar sesión':['Sign out','Sair','Déconnexion']};export const aText=(l:string)=>(v:string)=>v;",
  'lib/b.ts':"import {aText} from './a.ts';export const bText=(l:string)=>aText(l);",
  'lib/c.ts':"export const cText=(l:string)=>(v:string)=>v;",
 };
 const screen=(module,body)=>{
  const file='app/x/page.tsx',all={...files,[file]:`import {${module}Text} from "../../lib/${module}";const t=${module}Text(locale);${body}`};
  return found(all[file],file,dictionaryLookups(Object.keys(all),f=>all[f])(file)).strings;
 };
 assert.deepEqual(screen('a',"t('Cerrar sesión')"),[]);
 assert.deepEqual(screen('b',"t(x?'Cerrar sesión':'Cerrar sesión')"),[]);
 assert.deepEqual(screen('a',"t('Sesión caducada')"),['Sesión caducada']);
 assert.deepEqual(screen('c',"t('Cerrar sesión')"),['Cerrar sesión']);
 assert.deepEqual(screen('a',"alert('Cerrar sesión')"),['Cerrar sesión']);
 assert.deepEqual(screen('a',"const b=<b>Cerrar sesión</b>"),['Cerrar sesión']);
});
