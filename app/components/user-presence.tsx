'use client';

import {useEffect} from 'react';
import {PRESENCE_EVENT} from '../../lib/platform-presence';

// A single tracker is mounted by the root layout. Tabs are intentionally
// independent; the backend serializes counters by user to prevent double time.
export default function UserPresence({userId,enabled}:{userId:string|null;enabled:boolean}){
 useEffect(()=>{
  if(!enabled||!userId)return;
  const session=crypto.randomUUID();
  let lastInteraction=Date.now(),online=false,closed=false,requesting=false;
  const setOnline=(value:boolean)=>{
   if(online===value)return;
   online=value;
   document.documentElement.dataset.garcilogaPresence=value?'online':'offline';
   window.dispatchEvent(new CustomEvent(PRESENCE_EVENT,{detail:{connected:value}}));
  };
  const interact=()=>{lastInteraction=Date.now();};
  const disconnect=()=>{
    setOnline(false);
    const data=JSON.stringify({session,connected:false,active:false});
    if(navigator.sendBeacon)navigator.sendBeacon('/api/presence',new Blob([data],{type:'application/json'}));
    else void fetch('/api/presence',{method:'POST',headers:{'Content-Type':'application/json'},body:data,keepalive:true}).catch(()=>{});
  };
  const tick=async()=>{
    if(closed||document.visibilityState!=='visible'||requesting)return;
    requesting=true;
    try{
      const active=Date.now()-lastInteraction<5*60*1000;
      const res=await fetch('/api/presence',{
       method:'POST',headers:{'Content-Type':'application/json'},
       body:JSON.stringify({session,connected:true,active}),cache:'no-store',
      });
      if(!closed&&document.visibilityState==='visible')setOnline(res.ok);
    }catch{if(!closed)setOnline(false);}finally{requesting=false;}
  };
  const visibility=()=>{
   if(document.visibilityState==='hidden')disconnect();
   else{interact();void tick();}
  };
  const pagehide=()=>{closed=true;disconnect();};
  const events=['pointerdown','keydown','touchstart','scroll'] as const;
  events.forEach(event=>window.addEventListener(event,interact,{passive:true}));
  document.addEventListener('visibilitychange',visibility);
  window.addEventListener('pagehide',pagehide);
  window.addEventListener('focus',visibility);
  if(document.visibilityState==='visible')void tick();
  const timer=window.setInterval(()=>{void tick();},30000);
  return ()=>{
   closed=true;
   window.clearInterval(timer);
   events.forEach(event=>window.removeEventListener(event,interact));
   document.removeEventListener('visibilitychange',visibility);
   window.removeEventListener('pagehide',pagehide);
   window.removeEventListener('focus',visibility);
   disconnect();
  };
 },[enabled,userId]);
 return null;
}
