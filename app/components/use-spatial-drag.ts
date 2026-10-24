'use client';
import {useRef,type PointerEvent,type KeyboardEvent,type MouseEvent} from 'react';

type Options={enabled:boolean;value:number;min:number;max:number;step:number;initial:number;onChange:(value:number)=>void};
/** Horizontal drag leaves vertical page scrolling and browser pinch zoom available. */
export function useSpatialDrag({enabled,value,min,max,step,initial,onChange}:Options){
 const gesture=useRef<{id:number;x:number;y:number;value:number;dragged:boolean}|null>(null);
 const suppressClick=useRef(false);
 const clamp=(next:number)=>Math.max(min,Math.min(max,next));
 function onPointerDown(event:PointerEvent<HTMLElement>){
  suppressClick.current=false;
  if(!enabled||!event.isPrimary||event.button!==0)return;
  gesture.current={id:event.pointerId,x:event.clientX,y:event.clientY,value,dragged:false};
 }
 function onPointerMove(event:PointerEvent<HTMLElement>){
  const start=gesture.current;if(!enabled||!start||start.id!==event.pointerId)return;
  const dx=event.clientX-start.x,dy=event.clientY-start.y;
  if(!start.dragged){
   if(Math.abs(dy)>Math.abs(dx)&&Math.abs(dy)>8){gesture.current=null;return;}
   if(Math.abs(dx)<8)return;
   start.dragged=true;event.currentTarget.setPointerCapture(event.pointerId);
  }
  onChange(clamp(start.value+dx*step/12));
 }
 function finish(event:PointerEvent<HTMLElement>){
  const start=gesture.current;if(!start||start.id!==event.pointerId)return;
  suppressClick.current=start.dragged;gesture.current=null;
  if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);
 }
 function onClickCapture(event:MouseEvent<HTMLElement>){if(suppressClick.current&&event.detail>0){suppressClick.current=false;event.preventDefault();event.stopPropagation();}}
 function onKeyDown(event:KeyboardEvent<HTMLElement>){
  if(!enabled||event.target!==event.currentTarget)return;
  if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();onChange(clamp(value+(event.key==='ArrowRight'?step:-step)));}
  else if(event.key==='Home'){event.preventDefault();onChange(initial);}
 }
 return {onPointerDown,onPointerMove,onPointerUp:finish,onPointerCancel:finish,onLostPointerCapture:finish,onClickCapture,onKeyDown};
}
