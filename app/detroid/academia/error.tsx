'use client';
import LocalizedContent from '../../components/localization/client';
export default function AcademyError({reset}:{reset:()=>void}){
 return <LocalizedContent><main className="wrap"><h1>Prisma</h1><p role="alert">No fue posible cargar la academia. Tus registros no se han modificado.</p><button type="button" onClick={reset}>Volver a intentar</button></main></LocalizedContent>;
}
