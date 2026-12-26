import Link from 'next/link';
import Workbench from "./workbench";
import { messages } from "../../../../lib/talent/hiring/i18n.ts";
export default async function HiringPage({
  params,
}: {
  params: Promise<{ organizationId: string }>;
}) {
  if (
    process.env.TALENT_ENABLED !== "1" ||
    process.env.TALENT_HIRING_ENABLED !== "1"
  )
    return (
      <main className="wrap"><section className="gds-empty"><h1>Garciloga Talent</h1><p>{messages.es.disabled}</p><Link className="btn secondary" href="/teams">Ir a mis empresas</Link></section></main>
    );
  const { organizationId } = await params;
  return <Workbench organizationId={organizationId} />;
}
