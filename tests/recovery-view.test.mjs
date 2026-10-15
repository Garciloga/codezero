import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import ts from 'typescript';
function page(path){
 const src=fs.readFileSync(new URL(path,import.meta.url),'utf8');
 const output=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const exports={};new Function('require','exports',output)(name=>{
  if(name==='react')return React;if(name==='react/jsx-runtime')return requireJsx;
  if(name==='next/link')return {default:({href,children,...props})=>React.createElement('a',{href,...props},children)};
  if(name.includes('localization/client'))return {default:({children})=>children};
  if(name.endsWith('/supabase'))return {createBrowserSupabase:()=>({auth:{}})};
  if(name.includes('account-password-policy'))return {MINIMUM_NEW_PASSWORD_LENGTH:12};
  return {};
 },exports);return exports.default;
}
import * as requireJsx from 'react/jsx-runtime';
test('recovery request has a labelled email field, neutral instructions and a return link',()=>{
 const html=renderToStaticMarkup(React.createElement(page('../app/(public)/recover-access/page.tsx')));
 assert.match(html,/Recupera tu acceso/);assert.match(html,/Si corresponde a una cuenta/);assert.match(html,/for="recovery-email"/);assert.match(html,/autoComplete="email"/);assert.match(html,/Enviar instrucciones/);assert.match(html,/href="\/login"/);assert.match(html,/min-height:44px/);
});
test('reset initially checks the link and never renders a password form for an ordinary session',()=>{
 const html=renderToStaticMarkup(React.createElement(page('../app/reset-password/page.tsx')));
 assert.match(html,/Verificando el enlace/);assert.ok(!html.includes('type="password"'));assert.ok(!html.includes('Tu contraseña se actualizó'));
});
