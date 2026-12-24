"use client";
import LocalizedClient from "../../app/components/localization/client";
import {useEffect,useRef,useState} from "react";
import {classifyScan} from "../../lib/inventory/scan.mjs";
type Detector={detect:(source:HTMLVideoElement)=>Promise<{rawValue:string}[]>};
type DetectorCtor={
 new(options:{formats:string[]}):Detector;
 getSupportedFormats?:()=>Promise<string[]>;
};
type CameraPolicy={allowsFeature:(feature:string)=>boolean};
export function InventoryScanner({organizationId,allowAsset=true,cameraHref,onAsset,onSearch}:{organizationId:string;allowAsset?:boolean;cameraHref:string;onAsset:(id:string)=>void;onSearch:(term:string)=>void}){
 const video=useRef<HTMLVideoElement|null>(null);const stream=useRef<MediaStream|null>(null);
 const [active,setActive]=useState(false);const [starting,setStarting]=useState(false);
 const [supported,setSupported]=useState(false);
 const [message,setMessage]=useState<string|null>(null);const [manual,setManual]=useState("");
 const generation=useRef(0);
 const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 function release(){
  generation.current++;
  if(timer.current!==null){clearTimeout(timer.current);timer.current=null}
  stream.current?.getTracks().forEach(track=>track.stop());
  stream.current=null;
 }
 function stop(){release();setActive(false);setStarting(false)}
 useEffect(()=>{
  setSupported("BarcodeDetector" in window&&!!navigator.mediaDevices?.getUserMedia);
  return release;
 },[]);
 function handle(raw:string){
  const result=classifyScan(raw,organizationId);
  if(result.type==="asset"&&!allowAsset){stop();setMessage("Para consultar una etiqueta de equipo, cambia a Inventario de oficina.");return}
  if(result.type==="invalid"){setMessage(result.message);return}
  stop();setMessage(null);
  if(result.type==="asset")onAsset(result.assetId);
  else onSearch(result.term);
 }
 async function start(){
  const {permissionsPolicy,featurePolicy}=document as Document & {permissionsPolicy?:CameraPolicy;featurePolicy?:CameraPolicy};
  if((permissionsPolicy??featurePolicy)?.allowsFeature("camera")===false){
   if(!new URLSearchParams(window.location.search).has("escanear"))window.location.assign(cameraHref);
   else setMessage("La cámara está bloqueada en este dispositivo. Puedes escribir el código.");
   return;
  }
  const current=++generation.current;
  setStarting(true);setMessage(null);
  try{
   const Ctor=(window as unknown as {BarcodeDetector:DetectorCtor}).BarcodeDetector;
   const requested=["qr_code","ean_13","ean_8","code_128","upc_a","upc_e"];
   const formats=await Ctor.getSupportedFormats?.();
   const enabled=formats?requested.filter(format=>formats.includes(format)):requested;
   if(!enabled.length)throw Error("No supported barcode formats");
   if(generation.current!==current)return;
   const detector=new Ctor({formats:enabled});
   const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:"environment"},audio:false});
   if(generation.current!==current){media.getTracks().forEach(track=>track.stop());return}
   stream.current=media;setStarting(false);setActive(true);
   const camera=video.current;
   if(!camera){stop();return}
   camera.srcObject=media;
   await camera.play();
   async function scan(){
    if(generation.current!==current)return;
    try{
     const found=await detector.detect(camera!);
     if(generation.current!==current)return;
     if(found[0]?.rawValue){
      handle(found[0].rawValue);
      if(generation.current!==current)return;
     }
    }catch{}
    if(generation.current===current)timer.current=setTimeout(scan,250);
   }
   void scan();
  }catch{
   if(generation.current!==current)return;
   stop();setMessage("No se pudo usar la cámara. Revisa el permiso del navegador o escribe el código.");
  }
 }
 return <LocalizedClient><section aria-label="Escanear" className="min-w-0 space-y-4">
  <header><h2 className="text-lg font-semibold">Escanear</h2><p className="text-sm opacity-80">Escanea una etiqueta de activo, un número de serie o un código de barras de producto. Escanear no da permisos: solo verás lo que tu acceso permite.</p></header>
  {supported?<div className="space-y-2">{active||starting?<button type="button" onClick={stop} className="rounded-xl border px-4 py-2 text-sm">{starting?"Cancelar apertura de cámara":"Detener cámara"}</button>:<button type="button" onClick={start} className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white">Usar cámara</button>}
   <video ref={video} muted playsInline className={active?"w-full max-w-md rounded-2xl border border-slate-300 dark:border-slate-700":"hidden"} aria-label="Vista de la cámara"/></div>:<p className="text-sm opacity-80">Este navegador no permite escanear con la cámara. Escribe el código o usa un lector de códigos conectado.</p>}
  <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();handle(manual);setManual("")}}><label className="min-w-0 flex-1 text-sm">Escribir o leer con lector<input value={manual} onChange={e=>setManual(e.target.value)} maxLength={200} autoComplete="off" className="mt-1 block w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"/></label><button type="submit" className="self-end rounded-xl border px-4 py-2 text-sm">Buscar código</button></form>
  {message?<p role="alert" className="text-sm">{message}</p>:null}
 </section></LocalizedClient>;
}
