"use client";
import {useEffect,useRef,useState} from "react";
import {classifyScan} from "../../lib/inventory/scan.mjs";
type Detector={detect:(source:HTMLVideoElement)=>Promise<{rawValue:string}[]>};
type DetectorCtor=new(options:{formats:string[]})=>Detector;
export function InventoryScanner({organizationId,onAsset,onSearch}:{organizationId:string;onAsset:(id:string)=>void;onSearch:(term:string)=>void}){
 const video=useRef<HTMLVideoElement|null>(null);const stream=useRef<MediaStream|null>(null);
 const [active,setActive]=useState(false);const [message,setMessage]=useState<string|null>(null);const [manual,setManual]=useState("");
 const supported=typeof window!=="undefined"&&"BarcodeDetector" in window&&!!navigator.mediaDevices?.getUserMedia;
 const stop=()=>{stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;setActive(false)};
 useEffect(()=>stop,[]);
 function handle(raw:string){const r=classifyScan(raw,organizationId);if(r.type==="asset"){stop();onAsset(r.assetId)}else if(r.type==="search"){stop();onSearch(r.term)}else setMessage(r.message)}
 async function start(){
  setMessage(null);
  try{
   const Ctor=(window as unknown as {BarcodeDetector:DetectorCtor}).BarcodeDetector;
   const detector=new Ctor({formats:["qr_code","ean_13","ean_8","code_128","upc_a","upc_e"]});
   const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:"environment"},audio:false});
   stream.current=s;setActive(true);
   const v=video.current;if(!v)return;v.srcObject=s;await v.play();
   const loop=async()=>{if(!stream.current)return;try{const found=await detector.detect(v);if(found[0]?.rawValue){handle(found[0].rawValue);return}}catch{}setTimeout(loop,250)};loop();
  }catch{stop();setMessage("No se pudo usar la cámara. Revisa el permiso del navegador o escribe el código.")}
 }
 return <section aria-label="Escanear" className="min-w-0 space-y-4">
  <header><h2 className="text-lg font-semibold">Escanear</h2><p className="text-sm opacity-80">Escanea una etiqueta de activo, un número de serie o un código de barras de producto. Escanear no da permisos: solo verás lo que tu acceso permite.</p></header>
  {supported?<div className="space-y-2">{active?<button type="button" onClick={stop} className="rounded-xl border px-4 py-2 text-sm">Detener cámara</button>:<button type="button" onClick={start} className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white">Usar cámara</button>}
   <video ref={video} muted playsInline className={active?"w-full max-w-md rounded-2xl border border-slate-300 dark:border-slate-700":"hidden"} aria-label="Vista de la cámara"/></div>:<p className="text-sm opacity-80">Este navegador no permite escanear con la cámara. Escribe el código o usa un lector de códigos conectado.</p>}
  <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();handle(manual);setManual("")}}><label className="min-w-0 flex-1 text-sm">Escribir o leer con lector<input value={manual} onChange={e=>setManual(e.target.value)} maxLength={200} autoComplete="off" className="mt-1 block w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"/></label><button type="submit" className="self-end rounded-xl border px-4 py-2 text-sm">Buscar código</button></form>
  {message?<p role="alert" className="text-sm">{message}</p>:null}
 </section>;
}
