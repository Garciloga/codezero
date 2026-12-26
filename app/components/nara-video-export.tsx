"use client";

import LocalizedClient from "./localization/client";
import {useEffect,useRef,useState} from "react";
import { Button } from "../ui";

/**
 * Local-only video export: three original same-origin branded PNG scenes.
 * MediaRecorder generates a real silent video in the user's browser.
 * No paid generation API, external upload, publication, or server processing.
 */
type VerticalScenes={statement:string;question:string;path:string};
type ExportState="idle"|"loading"|"recording"|"ready"|"error";
type Props={scenes:VerticalScenes;topic:string;locale:"es"|"en"};

const width=1080,height=1920,sceneDuration=4000,sceneCount=3;
const totalDuration=sceneDuration*sceneCount;
const mimeCandidates=["video/webm;codecs=vp8","video/webm","video/mp4"];
function chooseMime():string|null{
  if(typeof window==="undefined"||typeof MediaRecorder==="undefined" ||
     typeof HTMLCanvasElement==="undefined"||
     !("captureStream" in HTMLCanvasElement.prototype))return null;
  return mimeCandidates.find(type=>MediaRecorder.isTypeSupported(type))??null;
}
function loadImage(src:string):Promise<HTMLImageElement>{
  return new Promise((resolve,reject)=>{
    // Never load remote content or a browser-controlled URL.
    if(!src.startsWith("/api/marketing/media/nara?")){
      reject(new Error("INVALID_MEDIA_SOURCE"));return;
    }
    const image=new window.Image();
    image.onload=()=>resolve(image);
    image.onerror=()=>reject(new Error("MEDIA_IMAGE_UNAVAILABLE"));
    image.src=src;
  });
}
function frame(ctx:CanvasRenderingContext2D,
  images:readonly HTMLImageElement[],elapsed:number){
  ctx.fillStyle="#05251b";ctx.fillRect(0,0,width,height);
  const scene=Math.min(sceneCount-1,Math.floor(elapsed/sceneDuration));
  const within=elapsed-scene*sceneDuration;
  const draw=(image:HTMLImageElement,alpha:number,zoom:number)=>{
    ctx.save();ctx.globalAlpha=Math.max(0,Math.min(1,alpha));
    const w=width*zoom,h=height*zoom;
    ctx.drawImage(image,(width-w)/2,(height-h)/2,w,h);
    ctx.restore();
  };
  const progress=Math.max(0,within/sceneDuration);
  draw(images[scene],1,1+progress*.025);
  if(scene<sceneCount-1&&within>sceneDuration-650){
    const alpha=(within-(sceneDuration-650))/650;
    draw(images[scene+1],alpha,1);
  }
}
export default function NaraVideoExport({scenes,topic,locale}:Props){
  const [status,setStatus]=useState<ExportState>("idle");
  const [progress,setProgress]=useState(0);
  const [error,setError]=useState("");
  const [result,setResult]=useState<{url:string;extension:string}|null>(null);
  const busy=useRef(false);
  const urlRef=useRef<string|null>(null);
  useEffect(()=>()=>{if(urlRef.current)URL.revokeObjectURL(urlRef.current);},[]);
  const makeVideo=async()=>{
    if(busy.current)return;
    const mime=chooseMime();
    if(!mime){setStatus("error");setError("Tu navegador no admite exportar video local. Las imágenes siguen disponibles.");return;}
    busy.current=true;setStatus("loading");setError("");setProgress(0);
    let recorder:MediaRecorder|null=null;
    let stream:MediaStream|null=null;
    let animationId:number|null=null;
    try{
      const images=await Promise.all([
        loadImage(scenes.statement),loadImage(scenes.question),loadImage(scenes.path)
      ]);
      const canvas=document.createElement("canvas");
      canvas.width=width;canvas.height=height;
      const ctx=canvas.getContext("2d",{alpha:false});
      if(!ctx)throw Error("CANVAS_UNAVAILABLE");
      frame(ctx,images,0);
      stream=canvas.captureStream(24);
      recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:4_000_000});
      const chunks:Blob[]=[];
      const blobPromise=new Promise<Blob>((resolve,reject)=>{
        if(!recorder)return reject(Error("RECORDER_UNAVAILABLE"));
        recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
        recorder.onerror=()=>reject(Error("VIDEO_ENCODER_ERROR"));
        recorder.onstop=()=>{
          if(!chunks.length)reject(Error("EMPTY_VIDEO"));
          else resolve(new Blob(chunks,{type:mime}));
        };
      });
      recorder.start(250);setStatus("recording");
      const start=performance.now();
      const render=(time:number)=>{
        const elapsed=Math.min(totalDuration,time-start);
        frame(ctx,images,elapsed);
        setProgress(Math.min(100,Math.floor(elapsed/totalDuration*100)));
        if(elapsed<totalDuration)animationId=requestAnimationFrame(render);
        else if(recorder?.state==="recording")recorder.stop();
      };
      animationId=requestAnimationFrame(render);
      const blob=await blobPromise;
      if(urlRef.current)URL.revokeObjectURL(urlRef.current);
      const url=URL.createObjectURL(blob);
      urlRef.current=url;
      setResult({url,extension:mime.startsWith("video/mp4")?"mp4":"webm"});
      setStatus("ready");setProgress(100);
    }catch{
      setStatus("error");
      setError("No se pudo generar el video en este dispositivo. Conserva las imágenes y vuelve a intentarlo desde Chrome o Edge.");
    }finally{
      if(animationId!==null)cancelAnimationFrame(animationId);
      if(recorder?.state==="recording")recorder.stop();
      stream?.getTracks().forEach(track=>track.stop());
      busy.current=false;
    }
  };
  return <LocalizedClient><div style={{display:"flex",flexDirection:"column",gap:8,marginTop:12}}>
    <Button variant="secondary" disabled={status==="loading"||status==="recording"} onClick={()=>void makeVideo()}>
      {status==="loading"?"Preparando escenas…":
        status==="recording"?`Generando video… ${progress}%`:"Crear video vertical sin música"}
    </Button>
    {status==="recording"&&<progress max={100} value={progress} aria-label="Progreso de exportación de video" />}
    {status==="ready"&&result&&
      <a href={result.url} download={`garciloga-nara-${topic}-${locale}.${result.extension}`}>
        Guardar video {result.extension.toUpperCase()} (1080 × 1920)
      </a>}
    {status==="error"&&<p role="alert" className="muted">{error}</p>}
    <small className="muted">Tres escenas animadas, sin narración ni música. El video se produce localmente, no se publica automáticamente.</small>
  </div></LocalizedClient>;
}
