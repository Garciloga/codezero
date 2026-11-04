import {redirect} from 'next/navigation';

// The 2026-11-03 commercial preview has been retired.
// Keep the historical URLs working without rendering the obsolete vacancy form,
// preview legal notices, or its independent lead-intake workflow.
export const dynamic='force-dynamic';

type Props={
 params:Promise<{path?:string[]}>;
 searchParams:Promise<{intent?:string|string[]}>
};
export default async function LegacyTalent({params,searchParams}:Props){
 const [{path=[]},query]=await Promise.all([params,searchParams]);
 // Old "solicitar vacante/cotización" bookmarks enter the verified
 // employer-first case flow. No public job board is reopened.
 if(path.length===0&&(query.intent==='vacancy'||query.intent==='quote'))
  redirect('/talent/empresa');
 redirect('/garciloga-talent');
}
