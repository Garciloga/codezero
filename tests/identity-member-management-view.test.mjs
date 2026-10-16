import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const ts=require('typescript');
const files=[
 'app/identity-access/organizations/[organizationId]/memberships/page.tsx',
 'app/identity-access/organizations/[organizationId]/memberships/membership-editor.tsx',
 'app/identity-access/organizations/page.tsx',
];
function parsed(path){
 const source=fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
 const file=ts.createSourceFile(path,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 assert.equal(file.parseDiagnostics.length,0,path+' must have valid TSX');
 return {source,file};
}
test('member management is an SSR-only scope and requires server-side checked directory',()=>{
 const {source}=parsed(files[0]);
 assert.match(source,/workspaceEnabled\(\)/);
 assert.match(source,/auth\.getUser\(\)/);
 assert.match(source,/readManageableMemberships\(client,user\.id,organizationId\)/);
 assert.match(source,/result\.status === 400 \|\| result\.status === 403/);
 assert.doesNotMatch(source,/createAdminSupabase/);
});
test('admin cannot edit owner account and actor cannot edit own account in UI',()=>{
 const server=parsed(files[0]).source;
 const editor=parsed(files[1]).source;
 assert.match(server,/member\.id === actorId/);
 assert.match(editor,/actorRole==='admin' && member\.role==='owner'/);
 assert.match(editor,/actorRole==='owner' \?/);
 assert.match(editor,/!active && !window\.confirm/);
 assert.match(editor,/credentials:'same-origin'/);
 assert.match(editor,/fetch\('\/api\/identity-access\/memberships\/update'/);
});
test('organizations list only shows access management link to owners or admins',()=>{
 const {source}=parsed(files[2]);
 assert.match(source,/\['owner','admin'\]\.includes\(organization\.role\)/);
 assert.match(source,/\+'\/memberships'/);
 assert.match(source,/method="post" action="\/api\/identity-access\/organizations\/select"/);
});
test('form uses native POST action with no credential-bearing query string',()=>{
 const {file}=parsed(files[1]);
 let count=0;
 function visit(node){
  if(ts.isJsxOpeningElement(node)&&node.tagName.getText(file)==='form'){
   count++;
   const values=new Map(node.attributes.properties.filter(ts.isJsxAttribute).map(p=>[p.name.getText(file),p.initializer]));
   assert.equal(values.get('method')?.text,'post');
   assert.equal(values.get('action')?.text,'/api/identity-access/memberships/update');
  }
  ts.forEachChild(node,visit);
 }
 visit(file);assert.equal(count,1);
});
