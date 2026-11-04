import type {TeamDecisionMapSnapshot} from './detroid/team-decision-map';

/**
 * The server may supply this view only after the organization permission and
 * two-stage share/attempt consent RPCs authorize this exact actor and member.
 * A null snapshot is an explicit "not shared", never a synthetic fallback.
 */
export type EnterpriseSharedDecision={
 memberId:string;
 memberName:string;
 attempts:{id:string;updatedAt:string}[];
 selectedAttempt:string|null;
 snapshot:TeamDecisionMapSnapshot|null;
};
