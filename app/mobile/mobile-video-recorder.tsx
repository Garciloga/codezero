"use client";

import {useEffect,useRef,useState} from "react";
import { Button } from "../ui";
import {useLanguage} from "../components/localization/provider";

/** A bounded, device-local roleplay capture; no uploads, analysis or assessment. */
const MAX_MS=60_000;
const MAX_BYTES=25*1024*1024;
export default function MobileVideoRecorder(){
  const {t}=useLanguage();
  const [recording,setRecording]=useState(false);
  const [busy,setBusy]=useState(false);
  const [preview,setPreview]=useState("");
  const [mime,setMime]=useState("");
  const [notice,setNotice]=useState("");
  const previewRef=useRef("");
  const streamRef=useRef<MediaStream|null>(null);
  const recorderRef=useRef<MediaRecorder|null>(null);
  const liveRef=useRef<HTMLVideoElement|null>(null);
  const timerRef=useRef<ReturnType<typeof setTimeout>|null>(null);
  const generation=useRef(0);
  const alive=useRef(true);
  const starting=useRef(false);

  function stop(){
    if(timerRef.current){clearTimeout(timerRef.current);timerRef.current=null;}
    if(recorderRef.current?.state==="recording")recorderRef.current.stop();
    streamRef.current?.getTracks().forEach(track=>track.stop());
    streamRef.current=null;
    if(liveRef.current){liveRef.current.pause();liveRef.current.srcObject=null;}
    if(alive.current){setRecording(false);setBusy(false);}
  }
  useEffect(()=>{
    alive.current=true;
    const onVisibility=()=>{if(document.hidden)stop();};
    document.addEventListener("visibilitychange",onVisibility);
    return ()=>{
      alive.current=false;
      generation.current++;
      document.removeEventListener("visibilitychange",onVisibility);
      // Discard any not-yet-committed data on navigation/unmount.
      if(recorderRef.current){recorderRef.current.ondataavailable=null;recorderRef.current.onstop=null;}
      stop();
      if(previewRef.current)URL.revokeObjectURL(previewRef.current);
    };
  },[]);
  async function start(){
    if(starting.current||recording || busy)return;
    if(!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder==="undefined"){
      setNotice(t("Este dispositivo no admite video en vivo. Puedes seleccionar un video con el formulario anterior."));
      return;
    }
    const id=++generation.current;starting.current=true;
    setBusy(true);setNotice("");
    let stream:MediaStream|null=null;
    try{
      stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{
        facingMode:{ideal:"user"},width:{ideal:720},height:{ideal:1280}
      }});
      if(id!==generation.current || !alive.current){stream.getTracks().forEach(t=>t.stop());return;}
      streamRef.current=stream;
      const supported=["video/webm;codecs=vp8","video/webm","video/mp4"]
        .find(value=>MediaRecorder.isTypeSupported(value));
      const recorder=supported?new MediaRecorder(stream,{mimeType:supported}):new MediaRecorder(stream);
      recorderRef.current=recorder;
      const chunks:BlobPart[]=[];
      let total=0,tooLarge=false;
      recorder.ondataavailable=event=>{
        if(!event.data.size)return;
        total+=event.data.size;
        if(total>MAX_BYTES){tooLarge=true;stop();return;}
        chunks.push(event.data);
      };
      recorder.onstop=()=>{
        stream?.getTracks().forEach(track=>track.stop());
        if(id!==generation.current || !alive.current)return;
        if(tooLarge){setNotice(t("La grabación superó el límite de 25 MB. Reduce la duración."));return;}
        const blob=new Blob(chunks,{type:recorder.mimeType||"video/webm"});
        if(blob.size>0&&blob.size<=MAX_BYTES){
          if(previewRef.current)URL.revokeObjectURL(previewRef.current);
          const url=URL.createObjectURL(blob);
          previewRef.current=url;
          setPreview(url);setMime(blob.type);
          setNotice(t("Video preparado solo en este dispositivo. Guárdalo antes de salir; no se ha enviado."));
        }else setNotice(t("No se grabó contenido. Puedes volver a intentarlo."));
      };
      if(liveRef.current){liveRef.current.srcObject=stream;await liveRef.current.play().catch(()=>{});}
      if(id!==generation.current || !alive.current){stop();return;}
      recorder.start(1000);
      setRecording(true);setBusy(false);
      setNotice(t("Grabación activa sin micrófono. Se detendrá automáticamente a los 60 segundos."));
      timerRef.current=setTimeout(stop,MAX_MS);
    }catch{
      stream?.getTracks().forEach(track=>track.stop());
      if(alive.current){setBusy(false);setNotice(t("Cámara no autorizada o grabación incompatible. Puedes elegir un archivo existente."));}
    }finally{starting.current=false;}
  }
  return <div className="mobile-video-recorder">
    <Button variant="secondary" disabled={busy} onClick={recording?stop:start} aria-pressed={recording}>
      {busy?t("Preparando cámara…"):recording?t("Detener grabación"):t("Grabar una simulación (máximo 60 s)")}
    </Button>
    <video ref={liveRef} muted autoPlay playsInline hidden={!recording} className="mobile-lab-preview" aria-label={t("Vista de cámara durante simulación")}/>
    {preview&&<>
      <video controls playsInline src={preview} className="mobile-lab-preview" aria-label={t("Revisar simulación grabada")}/>
      <a href={preview} download={mime.includes("mp4")?"garciloga-simulacion.mp4":"garciloga-simulacion.webm"}>{t("Guardar video en este dispositivo")}</a>
    </>}
    {notice&&<small role="status">{notice}</small>}
  </div>;
}
