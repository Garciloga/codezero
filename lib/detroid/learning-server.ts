import 'server-only';
import {personalDetroidSession,detroidEnabled} from './server';
import {roleTrainingSession,roleTrainingEnabled} from '../role-training-server';
import {readPersonalPrismaLearning} from './personal-learning-reader';
import {presentPersonalLearning} from './personal-learning-view';
export function prismaAcademyEnabled(env:Record<string,string|undefined>=process.env){
 return env.CODEZERO_DETROID_ACADEMY==='1'&&detroidEnabled(env)&&roleTrainingEnabled(env);
}
export async function personalPrismaLearning(input:{beforeRead?:(actorId:string)=>Promise<void>}={}){
 if(!prismaAcademyEnabled())return null;
 const prisma=await personalDetroidSession();if(!prisma)return null;
 const session=await roleTrainingSession();if(!session||session.user.id!==prisma.actor.id)return null;
 await input.beforeRead?.(session.user.id);
 const authorize=async()=>{
  const fresh=await roleTrainingSession();
  return !!fresh&&fresh.user.id===session.user.id&&fresh.profile.plan_name===session.profile.plan_name&&
   fresh.profile.role===session.profile.role&&await prisma.revalidate();
 };
 return presentPersonalLearning(await readPersonalPrismaLearning(session,{authorize}));
}
