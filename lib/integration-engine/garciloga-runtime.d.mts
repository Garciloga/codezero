export type IntegrationActor = Readonly<{ tenantId: string; permissions: ReadonlyArray<string>; userId?: string; kind?: string }>;
export type AdminHttpRequest = {
  method: string; operation: string; contentType?: string | null; rawBody?: string;
  params?: { status?: string; page?: number; pageSize?: number };
  context: { actor: IntegrationActor } | null; trustedOrigin: boolean;
};
export type AdminHttpResponse = { status: number; headers: Record<string, string>; body: string };
export type TickResult = { tenants: number; processed: number; failures: number; error: string | null };
export declare const ROLE_PERMISSIONS: Readonly<Record<string, ReadonlyArray<string>>>;
export declare function actorFromMembership(input: { organizationId: string; userId: string; role: string }): IntegrationActor | null;
export declare function createGarcilogaIntegrationRuntime(options: {
  client: { rpc(name: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: { message?: string } | null }> };
  clock?: () => number; leaseMs?: number; maxDurationMs?: number;
}): Readonly<{
  adminHttp(request: AdminHttpRequest): Promise<AdminHttpResponse>;
  tenantEnabled(tenantId: string): Promise<boolean>;
  runScheduledTick(options?: { signal?: AbortSignal }): Promise<TickResult>;
  publishProductEvent(event: { tenantId: string; type: string; id: string; payload: Record<string, unknown> }): Promise<{ accepted: boolean; runIds?: string[]; skipped?: string }>;
  consumeInbound(input: { tenantId: string; providerId: string; signature: string | null; rawBody: string; nowSeconds?: number }): Promise<{ accepted: boolean; runIds: string[] }>;
  createSigningSecret(actor: IntegrationActor, ref: string): Promise<{ secretRef: string; secret: string }>;
  setEgressHost(actor: IntegrationActor, hostname: string, allowed: boolean): Promise<{ hosts: string[] }>;
  listEgressHosts(actor: IntegrationActor): Promise<string[]>;
  health(): Promise<Record<string, unknown>>;
}>;
