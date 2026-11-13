import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {loadTs} from './load-typescript.mjs';
export function inboxNodes(tree,type){
 if(!tree||typeof tree!=='object')return [];
 if(Array.isArray(tree))return tree.flatMap(child=>inboxNodes(child,type));
 return [...(tree.type===type?[tree]:[]),...inboxNodes(tree.props?.children,type)];
}
export function overtimeInboxFixture({file='app/asistencia/equipo/overtime-inbox.tsx',canEdit=true}={}){
 const slots=[],posts=[],pending=[];let cursor=0,refreshes=0;
 const hooks={...React,
  useState(initial){const i=cursor++;if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial;
   return[slots[i],value=>{slots[i]=typeof value==='function'?value(slots[i]):value;}];},
  useRef(initial){const i=cursor++;return slots[i]??={current:initial};},
 };
 const Component=loadTs(file,{react:hooks,'next/navigation':{useRouter:()=>({refresh(){refreshes++;}})},
  '../asistencia.module.css':new Proxy({},{get:(_,key)=>String(key)}),
  '../api':{explain:code=>'Existing error: '+code,postJson:(url,body)=>{
   posts.push({url,body});return new Promise((resolve,reject)=>pending.push({resolve,reject}));
  }},
 }).OvertimeInbox;
 const items=['one','two'].map((id,index)=>({id,employeeId:'employee-'+id,employeeName:'Employee '+id,
  workDate:'2026-11-13',minutes:60,reason:'Synthetic reason',stage:index+1,createdAt:'2026-11-13T00:00:00Z'}));
 const render=()=>{cursor=0;return Component({organizationId:'organization-fixture',items,canEdit});};
 return{posts,render,html:()=>renderToStaticMarkup(render()),refreshes:()=>refreshes,
  buttons:()=>inboxNodes(render(),'button'),resolve:(i,result={ok:true,data:{}})=>pending[i].resolve(result),
  reject:i=>pending[i].reject(Error('SYNTHETIC_FAILURE'))};
}
