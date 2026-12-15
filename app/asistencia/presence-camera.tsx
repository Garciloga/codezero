"use client";
import {useEffect,useRef,useState} from "react";
import {Button} from "../ui";

type Detection = {rawValue:string};
type Detector = {detect(source:HTMLVideoElement):Promise<Detection[]>};
type DetectorClass = new (options:{formats:string[]})=>Detector;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function readPresenceToken(raw:string):string|null {
  if(UUID.test(raw))return raw;
  try{
    const url=new URL(raw,window.location.origin);
    if(url.origin!==window.location.origin)return null;
    const token=url.searchParams.get("presenceToken");
    return token&&UUID.test(token)?token:null;
  }catch{return null;}
}

export function PresenceCamera({onRead,onCancel}:{onRead:(token:string)=>void;onCancel:()=>void}){
  const video=useRef<HTMLVideoElement>(null);
  const readRef=useRef(onRead);
  const cancelRef=useRef(onCancel);
  const [message,setMessage]=useState("Solicitando acceso a la cámara…");
  useEffect(()=>{readRef.current=onRead;cancelRef.current=onCancel;},[onRead,onCancel]);
  useEffect(()=>{
    let active=true;
    let stream:MediaStream|undefined;
    let timer:ReturnType<typeof setTimeout>|undefined;
    function stop(){
      active=false;
      if(timer!==undefined)clearTimeout(timer);
      stream?.getTracks().forEach(t=>t.stop());
      if(video.current)video.current.srcObject=null;
    }
    function close(){stop();cancelRef.current();}
    function visibility(){if(document.hidden)close();}
    document.addEventListener("visibilitychange",visibility);
    async function start(){
      try{
        const NativeDetector=(window as Window & {BarcodeDetector?:DetectorClass}).BarcodeDetector;
        if(!NativeDetector||!navigator.mediaDevices?.getUserMedia){
          setMessage("Este dispositivo no permite escanear QR desde la cámara integrada. Usa un navegador compatible o solicita asistencia a tu administrador.");
          return;
        }
        const detector=new NativeDetector({formats:["qr_code"]});
        stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
        if(!active){stream.getTracks().forEach(t=>t.stop());return;}
        const element=video.current;
        if(!element){stop();return;}
        element.srcObject=stream;
        await element.play();
        if(!active)return;
        setMessage("Apunta la cámara al QR vigente de tu sucursal.");
        async function inspect(){
          if(!active||!element)return;
          try{
            if(element.readyState>=2){
              const codes=await detector.detect(element);
              if(!active)return;
              for(const code of codes){
                const token=readPresenceToken(code.rawValue);
                if(token){stop();readRef.current(token);return;}
              }
              if(codes.length)setMessage("QR no válido. Escanea el código de presencia de Garciloga.");
            }
            if(active)timer=setTimeout(inspect,180);
          }catch{if(active){stop();setMessage("No se pudo leer el QR. Cancela e inténtalo de nuevo.");}}
        }
        void inspect();
      }catch{if(active){stop();setMessage("No se pudo acceder a la cámara. Revisa los permisos y vuelve a intentarlo.");}}
    }
    void start();
    return()=>{document.removeEventListener("visibilitychange",visibility);stop();};
  },[]);
  return <section role="dialog" aria-label="Escanear QR de presencia" style={{display:"grid",gap:12,margin:"16px 0",padding:16,border:"1px solid currentColor",borderRadius:16}}>
    <strong>Escanea el QR de tu sucursal</strong>
    <video ref={video} autoPlay muted playsInline aria-label="Vista de la cámara" style={{width:"100%",maxHeight:320,aspectRatio:"4/3",objectFit:"cover",borderRadius:12,background:"#101816"}}/>
    <p role="status">{message}</p>
    <Button variant="secondary" onClick={onCancel}>Cancelar escaneo</Button>
  </section>;
}
