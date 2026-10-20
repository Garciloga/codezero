export type NotificationEmailPayload={id:string;recipient:string;subject:string;text:string};
export type NotificationEmailOptions={env?:Record<string,string|undefined>;fetchImpl?:typeof fetch};
export type NotificationEmailOutcome={status:'simulated'}|{status:'accepted';providerId:string};
export function sendNotificationEmail(payload:NotificationEmailPayload,options?:NotificationEmailOptions):Promise<NotificationEmailOutcome>;
