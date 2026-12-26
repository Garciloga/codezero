/**
 * Precisely scoped high-stakes Nara question embargo.
 *
 * These 1000-bank questions do not yet have independently verified
 * infrastructure/security evidence. The embargo is NOT evidence that the
 * feature is absent; it prevents Nara from turning a vaguely related public
 * excerpt into an unsupported affirmative statement.
 *
 * Remove an ID only after technical proof, live environment QA, two
 * independent reviewers and the same-commit certification gate.
 */
import {normalizeText} from './site-brain.mjs';

export const unresolvedSecurityClaims=Object.freeze([
 {id:904,question:'¿Se cifran los datos durante su transmisión?',missing:'verified transport/TLS configuration'},
 {id:913,question:'¿Quién puede autorizar el acceso de un tercero a los datos?',missing:'verified third-party data-access approval workflow'},
 {id:914,question:'¿Cómo se gestionan los respaldos y la recuperación ante fallos?',missing:'verified backup inventory, recovery policy and restore drill'}
]);

const embargoed=new Set(unresolvedSecurityClaims.map(x=>normalizeText(x.question)));

export function requiresIndependentSecurityEvidence(question){
 return typeof question==='string'&&embargoed.has(normalizeText(question));
}
