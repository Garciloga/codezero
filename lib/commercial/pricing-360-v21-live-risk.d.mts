export function processSignedV21Risk(input: {
  event: unknown;
  env: Record<string,string|undefined>;
  stripe: unknown;
  findReceipt: (chargeId: string) => Promise<unknown>;
  commit: (event: unknown) => Promise<unknown>;
}): Promise<boolean>;
