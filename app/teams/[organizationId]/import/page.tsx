import {notFound} from 'next/navigation';
import Link from 'next/link';
import {operationsImportCompany} from '../../../../lib/operations-server';
import {companyCapacity} from '../../../../lib/company-server';
import ImportStaging from '../../../components/enterprise/import-staging';
import TeamImport from '../../../components/enterprise/team-import';
import LocalizedContent from '../../../components/localization/server';
export default async function ImportPage({params}:{params:Promise<{organizationId:string}>}){
 const {organizationId:org}=await params,session=await operationsImportCompany(org);if(!session)notFound();
 const capacity=await companyCapacity(org);
 return <LocalizedContent><main className="wrap">
  <h1>Alta masiva por Excel</h1><p translate="no">{session.company.name}</p>
  <p><Link href={`/teams/${org}`}>Volver a mi compañía</Link> · <Link href={`/teams/${org}/licenses`}>Licencias</Link></p>
  <p>Asientos disponibles: {capacity.available}. Columnas aceptadas: correo (obligatoria), nombre, rol (colaborador, supervisor, gerente o administrador), puesto, equipo y reporta a (correo de un jefe que ya sea miembro). Crea los equipos en Configuración antes de importar.</p>
  <TeamImport org={org}/><ImportStaging org={org}/>
 </main></LocalizedContent>;
}
