import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const root=path.resolve(new URL("..",import.meta.url).pathname);
function visit(folder,output=[]){
 for(const f of fs.readdirSync(folder,{withFileTypes:true})){
   const name=path.join(folder,f.name);
   if(f.isDirectory())visit(name,output);
   else if(/\.(tsx?|mjs)$/.test(f.name))output.push(name);
 }
 return output;
}
test("Unreviewed Spanish Faro fixture is referenced only by disabled internal owner preview",()=>{
 const app=visit(path.join(root,"app"));
 const imports=app.filter(f=>fs.readFileSync(f,"utf8").includes("garciloga4-synthetic-workbench"));
 assert.deepEqual(imports.map(p=>path.relative(root,p).replaceAll("\\","/")),
  ["app/internal/faro-lab-preview/page.tsx"]);
 const source=fs.readFileSync(imports[0],"utf8");
 assert.match(source,/GARCILOGA_FARO_INTERNAL_PREVIEW!=="1"\)notFound\(\)/);
 assert.match(source,/session\.profile\.role!=="owner"\)notFound\(\)/);
 const facade=fs.readFileSync(path.join(root,"lib/garciloga4-synthetic-workbench.ts"),"utf8");
 assert.match(facade,/docs\/academy\/garciloga4-synthetic-workbench-content\.DRAFT\.ts/);
});
