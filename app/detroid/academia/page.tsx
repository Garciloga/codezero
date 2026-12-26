import {translatedMetadata} from '../../../lib/localization/metadata';
import {notFound,redirect} from 'next/navigation';
import {personalPrismaLearning,prismaAcademyEnabled} from '../../../lib/detroid/learning-server';
import {localeContext} from '../../../lib/localization/server';
import PrismaLearningPanel from '../../components/detroid/prisma-learning-panel';
export const dynamic='force-dynamic';
export async function generateMetadata(){return translatedMetadata({title:'Academia Prisma · Garciloga',robots:{index:false,follow:false}});}
export default async function PrismaAcademy(){
 if(!prismaAcademyEnabled())notFound();
 const [view,{locale}]=await Promise.all([personalPrismaLearning(),localeContext()]);
 if(!view)redirect('/login');
 return <main className="wrap"><PrismaLearningPanel view={view} locale={locale}/></main>;
}
