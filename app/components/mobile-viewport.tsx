'use client';
import {useEffect} from 'react';
import {isKeyboardEditor,mobileViewportState,nextMobileViewportBaseline,shouldHideMobileDock} from '../../lib/mobile-viewport';
/** Shared by browsers, Android WebView and WKWebView. No native bridge, storage or network. */
export default function MobileViewport(){
 useEffect(()=>{
  const root=document.documentElement,viewport=window.visualViewport;
  let frame=0,baselineHeight=window.innerHeight,baselineWidth=window.innerWidth,wasKeyboard=false,focusScrollPending=false;
  const update=()=>{
   const editing=isKeyboardEditor(document.activeElement),width=window.innerWidth;
   const baseline=nextMobileViewportBaseline({
    baselineHeight,baselineWidth,layoutHeight:window.innerHeight,
    visibleHeight:viewport?.height??window.innerHeight,width
   });
   baselineHeight=baseline.height;
   baselineWidth=baseline.width;
   const state=mobileViewportState({layoutHeight:window.innerHeight,visibleHeight:viewport?.height??window.innerHeight,offsetTop:viewport?.offsetTop??0,scale:viewport?.scale??1,baselineHeight,editing});
   if(!state){
    // Pinch-zoom also reduces the visual viewport; never keep a stale IME
    // marker when zoomed, even if the focused editor has not blurred.
    if(!editing||Math.abs((viewport?.scale??1)-1)>.05){
     delete root.dataset.mobileKeyboard;
     wasKeyboard=false;
    }
    return;
   }
   const keyboard=shouldHideMobileDock({keyboard:state.keyboard,previousKeyboard:wasKeyboard,editing,baselineHeight,visibleHeight:state.height,width});
   root.style.setProperty('--gx-visible-height',state.height+'px');root.style.setProperty('--gx-visible-top',state.top+'px');
   if(keyboard)root.dataset.mobileKeyboard='true';else delete root.dataset.mobileKeyboard;
   if(keyboard&&(!wasKeyboard||focusScrollPending)&&editing&&document.activeElement instanceof HTMLElement){
    const field=document.activeElement,rect=field.getBoundingClientRect();
    if(rect.bottom>state.top+state.height-16||rect.top<state.top+16)field.scrollIntoView({block:'nearest',behavior:'instant'});
   }
   wasKeyboard=keyboard;
   focusScrollPending=false;
  };
  const schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(update);};
  const onFocus=()=>{focusScrollPending=true;schedule();};
  window.addEventListener('resize',schedule);window.addEventListener('orientationchange',schedule);
  document.addEventListener('focusin',onFocus);document.addEventListener('focusout',schedule);
  // Reading visual viewport geometry on every ordinary scroll causes WebView jank.
  const onViewportScroll=()=>{
   if(!isKeyboardEditor(document.activeElement)&&Math.abs((viewport?.scale??1)-1)<.05)return;
   schedule();
  };
  viewport?.addEventListener('resize',schedule);viewport?.addEventListener('scroll',onViewportScroll);
  const resume=()=>{if(!document.hidden)schedule();};document.addEventListener('visibilitychange',resume);
  schedule();
  return ()=>{cancelAnimationFrame(frame);window.removeEventListener('resize',schedule);window.removeEventListener('orientationchange',schedule);document.removeEventListener('focusin',onFocus);document.removeEventListener('focusout',schedule);viewport?.removeEventListener('resize',schedule);viewport?.removeEventListener('scroll',onViewportScroll);document.removeEventListener('visibilitychange',resume);delete root.dataset.mobileKeyboard;root.style.removeProperty('--gx-visible-height');root.style.removeProperty('--gx-visible-top');};
 },[]);
 return null;
}
