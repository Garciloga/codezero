import type {HarkatEmailAttachment} from './communications-email.mjs';
export declare function sendApprovedHarkatMessage(
 input:{
  authorization:'verified';jobId:string;to:string;subject:string;body:string;category:string;
  testId?:string|null;
  attachments?:HarkatEmailAttachment[];unsubscribeUrl?:string|null;
 },
 options?:{
  env?:Record<string,string|undefined>;
  fetchImpl?:typeof fetch;
 }
):Promise<{accepted:true;providerId:string}>;
