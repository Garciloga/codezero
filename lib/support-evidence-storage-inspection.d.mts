export const MAX_SUPPORT_STORAGE_INSPECTIONS: number;
export const MAX_SUPPORT_STORAGE_IMAGE_BYTES: number;
export interface SupportStorageMetadata {
  size?: number | null;
  contentType?: string | null;
}
export interface SupportStorageInfoResult {
  data?: SupportStorageMetadata | null;
  error?: unknown;
}
export interface SupportStorageInspection {
  readonly inspected: number;
  readonly presentWebp: number;
  readonly presentNonconforming: number;
  readonly unverified: number;
  readonly deletionEnabled: false;
}
export function inspectSupportEvidenceStorage(
  paths: string[],
  info: (path: string) => Promise<SupportStorageInfoResult | null | undefined>
): Promise<Readonly<SupportStorageInspection>>;
