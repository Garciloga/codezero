import OneOnOnes from './meeting-page';
export const dynamic='force-dynamic';
export const metadata={title:'One-on-One · reuniones | Garciloga',robots:{index:false,follow:false}};
export default function Page(props:{params:Promise<{organizationId:string}>;searchParams:Promise<{done?:string;error?:string}>}){
 return <OneOnOnes {...props}/>;
}
