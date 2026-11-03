import { crmCanMove, formatMxn, type CrmStage } from '../../crm.ts';
import { computeEntry } from '../../finance-mx.ts';
import type { Quote } from './domain.ts';

/** Existing CRM policy reused; persistence stays in the CRM's authorized RPC, never copied. */
export function crmProposal(stage: CrmStage, quote: Quote) {
  if (!crmCanMove(stage, 'proposal')) throw Error('CRM_PROPOSAL_TRANSITION_DENIED');
  return { stage: 'proposal' as const, expected_mxn_cents: quote.net, next_step: `Propuesta Talent ${formatMxn(quote.total)}; aceptación pendiente` };
}
/** Export adapter, not a second cash posting. The Talent ledger owns the Stripe invoice key. */
export function financeExport(date: string, description: string, net: number, taxBps: number) {
  if (![0, 1600].includes(taxBps)) return { status: 'manual_tax_mapping_required', net, taxBps };
  return computeEntry({ operation_date: date, kind: 'income', description, amount_net: net / 100, iva_rate: taxBps === 1600 ? 0.16 : 0, iva_creditable: false, retention_code: 'none' });
}
