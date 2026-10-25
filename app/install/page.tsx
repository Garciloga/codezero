import Link from "next/link";
import LocalizedContent from "../components/localization/server";
import {translatedMetadata} from "../../lib/localization/metadata";

export async function generateMetadata(){return translatedMetadata({title:"Instalar la aplicación",description:"Cómo instalar Garciloga en Android, iPhone y computadora."});}
/** Lote 7.1 · instrucciones de instalación de la aplicación web, sin tienda ni pagos. */
export default function InstallPage(){
 return <LocalizedContent><main className="wrap"><h1>Instalar la aplicación</h1>
  <p>Garciloga se puede instalar desde el navegador, sin tienda de aplicaciones. Se abre en pantalla completa desde el ícono, con la misma cuenta y el mismo avance.</p>
  <section className="card"><h2>APK Android aprobada</h2><p>La versión 1.2.0 está disponible por descarga directa. Es el archivo aprobado; las actualizaciones del contenido web conectado no requieren reinstalarlo.</p><Link className="btn" href="/descargas">Descargar APK e instrucciones</Link></section><section className="card"><h2>Android · opción desde el navegador</h2><ol><li>Abre Garciloga en Chrome.</li><li>Toca el menú de tres puntos.</li><li>Elige «Instalar aplicación» o «Agregar a la pantalla principal».</li></ol></section>
  <section className="card"><h2>iPhone y iPad</h2><ol><li>Abre Garciloga en Safari.</li><li>Toca el botón Compartir.</li><li>Elige «Agregar a inicio» y confirma.</li></ol></section>
  <section className="card"><h2>Computadora</h2><ol><li>Abre Garciloga en Chrome o Edge.</li><li>Haz clic en el ícono de instalar de la barra de direcciones.</li><li>Confirma «Instalar».</li></ol></section>
  <section className="card"><h2>Qué esperar</h2><ul><li>Necesitas conexión para estudiar y guardar avance; sin conexión verás un aviso, nunca datos viejos.</li><li>Los diplomas guardados se pueden descargar en PDF desde el teléfono.</li><li>Al cerrar sesión en un equipo compartido, la aplicación no conserva tus páginas.</li></ul></section>
  <p><Link className="btn" href="/dashboard">Ir a Mi Garciloga</Link></p></main></LocalizedContent>;
}
