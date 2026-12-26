export type ResourceLocale = 'es' | 'en' | 'pt' | 'fr';
export type ResourceGroup = 'all' | 'learn' | 'career' | 'collaborate' | 'support';
export type ResourceAccess = 'public' | 'session' | 'conditional' | 'plan' | 'optin';
export type ResourceResult = {
  id: string;
  href: string;
  group: Exclude<ResourceGroup, 'all'>;
  access: ResourceAccess;
  title: string;
  summary: string;
};
export const RESOURCE_LOCALES: readonly ResourceLocale[];
export const RESOURCE_GROUPS: readonly ResourceGroup[];
export const RESOURCE_INDEX: readonly {
  id: string;
  href: string;
  group: Exclude<ResourceGroup, 'all'>;
  access: ResourceAccess;
  i18n: Readonly<Record<ResourceLocale, readonly [string, string]>>;
}[];
export function searchResources(options?: {
  q?: string;
  group?: string;
  locale?: string;
}): ResourceResult[];

export const COLLABORATION_RULES:Readonly<Record<'community'|'mentoring',Readonly<Record<'es'|'en'|'pt'|'fr',string>>>>;
