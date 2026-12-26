import 'server-only';
import {roleTrainingEnabled} from './role-training-policy';
export {roleTrainingEnabled} from './role-training-policy';
import {workspaceUser} from './workspace-server';
import {readTrainingPerson} from './role-training-reader';
export async function roleTrainingSession(){return roleTrainingEnabled()?workspaceUser():null;}
export async function trainingPerson(userId:string,org:string|null){
 const session=await roleTrainingSession();if(!session)return null;
 return readTrainingPerson(session,userId,org);
}

