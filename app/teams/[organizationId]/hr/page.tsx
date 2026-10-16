import { notFound } from "next/navigation";
import { companyContext } from "../../../../lib/company-server";
import { isUuid, workspaceSandboxEnabled } from "../../../../lib/workspace-sandbox";
import HrWorkspace from "./hr-workspace";

export const dynamic = "force-dynamic";
export default async function CompanyHr({
  params,
}: { params: Promise<{ organizationId: string }> }) {
  if (!workspaceSandboxEnabled() || process.env.GARCILOGA_HR_EMPLOYEES !== "1")
    notFound();
  const { organizationId } = await params;
  if (!isUuid(organizationId)) notFound();
  const session = await companyContext(organizationId);
  if (!session?.manager) notFound();
  return <main className="wrap">
    <h1>Recursos Humanos</h1>
    <p>{session.company.name} · Expedientes y movimientos laborales</p>
    <p>Espacio de pruebas aislado. Las invitaciones únicamente quedan preparadas;
      la gestión de identidades y los cargos de licencias pertenecen a otros módulos.</p>
    <HrWorkspace organizationId={organizationId}/>
  </main>;
}
