'use client';

import {useEffect} from 'react';
import {usePathname} from 'next/navigation';
import {ANALYTICS_CONSENT_CHANGED, optionalAnalyticsEnabled} from '../../lib/analytics-consent';

const pages:Record<string,string>={'/':'home','/pricing':'pricing','/login':'registration','/roadmap':'roadmap'};

export default function SiteVisit(){
  const pathname=usePathname();
  useEffect(()=>{
    const page=pages[pathname];
    if(!page)return;
    let cancelled=false;
    let timer:ReturnType<typeof setTimeout>|null=null;
    const schedule=()=>{
      if(timer!==null)clearTimeout(timer);
      if(!optionalAnalyticsEnabled())return;
      timer=setTimeout(()=>{
        if(cancelled||!optionalAnalyticsEnabled())return;
        try{
          const key='garciloga-visit:'+page;
          if(sessionStorage.getItem(key))return;
          sessionStorage.setItem(key,'1');
          void fetch('/api/metrics/visit',{
            method:'POST',body:new URLSearchParams({page}),keepalive:true
          }).catch(()=>{});
        }catch{}
      },1000);
    };
    schedule();
    window.addEventListener(ANALYTICS_CONSENT_CHANGED,schedule);
    window.addEventListener('storage',schedule);
    return ()=>{
      cancelled=true;
      if(timer!==null)clearTimeout(timer);
      window.removeEventListener(ANALYTICS_CONSENT_CHANGED,schedule);
      window.removeEventListener('storage',schedule);
    };
  },[pathname]);
  return null;
}
