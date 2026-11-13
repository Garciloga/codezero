import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {loadTs} from './load-typescript.mjs';
export const flushPresence=async()=>{await new Promise(r=>setImmediate(r));await new Promise(r=>setImmediate(r));};
function nodes(tree,predicate){
 if(!tree||typeof tree!=='object')return [];
 if(Array.isArray(tree))return tree.flatMap(child=>nodes(child,predicate));
 return [...(predicate(tree)?[tree]:[]),...nodes(tree.props?.children,predicate)];
}
export async function presenceInboxFixture({file='app/asistencia/equipo/presence-review-inbox.tsx',canEdit=true}={}){
 const slots=[],effects=[],posts=[],reads=[],pending=[],readPending=[];let cursor=0,mounted=false,holdReads=false;
 const items=['one','two','self'].map(id=>({id,employee_id:'employee-'+id,employeeName:'Employee '+id,
  recorded_at_utc:'2026-11-13T00:00:00Z',reason:'Synthetic provisional evidence',radius_meters:100,
  distance_meters:150,accuracy_meters:10,self:id==='self'}));
 const originalFetch=globalThis.fetch;
 globalThis.fetch=async(url,options)=>{
  if(options.method==='POST'){
   posts.push({url,options,body:JSON.parse(options.body)});
   return new Promise((resolve,reject)=>pending.push({resolve,reject}));
  }
  reads.push({url,options});
  if(holdReads)return new Promise(resolve=>readPending.push(resolve));
  return Response.json({items});
 };
 try{
  const hooks={...React,
   useState(initial){const i=cursor++;if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial;
    return[slots[i],value=>{slots[i]=typeof value==='function'?value(slots[i]):value;}];},
   useRef(initial){const i=cursor++;return slots[i]??={current:initial};},
   useCallback:fn=>fn,useEffect:fn=>{if(!mounted)effects.push(fn);},
  };
  const Component=loadTs(file,{react:hooks,'../asistencia.module.css':new Proxy({},{get:(_,key)=>String(key)})}).PresenceReviewInbox;
  const render=()=>{cursor=0;const tree=Component({organizationId:'organization-fixture',canEdit});mounted=true;return tree;};
  render();for(const effect of effects)effect();await flushPresence();
  return{posts,reads,render,html:()=>renderToStaticMarkup(render()),
   buttons:()=>nodes(render(),n=>n.type==='button'),
   note:(index,value)=>nodes(render(),n=>n.type==='input')[index].props.onChange({target:{value}}),
   holdReads:()=>{holdReads=true;},releaseRead:(i=0,result={items},status=200)=>readPending[i](Response.json(result,{status})),
   resolve:(i,result={},status=200)=>pending[i].resolve(Response.json(result,{status})),
   malformed:i=>pending[i].resolve(new Response('{',{status:200})),
   reject:i=>pending[i].reject(Error('SYNTHETIC_NETWORK')),
   dispose:()=>{globalThis.fetch=originalFetch;},
  };
 }catch(error){globalThis.fetch=originalFetch;throw error;}
}
