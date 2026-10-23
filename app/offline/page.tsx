import Link from "next/link";
import LocalizedContent from "../components/localization/server";
import {translatedMetadata} from "../../lib/localization/metadata";
import StateMessage from "../components/state-message";

export async function generateMetadata(){return translatedMetadata({title:"Sin conexión",robots:{index:false,follow:false}});}
/** Offline shell contains no personal data; storage and retry behavior are unchanged. */
export default function OfflinePage(){
 return <LocalizedContent><main className="wrap ds-offline">
  <StateMessage kind="empty" icon="offline" headingLevel={1} title="Sin conexión">
   <p>No hay conexión a internet. Tu avance y tus datos se guardan en el servidor, así que nada se pierde: cuando vuelva la conexión, abre de nuevo la página.</p>
   <p>Por privacidad, la aplicación no guarda en el teléfono tus páginas ni tus datos; solo esta página y los archivos de diseño.</p>
   <Link className="btn" href="/dashboard">Reintentar</Link>
  </StateMessage>
 </main></LocalizedContent>;
}
