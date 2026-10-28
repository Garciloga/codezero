import AnalyticsScreen,{type AnalyticsQuery} from './analytics-screen';
export const dynamic='force-dynamic';
export const metadata={title:'Analítica · Garciloga',robots:{index:false,follow:false}};
export default async function AnalyticsPage({searchParams}:{searchParams:Promise<AnalyticsQuery>}){return <AnalyticsScreen section="overview" query={await searchParams}/>;}
