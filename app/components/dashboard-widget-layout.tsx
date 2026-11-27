'use client';
import {useEffect,useState,useId,useRef,type ReactNode} from 'react';
import {parseWidgetLayout,moveWidget,widgetStorageKey,type WidgetLayout} from '../../lib/dashboard-widgets';
import {DASHBOARD_WIDGET_LABELS as WIDGETS} from '../../lib/localization/dashboard-widget-labels';
import {useLanguage} from './localization/provider';
import LocalizedContent from './localization/client';
import { Button } from "../ui";
export type DashboardWidget={id:string;title:string;content:ReactNode};
export default function DashboardWidgetLayout({account,scope,widgets,defaultExpanded=[]}:{account:string;scope:string;widgets:DashboardWidget[];defaultExpanded?:readonly string[]}){
 const {t}=useLanguage();
 const instance=useId(),moved=useRef<string|null>(null);
 const ids=widgets.map(w=>w.id),signature=JSON.stringify(ids),key=widgetStorageKey(account,scope);
 const [saved,setSaved]=useState<{key:string;signature:string;layout:WidgetLayout}|null>(null);
 const [expanded,setExpanded]=useState<{key:string;ids:string[]}>({key,ids:defaultExpanded.filter(id=>ids.includes(id))});
 const ready=saved?.key===key&&saved.signature===signature;
 const layout=ready?saved.layout:parseWidgetLayout(null,ids);
 useEffect(()=>{
  let value:unknown=null;try{value=JSON.parse(localStorage.getItem(key)??'null');}catch{}
  setSaved({key,signature,layout:parseWidgetLayout(value,JSON.parse(signature))});
 },[key,signature]);
 const save=(next:WidgetLayout)=>{setSaved({key,signature,layout:next});try{localStorage.setItem(key,JSON.stringify(next));}catch{}};
 const visible=layout.order.filter(id=>!layout.hidden.includes(id));
 const orderSignature=layout.order.join('|');
 useEffect(()=>{const id=moved.current;if(!id)return;const direction=orderSignature.split('|').indexOf(id)===0?'down':'up';document.getElementById(instance+'-'+id+'-'+direction)?.focus();moved.current=null;},[orderSignature,instance]);
 return <LocalizedContent><div className="gx-dashboard-widgets">
  <details className="gx-dashboard-settings"><summary>Organizar widgets</summary><fieldset disabled={!ready}><legend>Orden y visibilidad del panel</legend>
   {layout.order.map((id,index)=>{const widget=widgets.find(w=>w.id===id);return widget?<div className="gx-dashboard-setting" key={id}><label><input type="checkbox" checked={!layout.hidden.includes(id)} onChange={event=>save({...layout,hidden:event.target.checked?layout.hidden.filter(x=>x!==id):[...layout.hidden,id]})}/>{widget.title}</label><div><Button variant="secondary" id={instance+'-'+id+'-up'} disabled={index===0} aria-label={t(WIDGETS.up)+': '+t(widget.title)} onClick={()=>move(-1,id)}>↑</Button><Button variant="secondary" id={instance+'-'+id+'-down'} disabled={index===layout.order.length-1} aria-label={t(WIDGETS.down)+': '+t(widget.title)} onClick={()=>move(1,id)}>↓</Button></div></div>:null;})}
   <Button variant="secondary" onClick={()=>save(parseWidgetLayout(null,ids))}>Restablecer widgets</Button>
  </fieldset><p>Se guarda solo el diseño en este navegador, por cuenta y organización. Los errores de lectura permanecen visibles.</p></details>
  {!visible.length&&<p role="status">Todos los widgets están ocultos. Puedes restablecerlos en Organizar widgets.</p>}
  {visible.map(id=>{const widget=widgets.find(w=>w.id===id),open=expanded.key===key?expanded.ids.includes(id):defaultExpanded.includes(id);return widget?<details key={id} open={open} className="gx-dashboard-widget" data-widget-id={id} onToggle={event=>{const nextOpen=event.currentTarget.open;setExpanded(previous=>{const ids=previous.key===key?previous.ids:[];if(ids.includes(id)===nextOpen)return previous;return {key,ids:nextOpen?[...ids,id]:ids.filter(x=>x!==id)};});}}><summary>{widget.title}</summary>{open&&<div className="gx-dashboard-widget-body">{widget.content}</div>}</details>:null;})}
 </div></LocalizedContent>;
 function move(direction:-1|1,id:string){moved.current=id;save(moveWidget(layout,id,direction));}
}
