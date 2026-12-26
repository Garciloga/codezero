'use client';
import {useEffect,useRef,type ReactNode} from 'react';
import {usePathname} from 'next/navigation';

/** Route transitions stay paint-light on desktop and are skipped on Android/PWA
 * touch devices. Never intercept links, block data loading or hide content. */
export default function PageMotion({children}:{children:ReactNode}){
 const path=usePathname(),ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const touch=matchMedia('(hover:none) and (pointer:coarse)').matches;
  const saveData=(navigator as Navigator&{connection?:{saveData?:boolean}}).connection?.saveData===true;
  // Moving a full page as one composited layer causes WebView tile rasterization
  // and can stutter on dense Android screens. Touch gets instant navigation.
  if(reduced||touch||saveData)return;
  const animation=ref.current?.animate(
   [{transform:'translateY(14px)'},{transform:'translateY(0)'}],
   {duration:180,easing:'cubic-bezier(.22,1,.36,1)'}
  );
  return ()=>animation?.cancel();
 },[path]);
 return <div ref={ref} className="page-motion">{children}</div>;
}
