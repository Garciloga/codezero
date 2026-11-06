import 'server-only';
import {checkGoogleFreeBusy} from './organic-demo-google-freebusy';

/** Credentials only read in the server runtime; no browser or customer tenant access. */
export async function checkDemoAvailability(local:string,now=new Date()){
 return checkGoogleFreeBusy(local,now,process.env,fetch);
}
