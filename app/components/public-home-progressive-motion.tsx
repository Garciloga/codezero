'use client';

import {useEffect} from 'react';

/**
 * Scroll-led presentation for the PUBLIC landing page (/), never /inicio.
 *
 * Progressive enhancement: all content is visible in the server-rendered HTML.
 * No scroll listeners, fixed overlays, external animation packages or blocking
 * zero-opacity CSS. The IntersectionObserver only triggers each scene once.
 */
export default function PublicHomeProgressiveMotion(){
  useEffect(()=>{
    const home=document.querySelector<HTMLElement>('main.public-home');
    if(!home || typeof IntersectionObserver==='undefined' || typeof Element.prototype.animate!=='function')return;

    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const highContrast=matchMedia('(prefers-contrast: more)').matches || matchMedia('(forced-colors: active)').matches;
    const saveData=(navigator as Navigator&{connection?:{saveData?:boolean}}).connection?.saveData===true;
    if(reduced || highContrast || saveData)return;

    const touch=matchMedia('(hover:none) and (pointer:coarse)').matches;
    const animations:Animation[]=[];
    const scenes=Array.from(home.querySelectorAll<HTMLElement>(
      ':scope > section, :scope > .public-close, :scope > .public-prisma-tree, .g26-mobile-home > section, .g26-mobile-home > .g26-mobile-trust-line'
    )).filter(element=>element.getClientRects().length>0);
    if(!scenes.length)return;

    const order=new Map(scenes.map((element,index)=>[element,index]));
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries){
        if(!entry.isIntersecting)continue;
        observer.unobserve(entry.target);
        const element=entry.target as HTMLElement;
        const index=order.get(element)??0;

        // Android/WebView: opacity only; large transformed layers can stutter.
        // Desktop: a restrained upward reveal, retaining layout and glass effects.
        const frames=touch
          ? [{opacity:.82},{opacity:1}]
          : [{opacity:.66,transform:'translate3d(0,22px,0)'},{opacity:1,transform:'translate3d(0,0,0)'}];
        animations.push(element.animate(frames,{
          duration:touch?310:650,
          delay:Math.min(index%3,2)*(touch?35:60),
          easing:'cubic-bezier(.22,1,.36,1)',
        }));

        // The public Prisma illustration is the only nested scene: connections
        // and example nodes emerge in sequence without touching decision state.
        if(element.id==='arbol-interactivo' && !touch){
          const connections=element.querySelector<SVGSVGElement>('.ppt-links');
          if(connections){
            animations.push(connections.animate(
              [{opacity:.25},{opacity:1}],
              {duration:1100,delay:160,easing:'ease-out'}
            ));
          }
          element.querySelectorAll<HTMLElement>('.ppt-node').forEach((node,nodeIndex)=>{
            if(nodeIndex>18)return;
            animations.push(node.animate(
              [{opacity:.4},{opacity:1}],
              {duration:520,delay:210+nodeIndex*42,easing:'ease-out'}
            ));
          });
        }
      }
    },{threshold:.08,rootMargin:'0px 0px -7% 0px'});

    scenes.forEach(scene=>observer.observe(scene));
    return ()=>{
      observer.disconnect();
      animations.forEach(animation=>animation.cancel());
    };
  },[]);
  return null;
}
