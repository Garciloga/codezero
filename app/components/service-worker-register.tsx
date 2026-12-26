"use client";
import {useEffect} from "react";

/** Registers /public/sw.js in production. With GARCILOGA_PWA=0 it unregisters any installed worker (rollback switch). */
export default function ServiceWorkerRegister({enabled}:{enabled:boolean}){
 useEffect(()=>{
  if(!("serviceWorker" in navigator))return;
  if(enabled)navigator.serviceWorker.register("/sw.js",{scope:"/",updateViaCache:"none"}).catch(()=>{});
  else navigator.serviceWorker.getRegistrations().then(list=>list.forEach(r=>r.unregister())).catch(()=>{});
 },[enabled]);
 return null;
}
