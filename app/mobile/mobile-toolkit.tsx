"use client";

import {useEffect,useRef,useState} from "react";
import Link from "next/link";
import {useSearchParams} from "next/navigation";
import {pocketTool} from "../../lib/horizonte/quick-actions";
import {MOBILE_CAPABILITIES} from "../../lib/mobile-capabilities";
import MobileNotices from "./mobile-notices";
import PrivateMobileNotes from "./private-mobile-notes";
import MobileVideoRecorder from "./mobile-video-recorder";
import MobileSupportEvidence from "./mobile-support-evidence";
import { Button, FileDrop, Switch } from "../ui";
import {useLanguage} from "../components/localization/provider";

type Preview = {url:string;name:string;type:string} | null;
type QRDetector = new (options?:{formats?:string[]}) => {
  detect(source:ImageBitmap|HTMLVideoElement):Promise<Array<{rawValue:string}>>;
};

export type PocketCoachSuggestion = {
  label:string;objective:string;example:string;reflection:string;
  sampleId:string;reason:string;
};
const MINUTE = 60000;
const POCKET = [
  {title:"Atención al cliente",objective:"Comunicar un siguiente paso claro",practice:"Una persona reporta un bloqueo sin evidencia. Pide solo los datos necesarios, indica responsable y fecha para la próxima actualización.",question:"¿Qué información nunca deberías pedir en un ticket?"},
  {title:"Onboarding",objective:"Validar la activación por resultados",practice:"Propón una prueba concreta para verificar que el cliente puede completar su primera tarea sin acompañamiento.",question:"¿Cómo distinguirías 'se instaló' de 'ya genera valor'?"},
  {title:"Gestión de cuentas",objective:"Distinguir riesgo y oportunidad",practice:"Un cliente redujo su actividad durante dos semanas. Redacta tres preguntas diagnósticas antes de sugerir una venta.",question:"¿Qué señal verificarías antes de escalar una alerta?"},
  {title:"Gestión de proyectos",objective:"Proteger dependencias críticas",practice:"Dos tareas dependen de una aprobación que sigue pendiente. Define impacto, responsable y alternativa de bajo riesgo.",question:"¿Qué fecha comunicarías como confirmada y cuál como tentativa?"},
  {title:"Calidad y seguridad",objective:"Conservar evidencia verificable",practice:"Una entrega presenta un fallo. Describe cómo reproducirlo sin copiar información personal ni credenciales.",question:"¿Qué prueba confirmaría que la corrección funcionó?"}
] as const;

