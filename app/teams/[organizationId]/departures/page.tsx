import {notFound} from 'next/navigation';
import Link from 'next/link';
import {departureContext,departureSnapshot} from '../../../../lib/company-departures-server';
import {companyLifecycleCopy} from '../../../../lib/localization/company-lifecycle';
import {localeContext} from '../../../../lib/localization/server';
import CompanyDepartures,{type DepartureData} from '../../../components/enterprise/company-departures';
import "../../../design-system/tokens.css";
import "../../../design-system/app-components.css";
import "../team-governance.css";
export default async function Page({params}:{params:Promise<{organizationId:string}>}){
 const {organizationId:org}=await params,session=await departureContext(org);if(!session)notFound();
 const t=companyLifecycleCopy((await localeContext()).locale),data=await departureSnapshot(org,session);
 return <main className="wrap team-development-page gx-page gds-app team-governance team-departures"><header className="gx-heading"><h1>{t.title}</h1></header><nav className="team-governance-nav" aria-label="Navegación"><Link href={`/teams/${org}/licenses`}>{t.back}</Link></nav><CompanyDepartures org={org} initial={data as DepartureData}/></main>;
}
