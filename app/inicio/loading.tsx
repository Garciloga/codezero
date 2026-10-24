import LocalizedContent from '../components/localization/server';
import StateMessage from '../components/state-message';
export default function Loading(){return <LocalizedContent><main className="wrap" aria-busy="true"><StateMessage kind="loading" title="Cargando tu avance y las fuentes disponibles…"/></main></LocalizedContent>;}
