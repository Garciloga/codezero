'use client';
import LocalizedContent from '../../components/localization/client';
import { Button } from "../../ui";
export default function AcademyError({reset}:{reset:()=>void}){
 return <LocalizedContent><main className="wrap"><h1>Prisma</h1><p role="alert">No fue posible cargar la academia. Tus registros no se han modificado.</p><Button variant="secondary" onClick={reset}>Volver a intentar</Button></main></LocalizedContent>;
}
