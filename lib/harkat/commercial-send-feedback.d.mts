export type CommercialDiagnostics={contacts:number;missingConsent:number;blocked?:number;eligible?:number;allowedBeforeLanguage?:number;unidentifiedCountry?:number;companiesWithLanguage?:number};
export function commercialFeedback(code?:string|null):{code:string;message:string;tone:string};
export function commercialNoRecipientCode(d:CommercialDiagnostics):string;
export function commercialSendingConfigured(env:Record<string,string|undefined>):boolean;
export function commercialConfigurationGaps(env:Record<string,string|undefined>):string[];
export function commercialErrorReason(error:unknown):string;
