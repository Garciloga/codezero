import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {loadTs} from './load-typescript.mjs';
export function boardNodes(tree,predicate){
 if(!tree||typeof tree!=='object')return [];
 if(Array.isArray(tree))return tree.flatMap(child=>boardNodes(child,predicate));
 return [...(predicate(tree)?[tree]:[]),...boardNodes(tree.props?.children,predicate)];
}
export const boardKinds=['ExceptionsBoard','CorrectionReview','PeriodLock','PeriodForm'];
export function boardActionFixture(kind,{file='app/asistencia/equipo/board.tsx',resume=false}={}){
 const slots=[],calls=[],pending=[];let cursor=0,refreshes=0;
 const hooks={...React,
  useState(initial){const i=cursor++;if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial;
   return[slots[i],value=>{slots[i]=typeof value==='function'?value(slots[i]):value;}];},
  useRef(initial){const i=cursor++;return slots[i]??={current:initial};},
 };
 const request=(type,args)=>{calls.push({type,args});return new Promise((resolve,reject)=>pending.push({resolve,reject}));};
 const Component=loadTs(file,{react:hooks,'next/navigation':{useRouter:()=>({refresh(){refreshes++;}})},
  '../asistencia.module.css':new Proxy({},{get:(_,key)=>String(key)}),
  '../api':{explain:code=>'Existing error: '+code,postJson:(...args)=>request('POST',args)},
  './actions':{createPeriod:(...args)=>request('ACTION',args)},
 })[kind];
 const props={organizationId:'organization-fixture',id:'correction-fixture',periodId:'period-fixture',resume,
  items:[{id:'exception-other',who:'Other employee',self:false,label:'Synthetic anomaly',severity:'HIGH',at:'2026-11-13',blocks:true,detail:''},
   {id:'exception-self',who:'Own anomaly',self:true,label:'Own anomaly',severity:'LOW',at:'2026-11-13',blocks:false,detail:''}]};
 const render=()=>{cursor=0;return Component(props);};
 const nodes=predicate=>boardNodes(render(),predicate);
 const button=(index=0)=>nodes(n=>n.type==='button')[index];
 const form=()=>nodes(n=>n.type==='form')[0];
 const prepare=()=>{
  if(kind==='ExceptionsBoard')nodes(n=>n.type==='input'&&n.props.type==='checkbox')[0].props.onChange({target:{checked:true}});
  if(kind==='PeriodForm')for(const [label,value]of [['Inicio','2026-11-01'],['Fin','2026-11-15'],['Fecha de pago','2026-11-16']])
   nodes(n=>n.props?.['aria-label']===label)[0].props.onChange({target:{value}});
 };
 return{calls,render,nodes,button,prepare,html:()=>renderToStaticMarkup(render()),refreshes:()=>refreshes,
  handler:()=>{if(kind!=='PeriodForm')return button().props.onClick;const submit=form().props.onSubmit;return()=>submit({preventDefault(){}});},
  resolve:(i,result)=>pending[i].resolve(result),reject:i=>pending[i].reject(Error('SYNTHETIC_FAILURE')),
  success:()=>kind==='ExceptionsBoard'?{ok:true,data:{results:[{status:'RESOLVED'}]}}:
   kind==='PeriodLock'?{ok:true,data:{csv:'synthetic,csv',employees:1}}:kind==='PeriodForm'?{ok:true}:{ok:true,data:{}},
  failure:()=>kind==='PeriodForm'?{ok:false,error:'Existing action error'}:{ok:false,code:'FORBIDDEN'},
 };
}
