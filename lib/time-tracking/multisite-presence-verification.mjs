import {resolveMultisitePresence} from './multisite-presence-policy.mjs';
/** Connect a trusted employee policy snapshot to the existing GPS/QR verifier.
 * The verifier must be the server-side Presence Shield function, never browser input.
 * Call only for an explicit employee policy; preserve legacy policy separately.
 * This does not persist evidence or mutate attendance. The authenticated API must
 * still record evidence with the accepted punch and enforce the resulting decision.
 */
async function verifyMultisiteDecision(decision,verify){
 const blocked=reason=>({result:'BLOCKED',branchId:null,reason});
 if(!decision||typeof decision!=='object')return blocked('PRESENCE_POLICY_UNAVAILABLE');
 if(decision.decision==='BLOCKED')return blocked(decision.reason||'PRESENCE_DENIED');
 if(decision.decision==='NOT_REQUIRED')return {result:'NOT_REQUIRED',branchId:decision.branchId,reason:decision.reason};
 if(decision.decision!=='VERIFY_GPS_QR'||typeof decision.branchId!=='string'||typeof verify!=='function')return blocked('PRESENCE_POLICY_UNAVAILABLE');
 let result;
 try{result=await verify(decision.branchId);}catch{return blocked('PRESENCE_VERIFICATION_UNAVAILABLE');}
 // A configuration race must not turn required presence into an exemption.
 if(result?.branchId!==decision.branchId||result.enabled!==true||!['VERIFIED','PROVISIONAL','BLOCKED'].includes(result.result))return blocked('PRESENCE_POLICY_CHANGED');
 return result;
}
export function verifyEmployeeMultisitePresence(input,verify){return verifyMultisiteDecision(resolveMultisitePresence(input),verify);}
