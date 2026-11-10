"use client";

import {useEffect, useState} from "react";
import BrandLogo from "./brand-logo";
import BrandMark from "./brand-mark";

/**
 * The wordmark is visible in server-rendered HTML. Motion is activated only
 * after hydration so the welcome animation cannot finish before the app
 * paints on a slow PC or Android WebView.
 *
 * Authenticated navigation keeps the same component mounted between routes,
 * avoiding repeated timer setup and unnecessary paint work.
 * CSS handles pointer, keyboard focus and reduced-motion preferences.
 */
export default function AnimatedBrand({compact=false}:{compact?:boolean}) {
  const [started,setStarted]=useState(false);
  useEffect(()=>{
    const timer=window.setTimeout(()=>setStarted(true),360);
    return ()=>window.clearTimeout(timer);
  },[]);
  return <span className="g-brand-motion" data-g-motion={started?"play":"idle"} aria-hidden="true">
    {compact?<BrandMark/>:<BrandLogo/>}
  </span>;
}
