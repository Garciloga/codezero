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
      setNotice("Formato o tamaño no admitido para vista previa: foto 10 MB, audio 30 MB, video 100 MB.");
      return;
    }
    const url=URL.createObjectURL(file);
    assetsRef.current.push(url);
    setter({url,name:file.name,type:file.type});
    setNotice("Vista previa local. No se ha subido ningún archivo ni generado una calificación.");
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
      setNotice("La cámara QR en vivo no está disponible en este dispositivo. Puedes seleccionar una imagen.");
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
            setNotice("Código leído localmente. No se abrió ningún enlace ni se registró asistencia.");
            stopQR();
            feedback();
            return;
          }
        }catch{
          setNotice("La lectura en vivo falló. Puedes seleccionar una imagen con QR.");
          stopQR();
          return;
        }
        if(generation===qrGenerationRef.current) qrTimerRef.current=setTimeout(inspect,500);
      };
      qrTimerRef.current=setTimeout(inspect,500);
      setNotice("Cámara activa. Apunta a un QR; la lectura se realiza solo en este dispositivo.");
    }catch{
      if(generation===qrGenerationRef.current){
        stopQR();
        setNotice("Sin acceso a la cámara. Revisa el permiso o selecciona una imagen.");
      }
    }
  }

  async function readQR(file:File|undefined){
    setQrResult("");
    if(!file)return;
    if(!file.type.startsWith("image/") || file.size>10*1024*1024){setNotice("Selecciona una imagen de hasta 10 MB.");return;}
    const Detector=(window as Window & {BarcodeDetector?:QRDetector}).BarcodeDetector;
    if(!Detector){setNotice("Este dispositivo no admite lectura QR desde imágenes. Puedes abrir la cámara del teléfono para escanearlo externamente.");return;}
    let bitmap:ImageBitmap|undefined;
    try {
      bitmap=await createImageBitmap(file);
      const codes=await new Detector({formats:["qr_code"]}).detect(bitmap);
      setQrResult(codes[0]?.rawValue?.slice(0,2000)??"No se encontró un QR reconocible.");
      setNotice("Lectura local terminada: no se abrió ningún enlace.");
      feedback();
    }catch{setNotice("No pudimos leer el QR de esta imagen.");}
    finally{bitmap?.close();}
  }
  async function share(){
    feedback();
    const data={title:"Garciloga",text:"Conoce Garciloga · desarrollo de competencias profesionales",url:window.location.origin};
    try{
      if(navigator.share){await navigator.share(data);setNotice("Se abrió el panel para compartir.");}
      else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(data.url);setNotice("Enlace público copiado.");}
      else setNotice("Usa la opción Compartir de tu navegador.");
    }catch(error){
      if(error instanceof Error && error.name==="AbortError")return;
      setNotice("No se pudo abrir el menú para compartir.");
    }
  }
  function calendar(){
    if(!calendarAt){setNotice("Elige una fecha y hora para el recordatorio.");return;}
    const start=new Date(calendarAt);
    if(Number.isNaN(start.getTime()) || start.getTime()<Date.now()){setNotice("Elige una fecha futura válida.");return;}
    const end=new Date(start.getTime()+20*MINUTE);
    const uid=(typeof crypto.randomUUID==="function"?crypto.randomUUID():String(start.getTime()))+"@garciloga.local";
    const body=[
      "BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Garciloga//Mobile Study Reminder//ES",
      "BEGIN:VEVENT","UID:"+uid,"DTSTAMP:"+calendarDate(new Date()),
      "DTSTART:"+calendarDate(start),"DTEND:"+calendarDate(end),
      "SUMMARY:"+safeCalendarText("Garciloga: tiempo de estudio"),
      "DESCRIPTION:"+safeCalendarText("Abre Garciloga para continuar tu ruta. Puedes activar una alerta en tu calendario."),
      "END:VEVENT","END:VCALENDAR",""
    ].join("\r\n");
    saveFile(new Blob([body],{type:"text/calendar;charset=utf-8"}),"garciloga-estudio.ics");
    setNotice("Evento creado para importar al calendario. Confirma el recordatorio en la aplicación de calendario.");
    feedback();
  }
  function exportLesson(){
    const chosen=recommendations.length?recommendations[lesson%recommendations.length]:null;
    const p=chosen ? {title:chosen.label,objective:chosen.objective,practice:chosen.example,question:chosen.reflection} : POCKET[lesson%POCKET.length];
    const note=["GARCILOGA POCKET COACH · 3 MINUTOS",p.title,p.objective,"PRÁCTICA:",p.practice,"PARA REFLEXIONAR:",p.question,"","Material orientativo. Sin progreso, calificaciones ni acreditación."].join("\n\n");
    saveFile(new Blob([note],{type:"text/plain;charset=utf-8"}),"garciloga-microleccion.txt");
    setNotice("Microlección descargada para leer sin conexión. No contiene datos privados.");
    feedback();
  }
  async function recordVoice(){
    if(recording){recorderRef.current?.stop();setRecording(false);return;}
    if(!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder==="undefined"){
      setNotice("La grabación no está disponible en esta versión del dispositivo. Selecciona un archivo de audio existente.");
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
        setNotice("Grabación guardada temporalmente en esta pantalla; no fue enviada.");
      };
      recorder.start();
      setRecording(true);
      setNotice("Grabando solo en tu dispositivo. Pulsa Terminar para detener el micrófono.");
    }catch{
      streamRef.current?.getTracks().forEach(track=>track.stop());streamRef.current=null;
      setNotice("Sin permiso o soporte para micrófono. No se grabó audio; puedes seleccionar un archivo local.");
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
    : POCKET[lesson%POCKET.length];
  return <div className="mobile-lab" ref={rootRef}>
    <header className="mobile-lab-hero"><p className="mobile-lab-overline">Garciloga Pocket · Pulso</p><h1>¿Qué quieres hacer ahora?</h1>
      <p>Una acción a la vez: practica, captura o escanea. Tus permisos y evidencias siguen en los módulos oficiales.</p>
      <Link href="/inicio">← Volver a Inicio</Link>
    </header>
    {!supported && <p className="mobile-lab-note">Esta experiencia está optimizada para pantallas móviles. Cambia a un teléfono para utilizar los controles táctiles.</p>}
    <nav className="mobile-pocket-actions" aria-label="Elige tu acción de bolsillo">
      {([
        ["learn","Practicar","3 min"],
        ["capture","Foto","Cámara"],
        ["scan","Escanear","QR"],
        ["voice","Mi voz","Audio"]
      ] as const).map(([id,label,description])=>
        <Button variant="secondary" key={id} onClick={()=>choosePocket(id)} aria-pressed={activePocket===id} aria-controls="mobile-pocket-panel">
          <strong>{label}</strong><small>{description}</small>
        </Button>)}
    </nav>
    <div className="mobile-lab-grid mobile-pocket-primary" id="mobile-pocket-panel">
      {activePocket==="learn"&&
      <section className="mobile-lab-card" aria-labelledby="pocket-title">
        <div className="mobile-lab-head"><h2 id="pocket-title">Pocket Coach</h2><span>3 min</span></div>
        {hasRecommendations && <p className="mobile-lab-note">Sugerencias según tu práctica privada guardada. No representan una evaluación ni una calificación.</p>}
        <label className="mobile-lab-field">Objetivo de hoy
          <select value={lesson%(hasRecommendations?recommendations.length:POCKET.length)} onChange={event=>{setLesson(Number(event.target.value));feedback();}}>
            {hasRecommendations
              ? recommendations.map((item,index)=><option key={item.sampleId} value={index}>{item.label}</option>)
              : POCKET.map((item,index)=><option key={item.title} value={index}>{item.title}</option>)}
          </select>
        </label>
        <strong>{p.objective}</strong><p>{p.practice}</p>
        <details><summary>Pregunta de reflexión</summary><p>{p.question}</p></details>
        {activeRecommendation && <><p>{activeRecommendation.reason}</p><Link href={"/practice#sample-"+encodeURIComponent(activeRecommendation.sampleId)}>Practicar esta muestra →</Link></>}
        <Button variant="secondary" onClick={exportLesson}>Guardar para leer sin conexión</Button>
        <small>Guía sin acreditación; no reemplaza una lección asignada.</small>
      </section>}
      {activePocket==="capture"&&<section className="mobile-lab-card" aria-labelledby="camera-title">
        <div className="mobile-lab-head"><h2 id="camera-title">Evidence Capture</h2><span>Local</span></div>
        <p>Prepara una fotografía como evidencia; revísala antes de entregarla en tu actividad oficial.</p>
        <FileDrop className="mobile-lab-field" label="Seleccionar fotografía (cámara si el sistema lo admite)" accept={["image/*"]} capture="environment" maxBytes={10*1024*1024} onFiles={files=>preview(files[0],setPhoto,"photo")} />
        {photo&&<><img src={photo.url} alt="Vista previa de evidencia seleccionada" className="mobile-lab-preview"/><small>Archivo: {photo.name}</small></>}
        <Link href="/practicar">Ir a actividades autorizadas →</Link>
        <small>La foto permanece local. La WebView Android actual puede ofrecer solo elegir archivos. No se sube ni califica desde esta vista.</small>
      </section>}
      {activePocket==="scan"&&<section className="mobile-lab-card" aria-labelledby="qr-title">
        <div className="mobile-lab-head"><h2 id="qr-title">Escanear QR</h2><span>Imagen</span></div>
        <Button variant="secondary" onClick={scanQRLive} aria-pressed={qrScanning}>{qrScanning?"Detener escáner":"Escanear con la cámara"}</Button>
        <video ref={qrVideoRef} playsInline muted autoPlay hidden={!qrScanning} className="mobile-lab-preview" aria-label="Vista de la cámara para escanear QR"/>
        <FileDrop className="mobile-lab-field" label="O elegir imagen con QR" accept={["image/*"]} capture="environment" maxBytes={10*1024*1024} onFiles={files=>void readQR(files[0])} />
        {qrResult&&<output className="mobile-lab-output">{qrResult}</output>}
        <small>La cámara se detiene al salir de la pantalla. No abrimos enlaces automáticamente ni otorgamos acceso por QR.</small>
      </section>}
      {activePocket==="voice"&&<section className="mobile-lab-card" aria-labelledby="voice-title">
        <div className="mobile-lab-head"><h2 id="voice-title">Notas de voz</h2><span>Privado</span></div>
        <p>Graba una reflexión personal cuando el dispositivo permita usar el micrófono.</p>
        <Button variant="secondary" onClick={recordVoice} aria-pressed={recording}>{recording?"Detener grabación":"Grabar reflexión"}</Button>
        <FileDrop className="mobile-lab-field" label="O seleccionar archivo de audio" accept={["audio/*"]} maxBytes={30*1024*1024} onFiles={files=>preview(files[0],setVoice,"audio")} />
        {voice&&<><audio controls src={voice.url} aria-label="Reproducir audio local"/><a download="reflexion-garciloga" href={voice.url}>Guardar audio</a></>}
        <small>Sin transcripción ni envío; el navegador puede denegar el micrófono.</small>
      </section>}
    </div>
    <details className="mobile-pocket-more" onToggle={event=>setUpdatesOpen(event.currentTarget.open)}>
      <summary>Mis avisos, notas y soporte <span>Consultar</span></summary>
      {updatesOpen&&<div className="mobile-pocket-detail-content">
        <MobileNotices/>
        <PrivateMobileNotes accountId={accountId}/>
        <MobileSupportEvidence requestId={supportRequestId}/>
      </div>}
    </details>
    <details className="mobile-pocket-more">
      <summary>Más herramientas del dispositivo <span>Opcional</span></summary>
      <div className="mobile-lab-grid">
      <section className="mobile-lab-card" aria-labelledby="calendar-title">
        <div className="mobile-lab-head"><h2 id="calendar-title">Recordatorio de estudio</h2><span>Calendario</span></div>
        <label className="mobile-lab-field">Cuándo estudiar<input type="datetime-local" value={calendarAt} onChange={event=>setCalendarAt(event.target.value)}/></label>
        <Button variant="secondary" onClick={calendar}>Añadir al calendario (.ics)</Button>
        {(nativeAndroid || nativeIOS) && calendarAt && Number.isFinite(new Date(calendarAt).getTime()) &&
          new Date(calendarAt).getTime()-Date.now() >= 60000 &&
          new Date(calendarAt).getTime()-Date.now() <= 30*86400000 &&
          <a href={"garciloga://reminder/schedule?at="+new Date(calendarAt).getTime()}>Programar aviso local en esta app</a>}
        <small>En Android/iOS puedes programar un aviso local con permiso, o importar .ics a tu calendario. Los avisos push remotos aún no están activos.</small>
      </section>
      <section className="mobile-lab-card" aria-labelledby="simulation-title">
        <div className="mobile-lab-head"><h2 id="simulation-title">Simulación en cámara</h2><span>Autoevaluación</span></div>
        <p>Practica una presentación: explica una incidencia, su impacto y el siguiente paso en 60 segundos.</p>
        <MobileVideoRecorder/>
        <FileDrop className="mobile-lab-field" label="Seleccionar video (cámara si el sistema lo admite)" accept={["video/*"]} capture="user" maxBytes={100*1024*1024} onFiles={files=>preview(files[0],setVideo,"video")} />
        {video&&<video controls playsInline src={video.url} className="mobile-lab-preview" aria-label="Video de autoevaluación"/>}
        <details><summary>Lista de autoevaluación</summary><p>¿Expliqué contexto, decisión, responsable y siguiente actualización sin compartir datos sensibles?</p></details>
        <small>Sin reconocimiento facial, carga de videos ni calificación automática.</small>
      </section>
      <section className="mobile-lab-card" aria-labelledby="biometric-title">
        <div className="mobile-lab-head"><h2 id="biometric-title">Acceso protegido</h2><span>Android · iOS</span></div>
        <p>Confirma tu identidad al regresar a Garciloga. Este bloqueo local no reemplaza tu sesión ni los permisos del servidor.</p>
        {nativeAndroid || nativeIOS ? <><a href="garciloga://security/enable">Activar protección con biometría o bloqueo del teléfono</a><a href="garciloga://security/disable">Desactivar protección (requiere confirmación)</a></> : <small>Disponible desde las aplicaciones nativas Android e iOS compatibles.</small>}
      </section>
      <section className="mobile-lab-card" aria-labelledby="native-tools-title">
        <div className="mobile-lab-head"><h2 id="native-tools-title">Herramientas Android</h2><span>Sin barra fija</span></div>
        <p>Busca dentro de la página, imprime o guarda PDF, abre Descargas y comparte la URL pública sin ocupar espacio permanente de la pantalla.</p>
        {nativeAndroid ? <a href="garciloga://tools/menu">Abrir herramientas nativas</a> :
          <small>El menú adicional se habilita al abrir Garciloga desde la aplicación Android compatible.</small>}
      </section>
      <section className="mobile-lab-card" aria-labelledby="native-title">
        <div className="mobile-lab-head"><h2 id="native-title">Herramientas del dispositivo</h2><span>Opcional</span></div>
        {nativeAndroid || nativeIOS ? <a href="garciloga://share/public">Compartir con las aplicaciones del teléfono</a> : <Button variant="secondary" onClick={share}>Compartir Garciloga</Button>}
        <Switch className="mobile-lab-switch" isSelected={haptics} onChange={setHaptics}>Respuesta táctil al interactuar</Switch>
        {haptics && (nativeAndroid || nativeIOS) && <a href="garciloga://haptic/tap">Probar respuesta táctil nativa</a>}
        <p>La vibración puede no estar disponible en algunos teléfonos o navegadores.</p>
      </section>
      </div>
    </details>
    <details className="mobile-pocket-more mobile-pocket-status">
      <summary>Estado técnico de las funciones móviles <span>Detalles</span></summary>
      <section className="mobile-lab-status" aria-labelledby="status-title">
      <h2 id="status-title">Funciones móviles y estado de desarrollo</h2>
      <p>El diseño completo incorpora doce capacidades. Las integraciones nativas y del servidor permanecen bloqueadas hasta superar sus controles.</p>
      <ul>{MOBILE_CAPABILITIES.map(c=><li key={c.id}><div><strong>{c.title}</strong><p>{c.detail}</p>{c.gate&&<small>Pendiente: {c.gate}</small>}</div><span className="mobile-lab-state">{c.state==="blocked"?"Por integrar":c.state==="existing"?"Parcial":"Herramienta local"}</span></li>)}</ul>
      </section>
    </details>
    <p role="status" aria-live="polite" className="mobile-lab-toast">{notice}</p>
  </div>;
}
