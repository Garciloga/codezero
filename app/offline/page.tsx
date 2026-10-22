import Link from "next/link";
import LocalizedContent from "../components/localization/server";
import {translatedMetadata} from "../../lib/localization/metadata";

export async function generateMetadata(){return translatedMetadata({title:"Sin conexión",robots:{index:false,follow:false}});}
/** Lote 7.1 · página que el service worker muestra sin conexión. No contiene datos de la persona. */
export default function OfflinePage(){
 return <LocalizedContent><main className="wrap"><h1>Sin conexión</h1>
  <p>No hay conexión a internet. Tu avance y tus datos se guardan en el servidor, así que nada se pierde: cuando vuelva la conexión, abre de nuevo la página.</p>
  <p>Por privacidad, la aplicación no guarda en el teléfono tus páginas ni tus datos; solo esta página y los archivos de diseño.</p>
  <p><Link className="btn" href="/dashboard">Reintentar</Link></p></main></LocalizedContent>;
}
