const fs=require('fs'),path=require('path'),vm=require('vm');
const babel=require(process.env.ORBIT_QA_BABEL);
const root=path.resolve(__dirname,'../../..'),cache=new Map(),css=[];
function vendor(name){const f=path.resolve(process.env.ORBIT_QA_VENDOR_DIR,name+'.cjs');if(cache.has(f))return cache.get(f);const m={exports:{}};cache.set(f,m.exports);new Function('require','module','exports',fs.readFileSync(f,'utf8'))(id=>id.includes('scheduler')?vendor('scheduler'):id.includes('react-dom')?vendor('dom'):vendor('react'),m,m.exports);cache.set(f,m.exports);return m.exports;}
const overrides=new Map();
const React=vendor('react'),dom=vendor('server'),jsx=vendor('jsx');
const cssMap=(file)=>{let text=fs.readFileSync(file,'utf8');const prefix=path.basename(file).replace(/\W/g,'_')+'_';const names={};text=text.replace(/\.([a-zA-Z_][\w-]*)/g,(all,n)=>{names[n]=prefix+n;return '.'+prefix+n;});text=text.replace(/:global\(([^)]+)\)/g,'$1');css.push(text);return names;};
function load(file){file=path.resolve(file);if(cache.has(file))return cache.get(file);let src=fs.readFileSync(file,'utf8');src=src.replace(/import\s+(\w+)\s+from\s+['"]([^'"]+\.css)['"];?/g,(_,name,ref)=>'const '+name+'='+JSON.stringify(cssMap(path.resolve(path.dirname(file),ref)))+';');
const code=babel.babelTransform(src,file,false,[],[]).code;const m={exports:{}};cache.set(file,m.exports);
const req=id=>{if(overrides.has(id))return overrides.get(id);if(id==='react')return React;if(id==='react/jsx-runtime')return jsx;if(id==='next/link')return function Link({prefetch,children,...props}){return React.createElement('a',props,children);};if(id.endsWith('detroid/server'))return {detroidEnabled:()=>true};if(id.endsWith('line-icon'))return function Icon(){return React.createElement('svg',{viewBox:'0 0 24 24','aria-hidden':true},React.createElement('circle',{cx:12,cy:12,r:8,fill:'none',stroke:'currentColor',strokeWidth:1.5}));};if(id.startsWith('.')){const p=path.resolve(path.dirname(file),id);const target=['', '.tsx','.ts','.mjs'].map(ext=>p+ext).find(p=>fs.existsSync(p));if(target)return load(target);}throw Error('Unmocked QA dependency: '+id);};
new Function('require','module','exports',code)(req,m,m.exports);cache.set(file,m.exports);return m.exports;}

module.exports={load,React,dom,css,vendor,override:(id,value)=>overrides.set(id,value)};
