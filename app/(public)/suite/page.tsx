import SuiteOverview from '../../components/suite-overview';
import {publicMetadata} from '../../../lib/public-metadata';
import {localeContext} from '../../../lib/localization/server';
import {SUITE_COPY} from '../../../lib/suite-catalog';
export async function generateMetadata(){const {locale}=await localeContext();const t=SUITE_COPY[locale as keyof typeof SUITE_COPY]??SUITE_COPY.es;return publicMetadata(t.title,t.intro,'/suite');}
export default async function SuitePage(){const {locale}=await localeContext();const t=SUITE_COPY[locale as keyof typeof SUITE_COPY]??SUITE_COPY.es;return <main className="wrap public-home"><header id="overview"><h1>{t.title}</h1></header><SuiteOverview/></main>;}
