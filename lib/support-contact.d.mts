export type SupportContact = {email: string | null; emailHref: string | null; whatsappHref: string | null};
export function supportContact(env?: Record<string, string | undefined>): SupportContact;
