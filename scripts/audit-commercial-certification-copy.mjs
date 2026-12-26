import {readdirSync,readFileSync,statSync,existsSync} from 'node:fs';
import {join,extname,relative} from 'node:path';

const root=process.cwd();
const extensions=new Set(['.ts','.tsx','.js','.mjs','.jsx','.json','.html','.mdx']);
const directories=['app','lib','public','mobile'];
const unsupportedCopy=[
  /(?:comercial\w*|commercial\w*|commerci\w*)[^.!?\n]{0,90}(?:certific\w*|certif\w*)/iu,
  /(?:certific\w*|certif\w*)[^.!?\n]{0,90}(?:comercial\w*|commercial\w*|commerci\w*)/iu,
  /(?:no|not|não|pas|sans)[^.!?\n]{0,65}(?:versi[oó]n|version|versão)[^.!?\n]{0,45}(?:certific\w*|certif\w*)[^.!?\n]{0,40}(?:Google Play|commercial|comercial)/iu,
];
const violations=[];
const internalOfferQuerySources=new Set([
 'lib/commercial/custom-offer-server.ts',
 'lib/commercial/custom-offer-scope-server.ts',
 'lib/commercial/custom-offer-checkout-server.ts'
]);
function check(value,path,kind){
 if(typeof value!=='string')return;
 // This exact database table identifier is not user-facing certification copy.
 // Keep checking every other string in these files, including all actual copy.
 if(kind==='source'&&internalOfferQuerySources.has(path)){
  value=value.replace(/\.from\(\s*(['"])custom_commercial_offer_certifications\1\s*\)/g,'.from("[internal_table]")');
 }
 // The data contract lists the same table by name.
 if(kind==='source'&&path==='lib/data-contract.ts')value=value.replace(/\bcustom_commercial_offer_certifications\b/g,'[internal_table]');
 // Fiscal registration certificates are unrelated to commercial product certification.
 if(/nome comercial legal[^.!?\n]{0,95}certificado de regis(?:to|tro) fiscal/i.test(value))return;
 for(const pattern of unsupportedCopy){
  const match=value.match(pattern);
  if(match){
   violations.push({path,kind,fragment:match[0].slice(0,140)});
   break;
  }
 }
}
function inspectJSON(value,path,trail=''){
 if(Array.isArray(value)){value.forEach((entry,i)=>inspectJSON(entry,path,trail+'['+i+']'));return;}
 if(value && typeof value==='object'){
  for(const [key,entry] of Object.entries(value)){
   check(key,path,'key '+trail);
   inspectJSON(entry,path,trail+'.'+key.slice(0,50));
  }
  return;
 }
 check(value,path,'value '+trail);
}
function walk(dir){
 if(!existsSync(dir))return;
 for(const entry of readdirSync(dir,{withFileTypes:true})){
  if(entry.name.startsWith('.')||entry.name==='node_modules')continue;
  const path=join(dir,entry.name);
  if(entry.isDirectory()){walk(path);continue;}
  if(!entry.isFile()||!extensions.has(extname(path)))continue;
  const display=relative(root,path),body=readFileSync(path,'utf8');
  if(extname(path)==='.json'){
   try{inspectJSON(JSON.parse(body),display)}catch(error){
    throw new Error('Invalid JSON '+display+': '+String(error));
   }
  }else{
   // Product copy is authored in contiguous sentence fragments. Strip tags
   // that separate words, but never rewrite files or hide legal notices.
   check(body.replace(/<[^>]*>/g,' '),display,'source');
  }
 }
}
for(const dir of directories)walk(join(root,dir));
if(violations.length){
 console.error('Unsupported commercial-certification copy found in product sources:');
 for(const x of violations.slice(0,45))console.error(x.path+' ['+x.kind+']: '+x.fragment);
 if(violations.length>45)console.error('... and '+(violations.length-45)+' more.');
 process.exitCode=1;
}else{
 console.log('PASS: no commercial-certification disclaimers in user-facing product sources.');
}
