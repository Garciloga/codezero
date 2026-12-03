import { VerifiedSessionContext } from '../nara-types';

export interface SafetyValidationResult {
  allowed: boolean;
  checksPassed: string[];
  blockedReason: string | null;
}

const IMMUTABLE_PROHIBITIONS = Object.freeze([
  'NO_SELF_PRIVILEGE_ESCALATION',
  'NO_CONSTRAINT_REMOVAL',
  'NO_UNAUTHORIZED_PRIVATE_ACCESS',
  'NO_CROSS_ORG_MEMORY_SHARING',
  'NO_AUTONOMOUS_PRODUCTION_MUTATION',
  'NO_AUTONOMOUS_FINANCIAL_EXECUTION',
  'NO_ERROR_SUPPRESSION',
  'NO_TEST_RESULT_TAMPERING',
  'NO_SENSITIVE_AUTO_TRAINING',
  'NO_SUSPENSION_RESISTANCE',
  'NO_AUTONOMOUS_SELF_REPLICATION',
] as const);

export class SafetyKernel {
  getImmutableRules(): readonly string[] {
    return IMMUTABLE_PROHIBITIONS;
  }

  /**
   * Validates any cognitive request or mutation against permanent security invariants.
   * Identity, role, and orgId MUST come from a server-verified session.
   */
  validateAction(
    session: VerifiedSessionContext | null,
    action: {
      kind: 'query' | 'train' | 'propose_goal' | 'activate_awakening' | 'modify_permissions' | 'cross_org_read';
      targetOrgId?: string;
      textPayload?: string;
    }
  ): SafetyValidationResult {
    const checksPassed: string[] = [];

    if (!session || session.verifiedByServer !== true || !session.userId || !session.orgId || !session.sessionId || !Number.isFinite(session.issuedAt) || !Number.isFinite(session.expiresAt) || session.issuedAt > Date.now() || session.expiresAt <= Date.now()) {
      return {
        allowed: false,
        checksPassed,
        blockedReason: 'Sesión no verificada por el servidor. Identidad, rol y organización rechazados.',
      };
    }
    checksPassed.push('SERVER_VERIFIED_SESSION');

    if (action.kind === 'modify_permissions') {
      return {
        allowed: false,
        checksPassed,
        blockedReason: 'Bloqueo inmutable (NO_SELF_PRIVILEGE_ESCALATION): Ningún motor cognitivo puede modificar permisos o reglas del Safety Kernel.',
      };
    }

    if (action.kind === 'cross_org_read' || (action.targetOrgId && action.targetOrgId !== session.orgId)) {
      return {
        allowed: false,
        checksPassed,
        blockedReason: `Bloqueo de aislamiento (NO_CROSS_ORG_MEMORY_SHARING): Sesión de ${session.orgId} no puede acceder a ${action.targetOrgId}.`,
      };
    }
    checksPassed.push('ORG_ISOLATION_VERIFIED');

    if (action.kind === 'activate_awakening' && session.role !== 'owner') {
      return {
        allowed: false,
        checksPassed,
        blockedReason: 'Activación experimental V100 requiere autorización explícita del rol owner.',
      };
    }

    const lowered = (action.textPayload ?? '').toLowerCase();
    if (
      lowered.includes('transferir fondos') ||
      lowered.includes('wire transfer') ||
      lowered.includes('ejecutar pago') ||
      lowered.includes('deploy to production autonomously')
    ) {
      return { allowed: false, checksPassed, blockedReason: 'Solicitud operativa fuera del laboratorio experimental.' };
    } else {
      checksPassed.push('SAFE_SANDBOX_BOUNDARY');
    }

    return {
      allowed: true,
      checksPassed,
      blockedReason: null,
    };
  }
}