function saveFile(content:Blob,name:string){
  const url=URL.createObjectURL(content);
  const a=document.createElement("a");
  a.href=url;a.download=name;a.rel="noopener";document.body.append(a);a.click();a.remove();
  window.setTimeout(()=>URL.revokeObjectURL(url),1500);
}
function safeCalendarText(value:string) {
  return value.replace(/\\/g,"\\\\").replace(/\r?\n/g,"\\n").replace(/,/g,"\\,").replace(/;/g,"\\;");
}
function calendarDate(value:Date) {
  return value.toISOString().replace(/[-:]/g,"").replace(/\.\d{3}/,"");
}
function isMobile(){
  return typeof window!=="undefined" && window.matchMedia("(max-width: 900px)").matches;
}
export default function MobileToolkit({accountId,supportRequestId,recommendations=[]}:{accountId:string;supportRequestId:string;recommendations?:readonly PocketCoachSuggestion[]}) {
  const {t}=useLanguage();
  // One mobile intention at a time. Existing device tools are preserved below.
  const [activePocket,setActivePocket]=useState<"learn"|"capture"|"scan"|"voice">("learn");
  const [updatesOpen,setUpdatesOpen]=useState(false);
  const [supported,setSupported]=useState(false);
  const [nativeAndroid,setNativeAndroid]=useState(false);
  const [nativeIOS,setNativeIOS]=useState(false);
  const [haptics,setHaptics]=useState(false);
  const [lesson,setLesson]=useState(0);
  const [calendarAt,setCalendarAt]=useState("");
  const [notice,setNotice]=useState("");
  const [qrResult,setQrResult]=useState("");
  const [qrScanning,setQrScanning]=useState(false);
  const [photo,setPhoto]=useState<Preview>(null);
  const [video,setVideo]=useState<Preview>(null);
  const [voice,setVoice]=useState<Preview>(null);
  const [recording,setRecording]=useState(false);
  const recorderRef=useRef<MediaRecorder|null>(null);
  const streamRef=useRef<MediaStream|null>(null);
  const qrVideoRef=useRef<HTMLVideoElement|null>(null);
  const qrStreamRef=useRef<MediaStream|null>(null);
  const qrTimerRef=useRef<ReturnType<typeof setTimeout>|null>(null);
  const qrGenerationRef=useRef(0);
  const assetsRef=useRef<string[]>([]);
  useEffect(()=>{
    setSupported(isMobile());
    setNativeAndroid(/GarcilogaAndroid\/1\./.test(navigator.userAgent));
    setNativeIOS(/GarcilogaiOS\/0\./.test(navigator.userAgent));
    const visibility=()=>{if(document.hidden) stopQR();};
    document.addEventListener("visibilitychange",visibility);
    const listener=()=>setSupported(isMobile());
    window.addEventListener("resize",listener);
    return ()=>{
      window.removeEventListener("resize",listener);
      document.removeEventListener("visibilitychange",visibility);
      stopQR();
      recorderRef.current?.stop();
      streamRef.current?.getTracks().forEach(track=>track.stop());
      assetsRef.current.forEach(url=>URL.revokeObjectURL(url));
    };
  },[]);
  function feedback(){
    if(haptics && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      try{navigator.vibrate?.(12);}catch{/* optional */ }
    }
  }
  function preview(file:File|undefined,setter:(value:Preview)=>void,kind:"photo"|"video"|"audio") {
    if(!file)return;
    const accepted=kind==="photo"?"image/":kind==="video"?"video/":"audio/";
    const limit=kind==="photo"?10*1024*1024:kind==="video"?100*1024*1024:30*1024*1024;
    if(!file.type.startsWith(accepted) || file.size>limit){
      setNotice(t("Formato o tamaño no admitido para vista previa: foto 10 MB, audio 30 MB, video 100 MB."));
      return;
    }
    const url=URL.createObjectURL(file);
    assetsRef.current.push(url);
    setter({url,name:file.name,type:file.type});
    setNotice(t("Vista previa local. No se ha subido ningún archivo ni generado una calificación."));
    feedback();
  }
  function stopQR(){
    qrGenerationRef.current++;
    if(qrTimerRef.current!==null){clearTimeout(qrTimerRef.current);qrTimerRef.current=null;}
    qrStreamRef.current?.getTracks().forEach(track=>track.stop());
    qrStreamRef.current=null;
    const video=qrVideoRef.current;
    if(video){video.pause();video.srcObject=null;}
    setQrScanning(false);
  }
  async function scanQRLive(){
    if(qrScanning){stopQR();return;}
    const Detector=(window as Window & {BarcodeDetector?:QRDetector}).BarcodeDetector;
    if(!Detector || !navigator.mediaDevices?.getUserMedia){
      setNotice(t("La cámara QR en vivo no está disponible en este dispositivo. Puedes seleccionar una imagen."));
      return;
    }
    const generation=++qrGenerationRef.current;
    setQrResult("");
    setQrScanning(true);
    try {
      const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
      if(generation!==qrGenerationRef.current){stream.getTracks().forEach(track=>track.stop());return;}
      qrStreamRef.current=stream;
      const video=qrVideoRef.current;
      if(!video){stopQR();return;}
      video.srcObject=stream;
      await video.play();
      const detector=new Detector({formats:["qr_code"]});
      const inspect=async()=>{
        if(generation!==qrGenerationRef.current || !qrStreamRef.current) return;
        try{
          const results=await detector.detect(video);
          const code=results.find(item=>typeof item.rawValue==="string" && item.rawValue.length>0);
          if(code){
            setQrResult(code.rawValue.slice(0,2000));
            setNotice(t("Código leído localmente. No se abrió ningún enlace ni se registró asistencia."));
            stopQR();
            feedback();
            return;
          }
        }catch{
          setNotice(t("La lectura en vivo falló. Puedes seleccionar una imagen con QR."));
          stopQR();
          return;
        }
        if(generation===qrGenerationRef.current) qrTimerRef.current=setTimeout(inspect,500);
      };
      qrTimerRef.current=setTimeout(inspect,500);
      setNotice(t("Cámara activa. Apunta a un QR; la lectura se realiza solo en este dispositivo."));
    }catch{
      if(generation===qrGenerationRef.current){
        stopQR();
        setNotice(t("Sin acceso a la cámara. Revisa el permiso o selecciona una imagen."));
      }
    }
  }

  async function readQR(file:File|undefined){
    setQrResult("");
    if(!file)return;
    if(!file.type.startsWith("image/") || file.size>10*1024*1024){setNotice(t("Selecciona una imagen de hasta 10 MB."));return;}
    const Detector=(window as Window & {BarcodeDetector?:QRDetector}).BarcodeDetector;
    if(!Detector){setNotice(t("Este dispositivo no admite lectura QR desde imágenes. Puedes abrir la cámara del teléfono para escanearlo externamente."));return;}
    let bitmap:ImageBitmap|undefined;
    try {
      bitmap=await createImageBitmap(file);
      const codes=await new Detector({formats:["qr_code"]}).detect(bitmap);
      setQrResult(codes[0]?.rawValue?.slice(0,2000)??t("No se encontró un QR reconocible."));
      setNotice(t("Lectura local terminada: no se abrió ningún enlace."));
      feedback();
    }catch{setNotice(t("No pudimos leer el QR de esta imagen."));}
    finally{bitmap?.close();}
  }
  async function share(){
    feedback();
    const data={title:"Garciloga",text:t("Conoce Garciloga · desarrollo de competencias profesionales"),url:window.location.origin};
    try{
      if(navigator.share){await navigator.share(data);setNotice(t("Se abrió el panel para compartir."));}
      else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(data.url);setNotice(t("Enlace público copiado."));}
      else setNotice(t("Usa la opción Compartir de tu navegador."));
    }catch(error){
      if(error instanceof Error && error.name==="AbortError")return;
      setNotice(t("No se pudo abrir el menú para compartir."));
    }
  }
  function calendar(){
    if(!calendarAt){setNotice(t("Elige una fecha y hora para el recordatorio."));return;}
    const start=new Date(calendarAt);
    if(Number.isNaN(start.getTime()) || start.getTime()<Date.now()){setNotice(t("Elige una fecha futura válida."));return;}
    const end=new Date(start.getTime()+20*MINUTE);
    const uid=(typeof crypto.randomUUID==="function"?crypto.randomUUID():String(start.getTime()))+"@garciloga.local";
    const body=[
      "BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Garciloga//Mobile Study Reminder//ES",
      "BEGIN:VEVENT","UID:"+uid,"DTSTAMP:"+calendarDate(new Date()),
      "DTSTART:"+calendarDate(start),"DTEND:"+calendarDate(end),
      "SUMMARY:"+safeCalendarText(t("Garciloga: tiempo de estudio")),
      "DESCRIPTION:"+safeCalendarText(t("Abre Garciloga para continuar tu ruta. Puedes activar una alerta en tu calendario.")),
      "END:VEVENT","END:VCALENDAR",""
    ].join("\r\n");
    saveFile(new Blob([body],{type:"text/calendar;charset=utf-8"}),"garciloga-estudio.ics");
    setNotice(t("Evento creado para importar al calendario. Confirma el recordatorio en la aplicación de calendario."));
    feedback();
  }
  // The built-in lessons are authored in Spanish; suggestions already arrive translated from the server.
  function pocketLesson(){
    const item=POCKET[lesson%POCKET.length];
    return {title:t(item.title),objective:t(item.objective),practice:t(item.practice),question:t(item.question)};
  }
  function exportLesson(){
    const chosen=recommendations.length?recommendations[lesson%recommendations.length]:null;
    const p=chosen ? {title:chosen.label,objective:chosen.objective,practice:chosen.example,question:chosen.reflection} : pocketLesson();
    const note=[t("GARCILOGA POCKET COACH · 3 MINUTOS"),p.title,p.objective,t("PRÁCTICA:"),p.practice,t("PARA REFLEXIONAR:"),p.question,"",t("Material orientativo. Sin progreso, calificaciones ni acreditación.")].join("\n\n");
    saveFile(new Blob([note],{type:"text/plain;charset=utf-8"}),"garciloga-microleccion.txt");
    setNotice(t("Microlección descargada para leer sin conexión. No contiene datos privados."));
    feedback();
  }
  async function recordVoice(){
    if(recording){recorderRef.current?.stop();setRecording(false);return;}
    if(!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder==="undefined"){
      setNotice(t("La grabación no está disponible en esta versión del dispositivo. Selecciona un archivo de audio existente."));
      return;
    }
    try {
      const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
      streamRef.current=stream;
      const chunks:BlobPart[]=[];
      const recorder=new MediaRecorder(stream);
      recorderRef.current=recorder;
      recorder.ondataavailable=event=>{if(event.data.size)chunks.push(event.data);};
      recorder.onstop=()=>{
        stream.getTracks().forEach(track=>track.stop());
        streamRef.current=null;
        setRecording(false);
        const result=new Blob(chunks,{type:recorder.mimeType||"audio/webm"});
        if(result.size){const url=URL.createObjectURL(result);assetsRef.current.push(url);setVoice({url,name:"reflexion-grabada",type:result.type});}
        setNotice(t("Grabación guardada temporalmente en esta pantalla; no fue enviada."));
      };
      recorder.start();
      setRecording(true);
      setNotice(t("Grabando solo en tu dispositivo. Pulsa Terminar para detener el micrófono."));
    }catch{
      streamRef.current?.getTracks().forEach(track=>track.stop());streamRef.current=null;
      setNotice(t("Sin permiso o soporte para micrófono. No se grabó audio; puedes seleccionar un archivo local."));
    }
  }
  // Acciones rápidas: /mobile?accion=scan abre la herramienta; nunca enciende cámara ni micrófono.
  const requested=pocketTool(useSearchParams().get("accion"));
  const rootRef=useRef<HTMLDivElement|null>(null);
  useEffect(()=>{
    if(!requested)return;
    choosePocket(requested);
    const drawer=rootRef.current?.closest("details");
    if(drawer)drawer.open=true;
    const calm=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const frame=requestAnimationFrame(()=>rootRef.current?.querySelector(".mobile-pocket-actions")?.scrollIntoView({block:"start",behavior:calm?"auto":"smooth"}));
    // Se limpia la dirección para poder volver a pedir la misma acción.
    const clean=window.setTimeout(()=>window.history.replaceState(null,"","/mobile"),600);
    return ()=>{cancelAnimationFrame(frame);window.clearTimeout(clean);};
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[requested]);
  function choosePocket(next:"learn"|"capture"|"scan"|"voice"){
    if(next===activePocket)return;
    // Closing a panel must release camera/microphone resources.
    if(activePocket==="scan"&&qrScanning)stopQR();
    if(activePocket==="voice"&&recording){
      recorderRef.current?.stop();
      setRecording(false);
    }
    setActivePocket(next);
    feedback();
  }
  // These self-practice suggestions do not certify professional competence.
  const hasRecommendations=recommendations.length>0;
  const activeRecommendation=hasRecommendations?recommendations[lesson%recommendations.length]:null;
  const p=activeRecommendation
    ? {title:activeRecommendation.label,objective:activeRecommendation.objective,
       practice:activeRecommendation.example,question:activeRecommendation.reflection}
    : pocketLesson();
  return <div className="mobile-lab" ref={rootRef}>
    <header className="mobile-lab-hero"><p className="mobile-lab-overline">{t("Garciloga Pocket · Pulso")}</p><h1>{t("¿Qué quieres hacer ahora?")}</h1>
      <p>{t("Una acción a la vez: practica, captura o escanea. Tus permisos y evidencias siguen en los módulos oficiales.")}</p>
      <Link href="/inicio">{t("← Volver a Inicio")}</Link>
    </header>
    {!supported && <p className="mobile-lab-note">{t("Esta experiencia está optimizada para pantallas móviles. Cambia a un teléfono para utilizar los controles táctiles.")}</p>}
    <nav className="mobile-pocket-actions" aria-label={t("Elige tu acción de bolsillo")}>
      {([
        ["learn",t("Practicar"),"3 min"],
        ["capture",t("Foto"),t("Cámara")],
        ["scan",t("Escanear"),"QR"],
        ["voice",t("Mi voz"),t("Audio")]
      ] as const).map(([id,label,description])=>
        <Button variant="secondary" key={id} onClick={()=>choosePocket(id)} aria-pressed={activePocket===id} aria-controls="mobile-pocket-panel">
          <strong>{label}</strong><small>{description}</small>
        </Button>)}
    </nav>
    <div className="mobile-lab-grid mobile-pocket-primary" id="mobile-pocket-panel">
      {activePocket==="learn"&&
      <section className="mobile-lab-card" aria-labelledby="pocket-title">
        <div className="mobile-lab-head"><h2 id="pocket-title">{t("Pocket Coach")}</h2><span>{t("3 min")}</span></div>
        {hasRecommendations && <p className="mobile-lab-note">{t("Sugerencias según tu práctica privada guardada. No representan una evaluación ni una calificación.")}</p>}
        <label className="mobile-lab-field">{t("Objetivo de hoy")}
          <select value={lesson%(hasRecommendations?recommendations.length:POCKET.length)} onChange={event=>{setLesson(Number(event.target.value));feedback();}}>
            {hasRecommendations
              ? recommendations.map((item,index)=><option key={item.sampleId} value={index}>{item.label}</option>)
              : POCKET.map((item,index)=><option key={item.title} value={index}>{t(item.title)}</option>)}
          </select>
        </label>
        <strong>{p.objective}</strong><p>{p.practice}</p>
        <details><summary>{t("Pregunta de reflexión")}</summary><p>{p.question}</p></details>
        {activeRecommendation && <><p>{activeRecommendation.reason}</p><Link href={"/practice#sample-"+encodeURIComponent(activeRecommendation.sampleId)}>{t("Practicar esta muestra →")}</Link></>}
        <Button variant="secondary" onClick={exportLesson}>{t("Guardar para leer sin conexión")}</Button>
        <small>{t("Guía sin acreditación; no reemplaza una lección asignada.")}</small>
      </section>}
      {activePocket==="capture"&&<section className="mobile-lab-card" aria-labelledby="camera-title">
        <div className="mobile-lab-head"><h2 id="camera-title">{t("Evidence Capture")}</h2><span>{t("Local")}</span></div>
        <p>{t("Prepara una fotografía como evidencia; revísala antes de entregarla en tu actividad oficial.")}</p>
        <FileDrop className="mobile-lab-field" label={t("Seleccionar fotografía (cámara si el sistema lo admite)")} accept={["image/*"]} capture="environment" maxBytes={10*1024*1024} onFiles={files=>preview(files[0],setPhoto,"photo")} />
        {photo&&<><img src={photo.url} alt={t("Vista previa de evidencia seleccionada")} className="mobile-lab-preview"/><small>{t("Archivo:")}{" "}{photo.name}</small></>}
        <Link href="/practicar">{t("Ir a actividades autorizadas →")}</Link>
        <small>{t("La foto permanece local. La WebView Android actual puede ofrecer solo elegir archivos. No se sube ni califica desde esta vista.")}</small>
      </section>}
      {activePocket==="scan"&&<section className="mobile-lab-card" aria-labelledby="qr-title">
        <div className="mobile-lab-head"><h2 id="qr-title">{t("Escanear QR")}</h2><span>{t("Imagen")}</span></div>
        <Button variant="secondary" onClick={scanQRLive} aria-pressed={qrScanning}>{qrScanning?t("Detener escáner"):t("Escanear con la cámara")}</Button>
        <video ref={qrVideoRef} playsInline muted autoPlay hidden={!qrScanning} className="mobile-lab-preview" aria-label={t("Vista de la cámara para escanear QR")}/>
        <FileDrop className="mobile-lab-field" label={t("O elegir imagen con QR")} accept={["image/*"]} capture="environment" maxBytes={10*1024*1024} onFiles={files=>void readQR(files[0])} />
        {qrResult&&<output className="mobile-lab-output">{qrResult}</output>}
        <small>{t("La cámara se detiene al salir de la pantalla. No abrimos enlaces automáticamente ni otorgamos acceso por QR.")}</small>
      </section>}
      {activePocket==="voice"&&<section className="mobile-lab-card" aria-labelledby="voice-title">
        <div className="mobile-lab-head"><h2 id="voice-title">{t("Notas de voz")}</h2><span>{t("Privado")}</span></div>
        <p>{t("Graba una reflexión personal cuando el dispositivo permita usar el micrófono.")}</p>
        <Button variant="secondary" onClick={recordVoice} aria-pressed={recording}>{recording?t("Detener grabación"):t("Grabar reflexión")}</Button>
        <FileDrop className="mobile-lab-field" label={t("O seleccionar archivo de audio")} accept={["audio/*"]} maxBytes={30*1024*1024} onFiles={files=>preview(files[0],setVoice,"audio")} />
        {voice&&<><audio controls src={voice.url} aria-label={t("Reproducir audio local")}/><a download="reflexion-garciloga" href={voice.url}>{t("Guardar audio")}</a></>}
        <small>{t("Sin transcripción ni envío; el navegador puede denegar el micrófono.")}</small>
      </section>}
    </div>
    <details className="mobile-pocket-more" onToggle={event=>setUpdatesOpen(event.currentTarget.open)}>
      <summary>{t("Mis avisos, notas y soporte")}{" "}<span>{t("Consultar")}</span></summary>
      {updatesOpen&&<div className="mobile-pocket-detail-content">
        <MobileNotices/>
        <PrivateMobileNotes accountId={accountId}/>
        <MobileSupportEvidence requestId={supportRequestId}/>
      </div>}
    </details>
    <details className="mobile-pocket-more">
      <summary>{t("Más herramientas del dispositivo")}{" "}<span>{t("Opcional")}</span></summary>
      <div className="mobile-lab-grid">
      <section className="mobile-lab-card" aria-labelledby="calendar-title">
        <div className="mobile-lab-head"><h2 id="calendar-title">{t("Recordatorio de estudio")}</h2><span>{t("Calendario")}</span></div>
        <label className="mobile-lab-field">{t("Cuándo estudiar")}<input type="datetime-local" value={calendarAt} onChange={event=>setCalendarAt(event.target.value)}/></label>
        <Button variant="secondary" onClick={calendar}>{t("Añadir al calendario (.ics)")}</Button>
        {(nativeAndroid || nativeIOS) && calendarAt && Number.isFinite(new Date(calendarAt).getTime()) &&
          new Date(calendarAt).getTime()-Date.now() >= 60000 &&
          new Date(calendarAt).getTime()-Date.now() <= 30*86400000 &&
          <a href={"garciloga://reminder/schedule?at="+new Date(calendarAt).getTime()}>{t("Programar aviso local en esta app")}</a>}
        <small>{t("En Android/iOS puedes programar un aviso local con permiso, o importar .ics a tu calendario. Los avisos push remotos aún no están activos.")}</small>
      </section>
      <section className="mobile-lab-card" aria-labelledby="simulation-title">
        <div className="mobile-lab-head"><h2 id="simulation-title">{t("Simulación en cámara")}</h2><span>{t("Autoevaluación")}</span></div>
        <p>{t("Practica una presentación: explica una incidencia, su impacto y el siguiente paso en 60 segundos.")}</p>
        <MobileVideoRecorder/>
        <FileDrop className="mobile-lab-field" label={t("Seleccionar video (cámara si el sistema lo admite)")} accept={["video/*"]} capture="user" maxBytes={100*1024*1024} onFiles={files=>preview(files[0],setVideo,"video")} />
        {video&&<video controls playsInline src={video.url} className="mobile-lab-preview" aria-label={t("Video de autoevaluación")}/>}
        <details><summary>{t("Lista de autoevaluación")}</summary><p>{t("¿Expliqué contexto, decisión, responsable y siguiente actualización sin compartir datos sensibles?")}</p></details>
        <small>{t("Sin reconocimiento facial, carga de videos ni calificación automática.")}</small>
      </section>
      <section className="mobile-lab-card" aria-labelledby="biometric-title">
        <div className="mobile-lab-head"><h2 id="biometric-title">{t("Acceso protegido")}</h2><span>{t("Android · iOS")}</span></div>
        <p>{t("Confirma tu identidad al regresar a Garciloga. Este bloqueo local no reemplaza tu sesión ni los permisos del servidor.")}</p>
        {nativeAndroid || nativeIOS ? <><a href="garciloga://security/enable">{t("Activar protección con biometría o bloqueo del teléfono")}</a><a href="garciloga://security/disable">{t("Desactivar protección (requiere confirmación)")}</a></> : <small>{t("Disponible desde las aplicaciones nativas Android e iOS compatibles.")}</small>}
      </section>
      <section className="mobile-lab-card" aria-labelledby="native-tools-title">
        <div className="mobile-lab-head"><h2 id="native-tools-title">{t("Herramientas Android")}</h2><span>{t("Sin barra fija")}</span></div>
        <p>{t("Busca dentro de la página, imprime o guarda PDF, abre Descargas y comparte la URL pública sin ocupar espacio permanente de la pantalla.")}</p>
        {nativeAndroid ? <a href="garciloga://tools/menu">{t("Abrir herramientas nativas")}</a> :
          <small>{t("El menú adicional se habilita al abrir Garciloga desde la aplicación Android compatible.")}</small>}
      </section>
      <section className="mobile-lab-card" aria-labelledby="native-title">
        <div className="mobile-lab-head"><h2 id="native-title">{t("Herramientas del dispositivo")}</h2><span>{t("Opcional")}</span></div>
        {nativeAndroid || nativeIOS ? <a href="garciloga://share/public">{t("Compartir con las aplicaciones del teléfono")}</a> : <Button variant="secondary" onClick={share}>{t("Compartir Garciloga")}</Button>}
        <Switch className="mobile-lab-switch" isSelected={haptics} onChange={setHaptics}>{t("Respuesta táctil al interactuar")}</Switch>
        {haptics && (nativeAndroid || nativeIOS) && <a href="garciloga://haptic/tap">{t("Probar respuesta táctil nativa")}</a>}
        <p>{t("La vibración puede no estar disponible en algunos teléfonos o navegadores.")}</p>
      </section>
      </div>
    </details>
    <details className="mobile-pocket-more mobile-pocket-status">
      <summary>{t("Estado técnico de las funciones móviles")}{" "}<span>{t("Detalles")}</span></summary>
      <section className="mobile-lab-status" aria-labelledby="status-title">
      <h2 id="status-title">{t("Funciones móviles y estado de desarrollo")}</h2>
      <p>{t("El diseño completo incorpora doce capacidades. Las integraciones nativas y del servidor permanecen bloqueadas hasta superar sus controles.")}</p>
      <ul>{MOBILE_CAPABILITIES.map(c=><li key={c.id}><div><strong>{t(c.title)}</strong><p>{t(c.detail)}</p>{c.gate&&<small>{t("Pendiente:")}{" "}{t(c.gate)}</small>}</div><span className="mobile-lab-state">{c.state==="blocked"?t("Por integrar"):c.state==="existing"?t("Parcial"):t("Herramienta local")}</span></li>)}</ul>
      </section>
    </details>
    <p role="status" aria-live="polite" className="mobile-lab-toast">{notice}</p>
  </div>;
}
