'use client';
import {useRef,useState,type CSSProperties} from 'react';
import {commandScene,type CommandPerson} from '../../../lib/organization-command';
import LocalizedContent from '../localization/client';
type Gesture={x:number;y:number;rx:number;ry:number;px:number;py:number}|null;
export default function OrganizationCommandScene({people,spatial,selected,onSelect}:{people:CommandPerson[];spatial:boolean;selected:string|null;onSelect:(id:string)=>void}){
 const layout=commandScene(people,spatial);
 const [zoom,setZoom]=useState(1),[rx,setRx]=useState(-8),[ry,setRy]=useState(0),[px,setPx]=useState(0),[py,setPy]=useState(0),[action,setAction]=useState<'rotate'|'pan'>('rotate');
 const gesture=useRef<Gesture>(null),pointers=useRef(new Map<number,{x:number;y:number}>()),pinch=useRef<{distance:number;zoom:number}|null>(null);
 const clamp=(value:number)=>Math.max(.4,Math.min(1.8,value));
 const clear=()=>{gesture.current=null;pinch.current=null;pointers.current.clear();};
 return <LocalizedContent><div className="gx-command-scene">
  <p>Arrastra el fondo para girar o desplazar. Usa dos dedos o el control de zoom para acercar. La lista conserva todos los datos sin movimiento.</p>
  <div className="gx-command-controls"><label>Acción táctil<select aria-label="Acción táctil" value={spatial?action:'pan'} onChange={e=>setAction(e.target.value as 'rotate'|'pan')} disabled={!spatial}><option value="rotate">Girar</option><option value="pan">Desplazar</option></select></label><label>Zoom<input type="range" aria-label="Zoom del organigrama" min="0.4" max="1.8" step="0.05" value={zoom} onChange={e=>setZoom(Number(e.target.value))}/></label><button type="button" onClick={()=>{setZoom(1);setRx(-8);setRy(0);setPx(0);setPy(0);clear();}}>Restablecer vista</button></div>
  <div className="gx-command-viewport" tabIndex={0} role="region" aria-label="Mapa de jerarquía navegable" onKeyDown={e=>{if(e.target!==e.currentTarget)return;const delta=e.shiftKey?40:15;if(e.key==='ArrowLeft'){setPx(p=>p+delta);e.preventDefault();}if(e.key==='ArrowRight'){setPx(p=>p-delta);e.preventDefault();}if(e.key==='ArrowUp'){setPy(p=>p+delta);e.preventDefault();}if(e.key==='ArrowDown'){setPy(p=>p-delta);e.preventDefault();}}}
   onPointerDown={e=>{if((e.target as Element).closest('button'))return;e.currentTarget.setPointerCapture(e.pointerId);pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.current.size===2){const [a,b]=[...pointers.current.values()];pinch.current={distance:Math.hypot(a.x-b.x,a.y-b.y),zoom};gesture.current=null;}else gesture.current={x:e.clientX,y:e.clientY,rx,ry,px,py};}}
   onPointerMove={e=>{if(!pointers.current.has(e.pointerId))return;pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.current.size===2&&pinch.current){const [a,b]=[...pointers.current.values()];if(pinch.current.distance>0)setZoom(clamp(pinch.current.zoom*Math.hypot(a.x-b.x,a.y-b.y)/pinch.current.distance));return;}const g=gesture.current;if(!g)return;const dx=e.clientX-g.x,dy=e.clientY-g.y;if(spatial&&action==='rotate'){setRx(Math.max(-45,Math.min(45,g.rx-dy*.2)));setRy(Math.max(-70,Math.min(70,g.ry+dx*.2)));}else{setPx(g.px+dx);setPy(g.py+dy);}}}
   onPointerUp={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);clear();}} onPointerCancel={clear} onLostPointerCapture={clear}>
   <div className="gx-command-canvas" style={{width:layout.width,height:layout.height,transform:`translate(${px}px,${py}px) scale(${zoom}) rotateX(${spatial?rx:0}deg) rotateY(${spatial?ry:0}deg)`} as CSSProperties}>
    {layout.edges.map(edge=><i aria-hidden="true" key={edge.id} className="gx-command-edge" style={{width:edge.length,transform:`translate3d(${edge.x}px,${edge.y}px,${edge.z}px) rotateZ(${edge.rotateZ}rad) rotateY(${edge.rotateY}rad)`}}/>)}
    {layout.positions.map(position=>{const person=people.find(p=>p.id===position.id)!;return <button key={person.id} type="button" className="gx-command-person gx-command-scene-person" data-person-id={person.id} aria-pressed={selected===person.id} aria-controls="org-command-detail" onClick={()=>onSelect(person.id)} style={{transform:`translate3d(${position.x}px,${position.y}px,${position.z}px)`}}><strong translate="no">{person.name}</strong><span translate="no">{person.position??''}</span><small>{person.cycle?'Jerarquía por revisar':person.outsideParent?'Responsable fuera del alcance visible':person.parentId?<span>Con jefatura registrada</span>:<span>Sin jefe directo registrado</span>}</small></button>;})}
   </div>
  </div>
  <p>En el mapa enfocado puedes usar las flechas del teclado para desplazar la vista.</p>
 </div></LocalizedContent>;
}
