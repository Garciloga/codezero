import {InventoryRecovery} from "../../components/inventory/InventoryRecovery";
import Link from "next/link";
import LocalizedContent from "../components/localization/server";
import {translatedMetadata} from "../../lib/localization/metadata";
import StateMessage from "../components/state-message";

export async function generateMetadata(){return translatedMetadata({title:"Sin conexión",robots:{index:false,follow:false}});}
/** Offline shell contains no personal data; storage and retry behavior are unchanged. */
export default function OfflinePage(){
 return <LocalizedContent><main className="wrap ds-offline">
  <InventoryRecovery/>
  <StateMessage kind="empty" icon="offline" headingLevel={1} title="Sin conexión">
   <p>No hay conexión a internet. Los avances confirmados por el servidor permanecen en tu cuenta; los formularios que no se hayan enviado deben revisarse al recuperar la conexión.</p>
   <p>Para protegerte, Garciloga no guarda copias de tus páginas privadas ni de tus calificaciones. Esta pantalla contiene únicamente ejercicios públicos.</p>
   <section aria-labelledby="offline-practice-title" className="gx-panel" style={{marginTop:16,padding:16}}>
     <h2 id="offline-practice-title">Practica 3 minutos mientras vuelve la red</h2>
     <p>Estas actividades son orientativas y no cuentan como evaluaciones ni progreso académico.</p>
     <details><summary>Atención al cliente</summary><p>Un cliente informa que no puede completar su tarea. Describe el impacto, quién dará seguimiento y cuándo recibirá una actualización. Nunca pidas contraseñas.</p></details>
     <details><summary>Onboarding</summary><p>Define una meta observable para la primera semana del cliente y explica qué evidencia confirmaría que puede usar el producto por su cuenta.</p></details>
     <details><summary>Gestión de proyectos</summary><p>Una tarea espera una aprobación. Identifica la dependencia, el responsable y una alternativa de bajo riesgo sin prometer fechas aún no confirmadas.</p></details>
   </section>
   <Link className="btn" href="/dashboard">Reintentar</Link>
  </StateMessage>
 </main></LocalizedContent>;
}
