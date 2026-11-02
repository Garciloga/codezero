'use client';

import {useEffect} from 'react';

/**
 * Public landing (/) only. Each visible scene stages its existing content
 * on first entry; nothing is hidden in HTML or requires scroll for access.
 * Small child layers animate on Android, never a full WebView page surface.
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
      ':scope > section, :scope > .public-stats, :scope > .public-close, :scope > .g26-mobile-home > section, :scope > .g26-mobile-home > .g26-mobile-trust-line, :scope > .g26-mobile-home > .g26-mobile-metrics, :scope > .g26-mobile-home > .g26-mobile-resume'
    )).filter(element=>element.getClientRects().length>0);

    const play=(element:Element,frames:Keyframe[],options:KeyframeAnimationOptions)=>{
      animations.push(element.animate(frames,options));
    };

    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries){
        if(!entry.isIntersecting)continue;
        observer.unobserve(entry.target);
        const element=entry.target as HTMLElement;

        // Touch: opacity only on the section; individual small children get
        // stronger staggered movement. Avoid full-width WebView transforms.
        const sceneFrames=touch
          ? [{opacity:.56},{opacity:1}]
          : [{opacity:.42,transform:'translate3d(0,28px,0)'},{opacity:1,transform:'translate3d(0,0,0)'}];
        play(element,sceneFrames,{
          duration:touch?620:810,
          easing:'cubic-bezier(.16,1,.3,1)'
        });

        const details=element.matches('.g26-mobile-hero')
          ? '.g26-mobile-overline, .g26-mobile-hero-copy, .g26-mobile-glass-journey, .g26-mobile-hero-actions, .g26-mobile-hero-art'
          :element.matches('.public-hero')
          ? '.public-eyebrow, h1, .public-actions, .launch-preview'
          :element.matches('.g26-mobile-metrics')
          ? '.g26-mobile-metric'
          :element.matches('.g26-mobile-benefits')
          ? '.g26-mobile-section-title, .g26-mobile-feature'
          :element.matches('.g26-mobile-continue')
          ? '.g26-mobile-section-title, .g26-mobile-resume'
          :':scope > h2, :scope > p, :scope > .grid > article, :scope > .editorial-feature-grid > article, :scope > .public-paths > article, :scope > .public-actions > a';

        const children=Array.from(element.querySelectorAll<HTMLElement>(details))
          .filter(child=>child.getClientRects().length>0)
          .slice(0,8);
        children.forEach((child,index)=>{
          const isArt=child.matches('.g26-mobile-hero-art');
          const translate=isArt?12:touch?18:24;
          play(child,[
            {opacity:isArt ? 0.45 : 0.22,transform:`translate3d(0,${translate}px,0)`},
            {opacity:1,transform:'translate3d(0,0,0)'}
          ],{
            duration:touch?710:860,
            delay:80+index*(touch?105:115),
            easing:'cubic-bezier(.16,1,.3,1)'
          });
        });

        // Prisma: the actual connected branches are progressively drawn.
        // No changes to the decision engine, layout, controls or user data.
        if(element.id==='arbol-interactivo'){
          const paths=Array.from(element.querySelectorAll<SVGPathElement>('.ppt-links .ppt-link')).slice(0,36);
          paths.forEach((path,index)=>{
            if(touch){
              play(path,[{opacity:.12},{opacity:1}],{
                duration:700,delay:90+index*24,easing:'ease-out'
              });
              return;
            }
            const length=path.getTotalLength();
            if(!Number.isFinite(length) || length<=0)return;
            play(path,[
              {strokeDasharray:`${length} ${length}`,strokeDashoffset:length,opacity:.3},
              {strokeDasharray:`${length} ${length}`,strokeDashoffset:0,opacity:1}
            ],{
              duration:1050,delay:100+index*44,easing:'cubic-bezier(.22,1,.36,1)'
            });
          });
          element.querySelectorAll<HTMLElement>('.ppt-node').forEach((node,index)=>{
            if(index>=20)return;
            play(node,[{opacity:.15},{opacity:1}],{
              duration:750,delay:170+index*64,easing:'ease-out'
            });
          });
        }
      }
    },{threshold:.12,rootMargin:'0px 0px -8% 0px'});

    scenes.forEach(scene=>observer.observe(scene));
    return ()=>{
      observer.disconnect();
      animations.forEach(animation=>animation.cancel());
    };
  },[]);
  return null;
}
