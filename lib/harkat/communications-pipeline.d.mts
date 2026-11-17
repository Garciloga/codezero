export function parseVerifiedHarkatReply(value:unknown):null|{p_message:string;p_from:string;p_mailbox:string;p_in_reply_to:string;p_received:string;p_sender_authenticated:true;p_automatic:false};
export function lookupHarkatOutboundMessageId(input:{providerId:string;email:string;key:string|undefined},options?:{fetchImpl?:typeof fetch}):Promise<string|null>;
