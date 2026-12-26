"use client";
import {useEffect,useState} from "react";
import {initials} from "../../lib/organization-metrics";
import {PRESENCE_EVENT} from "../../lib/platform-presence";
export const PHOTO_EVENT = "garciloga-profile-photo";
export default function ProfileAvatar({name,version,userId}:{name:string;version?:string|null;userId?:string}) {
  const [current,setCurrent]=useState(version);
  const [failed,setFailed]=useState(false);
  const [connected,setConnected]=useState(false);
  useEffect(()=>{
    const sync=()=>setConnected(document.documentElement.dataset.garcilogaPresence==="online");
    sync();window.addEventListener(PRESENCE_EVENT,sync);
    return ()=>window.removeEventListener(PRESENCE_EVENT,sync);
  },[userId]);
  useEffect(()=>{setCurrent(version);setFailed(false);},[version,userId]);
  useEffect(()=>{const change=(event:Event)=>{if(event instanceof CustomEvent && event.detail?.userId===userId){setCurrent(event.detail.version);setFailed(false);}};window.addEventListener(PHOTO_EVENT,change);return()=>window.removeEventListener(PHOTO_EVENT,change);},[userId]);
  return <span className="vivo-avatar" data-connected={connected?"true":"false"} aria-hidden="true">{current && !failed ? <img decoding="async" src={"/api/profile/photo?v="+encodeURIComponent(current)} alt="" width={44} height={44} onError={()=>setFailed(true)}/> : initials(name)}{connected&&<i className="vivo-avatar-presence"/>}</span>;
}

