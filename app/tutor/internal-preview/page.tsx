import { notFound, redirect } from "next/navigation";
import LocalizedContent from "../../components/localization/server";
import { workspaceUser } from "../../../lib/workspace-server";
import { internalTutorConfig } from "../../../lib/tutor-internal-policy";
import InternalTutorPreviewClient from "./preview-client";

export const metadata={title:"Tutor IA · prueba interna | Garciloga",robots:{index:false,follow:false}};
export default async function InternalPreviewPage(){
  // Keep this path invisible to customers unless ALL internal guards are met.
  if(process.env.GARCILOGA_TUTOR_INTERNAL_PREVIEW!=="1") notFound();
  const session=await workspaceUser();
  if(!session)redirect("/login");
  if(session.profile?.status!=="active" || !internalTutorConfig(process.env,session.user.id))notFound();
  return <LocalizedContent><main className="wrap"><section className="card">
    <header className="gx-heading"><p className="gx-eyebrow">Prueba interna · datos sintéticos</p><h1>Tutor IA: comparación interna de proveedores</h1></header>
    <p>Este espacio no está abierto a alumnos. Utiliza escenarios inventados, no
    consulta la cuota mensual del Tutor de pago y no habilita compras ni suscripciones.</p>
    <InternalTutorPreviewClient/>
    <p className="muted">El servicio gratuito puede tratar las solicitudes según las
    condiciones del proveedor. Nunca escribas datos personales o de clientes.</p>
  </section></main></LocalizedContent>;
}
