import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {loadTs} from './load-typescript.mjs';
export function findOvertime(tree,predicate){
 if(!tree||typeof tree!=='object')return null;
 if(Array.isArray(tree))return tree.map(child=>findOvertime(child,predicate)).find(Boolean);
 return predicate(tree)?tree:findOvertime(tree.props?.children,predicate);
}
export function overtimeRequestFixture(file='app/asistencia/overtime-request.tsx'){
 const slots=[],posts=[],settlers=[];let cursor=0;
 const hooks={...React,
  useState(initial){const i=cursor++;if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial;
   return[slots[i],value=>{slots[i]=typeof value==='function'?value(slots[i]):value;}];},
  useRef(initial){const i=cursor++;return slots[i]??={current:initial};},
  useCallback:fn=>fn,useEffect:()=>{},
 };
 const Component=loadTs(file,{react:hooks,'./asistencia.module.css':new Proxy({},{get:(_,key)=>String(key)}),
  './api':{explain:code=>'Existing error: '+code,postJson:(url,body)=>{
   posts.push({url,body});return new Promise((resolve,reject)=>settlers.push({resolve,reject}));
  }},
 }).OvertimeRequest;
 const render=()=>{cursor=0;return Component({organizationId:'organization-fixture'});};
 const control=(type)=>findOvertime(render(),node=>node.type===type);
 render();
 return{posts,render,html:()=>renderToStaticMarkup(render()),
  change:(type,value)=>control(type).props.onChange({target:{value}}),
  hours:value=>findOvertime(render(),node=>node.type==='input'&&node.props.type==='number').props.onChange({target:{value}}),
  submit:()=>control('form').props.onSubmit({preventDefault(){}}),
  handler:()=>control('form').props.onSubmit,
  resolve:(i,result={ok:true,data:{status:'PENDING'}})=>settlers[i].resolve(result),
  reject:i=>settlers[i].reject(Error('SYNTHETIC_FAILURE')),
 };
}
