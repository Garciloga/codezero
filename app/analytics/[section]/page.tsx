import {notFound} from 'next/navigation';
import AnalyticsScreen,{type AnalyticsQuery} from '../analytics-screen';
import {analyticsSection} from '../../../lib/orbit-analytics';
export const dynamic='force-dynamic';
export const metadata={title:'Analítica · Garciloga',robots:{index:false,follow:false}};
export default async function AnalyticsSectionPage({params,searchParams}:{params:Promise<{section:string}>;searchParams:Promise<AnalyticsQuery>}){
 const [route,query]=await Promise.all([params,searchParams]);const section=analyticsSection(route.section);if(!section)notFound();return <AnalyticsScreen section={section} query={query}/>;
}
