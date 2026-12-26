import {randomUUID} from 'node:crypto';
import {selectNextCommercialRecipient} from '../../../lib/harkat/commercial-next-recipient-server';
import {commercialNoRecipientCode,commercialSendingConfigured,commercialConfigurationGaps,commercialErrorReason} from '../../../lib/harkat/commercial-send-feedback.mjs';
import CommercialNextForm from './commercial-next-form';

/** Read-only preflight. A page visit never reserves or sends a message. */
export default async function CommercialNextPanel({result}:{result?:string}){
 try{
  const selection=await selectNextCommercialRecipient();
  const configured=commercialSendingConfigured(process.env);
  if(!configured)console.warn('harkat_commercial_configuration_incomplete',{gaps:commercialConfigurationGaps(process.env)});
  const ready=configured&&Boolean(selection.recipient);
  const blockedCode=!configured?'commercial_disabled':!selection.recipient?commercialNoRecipientCode(selection.diagnostic):undefined;
  return <CommercialNextForm requestId={randomUUID()} requestDay={new Date().toISOString().slice(0,10)}
   ready={ready} blockedCode={blockedCode} initialCode={result} initialDiagnostics={selection.diagnostic}/>;
 }catch(error){
  console.warn('harkat_commercial_preflight_unavailable',{reason:commercialErrorReason(error)});
  return <CommercialNextForm requestId={randomUUID()} requestDay={new Date().toISOString().slice(0,10)}
   ready={false} blockedCode="commercial_selection_unavailable" initialCode={result}/>;
 }
}
