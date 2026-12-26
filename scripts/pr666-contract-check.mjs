/** Check that this design patch preserves existing form/accessibility contracts. */
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import ts from 'typescript';
const base=process.argv[2]||'81c175ec3fba150b025cada8fff9737f159780e0';
const files=execFileSync('git',['diff','--name-only',base,'--','app'],{encoding:'utf8'}).trim().split('\n').filter(f=>f.endsWith('.tsx'));
function attrs(file,source){
 const ast=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX),out=[];
 function visit(node){if(ts.isJsxAttribute(node)){
  const name=node.name.getText(ast);
  if(['name','action','method'].includes(name)||/^(aria|data)-/.test(name))out.push(node.getText(ast));
 }ts.forEachChild(node,visit);}
 visit(ast);return JSON.stringify(out);
}
for(const file of files){
 const original=execFileSync('git',['show',`${base}:${file}`],{encoding:'utf8'}),current=fs.readFileSync(file,'utf8');
 if(attrs(file,original)!==attrs(file,current))throw Error(`Contract changed: ${file}`);
}
const html='public/experience-center/index.html';
const original=execFileSync('git',['show',`${base}:${html}`],{encoding:'utf8'}),current=fs.readFileSync(html,'utf8');
if(original.replace(/<style>[\s\S]*?<\/style>/,'')!==current.replace(/<style>[\s\S]*?<\/style>/,''))throw Error('Demo changed outside CSS');
console.log(`${files.length} TSX form/data/aria contracts unchanged; Experience Center unchanged outside CSS`);
