'use client';
import {useEffect} from 'react';
import {glassEffects} from '../../lib/glass-enterprise';
/** One capability observer for the entire app; no animation loop or device telemetry. */
export default function GlassEffects(){
 useEffect(()=>{
  const root=document.documentElement;
  const media=['(prefers-reduced-transparency: reduce)','(prefers-contrast: more)','(forced-colors: active)','(pointer: coarse)'].map(value=>matchMedia(value));
  const device=navigator as Navigator&{deviceMemory?:number;connection?:EventTarget&{saveData?:boolean}};
  const apply=()=>{root.dataset.glassEffects=glassEffects({reducedTransparency:media[0].matches,highContrast:media[1].matches,forcedColors:media[2].matches,coarse:media[3].matches,saveData:device.connection?.saveData,memory:device.deviceMemory,cores:device.hardwareConcurrency});};
  apply();for(const query of media)query.addEventListener('change',apply);device.connection?.addEventListener('change',apply);
  return ()=>{for(const query of media)query.removeEventListener('change',apply);device.connection?.removeEventListener('change',apply);delete root.dataset.glassEffects;};
 },[]);
 return null;
}
