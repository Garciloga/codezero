'use client';
import LocalizedContent from '../../components/localization/client';
import { Button } from "../../ui";
export default function ManagementError({reset}:{reset:()=>void}){return <LocalizedContent><main className="wrap"><h1>Laboratorio Prisma</h1><p role="alert">No pudimos cargar el acceso al laboratorio. Si una operación quedó sin confirmación, consulta su historial antes de crear otra solicitud.</p><Button variant="secondary" onClick={reset}>Volver a consultar</Button></main></LocalizedContent>;}
